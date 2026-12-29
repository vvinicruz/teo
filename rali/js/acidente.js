/**
 * o acidente do começo da história: o carro tenta desviar da árvore, pega a ponta do tronco e capota. a partida é sempre a mesma,
 * e daí em diante é um bloco rígido batendo no chão, então termina sempre do mesmo jeito. só contas e câmera, sem gráficos.
 */
import { clamp, damp, lerp, smooth } from './util.js';

const PASSO = 1 / 480;
/** altura do centro de massa em relação ao chão embaixo das rodas. */
const MEIO = 0.52;
/** o quanto resiste a girar em volta de cada eixo do carro: para os lados, para cima e para a frente, dividido pela massa. */
const INERCIA = [1.75, 1.95, 0.42];
/** onde a lataria encosta no chão: [esquerda, altura, frente]. */
const QUINAS = [
  [0.86, 0.02, 1.36], [-0.86, 0.02, 1.36], [0.86, 0.02, -1.34], [-0.86, 0.02, -1.34],
  [0.9, 0.42, 1.95], [-0.9, 0.42, 1.95], [0.9, 0.5, -1.95], [-0.9, 0.5, -1.95],
  [0.84, 0.8, 1.6], [-0.84, 0.8, 1.6], [0.84, 0.92, -1.75], [-0.84, 0.92, -1.75],
  [0.96, 0.55, 0], [-0.96, 0.55, 0],
  [0.6, 1.36, 0.25], [-0.6, 1.36, 0.25], [0.6, 1.36, -0.95], [-0.6, 1.36, -0.95],
];
const QUIQUE = 0.16;
const ATRITO = 0.72;

/** os lugares da cena, em metros de pista e para o lado (direita positiva): de onde o carro vem, onde pega a ponta do tronco e a quantos m/s. */
export const CENA = { d: -2.9, bate: 838.5, lado: -0.1, vel: 33 };
/** o que o tronco faz com ele: para onde já estava virado, velocidade para a frente, para cima e para a direita, e giro nos eixos do carro. */
export const PANCADA = { guinada: -1.31, frente: 18.35, cima: 3.47, lado: 1.02, giro: [0.54, -0.51, -8.04] };
/** segundos da cena, contando da pancada: quando começa, quando o susto vira volante e quando a árvore encosta no chão. */
const VEM = -1.15;
const SUSTO = -0.74;
const CAIU = -0.16;
/** depois de parar de vez, quanto dura o silêncio, e quanto antes do fim a tela escurece. */
const SILENCIO = 5;
export const ESCURECE = 1.5;

/**
 * as tomadas: até que instante cada uma vai, a que passo o tempo corre nela (no começo e no fim), de onde a câmera olha, em
 * [metro da pista, para o lado, altura], o quanto ela acompanha o carro e a lente com a tela em pé e deitada.
 */
const TOMADAS = [
  { id: 'arvore', to: -0.32, slow: [0.42, 0.3], eye: [[866, 3, 0.6], [863, 2.8, 0.6]], look: 2.1, lens: [58, 40] },
  { id: 'pancada', to: 0.55, slow: [0.26, 0.32], eye: [[846.5, -3.4, 1.5], [847.3, -3.7, 1.3]], look: 0.75, lens: [62, 42] },
  { id: 'rola', to: 2, slow: [0.42, 0.55], eye: [[877, -2.6, 0.5], [878, -2.4, 0.55]], look: 0.6, lens: [44, 30] },
  { id: 'para', to: null, slow: [0.8, 0.95], eye: [[864, -5.6, 1.3], [865.5, -5.2, 1.1]], look: 0.4, lens: [58, 40] },
  { id: 'silencio', to: null, slow: [1, 1], eye: [[865.6, -6.6, 0.75], [868.4, -4.7, 0.42]], look: 0.55, lens: [56, 38] },
];

/** bloco rígido que quica no chão. os eixos dele no mundo: `l` = esquerda, `u` = cima, `f` = frente. */
export class Bloco {
  constructor(ground, { pos, vel, l, u, f, spin }) {
    Object.assign(this, { ground, c: [...pos], v: [...vel], l: [...l], u: [...u], f: [...f] });
    const w = (i) => l[i] * spin[0] + u[i] * spin[1] + f[i] * spin[2];
    this.w = [w(0), w(1), w(2)];
    /** batida mais forte deste passo, em m/s, e onde foi. */
    this.hit = 0;
    this.at = [0, 0, 0];
    this.touch = 0;
  }

  /** giro que uma força de torque `t` causa. */
  turn(t) {
    const { l, u, f } = this;
    const a = (t[0] * l[0] + t[1] * l[1] + t[2] * l[2]) / INERCIA[0];
    const b = (t[0] * u[0] + t[1] * u[1] + t[2] * u[2]) / INERCIA[1];
    const c = (t[0] * f[0] + t[1] * f[1] + t[2] * f[2]) / INERCIA[2];
    return [l[0] * a + u[0] * b + f[0] * c, l[1] * a + u[1] * b + f[1] * c, l[2] * a + u[2] * b + f[2] * c];
  }

  push(r, j) {
    const { v, w } = this;
    const k = this.turn(cruz(r, j));
    for (let i = 0; i < 3; i++) {
      v[i] += j[i];
      w[i] += k[i];
    }
  }

  step(dt) {
    const { c, v, w } = this;
    v[1] -= 9.81 * dt;
    for (let i = 0; i < 3; i++) c[i] += v[i] * dt;
    this.spin(dt);
    this.hit = 0;
    this.touch = 0;
    const down = [];
    let deep = 0;
    for (const [x, y, z] of QUINAS) {
      const h = y - MEIO;
      const r = [0, 1, 2].map((i) => this.l[i] * x + this.u[i] * h + this.f[i] * z);
      const pen = this.ground(c[0] + r[0], c[2] + r[2]) - c[1] - r[1];
      if (pen <= 0) continue;
      deep = Math.max(deep, pen);
      down.push(r);
    }
    for (let n = 0; n < 3; n++) for (const r of down) this.contact(r);
    c[1] += Math.max(0, deep - 0.01) * 0.12;
    this.touch = down.length;
    // terra fofa: raspando, vai parando
    if (down.length) for (let i = 0; i < 3; i++) w[i] *= 1 - 1.5 * dt;
  }

  contact(r) {
    const { v, w } = this;
    const s = cruz(w, r);
    const p = [v[0] + s[0], v[1] + s[1], v[2] + s[2]];
    if (p[1] >= 0) return;
    const a = cruz(this.turn(cruz(r, [0, 1, 0])), r);
    const jn = (-(1 + (p[1] < -1 ? QUIQUE : 0)) * p[1]) / (1 + a[1]);
    if (-p[1] > this.hit) {
      this.hit = -p[1];
      this.at = [this.c[0] + r[0], this.c[1] + r[1], this.c[2] + r[2]];
    }
    this.push(r, [0, jn, 0]);
    const slide = Math.hypot(p[0], p[2]);
    if (slide < 1e-4) return;
    const t = [p[0] / slide, 0, p[2] / slide];
    const b = cruz(this.turn(cruz(r, t)), r);
    const jt = Math.min(ATRITO * jn, slide / (1 + b[0] * t[0] + b[2] * t[2]));
    this.push(r, [-t[0] * jt, 0, -t[2] * jt]);
  }

  /** gira os eixos e acerta eles de novo, para não entortarem com o tempo. */
  spin(dt) {
    const { w } = this;
    for (const a of [this.u, this.f]) {
      const d = cruz(w, a);
      for (let i = 0; i < 3; i++) a[i] += d[i] * dt;
    }
    norma(this.f);
    const k = this.u[0] * this.f[0] + this.u[1] * this.f[1] + this.u[2] * this.f[2];
    for (let i = 0; i < 3; i++) this.u[i] -= this.f[i] * k;
    norma(this.u);
    this.l = cruz(this.u, this.f);
  }

  get speed() {
    return Math.hypot(...this.v);
  }

  /** onde o carro está, do jeito que o desenho entende: o ponto do chão embaixo dele e os três ângulos. */
  pose(out) {
    const { c, u, f, l } = this;
    out.x = c[0] - u[0] * MEIO;
    out.y = c[1] - u[1] * MEIO;
    out.z = c[2] - u[2] * MEIO;
    out.yaw = Math.atan2(f[0], f[2]);
    out.pitch = -Math.asin(clamp(f[1], -1, 1));
    out.roll = Math.atan2(l[1], u[1]);
    return out;
  }
}

const cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function norma(a) {
  const k = 1 / Math.hypot(...a);
  for (let i = 0; i < 3; i++) a[i] *= k;
}

export class Acidente {
  /** `race` = a corrida do prólogo, no instante em que a cena assume o volante. */
  constructor(race) {
    const { track } = race;
    this.race = race;
    this.track = track;
    this.tree = race.moving.find((h) => h.type === 'cai' && Math.abs(h.s - CENA.bate) < 6);
    this.lead(CAIU - VEM);
    const { spec } = race.player;
    /** onde fica cada roda, parada: [esquerda, frente]. */
    this.hubs = [[spec.half, spec.front], [-spec.half, spec.front], [spec.half, -spec.rear], [-spec.half, -spec.rear]];
    this.t = VEM;
    this.i = 0;
    this.cut = true;
    this.done = false;
    /** segundos de verdade desde o começo, e desde que o carro parou de vez. */
    this.real = 0;
    this.still = 0;
    this.rest = 0;
    this.bloco = null;
    this.spin = CENA.vel / spec.wheel;
    this.turn = 0;
    this.droop = 0;
    this.pose = {};
    this.v = [0, 0, 0];
    this.events = [];
    this.lamp = 1;
    this.place();
  }

  get take() {
    return TOMADAS[this.i];
  }

  /** deixa a árvore a `time` segundos de chegar ao chão. */
  lead(time) {
    const { race, tree } = this;
    const go = (n) => {
      race.arm(tree);
      Object.assign(tree, { state: 'movendo', rate: 0.42, angle: 0.02 });
      let k = 0;
      while (k < n && tree.bounces === 0) {
        race.moveHazards(1 / 120, tree);
        k++;
      }
      return k;
    };
    const all = go(2000);
    go(all - Math.round(time * 120));
    race.drain();
  }

  at(s, d, h) {
    const { track } = this;
    const p = track.toWorld(s, d, {});
    return [p.x, track.heightAt(p.x, p.z, s) + h, p.z];
  }

  /** antes da pancada: vem reto, vê a árvore, joga tudo para a direita e a traseira passa. */
  come() {
    const { track, pose } = this;
    const t = Math.min(this.t, 0);
    const s = CENA.bate + CENA.vel * t;
    const d = lerp(CENA.d, CENA.lado, smooth(SUSTO - 0.25, 0, t));
    const p = track.toWorld(s, d, {});
    const k = clamp((t - SUSTO) / -SUSTO, 0, 1);
    pose.x = p.x;
    pose.y = track.heightAt(p.x, p.z, s) + 0.02;
    pose.z = p.z;
    pose.yaw = p.th + PANCADA.guinada * k ** 1.7;
    pose.pitch = 0.035 * k;
    pose.roll = -0.09 * k;
    pose.s = s;
    pose.d = d;
    this.v = [Math.sin(p.th) * CENA.vel, 0, Math.cos(p.th) * CENA.vel];
    // pé no freio: as rodas travam
    this.spin = (CENA.vel / this.race.player.spec.wheel) * (1 - smooth(SUSTO, SUSTO + 0.2, t));
  }

  /** o tronco entra na conta: daqui em diante o carro é um bloco solto. */
  crash() {
    const { track } = this;
    const { guinada, frente, cima, lado, giro } = PANCADA;
    const p = track.toWorld(CENA.bate, CENA.lado, {});
    const yaw = p.th + guinada;
    const tx = Math.sin(p.th);
    const tz = Math.cos(p.th);
    // inteiro, porque é por ele que se procura o ponto da pista mais perto
    this.metro = Math.round(CENA.bate);
    this.bloco = new Bloco((x, z) => track.heightAt(x, z, this.metro), {
      pos: [p.x, track.heightAt(p.x, p.z, CENA.bate) + 0.62, p.z],
      vel: [tx * frente - tz * lado, cima, tz * frente + tx * lado],
      l: [Math.cos(yaw), 0, -Math.sin(yaw)], u: [0, 1, 0], f: [Math.sin(yaw), 0, Math.cos(yaw)],
      spin: giro,
    });
    // o motor dispara com as rodas no ar
    this.spin = 46;
    this.events.push({ type: 'pancada', x: p.x, z: p.z });
  }

  /** onde o carro está ao longo da pista. */
  near() {
    const { track, bloco: { c } } = this;
    let best = 1e9;
    for (let i = Math.max(0, this.metro - 3); i < this.metro + 6; i++) {
      const q = (track.x[i] - c[0]) ** 2 + (track.z[i] - c[2]) ** 2;
      if (q < best) {
        best = q;
        this.next = i;
      }
    }
    this.metro = this.next;
    return this.metro;
  }

  fall(to) {
    const { bloco } = this;
    this.debt = (this.debt ?? 0) + to;
    while (this.debt >= PASSO) {
      this.debt -= PASSO;
      bloco.step(PASSO);
      this.near();
      if (bloco.hit > 1.9 && this.t - (this.last ?? -1) > 0.13) {
        this.last = this.t;
        this.events.push({ type: 'chao', power: bloco.hit, x: bloco.at[0], y: bloco.at[1], z: bloco.at[2], v: [...bloco.v] });
      }
      this.still = bloco.speed < 0.15 && Math.hypot(...bloco.w) < 0.2 ? this.still + PASSO : 0;
    }
    bloco.pose(this.pose);
    this.v = bloco.v;
    this.pose.s = this.metro;
  }

  /** `dt` = segundos de verdade. devolve quanto a cena andou. */
  step(dt) {
    this.real += dt;
    const { take } = this;
    const from = this.i ? TOMADAS[this.i - 1].to ?? this.began : VEM;
    const k = clamp((this.t - from) / ((take.to ?? this.began + 2.6) - from), 0, 1);
    let go = dt * lerp(...take.slow, k);
    // a pancada cai sempre no mesmo instante, seja qual for o tamanho do quadro
    if (this.t < 0 && this.t + go >= 0) go = -this.t + 1e-6;
    this.t += go;
    if (this.t < 0) this.come();
    else if (!this.bloco) {
      this.come();
      this.crash();
    } else this.fall(go);
    this.turn += this.spin * go;
    this.spin = damp(this.spin, this.t > 2.4 ? 0 : 46, this.t > 2.4 ? 0.34 : 2, go);
    this.droop = this.bloco ? damp(this.droop, 0.11, 9, go) : 0;
    this.lamp = this.lights();
    if (this.i < 4 && this.still > 0.25) this.change(4);
    else if (take.to !== null && this.t >= take.to) this.change(this.i + 1);
    if (this.i === 4) this.rest += dt;
    if (this.rest >= SILENCIO) this.done = true;
    this.place();
    return go;
  }

  change(i) {
    this.i = i;
    this.began = this.t;
    this.cut = true;
    this.events.push({ type: 'tomada', id: TOMADAS[i].id });
  }

  /** os faróis falham depois da pancada, e no fim um deles insiste. */
  lights() {
    if (!this.bloco) return 1;
    const t = this.real;
    const bad = Math.sin(t * 31) * Math.sin(t * 17.3) > 0.55 || Math.sin(t * 5.1 + 1) > 0.93;
    return bad ? 0.12 : 0.8;
  }

  /** o que aconteceu desde a última vez. */
  drain() {
    const e = this.events;
    this.events = [];
    return e;
  }

  /** quanto a tela já escureceu, de 0 a 1. */
  get dark() {
    return smooth(SILENCIO - ESCURECE, SILENCIO - 0.2, this.rest);
  }

  /** o que o motor, os pneus e o vento fazem agora. */
  get noise() {
    const { t } = this;
    const speed = Math.hypot(...this.v);
    if (t < 0) return { rpm: 6400, throttle: t < SUSTO ? 0.9 : 0, boost: t < SUSTO ? 0.7 : 0, speed, slide: t < SUSTO ? 0 : 11, off: 0.2, air: false };
    return { rpm: lerp(7600, 900, smooth(0.9, 2.6, t)), throttle: 0.5 * (1 - smooth(0.7, 1.8, t)), boost: 0, speed: speed * 0.6, slide: 0, off: 0.8, air: this.bloco.touch === 0 };
  }

  /** leva o veículo da corrida para onde a cena manda: quem desenha, faz poeira e risca o chão olha para ele. */
  place() {
    const { pose, race } = this;
    const car = race.player;
    const { sin, cos } = Math;
    if (this.t < 0 && !this.bloco) this.come();
    Object.assign(car, {
      x: pose.x, y: pose.y, z: pose.z, yaw: pose.yaw, pitch: pose.pitch, roll: pose.roll, s: pose.s, d: pose.d ?? 0,
      vx: this.v[0], vy: this.v[1], vz: this.v[2], solid: true, lift: 0, tilt: 0, trick: 0, burn: 0, fallen: 0, landing: 0,
      airTime: this.bloco ? 1 : 0, contact: this.bloco ? 0 : 4, gLong: 0, gLat: 0, wheelSteer: -0.42 * smooth(SUSTO, SUSTO + 0.18, this.t),
      throttle: this.noise.throttle, input: { ...car.input, brake: this.t > SUSTO && !this.bloco ? 1 : 0 },
    });
    // os três eixos do carro, na mesma ordem do desenho
    const [sy, ky, sp, kp, sr, kr] = [sin(pose.yaw), cos(pose.yaw), sin(pose.pitch), cos(pose.pitch), sin(pose.roll), cos(pose.roll)];
    const l = [ky * kr + sy * sp * sr, kp * sr, -sy * kr + ky * sp * sr];
    const u = [-ky * sr + sy * sp * kr, kp * kr, sy * sr + ky * sp * kr];
    const f = [sy * kp, -sp, ky * kp];
    car.speed = this.v[0] * f[0] + this.v[1] * f[1] + this.v[2] * f[2];
    car.wheels.forEach((w, i) => {
      const [side, front] = this.hubs[i];
      const low = -this.droop;
      w.x = pose.x + l[0] * side + u[0] * low + f[0] * front;
      w.y = pose.y + l[1] * side + u[1] * low + f[1] * front;
      w.z = pose.z + l[2] * side + u[2] * low + f[2] * front;
      w.angle = this.turn * (i % 2 ? 1 : 0.7);
      w.spin = this.spin;
      w.load = this.bloco ? 0 : w.load || 3000;
      w.slide = this.bloco ? 0 : 11 * smooth(SUSTO, SUSTO + 0.25, this.t);
    });
  }

  /** aponta a câmera. `me` = o carro como aparece na tela. */
  film(camera, me) {
    const { take, cut } = this;
    if (cut) camera.snap();
    this.cut = false;
    const from = this.i ? this.began : VEM;
    const k = this.i === 4 ? smooth(0, SILENCIO, this.rest) : clamp((this.t - from) / ((take.to ?? from + 2.6) - from), 0, 1);
    const a = this.at(...take.eye[0]);
    const b = this.at(...take.eye[1]);
    const up = Math.cos(me.roll) * Math.cos(me.pitch);
    // o meio do carro, de pé ou de cabeça para baixo
    const to = [me.x, me.y + take.look * Math.sign(up || 1) * Math.abs(up), me.z];
    // o olhar corre um pouco atrás dele
    if (cut || !this.eyes) this.eyes = to;
    else this.eyes = this.eyes.map((v, i) => lerp(v, to[i], 0.4));
    camera.cena(a.map((v, i) => lerp(v, b[i], k)), this.eyes, take.lens, this.i === 4 ? 0.02 : 0.012);
  }
}
