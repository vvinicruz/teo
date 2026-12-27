/** as câmeras do jogo: perseguição (igual à do vídeo), capô, giro da largada, volta da chegada, menu e closes das técnicas. */
import { clamp, damp, lerp, noise2, smooth, wrapAngle } from './util.js';

/** enquadramento do vídeo em pé: carro com ~58% da largura e horizonte a ~37% do topo. */
const CHASE = {
  perto: { tall: [6.3, 2.6, 60], wide: [5.7, 2.15, 47] },
  longe: { tall: [8.8, 3.5, 60], wide: [8.2, 3.0, 47] },
};

export class Camera {
  constructor(cam, V3) {
    this.cam = cam;
    this.mode = 'perto';
    this.look = new V3();
    this.pos = new V3();
    this.yaw = 0;
    this.y = 0;
    this.far = 6;
    this.shake = 0;
    this.kick = 0;
    this.t = 0;
    this.cut = true;
    /** parte livre da tela, fora do painel do menu: centro em -1..1 e tamanho em 0..1. */
    this.free = { x: 0, y: 0, w: 1, h: 1 };
    this.open = { ...this.free };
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
    const speed = Math.hypot(c.vx, c.vz);
    const dir = speed > 3 && c.speed > 0 ? Math.atan2(c.vx, c.vz) : c.yaw;
    // olha um pouco para onde o carro vai, e não só para onde aponta: derrapar aparece na tela
    const goal = c.yaw + clamp(wrapAngle(dir - c.yaw), -0.7, 0.7) * 0.42;
    const dist = lerp(p.tall[0], p.wide[0], this.wide);
    const up = lerp(p.tall[1], p.wide[1], this.wide);
    const fov = lerp(p.tall[2], p.wide[2], this.wide);
    const push = clamp(c.gLong ?? 0, -0.9, 0.7);
    if (this.cut) {
      this.yaw = goal;
      this.y = c.y;
      this.far = dist;
    } else {
      this.yaw += wrapAngle(goal - this.yaw) * (1 - Math.exp(-(4.2 + speed * 0.05) * dt));
      this.y = damp(this.y, c.y, c.airTime > 0.1 ? 4.5 : 9, dt);
      this.far = damp(this.far, dist + push * 0.75, 4, dt);
    }
    // a câmera nunca fica longe demais da altura do carro nem entra no chão
    this.y = clamp(this.y, c.y - 0.9, c.y + 0.9);
    const sx = Math.sin(this.yaw);
    const cz = Math.cos(this.yaw);
    let x = c.x - sx * this.far;
    let z = c.z - cz * this.far;
    const floor = track.heightAt(x, z, c.s - this.far);
    const y = Math.max(this.y + up, floor + 0.75);
    const fast = smooth(18, 46, speed);
    this.lens(fov + fast * lerp(9, 6, this.wide), dt, 3);
    const rough = c.contact > 0 ? fast * 0.35 + (c.off ?? 0) * smooth(4, 20, speed) * 0.9 : 0;
    const amp = 0.012 + rough * 0.045 + this.shake ** 2 * 0.42;
    const t = this.t * 7.3;
    x += noise2(t, 1.7) * amp;
    z += noise2(t, 9.1) * amp;
    const h = noise2(t * 1.2, 4.4) * amp;
    this.aim(x, y + h, z, c.x + sx * 6, this.y + 0.35 + h * 0.5, c.z + cz * 6);
    this.cam.rotateZ(clamp(-(c.gLat ?? 0) * 0.022, -0.03, 0.03) + noise2(t, 6.6) * amp * 0.12);
    if (race && race.state === 'largada') this.sweep(c, race.clock);
  }

  /** na contagem, sai da frente do carro e termina atrás dele. */
  sweep(c, clock) {
    const k = smooth(-3.5, -1.15, clock);
    if (k >= 1) return;
    const { cam } = this;
    const a = c.yaw + lerp(2.55, 0, k);
    const goal = { x: cam.position.x, y: cam.position.y, z: cam.position.z };
    const d = lerp(5.1, this.far, k);
    const h = lerp(1.15, goal.y - c.y, k);
    const lx = lerp(c.x, this.look.x, k);
    const ly = lerp(c.y + 0.72, this.look.y, k);
    const lz = lerp(c.z, this.look.z, k);
    this.aim(c.x - Math.sin(a) * d, c.y + h, c.z - Math.cos(a) * d, lx, ly, lz);
  }

  hood(dt, c) {
    const s = Math.sin(c.yaw);
    const k = Math.cos(c.yaw);
    const speed = Math.hypot(c.vx, c.vz);
    const fast = smooth(18, 46, speed);
    this.lens(lerp(72, 58, this.wide) + fast * 8, dt, 3);
    const t = this.t * 9;
    const amp = 0.004 + fast * 0.008 + this.shake ** 2 * 0.12;
    // alto o bastante para o corte da lente não atravessar o capô
    const y = c.y + 1.24 - Math.sin(c.pitch) * 0.6 + noise2(t, 2.2) * amp;
    const x = c.x + s * 0.6 + noise2(t, 5.1) * amp;
    const z = c.z + k * 0.6;
    this.aim(x, y, z, x + s * 10, y - 0.75 - Math.sin(c.pitch) * 9, z + k * 10);
    this.cam.rotateZ(-c.roll * 0.8);
  }

  /** volta lenta em torno do carro. `view` escolhe o ângulo; o alvo fica no meio da parte livre. */
  orbit(dt, c, track, { angle = 2.5, sway = 0.3, height = 1.25, size = 0.86, aim = 0.62, rate = 0.16 } = {}) {
    const a0 = c.yaw + angle + Math.sin(this.t * rate) * sway;
    this.turn = this.cut || this.turn === undefined ? a0 : this.turn + wrapAngle(a0 - this.turn) * (1 - Math.exp(-3.2 * dt));
    // a folha do menu muda de tamanho de uma vez; o enquadramento acompanha macio
    for (const n of ['x', 'y', 'w', 'h']) this.open[n] = this.cut ? this.free[n] : damp(this.open[n], this.free[n], 7, dt);
    const fov = lerp(46, 36, this.wide);
    this.lens(fov, dt, 4);
    // distância que faz o carro ocupar `size` da largura livre, sem estourar a altura
    const v = Math.tan((this.cam.fov * Math.PI) / 360);
    const { w, h } = this.open;
    const seen = 2.3 + Math.abs(Math.sin(this.turn - c.yaw)) * 1.9;
    const fit = Math.max(seen / (2 * v * this.aspect * w * size), 2.5 / (2 * v * h * 0.72));
    const d = clamp(fit + 1.3, 4.2, 15);
    this.far = this.cut ? d : damp(this.far, d, 3.5, dt);
    this.high = this.cut || this.high === undefined ? height : damp(this.high, height, 3.5, dt);
    const x = c.x - Math.sin(this.turn) * this.far;
    const z = c.z - Math.cos(this.turn) * this.far;
    const floor = track.heightAt(x, z, c.s) + 0.55;
    this.aim(x, Math.max(c.y + this.high + this.far * 0.05, floor), z, c.x, c.y + aim, c.z);
    this.offset();
    this.yaw = this.turn;
    this.y = c.y;
  }

  /**
   * close preso ao carro, para mostrar uma técnica. tudo em metros a partir do carro:
   * `at` = [direita, altura, frente] da câmera, `to` = para onde olha. `slide` = movimento durante o plano.
   * `see` = ponto do carro que tem de aparecer: se o barranco tapa, a câmera sobe até enxergar.
   */
  shot(dt, c, track, { at, to, see, fov, slide = [0, 0, 0], steady = 0.5 }, k) {
    const yaw = this.cut || this.base === undefined ? c.yaw : this.base + wrapAngle(c.yaw - this.base) * (1 - Math.exp(-(2 + 8 * steady) * dt));
    this.base = yaw;
    this.y = this.cut ? c.y : damp(this.y, c.y, 10, dt);
    const s = Math.sin(yaw);
    const q = Math.cos(yaw);
    const place = (r, h, f) => [c.x - q * r + s * f, this.y + h, c.z + s * r + q * f];
    const a = place(at[0] + slide[0] * k, at[1] + slide[1] * k, at[2] + slide[2] * k);
    const b = place(...to);
    a[1] = Math.max(a[1], track.heightAt(a[0], a[2], c.s + at[2]) + 0.22);
    let lift = 0;
    if (see) {
      const p = place(...see);
      for (let j = 1; j < 8; j++) {
        const f = j / 10;
        const ground = track.heightAt(lerp(a[0], p[0], f), lerp(a[2], p[2], f), c.s + at[2] * (1 - f)) + 0.1;
        lift = Math.max(lift, (ground - lerp(a[1], p[1], f)) / (1 - f));
      }
    }
    this.lift = this.cut ? lift : damp(this.lift ?? 0, lift, 5, dt);
    a[1] += Math.min(this.lift, 2.4);
    this.cam.fov = fov * lerp(1, 0.8, this.wide);
    const t = this.t * 6;
    const amp = 0.01 + this.shake ** 2 * 0.2;
    this.aim(a[0] + noise2(t, 3) * amp, a[1] + noise2(t, 8) * amp, a[2], ...b);
    this.yaw = c.yaw;
  }

  /** fecha o quadro: guarda o tempo e deixa o tremor passar. */
  end(dt) {
    this.t += dt;
    this.shake = damp(this.shake, 0, 5.5, dt);
    this.kick = damp(this.kick, 0, 7, dt);
    this.cut = false;
  }
}
