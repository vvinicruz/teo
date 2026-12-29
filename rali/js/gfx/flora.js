/**
 * árvores, folhagem e capim. de perto é geometria; de longe, um "retrato" da mesma árvore
 * fotografado de 8 ângulos na hora de carregar. a sombra também usa um retrato, visto do sol.
 */
import * as THREE from '../../vendor/three-0.187.0.min.js';
import { TAU, clamp, lerp, rng } from '../util.js';
import { BASE, HEAD, LIGHT, OUT, PACK, SKY, VS_COMMON } from './glsl.js';
import { retire } from './textures.js';

/** monta malhas vértice a vértice. ext = (tipo, oclusão, balanço, neve). */
export class Mesher {
  constructor() {
    this.pos = [];
    this.nor = [];
    this.uv = [];
    this.ext = [];
    this.idx = [];
  }

  v(p, n, u, v, kind, ao = 1, sway = 0, snow = 0) {
    this.pos.push(p[0], p[1], p[2]);
    this.nor.push(n[0], n[1], n[2]);
    this.uv.push(u, v);
    this.ext.push(kind, ao, sway, snow);
    return this.pos.length / 3 - 1;
  }

  tri(a, b, c) {
    this.idx.push(a, b, c);
  }

  /** galho ou tronco: anel de vértices ao longo de uma curva. `rib(ângulo)` deforma a seção. */
  tube(points, radii, sides, kind, { ao = () => 1, sway = () => 0, rib = null, vScale = 1, cap = false } = {}) {
    const n = points.length;
    let ref = [1, 0, 0];
    let prev = null;
    let len = 0;
    for (let i = 0; i < n; i++) {
      const a = points[Math.max(0, i - 1)];
      const b = points[Math.min(n - 1, i + 1)];
      const t = norm(sub(b, a));
      if (Math.abs(dot(t, ref)) > 0.9) ref = [0, 0, 1];
      const x = norm(cross(ref, t));
      const y = cross(t, x);
      ref = y;
      if (i) len += dist(points[i], points[i - 1]);
      const ring = [];
      for (let k = 0; k <= sides; k++) {
        const q = (k / sides) * TAU;
        const dir = add(mul(x, Math.cos(q)), mul(y, Math.sin(q)));
        const g = rib ? rib(q) : 1;
        ring.push(this.v(add(points[i], mul(dir, radii[i] * g)), dir, k / sides, len * vScale, kind, ao(i / (n - 1), q), sway(i / (n - 1))));
      }
      if (prev) for (let k = 0; k < sides; k++) this.idx.push(prev[k], ring[k], prev[k + 1], prev[k + 1], ring[k], ring[k + 1]);
      prev = ring;
      if (cap && i === n - 1) {
        const c = this.v(points[i], t, 0.5, 0, kind, 1, sway(1));
        const m = ring.map((q) => this.v([this.pos[q * 3], this.pos[q * 3 + 1], this.pos[q * 3 + 2]], t, 0.5, 0, kind === 0 ? 3 : kind, 1, sway(1)));
        for (let k = 0; k < sides; k++) this.idx.push(c, m[k], m[k + 1]);
      }
    }
    return this;
  }

  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.nor), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.uv), 2));
    g.setAttribute('aExt', new THREE.BufferAttribute(new Float32Array(this.ext), 4));
    g.setIndex(this.pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    return g;
  }
}
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const norm = (a) => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const mixv = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** quadrante do atlas de folhas: q = 0..3. */
const cellUv = (q, u, v) => [(q % 2) * 0.5 + 0.004 + u * 0.492, (q < 2 ? 0.5 : 0) + 0.004 + v * 0.492];

// ------------------------------------------------------------------ modelos (altura = 1)

/** ramo caído de abeto: tira dobrada no meio, a neve pousa em cima. */
export function bough(m, base, a, len, { rise, droop, fold, width, segs, q, ao0, ao1, top }) {
  const dir = [Math.cos(a), 0, Math.sin(a)];
  const side = [-Math.sin(a), 0, Math.cos(a)];
  let prev = null;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const y = len * (rise * t - droop * t * t);
    const c = [base[0] + dir[0] * len * t, base[1] + y, base[2] + dir[2] * len * t];
    const w = len * width * (1 - 0.25 * t);
    const ao = lerp(ao0, ao1, t);
    const sw = top * 0.6 + t * 0.4;
    const slope = rise - 2 * droop * t;
    const up = norm([-dir[0] * slope, 1, -dir[2] * slope]);
    const row = [];
    for (const sgn of [-1, 0, 1]) {
      const p = [c[0] + side[0] * w * sgn * Math.cos(fold), c[1] - Math.abs(sgn) * w * Math.sin(fold), c[2] + side[2] * w * sgn * Math.cos(fold)];
      const nn = norm(add(add(mul(up, 0.9), mul(side, sgn * 0.75)), mul(dir, 0.45 + 0.35 * t)));
      const [u, v] = cellUv(q, t, 0.5 + sgn * 0.5);
      row.push(m.v(p, nn, u, v, 1, ao * (sgn ? 1 : 0.92), sw, 1));
    }
    if (prev) for (let k = 0; k < 2; k++) m.idx.push(prev[k], row[k], prev[k + 1], prev[k + 1], row[k], row[k + 1]);
    prev = row;
  }
}

function spruce(seed, { levels, wide, sparse = 0, segs = 3 }) {
  const r = rng(seed);
  const m = new Mesher();
  const lean = [r.range(-0.012, 0.012), r.range(-0.012, 0.012)];
  const axis = (y) => [lean[0] * y * y * 2, y, lean[1] * y * y * 2];
  const pts = [-0.03, 0.12, 0.35, 0.6, 0.85, 0.97].map(axis);
  m.tube(pts, [0.017, 0.0145, 0.011, 0.0075, 0.0035, 0.001], 7, 0, { ao: (t) => lerp(0.45, 0.8, t), sway: (t) => t * 0.6, vScale: 5 });
  let turn = r() * TAU;
  for (let l = 0; l < levels; l++) {
    const t = l / (levels - 1);
    const y = lerp(0.075, 0.975, t ** 0.93) + r.range(-0.007, 0.007);
    const R = wide * (1 - t) ** 0.86 * (0.9 + 0.16 * Math.sin(l * 2.4 + seed)) + 0.02;
    const count = Math.round(lerp(8.6, 5, t));
    for (let k = 0; k < count; k++) {
      if (r() < sparse * (1 - t)) continue;
      turn += TAU / count + r.range(-0.22, 0.22);
      const len = R * r.range(0.72, 1.16);
      bough(m, axis(y + r.range(-0.006, 0.006)), turn, len, {
        rise: lerp(0.02, 0.5, t ** 1.8) + r.range(-0.1, 0.1), droop: lerp(0.56, 0.5, t) + r.range(-0.12, 0.14),
        fold: r.range(0.55, 0.95), width: lerp(0.4, 0.5, t), segs: t > 0.75 ? 2 : segs, q: r() < 0.5 ? 0 : 1,
        ao0: 0.16 + 0.2 * t, ao1: 0.86 + 0.14 * t, top: t,
      });
    }
  }
  // ponta fina
  for (let k = 0; k < 3; k++) bough(m, axis(0.945), (k / 3) * TAU, 0.02, { rise: 2.7, droop: 0.05, fold: 0.2, width: 0.5, segs: 1, q: 0, ao0: 0.85, ao1: 1, top: 1 });
  return m;
}

/** folha ou cacho de folhas: um cartão virado para fora da copa. */
export function leafCard(m, c, out, size, q, ao, sway, r, tilt = 0.5) {
  const nrm = norm(add(out, [r.range(-tilt, tilt), r.range(-tilt, tilt), r.range(-tilt, tilt)]));
  let x = cross(Math.abs(nrm[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], nrm);
  x = norm(x);
  let y = cross(nrm, x);
  const a = r() * TAU;
  const X = add(mul(x, Math.cos(a)), mul(y, Math.sin(a)));
  y = add(mul(x, -Math.sin(a)), mul(y, Math.cos(a)));
  const s = size * 0.5;
  // dobra leve no meio, para não parecer papelão
  const mid = add(c, mul(nrm, size * 0.13));
  const ids = [];
  for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const [u, v] = cellUv(q, i * 0.5 + 0.5, j * 0.5 + 0.5);
    ids.push(m.v(add(c, add(mul(X, i * s), mul(y, j * s))), out, u, v, 1, ao * 0.92, sway));
  }
  const [u, v] = cellUv(q, 0.5, 0.5);
  const k = m.v(mid, out, u, v, 1, ao, sway);
  for (let i = 0; i < 4; i++) m.idx.push(k, ids[i], ids[(i + 1) % 4]);
}

function broadleaf(seed, { blobs, trunk, size, cards, card, q = 0, up = 0.5 }) {
  const r = rng(seed);
  const m = new Mesher();
  const bend = [r.range(-0.07, 0.07), r.range(-0.07, 0.07)];
  const axis = (y) => [bend[0] * Math.sin(y * 2.6), y, bend[1] * Math.sin(y * 2.6)];
  const pts = [];
  for (let i = 0; i <= 5; i++) pts.push(axis(lerp(-0.03, trunk, i / 5)));
  m.tube(pts, [0.036, 0.022, 0.018, 0.0165, 0.015, 0.013], 8, 0, { ao: (t) => lerp(0.6, 0.75, t), sway: (t) => t * trunk * 0.5, vScale: 6, rib: (a) => 1 + 0.12 * Math.sin(a * 5 + seed) });
  const top = axis(trunk);
  const centers = [];
  for (let k = 0; k < blobs; k++) {
    const a = k * 2.39996 + r.range(-0.3, 0.3);
    const e = k === 0 ? 0 : r.range(0.45, 1);
    const c = [top[0] + Math.cos(a) * size * 1.12 * e, lerp(trunk + 0.03, 0.9 - size * 0.3, k === 0 ? 1 : r() ** up), top[2] + Math.sin(a) * size * 1.12 * e];
    centers.push(c);
    const from = axis(trunk * r.range(0.78, 1));
    const half = mixv(from, c, 0.5);
    half[1] -= 0.02;
    m.tube([from, half, c], [0.0095, 0.007, 0.003], 5, 0, { ao: () => 0.55, sway: (t) => lerp(trunk * 0.5, 0.7, t), vScale: 6 });
  }
  for (const c of centers) {
    const R = size * r.range(0.62, 0.95);
    for (let i = 0; i < cards; i++) {
      const u = r() * 2 - 1;
      const a = r() * TAU;
      const h = Math.sqrt(1 - u * u);
      const d = [h * Math.cos(a), u * 0.92 + 0.1, h * Math.sin(a)];
      const k = r.range(0.72, 1.04);
      const p = [c[0] + d[0] * R * k, c[1] + d[1] * R * 0.74 * k, c[2] + d[2] * R * k];
      const o = norm([d[0], d[1] * 1.1 + 0.25, d[2]]);
      const inner = clamp((p[1] - trunk) / (1 - trunk), 0, 1);
      leafCard(m, p, o, card * r.range(0.8, 1.25), q, lerp(0.34, 1, clamp(0.35 + d[1] * 0.45 + inner * 0.4, 0, 1)), 0.75, r);
    }
  }
  return m;
}

/** folha comprida curvada (palmeira, samambaia). */
export function frond(m, base, a, len, rise, droop, width, q, r, ao0 = 0.5, sway0 = 0.5, segs = 5) {
  const dir = [Math.cos(a), 0, Math.sin(a)];
  const side = [-Math.sin(a), 0, Math.cos(a)];
  let prev = null;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const c = [base[0] + dir[0] * len * t * (1 - 0.16 * t), base[1] + len * (rise * t - droop * t * t), base[2] + dir[2] * len * t * (1 - 0.16 * t)];
    const slope = rise - 2 * droop * t;
    const up = norm([-dir[0] * slope, 1, -dir[2] * slope]);
    const row = [];
    for (const g of [-1, 0, 1]) {
      const w = len * width;
      const p = [c[0] + side[0] * w * g * 0.85, c[1] - Math.abs(g) * w * 0.52, c[2] + side[2] * w * g * 0.85];
      const [u, v] = cellUv(q, t, 0.5 + g * 0.5);
      row.push(m.v(p, norm(add(up, mul(side, g * 0.55))), u, v, 1, lerp(ao0, 1, t), sway0 + t * 0.6));
    }
    if (prev) for (let k = 0; k < 2; k++) m.idx.push(prev[k], row[k], prev[k + 1], prev[k + 1], row[k], row[k + 1]);
    prev = row;
  }
}

/** `trunk` = até que altura vai o tronco; `frond` = tamanho das folhas. */
function palm(seed, { trunk = 0.735, frond: grow = 1 } = {}) {
  const r = rng(seed);
  const m = new Mesher();
  const b = r.range(-0.1, 0.1);
  const axis = (y) => [b * y * y, y, b * 0.6 * y * y];
  const pts = [];
  for (let i = 0; i <= 6; i++) pts.push(axis(lerp(-0.03, trunk + 0.005, i / 6)));
  m.tube(pts, [0.022, 0.0165, 0.014, 0.0135, 0.013, 0.0125, 0.017], 8, 0, { ao: (t) => lerp(0.8, 0.5, t), sway: (t) => t * 0.6, vScale: 9 });
  const top = axis(trunk);
  for (let k = 0; k < 19; k++) {
    const t = k / 18;
    frond(m, top, k * 2.39996, r.range(0.34, 0.44) * grow, lerp(1.35, -0.1, t), 1, 0.2, 1, r, 0.45, 0.6, 5);
  }
  return m;
}

function fern(seed) {
  const r = rng(seed);
  const m = new Mesher();
  for (let k = 0; k < 13; k++) frond(m, [r.range(-0.04, 0.04), 0, r.range(-0.04, 0.04)], k * 2.39996, r.range(0.7, 1.0), r.range(1.0, 1.9), r.range(1.05, 1.5), 0.2, k % 3 === 0 ? 1 : 2, r, 0.3, 0.1, 5);
  return m;
}

function cactus(seed) {
  const r = rng(seed);
  const m = new Mesher();
  const rib = (a) => 1 + 0.17 * Math.cos(a * 8);
  const col = (pts, rad) => {
    const n = pts.length;
    m.tube(pts, pts.map((_, i) => (i === n - 1 ? rad * 0.25 : i === n - 2 ? rad * 0.86 : rad * (i === 0 ? 0.86 : 1))), 24, 2, { rib, ao: (t, a) => (0.55 + 0.45 * smooth01(Math.cos(a * 8) * 0.5 + 0.5)) * lerp(0.7, 1, Math.min(1, t * 3)), sway: () => 0 });
  };
  col([[0, -0.03, 0], [0.004, 0.25, 0], [0, 0.55, 0.005], [0.006, 0.82, 0], [0.006, 0.97, 0], [0.006, 1, 0]], 0.047);
  const arms = 5 + Math.floor(r() * 4);
  for (let k = 0; k < arms; k++) {
    const a = k * 2.39996 + r();
    const y = r.range(0.22, 0.55);
    const out = r.range(0.12, 0.2);
    const top = Math.min(0.97, y + r.range(0.22, 0.5));
    const X = Math.cos(a);
    const Z = Math.sin(a);
    col([[X * 0.02, y, Z * 0.02], [X * out * 0.7, y + 0.015, Z * out * 0.7], [X * out, y + 0.08, Z * out], [X * (out + 0.012), (y + top) / 2, Z * (out + 0.012)], [X * (out + 0.02), top - 0.03, Z * (out + 0.02)], [X * (out + 0.02), top, Z * (out + 0.02)]], r.range(0.03, 0.038));
  }
  return m;
}
const smooth01 = (x) => x * x * (3 - 2 * x);

/** árvore retorcida do cerrado, quase sem folha. */
function drytree(seed, { leafQ = 1, leaves = 1, card = 0.17, depth = 4 } = {}) {
  const r = rng(seed);
  const m = new Mesher();
  const grow = (p, d, len, rad, lvl) => {
    const pts = [p];
    let q = p;
    let e = d;
    const seg = lvl === depth ? 4 : 3;
    for (let i = 0; i < seg; i++) {
      e = norm(add(e, [r.range(-0.34, 0.34), r.range(-0.1, 0.26), r.range(-0.34, 0.34)]));
      q = add(q, mul(e, len / seg));
      pts.push(q);
    }
    m.tube(pts, pts.map((_, i) => rad * (1 - (i / seg) * 0.42)), lvl > 2 ? 7 : 4, 0, { ao: () => lerp(1, 0.75, lvl / depth), sway: (t) => (depth - lvl + t) * 0.16, vScale: 8 });
    if (lvl <= 1) {
      const c = Math.round(3 * leaves);
      for (let k = 0; k < c; k++) leafCard(m, add(q, [r.range(-0.05, 0.05), r.range(-0.03, 0.05), r.range(-0.05, 0.05)]), norm(add(e, [0, 0.6, 0])), card * r.range(0.75, 1.3), leafQ, r.range(0.65, 1), 0.7, r, 0.8);
      if (lvl === 0) return;
    }
    const kids = lvl === depth ? 3 : r() < 0.6 ? 2 : 3;
    for (let k = 0; k < kids; k++) {
      const a = r() * TAU;
      grow(pts[Math.max(1, seg - (k % 2))], norm(add(mul(e, 0.8), [Math.cos(a) * 0.85, r.range(0.0, 0.5), Math.sin(a) * 0.85])), len * r.range(0.6, 0.78), rad * 0.6, lvl - 1);
    }
  };
  grow([0, -0.03, 0], [0.06, 1, 0], 0.4, 0.034, depth);
  let top = 0;
  for (let i = 1; i < m.pos.length; i += 3) top = Math.max(top, m.pos[i]);
  for (let i = 0; i < m.pos.length; i++) m.pos[i] /= top;
  return m;
}

function shrub(seed, q) {
  const r = rng(seed);
  const m = new Mesher();
  for (let k = 0; k < 26; k++) {
    const a = r() * TAU;
    const e = Math.sqrt(r());
    const h = r();
    const p = [Math.cos(a) * e * 0.62, 0.14 + h * 0.62 * (1.1 - e * 0.6), Math.sin(a) * e * 0.62];
    leafCard(m, p, norm([p[0], p[1] * 0.8 + 0.25, p[2]]), r.range(0.42, 0.62), q, 0.35 + 0.65 * clamp(p[1] * 1.3, 0, 1), 0.3, r, 0.7);
  }
  return m;
}

/** os modelos de cada mapa, na mesma ordem das espécies em world.js. `box` = largura do retrato / altura. */
export function floraModels(mapId) {
  if (mapId === 'serra') {
    return [
      { mesh: spruce(11, { levels: 27, wide: 0.2 }), box: 0.56 },
      { mesh: spruce(47, { levels: 25, wide: 0.225, sparse: 0.14 }), box: 0.62 },
      { mesh: spruce(83, { levels: 23, wide: 0.255, sparse: 0.08 }), box: 0.7 },
      { mesh: spruce(29, { levels: 13, wide: 0.34, segs: 2 }), box: 0.92 },
    ];
  }
  if (mapId === 'mata') {
    return [
      { mesh: broadleaf(5, { blobs: 8, trunk: 0.52, size: 0.25, cards: 24, card: 0.175 }), box: 1.05 },
      { mesh: broadleaf(23, { blobs: 7, trunk: 0.44, size: 0.23, cards: 24, card: 0.18, up: 0.8 }), box: 1.0 },
      { mesh: palm(9), box: 0.94 },
      { mesh: fern(31), box: 1.9 },
    ];
  }
  if (mapId === 'rio') {
    return [
      { mesh: broadleaf(41, { blobs: 8, trunk: 0.4, size: 0.27, cards: 22, card: 0.2, up: 0.55 }), box: 1.14 },
      { mesh: palm(17, { trunk: 0.84, frond: 0.8 }), box: 0.8 },
    ];
  }
  return [
    { mesh: cactus(4), box: 0.62 },
    { mesh: drytree(18, { leafQ: 1, leaves: 0.9 }), box: 1.3 },
    { mesh: drytree(62, { leafQ: 0, leaves: 3.4, card: 0.2 }), box: 1.3 },
    { mesh: shrub(12, 3), box: 1.9 },
  ];
}

// ------------------------------------------------------------------ atlas de folhas

/** pinta quatro desenhos de folhagem num quadro só. */
function leafAtlas(mapId, size = 1024) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const x = c.getContext('2d', { willReadFrequently: true });
  const r = rng(77);
  const H = size / 2;
  const cell = (q, fn) => {
    x.save();
    x.beginPath();
    x.rect((q % 2) * H + 2, (q < 2 ? 0 : 1) * H + 2, H - 4, H - 4);
    x.clip();
    x.translate((q % 2) * H, (q < 2 ? 0 : 1) * H);
    x.scale(H / 512, H / 512);
    fn();
    x.restore();
  };
  const line = (x0, y0, x1, y1, w, col) => {
    x.strokeStyle = col;
    x.lineWidth = w;
    x.lineCap = 'round';
    x.beginPath();
    x.moveTo(x0, y0);
    x.lineTo(x1, y1);
    x.stroke();
  };
  const hsl = (h, s, l) => `hsl(${h} ${s}% ${l}%)`;
  const twig = (x0, y0, a, len, step, need, base) => {
    const cx = Math.cos(a);
    const sy = Math.sin(a);
    line(x0, y0, x0 + cx * len, y0 + sy * len, 4, hsl(24, 26, 14));
    for (let t = 0.04; t < 1.02; t += step / len) {
      const px = x0 + cx * len * t;
      const py = y0 + sy * len * t;
      for (const g of [-1, 1]) {
        const b = a + g * r.range(0.5, 0.95);
        const n = need * (1 - t * 0.5) * r.range(0.75, 1.15);
        line(px, py, px + Math.cos(b) * n, py + Math.sin(b) * n, r.range(2.8, 4.2), hsl(base + r.range(-12, 18), r.range(20, 34), r.range(11, 25)));
      }
    }
  };
  const branch = (gap, spread) => {
    line(0, 256, 486, 256, 8, hsl(22, 24, 13));
    for (let px = 4, k = 0; px < 474; px += gap * r.range(0.8, 1.2), k++) {
      const t = px / 490;
      const g = k % 2 ? 1 : -1;
      const len = lerp(262, 44, t ** 0.8) * r.range(0.62, 1.05) * Math.min(1, 0.55 + t * 3);
      const an = spread + r.range(-0.16, 0.16) - t * 0.18;
      twig(px, 256, g * an, Math.min(len, 240 / Math.sin(an)), 8, 21, 112);
      // raminhos secundários
      if (len > 110) {
        const q = r.range(0.35, 0.6);
        twig(px + Math.cos(an) * len * q, 256 + g * Math.sin(an) * len * q, g * (an - 0.62), len * 0.42, 8, 17, 112);
      }
    }
    twig(440, 256, 0, 62, 7, 19, 112);
  };
  const leaf = (px, py, a, len, wid, col, vein) => {
    x.save();
    x.translate(px, py);
    x.rotate(a);
    x.fillStyle = col;
    x.beginPath();
    x.moveTo(0, 0);
    x.quadraticCurveTo(len * 0.45, -wid, len, 0);
    x.quadraticCurveTo(len * 0.45, wid, 0, 0);
    x.fill();
    if (vein) line(len * 0.08, 0, len * 0.86, 0, 1.6, vein);
    x.restore();
  };
  const cluster = (count, len, wid, colors, twigs) => {
    for (let k = 0; k < (twigs ?? 16); k++) {
      const a = r() * TAU;
      line(256, 256, 256 + Math.cos(a) * 200, 256 + Math.sin(a) * 200, 4, hsl(26, 28, 20));
    }
    for (let k = 0; k < count; k++) {
      const a = r() * TAU;
      const e = Math.sqrt(r()) * 212;
      const L = len * r.range(0.7, 1.2);
      leaf(256 + Math.cos(a) * e, 256 + Math.sin(a) * e, a + r.range(-1.1, 1.1), L, wid * r.range(0.75, 1.2), r.pick(colors)(), 'rgba(255,255,220,.13)');
    }
  };
  const grass = (count, colors, high = 470) => {
    for (let k = 0; k < count; k++) {
      const bx = 256 + r.range(-90, 90);
      const tx = bx + r.range(-170, 170);
      const h = high * r.range(0.45, 1);
      x.strokeStyle = r.pick(colors)();
      x.lineWidth = r.range(4, 8);
      x.lineCap = 'round';
      x.beginPath();
      x.moveTo(bx, 512);
      x.quadraticCurveTo(bx + (tx - bx) * 0.2, 512 - h * 0.7, tx, 512 - h);
      x.stroke();
    }
  };
  if (mapId === 'serra') {
    cell(0, () => branch(25, 0.88));
    cell(1, () => branch(29, 1.0));
    cell(2, () => grass(34, [() => hsl(34, 30, r.range(30, 48)), () => hsl(28, 24, r.range(20, 34))]));
    cell(3, () => {
      const rec = (px, py, a, len, w, d) => {
        const ex = px + Math.cos(a) * len;
        const ey = py + Math.sin(a) * len;
        line(px, py, ex, ey, w, hsl(18, 20, r.range(12, 22)));
        if (d > 0) for (let k = 0; k < 3; k++) rec(ex, ey, a + r.range(-0.75, 0.75), len * r.range(0.6, 0.85), w * 0.66, d - 1);
      };
      for (let k = 0; k < 5; k++) rec(256 + r.range(-20, 20), 510, -Math.PI / 2 + r.range(-0.7, 0.7), 110, 9, 4);
    });
  } else if (mapId === 'mata' || mapId === 'rio') {
    const g = [() => hsl(r.range(78, 104), r.range(42, 62), r.range(17, 32)), () => hsl(r.range(66, 88), r.range(48, 66), r.range(24, 40)), () => hsl(r.range(96, 130), r.range(32, 48), r.range(13, 24))];
    cell(0, () => cluster(120, 92, 25, g));
    cell(1, () => {
      for (let px = 14; px < 492; px += 9) {
        const t = px / 500;
        for (const s of [-1, 1]) leaf(px, 256, s * lerp(1.15, 0.5, t), lerp(248, 90, t ** 1.4) * (0.35 + 0.65 * Math.min(1, t * 6)), 7.5, g[0](), 'rgba(255,255,220,.16)');
      }
      line(0, 256, 500, 256, 7, hsl(74, 36, 30));
    });
    cell(2, () => {
      for (let px = 12; px < 492; px += 15) {
        const t = px / 500;
        for (const s of [-1, 1]) {
          const L = lerp(236, 34, t) * Math.min(1, 0.35 + t * 5);
          const a = s * 1.18;
          line(px, 256, px + Math.cos(a) * L, 256 + Math.sin(a) * L, 3, hsl(84, 40, 24));
          for (let q = 10; q < L; q += 11) for (const e of [-1, 1]) leaf(px + Math.cos(a) * q, 256 + Math.sin(a) * q, a + e * 1.15, 22 * (1 - (q / L) * 0.55), 5.5, g[k3(r)](), null);
        }
      }
      line(0, 256, 500, 256, 5, hsl(60, 34, 24));
    });
    cell(3, () => grass(52, [g[0], g[1]]));
  } else {
    const yel = [() => hsl(r.range(44, 52), r.range(88, 98), r.range(46, 62)), () => hsl(r.range(38, 46), 92, r.range(40, 54)), () => hsl(r.range(50, 56), 92, r.range(58, 70))];
    cell(0, () => cluster(190, 50, 23, yel, 12));
    cell(1, () => {
      const rec = (px, py, a, len, w, d) => {
        const ex = px + Math.cos(a) * len;
        const ey = py + Math.sin(a) * len;
        line(px, py, ex, ey, w, hsl(24, 22, r.range(26, 40)));
        if (d === 0) leaf(ex, ey, a, 34, 11, hsl(r.range(48, 76), 30, r.range(28, 42)), null);
        else for (let k = 0; k < 3; k++) rec(ex, ey, a + r.range(-0.8, 0.8), len * r.range(0.6, 0.85), w * 0.65, d - 1);
      };
      for (let k = 0; k < 4; k++) rec(256, 256, (k / 4) * TAU + r.range(-0.4, 0.4), 78, 8, 3);
    });
    cell(2, () => grass(56, [() => hsl(42, r.range(38, 54), r.range(42, 62)), () => hsl(35, 40, r.range(30, 46))]));
    cell(3, () => cluster(170, 48, 14, [() => hsl(r.range(58, 82), r.range(24, 38), r.range(24, 40)), () => hsl(r.range(40, 58), 34, r.range(34, 50))], 22));
  }
  const img = x.getImageData(0, 0, size, size).data;
  // pinta o vazio com a cor média do quadrante, para a borda da folha não ficar preta
  const out = new Uint8Array(img.length);
  const mean = [0, 1, 2, 3].map(() => [0, 0, 0, 1e-3]);
  const quad = (px, py) => (px >= H ? 1 : 0) + (py >= H ? 2 : 0);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const o = (px + py * size) * 4;
      const a = img[o + 3] / 255;
      const q = mean[quad(px, py)];
      for (let k = 0; k < 3; k++) q[k] += img[o + k] * a;
      q[3] += a;
    }
  }
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const o = (px + py * size) * 4;
      const t = (px + (size - 1 - py) * size) * 4;
      const a = Math.min(1, img[o + 3] / 90);
      const q = mean[quad(px, py)];
      for (let k = 0; k < 3; k++) out[t + k] = img[o + k] * a + (q[k] / q[3]) * (1 - a);
      out[t + 3] = img[o + 3];
    }
  }
  const tex = new THREE.DataTexture(out, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}
const k3 = (r) => Math.floor(r() * 3);

// ------------------------------------------------------------------ shaders

const WIND = /* glsl */ `
uniform vec4 uWind;
vec3 blow(vec3 p, float sway, float h, float seed, float t) {
  float g = sin(t * 0.9 + p.x * 0.05 + p.z * 0.07) * 0.6 + sin(t * 2.3 + seed * 20.0) * 0.4;
  float a = sway * sway * h * 0.018 * uWind.z * (0.6 + g);
  p.xz += uWind.xy * a;
  p.y += sin(t * 5.0 + seed * 40.0 + p.x * 2.0) * sway * 0.012 * uWind.z;
  return p;
}
`;

const NEAR_VS = /* glsl */ `
${VS_COMMON}${WIND}
in vec4 aExt;
#ifdef ONE
uniform mat4 uModel;
uniform mat4 uPrevModel;
uniform vec3 uFloor; // chão na raiz, chão na ponta, comprimento
#else
in vec4 iA; // x, y, z, altura
in vec4 iB; // rumo, matiz, dissolver, semente
#endif
uniform float uTime;
out vec3 vP; out vec3 vN; out vec2 vUv2; out vec4 vExt; flat out vec4 vIn;
out float vLocalY;
void main() {
  vUv2 = uv; vExt = aExt; vLocalY = position.y;
#ifdef ONE
  vec3 p = (uModel * vec4(position, 1.0)).xyz;
  vec3 q = (uPrevModel * vec4(position, 1.0)).xyz;
  vN = normalize(mat3(uModel) * normal);
  if (aExt.x > 0.5 && aExt.x < 1.5) {
    // galho amassado contra o chão quando a árvore está deitada
    float g = mix(uFloor.x, uFloor.y, clamp(position.y / uFloor.z, 0.0, 1.0)) + 0.03 + 0.2 * fract(position.x * 7.3 + position.z * 3.1);
    p.y = max(p.y, g); q.y = max(q.y, g);
  }
  vIn = vec4(0.0, 0.5, 0.0, 0.3);
  vP = p;
  place(p, q);
#else
  float c = cos(iB.x), s = sin(iB.x);
  mat3 R = mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c);
  vec3 p = iA.xyz + R * position * iA.w;
  vN = R * normal;
  vIn = iB;
  vec3 b = blow(p, aExt.z, iA.w, iB.w, uTime);
  vP = b;
  place(b, b);
#endif
}
`;

/** cor e forma de cada pedaço de planta; vale para o desenho de perto e para o retrato. */
const PLANT = /* glsl */ `
uniform sampler2D uLeaf;
void plant(vec2 uv, vec4 ext, vec3 lp, float tint, bool face, float hue, inout vec3 n, out vec3 alb, out float alpha, out float rough, out float thin, out float ao, out float snow) {
  alpha = 1.0; thin = 0.0; snow = 0.0; ao = ext.y; rough = 0.85;
  if (ext.x > 0.5 && ext.x < 1.5) {
    vec4 t = texture(uLeaf, uv);
    vec2 px = vec2(textureSize(uLeaf, 0)) * fwidth(uv);
    float lod = max(0.0, 0.5 * log2(max(dot(px, px), 1e-4)));
    alpha = t.a * (1.0 + lod * 0.32);
    alb = t.rgb * t.rgb;
    if (!face) n = mix(n, -n, 0.35);
    n = normalize(n);
    rough = 0.62; thin = 0.55;
#if MAP == 0
    // a neve cobre por cima, em montinhos, e deixa o verde aparecer nas frestas
    vec2 cu = fract(uv * 2.0);
    float clump = texture(uNoise, uv * 5.3 + tint * 7.0).g;
    float fine = texture(uNoise, uv * 17.0 + tint).r;
    float up = smoothstep(-0.05, 0.75, n.y + (clump - 0.5) * 0.9);
    snow = smoothstep(0.50, 0.66, up * 0.6 + clump * 0.5 + (fine - 0.5) * 0.5) * (face ? 1.0 : 0.2) * ext.w;
    alb = mix(alb * vec3(0.8, 0.95, 0.9), vec3(0.84, 0.88, 0.94), snow);
    alpha = max(alpha, snow * smoothstep(0.18, 0.42, t.a + clump * 0.25) * step(0.12, t.a + 0.1 * clump));
    rough = mix(0.6, 0.55, snow);
    thin = mix(0.4, 0.75, snow);
#elif MAP == 1 || MAP == 3
    alb *= mix(vec3(0.75, 0.9, 0.8), vec3(1.25, 1.12, 0.8), tint);
    rough = 0.42; thin = 0.9;
#else
    alb *= mix(0.85, 1.15, tint);
    rough = 0.7; thin = 0.8;
#endif
  } else if (ext.x < 0.5) {
    // casca
    vec2 q = vec2(uv.x * 2.0, uv.y * 0.55);
    float f = texture(uNoise, q * vec2(1.6, 0.8)).g;
    float g = texture(uNoise, q * vec2(5.0, 1.3) + 0.4).r;
    float groove = smoothstep(0.35, 0.65, g * 0.7 + f * 0.4);
#if MAP == 0
    alb = mix(vec3(0.045, 0.034, 0.03), vec3(0.17, 0.13, 0.11), groove);
    snow = smoothstep(0.56, 0.68, f * 0.75 + max(n.y, 0.0) * 0.8 + max(dot(n, normalize(vec3(0.6, 0.0, -0.8))), 0.0) * 0.16);
    alb = mix(alb, vec3(0.84, 0.88, 0.93), snow);
#elif MAP == 1 || MAP == 3
    alb = mix(vec3(0.05, 0.04, 0.03), vec3(0.22, 0.18, 0.13), groove);
    float moss = smoothstep(0.45, 0.7, f + max(n.y, 0.0) * 0.4);
    alb = mix(alb, vec3(0.09, 0.14, 0.03), moss * 0.8);
#else
    alb = mix(vec3(0.10, 0.07, 0.05), vec3(0.36, 0.28, 0.21), groove);
#endif
    ao *= 0.6 + 0.4 * groove;
    rough = 0.9;
  } else if (ext.x < 2.5) {
    // cacto
    float a = cos(uv.x * TAU * 8.0) * 0.5 + 0.5;
    float spine = step(0.93, a) * step(0.55, fract(uv.y * 26.0));
    alb = mix(vec3(0.05, 0.115, 0.06), vec3(0.17, 0.27, 0.13), a);
    alb = mix(alb, vec3(0.72, 0.66, 0.5), spine);
    rough = 0.55; thin = 0.15;
  } else {
    // madeira cortada
    alb = mix(vec3(0.42, 0.26, 0.14), vec3(0.62, 0.43, 0.26), texture(uNoise, uv * 3.0).g);
  }
}
`;

const NEAR_FS = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2DShadow;
${BASE}${SKY}${LIGHT}${HEAD}${OUT}
${PLANT}
in vec3 vP; in vec3 vN; in vec2 vUv2; in vec4 vExt; flat in vec4 vIn; in float vLocalY;
void main() {
  fxBegin(vP);
  vec3 n = normalize(vN);
  vec3 alb; float alpha, rough, thin, ao, snow;
  plant(vUv2, vExt, vP, vIn.y, gl_FrontFacing, 0.0, n, alb, alpha, rough, thin, ao, snow);
  if (alpha < 0.5) discard;
  if (vIn.z > 0.0 && ign(gl_FragCoord.xy) < vIn.z) discard;
#if defined(ONE) && MAP == 2
  // madeira morta, desbotada pelo sol: precisa aparecer contra a terra vermelha
  if (vExt.x < 0.5) alb = alb * 1.35 + vec3(0.085, 0.078, 0.066);
#endif
  vec3 V = normalize(cameraPosition - vP);
  float fA = FXV(FX_RUIDO), fN = FXV(FX_NORMAIS);
#if MAP == 0
  vec3 flatC = vExt.x > 0.5 ? vec3(0.02, 0.4, 0.13) : vec3(0.3, 0.17, 0.1);
  float sss = snow;
  vec3 tint = mix(vec3(0.16, 0.24, 0.08), vec3(1.0, 0.74, 0.55), snow);
#elif MAP == 1 || MAP == 3
  vec3 flatC = vExt.x > 0.5 ? vec3(0.05, 0.42, 0.08) : vec3(0.32, 0.19, 0.11);
  float sss = vExt.x > 0.5 ? 0.6 : 0.0;
  vec3 tint = alb * vec3(2.6, 3.1, 0.9);
#else
  vec3 flatC = vExt.x > 1.5 ? vec3(0.1, 0.5, 0.16) : vExt.x > 0.5 ? vec3(0.42, 0.5, 0.12) : vec3(0.4, 0.25, 0.15);
  float sss = vExt.x > 0.5 && vExt.x < 1.5 ? 0.6 : 0.0;
  vec3 tint = alb * 2.2;
#endif
  alb = mix(flatC, alb, fA);
  n = normalize(mix(vN, n, fN));
  float sh = quickShadow(vP, vExt.x > 0.5 ? 0.3 : 0.12);
  Surf sf = Surf(alb, rough, 0.0, n, ao, sss, tint, 0.03, thin);
  vec3 col = shade(sf, vP, V, sh * mix(1.0, 0.55 + 0.45 * ao, FXV(FX_OCLUSAO)));
#ifdef HEADS
  col += headlights(vP, n, V, alb, rough) * uHeadOn;
#endif
  emitPixel(col, gFrac, n, vP);
}
`;

const BAKE_VS = /* glsl */ `
in vec4 aExt;
uniform mat4 uView;
uniform vec4 uBox; // centro x, base, 1/meia largura, 1/altura
out vec3 vN; out vec2 vUv2; out vec4 vExt; out vec3 vP;
void main() {
  vec4 p = uView * vec4(position, 1.0);
  vN = normal; vUv2 = uv; vExt = aExt; vP = position;
  gl_Position = vec4(p.x * uBox.z, (p.y - uBox.y) * uBox.w * 2.0 - 1.0, p.z * 0.4, 1.0);
}
`;
const BAKE_FS = /* glsl */ `
precision highp float; precision highp int;
layout(location = 0) out vec4 oA;
layout(location = 1) out vec4 oB;
${BASE}
uniform sampler2D uNoise;
${PLANT}
in vec3 vN; in vec2 vUv2; in vec4 vExt; in vec3 vP;
void main() {
  vec3 n = normalize(vN);
  vec3 alb; float alpha, rough, thin, ao, snow;
  plant(vUv2, vExt, vP, 0.5, gl_FrontFacing, 0.0, n, alb, alpha, rough, thin, ao, snow);
  if (alpha < 0.5) discard;
  oA = vec4(sqrt(alb), 1.0);
  oB = vec4(n * 0.5 + 0.5, ao);
}
`;

/** degraus do contorno de cada espécie. */
const STEPS = 5;

/**
 * contorno folgado de uma planta, seja qual for o lado de onde se olha: [altura, meia largura] em cada degrau, de 0 a 1.
 * o retrato de um pinheiro num retângulo tem metade dos pontos vazios, e cada ponto vazio custa quase como um cheio.
 */
export function outline(geo, box) {
  const N = 16;
  const FINE = 4;
  const fine = new Float32Array(N * FINE);
  const p = geo.attributes.position.array;
  const ix = geo.index?.array;
  const n = ix ? ix.length : p.length / 3;
  const at = (i) => [clamp((p[i * 3 + 1] + 0.03) / 1.04, 0, 0.9999), Math.hypot(p[i * 3], p[i * 3 + 2]) / (box * 0.5)];
  for (let t = 0; t < n; t += 3) {
    const v = [at(ix ? ix[t] : t), at(ix ? ix[t + 1] : t + 1), at(ix ? ix[t + 2] : t + 2)];
    for (let k = 0; k < 3; k++) {
      const [a, b] = [v[k], v[(k + 1) % 3]];
      const m = Math.ceil(Math.abs(a[0] - b[0]) * N * FINE * 2) + 1;
      for (let i = 0; i <= m; i++) {
        const c = Math.floor(lerp(a[0], b[0], i / m) * N * FINE);
        fine[c] = Math.max(fine[c], lerp(a[1], b[1], i / m));
      }
    }
  }
  const first = fine.findIndex((w) => w > 0);
  let last = fine.length - 1;
  while (last > first && !(fine[last] > 0)) last--;
  // largura pedida em cada nó da grade: a maior das duas fatias vizinhas
  const lo = first / FINE;
  const hi = (last + 1) / FINE;
  const node = Array.from({ length: N * FINE + 1 }, (_, i) => Math.min(1, Math.max(fine[i - 1] ?? 0, fine[i] ?? 0)));
  const width = (ys) => {
    let best = null;
    for (const back of [false, true]) {
      const w = ys.map(() => 1);
      for (let turn = 0; turn < 6; turn++) {
        for (let q = 0; q < STEPS; q++) {
          const k = back ? STEPS - 1 - q : q;
          let low = 0;
          for (const o of [-1, 1]) {
            const e = ys[k + o];
            if (e === undefined) continue;
            const from = Math.ceil(Math.min(e, ys[k]) * FINE);
            const to = Math.floor(Math.max(e, ys[k]) * FINE);
            for (let j = from; j <= to; j++) {
              const t = (j / FINE - e) / (ys[k] - e);
              if (t > 1e-4) low = Math.max(low, (node[j] - (1 - t) * w[k + o]) / t);
            }
          }
          w[k] = Math.min(w[k], low);
        }
      }
      let area = 0;
      for (let k = 1; k < STEPS; k++) area += (w[k] + w[k - 1]) * (ys[k] - ys[k - 1]);
      if (!best || area < best.area) best = { area, w, ys };
    }
    return best;
  };
  let best = null;
  const a0 = Math.ceil(lo + 0.5);
  const a1 = Math.floor(hi - 0.5);
  for (let a = a0; a <= a1; a++) for (let b = a + 1; b <= a1; b++) for (let c = b + 1; c <= a1; c++) {
    const r = width([lo, a, b, c, hi]);
    if (!best || r.area < best.area) best = r;
  }
  // folga para o borrão das versões pequenas do retrato
  const { ys, w } = best;
  return ys.map((y, k) => [clamp(y / N + (k === 0 ? -0.012 : k === STEPS - 1 ? 0.016 : 0), 0, 1), Math.min(1, w[k] + 0.05)]);
}

const FAR_VS = /* glsl */ `
${VS_COMMON}
in vec4 iA; in vec4 iB; // x, y, z, altura | rumo, matiz, espécie, semente
uniform float uBoxes[4];
uniform vec2 uHull[${4 * STEPS}]; // altura e meia largura em cada degrau, por espécie
uniform vec2 uFadeD; // distância em que a árvore de verdade vira retrato
out vec3 vP; out vec2 vT; out float vH; flat out vec4 vIn; flat out vec4 vRow; flat out vec3 vC;
void main() {
  vec3 to = cameraPosition - iA.xyz;
  float dist = length(to.xz);
  vec2 f = to.xz / max(dist, 0.01);
  vec3 right = vec3(f.y, 0.0, -f.x);
  int kind = int(iB.z + 0.5);
  float w = uBoxes[kind] * iA.w;
  // perto, a figura segue o contorno da espécie; longe (z = 0) um retângulo já serve
  vec2 at = position.xy;
  if (position.z > 0.5) { vec2 k = uHull[kind * ${STEPS} + int(position.y + 0.5)]; at = vec2(position.x * k.y, k.x); }
  vec3 p = iA.xyz + right * at.x * w * 0.5 + vec3(0.0, (at.y * 1.04 - 0.03) * iA.w, 0.0);
  // recua o retrato um pouco para o tronco ficar no lugar certo
  float az = atan(f.x, f.y) - iB.x;
  float view = fract(az / 6.2831853 + 1.0) * 8.0;
  vRow = vec4(iB.z, view, 0.0, 0.0);
  vT = vec2(at.x * 0.5 + 0.5, at.y);
  vP = p; vH = at.y;
  vC = iA.xyz;
  vIn = vec4(iB.x, iB.y, smoothstep(uFadeD.x, uFadeD.y, dist), iB.w);
  place(p, p);
}
`;
const FAR_FS = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2DShadow;
${BASE}${SKY}${LIGHT}${HEAD}${OUT}
in vec3 vP; in vec2 vT; in float vH; flat in vec4 vIn; flat in vec4 vRow; flat in vec3 vC;
uniform sampler2D uShotA, uShotB;
uniform float uSolid;
void main() {
  // o mesmo pontilhado da árvore de verdade, ao contrário: um ocupa os furos do outro e a troca não deixa buraco
  float keep = max(vIn.z, uSolid);
  if (keep < 1.0 && ign(gl_FragCoord.xy) >= keep) discard;
  // só mistura dois ângulos perto da virada; no resto fica com um retrato só, de contorno limpo
  float v = floor(vRow.y + 0.5 + (ign(gl_FragCoord.yx + 41.0) - 0.5) * 0.3);
  v = mod(v, 8.0);
  vec2 cell = vec2(1.0 / 8.0, 1.0 / 4.0);
  vec2 uv = (vec2(v, vRow.x) + clamp(vT, 0.004, 0.996)) * cell;
  vec2 gx = dFdx(vT) * cell, gy = dFdy(vT) * cell;
  vec2 size = vec2(textureSize(uShotA, 0));
  float lod = max(0.0, log2(max(length(gx * size), length(gy * size))));
  // longe demais as margens dos retratos se misturam: limita o quanto a imagem encolhe
  lod = min(lod, 4.0);
  vec4 a = textureLod(uShotA, uv, lod);
  if (a.a * (1.0 + lod * 0.22) < 0.45) discard;
  vec4 b = textureLod(uShotB, uv, lod);
  fxBegin(vP);
  vec3 alb = a.rgb * a.rgb / max(a.a * a.a, 0.2);
  vec3 ln = b.rgb / max(a.a, 0.3) * 2.0 - 1.0;
  float c = cos(vIn.x), s = sin(vIn.x);
  vec3 n = normalize(vec3(c * ln.x + s * ln.z, ln.y, -s * ln.x + c * ln.z));
  float ao = b.a / max(a.a, 0.3);
  vec3 V = normalize(cameraPosition - vP);
#if MAP == 0
  float snow = smoothstep(0.25, 0.6, min(alb.r, alb.g));
  float sss = snow, thin = mix(0.4, 0.75, snow), rough = 0.6;
  vec3 tint = mix(vec3(0.16, 0.24, 0.08), vec3(1.0, 0.74, 0.55), snow);
  vec3 flatC = vec3(0.02, 0.4, 0.13);
#elif MAP == 1 || MAP == 3
  alb *= mix(vec3(0.8, 0.92, 0.85), vec3(1.2, 1.1, 0.85), vIn.y);
  float sss = 0.6, thin = 0.9, rough = 0.5;
  vec3 tint = alb * vec3(2.6, 3.1, 0.9);
  vec3 flatC = vec3(0.05, 0.42, 0.08);
#else
  alb *= mix(0.85, 1.15, vIn.y);
  float sss = 0.5, thin = 0.7, rough = 0.7;
  vec3 tint = alb * 2.2;
  vec3 flatC = vec3(0.36, 0.48, 0.12);
#endif
  alb = mix(flatC, alb, FXV(FX_RUIDO));
  // a sombra é lida numa casca em volta do tronco, para o lado do sol ficar claro
  vec3 q = vP + n * 0.9;
  float sh = quickShadow(q, 0.5);
  Surf sf = Surf(alb, rough, 0.0, n, ao, sss, tint, 0.03, thin);
  vec3 col = shade(sf, vP, V, sh * mix(1.0, 0.55 + 0.45 * ao, FXV(FX_OCLUSAO)));
#ifdef HEADS
  col += headlights(vP, n, V, alb, rough) * uHeadOn;
#endif
  emitPixel(col, gFrac, n, vP);
}
`;

const CAST_VS = /* glsl */ `
in vec4 iA; in vec4 iB;
uniform float uBoxes[4];
uniform vec3 uLightX, uLightY, uSunDir;
out vec2 vT; flat out vec2 vRow;
void main() {
  float w = uBoxes[int(iB.z + 0.5)] * iA.w;
  float r = w * 0.5 * uSunDir.y;
  float lo = -r, hi = uLightY.y * iA.w + r;
  vec3 p = iA.xyz + uLightX * position.x * w * 0.5 + uLightY * mix(lo, hi, position.y);
  float az = atan(uSunDir.x, uSunDir.z) - iB.x;
  vRow = vec2(iB.z, floor(fract(az / 6.2831853 + 1.0) * 8.0 + 0.5));
  vT = vec2(position.x * 0.5 + 0.5, position.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`;
const CAST_FS = /* glsl */ `
precision highp float;
in vec2 vT; flat in vec2 vRow; out vec4 o;
uniform sampler2D uShotS;
${PACK}void main() {
  vec2 uv = (vec2(mod(vRow.y, 8.0), vRow.x) + clamp(vT, 0.004, 0.996)) * vec2(1.0 / 8.0, 1.0 / 4.0);
  if (textureLod(uShotS, uv, 0.0).r < 0.5) discard;
  o = pack3(gl_FragCoord.z);
}
`;

const TUFT_VS = /* glsl */ `
${VS_COMMON}${WIND}
in vec4 iA; in vec4 iB;
uniform float uTime;
out vec3 vP; out vec2 vT; flat out vec4 vIn;
void main() {
  float c = cos(iB.x), s = sin(iB.x);
  vec3 p = vec3(c * position.x + s * position.z, position.y, -s * position.x + c * position.z) * iA.w;
  p += iA.xyz;
  p = blow(p, position.y * 1.6, iA.w * 3.0, iB.w, uTime);
  vP = p; vT = uv; vIn = iB;
  place(p, p);
}
`;
const TUFT_FS = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2DShadow;
${BASE}${SKY}${LIGHT}${HEAD}${OUT}
in vec3 vP; in vec2 vT; flat in vec4 vIn;
uniform sampler2D uLeaf;
void main() {
  vec4 t = texture(uLeaf, vT);
  float d = distance(cameraPosition, vP);
  if (t.a * (1.0 + smoothstep(4.0, 30.0, d)) < 0.5) discard;
  if (ign(gl_FragCoord.xy) < smoothstep(38.0, 52.0, d)) discard;
  fxBegin(vP);
  vec3 alb = t.rgb * t.rgb;
  alb = mix(vec3(dot(alb, vec3(0.3, 0.5, 0.2))), alb, 0.82) * mix(0.55, 1.05, vIn.y);
  vec3 n = normalize(vec3(uSunDir.x * 0.4, 1.0, uSunDir.z * 0.4));
  float sh = quickShadow(vP + vec3(0.0, 0.15, 0.0), 0.15);
  float base = smoothstep(0.0, 0.5, fract(vT.y * 2.0));
  Surf sf = Surf(alb, 0.75, 0.0, n, 0.4 + 0.6 * base, 0.4, alb * 1.3, 0.03, 0.6);
  vec3 col = shade(sf, vP, normalize(cameraPosition - vP), sh);
#ifdef HEADS
  col += headlights(vP, n, normalize(cameraPosition - vP), alb, 0.8) * uHeadOn;
#endif
  emitPixel(col, gFrac, n, vP);
}
`;

const CELL = 32;
/** até aqui, em metros, o retrato da árvore é recortado no contorno dela. */
const TRIM = 130;

export class Flora {
  constructor(view, mapId, mapIndex, world, { heads }) {
    this.view = view;
    this.world = world;
    const { G, q, renderer } = view;
    this.leaf = leafAtlas(mapId, q.tex >= 1024 ? 1024 : 512);
    const models = floraModels(mapId);
    this.models = models;
    const defines = { MAP: mapIndex, BLOCKERS: 1, TAPS: 1, MATTE: 1, ...(heads ? { HEADS: heads } : {}) };
    this.defines = defines;
    const own = { uLeaf: { value: this.leaf }, uBoxes: { value: [0, 1, 2, 3].map((k) => (models[k] ?? models[0]).box) } };
    this.own = own;
    const mk = (vs, fs, extra = {}, more = {}) => new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: vs, fragmentShader: fs, uniforms: { ...G, ...own, ...more }, defines, side: THREE.DoubleSide, ...extra,
    });
    this.mk = mk;
    this.near = 38 * (q.trees > 1 ? 1.35 : q.trees < 1 ? 0.7 : 1);

    const cw = q.tex >= 1024 ? 256 : 128;
    this.shot = new THREE.WebGLRenderTarget(cw * 8, cw * 8, { count: 2, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    this.sunShot = new THREE.WebGLRenderTarget(cw * 8, cw * 8, { format: THREE.RedFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    const shots = { uShotA: { value: this.shot.textures[0] }, uShotB: { value: this.shot.textures[1] }, uFadeD: { value: new THREE.Vector2(this.near - 8, this.near - 2) }, uSolid: { value: 0 } };
    this.solid = shots.uSolid;

    // perto: uma malha instanciada por espécie
    const nearMat = mk(NEAR_VS, NEAR_FS);
    this.nearMat = nearMat;
    this.geos = models.map((m) => m.mesh.geometry());
    this.nearSets = this.geos.map((g) => this.instanced(g, 220, nearMat));
    const cut = [];
    for (let k = 0; k < STEPS; k++) cut.push(-1, k, 1, 1, k, 1);
    const hull = new THREE.BufferGeometry();
    hull.setAttribute('position', new THREE.BufferAttribute(new Float32Array(cut), 3));
    hull.setIndex(Array.from({ length: STEPS - 1 }, (_, k) => [k * 2, k * 2 + 1, k * 2 + 3, k * 2, k * 2 + 3, k * 2 + 2]).flat());
    const quad = new THREE.BufferGeometry();
    quad.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3));
    quad.setIndex([0, 1, 2, 0, 2, 3]);
    const farMat = mk(FAR_VS, FAR_FS, {}, { ...shots, uHull: { value: [0, 1, 2, 3].flatMap((k) => { const i = Math.min(k, models.length - 1); return outline(this.geos[i], models[i].box).map((v) => new THREE.Vector2(...v)); }) } });
    this.midSet = this.instanced(hull, 2400, farMat);
    this.farSet = this.instanced(quad, 7000, farMat);
    this.castMat = mk(CAST_VS, CAST_FS, {}, { uShotS: { value: this.sunShot.texture } });
    this.castSet = this.instanced(quad, 5000, this.castMat);
    const tuft = this.tuftGeometry(mapId);
    this.tuftSet = this.instanced(tuft, 2600, mk(TUFT_VS, TUFT_FS));
    // da frente para trás: o que já está desenhado tapa o que vem depois, e o ponto tapado sai de graça
    for (const s of this.nearSets) s.mesh.renderOrder = 1;
    this.tuftSet.mesh.renderOrder = 3;
    this.midSet.mesh.renderOrder = 3;
    this.farSet.mesh.renderOrder = 4;
    for (const s of [...this.nearSets, this.midSet, this.farSet, this.tuftSet]) view.main.add(s.mesh);
    view.still.add(this.castSet.mesh);
    this.twins = [this.midSet, this.farSet].map((s, k) => {
      const m = new THREE.Mesh(s.geo, farMat);
      m.frustumCulled = false;
      m.matrixAutoUpdate = false;
      m.renderOrder = 3 + k;
      view.mirrored.add(m);
      return m;
    });

    // células de 32 m: só entra na conta o que a câmera pode ver
    this.cells = this.bin(world.trees, true);
    this.tuftCells = this.bin(world.tufts, false);
    this.fallen = new Set();
  }

  bin(list, tree) {
    const map = new Map();
    list.forEach((t, i) => {
      const k = `${Math.floor(t.x / CELL)},${Math.floor(t.z / CELL)}`;
      let c = map.get(k);
      if (!c) {
        c = { x: (Math.floor(t.x / CELL) + 0.5) * CELL, z: (Math.floor(t.z / CELL) + 0.5) * CELL, data: [], ids: [] };
        map.set(k, c);
      }
      c.data.push(t.x, t.y, t.z, t.h, t.rot, tree ? t.tint : (i * 0.618) % 1, t.v, (i * 0.7548) % 1);
      c.ids.push(i);
    });
    const cells = [...map.values()];
    for (const c of cells) {
      c.data = new Float32Array(c.data);
      // do pé da árvore mais baixa ao topo da mais alta
      c.lo = Infinity;
      c.hi = -Infinity;
      for (let o = 0; o < c.data.length; o += 8) {
        c.lo = Math.min(c.lo, c.data[o + 1]);
        c.hi = Math.max(c.hi, c.data[o + 1] + c.data[o + 3]);
      }
    }
    return cells;
  }

  instanced(base, cap, material) {
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = base.index;
    for (const [k, a] of Object.entries(base.attributes)) geo.setAttribute(k, a);
    const buf = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * 8), 8, 1).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('iA', new THREE.InterleavedBufferAttribute(buf, 4, 0));
    geo.setAttribute('iB', new THREE.InterleavedBufferAttribute(buf, 4, 4));
    geo.instanceCount = 0;
    const mesh = new THREE.Mesh(geo, material);
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    return { geo, buf, mesh, cap, n: 0 };
  }

  tuftGeometry(mapId) {
    const qs = mapId === 'serra' ? [2, 3] : mapId === 'mata' ? [3, 2] : [2, 2];
    const pos = [];
    const uv = [];
    const idx = [];
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI;
      const c = Math.cos(a) * 0.62;
      const s = Math.sin(a) * 0.62;
      const q = qs[k % 2];
      const b = pos.length / 3;
      for (const [i, j] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) {
        pos.push(c * i, j, s * i);
        uv.push(...cellUv(q, i * 0.5 + 0.5, j));
      }
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
    g.setIndex(idx);
    return g;
  }

  /** fotografa cada espécie de 8 ângulos (cor e relevo) e também do ponto de vista do sol, uma espécie por vez. */
  async bake(vez) {
    const { shot, sunShot, models } = this;
    const { renderer, G } = this.view;
    const cw = shot.width / 8;
    const ch = cw * 2;
    // os dois usam os mesmos valores; o do sol só guarda o recorte da árvore
    const uniforms = { uView: { value: new THREE.Matrix4() }, uBox: { value: new THREE.Vector4() }, uNoise: G.uNoise, uLeaf: this.own.uLeaf };
    const film = (fragmentShader) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: BAKE_VS, fragmentShader, side: THREE.DoubleSide, defines: this.defines, uniforms });
    const mat = film(BAKE_FS);
    const sunMat = film(BAKE_FS.replace('layout(location = 1) out vec4 oB;', '').replace('oA = vec4(sqrt(alb), 1.0);', 'oA = vec4(1.0);').replace('oB = vec4(n * 0.5 + 0.5, ao);', ''));
    const scene = new THREE.Scene();
    const mesh = new THREE.Mesh(undefined, mat);
    mesh.frustumCulled = false;
    scene.add(mesh);
    const cam = new THREE.Camera();
    const geos = models.map((m) => m.mesh.geometry());
    const sun = G.uSunDir.value;
    const el = Math.asin(sun.y);
    // a profundidade só serve para fotografar: é a mesma para os dois, e a memória dela volta no fim
    const depth = new THREE.DepthTexture(shot.width, shot.height, THREE.UnsignedIntType);
    const pass = async (rt, material, light) => {
      rt.depthTexture = depth;
      mesh.material = material;
      mesh.geometry = geos[0];
      await vez.montar(scene, cam, { target: rt });
      renderer.setRenderTarget(rt);
      renderer.setClearColor(0, 0);
      renderer.clear();
      const mips = rt.textures[0].generateMipmaps;
      for (const [row, m] of models.entries()) {
        mesh.geometry = geos[row];
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * TAU;
          const f = light ? new THREE.Vector3(Math.sin(a) * Math.cos(el), Math.sin(el), Math.cos(a) * Math.cos(el)) : new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
          const X = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), f).normalize();
          const Y = new THREE.Vector3().crossVectors(f, X).normalize();
          uniforms.uView.value.set(X.x, X.y, X.z, 0, Y.x, Y.y, Y.z, 0, -f.x, -f.y, -f.z, 0, 0, 0, 0, 1);
          const r = light ? m.box * 0.5 * sun.y : 0;
          const lo = light ? -r : -0.03;
          const tall = light ? Y.y + 2 * r : 1.04;
          uniforms.uBox.value.set(0, lo, 2 / m.box, 1 / tall);
          rt.viewport.set(k * cw, row * ch, cw, ch);
          // as versões menores da imagem só depois da última foto
          for (const t of rt.textures) t.generateMipmaps = mips && row === models.length - 1 && k === 7;
          renderer.setRenderTarget(rt);
          renderer.render(scene, cam);
        }
        await vez.folga();
      }
      rt.viewport.set(0, 0, rt.width, rt.height);
      renderer.setRenderTarget(rt);
      vez.gl.framebufferTexture2D(vez.gl.FRAMEBUFFER, vez.gl.DEPTH_ATTACHMENT, vez.gl.TEXTURE_2D, null, 0);
      rt.depthTexture = null;
      rt.depthBuffer = false;
    };
    try {
      await pass(shot, mat, false);
      await pass(sunShot, sunMat, true);
    } finally {
      renderer.setRenderTarget(null);
      depth.dispose();
      retire(renderer, [mat, sunMat]);
      for (const g of geos) g.dispose();
    }
  }

  /** direção da câmera e canteiros à vista, reaproveitados a cada quadro. */
  look = new THREE.Vector3();
  seen = [];

  put(set, d, o) {
    if (set.n >= set.cap) return;
    const a = set.buf.array;
    const b = set.n * 8;
    for (let k = 0; k < 8; k++) a[b + k] = d[o + k];
    set.n++;
  }

  flush(set) {
    set.geo.instanceCount = set.n;
    set.mesh.visible = set.n > 0;
    if (set.n) {
      set.buf.clearUpdateRanges();
      set.buf.addUpdateRange(0, set.n * 8);
      set.buf.needsUpdate = true;
    }
  }

  /** escolhe o que aparece neste quadro. */
  update(camera) {
    const e = camera.position;
    const f = this.look.set(0, 0, -1).applyQuaternion(camera.quaternion);
    const l = Math.hypot(f.x, f.z) || 1;
    const fx = f.x / l;
    const fz = f.z / l;
    const half = Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect) + 0.06;
    const sn = Math.sin(half);
    const cs = Math.cos(half);
    for (const s of this.nearSets) s.n = 0;
    this.midSet.n = 0;
    this.farSet.n = 0;
    this.tuftSet.n = 0;
    const R = CELL * 0.71 + 5;
    const { seen } = this;
    seen.length = 0;
    for (const c of this.cells) {
      const dx = c.x - e.x;
      const dz = c.z - e.z;
      const along = dx * fx + dz * fz;
      if (along < -R || along > camera.far + R) continue;
      const side = Math.abs(dx * fz - dz * fx);
      if (side * cs - along * sn > R) continue;
      c.dist = along;
      seen.push(c);
    }
    seen.sort((a, b) => a.dist - b.dist);
    const near = this.near;
    for (const c of seen) {
      const d = c.data;
      const mixed = c.dist < near + CELL;
      const set = c.dist < TRIM && this.midSet.n + d.length / 8 < this.midSet.cap ? this.midSet : this.farSet;
      for (let o = 0; o < d.length; o += 8) {
        if (mixed) {
          const q = Math.hypot(d[o] - e.x, d[o + 2] - e.z);
          if (q < near) {
            const real = this.nearSets[d[o + 6]];
            if (real.n < real.cap) {
              const a = real.buf.array;
              const b = real.n * 8;
              for (let k = 0; k < 8; k++) a[b + k] = d[o + k];
              // dissolve enquanto o retrato aparece
              a[b + 6] = clamp((q - (near - 7)) / 7, 0, 1);
              real.n++;
            }
            if (q < near - 9) continue;
          }
        }
        this.put(set, d, o);
      }
    }
    for (const c of this.tuftCells) {
      const dx = c.x - e.x;
      const dz = c.z - e.z;
      const along = dx * fx + dz * fz;
      if (along < -R || along > 76 || Math.abs(dx * fz - dz * fx) * cs - along * sn > R) continue;
      for (let o = 0; o < c.data.length; o += 8) this.put(this.tuftSet, c.data, o);
    }
    for (const s of this.nearSets) this.flush(s);
    this.flush(this.midSet);
    this.flush(this.farSet);
    this.flush(this.tuftSet);
    this.twins[0].visible = this.midSet.n > 0;
    this.twins[1].visible = this.farSet.n > 0;
  }

  /** árvores que fazem sombra dentro do pedaço `q` do mapa visto do sol. */
  cast(q) {
    const { X, Y, light } = this.view;
    const el = light.sun.y;
    const set = this.castSet;
    const wide = (this.wide ??= this.models.map((m) => m.box * 0.5));
    set.n = 0;
    const R = CELL * 0.71 + 6;
    for (const k of this.cells) {
      const a = k.x * X.x + k.z * X.z;
      if (a < q.a0 - R || a > q.a1 + R) continue;
      const b = k.x * Y.x + k.z * Y.z;
      if (b + k.hi * Y.y + R * el < q.b0 || b + k.lo * Y.y - R * el > q.b1) continue;
      const d = k.data;
      for (let o = 0; o < d.length; o += 8) {
        const h = d[o + 3];
        const w = wide[d[o + 6]] * h;
        const ta = d[o] * X.x + d[o + 2] * X.z;
        if (ta + w < q.a0 || ta - w > q.a1) continue;
        const tb = d[o] * Y.x + d[o + 1] * Y.y + d[o + 2] * Y.z;
        if (tb + Y.y * h + w * el < q.b0 || tb - w * el > q.b1) continue;
        this.put(set, d, o);
      }
    }
    this.flush(set);
  }

  /** some com uma árvore (atropelada). */
  remove(index) {
    for (const c of this.cells) {
      const i = c.ids.indexOf(index);
      if (i < 0) continue;
      const o = i * 8;
      const [x, y, z, h] = c.data.subarray(o, o + 4);
      (this.gone ??= []).push([c.data, o + 3, h]);
      c.data[o + 3] = 0.001;
      this.view.redo(x, y, z, h * this.models[c.data[o + 6]].box, h);
      return;
    }
  }

  /** devolve as árvores atropeladas, para recomeçar a corrida. */
  restore() {
    for (const [data, at, h] of (this.gone ?? []).reverse()) {
      data[at] = h;
      this.view.redo(data[at - 3], data[at - 2], data[at - 1], h * this.models[data[at + 3]].box, h);
    }
    this.gone = [];
  }

  dispose() {
    const sets = [...this.nearSets, this.midSet, this.farSet, this.castSet, this.tuftSet];
    for (const s of sets) {
      s.mesh.removeFromParent();
      s.geo.dispose();
    }
    retire(this.view.renderer, new Set(sets.map((s) => s.mesh.material)));
    for (const m of this.twins) m.removeFromParent();
    this.shot.dispose();
    this.sunShot.dispose();
    this.leaf.dispose();
  }
}

export { NEAR_FS, NEAR_VS };
