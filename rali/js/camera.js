/** as câmeras do jogo: perseguição (igual à do vídeo), capô ou capacete, giro da largada, volta da chegada, menu e closes das técnicas. */
import { clamp, damp, lerp, noise2, smooth, wrapAngle } from './util.js';
import { VEICULOS } from './veiculos.js';

/** enquadramento do vídeo em pé: carro com ~58% da largura e horizonte a ~37% do topo. */
const CHASE = {
  perto: { tall: [6.3, 2.6, 60], wide: [5.7, 2.15, 47] },
  longe: { tall: [8.8, 3.5, 60], wide: [8.2, 3.0, 47] },
};

/**
 * os planos do filme foram marcados no carro. aqui cada ponto vai para o lugar equivalente de outro veículo:
 * dentro da lataria estica junto com ela, fora guarda a mesma distância. `p` = [direita, altura, frente].
 */
export function fitTo(kind, [x, y, z]) {
  const base = VEICULOS.carro;
  if (kind === base) return [x, y, z];
  const go = (v, from, to) => {
    // `from` e `to` = pontos que se correspondem, em ordem crescente
    const n = from.length - 1;
    if (v <= from[0]) return v - from[0] + to[0];
    if (v >= from[n]) return v - from[n] + to[n];
    let i = 0;
    while (v > from[i + 1]) i++;
    return lerp(to[i], to[i + 1], (v - from[i]) / (from[i + 1] - from[i]));
  };
  const marks = ({ size, spec }) => [size.tail, -spec.rear, 0, spec.front, size.nose];
  const side = go(Math.abs(x), [0, base.size.side], [0, kind.size.side]);
  return [Math.sign(x) * side, go(y, [0, base.size.top], [0, kind.size.top]), go(z, marks(base), marks(kind))];
}

export class Camera {
  constructor(cam, V3) {
    this.cam = cam;
    this.mode = 'perto';
    this.look = new V3();
    this.pos = new V3();
    this.yaw = 0;
    this.y = 0;
    this.far = 6;
    /** metros para o lado, com a moto caída. */
    this.side = 0;
    this.shake = 0;
    this.kick = 0;
    this.t = 0;
    this.cut = true;
    /** parte livre da tela, fora do painel do menu: centro em -1..1 e tamanho em 0..1. */
    this.free = { x: 0, y: 0, w: 1, h: 1 };
    this.open = { ...this.free };
    /** o veículo filmado, de veiculos.js. */
    this.kind = VEICULOS.carro;
  }

  /** batida, pouso ou árvore caindo perto. */
  bump(v) {
    this.shake = Math.min(1, this.shake + v);
    this.kick = Math.max(this.kick, v);
  }

  snap() {
    this.cut = true;
  }

  /** lente: em pé a tela mostra 60° na vertical; deitada, menos, para o carro não encolher. */
  size(aspect) {
    this.wide = smooth(0.62, 1.25, aspect);
    this.aspect = aspect;
  }

  lens(base, dt, fast = 9) {
    this.cam.fov = this.cut ? base : damp(this.cam.fov, base, fast, dt);
  }

  aim(px, py, pz, lx, ly, lz) {
    const { cam } = this;
    cam.position.set(px, py, pz);
    this.look.set(lx, ly, lz);
    cam.lookAt(this.look);
  }

  /** empurra o alvo para o meio da parte livre da tela. */
  offset(k = 1) {
    const { cam, open } = this;
    const v = Math.tan((cam.fov * Math.PI) / 360);
    cam.rotateX(-Math.atan(open.y * v) * k);
    cam.rotateY(Math.atan(open.x * v * this.aspect) * k);
  }

  chase(dt, c, track, race) {
    const p = CHASE[this.mode] ?? CHASE.perto;
    const { cam: view, spec } = this.kind;
    const speed = Math.hypot(c.vx, c.vz);
    const dir = speed > 3 && c.speed > 0 ? Math.atan2(c.vx, c.vz) : c.yaw;
    // olha um pouco para onde o carro vai, e não só para onde aponta: derrapar aparece na tela
    const goal = c.yaw + clamp(wrapAngle(dir - c.yaw), -0.7, 0.7) * 0.42;
    const dist = lerp(p.tall[0], p.wide[0], this.wide) * view.back;
    const up = lerp(p.tall[1], p.wide[1], this.wide) * view.up;
    const fov = lerp(p.tall[2], p.wide[2], this.wide);
    const push = clamp(c.gLong ?? 0, -0.9, 0.7);
    if (this.cut) {
      this.yaw = goal;
      this.y = c.y;
      this.far = dist;
    } else {
      this.yaw += wrapAngle(goal - this.yaw) * (1 - Math.exp(-(4.2 + speed * 0.05) * dt));
      this.y = damp(this.y, c.y, c.airTime > 0.1 ? 4.5 : 9, dt);
      this.far = damp(this.far, dist + push * 0.75 + (c.burn ?? 0) * 0.45, 4, dt);
    }
    // a câmera nunca fica longe demais da altura do carro nem entra no chão
    this.y = clamp(this.y, c.y - 0.9, c.y + 0.9);
    const sx = Math.sin(this.yaw);
    const cz = Math.cos(this.yaw);
    // moto no chão ocupa o lado para onde caiu: o centro da imagem vai junto
    const down = spec.lean ? Math.sin(c.roll) * smooth(0.75, 1.2, Math.abs(c.roll)) * 0.9 : 0;
    this.side = this.cut ? down : damp(this.side, down, 7, dt);
    const cx = c.x - Math.cos(c.yaw) * this.side;
    const cy = c.z + Math.sin(c.yaw) * this.side;
    let x = cx - sx * this.far;
    let z = cy - cz * this.far;
    const floor = track.heightAt(x, z, c.s - this.far);
    const y = Math.max(this.y + up, floor + 0.75);
    const fast = smooth(18, 46, speed);
    // com o nitro a lente abre de uma vez e o carro foge um pouco para a frente
    const burn = c.burn ?? 0;
    this.lens(fov + fast * lerp(9, 6, this.wide) + burn * lerp(9, 7, this.wide), dt, 3 + burn * 3);
    const rough = c.contact > 0 ? fast * 0.35 + (c.off ?? 0) * smooth(4, 20, speed) * 0.9 : 0;
    const amp = 0.012 + rough * 0.045 + burn * 0.02 + this.shake ** 2 * 0.42;
    const t = this.t * 7.3;
    x += noise2(t, 1.7) * amp;
    z += noise2(t, 9.1) * amp;
    const h = noise2(t * 1.2, 4.4) * amp;
    this.aim(x, y + h, z, cx + sx * 6, this.y + view.aim + h * 0.5, cy + cz * 6);
    // o carro joga a câmera para fora da curva; a moto leva ela um pouco para dentro, no embalo de quem deita
    this.tilt = this.cut || !spec.lean ? 0 : damp(this.tilt ?? 0, c.fallen > 0 ? 0 : c.roll * 0.13, 6, dt);
    this.cam.rotateZ((spec.lean ? -this.tilt : clamp(-(c.gLat ?? 0) * 0.022, -0.03, 0.03)) + noise2(t, 6.6) * amp * 0.12);
    if (race && race.state === 'largada') this.sweep(c, race.clock);
  }

  /** na contagem, sai da frente do carro e termina atrás dele. */
  sweep(c, clock) {
    const k = smooth(-3.5, -1.15, clock);
    if (k >= 1) return;
    const { cam } = this;
    const { back, lift, seen } = this.kind.cam;
    const a = c.yaw + lerp(2.55, 0, k);
    // em pé a tela é estreita: começa mais longe, para o veículo caber inteiro
    const whole = (seen[0] + seen[1] * 0.56) / (2 * Math.tan((cam.fov * Math.PI) / 360) * this.aspect) + 0.7;
    const goal = { x: cam.position.x, y: cam.position.y, z: cam.position.z };
    const d = lerp(clamp(whole, 5.1 * back, 9.5), this.far, k);
    const h = lerp(1.15 + lift, goal.y - c.y, k);
    // o olhar só larga o veículo quando a câmera já está quase atrás dele
    const f = k ** 3;
    const lx = lerp(c.x, this.look.x, f);
    const ly = lerp(c.y + 0.72 + lift, this.look.y, f);
    const lz = lerp(c.z, this.look.z, f);
    this.aim(c.x - Math.sin(a) * d, c.y + h, c.z - Math.cos(a) * d, lx, ly, lz);
  }

  /**
   * de dentro: em cima do capô ou, na moto, no capacete do piloto. `eye` = olhos dele em relação à moto, e `at` = onde
   * estão no mundo, quando ela está empinada ou atravessada no ar.
   */
  hood(dt, c, eye, at = null) {
    const s = Math.sin(c.yaw);
    const k = Math.cos(c.yaw);
    const speed = Math.hypot(c.vx, c.vz);
    const fast = smooth(18, 46, speed);
    const t = this.t * 9;
    const burn = c.burn ?? 0;
    const amp = 0.004 + fast * 0.008 + burn * 0.006 + this.shake ** 2 * 0.12;
    if (eye) {
      this.lens(lerp(86, 74, this.wide) + fast * 5 + burn * 6, dt, 3 + burn * 3);
      // o rosto gira com a moto em volta do ponto onde os pneus tocam o chão
      const sr = Math.sin(c.roll);
      const cr = Math.cos(c.roll);
      const left = eye.x * cr - eye.y * sr;
      const up = eye.x * sr + eye.y * cr;
      const sp = Math.sin(c.pitch);
      const ahead = eye.z + up * sp;
      const x = (at ? at.x : c.x + k * left + s * ahead) + noise2(t, 5.1) * amp;
      const y = (at ? at.y : c.y + up - eye.z * sp) + noise2(t, 2.2) * amp;
      const z = at ? at.z : c.z - s * left + k * ahead;
      // quem pilota olha para dentro da curva e mantém a cabeça quase em pé
      this.gaze = this.cut ? 0 : damp(this.gaze ?? 0, clamp((c.yawRate ?? 0) * 0.16, -0.2, 0.2), 5, dt);
      const a = c.yaw + this.gaze;
      this.aim(x, y, z, x + Math.sin(a) * 10, y - lerp(2.4, 2.2, this.wide) - sp * 7 + (c.lift ?? 0) * 2.2, z + Math.cos(a) * 10);
      this.cam.rotateZ(-c.roll * 0.42);
      return;
    }
    const [high, front] = this.kind.cam.eye;
    this.lens(lerp(72, 58, this.wide) + fast * 8 + burn * 7, dt, 3 + burn * 3);
    // em duas rodas a cabine sobe e deita junto
    const lean = (c.tilt ?? 0) * (c.tiltSide ?? 1);
    // alto o bastante para o corte da lente não atravessar o capô
    const y = c.y + high - Math.sin(c.pitch) * front + Math.sin(c.tilt ?? 0) * (this.kind.spec.half ?? 0) + noise2(t, 2.2) * amp;
    const x = c.x + s * front + noise2(t, 5.1) * amp;
    const z = c.z + k * front;
    this.aim(x, y, z, x + s * 10, y - 0.75 - Math.sin(c.pitch) * 9, z + k * 10);
    this.cam.rotateZ(-c.roll * 0.8 - lean * 0.75);
  }

  /** volta lenta em torno do veículo; o alvo fica no meio da parte livre da tela. */
  orbit(dt, c, track, { angle = 2.5, sway = 0.3, height = 1.25, size = 0.86, aim = 0.62, rate = 0.16, lens = 46, room = 0.72 } = {}) {
    const a0 = c.yaw + angle + Math.sin(this.t * rate) * sway;
    this.turn = this.cut || this.turn === undefined ? a0 : this.turn + wrapAngle(a0 - this.turn) * (1 - Math.exp(-3.2 * dt));
    // a folha do menu muda de tamanho de uma vez; o enquadramento acompanha macio
    for (const n of ['x', 'y', 'w', 'h']) this.open[n] = this.cut ? this.free[n] : damp(this.open[n], this.free[n], 7, dt);
    this.lens(lerp(lens, 36, this.wide), dt, 4);
    // distância que faz o carro ocupar `size` da largura livre, sem estourar a altura
    const v = Math.tan((this.cam.fov * Math.PI) / 360);
    const { w, h } = this.open;
    const { seen, min, lift } = this.kind.cam;
    const broad = seen[0] + Math.abs(Math.sin(this.turn - c.yaw)) * seen[1];
    const fit = Math.max(broad / (2 * v * this.aspect * w * size), seen[2] / (2 * v * h * room));
    const d = clamp(fit + 1.3, min, 15);
    this.far = this.cut ? d : damp(this.far, d, 3.5, dt);
    this.high = this.cut || this.high === undefined ? height + lift : damp(this.high, height + lift, 3.5, dt);
    this.mid = this.cut || this.mid === undefined ? aim + lift : damp(this.mid, aim + lift, 3.5, dt);
    const x = c.x - Math.sin(this.turn) * this.far;
    const z = c.z - Math.cos(this.turn) * this.far;
    const floor = track.heightAt(x, z, c.s) + 0.55;
    this.aim(x, Math.max(c.y + this.high + this.far * 0.05, floor), z, c.x, c.y + this.mid, c.z);
    this.offset();
    this.yaw = this.turn;
    this.y = c.y;
  }

  /**
   * close preso ao veículo, para mostrar uma técnica. tudo em metros a partir dele, medido no carro:
   * `at` = [direita, altura, frente] da câmera, `to` = para onde olha. `slide` = movimento durante o plano.
   * `see` = ponto da lataria que tem de aparecer: se o barranco tapa, a câmera sobe até enxergar.
   */
  shot(dt, c, track, { at, to, see, fov, slide = [0, 0, 0], steady = 0.5 }, k) {
    const yaw = this.cut || this.base === undefined ? c.yaw : this.base + wrapAngle(c.yaw - this.base) * (1 - Math.exp(-(2 + 8 * steady) * dt));
    this.base = yaw;
    this.y = this.cut ? c.y : damp(this.y, c.y, 10, dt);
    const s = Math.sin(yaw);
    const q = Math.cos(yaw);
    const place = (p) => {
      const [r, h, f] = fitTo(this.kind, p);
      return [c.x - q * r + s * f, this.y + h, c.z + s * r + q * f];
    };
    const a = place([at[0] + slide[0] * k, at[1] + slide[1] * k, at[2] + slide[2] * k]);
    const b = place(to);
    a[1] = Math.max(a[1], track.heightAt(a[0], a[2], c.s + at[2]) + 0.22);
    let lift = 0;
    if (see) {
      const p = place(see);
      for (let j = 1; j < 8; j++) {
        const f = j / 10;
        const ground = track.heightAt(lerp(a[0], p[0], f), lerp(a[2], p[2], f), c.s + at[2] * (1 - f)) + 0.1;
        lift = Math.max(lift, (ground - lerp(a[1], p[1], f)) / (1 - f));
      }
    }
    this.lift = this.cut ? lift : damp(this.lift ?? 0, lift, 5, dt);
    a[1] += Math.min(this.lift, 2.4);
    this.cam.fov = Array.isArray(fov) ? lerp(...fov, this.wide) : fov * lerp(1, 0.8, this.wide);
    const t = this.t * 6;
    const amp = 0.01 + this.shake ** 2 * 0.2;
    this.aim(a[0] + noise2(t, 3) * amp, a[1] + noise2(t, 8) * amp, a[2], ...b);
    this.yaw = c.yaw;
  }

  /** câmera solta num ponto do mundo, olhando para outro. `lens` = lente com a tela em pé e deitada, em graus na vertical. */
  cena(eye, to, [tall, wide], sway = 0.012) {
    this.cam.fov = lerp(tall, wide, this.wide);
    const t = this.t * 4.5;
    const amp = sway + this.shake ** 2 * 0.3;
    this.aim(eye[0] + noise2(t, 3) * amp, eye[1] + noise2(t, 8) * amp, eye[2] + noise2(t, 5) * amp, ...to);
    this.turn = undefined;
  }

  /** fecha o quadro: guarda o tempo e deixa o tremor passar. */
  end(dt) {
    this.t += dt;
    this.shake = damp(this.shake, 0, 5.5, dt);
    this.kick = damp(this.kick, 0, 7, dt);
    this.cut = false;
  }
}
