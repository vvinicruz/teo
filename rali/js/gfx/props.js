/** objetos do percurso: obstáculos, arcos de largada e chegada, placas de curva, casas e torcida. */
import * as THREE from '../../vendor/three-0.187.0.min.js';
import { TAU, clamp, lerp, rng } from '../util.js';
import { BASE, DEPTH_FS, HEAD, LIGHT, OUT, PACK, SKY, STILL_FS, VS_COMMON } from './glsl.js';
import { Mesher, NEAR_FS, NEAR_VS, bough, frond, leafCard } from './flora.js';
import { ROCK_M, retire } from './textures.js';

const norm = (a) => {
  const l = Math.hypot(...a) || 1;
  return a.map((v) => v / l);
};

// ------------------------------------------------------------------ árvore no chão

/** tronco com raiz arrancada numa ponta e galhos quebrados. deitado ao longo de +y, em metros. */
function deadTree(mapId, seed, L, R, lush, whole) {
  const r = rng(Math.floor(seed * 9999) + 3);
  const m = new Mesher();
  const bx = r.range(-0.16, 0.16);
  const bz = r.range(-0.1, 0.1);
  const axis = (t) => [bx * Math.sin(t * 3.1), L * t, bz * Math.sin(t * 3.1)];
  const pts = [];
  const rad = [];
  const n = 9;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push(axis(t));
    rad.push(R * lerp(1, whole ? 0.16 : 0.8, t ** (whole ? 0.9 : 1.1)) * (t < 0.08 ? 1.25 : 1));
  }
  m.tube(pts, rad, 14, 0, { vScale: 0.42, ao: () => 0.85, sway: () => 0, rib: (a) => 1 + 0.05 * Math.sin(a * 3 + seed * 20) + 0.035 * Math.sin(a * 7), cap: !whole });
  // torrão de terra e raízes
  const clod = [];
  for (let i = 0; i <= 5; i++) clod.push([0, -0.42 + i * 0.13, 0]);
  m.tube(clod, [0.1, 0.62, 0.86, 0.82, 0.52, R * 1.1].map((q) => q * (0.7 + R)), 14, 0, { vScale: 0.5, ao: () => 0.6, rib: (a) => 1 + 0.16 * Math.sin(a * 5 + seed * 9) + 0.1 * Math.sin(a * 11) });
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * TAU + r.range(-0.2, 0.2);
    const len = r.range(0.55, 1.25);
    const d = [Math.cos(a), r.range(-0.55, 0.1), Math.sin(a)];
    const p0 = [d[0] * 0.3, -0.15, d[2] * 0.3];
    const p1 = [p0[0] + d[0] * len * 0.55, p0[1] + d[1] * len * 0.4, p0[2] + d[2] * len * 0.55];
    const p2 = [p1[0] + d[0] * len * 0.4 + r.range(-0.16, 0.16), p1[1] + r.range(-0.3, 0.2), p1[2] + d[2] * len * 0.4 + r.range(-0.16, 0.16)];
    m.tube([p0, p1, p2], [0.095, 0.05, 0.012], 6, 0, { vScale: 1.2, ao: () => 0.7 });
  }
  // tocos de galho
  for (let k = 0; k < 13; k++) {
    const t = r.range(0.2, 0.96);
    const a = r() * TAU;
    const p = axis(t);
    const len = r.range(0.18, 0.55);
    const d = norm([Math.cos(a), r.range(0.2, 0.7), Math.sin(a)]);
    m.tube([p, p.map((v, i) => v + d[i] * (R * 0.6 + len))], [0.045, 0.018], 5, 0, { vScale: 1, ao: () => 0.9, cap: true });
  }
  if (mapId === 'serra') {
    const rows = whole ? 20 : 6;
    let turn = r() * TAU;
    for (let l = 0; l < rows; l++) {
      const t = lerp(whole ? 0.13 : 0.24, 0.985, l / (rows - 1));
      const count = Math.round(lerp(8, 5, t));
      for (let k = 0; k < count; k++) {
        turn += TAU / count + r.range(-0.2, 0.2);
        if (r() > lush) continue;
        const len = L * (whole ? 0.23 : 0.17) * (1.04 - t) ** 0.84 * r.range(0.75, 1.15) + (whole ? 0.24 : 0.55);
        bough(m, axis(t), turn, len, { rise: lerp(0.1, 0.5, t), droop: 0.5 + r.range(-0.1, 0.12), fold: r.range(0.5, 0.9), width: 0.44, segs: 3, q: r() < 0.5 ? 0 : 1, ao0: 0.35, ao1: 0.95, top: 0 });
      }
    }
  } else if (mapId === 'mata') {
    // a que já estava no chão foi serrada para abrir passagem: sobra o tronco grosso, com a madeira clara no corte
    const limbs = whole ? 9 : 2;
    for (let k = 0; k < limbs; k++) {
      const t = whole ? lerp(0.5, 0.98, k / (limbs - 1)) : 0.3 + k * 0.17;
      const a = k * 2.39996 + r();
      const p = axis(t);
      const len = r.range(0.7, 1.35) * (1.15 - t * 0.5);
      const d = norm([Math.cos(a), 0.55, Math.sin(a)]);
      const e = p.map((v, i) => v + d[i] * len);
      m.tube([p, e], [0.07, 0.02], 6, 0, { vScale: 1, ao: () => 0.75 });
      const cards = Math.round(26 * lush);
      for (let c = 0; c < cards; c++) {
        const u = r() * 2 - 1;
        const q = r() * TAU;
        const h = Math.sqrt(1 - u * u);
        const o = [h * Math.cos(q), u, h * Math.sin(q)];
        // galho serrado: folhas soltas em volta da ponta, sem formar bola
        const s = whole ? r.range(0.45, 0.8) : r.range(0.05, 0.62);
        leafCard(m, e.map((v, i) => v + o[i] * s), o, r.range(0.75, 1.1), 0, r.range(0.55, 1), 0, r, whole ? 0.5 : 1.4);
      }
    }
    for (let k = 0; k < 5; k++) frond(m, axis(r.range(0.1, 0.5)), r() * TAU, r.range(0.5, 0.9), 1.2, 1.1, 0.2, 2, r, 0.5, 0, 4);
  } else {
    const limb = (p, d, len, rr, lvl) => {
      const q = p.map((v, i) => v + d[i] * len);
      m.tube([p, q], [rr, rr * 0.55], 5, 0, { vScale: 1, ao: () => 0.9 });
      if (lvl === 0) {
        for (let k = 0; k < 2 * lush; k++) leafCard(m, q, d, r.range(0.5, 0.8), 1, 0.9, 0, r, 0.8);
        return;
      }
      for (let k = 0; k < 3; k++) limb(q, norm(d.map((v) => v + r.range(-0.7, 0.7))), len * r.range(0.55, 0.8), rr * 0.55, lvl - 1);
    };
    for (let k = 0; k < 7; k++) {
      const a = k * 2.39996;
      limb(axis(lerp(0.42, 0.98, k / 6)), norm([Math.cos(a), 0.8, Math.sin(a)]), r.range(0.5, 0.95), 0.07, 2);
    }
  }
  return m.geometry();
}

function logPile(h, c) {
  const m = new Mesher();
  for (const l of h.logs) {
    const a = [l.a.x - c.x, l.a.y - c.y + l.r * 0.86, l.a.z - c.z];
    const b = [l.b.x - c.x, l.b.y - c.y + l.r * 0.86, l.b.z - c.z];
    const mid = a.map((v, i) => (v + b[i]) / 2);
    const rib = (q) => 1 + 0.04 * Math.sin(q * 3 + l.seed * 30);
    m.tube([mid, a], [l.r, l.r], 16, 0, { vScale: 0.5, ao: (t, q) => 0.75 + 0.25 * Math.sin(q), cap: true, rib });
    m.tube([mid, b], [l.r, l.r], 16, 0, { vScale: 0.5, ao: (t, q) => 0.75 + 0.25 * Math.sin(q), cap: true, rib });
  }
  return m.geometry();
}

const CAST_ONE_FS = /* glsl */ `
precision highp float;
in vec2 vUv2; in vec4 vExt; out vec4 o;
uniform sampler2D uLeaf;
${PACK}
void main() {
  if (vExt.x > 0.5 && vExt.x < 1.5 && texture(uLeaf, vUv2).a < 0.4) discard;
#ifdef STILL
  o = pack3(gl_FragCoord.z);
#else
  o = pack2(gl_FragCoord.z);
#endif
}
`;

// ------------------------------------------------------------------ pedras

/** pedra lascada: esfera cortada por planos ao acaso. */
export function boulder(seed, sub) {
  const r = rng(seed * 77 + 5);
  const t = (1 + Math.sqrt(5)) / 2;
  let v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(norm);
  let f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  for (let k = 0; k < sub; k++) {
    const mid = new Map();
    const half = (a, b) => {
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      if (!mid.has(key)) {
        v.push(norm(v[a].map((c, i) => c + v[b][i])));
        mid.set(key, v.length - 1);
      }
      return mid.get(key);
    };
    f = f.flatMap(([a, b, c]) => {
      const x = half(a, b);
      const y = half(b, c);
      const z = half(c, a);
      return [[a, x, z], [b, y, x], [c, z, y], [x, y, z]];
    });
  }
  const planes = Array.from({ length: 13 }, () => [norm([r.range(-1, 1), r.range(-0.8, 1), r.range(-1, 1)]), r.range(0.6, 0.9)]);
  v = v.map((p) => {
    let q = p;
    for (let k = 0; k < 2; k++) {
      for (const [n, h] of planes) {
        const e = q[0] * n[0] + q[1] * n[1] + q[2] * n[2] - h;
        if (e > 0) q = q.map((c, i) => c - n[i] * e * 0.94);
      }
    }
    const w = 1 + 0.05 * Math.sin(p[0] * 5 + seed) * Math.sin(p[1] * 6 + 2) * Math.sin(p[2] * 5 + 4);
    return [q[0] * w * 1.14, q[1] * w * 0.98, q[2] * w * 1.08];
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v.flat()), 3));
  g.setIndex(f.flat());
  g.computeVertexNormals();
  return g;
}

const ROCK_VS = /* glsl */ `
${VS_COMMON}
in vec4 iA; // x, y, z, tamanho
in vec4 iQ; // rotação
in vec4 iB; // chão, semente
out vec3 vP; out vec3 vL; out vec3 vLN; flat out vec4 vQ; flat out vec4 vI;
vec3 turn(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main() {
  vL = position * iA.w; vLN = normal; vQ = iQ; vI = iB;
  vec3 p = iA.xyz + turn(iQ, vL);
  vP = p;
  place(p, p);
}
`;
const ROCK_FS = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2DShadow;
${BASE}${SKY}${LIGHT}${HEAD}${OUT}
in vec3 vP; in vec3 vL; in vec3 vLN; flat in vec4 vQ; flat in vec4 vI;
uniform sampler2D uRock, uRockN;
uniform float uWet;
vec3 turn(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main() {
  fxBegin(vP);
  vec3 V = normalize(cameraPosition - vP);
  vec3 ln = normalize(vLN);
  vec3 w = pow(abs(ln), vec3(4.0)); w /= w.x + w.y + w.z;
  vec3 q = vL * ${(2.4 / ROCK_M).toFixed(4)} + vI.y;
  vec4 a = texture(uRock, q.zy), b = texture(uRock, q.xz), c = texture(uRock, q.xy);
  vec4 na = texture(uRockN, q.zy), nb = texture(uRockN, q.xz), nc = texture(uRockN, q.xy);
  vec4 col0 = a * w.x + b * w.y + c * w.z;
  vec4 nn = na * w.x + nb * w.y + nc * w.z;
  vec2 sa = (na.rg - 0.5) * 3.2, sb = (nb.rg - 0.5) * 3.2, sc = (nc.rg - 0.5) * 3.2;
  vec3 bump = vec3(sb.x * w.y + sc.x * w.z, sa.y * w.x + sc.y * w.z, sa.x * w.x + sb.y * w.y);
  vec3 N0 = normalize(turn(vQ, ln));
  vec3 N = normalize(turn(vQ, normalize(ln - bump * 0.55 * FXV(FX_NORMAIS))));
  vec3 alb = col0.rgb * col0.rgb * mix(0.8, 1.2, fract(vI.y * 13.0));
  float rough = nn.b, sss = 0.0;
  float low = smoothstep(-0.05, 0.4, vP.y - vI.x);
  float ao = nn.a * mix(0.35, 1.0, low);
  float n = texture(uNoise, vP.xz * 0.55).g;
  vec3 flatC = MAP == 2 ? vec3(0.8, 0.38, 0.18) : vec3(0.4, 0.46, 0.52);
#if MAP == 0
  float cap = smoothstep(0.42, 0.6, N0.y + (n - 0.5) * 0.7 + bump.x * 0.05);
  alb = mix(alb, vec3(0.85, 0.88, 0.93), cap); rough = mix(rough, 0.6, cap); sss = cap; ao = mix(ao, 1.0, cap * 0.7);
#elif MAP == 1
  float moss = smoothstep(0.3, 0.75, N0.y * 0.6 + n * 0.75);
  alb = mix(alb * 0.75, vec3(0.075, 0.12, 0.022), moss * 0.85);
  rough = mix(rough, 0.35, uWet * (1.0 - moss) * 0.7);
#else
  alb = mix(alb, vec3(0.55, 0.32, 0.19), smoothstep(0.55, 0.95, N0.y + (n - 0.5) * 0.4) * 0.5);
#endif
  alb = mix(flatC, alb, FXV(FX_RUIDO));
  float sh = sunShadow(vP, N0, -0.4);
  Surf sf = Surf(alb, rough, 0.0, N, ao, sss, vec3(1.0, 0.66, 0.52), 0.04, 0.15 * sss);
  vec3 col = shade(sf, vP, V, sh);
#ifdef HEADS
  col += headlights(vP, N, V, alb, rough) * uHeadOn;
#endif
  emitPixel(col, gFrac, N, vP);
}
`;

// ------------------------------------------------------------------ peças pintadas

/** tipos de superfície pintada, escolhidos por vértice. */
const K = { LISO: 0, TABUA: 1, JANELA: 2, SETA: 3, TEXTO: 4, PANO: 5, FITA: 6, TELHA: 7, XADREZ: 8, PEDRA: 9, CASACO: 10, CALCA: 11, GORRO: 12, BRACO: 13 };

/** montador de peças simples já nas coordenadas finais. */
class Kit {
  constructor() {
    this.pos = [];
    this.nor = [];
    this.uv = [];
    this.col = [];
    this.fx = [];
    this.idx = [];
    this.at(0, 0, 0, 0);
  }

  at(x, y, z, rot) {
    this.o = [x, y, z];
    this.c = Math.cos(rot);
    this.s = Math.sin(rot);
    return this;
  }

  v(p, n, u, v, col, kind, ao = 1, sway = 0, seed = 0) {
    const { c, s, o } = this;
    this.pos.push(o[0] + p[0] * c + p[2] * s, o[1] + p[1], o[2] - p[0] * s + p[2] * c);
    this.nor.push(n[0] * c + n[2] * s, n[1], -n[0] * s + n[2] * c);
    this.uv.push(u, v);
    this.col.push(...col);
    this.fx.push(kind, ao, sway, seed);
    return this.pos.length / 3 - 1;
  }

  quad(a, b, c, d, col, kind, { u0 = 0, v0 = 0, u1 = 1, v1 = 1, ao = 1, sway = 0, seed = 0, both = false } = {}) {
    const e1 = b.map((v, i) => v - a[i]);
    const e2 = d.map((v, i) => v - a[i]);
    const n = norm([e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]);
    const put = (nn, flip) => {
      const i = [[a, u0, v0], [b, u1, v0], [c, u1, v1], [d, u0, v1]].map(([p, u, v]) => this.v(p, nn, u, v, col, kind, ao, sway, seed));
      if (flip) this.idx.push(i[0], i[2], i[1], i[0], i[3], i[2]);
      else this.idx.push(i[0], i[1], i[2], i[0], i[2], i[3]);
    };
    put(n, false);
    if (both) put(n.map((v) => -v), true);
  }

  /** caixa. as faces de frente e de trás têm uv legível para textos e setas. */
  box(c, h, col, kind, { rx = 0, faces = null, ao = 1, seed = 0 } = {}) {
    const cs = Math.cos(rx);
    const sn = Math.sin(rx);
    const P = (x, y, z) => [c[0] + x * h[0], c[1] + y * h[1] * cs - z * h[2] * sn, c[2] + y * h[1] * sn + z * h[2] * cs];
    const o = { ao, seed };
    const side = faces ?? kind;
    this.quad(P(1, -1, -1), P(-1, -1, -1), P(-1, 1, -1), P(1, 1, -1), col, kind, o);
    this.quad(P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1), col, kind, o);
    this.quad(P(1, -1, 1), P(1, -1, -1), P(1, 1, -1), P(1, 1, 1), col, side, o);
    this.quad(P(-1, -1, -1), P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1), col, side, o);
    this.quad(P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1), col, side, o);
    this.quad(P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1), col, side, { ...o, ao: ao * 0.4 });
  }

  tube(pts, rad, sides, col, kind, { ao = 1, sway = 0, seed = 0, colors = null } = {}) {
    let prev = null;
    let ref = [0.02, 0, 1];
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)];
      const b = pts[Math.min(pts.length - 1, i + 1)];
      const t = norm(b.map((v, k) => v - a[k]));
      const x = norm([ref[1] * t[2] - ref[2] * t[1], ref[2] * t[0] - ref[0] * t[2], ref[0] * t[1] - ref[1] * t[0]]);
      const y = [t[1] * x[2] - t[2] * x[1], t[2] * x[0] - t[0] * x[2], t[0] * x[1] - t[1] * x[0]];
      ref = y;
      const row = [];
      for (let k = 0; k <= sides; k++) {
        const q = (k / sides) * TAU;
        const n = [0, 1, 2].map((j) => x[j] * Math.cos(q) + y[j] * Math.sin(q));
        row.push(this.v(p.map((v, j) => v + n[j] * (Array.isArray(rad) ? rad[i] : rad)), n, k / sides, i / (pts.length - 1), colors ? colors[i] : col, kind, ao, sway, seed));
      }
      if (prev) for (let k = 0; k < sides; k++) this.idx.push(prev[k], prev[k + 1], row[k], prev[k + 1], row[k + 1], row[k]);
      prev = row;
    });
  }

  ball(c, r, col, kind, { squash = 1, half = false, sway = 0 } = {}) {
    const rows = 7;
    const sides = 10;
    let prev = null;
    for (let j = 0; j <= rows; j++) {
      const a = lerp(half ? 0 : -Math.PI / 2, Math.PI / 2, j / rows);
      const row = [];
      for (let k = 0; k <= sides; k++) {
        const q = (k / sides) * TAU;
        const n = [Math.cos(a) * Math.sin(q), Math.sin(a), Math.cos(a) * Math.cos(q)];
        row.push(this.v([c[0] + n[0] * r, c[1] + n[1] * r * squash, c[2] + n[2] * r], n, k / sides, j / rows, col, kind, 1, sway));
      }
      if (prev) for (let k = 0; k < sides; k++) this.idx.push(prev[k], prev[k + 1], row[k], prev[k + 1], row[k + 1], row[k]);
      prev = row;
    }
  }

  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.nor), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.uv), 2));
    g.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(this.col), 3));
    g.setAttribute('aFx', new THREE.BufferAttribute(new Float32Array(this.fx), 4));
    g.setIndex(this.idx);
    return g;
  }
}

const PAINT_VS = /* glsl */ `
${VS_COMMON}
in vec3 aCol; in vec4 aFx;
uniform float uTime; uniform vec4 uWind;
#if INST == 1
in vec4 iA; // x, y, z, rumo
in vec4 iB; // lado, tombo, semente
#elif INST == 2
in vec4 iA;
in vec4 iB; // altura, animação, semente, quanto some
uniform vec4 uCarA[4];
#endif
out vec3 vP; out vec3 vN; out vec2 vT; out vec3 vC; flat out vec4 vF; flat out vec4 vI;
void main() {
  vec3 p = position, n = normal;
  vT = uv; vC = aCol; vF = aFx; vI = vec4(0.0);
#if INST > 0
  vI = iB;
#if INST == 1
  // placa atropelada deita para a frente
  float f = iB.y * 1.5, cf = cos(f), sf = sin(f);
  p = vec3(p.x, p.y * cf - p.z * sf, p.y * sf + p.z * cf);
  n = vec3(n.x, n.y * cf - n.z * sf, n.y * sf + n.z * cf);
  p.y += 0.04 * iB.y;
#else
  float sd = iB.z, t = uTime;
  // braços: giram em volta do ombro
  if (aFx.z > 0.0) {
    float q = aFx.w;
    vec2 pv = vec2(0.2 * q, 1.36);
    float up = mix(0.15, 1.0, step(0.35, fract(sd * 7.0)));
    float a = q * (mix(2.3, 0.15, up) + sin(t * (5.0 + sd * 4.0) + sd * 40.0 + q) * 0.42 * up);
    float ca = cos(a), sa = sin(a);
    vec2 r = p.xy - pv;
    p.xy = pv + vec2(ca * r.x + sa * r.y, -sa * r.x + ca * r.y);
    n.xy = vec2(ca * n.x + sa * n.y, -sa * n.x + ca * n.y);
  }
  float jump = max(0.0, sin(t * (4.0 + 3.0 * sd) + sd * 60.0)) * step(0.55, fract(sd * 3.7)) * 0.13;
  p *= iB.x / 1.75;
  p.y += jump;
  p.x += sin(t * 1.4 + sd * 30.0) * 0.03 * p.y;
#endif
  float c = cos(iA.w), s = sin(iA.w);
  p = vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c);
  n = vec3(n.x * c + n.z * s, n.y, -n.x * s + n.z * c);
  p += iA.xyz;
#if INST == 2
  // torcida pula para trás quando um carro vem em cima
  for (int i = 0; i < 4; i++) {
    vec2 d = iA.xz - uCarA[i].xz;
    float r = length(d);
    p.xz += d / max(r, 0.1) * max(0.0, 4.6 - r) * 0.85;
  }
#endif
#else
  if (aFx.z > 0.0) {
    float w = sin(uTime * 4.2 + p.y * 2.1 + p.x * 1.3 + aFx.w * 20.0) + 0.5 * sin(uTime * 7.7 + p.y * 3.7 + aFx.w * 9.0);
    p += n * w * aFx.z * 0.09 * (0.5 + uWind.z);
  }
#endif
  vN = n; vP = p;
  place(p, p);
}
`;
const PAINT_FS = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2DShadow;
${BASE}${SKY}${LIGHT}${HEAD}${OUT}
in vec3 vP; in vec3 vN; in vec2 vT; in vec3 vC; flat in vec4 vF; flat in vec4 vI;
uniform sampler2D uText;
uniform float uGlow, uWet;
float aa(float d) { float w = fwidth(d) * 0.75 + 1e-5; return 1.0 - smoothstep(-w, w, d); }
vec3 hue(float h) { return clamp(abs(fract(h + vec3(0.0, 0.667, 0.333)) * 6.0 - 3.0) - 1.0, 0.0, 1.0); }
void main() {
  fxBegin(vP);
  vec3 N = normalize(vN), V = normalize(cameraPosition - vP);
  vec3 N0 = N;
#if INST == 2
  // quem fica entre a câmera e o jogador some aos poucos
  if (vI.w > 0.0 && ign(gl_FragCoord.xy) < vI.w) discard;
#endif
  float k = floor(vF.x + 0.5), rough = 0.6, ao = vF.y, thin = 0.0, f0 = 0.04;
  vec3 alb = vC, emit = vec3(0.0);
  float n1 = texture(uNoise, vP.xz * 0.31 + vP.y * 0.21).g;
  float snowy = 1.0;
  if (k == 1.0) {
    float b = fract(vT.y * vF.w), id = floor(vT.y * vF.w);
    float gap = smoothstep(0.0, 0.09, b) * smoothstep(1.0, 0.93, b);
    float g = texture(uNoise, vec2(vT.x * 1.1 + id * 0.37, vT.y * 7.0)).g;
    alb *= mix(0.35, 1.0, gap) * (0.62 + 0.75 * g) * mix(0.85, 1.12, fract(id * 0.617));
    N = normalize(N + vec3(0.0, (b < 0.5 ? 1.0 : -1.0) * (1.0 - gap) * 0.7, 0.0) * FXV(FX_NORMAIS));
    rough = 0.82; snowy = 0.6;
  } else if (k == 2.0) {
    vec2 q = abs(fract(vT * vec2(2.0, 2.0)) - 0.5);
    float bar = 1.0 - aa(max(q.x, q.y) - 0.44);
    float edge = max(abs(vT.x - 0.5), abs(vT.y - 0.5));
    bar = max(bar, step(0.46, edge));
    alb = mix(vec3(0.05), vec3(0.62, 0.58, 0.5), bar);
    float lamp = 0.55 + 0.6 * smoothstep(0.1, 0.9, vT.y) * texture(uNoise, vec2(vT.x * 0.4 + vF.w, 0.2)).r;
    emit = vec3(1.0, 0.56, 0.2) * (1.0 - bar) * lamp * uGlow;
    rough = 0.12; snowy = 0.0;
  } else if (k == 3.0) {
    // seta tripla apontando para dentro da curva
    float x = vI.x > 0.0 ? 1.0 - vT.x : vT.x;
    float m = fract(x * 3.0 - abs(vT.y - 0.5) * 1.15 * -1.0 - 0.62 + 0.0);
    float arrow = step(0.42, m);
    vec2 e = abs(vT - 0.5);
    float rim = step(0.455, max(e.x, e.y));
    alb = mix(vec3(0.92, 0.92, 0.88), vec3(0.72, 0.02, 0.018), max(arrow, rim));
    rough = 0.32; snowy = 0.25;
#ifdef HEADS
    emit = alb * 0.02;
#endif
  } else if (k == 4.0) {
    float ink = texture(uText, vec2(vT.x, vT.y * 0.5 + (vF.w > 0.5 ? 0.0 : 0.5))).a;
    alb = mix(vC, vec3(0.94), ink); rough = 0.45; snowy = 0.0;
    emit = alb * uGlow * 0.12;
  } else if (k == 5.0) {
    alb = mix(vC, vec3(0.95), aa(abs(vT.y - 0.52) - 0.09)); thin = 0.6; rough = 0.7; snowy = 0.0;
  } else if (k == 6.0) {
    alb = mix(vec3(0.92), vec3(0.78, 0.03, 0.02), step(0.5, fract(vT.x))); thin = 0.5; rough = 0.4; snowy = 0.0;
  } else if (k == 7.0) {
#if MAP == 0
    alb = vec3(0.09, 0.075, 0.07); snowy = 1.6;
#else
    // telha de barro
    float c = sin(vT.x * TAU * vF.w) * 0.5 + 0.5;
    float r = fract(vT.y * vF.w * 0.55);
    alb = vC * mix(0.42, 1.1, c) * mix(0.6, 1.0, smoothstep(0.0, 0.16, r)) * (0.7 + 0.6 * n1);
    rough = 0.85;
#endif
  } else if (k == 8.0) {
    vec2 g = floor(vT * vec2(vF.w, 2.0));
    alb = mod(g.x + g.y, 2.0) < 0.5 ? vec3(0.02) : vec3(0.92); rough = 0.4; snowy = 0.0;
  } else if (k == 9.0) {
    alb *= 0.6 + 0.8 * texture(uNoise, vT * 3.0).g; rough = 0.9;
  } else if (k >= 10.0) {
    float h = fract(vI.z * 5.31);
    if (k == 10.0 || k == 13.0) alb = mix(mix(vec3(0.05, 0.06, 0.09), hue(h) * vec3(0.62, 0.5, 0.6) + 0.02, step(0.3, fract(vI.z * 11.0))), vec3(0.7), step(0.9, fract(vI.z * 17.0)));
    else if (k == 11.0) alb = mix(vec3(0.03, 0.035, 0.05), vec3(0.12, 0.1, 0.085), fract(vI.z * 23.0));
    else alb = hue(fract(vI.z * 9.7)) * vec3(0.7, 0.55, 0.6) + 0.03;
    rough = 0.85; snowy = 0.0;
    if (k == 13.0 && vF.y > 1.5) { alb = vec3(0.5, 0.3, 0.2); ao = 1.0; }
  }
  float dn = FXV(FX_RUIDO), sss = 0.0;
#if MAP == 0
  float cap = smoothstep(0.42, 0.62, N0.y * snowy + (n1 - 0.5) * 0.5) * step(0.05, snowy);
  alb = mix(alb, vec3(0.85, 0.88, 0.93), cap * dn); rough = mix(rough, 0.6, cap); sss = cap;
#elif MAP == 1
  alb *= 1.0 - 0.3 * uWet * dn; rough = mix(rough, rough * 0.5, uWet);
#else
  if (k < 10.0) alb = mix(alb, vec3(0.5, 0.29, 0.17), smoothstep(0.35, 1.0, n1 * 0.8 + max(N0.y, 0.0) * 0.4) * 0.35 * dn);
#endif
  sss = max(sss, thin);
  float sh = sunShadow(vP, N0, -0.4);
  Surf sf = Surf(alb, rough, 0.0, N, min(ao, 1.0), sss, mix(vec3(1.0, 0.66, 0.52), alb * 1.4, step(0.01, thin)), f0, thin);
  vec3 col = shade(sf, vP, V, sh) + emit;
#ifdef HEADS
  col += headlights(vP, N, V, alb, rough) * uHeadOn * (k == 3.0 ? 2.2 : 1.0);
#endif
  emitPixel(col, gFrac, N, vP);
}
`;

function textAtlas() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#fff';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.font = '800 104px "Archivo", "Arial Black", "Helvetica Neue", Arial, sans-serif';
  x.letterSpacing = '6px';
  x.fillText('largada', 512, 66);
  x.fillText('chegada', 512, 194);
  const t = new THREE.CanvasTexture(c);
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = 4;
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

const LIME = [0.2, 0.64, 0.035];
const INK = [0.012, 0.016, 0.02];
const SNOW = [0.9, 0.9, 0.88];

function arch(kit, a) {
  kit.at(a.x, a.y, a.z, a.th);
  const W = a.w + 1.25;
  const H = 5.5;
  const end = a.kind === 'chegada';
  const pts = [];
  const colors = [];
  const add = (x, y) => {
    pts.push([x, y, 0]);
  };
  for (let y = -0.8; y < H - 1.2; y += 0.55) add(W, y);
  for (let k = 0; k <= 7; k++) {
    const q = (k / 7) * Math.PI * 0.5;
    add(W - 1.2 + Math.cos(q) * 1.2, H - 1.2 + Math.sin(q) * 1.2);
  }
  for (let x = W - 1.8; x > -(W - 1.5); x -= 0.6) add(x, H);
  for (let k = 7; k >= 0; k--) {
    const q = (k / 7) * Math.PI * 0.5;
    add(-(W - 1.2 + Math.cos(q) * 1.2), H - 1.2 + Math.sin(q) * 1.2);
  }
  for (let y = H - 1.4; y > -0.9; y -= 0.55) add(-W, y);
  pts.forEach((p, i) => colors.push(Math.floor(i / 3) % 2 ? (end ? INK : LIME) : SNOW));
  kit.tube(pts, 0.46, 14, null, K.LISO, { colors });
  kit.box([0, H - 1.02, 0], [W - 1.15, 0.52, 0.06], end ? INK : [0.018, 0.09, 0.024], K.TEXTO, { faces: K.LISO, seed: end ? 1 : 0 });
  if (end) kit.box([0, H - 1.72, 0], [W - 1.15, 0.17, 0.055], SNOW, K.XADREZ, { faces: K.LISO, seed: 28 });
}

function banner(kit, q, col, seed) {
  kit.at(q.x, q.y, q.z, q.rot);
  kit.tube([[0, -0.3, 0], [0, 3.5, 0]], [0.028, 0.014], 6, [0.12, 0.12, 0.13], K.LISO);
  for (let j = 0; j < 6; j++) {
    const y0 = 0.9 + j * 0.43;
    const y1 = y0 + 0.43;
    const w = (y) => 0.02 + 0.72 * Math.sqrt(clamp((3.5 - y) / 1.1, 0, 1));
    const sway = 0.55;
    kit.quad([0.02, y0, 0], [w(y0), y0, 0], [w(y1), y1, 0], [0.02, y1, 0], col, K.PANO, { v0: j / 6, v1: (j + 1) / 6, sway, seed, both: true });
  }
}

function house(kit, h, mapId) {
  kit.at(h.x, h.y, h.z, h.rot);
  const style = {
    serra: { wall: h.seed < 0.5 ? [0.3, 0.045, 0.03] : [0.2, 0.12, 0.065], kind: K.TABUA, boards: 13, trim: [0.8, 0.78, 0.72], roof: [0.1, 0.08, 0.07], pitch: 0.92 },
    mata: { wall: h.seed < 0.5 ? [0.82, 0.78, 0.68] : [0.7, 0.62, 0.36], kind: K.LISO, boards: 1, trim: [0.05, 0.2, 0.42], roof: [0.52, 0.2, 0.1], pitch: 0.6 },
    chapada: { wall: h.seed < 0.5 ? [0.66, 0.4, 0.24] : [0.78, 0.7, 0.58], kind: K.LISO, boards: 1, trim: [0.1, 0.3, 0.32], roof: [0.55, 0.25, 0.14], pitch: 0.52 },
  }[mapId];
  const X = 3.3;
  const Z = 2.4;
  const H = 2.55 + h.rise;
  const base = -0.9;
  const seed = style.boards;
  kit.box([0, (H + base) / 2, 0], [X, (H - base) / 2, Z], style.wall, style.kind, { seed });
  const top = H + Z * style.pitch;
  // empenas
  for (const s of [-1, 1]) {
    const a = [s * X, H, s * Z];
    const b = [s * X, H, -s * Z];
    const c = [s * X, top, 0];
    kit.quad(a, b, c, c, style.wall, style.kind, { seed: seed * 0.5 });
  }
  // telhado com beiral
  const ex = X + 0.45;
  const ez = Z + 0.6;
  const drop = H - 0.6 * style.pitch;
  for (const s of [-1, 1]) {
    const o = { seed: 9 };
    kit.quad([-s * ex, drop, s * ez], [s * ex, drop, s * ez], [s * ex, top + 0.02, 0], [-s * ex, top + 0.02, 0], style.roof, K.TELHA, o);
    kit.quad([s * ex, drop - 0.14, s * ez], [-s * ex, drop - 0.14, s * ez], [-s * ex, top - 0.12, 0], [s * ex, top - 0.12, 0], style.trim, K.LISO, { ao: 0.45 });
    kit.quad([-s * ex, drop - 0.14, s * ez], [s * ex, drop - 0.14, s * ez], [s * ex, drop, s * ez], [-s * ex, drop, s * ez], style.trim, K.LISO);
    for (const q of [-1, 1]) {
      const A = [q * ex, drop - 0.14, s * ez];
      const B = [q * ex, top - 0.12, 0];
      const C = [q * ex, top + 0.02, 0];
      const D = [q * ex, drop, s * ez];
      if (q * s > 0) kit.quad(A, B, C, D, style.trim, K.LISO);
      else kit.quad(B, A, D, C, style.trim, K.LISO);
    }
  }
  const floor = h.rise * 0.6;
  // porta, janelas e chaminé
  kit.box([-0.2, floor + 1.02, Z + 0.02], [0.46, 1.0, 0.04], style.trim, K.LISO);
  for (const [x, z, s] of [[-2.0, Z, 1], [1.7, Z, 1], [-1.6, -Z, -1], [1.6, -Z, -1]]) {
    kit.box([x, floor + 1.42, z + s * 0.015], [0.58, 0.5, 0.035], style.trim, K.JANELA, { faces: K.LISO, seed: h.seed + x * 0.1 });
  }
  for (const s of [-1, 1]) {
    const y0 = floor + 0.95;
    const p = (z, y) => [s * (X + 0.03), y, z];
    kit.quad(p(s * 0.55, y0), p(-s * 0.55, y0), p(-s * 0.55, y0 + 0.95), p(s * 0.55, y0 + 0.95), style.trim, K.JANELA, { seed: h.seed + s * 0.3 });
  }
  kit.box([1.7, top - 0.1, -0.75], [0.3, 0.85, 0.3], [0.32, 0.26, 0.23], K.PEDRA);
}

function person() {
  const k = new Kit();
  for (const s of [-1, 1]) {
    k.tube([[s * 0.1, 0, 0.02], [s * 0.1, 0.42, 0.015], [s * 0.085, 0.86, 0]], [0.062, 0.07, 0.095], 7, INK, K.CALCA, { ao: 0.8 });
    k.box([s * 0.1, 0.045, 0.06], [0.055, 0.05, 0.13], [0.03, 0.025, 0.02], K.LISO);
    k.tube([[s * 0.2, 1.36, 0], [s * 0.22, 1.6, 0.03], [s * 0.23, 1.82, 0.05]], [0.062, 0.052, 0.045], 6, INK, K.BRACO, { sway: 1, seed: s });
    k.tube([[s * 0.23, 1.8, 0.05], [s * 0.232, 1.92, 0.055]], [0.045, 0.03], 6, INK, K.BRACO, { sway: 1, seed: s, ao: 2 });
  }
  k.tube([[0, 0.8, 0], [0, 0.98, 0], [0, 1.24, 0], [0, 1.4, 0], [0, 1.47, 0]], [0.17, 0.185, 0.21, 0.185, 0.08], 10, INK, K.CASACO);
  k.tube([[0, 1.44, 0], [0, 1.54, 0.01]], [0.055, 0.055], 6, [0.5, 0.3, 0.2], K.LISO);
  k.ball([0, 1.62, 0.01], 0.108, [0.5, 0.3, 0.2], K.LISO, { squash: 1.15 });
  k.ball([0, 1.65, -0.005], 0.122, INK, K.GORRO, { half: true, squash: 1.0 });
  return k.geometry();
}

function signGeo() {
  const k = new Kit();
  k.box([0, 0.98, 0], [0.62, 0.33, 0.018], [0.6, 0.6, 0.6], K.SETA, { faces: K.LISO });
  for (const s of [-1, 1]) k.box([s * 0.42, 0.38, 0.04], [0.028, 0.62, 0.02], [0.24, 0.17, 0.1], K.LISO);
  return k.geometry();
}

export class Props {
  constructor(view, mapId, mapIndex, track, world, tex, flora, { heads }) {
    this.view = view;
    this.track = track;
    this.world = world;
    const { G, own, q } = view;
    const defines = { MAP: mapIndex, BLOCKERS: q.blockers, TAPS: q.taps, ...(heads ? { HEADS: 1 } : {}) };
    this.group = new THREE.Group();
    /** sombra de quem se mexe (`shade`) e do que fica parado (`rest`). */
    this.shade = new THREE.Group();
    this.rest = new THREE.Group();
    this.back = new THREE.Group();
    view.main.add(this.group);
    view.casters.add(this.shade);
    view.still.add(this.rest);
    view.mirrored.add(this.back);
    this.mats = [];
    this.geos = [];
    this.sets = [];
    const night = heads || view.light.sun.y < 0.3;
    this.text = textAtlas();
    const glow = { value: night ? (view.light.preset.night ? 1.5 : 2.6) : 0.35 };
    const mk = (vs, fs, uniforms, extra = {}) => {
      const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vs, fragmentShader: fs, uniforms: { ...G, ...uniforms }, defines: { ...defines, ...extra.defines }, side: extra.side ?? THREE.FrontSide });
      this.mats.push(m);
      return m;
    };
    const keep = (g) => {
      this.geos.push(g);
      return g;
    };
    const pose = (mesh, cull = false) => {
      mesh.matrixAutoUpdate = false;
      mesh.frustumCulled = cull;
      return mesh;
    };

    // --- obstáculos de madeira
    this.trees = [];
    for (const h of track.hazards) {
      if (h.type !== 'tronco' && h.type !== 'cai' && h.type !== 'toras') continue;
      const u = {
        uModel: { value: new THREE.Matrix4() }, uPrevModel: { value: new THREE.Matrix4() }, uFloor: { value: new THREE.Vector3(-999, -999, 1) }, uLeaf: flora.own.uLeaf,
      };
      let geo;
      let entry;
      if (h.type === 'toras') {
        const c = { x: h.logs[0].a.x, y: h.logs[0].a.y, z: h.logs[0].a.z };
        geo = keep(logPile(h, c));
        u.uModel.value.makeTranslation(c.x, c.y, c.z);
        u.uPrevModel.value.copy(u.uModel.value);
        entry = { h, u, at: new THREE.Vector3(c.x, c.y, c.z) };
      } else {
        const L = Math.hypot(h.tip.x - h.root.x, h.tip.y - h.root.y, h.tip.z - h.root.z);
        const whole = h.type === 'cai';
        const R = h.radius * (whole ? 0.85 : 1.22);
        geo = keep(deadTree(mapId, h.seed, L, R, whole ? 0.95 : 0.62, whole));
        u.uFloor.value.set(h.root.y, h.tip.y, L);
        entry = { h, u, L, R, at: new THREE.Vector3(h.root.x, h.root.y, h.root.z) };
      }
      const mesh = pose(new THREE.Mesh(geo, mk(NEAR_VS, NEAR_FS, u, { defines: { ONE: 1 }, side: THREE.DoubleSide })));
      const still = h.type !== 'cai';
      const cast = pose(new THREE.Mesh(geo, mk(NEAR_VS, CAST_ONE_FS, u, { defines: { ONE: 1, ...(still ? { STILL: 1 } : {}) }, side: THREE.DoubleSide })));
      this.group.add(mesh);
      (still ? this.rest : this.shade).add(cast);
      entry.still = still;
      // bola em volta da árvore inteira, da raiz à ponta
      const [p, q] = h.type === 'toras' ? [h.logs[0].a, h.logs[h.logs.length - 1].b] : [h.root, h.tip];
      entry.mid = new THREE.Vector3((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2);
      entry.reach = Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) * (still ? 0.6 : 1.1) + 3;
      entry.mesh = mesh;
      entry.cast = cast;
      this.trees.push(entry);
      this.poseTree(entry, true);
    }

    // --- pedras
    const uRock = { uRock: { value: tex.rock.texture }, uRockN: { value: tex.rockN.texture }, uWet: own.uWet };
    const rockMat = mk(ROCK_VS, ROCK_FS, uRock);
    const rockCast = mk(ROCK_VS, DEPTH_FS, {});
    const rockStill = mk(ROCK_VS, STILL_FS, {});
    const list = world.rocks.map((k) => ({ ...k, ground: k.y - k.r * 0.12 }));
    this.rolling = [];
    for (const h of track.hazards) {
      for (const k of h.rocks ?? []) {
        const item = { x: k.x, y: k.y + k.r * 0.55, z: k.z, r: k.r, seed: k.seed, s: h.s, ground: k.y, big: true };
        if (h.type === 'rola') this.rolling.push({ h, item, q: new THREE.Quaternion(), last: { ...h.from } });
        list.push(item);
      }
    }
    const e = new THREE.Euler();
    for (const k of list) {
      const t = rng(Math.floor(k.seed * 9973));
      k.q = new THREE.Quaternion().setFromEuler(e.set(t.range(-0.3, 0.3), t() * TAU, t.range(-0.3, 0.3)));
      k.shape = Math.floor(t() * 3);
    }
    this.rocks = list;
    const names = ['iA', 'iQ', 'iB'];
    this.rockSets = [];
    this.rockFar = [];
    this.rockRest = [];
    this.rockRoll = [];
    for (let i = 0; i < 3; i++) {
      const base = keep(boulder(i + 1, 2));
      this.rockSets.push(this.instanced(keep(boulder(i + 1, 3)), 60, rockMat, null, names));
      this.rockFar.push(this.instanced(base, 90, rockMat, null, names));
      // as paradas entram no mapa parado; as que rolam, no de cada quadro
      const mine = list.filter((k) => k.shape === i);
      const roll = this.rolling.filter((k) => k.item.shape === i).length;
      this.rockRest.push({ ...this.sown(base, Math.max(1, mine.length - roll), rockStill, this.rest, names), list: mine.filter((k) => !this.rolling.some((r) => r.item === k)) });
      if (roll) this.rockRoll.push({ ...this.sown(base, roll, rockCast, this.shade, names), list: this.rolling.filter((k) => k.item.shape === i).map((k) => k.item) });
    }

    // --- placas de curva
    this.signs = world.decor.signs.map((k) => ({ ...k, fall: 0, going: 0 }));
    const uText = { uText: { value: this.text }, uGlow: glow, uWet: own.uWet, uCarA: own.uCarA };
    this.signSet = this.instanced(keep(signGeo()), Math.max(1, this.signs.length), mk(PAINT_VS, PAINT_FS, uText, { defines: { INST: 1 } }), mk(PAINT_VS, DEPTH_FS, uText, { defines: { INST: 1 } }), ['iA', 'iB']);
    this.people = world.decor.people;
    this.crowd = this.instanced(keep(person()), 70, mk(PAINT_VS, PAINT_FS, uText, { defines: { INST: 2 } }), mk(PAINT_VS, DEPTH_FS, uText, { defines: { INST: 2 } }), ['iA', 'iB']);

    // --- arcos, bandeiras, fitas e casas: peças fixas
    const paint = mk(PAINT_VS, PAINT_FS, uText, { defines: { INST: 0 } });
    const paintCast = mk(PAINT_VS, STILL_FS, uText, { defines: { INST: 0 }, side: THREE.DoubleSide });
    const fixed = (kit) => {
      if (!kit.idx.length) return;
      const geo = keep(kit.geometry());
      geo.computeBoundingSphere();
      this.group.add(pose(new THREE.Mesh(geo, paint), true));
      this.rest.add(pose(new THREE.Mesh(geo, paintCast), true));
      this.back.add(pose(new THREE.Mesh(geo, paint), true));
    };
    const p = {};
    const spot = (s, d) => {
      track.toWorld(s, d, p);
      return { x: p.x, z: p.z, th: p.th, y: track.heightAt(p.x, p.z, s) };
    };
    world.decor.arches.forEach((a, k) => {
      const kit = new Kit();
      arch(kit, a);
      const s0 = k ? track.finishS : track.startS;
      const hues = [LIME, [0.03, 0.12, 0.55], [0.75, 0.05, 0.03], [0.85, 0.5, 0.02]];
      for (const side of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
          const s = s0 - 12 + i * 7 + (k ? 3 : -8);
          const g = spot(s, side * (track.hw[Math.round(s)] + 2.2));
          banner(kit, { ...g, rot: g.th + (side > 0 ? Math.PI : 0) }, hues[(i + k) % 4], i * 0.21 + k);
        }
        // fita listrada separando a torcida
        let prev = null;
        for (let i = 0; i <= 14; i++) {
          const s = clamp(s0 - 38 + i * 3, 4, track.n - 5);
          const g = spot(s, side * (track.hw[Math.round(s)] + 2.85));
          kit.at(0, 0, 0, 0);
          kit.tube([[g.x, g.y - 0.2, g.z], [g.x, g.y + 1.05, g.z]], 0.022, 5, [0.5, 0.36, 0.2], K.LISO);
          if (prev) {
            for (const hgt of [0.62, 0.98]) kit.quad([prev.x, prev.y + hgt - 0.05, prev.z], [g.x, g.y + hgt - 0.05, g.z], [g.x, g.y + hgt + 0.03, g.z], [prev.x, prev.y + hgt + 0.03, prev.z], SNOW, K.FITA, { u1: 5, sway: 0.25, seed: i * 0.3, both: true });
          }
          prev = g;
        }
      }
      fixed(kit);
    });
    for (const h of world.decor.houses) {
      const kit = new Kit();
      house(kit, h, mapId);
      fixed(kit);
    }
    const stakes = new Kit();
    for (const h of track.hazards) {
      if (h.type !== 'monte' && h.type !== 'salto') continue;
      for (const side of [-1, 1]) {
        const s = h.s - (h.type === 'salto' ? 3 : 0);
        const g = spot(s, side * (track.hw[Math.round(s)] + 0.9));
        stakes.at(g.x, g.y, g.z, g.th);
        stakes.tube([[0, -0.3, 0], [0, 1.25, 0]], 0.022, 5, [0.55, 0.4, 0.2], K.LISO);
        stakes.quad([0, 0.92, 0], [side * -0.42, 0.98, 0], [side * -0.42, 1.18, 0], [0, 1.24, 0], [0.9, 0.24, 0.01], K.LISO, { sway: 0.4, both: true });
      }
    }
    fixed(stakes);
    this.frame = 0;
  }

  /** muitas cópias de uma malha, cada uma com os seus números. */
  sown(base, cap, material, parent, names) {
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = base.index;
    for (const [k, a] of Object.entries(base.attributes)) geo.setAttribute(k, a);
    const buf = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * names.length * 4), names.length * 4, 1).setUsage(THREE.DynamicDrawUsage);
    names.forEach((n, i) => geo.setAttribute(n, new THREE.InterleavedBufferAttribute(buf, 4, i * 4)));
    geo.instanceCount = 0;
    const mesh = new THREE.Mesh(geo, material);
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    parent.add(mesh);
    this.sets.push(geo);
    return { geo, buf, mesh, cap, n: 0, w: names.length * 4 };
  }

  /** o mesmo, com a sombra ao lado quando ela se mexe junto. */
  instanced(base, cap, material, castMaterial, names) {
    const set = this.sown(base, cap, material, this.group, names);
    if (!castMaterial) return set;
    const cast = new THREE.Mesh(set.geo, castMaterial);
    cast.frustumCulled = false;
    cast.matrixAutoUpdate = false;
    this.shade.add(cast);
    return { ...set, cast };
  }

  put(set, a, b, c, d, e, f, g, h, i = 0, j = 0) {
    if (set.n >= set.cap) return;
    const v = set.buf.array;
    const o = set.n * set.w;
    v[o] = a;
    v[o + 1] = b;
    v[o + 2] = c;
    v[o + 3] = d;
    v[o + 4] = e;
    v[o + 5] = f;
    v[o + 6] = g;
    v[o + 7] = h;
    if (set.w > 8) {
      v[o + 8] = i;
      v[o + 9] = j;
    }
    set.n++;
  }

  flush(set) {
    set.geo.instanceCount = set.n;
    set.mesh.visible = set.n > 0;
    if (set.cast) set.cast.visible = set.n > 0;
    if (!set.n) return;
    set.buf.clearUpdateRanges();
    set.buf.addUpdateRange(0, set.n * set.w);
    set.buf.needsUpdate = true;
  }

  sow(set, k) {
    this.put(set, k.x, k.y, k.z, k.r, k.q.x, k.q.y, k.q.z, k.q.w, k.ground, k.seed);
  }

  /** quem faz sombra dentro do pedaço `q`: pedras em `sets`, árvores conforme `still`. */
  pick(q, sets, still) {
    const { view } = this;
    for (const t of this.trees) if (t.still === still) t.cast.visible = view.falls(q, t.mid.x, t.mid.y, t.mid.z, t.reach);
    for (const s of sets) {
      s.n = 0;
      for (const k of s.list) if (view.falls(q, k.x, k.y, k.z, k.r * 1.6)) this.sow(s, k);
      this.flush(s);
    }
  }

  /** sombra do que fica parado, para o mapa que só é refeito aos poucos. */
  cast(q) {
    this.pick(q, this.rockRest, true);
  }

  /** sombra do que se mexe, todo quadro. */
  move(q) {
    this.pick(q, this.rockRoll, false);
  }

  /** gira a árvore do ângulo em pé até deitada, sempre apoiada na raiz. */
  poseTree(t, first = false) {
    const { h, u } = t;
    if (h.type === 'toras') return;
    const dir = new THREE.Vector3(h.tip.x - h.root.x, h.tip.y - h.root.y, h.tip.z - h.root.z).normalize();
    const flat = new THREE.Vector3(dir.x, 0, dir.z).normalize();
    const a = h.type === 'cai' ? h.angle ?? 0 : Math.PI / 2;
    const k = Math.sin(a);
    const up = new THREE.Vector3(0, 1, 0);
    const y = up.clone().multiplyScalar(Math.cos(a)).addScaledVector(k > 0.98 ? dir : flat.clone().lerp(dir, k), k).normalize();
    const x = new THREE.Vector3().crossVectors(y, new THREE.Vector3(-flat.z, 0, flat.x)).normalize();
    const z = new THREE.Vector3().crossVectors(x, y).normalize();
    u.uPrevModel.value.copy(u.uModel.value);
    u.uModel.value.makeBasis(x, y, z).setPosition(h.root.x, h.root.y + lerp(0.1, t.R * 0.82, k), h.root.z);
    if (first) u.uPrevModel.value.copy(u.uModel.value);
    t.angle = a;
  }

  /** atualiza o que se mexe e escolhe o que está perto. devolve as placas atropeladas agora. */
  update(camera, cars, dt) {
    const e = camera.position;
    const hit = [];
    this.frame++;
    for (const t of this.trees) {
      const near = t.at.distanceToSquared(e) < 260 * 260;
      t.mesh.visible = near;
      if (!near) continue;
      if (t.h.type === 'cai' && (t.h.angle !== t.angle || t.live)) {
        t.live = t.h.angle !== t.angle;
        this.poseTree(t);
      }
    }
    for (const k of this.rolling) {
      const { h, item, q, last } = k;
      const w = h.pos;
      const dx = w.x - last.x;
      const dz = w.z - last.z;
      const l = Math.hypot(dx, dz);
      if (l > 1e-4 && l < 6) q.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(dz / l, 0, -dx / l), l / item.r));
      item.x = w.x;
      item.y = w.y - (h.state === 'espera' ? 0.2 : 0);
      item.z = w.z;
      item.ground = w.y - item.r * 0.8 - (h.hop ?? 0);
      item.q = q;
      k.last = { x: w.x, y: w.y, z: w.z };
    }
    if (this.frame % 6 === 1 || this.rolling.some((k) => k.h.state === 'movendo')) {
      for (const s of [...this.rockSets, ...this.rockFar]) s.n = 0;
      const seen = [];
      for (const k of this.rocks) {
        const d = (k.x - e.x) ** 2 + (k.z - e.z) ** 2;
        const far = 42 + k.r * 130;
        if (d < far * far) seen.push([d, k]);
      }
      seen.sort((a, b) => a[0] - b[0]);
      for (const [d, k] of seen) this.sow((d < (k.r * 24) ** 2 ? this.rockSets : this.rockFar)[k.shape], k);
      for (const s of [...this.rockSets, ...this.rockFar]) this.flush(s);
    }
    // placas
    const set = this.signSet;
    set.n = 0;
    for (const k of this.signs) {
      const d = (k.x - e.x) ** 2 + (k.z - e.z) ** 2;
      if (d > 170 * 170) continue;
      if (!k.going) {
        for (const c of cars) {
          const px = k.x - c.x;
          const pz = k.z - c.z;
          const along = px * Math.sin(c.yaw) + pz * Math.cos(c.yaw);
          const side = -px * Math.cos(c.yaw) + pz * Math.sin(c.yaw);
          if (Math.abs(along) < 2.2 && Math.abs(side) < 1.35) {
            k.going = 1;
            hit.push(k);
          }
        }
      } else if (k.fall < 1) k.fall = Math.min(1, k.fall + dt * 5.5);
      this.put(set, k.x, k.y, k.z, k.th, k.side, k.fall, k.s % 1, 0);
    }
    this.flush(set);
    const c = this.crowd;
    const [me] = cars;
    const vx = me.x - e.x;
    const vz = me.z - e.z;
    const l2 = vx * vx + vz * vz || 1;
    c.n = 0;
    for (const k of this.people) {
      const px = k.x - e.x;
      const pz = k.z - e.z;
      const far = px * px + pz * pz;
      if (far > 130 * 130) continue;
      // distância até a linha que vai da câmera ao jogador
      const t = clamp((px * vx + pz * vz) / l2, 0, 0.8);
      const block = Math.hypot(px - vx * t, pz - vz * t) < 1.5 + t * 0.9 || far < 5.3;
      k.fade = clamp((k.fade ?? 0) + (block ? 0.12 : -0.12), 0, 1);
      if (k.fade < 1) this.put(c, k.x, k.y, k.z, k.look, k.h, 0, k.seed, k.fade);
    }
    this.flush(c);
    return hit;
  }

  reset() {
    for (const k of this.signs) {
      k.fall = 0;
      k.going = 0;
    }
    for (const t of this.trees) this.poseTree(t, true);
    for (const k of this.rolling) {
      k.last = { ...k.h.pos };
      k.q.identity();
    }
    this.frame = 0;
  }

  dispose() {
    for (const g of [this.group, this.shade, this.rest, this.back]) g.removeFromParent();
    retire(this.view.renderer, new Set(this.mats));
    for (const g of [...this.geos, ...this.sets]) g.dispose();
    this.text.dispose();
  }
}
