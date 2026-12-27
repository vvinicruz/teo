/** o carro de rali: lataria esculpida, pintura por shader, aerofólio com nome, faróis e rodas. */
import * as THREE from '../../vendor/three-0.187.0.min.js';
import { TAU, clamp, damp, lerp, smooth } from '../util.js';
import { BASE, HEAD, LIGHT, OUT, SKY, VS_COMMON } from './glsl.js';
import { box, polygon, sculpt, smax, smin } from './sculpt.js';
import { DEPTH_FS } from './flora.js';

export const PAINTS = [
  { id: 'limao', name: 'limão', a: '#7ed321', b: '#16341a', c: '#f2f5ea', rim: '#f4f4f0' },
  { id: 'laranja', name: 'laranja', a: '#ff6a13', b: '#20242c', c: '#fff4e4', rim: '#f4f4f0' },
  { id: 'amarelo', name: 'amarelo', a: '#ffc400', b: '#12306b', c: '#ffffff', rim: '#e9b200' },
  { id: 'turquesa', name: 'turquesa', a: '#17c3b2', b: '#0d2f47', c: '#fdf6e8', rim: '#f4f4f0' },
  { id: 'preto', name: 'preto', a: '#1b1d22', b: '#c9a24b', c: '#f3ead6', rim: '#c9a24b' },
];
export const RIVAL_PAINTS = [
  { a: '#2546b8', b: '#e8ecf4', c: '#ffffff', rim: '#f0f0ee', num: '27', name: 'azul' },
  { a: '#eceef0', b: '#d3222a', c: '#ffffff', rim: '#2a2c30', num: '14', name: 'branco' },
  { a: '#c8202a', b: '#f4efe4', c: '#ffffff', rim: '#f0f0ee', num: '9', name: 'vermelho' },
];

const WF = 1.27;
const WR = -1.21;
const WY = 0.345;

/** fórmula da lataria. x = lado, y = altura, z = frente. */
function bodySdf() {
  const low = polygon([[1.9, 0.33], [1.965, 0.47], [1.95, 0.72], [1.87, 0.79], [0.72, 0.915], [-1.7, 0.94], [-1.82, 0.9], [-1.855, 0.58], [-1.8, 0.34], [-1.55, 0.265], [1.6, 0.25]]);
  const cab = polygon([[0.78, 0.88], [0.17, 1.33], [0.02, 1.378], [-0.6, 1.392], [-1.16, 1.376], [-1.27, 1.34], [-1.735, 0.92]]);
  return (x, y, z) => {
    x = Math.abs(x);
    const end = Math.max(0, Math.abs(z - 0.05) - 1.15);
    const w = (y < 0.66 ? lerp(0.775, 0.83, clamp((y - 0.25) / 0.41, 0, 1)) : lerp(0.83, 0.785, clamp((y - 0.66) / 0.27, 0, 1))) - end * end * 0.075;
    let d = smax(low(z, y), x - w, 0.07);
    const g = lerp(0.755, 0.6, clamp((y - 0.92) / 0.46, 0, 1.1));
    d = smin(d, smax(cab(z, y), (x - g) * 0.95, 0.075), 0.025);
    // para-lamas quadrados, bem anos 80
    for (const c of [WF, WR]) {
      const dz = Math.abs(z - c);
      const dy = y - WY;
      if (dz > 0.8) continue;
      const r = Math.hypot(dz, dy);
      const sq = Math.max(dz * 0.98, Math.max(dy, 0) * 1.06 + dz * 0.2);
      let f = r * 0.42 + sq * 0.58 - 0.475;
      f = smax(f, x - 0.9, 0.045);
      f = smax(f, 0.31 - y, 0.03);
      f = Math.max(f, 0.5 - x);
      d = smin(d, f, 0.035);
      const arch = Math.max(r - 0.412, 0.5 - x);
      d = smax(d, -arch, 0.014);
    }
    // para-choques
    d = smin(d, box(x, y, z, 0, 0.445, 1.965, 0.8, 0.095, 0.1, 0.045), 0.018);
    d = smin(d, box(x, y, z, 0, 0.455, -1.875, 0.8, 0.105, 0.085, 0.045), 0.018);
    // grade rebaixada, tomada de ar do capô e do teto
    d = smax(d, -box(x, y, z, 0, 0.665, 1.97, 0.7, 0.072, 0.055, 0.02), 0.012);
    d = smin(d, box(x, y, z, 0, 0.873 - (z - 1.2) * 0.09, 1.2, 0.2, 0.05, 0.17, 0.028), 0.03);
    d = smin(d, box(x, y, z, 0, 1.415, -0.12, 0.17, 0.052, 0.2, 0.03), 0.03);
    // retrovisores
    d = smin(d, box(x, y, z, 0.875, 0.995, 0.5, 0.085, 0.052, 0.045, 0.026), 0.012);
    d = smin(d, box(x, y, z, 0.77, 0.965, 0.51, 0.06, 0.018, 0.02, 0.012), 0.01);
    return d;
  };
}

class Parts {
  constructor() {
    this.pos = [];
    this.nor = [];
    this.uv = [];
    this.mat = [];
    this.idx = [];
  }

  v(p, n, u, v, m, ao = 1) {
    this.pos.push(...p);
    this.nor.push(...n);
    this.uv.push(u, v);
    this.mat.push(m, ao);
    return this.pos.length / 3 - 1;
  }

  /** caixa com quinas arredondadas. `rx` = inclinação em torno de x. */
  bevel(c, h, b, m, { rx = 0, rz = 0, ao = 1 } = {}) {
    const cs = Math.cos(rx);
    const sn = Math.sin(rx);
    const cz = Math.cos(rz);
    const sz = Math.sin(rz);
    const turn = ([x, y, z]) => {
      const y1 = y * cs - z * sn;
      const z1 = y * sn + z * cs;
      return [x * cz - y1 * sz, x * sz + y1 * cz, z1];
    };
    for (let axis = 0; axis < 3; axis++) {
      for (const s of [-1, 1]) {
        const a = (axis + 1) % 3;
        const d = (axis + 2) % 3;
        const ga = [-h[a], -(h[a] - b), h[a] - b, h[a]];
        const gd = [-h[d], -(h[d] - b), h[d] - b, h[d]];
        const ids = [];
        for (const q of gd) {
          for (const p of ga) {
            const v = [0, 0, 0];
            v[axis] = s * h[axis];
            v[a] = p;
            v[d] = q;
            const k = v.map((t, i) => clamp(t, -(h[i] - b), h[i] - b));
            let n = [v[0] - k[0], v[1] - k[1], v[2] - k[2]];
            const l = Math.hypot(...n) || 1;
            n = n.map((t) => t / l);
            const pos = turn([k[0] + n[0] * b, k[1] + n[1] * b, k[2] + n[2] * b]);
            const u = axis === 2 ? (s * v[0]) / h[0] : axis === 1 ? v[0] / h[0] : v[2] / h[2];
            const w = axis === 2 ? v[1] / h[1] : axis === 1 ? v[2] / h[2] : v[1] / h[1];
            ids.push(this.v([pos[0] + c[0], pos[1] + c[1], pos[2] + c[2]], turn(n), u * 0.5 + 0.5, w * 0.5 + 0.5, m + (axis === 2 ? (s < 0 ? 0.25 : 0.5) : 0), ao));
          }
        }
        for (let j = 0; j < 3; j++) {
          for (let i = 0; i < 3; i++) {
            const o = j * 4 + i;
            if (s > 0) this.idx.push(ids[o], ids[o + 1], ids[o + 5], ids[o], ids[o + 5], ids[o + 4]);
            else this.idx.push(ids[o], ids[o + 5], ids[o + 1], ids[o], ids[o + 4], ids[o + 5]);
          }
        }
      }
    }
  }

  /** peça torneada em volta de um eixo z local que aponta para `dir` (frente ou trás). */
  lathe(c, prof, sides, m, dir = 1, tilt = 0) {
    const n = prof.length;
    const rows = [];
    for (let i = 0; i < n; i++) {
      const a = prof[Math.max(0, i - 1)];
      const b = prof[Math.min(n - 1, i + 1)];
      const nr = b[1] - a[1];
      const nz = -(b[0] - a[0]);
      const l = Math.hypot(nr, nz) || 1;
      const row = [];
      for (let k = 0; k <= sides; k++) {
        const t = (k / sides) * TAU;
        const x = Math.cos(t);
        const y = Math.sin(t);
        const zz = prof[i][1] * dir;
        const p = [prof[i][0] * x, prof[i][0] * y * Math.cos(tilt) + zz * Math.sin(tilt), zz * Math.cos(tilt)];
        row.push(this.v([c[0] + p[0], c[1] + p[1], c[2] + p[2]], [(x * nr) / l, (y * nr) / l, (nz / l) * dir], 0.5 + x * 0.5 * (prof[i][0] / prof[0][2] || 0), 0.5 + y * 0.5 * (prof[i][0] / prof[0][2] || 0), prof[i][3] ?? m));
      }
      rows.push(row);
    }
    for (let i = 0; i < n - 1; i++) {
      for (let k = 0; k < sides; k++) {
        const [a, b, d, e] = [rows[i][k], rows[i][k + 1], rows[i + 1][k], rows[i + 1][k + 1]];
        if (dir > 0) this.idx.push(a, b, d, b, e, d);
        else this.idx.push(a, d, b, b, d, e);
      }
    }
  }

  tube(a, b, ra, rb, m, sides = 8) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const l = Math.hypot(...d);
    const t = d.map((v) => v / l);
    const r = Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    let x = [r[1] * t[2] - r[2] * t[1], r[2] * t[0] - r[0] * t[2], r[0] * t[1] - r[1] * t[0]];
    const lx = Math.hypot(...x);
    x = x.map((v) => v / lx);
    const y = [t[1] * x[2] - t[2] * x[1], t[2] * x[0] - t[0] * x[2], t[0] * x[1] - t[1] * x[0]];
    const rows = [[a, ra], [b, rb]].map(([c, rad]) => Array.from({ length: sides + 1 }, (_, k) => {
      const q = (k / sides) * TAU;
      const n = [0, 1, 2].map((i) => x[i] * Math.cos(q) + y[i] * Math.sin(q));
      return this.v([0, 1, 2].map((i) => c[i] + n[i] * rad), n, k / sides, 0, m);
    }));
    for (let k = 0; k < sides; k++) this.idx.push(rows[0][k], rows[0][k + 1], rows[1][k], rows[0][k + 1], rows[1][k + 1], rows[1][k]);
  }
}

/** números de material: 0 lataria, 1 plástico preto, 2 aerofólio, 3 placa, 4 lente de farol, 5 metal, 6 borracha, 7 cor da lataria lisa. */
function buildCar(cell) {
  const s = sculpt(bodySdf(), { x1: 1.0, y0: 0.18, y1: 1.5, z0: -2.02, z1: 2.12, cell });
  const p = new Parts();
  // aerofólio
  p.bevel([0, 1.462, -1.5], [0.8, 0.017, 0.155], 0.012, 1, { rx: -0.14 });
  p.bevel([0, 1.492, -1.652], [0.8, 0.05, 0.014], 0.007, 2, { rx: 0.12 });
  for (const q of [-1, 1]) {
    p.bevel([q * 0.815, 1.475, -1.51], [0.014, 0.088, 0.19], 0.01, 7);
    p.bevel([q * 0.5, 1.395, -1.44], [0.016, 0.07, 0.05], 0.01, 1, { rx: 0.25 });
    // para-barros
    p.bevel([q * 0.78, 0.235, -1.655], [0.1, 0.105, 0.008], 0.005, 6, { rx: -0.16 });
    p.bevel([q * 0.78, 0.235, 0.815], [0.09, 0.09, 0.008], 0.005, 6, { rx: -0.14 });
    // faróis redondos: dois embutidos por fora, dois saltados por dentro
    const lamp = (x, y, z, r) => {
      p.lathe([x, y, z], [[r * 0.6, -0.11, r], [r * 0.98, -0.07], [r * 1.06, 0.0], [r * 1.08, 0.028], [r * 1.0, 0.036], [r * 0.955, 0.024]], 26, 1, 1, 0.02);
      p.lathe([x, y, z], [[r * 0.965, 0.022, r], [r * 0.8, 0.036], [r * 0.45, 0.048], [0.0001, 0.052]], 26, 4, 1, 0.02);
    };
    lamp(q * 0.585, 0.665, 1.965, 0.093);
    lamp(q * 0.285, 0.76, 1.965, 0.118);
    p.tube([q * 0.285, 0.55, 1.95], [q * 0.285, 0.67, 1.945], 0.012, 0.012, 5);
  }
  // placa, escapamento, antena, gancho e limpadores
  p.bevel([0, 0.7, -1.868], [0.205, 0.066, 0.012], 0.006, 3, { rx: 0.09 });
  p.lathe([0.5, 0.31, -1.86], [[0.046, -0.02, 0.05], [0.052, 0.12], [0.047, 0.126], [0.04, 0.12], [0.036, 0.04], [0.036, 0.04, undefined, 6], [0.0001, 0.03, undefined, 6]], 16, 5, -1);
  p.tube([0.2, 1.38, -0.62], [0.2, 1.93, -0.84], 0.006, 0.0025, 1, 5);
  p.bevel([0.2, 1.39, -0.62], [0.018, 0.014, 0.022], 0.006, 1);
  p.bevel([-0.52, 0.33, 2.03], [0.018, 0.045, 0.03], 0.012, 8);
  p.bevel([-0.52, 0.34, -1.95], [0.018, 0.045, 0.03], 0.012, 8);
  p.tube([0.1, 1.0, -1.735], [-0.26, 1.12, -1.6], 0.007, 0.005, 1, 5);
  p.tube([0.3, 0.945, 0.74], [-0.22, 1.02, 0.6], 0.007, 0.005, 1, 5);
  p.tube([-0.2, 0.945, 0.74], [-0.6, 1.0, 0.6], 0.007, 0.005, 1, 5);
  // piso escuro por baixo
  p.bevel([0, 0.3, 0.02], [0.52, 0.03, 1.7], 0.01, 6);

  const nb = s.pos.length / 3;
  const np = p.pos.length / 3;
  const pos = new Float32Array((nb + np) * 3);
  pos.set(s.pos);
  pos.set(p.pos, nb * 3);
  const nor = new Float32Array((nb + np) * 3);
  nor.set(s.nor);
  nor.set(p.nor, nb * 3);
  const uv = new Float32Array((nb + np) * 2);
  uv.set(p.uv, nb * 2);
  const mat = new Float32Array((nb + np) * 2);
  for (let i = 0; i < nb; i++) mat[i * 2 + 1] = s.ao[i];
  mat.set(p.mat, nb * 2);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('aMat', new THREE.BufferAttribute(mat, 2));
  const idx = [...s.idx, ...p.idx.map((i) => i + nb)];
  g.setIndex(nb + np > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
  return g;
}

/** roda completa: pneu cravado, aro fundo e raios (desenhados no shader, para borrarem ao girar). */
function buildWheel() {
  const R = 0.335;
  const W = 0.115;
  const prof = [ // (raio, x, tipo) de dentro para fora; tipo 0 borracha, 1 banda, 2 aro
    [0.19, -W * 0.85, 2], [0.215, -W * 0.95, 2], [0.225, -W, 0], [0.285, -W * 1.06, 0], [0.318, -W * 0.96, 0], [R, -W * 0.8, 1],
    [R + 0.002, 0, 1], [R, W * 0.8, 1], [0.318, W * 0.96, 0], [0.285, W * 1.06, 0], [0.228, W * 0.99, 0], [0.222, W * 0.93, 2], [0.212, W * 0.95, 2],
    [0.2, W * 0.82, 2], [0.196, W * 0.35, 2],
  ];
  const sides = 40;
  const pos = [];
  const nor = [];
  const uv = [];
  const mat = [];
  const idx = [];
  const n = prof.length;
  for (let i = 0; i < n; i++) {
    const a = prof[Math.max(0, i - 1)];
    const b = prof[Math.min(n - 1, i + 1)];
    let nr = b[1] - a[1];
    let nx = -(b[0] - a[0]);
    const l = Math.hypot(nr, nx) || 1;
    nr /= l;
    nx /= l;
    for (let k = 0; k <= sides; k++) {
      const t = (k / sides) * TAU;
      const c = Math.cos(t);
      const s = Math.sin(t);
      pos.push(prof[i][1], prof[i][0] * s, prof[i][0] * c);
      nor.push(nx, nr * s, nr * c);
      uv.push(k / sides, prof[i][1] / W);
      mat.push(prof[i][2], prof[i][0]);
    }
  }
  for (let i = 0; i < n - 1; i++) {
    for (let k = 0; k < sides; k++) {
      const a = i * (sides + 1) + k;
      const b = a + sides + 1;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  // face do aro: disco levemente abaulado; o shader recorta os raios
  const rings = [[0.198, W * 0.42], [0.14, W * 0.62], [0.075, W * 0.72], [0.0001, W * 0.74]];
  const base = pos.length / 3;
  for (const [r, x] of rings) {
    for (let k = 0; k <= sides; k++) {
      const t = (k / sides) * TAU;
      pos.push(x, r * Math.sin(t), r * Math.cos(t));
      nor.push(1, 0, 0);
      uv.push(k / sides, r);
      mat.push(3, r);
    }
  }
  for (let i = 0; i < rings.length - 1; i++) {
    for (let k = 0; k < sides; k++) {
      const a = base + i * (sides + 1) + k;
      const b = a + sides + 1;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
  g.setAttribute('aMat', new THREE.BufferAttribute(new Float32Array(mat), 2));
  g.setIndex(idx);
  return g;
}

const BODY_VS = /* glsl */ `
${VS_COMMON}
in vec2 aMat;
uniform mat4 uModel, uPrevModel;
out vec3 vP; out vec3 vN; out vec3 vO; out vec3 vON; out vec2 vT; out vec2 vM;
void main() {
  vO = position; vON = normal; vT = uv; vM = aMat;
  vec3 p = (uModel * vec4(position, 1.0)).xyz;
  vN = mat3(uModel) * normal;
  vP = p;
  place(p, (uPrevModel * vec4(position, 1.0)).xyz);
}
`;

const GRIME = /* glsl */ `
uniform float uDirt;
uniform vec3 uDirtCol;
/** crosta de neve, barro ou poeira que vai cobrindo o carro. x = quanto cobre. */
float crust(vec3 o, vec3 n, float bias) {
  vec2 a = o.zy * 1.15, b = o.xy * 1.15, c = o.xz * 1.15;
  vec3 w = pow(abs(n), vec3(4.0)); w /= w.x + w.y + w.z;
  float k = texture(uNoise, a).r * w.x + texture(uNoise, b + 0.3).r * w.z + texture(uNoise, c + 0.6).r * w.y;
  float f = texture(uNoise, a * 2.7).g * w.x + texture(uNoise, b * 2.7).g * w.z + texture(uNoise, c * 2.7).g * w.y;
  float low = smoothstep(0.86, 0.34, o.y);
  float rear = smoothstep(-1.2, -1.85, o.z) * smoothstep(1.0, 0.5, o.y);
  float cover = low * 0.5 + rear * 0.26 + max(n.y, 0.0) * low * 0.2 + bias;
  return (k - 0.5) * 1.5 + (f - 0.5) * 0.2 + cover * (0.36 + 0.7 * uDirt) + uDirt * 0.12 - 0.3;
}
`;

const BODY_FS = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2DShadow;
${BASE}${SKY}${LIGHT}${HEAD}${OUT}
in vec3 vP; in vec3 vN; in vec3 vO; in vec3 vON; in vec2 vT; in vec2 vM;
uniform sampler2D uText;
uniform vec3 uColA, uColB, uColC;
uniform float uBrake, uLampOn, uGhost, uKind;
${GRIME}
float aa(float d) { float w = fwidth(d) * 0.75 + 1e-5; return 1.0 - smoothstep(-w, w, d); }
float quadD(vec2 p, vec2 a, vec2 b, vec2 c, vec2 d) {
  vec2 e0 = b - a, e1 = c - b, e2 = d - c, e3 = a - d;
  float x = dot(p - a, normalize(vec2(e0.y, -e0.x)));
  x = max(x, dot(p - b, normalize(vec2(e1.y, -e1.x))));
  x = max(x, dot(p - c, normalize(vec2(e2.y, -e2.x))));
  return max(x, dot(p - d, normalize(vec2(e3.y, -e3.x))));
}
float boxD(vec2 p, vec2 c, vec2 h, float r) { vec2 q = abs(p - c) - h + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
float seg(vec2 p, vec2 a, vec2 b) { vec2 ab = b - a; return length(p - a - ab * clamp(dot(p - a, ab) / dot(ab, ab), 0.0, 1.0)); }
void main() {
  if (uGhost > 0.0 && ign(gl_FragCoord.xy) < uGhost) discard;
  fxBegin(vP);
  vec3 N = normalize(vN), on = normalize(vON), o = vO, V = normalize(cameraPosition - vP);
  float ax = abs(o.x);
  vec2 s = vec2(o.z, o.y);
  float m = floor(vM.x + 0.01), face = fract(vM.x + 0.001);
  vec3 alb = uColA, emit = vec3(0.0);
  float rough = 0.24, metal = 0.0, f0 = 0.045, ao = vM.y, glass = 0.0, coat = 1.0, dirtBias = 0.0;
  vec3 bump = vec3(0.0);

  if (m < 0.5) {
    bool side = abs(on.x) > 0.62;
    bool top = on.y > 0.6 && !side;
    bool front = on.z > 0.55, rear = on.z < -0.35;
    // faixas da pintura
    float band;
    if (uKind < 0.5) {
      // jogador: cunhas escuras subindo para a traseira
      float k = o.z * 0.55 + o.y;
      band = aa(max(abs(o.y - 0.47 + o.z * 0.02) - 0.085, -(o.z + 1.9)));
      band = max(band, side ? aa(max(max(-(o.z + 1.75), o.z + 0.72 + (o.y - 0.6) * 0.9), 0.5 - o.y)) : 0.0);
      band = max(band, side ? aa(max(max(-(o.z + 0.55 + (o.y - 0.6) * 0.9), o.z + 0.42 + (o.y - 0.6) * 0.9), 0.5 - o.y)) : 0.0);
      band = max(band, !side && (top || front) && o.z > 0.6 ? aa(abs(ax - 0.47) - 0.07) : 0.0);
    } else if (uKind < 1.5) {
      band = side ? aa(max(o.y - 0.62 - o.z * 0.05, 0.36 - o.y)) : aa(max(ax - 0.24, -1.0));
      band = o.y > 1.3 ? 0.0 : band;
    } else if (uKind < 2.5) {
      band = side ? aa(abs(o.y - 0.7 + o.z * 0.1) - 0.045) : aa(abs(ax - 0.2) - 0.09);
      band = max(band, side ? aa(abs(o.y - 0.57 + o.z * 0.1) - 0.02) : 0.0);
    } else {
      band = side ? aa(max(o.z * 0.9 + o.y - 0.1, -(o.z * 0.9 + o.y + 0.32))) : aa(ax - 0.3);
      band = max(band, aa(o.y - 0.44));
    }
    alb = mix(uColA, uColB, band);
    // números nas portas, no capô e no teto
    vec4 ink = vec4(0.0);
    if (side && ax > 0.6) {
      vec2 q = vec2(o.x > 0.0 ? -(o.z - 0.1) : (o.z - 0.1), o.y - 0.655);
      float r = boxD(q, vec2(0.0), vec2(0.2, 0.175), 0.03);
      alb = mix(alb, uColC, aa(r));
      vec2 t = q / vec2(0.36, 0.30) + 0.5;
      if (t.x > 0.0 && t.x < 1.0 && t.y > 0.0 && t.y < 1.0) ink = texture(uText, vec2(0.5 + t.x * 0.25, t.y * 0.5));
      alb = mix(alb, vec3(0.012), ink.a);
      vec2 u = (q - vec2(0.0, -0.235)) / vec2(0.42, 0.055) + 0.5;
      if (u.x > 0.0 && u.x < 1.0 && u.y > 0.0 && u.y < 1.0) alb = mix(alb, uColC, texture(uText, vec2(u.x * 0.5, 0.25 + u.y * 0.125)).a * step(0.4, 1.0));
    } else if (top && o.z > 0.2) {
      vec2 t = vec2(-o.x, o.z - 1.5) / vec2(0.34, -0.26) + 0.5;
      t = vec2(1.0 - t.x, 1.0 - t.y);
      alb = mix(alb, uColC, aa(boxD(vec2(o.x, o.z), vec2(0.0, 1.55), vec2(0.17, 0.12), 0.02)) * step(1.42, o.z) * 0.0);
    }
    // vidros
    vec2 c1 = s;
    float w1 = quadD(c1, vec2(0.52, 0.975), vec2(0.095, 1.295), vec2(-0.335, 1.31), vec2(-0.335, 0.965)) ;
    float w2 = quadD(c1, vec2(-0.43, 0.965), vec2(-0.43, 1.312), vec2(-1.085, 1.305), vec2(-1.43, 0.975));
    float gl = 9.0;
    if (side && o.y > 0.93) gl = min(w1, w2);
    float slant = (o.y - 0.93) / 0.42;
    if (!side && o.y > 0.93 && o.z > 0.1) gl = max(max(ax - mix(0.665, 0.535, slant), 0.965 - o.y), o.y - 1.318);
    if (!side && o.y > 0.95 && o.z < -1.2) gl = max(max(ax - mix(0.63, 0.52, slant), 0.99 - o.y), o.y - 1.315);
    float inG = aa(gl);
    float rim = aa(gl - 0.022) * (1.0 - inG);
    alb = mix(alb, vec3(0.012), rim);
    rough = mix(rough, 0.6, rim); coat *= 1.0 - rim;
    if (inG > 0.0) {
      glass = inG;
      // interior escuro com encosto dos bancos e santantônio
      vec3 v = -V;
      vec3 seat = vec3(0.012, 0.013, 0.015);
      float bar = 0.0;
      if (side) bar = aa(abs(o.z + 0.42 + (o.y - 1.1) * 0.2) - 0.018);
      else bar = max(aa(abs(o.y - 1.2) - 0.014), aa(abs(ax - 0.36) - 0.014));
      seat = mix(seat, uColA * 0.05 + 0.02, bar * 0.7);
      alb = mix(alb, seat, inG);
      rough = mix(rough, 0.045, inG);
      // faixa no alto do para-brisa
      if (o.z > 0.1 && !side) { float st = aa(1.262 - o.y); alb = mix(alb, uColB * 0.7, st * inG); rough = mix(rough, 0.3, st); }
    }
    // vãos de porta, capô e tampa traseira
    float gap = 9.0;
    if (side) {
      gap = min(seg(s, vec2(0.63, 0.36), vec2(0.62, 0.93)), seg(s, vec2(-0.385, 0.40), vec2(-0.385, 0.945)));
      gap = min(gap, seg(s, vec2(0.63, 0.355), vec2(-0.385, 0.355)));
      gap = min(gap, seg(s, vec2(1.02, 0.86), vec2(1.9, 0.765)));
      float h = boxD(s, vec2(-0.25, 0.845), vec2(0.065, 0.014), 0.01);
      alb = mix(alb, vec3(0.015), aa(h)); coat *= 1.0 - aa(h) * 0.8;
      float cap = abs(length(s - vec2(-1.02, 0.78)) - 0.062);
      gap = o.x < 0.0 ? min(gap, cap) : gap;
    } else if (top && o.z > 0.7) {
      gap = min(abs(ax - 0.70), abs(o.z - 0.76));
      float vent = aa(boxD(vec2(ax, o.z), vec2(0.43, 1.12), vec2(0.09, 0.16), 0.02)) * step(0.5, fract(o.z * 22.0));
      alb = mix(alb, vec3(0.01), vent * 0.0);
    } else if (rear) {
      gap = min(abs(o.y - 0.565), 9.0);
      gap = min(gap, max(abs(ax - 0.79) , 0.55 - o.y));
    }
    float gk = aa(gap - 0.0032);
    alb *= 1.0 - 0.88 * gk;
    coat *= 1.0 - gk;
    // tomadas de ar pretas
    if (front && o.y > 0.82 && ax < 0.17 && o.z > 1.3) { alb = vec3(0.008); coat = 0.0; rough = 0.8; }
    if (front && o.y > 1.385 && ax < 0.145) { alb = vec3(0.008); coat = 0.0; rough = 0.8; }
    // grade
    if (o.z > 1.88 && o.y > 0.585 && o.y < 0.745 && ax < 0.7) {
      float g = smoothstep(0.35, 0.5, abs(fract(o.y * 34.0) - 0.5));
      alb = mix(vec3(0.006), vec3(0.05), g); rough = 0.5; coat = 0.0;
    }
    // piscas na frente
    float ind = o.z > 1.8 ? aa(boxD(vec2(ax, o.y), vec2(0.68, 0.45), vec2(0.07, 0.026), 0.008)) : 0.0;
    alb = mix(alb, vec3(0.8, 0.24, 0.02), ind);
    // friso dos para-choques
    if (abs(o.z) > 1.86) { float fr = aa(abs(o.y - 0.45) - 0.018) * (1.0 - ind); alb = mix(alb, vec3(0.02), fr); coat *= 1.0 - fr; }
    // lanternas
    if (rear && o.y > 0.55 && o.y < 0.86) {
      vec2 q = vec2(ax, o.y);
      float be = aa(boxD(q, vec2(0.61, 0.715), vec2(0.165, 0.092), 0.016));
      alb = mix(alb, vec3(0.012), be); coat *= 1.0 - 0.7 * be;
      float red = aa(boxD(q, vec2(0.68, 0.715), vec2(0.078, 0.074), 0.01));
      float inn = aa(boxD(q, vec2(0.527, 0.715), vec2(0.062, 0.074), 0.01));
      float rib = 0.55 + 0.45 * smoothstep(0.2, 0.5, abs(fract(q.x * 38.0) - 0.5));
      alb = mix(alb, vec3(0.75, 0.018, 0.012), red);
      alb = mix(alb, vec3(0.22, 0.03, 0.015) * rib, inn);
      emit += vec3(1.0, 0.045, 0.02) * red * (0.55 * uLampOn + uBrake * 5.5) * (0.8 + 0.2 * rib);
      emit += vec3(1.0, 0.05, 0.02) * inn * uBrake * 0.7 * rib;
      coat = max(coat, red);
      dirtBias -= 0.3 * be;
      // nome pequeno de cada lado da placa
      vec2 t = vec2(-(o.x) * 1.0, o.y - 0.845);
      vec2 u = (t - vec2(o.x > 0.0 ? -0.36 : 0.36, 0.0)) / vec2(0.26, 0.036) + 0.5;
      if (u.x > 0.0 && u.x < 1.0 && u.y > 0.0 && u.y < 1.0) alb = mix(alb, vec3(0.015), texture(uText, vec2(u.x * 0.5, 0.25 + u.y * 0.125)).a);
    }
    // soleira e caixa de roda
    float sill = aa(o.y - 0.325);
    alb = mix(alb, vec3(0.018), sill); coat *= 1.0 - sill;
    if (ax < 0.77 && o.y < 0.72 && (length(s - vec2(1.27, 0.345)) < 0.44 || length(s - vec2(-1.21, 0.345)) < 0.44) && abs(on.x) < 0.75) { alb = vec3(0.01); coat = 0.0; ao *= 0.4; dirtBias += 0.12; }
    if (on.y < -0.6) { alb = vec3(0.012); coat = 0.0; }
    if (ax > 0.81 && o.y > 0.93) { alb = vec3(0.014); coat = 0.35; if (on.z < -0.7) { alb = vec3(0.02); rough = 0.03; metal = 1.0; alb = vec3(0.8); } }
    dirtBias -= glass * 0.24 + step(1.0, o.y) * 0.12;
  } else if (m < 1.5) { alb = vec3(0.014); rough = 0.45; coat = 0.0; dirtBias = -0.1; }
  else if (m < 2.5) {
    alb = vec3(0.013); rough = 0.3; coat = 0.6; dirtBias = -0.25;
    if (face > 0.2 && face < 0.3) alb = mix(alb, uColA, texture(uText, vec2(vT.x, 0.5 + vT.y * 0.5)).a);
    if (face < 0.1) { vec2 t = vec2(vT.x, 0.5 + vT.y * 0.5); }
  } else if (m < 3.5) {
    alb = vec3(0.82); rough = 0.35; coat = 0.3; dirtBias = -0.1;
    if (face > 0.2 && face < 0.3) { vec2 t = vec2(0.5 + vT.x * 0.5, 0.0 + vT.y * 0.25 + 0.25); alb = mix(alb, vec3(0.015), texture(uText, vec2(0.75 + vT.x * 0.25, vT.y * 0.25)).a); }
  } else if (m < 4.5) {
    // lente canelada
    vec2 q = vT - 0.5;
    float r = length(q) * 2.0;
    float rib = 0.5 + 0.5 * cos(q.x * 120.0);
    alb = mix(vec3(0.62, 0.62, 0.58), vec3(0.9), rib * 0.6);
    rough = 0.08; f0 = 0.08; ao = 1.0;
    float hot = exp(-r * r * 2.2);
    emit = vec3(1.0, 0.9, 0.66) * uLampOn * (1.1 + 7.0 * hot) * (0.6 + 0.4 * rib);
    dirtBias = -2.0;
  } else if (m < 5.5) { alb = vec3(0.6, 0.58, 0.55); metal = 1.0; rough = 0.28; coat = 0.0; dirtBias = -0.3; }
  else if (m < 6.5) { alb = vec3(0.012); rough = 0.85; coat = 0.0; dirtBias = -0.16; }
  else if (m < 7.5) { alb = uColA; dirtBias = -0.2; }
  else { alb = vec3(0.65, 0.03, 0.02); rough = 0.5; coat = 0.0; }

  // crosta com relevo próprio
  float k0 = crust(o, on, dirtBias);
  float cov = smoothstep(0.0, 0.035, k0);
  vec3 dpx = dFdx(vP), dpy = dFdy(vP);
  float h0 = smoothstep(-0.01, 0.12, k0) * 0.016;
  vec3 r1 = cross(dpy, N), r2 = cross(N, dpx);
  float det = dot(dpx, r1);
  vec3 g = sign(det) * (dFdx(h0) * r1 + dFdy(h0) * r2);
  vec3 bn = normalize(abs(det) * N - g * FXV(FX_NORMAIS));
  if (abs(det) > 1e-12) N = normalize(mix(N, bn, cov * 0.9 + 0.1));
  vec3 crustC = uDirtCol * (0.86 + 0.28 * texture(uNoise, o.xy * 3.0 + o.z).g);
  float dn = FXV(FX_RUIDO);
  cov *= dn;
  alb = mix(alb, crustC, cov);
  rough = mix(rough, 0.72, cov); metal *= 1.0 - cov; coat *= 1.0 - cov; glass *= 1.0 - cov;
  emit *= 1.0 - cov * 0.85;
  // casca de laranja da pintura
  if (m < 0.5) N = normalize(N + (texture(uNoise, o.zy * 5.0).rgb - 0.5) * 0.012 * coat * dn);

#if MAP == 0
  float sss = cov * 0.9; vec3 tint = vec3(1.0, 0.66, 0.52);
#else
  float sss = 0.0; vec3 tint = vec3(1.0);
#endif
  float sh = sunShadow(vP, N0_());
  Surf sf = Surf(alb, mix(mix(0.55, rough, coat), rough, step(coat, 0.01)), metal, N, ao, sss, tint, f0, 0.25 * cov);
  vec3 col = shade(sf, vP, V, sh);
  // verniz por cima da tinta e do vidro: reflexo nítido do céu e do sol
  float gloss = max(coat, glass) * FXV(FX_RUGOSIDADE);
  if (gloss > 0.01) {
    float nv = max(dot(N, V), 0.0);
    float fr = 0.04 + 0.96 * pow(1.0 - nv, 5.0);
    vec3 R = reflect(-V, N);
    vec3 env = mix(vec3(0.42, 0.52, 0.57) * uFlat, envSpec(R, 0.03), FXV(FX_CEU));
    vec3 H = normalize(uSunDir + V);
    float nh = max(dot(N, H), 0.0);
    float sp = pow(nh, 900.0) * 34.0 + pow(nh, 120.0) * 1.2;
    float occ = mix(1.0, smoothstep(-0.2, 0.35, R.y + 0.35) * ao, 0.8);
    col = col * (1.0 - fr * gloss * 0.8) + (env * occ + uSunCol * sp * sh * 0.5) * fr * gloss * mix(1.0, 1.35, glass);
    if (glass > 0.0) gFrac *= 1.0 - glass * 0.5;
  }
  col += emit * mix(uFlat * 0.42, 1.0, FXV(FX_CEU));
#ifdef HEADS
  col += headlights(vP, N, V, alb, rough) * uHeadOn * step(0.0, 1.0 - m * 0.0) * 0.6;
#endif
  emitPixel(col, gFrac, N, vP);
}
`.replace('N0_()', 'normalize(vN)');

const WHEEL_VS = /* glsl */ `
${VS_COMMON}
in vec2 aMat;
in mat4 iM;
in mat4 iPrev;
in vec4 iC; // cor do aro, giro
out vec3 vP; out vec3 vN; out vec3 vO; out vec2 vT; out vec2 vM; flat out vec4 vC; flat out vec3 vAx; flat out float vG;
void main() {
  vO = position; vT = uv; vM = aMat; vC = iC; vG = iPrev[3].w - 1.0;
  vec3 p = (iM * vec4(position, 1.0)).xyz;
  vN = mat3(iM) * normal; vAx = mat3(iM) * vec3(1.0, 0.0, 0.0);
  vP = p;
  place(p, (iPrev * vec4(position, 1.0)).xyz);
}
`;
const WHEEL_FS = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2DShadow;
${BASE}${SKY}${LIGHT}${HEAD}${OUT}
in vec3 vP; in vec3 vN; in vec3 vO; in vec2 vT; in vec2 vM; flat in vec4 vC; flat in vec3 vAx; flat in float vG;
uniform float uDirt; uniform vec3 uDirtCol;
void main() {
  if (vG > 0.0 && ign(gl_FragCoord.xy) < vG) discard;
  fxBegin(vP);
  vec3 N = normalize(vN), V = normalize(cameraPosition - vP);
  // sem o desfoque de movimento os raios da roda aparecem congelados, um a um
  float spin = clamp(abs(vC.w) / 34.0, 0.0, 1.0) * 0.68 * FXV(FX_DESFOQUE);
  vec3 alb = vec3(0.016); float rough = 0.82, ao = 1.0, metal = 0.0;
  float ang = vT.x * TAU;
  if (vM.x > 2.5) {
    // oito raios grossos com furo no meio
    float r = vM.y;
    float a = abs(fract(vT.x * 8.0) - 0.5) / 8.0 * TAU * r;
    float wide = mix(0.021, 0.03, smoothstep(0.17, 0.05, r));
    float spoke = smoothstep(wide + 0.003, wide - 0.003, a);
    spoke = max(spoke, smoothstep(0.052, 0.046, r));
    spoke = max(spoke, smoothstep(0.178, 0.184, r));
    float edge = smoothstep(wide - 0.009, wide, a) * spoke;
    float cover = mix(spoke, 0.36 + 0.64 * smoothstep(0.17, 0.045, r), spin);
    vec3 disc = mix(vec3(0.02), vec3(0.2, 0.19, 0.18), smoothstep(0.15, 0.14, r) * smoothstep(0.05, 0.06, r) * 0.7);
    alb = mix(disc, vC.rgb, cover);
    rough = mix(0.6, 0.35, cover); ao = mix(0.35, 1.0, cover);
    N = normalize(N + vAx * 0.0 + normalize(cross(vAx, normalize(vP))) * edge * 0.25 * (1.0 - spin));
    float bolt = smoothstep(0.007, 0.004, length(vec2(r - 0.033, (fract(vT.x * 5.0) - 0.5) / 5.0 * TAU * r)));
    alb = mix(alb, vec3(0.05), bolt * (1.0 - spin));
  } else if (vM.x > 1.5) { alb = vC.rgb * 0.9; rough = 0.35; }
  else if (vM.x > 0.5) {
    // blocos de borracha da banda
    float row = floor((vT.y * 0.5 + 0.5) * 4.0);
    float u = fract(vT.x * 26.0 + row * 0.5);
    float v = fract((vT.y * 0.5 + 0.5) * 4.0);
    float block = smoothstep(0.08, 0.18, u) * smoothstep(0.96, 0.86, u) * smoothstep(0.04, 0.14, v) * smoothstep(0.98, 0.88, v);
    block = mix(block, 0.6, spin);
    alb = mix(vec3(0.006), vec3(0.028), block); ao = mix(0.4, 1.0, block);
  } else {
    float t = smoothstep(0.35, 0.5, abs(fract(vM.y * 60.0) - 0.5));
    alb = vec3(0.018) + 0.008 * t;
  }
  float n = texture(uNoise, vec2(vT.x * 3.0, vM.y * 3.0) * mix(1.0, 0.12, spin)).g;
  float cov = smoothstep(0.52, 0.72, n + (vM.x > 0.5 && vM.x < 1.5 ? -0.03 : vM.x < 1.5 ? 0.02 : -0.08) + uDirt * 0.14) * mix(0.9, 0.55, spin) * FXV(FX_RUIDO);
  alb = mix(alb, uDirtCol * 0.9, cov); rough = mix(rough, 0.75, cov);
  float sh = sunShadow(vP, normalize(vN));
  Surf sf = Surf(alb, rough, metal, N, ao * 0.8, 0.0, vec3(1.0), 0.04, 0.0);
  vec3 col = shade(sf, vP, V, sh);
#ifdef HEADS
  col += headlights(vP, N, V, alb, rough) * uHeadOn * 0.5;
#endif
  emitPixel(col, gFrac, N, vP);
}
`;

const col = (hex) => {
  const c = new THREE.Color(hex); // converte de srgb para linear
  return new THREE.Vector3(c.r, c.g, c.b);
};

/** textos do carro: nome no aerofólio, número na porta e placa. */
function textAtlas(name, number) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const x = c.getContext('2d');
  x.fillStyle = '#fff';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  const fit = (text, cx, cy, w, h, weight, spacing = 0) => {
    let size = h;
    x.letterSpacing = `${spacing}px`;
    do {
      x.font = `${weight} ${size}px "Archivo", "Arial Black", "Helvetica Neue", Arial, sans-serif`;
      size -= 2;
    } while (x.measureText(text).width > w && size > 10);
    x.fillText(text, cx, cy + h * 0.04);
  };
  fit(name, 512, 128, 880, 168, 800, 26); // metade de cima: aerofólio
  fit(name, 256, 352, 490, 58, 800, 8); // nome pequeno
  fit(number, 640, 384, 236, 236, 900); // número da porta
  fit(number, 896, 450, 232, 112, 800, 8); // placa
  const t = new THREE.CanvasTexture(c);
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = 8;
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

const DIRT = { serra: [0.8, 0.84, 0.9], mata: [0.2, 0.092, 0.046], chapada: [0.5, 0.28, 0.16] };

export class Garage {
  /** `mapIndex` escolhe os materiais; cria os quatro carros da corrida. */
  constructor(view, mapId, mapIndex, { heads }, looks) {
    this.view = view;
    this.group = new THREE.Group();
    this.shade = new THREE.Group();
    this.back = new THREE.Group();
    view.main.add(this.group);
    view.casters.add(this.shade);
    view.mirrored.add(this.back);
    const { G, own, q } = view;
    const defines = { MAP: mapIndex, BLOCKERS: q.blockers, TAPS: q.taps, ...(heads ? { HEADS: 1 } : {}) };
    Garage.fine ??= buildCar(q.tex >= 1024 ? 0.03 : 0.036);
    Garage.coarse ??= buildCar(0.05);
    Garage.wheel ??= buildWheel();
    this.dirt = { value: new THREE.Vector3(...DIRT[mapId]) };
    this.cars = looks.map((look, i) => {
      const u = {
        uModel: { value: new THREE.Matrix4() }, uPrevModel: { value: new THREE.Matrix4() }, uText: { value: null },
        uColA: { value: col(look.a) }, uColB: { value: col(look.b) }, uColC: { value: col(look.c) }, uBrake: { value: 0 }, uLampOn: { value: 0 },
        uGhost: { value: 0 }, uKind: { value: i }, uDirt: { value: 0.1 }, uDirtCol: this.dirt,
      };
      const mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: BODY_VS, fragmentShader: BODY_FS, defines, uniforms: { ...G, ...own, ...u } });
      const geo = i === 0 ? Garage.fine : Garage.coarse;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      this.group.add(mesh);
      const twin = new THREE.Mesh(Garage.coarse, mat);
      twin.frustumCulled = false;
      this.back.add(twin);
      const dm = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { uModel: u.uModel }, fragmentShader: DEPTH_FS,
        vertexShader: 'uniform mat4 uModel;\nvoid main() { gl_Position = projectionMatrix * viewMatrix * uModel * vec4(position, 1.0); }',
      });
      const cast = new THREE.Mesh(Garage.coarse, dm);
      cast.frustumCulled = false;
      this.shade.add(cast);
      const car = { u, mesh, twin, cast, mat, dm, look, text: null, rim: col(look.rim), wheels: [0, 1, 2, 3].map(() => ({ m: new THREE.Matrix4(), p: new THREE.Matrix4() })), first: true };
      this.setText(car, look.name, look.num);
      return car;
    });
    const wg = new THREE.InstancedBufferGeometry();
    wg.index = Garage.wheel.index;
    for (const [k, a] of Object.entries(Garage.wheel.attributes)) wg.setAttribute(k, a);
    this.wm = new THREE.InstancedBufferAttribute(new Float32Array(16 * 16), 16).setUsage(THREE.DynamicDrawUsage);
    this.wp = new THREE.InstancedBufferAttribute(new Float32Array(16 * 16), 16).setUsage(THREE.DynamicDrawUsage);
    this.wc = new THREE.InstancedBufferAttribute(new Float32Array(16 * 4), 4).setUsage(THREE.DynamicDrawUsage);
    wg.setAttribute('iM', this.wm);
    wg.setAttribute('iPrev', this.wp);
    wg.setAttribute('iC', this.wc);
    wg.instanceCount = 16;
    this.wheelDirt = { value: 0.2 };
    const wmat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: WHEEL_VS, fragmentShader: WHEEL_FS, defines, uniforms: { ...G, uDirt: this.wheelDirt, uDirtCol: this.dirt }, side: THREE.DoubleSide });
    this.wheels = new THREE.Mesh(wg, wmat);
    this.wheels.frustumCulled = false;
    this.group.add(this.wheels);
    const wback = new THREE.Mesh(wg, wmat);
    wback.frustumCulled = false;
    this.back.add(wback);
    const wdm = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, side: THREE.DoubleSide, fragmentShader: DEPTH_FS,
      vertexShader: 'in mat4 iM;\nvoid main() { gl_Position = projectionMatrix * viewMatrix * iM * vec4(position, 1.0); }',
    });
    this.wheelCast = new THREE.Mesh(wg, wdm);
    this.wheelCast.frustumCulled = false;
    this.shade.add(this.wheelCast);
    this.tmp = { e: new THREE.Euler(0, 0, 0, 'YXZ'), q: new THREE.Quaternion(), p: new THREE.Vector3(), one: new THREE.Vector3(1, 1, 1), m: new THREE.Matrix4(), m2: new THREE.Matrix4() };
  }

  setText(car, name, num) {
    car.text?.dispose();
    car.text = textAtlas(name, num);
    car.u.uText.value = car.text;
  }

  /** troca a pintura do jogador no menu. */
  repaint(i, look) {
    const c = this.cars[i];
    c.look = look;
    c.u.uColA.value.copy(col(look.a));
    c.u.uColB.value.copy(col(look.b));
    c.u.uColC.value.copy(col(look.c));
    c.rim = col(look.rim);
    this.setText(c, look.name, look.num);
  }

  /** copia a física para o desenho. `ghost` = transparência do jogador logo depois de voltar para a pista. */
  update(poses, dt, { lamps = 1, ghost = 0 } = {}) {
    const eye = this.view.camera.position;
    const { e, q, p, one, m, m2 } = this.tmp;
    const { G, light } = this.view;
    poses.forEach((c, i) => {
      const k = this.cars[i];
      const u = k.u;
      u.uPrevModel.value.copy(u.uModel.value);
      e.set(c.pitch, c.yaw, c.roll);
      q.setFromEuler(e);
      p.set(c.x, c.y, c.z);
      u.uModel.value.compose(p, q, one);
      if (k.first) u.uPrevModel.value.copy(u.uModel.value);
      u.uBrake.value = damp(u.uBrake.value, c.brake ? 1 : 0, 22, dt);
      u.uLampOn.value = lamps;
      // rival entre a câmera e o carro fica translúcido, para ninguém dirigir às cegas
      const near = i === 0 ? 0 : 0.86 * (1 - smooth(2.6, 4.6, Math.hypot(c.x - eye.x, c.z - eye.z)));
      const see = i === 0 ? ghost : near;
      u.uGhost.value = see;
      u.uDirt.value = c.dirt;
      const M = u.uModel.value;
      const f = new THREE.Vector3(0, 0, 1).transformDirection(M);
      const hp = new THREE.Vector3(0, 0.74, 2.02).applyMatrix4(M);
      G.uHeadP.value[i].set(hp.x, hp.y, hp.z, lamps);
      G.uHeadD.value[i].set(f.x, f.y - 0.035, f.z, 0);
      const tp = new THREE.Vector3(0, 0.62, -2.05).applyMatrix4(M);
      G.uTail.value[i].set(tp.x, tp.y, tp.z, (0.3 + u.uBrake.value * 0.95) * lamps * (light?.preset.night ? 1 : 0));
      for (let w = 0; w < 4; w++) {
        const s = c.wheels[w];
        const slot = i * 4 + w;
        const W = k.wheels[w];
        W.p.copy(W.m);
        const left = w % 2 === 0;
        // posição no chassi, altura vinda da suspensão
        m.makeRotationFromEuler(e.set(0, c.yaw + (w < 2 ? c.steer : 0), c.roll * 0.6));
        m2.makeRotationX(s.angle);
        m.multiply(m2);
        if (!left) m.multiply(m2.makeScale(-1, 1, -1));
        m.setPosition(s.x, s.y + 0.335, s.z);
        W.m.copy(m);
        if (k.first) W.p.copy(m);
        this.wm.array.set(m.elements, slot * 16);
        // giro muito rápido viraria serrilhado no desfoque: usa só o deslocamento
        m2.copy(m).setPosition(W.p.elements[12], W.p.elements[13], W.p.elements[14]);
        m2.elements[15] = 1 + see;
        this.wp.array.set(m2.elements, slot * 16);
        this.wc.array.set([k.rim.x, k.rim.y, k.rim.z, s.spin], slot * 4);
      }
      k.first = false;
    });
    this.wheelDirt.value = lerp(0.2, 1, clamp(poses[0].dirt, 0, 1));
    this.wm.needsUpdate = true;
    this.wp.needsUpdate = true;
    this.wc.needsUpdate = true;
  }

  dispose() {
    for (const g of [this.group, this.shade, this.back]) g.removeFromParent();
    for (const c of this.cars) {
      c.mat.dispose();
      c.dm.dispose();
      c.text.dispose();
    }
    this.wheels.geometry.dispose();
    this.wheels.material.dispose();
    this.wheelCast.material.dispose();
    for (const k of ['uHeadP', 'uHeadD', 'uTail']) this.view.G[k].value.forEach((v) => v.set(0, 0, 0, 0));
  }
}
