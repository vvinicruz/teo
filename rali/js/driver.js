/** piloto automático: guia os rivais e assume o carro do jogador depois da chegada. */
import { G, lockAt } from './physics.js';
import { clamp, lerp, smooth, wrapAngle } from './util.js';
import { VEICULOS } from './veiculos.js';

/** velocidade possível em cada metro, dada a habilidade: freia antes das curvas e dos obstáculos. */
export function speedProfile(track, skill, kind = VEICULOS.carro) {
  const { n } = track;
  const line = track.lineFor(kind);
  const S = kind.spec;
  const v = new Float64Array(n);
  const p = {};
  const surf = {};
  for (let i = 0; i < n; i++) {
    track.toWorld(i, line.d[i], p);
    track.surfaceAt(i, line.d[i], p.x, p.z, surf);
    const k = Math.max(Math.abs(line.k[i]), 1e-4);
    v[i] = Math.min(S.top * lerp(0.86, 1, skill), Math.sqrt((surf.grip * S.tyre * G * lerp(0.56, 0.86, skill)) / k));
  }
  for (const h of track.hazards) {
    const cap = h.lo !== undefined && h.type !== 'monte' ? lerp(25, 36, skill)
      : h.type === 'salto' ? lerp(29, 38, skill)
        : h.type === 'vau' ? lerp(20, 27, skill)
          : h.type === 'poca' || h.type === 'gelo' || h.type === 'areia' ? lerp(24, 33, skill) : 99;
    for (let i = Math.max(0, Math.floor(h.s - 8)); i < Math.min(n, h.s + 10); i++) v[i] = Math.min(v[i], cap * S.rough);
  }
  const brake = lerp(4.6, 6.6, skill) * S.bite;
  for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] * v[i + 1] + 2 * brake));
  return v;
}

export class Driver {
  constructor(track, car, { skill = 0.6, bias = 0 } = {}) {
    this.track = track;
    this.car = car;
    this.line = track.lineFor(car.kind);
    this.profile = speedProfile(track, skill, car.kind);
    this.bias = bias;
    this.offset = bias;
    this.pace = 1;
    this.stuck = 0;
    this.resets = 0;
    this.cap = Infinity;
    /** 1 = corta as curvas por dentro; perto de 0 = anda no meio da pista, para a câmera do filme caber dos lados. */
    this.apex = 1;
    /** só procura socorro depois que a corrida começou. */
    this.awake = false;
    this.p = {};
    /** no trânsito: segundos até olhar de novo, para onde vai e atrás de quem segura. */
    this.think = 0;
    this.dodge = null;
    this.behind = Infinity;
  }

  /** no meio do trânsito, escolhe o caminho mais livre à frente. se nenhum serve, segura atrás de quem está ali. */
  weave(dt, u, others, i) {
    this.think -= dt;
    if (this.think > 0) return;
    this.think = 0.06;
    this.dodge = null;
    this.behind = Infinity;
    const { car, line } = this;
    const { half, r } = car.body;
    // de moto, esbarrar é cair: passa mais longe
    const wide = car.spec.fall ? 0.5 : 0.3;
    const near = [];
    for (const o of others) {
      if (!o.traffic || o.off) continue;
      const gap = o.s - car.s;
      const closing = u - o.speed * o.side;
      const free = Math.abs(gap) - half - r - o.type.long / 2;
      if (gap < 0 ? free > 1.5 : free > 8 + closing * 2.8) continue;
      near.push({ d: o.d, s: o.s, speed: o.speed * o.side, t: free <= 0 ? 0 : closing > 0.5 ? free / closing : 9, reach: r + o.body.r + wide });
    }
    if (!near.length) return;
    // obra no caminho conta como mais um parado ali: desviar do ônibus para cima do tapume não serve
    for (const h of this.track.hazards) {
      const gap = h.s - h.span - car.s;
      if (h.lo === undefined || gap < -2 * h.span || gap > 12 + u * 3) continue;
      near.push({ d: (h.lo + h.hi) / 2, s: h.s, speed: 0, t: Math.max(0, gap - half - r) / Math.max(u, 4), reach: (h.hi - h.lo) / 2 + r + 0.1 });
    }
    let best = Infinity;
    for (let d = line.lo[i]; d <= line.hi[i] + 0.01; d += 0.7) {
      // na contramão a pancada é maior: só vai para lá se do outro lado estiver pior
      let cost = Math.abs(d - line.d[i]) * 0.14 + Math.abs(d - car.d) * 0.3 + Math.max(0, 0.5 - d) * 0.3;
      let slow = Infinity;
      for (const o of near) {
        // até chegar naquele ali, dá tempo de andar só um tanto para o lado
        const room = Math.max(0, o.t - 0.12) * 4.4;
        const at = car.d + clamp(d - car.d, -room, room);
        const side = Math.abs(o.d - at) - o.reach;
        if (side > 0.55) continue;
        cost += (side > 0 ? 0.3 : 1) * (30 / (0.5 + o.t * o.t * 1.2));
        if (side <= 0 && o.t < 2 && o.s > car.s) slow = Math.min(slow, Math.max(3, o.speed) + Math.max(0, o.t - 0.3) * 4);
      }
      if (cost < best) {
        best = cost;
        this.dodge = d;
        this.behind = slow;
      }
    }
  }

  /** `others` = os outros carros, para não bater na traseira de ninguém. */
  drive(dt, others = []) {
    const { car, track, line } = this;
    const { n } = track;
    const { spec } = car;
    const { room: [close, pass, beside], extra } = car.kind;
    const u = Math.max(car.speed, 0);
    const look = 6 + 0.34 * u;
    const i = clamp(Math.round(car.s + look), 0, n - 1);

    // perto de obstáculo ninguém ultrapassa: segue a linha livre e respeita quem está na frente.
    const narrow = track.hazards.some((h) => h.lo !== undefined && h.s > car.s - 7 && h.s < car.s + 22 + u * 1.1);
    const cut = lerp(this.apex, 1, smooth(0.002, 0.009, Math.abs(line.k[i])));
    let want = narrow ? 0 : this.bias - line.d[i] * (1 - cut);
    let follow = Infinity;
    for (const o of others) {
      if (o === car || o.traffic) continue;
      const gap = o.s - car.s;
      if (narrow) {
        if (gap > 0.5 && gap < 5 + extra + u * 0.4) follow = Math.min(follow, Math.max(o.speed, 4) + (gap - extra - 6) * 0.9);
        continue;
      }
      if (gap > 0.5 && gap < 6 + extra + u * 0.45 && o.speed < u + 3) {
        const lateral = o.d - car.d;
        if (Math.abs(lateral) < close) {
          const room = o.d > line.d[i] ? -1 : 1;
          want = o.d + room * pass - line.d[i];
        }
      } else if (Math.abs(gap) <= 3.5 + extra * 0.7 && Math.abs(o.d - car.d) < beside) {
        want = car.d - Math.sign(o.d - car.d || 1) * 1.2 - line.d[i];
      }
    }
    if (track.map.traffic) {
      this.weave(dt, u, others, i);
      if (this.dodge !== null) {
        want = this.dodge - line.d[i];
        follow = Math.min(follow, this.behind);
      }
    }
    this.offset = lerp(this.offset, want, 1 - Math.exp(-(this.dodge === null ? 2.2 : 5) * dt));
    const d = clamp(line.d[i] + this.offset, line.lo[i], line.hi[i]);
    track.toWorld(i, d, this.p);
    const dx = this.p.x - car.x;
    const dz = this.p.z - car.z;
    const alpha = wrapAngle(Math.atan2(dx, dz) - car.yaw);
    const dist = Math.max(3, Math.hypot(dx, dz));
    const delta = Math.atan2(2 * (spec.front + spec.rear) * Math.sin(alpha), dist);
    car.input.steer = clamp((delta * 1.15) / lockAt(spec, Math.abs(car.speed)) - car.yawRate * 0.05, -1, 1);

    const goal = Math.min(this.profile[clamp(Math.round(car.s + u * 0.12), 0, n - 1)] * this.pace, this.cap, follow);
    const err = goal - u;
    const straight = 1 - smooth(0.25, 0.75, Math.abs(alpha));
    car.input.throttle = err > 0 ? clamp(err * 0.45 + 0.2, 0, 1) * lerp(0.45, 1, straight) : 0;
    car.input.brake = err < -1 ? clamp(-err * 0.22, 0, 1) : 0;
    car.input.hand = false;
    // quem tem nitro gasta na reta, em goles
    if (spec.nitro) car.input.nitro = this.awake && straight > 0.95 && err > 2.5 && u > 14 && car.tank > (car.input.nitro ? 0.05 : 0.4);

    // ficou preso? volta para a pista no primeiro lugar livre à frente.
    const lost = Math.abs(car.d) > 13 || Math.abs(car.headingError()) > 2.2;
    if ((Math.abs(car.speed) < 2 || lost) && this.cap > 3 && this.awake && car.fallen <= 0) this.stuck += dt;
    else this.stuck = Math.max(0, this.stuck - dt * 2);
    if (this.stuck > 2.2) {
      for (let k = 0; k < 12; k++) {
        const s = clamp(car.s + k * 5, 5, n - 6);
        if (!others.every((o) => o === car || Math.abs(o.s - s) > 7 + extra)) continue;
        car.place(s, line.d[Math.round(s)], 9);
        this.stuck = 0;
        this.resets++;
        break;
      }
    }
  }
}
