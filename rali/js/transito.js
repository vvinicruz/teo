/**
 * o trânsito da cidade: anda nas duas mãos, segura atrás de quem vai devagar, encosta quando a corrida chega perto
 * e, se levar uma batida, roda e fica parado de pisca ligado. aqui só há conta: o desenho está em gfx/transito.js.
 */
import { hitCars } from './physics.js';
import { clamp, damp, lerp, rng, smooth } from './util.js';

/** `share` = de cada dez na rua, quantos são assim; `speed` = m/s, do mais lento ao mais rápido; `long` e `wide` = tamanho. */
export const RUA = [
  { id: 'popular', share: 4, speed: [9, 14], long: 3.9, wide: 1.72, spec: { mass: 1000, inertiaYaw: 1500 }, body: { half: 1.12, r: 0.84 } },
  { id: 'taxi', share: 3, speed: [10, 15.5], long: 4.35, wide: 1.76, spec: { mass: 1150, inertiaYaw: 1900 }, body: { half: 1.32, r: 0.86 } },
  { id: 'van', share: 1.6, speed: [8.5, 12.5], long: 5.0, wide: 1.95, spec: { mass: 1900, inertiaYaw: 3900 }, body: { half: 1.55, r: 0.97 } },
  { id: 'onibus', share: 1.4, speed: [8, 11], long: 10.6, wide: 2.5, spec: { mass: 9500, inertiaYaw: 88000 }, body: { half: 4.05, r: 1.25 } },
];

/** até onde o trânsito existe em volta do jogador, em metros. */
const AHEAD = 340;
const BEHIND = 85;
/** a largada e a chegada ficam livres. */
const FREE = 110;

/** o meio da faixa, em partes da meia largura: rua larga tem duas de cada lado. */
export function faixa(hw, outer) {
  const wide = smooth(6.4, 7.6, hw);
  return hw * lerp(0.5, outer ? 0.74 : 0.26, wide);
}

export class Transito {
  /** `count` = quantos veículos existem ao mesmo tempo. */
  constructor(track, { count = 10, seed = 1 } = {}) {
    this.track = track;
    /** obra na rua: quem vem pela faixa de fora entra na de dentro antes de chegar nela. */
    this.works = track.hazards.filter((h) => h.type === 'obra');
    this.random = rng(seed + 77);
    this.p = {};
    this.pj = { i: 0, s: 0, d: 0, over: 0 };
    this.time = 0;
    /** `side` = 1 na mesma mão da corrida, que fica à direita, e -1 na contramão. */
    this.cars = Array.from({ length: count }, (_, i) => this.make(i));
    const from = track.startS + FREE;
    this.cars.forEach((c, i) => this.enter(c, from + ((i + 0.3 + this.random() * 0.5) * (AHEAD - 40)) / count));
  }

  make(i) {
    let k = this.random() * RUA.reduce((a, r) => a + r.share, 0);
    const type = RUA.find((r) => (k -= r.share) < 0) ?? RUA[0];
    return { id: 10 + i, traffic: true, type, spec: type.spec, body: type.body, tint: this.random(), side: i % 2 ? -1 : 1, x: 0, y: -99, z: 0, yaw: 0, vx: 0, vz: 0, yawRate: 0, impact: 0, s: -99, d: 0, speed: 0, pace: 10, outer: false, lane: 0, turn: 0, loose: 0, crashed: false, pull: 0, honk: 0, brake: 0, fallen: 0, off: true };
  }

  /** põe o veículo na rua a partir de `s`, no primeiro lugar com folga. */
  enter(c, s) {
    const { track, random } = this;
    c.outer = random() < 0.5 || c.type.id === 'onibus';
    const last = track.finishS - FREE * 0.7;
    for (let k = 0; k < 8; k++, s += 17) {
      if (s > last || s < track.startS + FREE) continue;
      if (this.works.some((h) => Math.abs(h.s - s) < 60)) continue;
      if (this.cars && this.cars.some((o) => o !== c && !o.off && o.side === c.side && o.outer === c.outer && Math.abs(o.s - s) < 15 + (o.type.long + c.type.long) / 2)) continue;
      c.s = s;
      c.pace = lerp(...c.type.speed, random());
      c.speed = c.pace;
      c.pull = 0;
      c.loose = 0;
      c.crashed = false;
      c.honk = 0;
      c.yawRate = 0;
      c.off = false;
      c.turn = 0;
      c.lane = faixa(this.track.hw[Math.round(s)], c.outer);
      this.follow(c);
      return true;
    }
    c.off = true;
    c.y = -99;
    return false;
  }

  /** posição no mundo a partir do lugar na rua. */
  follow(c) {
    const { track, p } = this;
    track.toWorld(clamp(c.s, 1, track.n - 2), c.side * c.lane, p);
    c.d = c.side * c.lane;
    c.x = p.x;
    c.z = p.z;
    c.yaw = p.th + (c.side < 0 ? Math.PI : 0) - c.side * c.turn;
    c.y = track.roadAt(c.s, c.d, p.x, p.z);
    c.vx = Math.sin(p.th) * c.speed * c.side;
    c.vz = Math.cos(p.th) * c.speed * c.side;
  }

  /** `racers` = quem está correndo; o primeiro é o jogador. */
  step(dt, racers) {
    this.time += dt;
    const { track, cars } = this;
    const me = racers[0];
    const end = track.finishS - FREE * 0.45;
    for (const c of cars) {
      if (c.off || c.s < me.s - BEHIND || c.s > me.s + AHEAD + 70) {
        // sai de cena atrás do jogador e volta lá na frente, onde ainda não dá para ver direito
        if (!c.off || (this.time * 4 + c.id) % 1 < dt * 4) this.enter(c, me.s + AHEAD - 40 + this.random() * 60);
        continue;
      }
      c.impact = 0;
      if (c.loose > 0 || c.crashed) {
        this.spin(c, dt);
        continue;
      }
      let goal = c.pace;
      const work = this.blocked(c);
      /** onde ele tem de estar para passar pela obra, e se tem alguém do lado impedindo de entrar ali. */
      const free = work ? (c.side > 0 ? work.lo : -work.hi) - c.type.wide / 2 - 0.12 : Infinity;
      let beside = false;
      // segura atrás de quem está na mesma faixa. perto da obra as duas viram uma só
      for (const o of cars) {
        if (o === c || o.off || o.side !== c.side || (!work && Math.abs(Math.abs(o.d) - Math.abs(c.d)) > 1.7)) continue;
        const gap = (o.s - c.s) * c.side - (o.type.long + c.type.long) / 2;
        if (gap > 0 && gap < 6 + c.speed * 1.3) goal = Math.min(goal, Math.max(0, (o.crashed ? 0 : o.speed) + (gap - 5) * 0.6));
        if (work && c.lane > free + 0.2 && Math.abs(o.d) < c.lane && gap <= 2.5 && gap > -(o.type.long + c.type.long) - 2.5) {
          beside = true;
          goal = Math.min(goal, Math.max(0, o.speed - 4));
        }
      }
      // não deu para entrar: espera parado antes do tapume
      if (work && c.lane > free + 0.3) goal = Math.min(goal, Math.sqrt(Math.max(0, (work.s - c.s) * c.side - work.span - c.type.long / 2 - 3) * 5));
      // ouviu a corrida chegando: tira o pé e abre para o canto da rua
      let near = 0;
      for (const r of racers) {
        const gap = (r.s - c.s) * c.side;
        if (gap < 0 && gap > -34 && c.side > 0) near = Math.max(near, 1 + gap / 34);
        else if (gap > 0 && gap < 70 && c.side < 0) near = Math.max(near, 1 - gap / 70);
        // tem alguém da corrida na frente dele, na mesma faixa: freia
        if (gap > 0 && gap < 12 + c.speed * 2.4 && Math.abs(r.d - c.d) < 2.3) goal = Math.min(goal, Math.max(0, (gap - 9) * 0.3));
      }
      if (near > 0.05 && c.honk <= 0 && Math.abs(me.s - c.s) < 30) c.honk = 6;
      c.honk = Math.max(0, c.honk - dt);
      c.pull = damp(c.pull, near, 1.6, dt);
      // antes da chegada, quem vai na mesma mão encosta e espera
      const stop = c.side > 0 ? smooth(end - 70, end - 12, c.s) : 0;
      goal *= (1 - 0.25 * c.pull) * (1 - stop);
      c.brake = goal < c.speed - 0.4 ? 1 : 0;
      c.speed = damp(c.speed, goal, goal < c.speed ? 2.2 : 0.7, dt);
      const hw = track.hw[clamp(Math.round(c.s), 0, track.n - 1)];
      const wall = hw - c.type.wide * 0.5 - 0.25;
      let want = Math.min(wall, lerp(faixa(hw, c.outer), wall, Math.max(c.pull * (c.outer ? 1 : 0.3), stop)));
      let quick = 1.3;
      if (work) {
        want = beside ? c.lane : Math.min(want, free);
        quick = 2.4;
      }
      const before = c.lane;
      c.lane = damp(c.lane, want, quick, dt);
      c.turn = Math.atan2((c.lane - before) / dt, Math.max(c.speed, 3)) || 0;
      c.s += c.side * c.speed * dt;
      this.follow(c);
      if (c.side < 0 && c.s < track.startS + FREE * 0.6) c.off = true;
    }
  }

  /** a obra que este veículo está para passar, se houver. */
  blocked(c) {
    for (const h of this.works) {
      const gap = (h.s - c.s) * c.side;
      if (h.side === c.side && gap > -h.span - 5 - c.type.long / 2 && gap < h.span + 60) return h;
    }
    return null;
  }

  /** levou uma batida: escorrega, roda e para. */
  spin(c, dt) {
    c.loose = Math.max(0, c.loose - dt);
    const v = Math.hypot(c.vx, c.vz);
    const keep = v > 0 ? Math.max(0, v - 8 * dt) / v : 0;
    c.vx *= keep;
    c.vz *= keep;
    c.yawRate *= 1 - 1.9 * dt;
    if (keep === 0) c.yawRate *= 1 - 6 * dt;
    c.x += c.vx * dt;
    c.z += c.vz * dt;
    c.yaw += c.yawRate * dt;
    this.track.project(c.x, c.z, c.s, this.pj);
    c.s = this.pj.s;
    c.d = this.pj.d;
    c.lane = Math.abs(c.d);
    c.speed = 0;
    c.y = this.track.roadAt(c.s, c.d, c.x, c.z);
  }

  /** os que estão perto deste trecho. */
  *near(s, reach) {
    for (const c of this.cars) if (!c.off && Math.abs(c.s - s) < reach) yield c;
  }

  /** batidas com quem corre. `told(car, c, hit)` recebe cada uma; `seen(car, c)` cada passagem, com a folga em car.gap. */
  hit(racers, told, seen, skip = null) {
    for (const car of racers) {
      if (car === skip) continue;
      for (const c of this.near(car.s, 14)) {
        const power = hitCars(car, c);
        seen(car, c);
        if (power <= 0) continue;
        c.crashed = true;
        c.loose = 2.5;
        told(car, c, power);
      }
    }
  }
}
