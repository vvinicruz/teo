/**
 * o fantasma: a corrida do seu melhor tempo, gravada para andar transparente ao seu lado.
 *
 * são dez retratos por segundo, com posição, inclinação e manobra em 16 bytes cada. entre um e outro a curva é refeita na conta,
 * então uma corrida inteira cabe em uns 20 kb. aqui só há conta: quem desenha é a garagem, e quem guarda é a guarda.
 */
import { acrobacia, eixos } from './gfx/acrobacia.js';
import { STEP } from './race.js';
import { clamp, lerp, wrapAngle } from './util.js';

/** um retrato a cada tantos passos da física, e quanto isso dá em segundos. */
const PASSOS = 12;
const DT = PASSOS * STEP;
const BYTES = 16;
const FORMATO = 1;
/** quem anda mais do que isto entre dois retratos foi levado de volta para a pista: ali não há caminho para refazer. */
const PULO = 9;
/** corrida mais comprida do que isto não vira fantasma. */
const LIMITE = 6000;

/** quanto vale um degrau de cada medida gravada. */
const GRAU = { y: 0.01, yaw: 0.0001, s: 0.1, tilt: 0.0125, steer: 0.0125, lift: 0.006, trick: 0.005 };

export class Gravacao {
  constructor() {
    this.list = [];
    this.n = 0;
  }

  /** chamado a cada passo da física, com a corrida valendo. */
  step(car) {
    if (this.n++ % PASSOS === 0) this.shot(car, 0);
  }

  /** `ahead` = quantos segundos à frente deste instante o retrato vale. */
  shot(c, ahead) {
    // a caminhonete não empina nem tira as mãos: o mesmo lugar do pacote guarda o quanto ela está em duas rodas
    const { edge } = c.spec;
    this.list.push({
      x: c.x + c.vx * ahead, y: c.y, z: c.z + c.vz * ahead, yaw: wrapAngle(c.yaw + c.yawRate * ahead), s: c.s + c.speed * ahead,
      pitch: c.pitch, roll: c.roll, steer: c.wheelSteer ?? 0, lift: edge ? c.tilt : c.lift, trick: c.trick, twist: edge ? c.tiltSide : c.twist,
      air: c.airTime > 0.06, down: c.fallen > 0, brake: c.input.brake > 0.1,
    });
  }

  /** na linha de chegada: completa o último retrato e devolve o pacote que vai ser guardado. */
  close(car, time, { model, paint }) {
    this.shot(car, (Math.ceil(this.n / PASSOS) * PASSOS - this.n) * STEP);
    if (this.list.length > LIMITE) return null;
    return { v: FORMATO, n: car.track.n, time, model, paint, ...pack(this.list) };
  }
}

function pack(list) {
  const span = (k) => {
    const v = list.map((q) => q[k]);
    const a = Math.min(...v);
    const b = Math.max(...v);
    return [Math.round((a + b) / 2), (b - a) / 2 + 1];
  };
  const [cx, rx] = span('x');
  const [cz, rz] = span('z');
  const grid = Math.ceil((Math.max(rx, rz) / 32000) * 1e4) / 1e4;
  const bytes = new Uint8Array(list.length * BYTES);
  const view = new DataView(bytes.buffer);
  const i16 = (o, v) => view.setInt16(o, clamp(Math.round(v), -32768, 32767));
  const i8 = (o, v) => view.setInt8(o, clamp(Math.round(v), -128, 127));
  const u8 = (o, v) => view.setUint8(o, clamp(Math.round(v), 0, 255));
  list.forEach((q, i) => {
    const o = i * BYTES;
    i16(o, (q.x - cx) / grid);
    i16(o + 2, (q.z - cz) / grid);
    i16(o + 4, q.y / GRAU.y);
    i16(o + 6, q.yaw / GRAU.yaw);
    view.setUint16(o + 8, clamp(Math.round(q.s / GRAU.s), 0, 65535));
    i8(o + 10, q.pitch / GRAU.tilt);
    i8(o + 11, q.roll / GRAU.tilt);
    i8(o + 12, q.steer / GRAU.steer);
    u8(o + 13, q.lift / GRAU.lift);
    u8(o + 14, q.trick / GRAU.trick);
    u8(o + 15, q.air + q.down * 2 + q.brake * 4 + (q.twist + 1) * 8);
  });
  let text = '';
  for (const b of bytes) text += String.fromCharCode(b);
  return { at: [cx, cz, grid], data: btoa(text) };
}

function unpack({ at, data }) {
  const [cx, cz, grid] = at;
  const text = atob(data);
  const view = new DataView(Uint8Array.from(text, (c) => c.charCodeAt(0)).buffer);
  return Array.from({ length: Math.floor(view.byteLength / BYTES) }, (_, i) => {
    const o = i * BYTES;
    const f = view.getUint8(o + 15);
    return {
      x: cx + view.getInt16(o) * grid, z: cz + view.getInt16(o + 2) * grid, y: view.getInt16(o + 4) * GRAU.y, yaw: view.getInt16(o + 6) * GRAU.yaw,
      s: view.getUint16(o + 8) * GRAU.s, pitch: view.getInt8(o + 10) * GRAU.tilt, roll: view.getInt8(o + 11) * GRAU.tilt, steer: view.getInt8(o + 12) * GRAU.steer,
      lift: view.getUint8(o + 13) * GRAU.lift, trick: view.getUint8(o + 14) * GRAU.trick, air: f & 1, down: (f >> 1) & 1, brake: !!(f & 4), twist: (f >> 3) - 1,
    };
  });
}

const near = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.z - b.z) < PULO;
/** curva que passa por `b` e `c`, com a direção tirada dos vizinhos. */
const curve = (a, b, c, d, k) => b + 0.5 * k * (c - a + k * (2 * a - 5 * b + 4 * c - d + k * (3 * (b - c) + d - a)));

export class Fantasma {
  /** lê o pacote guardado. devolve nulo se ele estiver estragado ou não servir para este percurso. */
  static open(raw, track) {
    try {
      if (raw?.v !== FORMATO || raw.n !== track.n || !(raw.time > 5) || !raw.at.every(Number.isFinite)) return null;
      const list = unpack(raw);
      const ok = list.length * DT >= raw.time && list.at(-1).s >= track.finishS - 2;
      return ok ? new Fantasma(raw, list) : null;
    } catch {
      return null;
    }
  }

  constructor({ time, model, paint }, list) {
    this.time = time;
    this.model = model;
    this.paint = paint;
    this.list = list;
    /** até onde ele já tinha chegado em cada retrato. dar ré ou voltar para a pista não desfaz o caminho. */
    this.reach = new Float32Array(list.length);
    list.forEach((q, i) => {
      this.reach[i] = Math.max(q.s, i ? this.reach[i - 1] : 0);
    });
    this.body = { wheels: [{}, {}, {}, {}] };
    this.show = { wheels: [{}, {}, {}, {}] };
    this.turn = 0;
    this.up = {};
    this.front = {};
  }

  /** as medidas do modelo gravado: onde ficam as rodas dele. */
  fit(spec) {
    this.spec = spec;
    const { half } = spec;
    this.show.wheels.length = half ? 4 : 2;
    this.spots = half ? [[half, spec.front], [-half, spec.front], [half, -spec.rear], [-half, -spec.rear]] : [[0, spec.front], [0, -spec.rear]];
  }

  /** em que segundo ele passou pelo metro `s` da pista. */
  timeAt(s) {
    const { reach } = this;
    let a = 0;
    let b = reach.length - 1;
    if (s <= reach[0]) return 0;
    if (s >= reach[b]) return this.time;
    while (b - a > 1) {
      const m = (a + b) >> 1;
      if (reach[m] < s) a = m;
      else b = m;
    }
    return (a + (s - reach[a]) / Math.max(1e-6, reach[b] - reach[a])) * DT;
  }

  /** onde ele estava no segundo `t` da corrida, pronto para desenhar. nulo = já cruzou a chegada. */
  pose(t, dt) {
    if (t >= this.time) return null;
    const { list, body, up, front, spec } = this;
    const f = clamp(t, 0, this.time) / DT;
    const i = Math.min(Math.floor(f), list.length - 2);
    const p = list[i];
    let q = list[i + 1];
    let k = f - i;
    if (!near(p, q)) {
      q = p;
      k = 0;
    }
    // sem vizinho de um lado (largada, chegada, volta para a pista), segue reto
    const before = i > 0 && near(list[i - 1], p) ? list[i - 1] : null;
    const after = i + 2 < list.length && near(q, list[i + 2]) ? list[i + 2] : null;
    for (const a of ['x', 'y', 'z']) body[a] = curve(before ? before[a] : 2 * p[a] - q[a], p[a], q[a], after ? after[a] : 2 * q[a] - p[a], k);
    for (const a of ['s', 'pitch', 'roll', 'steer', 'lift', 'trick']) body[a] = lerp(p[a], q[a], k);
    body.yaw = p.yaw + wrapAngle(q.yaw - p.yaw) * k;
    body.twist = p.trick > q.trick ? p.twist : q.twist;
    body.airTime = p.air ? 1 : 0;
    body.fallen = p.down;
    body.brake = p.brake;
    body.speed = t < 0 ? 0 : Math.hypot(q.x - p.x, q.z - p.z) / DT;
    body.dirt = 0.1;
    this.turn += (body.speed / spec.wheel) * dt;
    eixos(body, up, front);
    this.spots.forEach(([side, along], n) => {
      const w = body.wheels[n];
      // para a esquerda = para cima vezes para a frente
      w.x = body.x + front.x * along + (up.y * front.z - up.z * front.y) * side;
      w.y = body.y + front.y * along + (up.z * front.x - up.x * front.z) * side;
      w.z = body.z + front.z * along + (up.x * front.y - up.y * front.x) * side;
      w.angle = this.turn;
      w.spin = body.speed / spec.wheel;
    });
    if (spec.edge) {
      body.tilt = body.lift;
      body.tiltSide = p.lift > q.lift ? p.twist : q.twist;
      body.lift = 0;
    }
    return spec.lean || spec.edge ? acrobacia(body, spec, this.show) : body;
  }
}
