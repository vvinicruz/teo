/** o trânsito de copacabana desenhado: popular, táxi, kombi e ônibus. cada tipo é uma malha só, copiada para todos que estão na rua. */
import * as THREE from '../../vendor/three-0.187.0.min.js';
import { RUA } from '../transito.js';
import { BASE, DEPTH_FS, HEAD, LIGHT, OUT, SKY, VS_COMMON } from './glsl.js';
import { Copias } from './kit.js';

/** o que cada pedaço é feito. */
const M = { TINTA: 0, VIDRO: 1, PLASTICO: 2, FAROL: 3, LANTERNA: 4, PISCA_E: 5, PISCA_D: 6, PNEU: 7, CALOTA: 8, PLACA: 9, FAIXA: 10, LETREIRO: 11, METAL: 12, BRANCO: 13, CHAO: 14 };

/** monta uma lataria por seções, da traseira para a frente. x cresce para a esquerda do motorista e z para a frente. */
class Casco {
  constructor() {
    this.faces = [];
  }

  /** `uv` = cantos do desenho, só para letreiro. */
  quad(a, b, c, d, mat, uv = null) {
    this.tri(a, b, c, mat, uv && [uv[0], uv[1], uv[2]]);
    this.tri(a, c, d, mat, uv && [uv[0], uv[2], uv[3]]);
  }

  tri(a, b, c, mat, uv = null) {
    const u = b.map((v, i) => v - a[i]);
    const w = c.map((v, i) => v - a[i]);
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const l = Math.hypot(...n);
    if (l < 1e-9) return;
    this.faces.push({ p: [a, b, c], n: n.map((v) => v / l), area: l, mat, uv: uv ?? [[0, 0], [0, 0], [0, 0]] });
  }

  /** uma face vista dos dois lados do carro. */
  both(a, b, c, d, mat) {
    const m = (p) => [-p[0], p[1], p[2]];
    this.quad(b, a, d, c, mat);
    this.quad(m(a), m(b), m(c), m(d), mat);
  }

  /**
   * `st` = seções { z, w, y0, yb, yr, wr, side }: meia largura na cintura, altura de baixo, da cintura e do teto, e meia largura do teto.
   * `side` = do que é feita a lateral de vidro dali até a próxima seção.
   */
  loft(st, { low = M.TINTA, crown = 0.03 } = {}) {
    const ring = (s) => {
      const cab = s.yr > s.yb + 0.02;
      const wr = cab ? s.wr : s.w * 0.9;
      return [[s.w * 0.9, s.y0, s.z], [s.w, s.y0 + (s.yb - s.y0) * 0.42, s.z], [s.w * 0.97, s.yb, s.z], [wr, s.yr + (cab ? 0 : 0.015), s.z], [0, s.yr + crown + (cab ? 0 : 0.015), s.z]];
    };
    for (let i = 0; i + 1 < st.length; i++) {
      const [A, B] = [st[i], st[i + 1]];
      const [a, b] = [ring(A), ring(B)];
      const cabin = Math.max(A.yr - A.yb, B.yr - B.yb) > 0.25;
      const slope = Math.abs(A.yr - B.yr) > 0.18;
      for (let j = 0; j < 4; j++) {
        const mat = j === 0 ? low : j === 1 ? M.TINTA : j === 2 ? (cabin ? A.side ?? M.VIDRO : M.TINTA) : cabin && slope ? A.top ?? M.VIDRO : M.TINTA;
        this.both(a[j], b[j], b[j + 1], a[j + 1], mat);
      }
    }
    // tampa das duas pontas
    for (const [s, f] of [[st[0], -1], [st[st.length - 1], 1]]) {
      const r = ring(s);
      for (let j = 0; j < 4; j++) {
        const [p, q] = [r[j], r[j + 1]];
        const [P, Q] = [[-p[0], p[1], p[2]], [-q[0], q[1], q[2]]];
        if (f > 0) this.quad(P, p, q, Q, M.TINTA);
        else this.quad(p, P, Q, q, M.TINTA);
      }
    }
  }

  /** chapa em pé na frente (`f` = 1) ou atrás (-1), centrada em x, y. */
  plate(x, y, z, hw, hh, f, mat, uv = false) {
    const k = f > 0 ? 1 : -1;
    const P = (a, b) => [x + a * hw * -k, y + b * hh, z];
    this.quad(P(1, -1), P(-1, -1), P(-1, 1), P(1, 1), mat, uv ? [[0, 0], [1, 0], [1, 1], [0, 1]] : null);
  }

  /** faixa nas duas laterais. */
  strip(z0, z1, y0, y1, x, mat) {
    this.both([x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0], mat);
  }

  box(x, y, z, hx, hy, hz, mat) {
    const P = (a, b, c) => [x + a * hx, y + b * hy, z + c * hz];
    this.quad(P(1, -1, 1), P(1, -1, -1), P(1, 1, -1), P(1, 1, 1), mat);
    this.quad(P(-1, -1, -1), P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1), mat);
    this.quad(P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1), mat);
    this.quad(P(1, -1, -1), P(-1, -1, -1), P(-1, 1, -1), P(1, 1, -1), mat);
    this.quad(P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1), mat);
  }

  /** pneu, calota e a caixa escura da roda, dos dois lados. */
  wheel(z, r, x, wide) {
    const n = 12;
    const at = (k, rad, px, cy) => {
      const a = (k / n) * Math.PI * 2;
      return [px, cy + Math.sin(a) * rad, z + Math.cos(a) * rad];
    };
    for (let k = 0; k < n; k++) {
      const up = [x + 0.004, r, z];
      const arch = (i) => {
        const p = at(i, r * 1.16, x + 0.004, r);
        p[1] = Math.max(p[1], 0.17);
        return p;
      };
      for (const s of [1, -1]) {
        const f = (p) => [p[0] * s, p[1], p[2]];
        const put = (a, b, c, mat) => (s > 0 ? this.tri(f(a), f(c), f(b), mat) : this.tri(f(a), f(b), f(c), mat));
        put(up, arch(k), arch(k + 1), M.PLASTICO);
        const o = x + 0.02;
        put([o, r, z], at(k, r, o, r), at(k + 1, r, o, r), M.PNEU);
        put([o + 0.006, r, z], at(k, r * 0.62, o + 0.006, r), at(k + 1, r * 0.62, o + 0.006, r), M.CALOTA);
        const [p, q] = [at(k, r, o, r), at(k + 1, r, o, r)];
        const [P, Q] = [at(k, r, o - wide, r), at(k + 1, r, o - wide, r)];
        put(p, Q, q, M.PNEU);
        put(p, P, Q, M.PNEU);
      }
    }
  }

  /** fundo escuro: sem ele o chão claro aparece por baixo e o carro parece flutuar. */
  belly(w, z0, z1, y = 0.2) {
    this.quad([w, y, z1], [w, y, z0], [-w, y, z0], [-w, y, z1], M.PLASTICO);
    this.quad([w * 0.94, 0.012, z1], [w * 0.94, 0.012, z0], [-w * 0.94, 0.012, z0], [-w * 0.94, 0.012, z1], M.CHAO);
  }

  /** quinas suaves viram curva; as fortes continuam quina. */
  geometry() {
    const near = new Map();
    const key = (p) => p.map((v) => Math.round(v * 500)).join();
    for (const f of this.faces) for (const p of f.p) {
      const k = key(p);
      if (!near.has(k)) near.set(k, []);
      near.get(k).push(f);
    }
    const pos = [];
    const nor = [];
    const mat = [];
    for (const f of this.faces) f.p.forEach((p, i) => {
      const n = [0, 0, 0];
      for (const g of near.get(key(p))) if (g.mat === f.mat && g.n[0] * f.n[0] + g.n[1] * f.n[1] + g.n[2] * f.n[2] > 0.72) g.n.forEach((v, a) => (n[a] += v * g.area));
      const l = Math.hypot(...n) || 1;
      pos.push(...p);
      nor.push(...n.map((v) => v / l));
      mat.push(f.mat, ...f.uv[i]);
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3));
    geo.setAttribute('aMat', new THREE.BufferAttribute(new Float32Array(mat), 3));
    return geo;
  }
}

/** faróis, lanternas, piscas e placa, iguais para todo carro de passeio. */
function lights(c, { front, back, y = 0.68, yb = 0.86, x = 0.58, tall = 0.09 }) {
  for (const s of [1, -1]) {
    c.plate(s * x, y, front, 0.17, tall, 1, M.FAROL);
    c.plate(s * (x + 0.215), y, front - 0.012, 0.035, tall * 0.9, 1, s > 0 ? M.PISCA_E : M.PISCA_D);
    c.plate(s * (x + 0.06), yb, back, 0.11, 0.13, -1, M.LANTERNA);
    c.plate(s * (x + 0.06), yb - 0.17, back, 0.11, 0.035, -1, s > 0 ? M.PISCA_E : M.PISCA_D);
  }
  c.plate(0, y - 0.22, front + 0.012, 0.21, 0.06, 1, M.PLACA);
  c.plate(0, yb - 0.2, back - 0.012, 0.21, 0.06, -1, M.PLACA);
}

const CARROS = {
  popular() {
    const c = new Casco();
    const base = { y0: 0.26, wr: 0.6 };
    c.loft([
      { ...base, z: -1.95, w: 0.74, y0: 0.36, yb: 0.62, yr: 0.62 }, { ...base, z: -1.9, w: 0.82, yb: 0.97, yr: 0.97 }, { ...base, z: -1.76, w: 0.84, yb: 0.99, yr: 1.02, side: M.TINTA },
      { ...base, z: -1.42, w: 0.86, yb: 0.98, yr: 1.45 }, { ...base, z: -0.42, w: 0.86, yb: 0.96, yr: 1.5, side: M.PLASTICO }, { ...base, z: -0.32, w: 0.86, yb: 0.96, yr: 1.5 },
      { ...base, z: 0.42, w: 0.86, yb: 0.94, yr: 1.45 }, { ...base, z: 1.12, w: 0.85, yb: 0.92, yr: 0.93 }, { ...base, z: 1.78, w: 0.82, yb: 0.79, yr: 0.79 },
      { ...base, z: 1.94, w: 0.74, y0: 0.3, yb: 0.58, yr: 0.58 },
    ]);
    c.box(0, 0.46, 1.9, 0.76, 0.1, 0.07, M.PLASTICO);
    c.box(0, 0.5, -1.92, 0.76, 0.1, 0.06, M.PLASTICO);
    lights(c, { front: 1.9, back: -1.93, y: 0.7, yb: 0.86, x: 0.55 });
    for (const s of [1, -1]) c.box(s * 0.95, 1.0, 0.78, 0.07, 0.06, 0.05, M.PLASTICO);
    for (const z of [-1.22, 1.2]) c.wheel(z, 0.29, 0.845, 0.2);
    c.belly(0.8, -1.85, 1.85);
    return c.geometry();
  },
  taxi() {
    const c = new Casco();
    const base = { y0: 0.26, wr: 0.61 };
    c.loft([
      { ...base, z: -2.17, w: 0.76, y0: 0.36, yb: 0.66, yr: 0.66 }, { ...base, z: -2.12, w: 0.84, yb: 1.0, yr: 1.0 }, { ...base, z: -1.62, w: 0.87, yb: 1.0, yr: 1.01 },
      { ...base, z: -1.02, w: 0.88, yb: 0.98, yr: 1.43 }, { ...base, z: -0.3, w: 0.88, yb: 0.96, yr: 1.49, side: M.PLASTICO }, { ...base, z: -0.2, w: 0.88, yb: 0.96, yr: 1.49 },
      { ...base, z: 0.5, w: 0.88, yb: 0.94, yr: 1.44 }, { ...base, z: 1.22, w: 0.87, yb: 0.92, yr: 0.93 }, { ...base, z: 2.0, w: 0.83, yb: 0.78, yr: 0.78 },
      { ...base, z: 2.16, w: 0.75, y0: 0.3, yb: 0.58, yr: 0.58 },
    ]);
    c.box(0, 0.46, 2.12, 0.77, 0.1, 0.07, M.PLASTICO);
    c.box(0, 0.5, -2.14, 0.77, 0.1, 0.06, M.PLASTICO);
    // a faixa azul do táxi carioca, rente à lataria
    c.strip(-2.0, 1.75, 0.72, 0.86, 0.89, M.FAIXA);
    c.box(0, 1.6, -0.02, 0.26, 0.08, 0.09, M.BRANCO);
    c.plate(0, 1.6, 0.075, 0.25, 0.07, 1, M.LETREIRO, true);
    c.plate(0, 1.6, -0.115, 0.25, 0.07, -1, M.LETREIRO, true);
    lights(c, { front: 2.12, back: -2.15, y: 0.7, yb: 0.88, x: 0.56 });
    for (const s of [1, -1]) c.box(s * 0.97, 1.0, 0.86, 0.07, 0.06, 0.05, M.PLASTICO);
    for (const z of [-1.32, 1.32]) c.wheel(z, 0.3, 0.865, 0.2);
    c.belly(0.82, -2.05, 2.05);
    return c.geometry();
  },
  van() {
    // a perua de frente redonda, com a saia de uma cor e o resto branco
    const c = new Casco();
    const base = { y0: 0.32, wr: 0.76, yb: 1.22 };
    c.loft([
      { ...base, z: -2.4, w: 0.84, yr: 1.22, yb: 1.1 }, { ...base, z: -2.36, w: 0.91, yr: 1.24, top: M.BRANCO, side: M.BRANCO }, { ...base, z: -2.24, w: 0.93, yr: 1.97, side: M.BRANCO }, { ...base, z: -2.0, w: 0.93, yr: 2.04 },
      { ...base, z: -1.02, w: 0.94, yr: 2.07, side: M.BRANCO }, { ...base, z: -0.92, w: 0.94, yr: 2.07 }, { ...base, z: 0.12, w: 0.94, yr: 2.07, side: M.BRANCO }, { ...base, z: 0.22, w: 0.94, yr: 2.07 },
      { ...base, z: 1.3, w: 0.94, yr: 2.04, side: M.BRANCO }, { ...base, z: 1.42, w: 0.94, yr: 2.03 }, { ...base, z: 1.98, w: 0.93, yr: 1.96 }, { ...base, z: 2.3, w: 0.9, yr: 1.24 }, { ...base, z: 2.4, w: 0.78, yb: 1.0, yr: 1.0 },
    ], { crown: 0.07 });
    c.strip(-2.3, 2.2, 1.17, 1.27, 0.945, M.BRANCO);
    c.plate(0, 1.13, 2.415, 0.5, 0.09, 1, M.BRANCO);
    c.box(0, 0.42, 2.42, 0.84, 0.09, 0.05, M.BRANCO);
    c.box(0, 0.42, -2.42, 0.84, 0.09, 0.05, M.BRANCO);
    lights(c, { front: 2.42, back: -2.41, y: 0.84, yb: 0.84, x: 0.52, tall: 0.14 });
    for (const s of [1, -1]) c.box(s * 1.03, 1.42, 1.86, 0.06, 0.1, 0.04, M.METAL);
    for (const z of [-1.35, 1.4]) c.wheel(z, 0.32, 0.93, 0.2);
    c.belly(0.86, -2.3, 2.3, 0.26);
    return c.geometry();
  },
  onibus() {
    const c = new Casco();
    const base = { y0: 0.34, wr: 1.12, yb: 1.32 };
    const st = [{ ...base, z: -5.3, w: 1.12, yb: 1.2, yr: 1.2 }, { ...base, z: -5.26, w: 1.22, yr: 2.92, wr: 1.06, side: M.TINTA, top: M.TINTA }];
    // janelas grandes, com uma coluna fina entre uma e outra
    for (let z = -4.9; z < 4.1; z += 1.5) st.push({ ...base, z, w: 1.25, yr: 3.02, wr: 1.19 }, { ...base, z: z + 1.4, w: 1.25, yr: 3.02, wr: 1.19, side: M.PLASTICO });
    st.push({ ...base, z: 4.2, w: 1.25, yr: 3.02, wr: 1.19 }, { ...base, z: 5.0, w: 1.24, yr: 3.0, wr: 1.17, side: M.TINTA, top: M.TINTA }, { ...base, z: 5.26, w: 1.2, yb: 1.18, yr: 2.92, wr: 1.08 });
    c.loft(st, { crown: 0.05 });
    // acima dos vidros a lataria volta, e a saia leva a faixa
    for (const s of [1, -1]) {
      const X = (x) => x * s;
      const face = (a, b, d, e, mat) => (s > 0 ? c.quad(b, a, e, d, mat) : c.quad(a, b, d, e, mat));
      face([X(1.225), 2.62, -5.2], [X(1.225), 2.62, 5.1], [X(1.2), 3.0, 5.05], [X(1.2), 3.0, -5.2], M.TINTA);
    }
    c.strip(-5.1, 5.05, 0.86, 1.2, 1.262, M.FAIXA);
    // portas do lado da calçada
    for (const z of [3.95, -0.7]) {
      const x = -1.266;
      c.quad([x, 0.42, z - 0.52], [x, 0.42, z + 0.52], [x, 2.55, z + 0.52], [x, 2.55, z - 0.52], M.VIDRO);
      c.quad([x - 0.004, 0.42, z - 0.03], [x - 0.004, 0.42, z + 0.03], [x - 0.004, 2.55, z + 0.03], [x - 0.004, 2.55, z - 0.03], M.PLASTICO);
    }
    c.plate(0, 1.95, 5.275, 1.06, 0.6, 1, M.VIDRO);
    c.plate(0, 2.76, 5.28, 0.96, 0.15, 1, M.LETREIRO, true);
    c.plate(0, 2.1, -5.315, 0.82, 0.42, -1, M.VIDRO);
    c.box(0, 0.5, 5.27, 1.16, 0.15, 0.06, M.PLASTICO);
    c.box(0, 0.5, -5.31, 1.16, 0.15, 0.05, M.PLASTICO);
    c.box(0, 3.16, -1.2, 0.8, 0.1, 1.3, M.BRANCO);
    lights(c, { front: 5.34, back: -5.37, y: 0.82, yb: 1.05, x: 0.86, tall: 0.12 });
    for (const s of [1, -1]) c.box(s * 1.38, 2.2, 5.1, 0.07, 0.17, 0.05, M.PLASTICO);
    for (const z of [-3.0, 3.0]) c.wheel(z, 0.48, 1.25, 0.28);
    c.belly(1.18, -5.1, 5.1, 0.3);
    return c.geometry();
  },
};

const RUA_VS = /* glsl */ `
${VS_COMMON}
in vec3 aMat;
in vec4 iA; // lugar e rumo
in vec4 iB; // lugar e rumo do quadro anterior
in vec4 iC; // cor e luzes acesas: freio 1, pisca da esquerda 2, da direita 4
out vec3 vP; out vec3 vN; out vec3 vL; out vec2 vT; flat out float vM; flat out vec4 vI;
vec3 turn(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c); }
void main() {
  vec3 p = turn(position, iA.w) + iA.xyz;
  vP = p; vN = turn(normal, iA.w); vL = position; vT = aMat.yz; vM = aMat.x; vI = iC;
  place(p, turn(position, iB.w) + iB.xyz);
}
`;
const RUA_FS = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2DShadow;
${BASE}${SKY}${LIGHT}${HEAD}${OUT}
in vec3 vP; in vec3 vN; in vec3 vL; in vec2 vT; flat in float vM; flat in vec4 vI;
uniform sampler2D uText;
uniform float uLamps, uBus; // quanto os faróis estão acesos; 1 no ônibus
void main() {
  fxBegin(vP);
  vec3 N = normalize(vN), V = normalize(cameraPosition - vP);
  float m = floor(vM + 0.5), rough = 0.3, metal = 0.0, f0 = 0.05, ao = 1.0, coat = 0.0;
  vec3 alb = vI.rgb, emit = vec3(0.0);
  float flags = floor(vI.w + 0.5), stop_ = mod(flags, 2.0), left = mod(floor(flags * 0.5), 2.0), right = mod(floor(flags * 0.25), 2.0);
  float grain = texture(uNoise, vL.zy * 0.7 + vI.rg).g;
  if (m == 0.0) {
    // pó da rua na barra da porta
    alb = mix(alb, vec3(0.24, 0.21, 0.17), smoothstep(0.75, 0.2, vL.y) * 0.35 * grain);
    coat = 1.0; ao = smoothstep(0.1, 0.55, vL.y) * 0.4 + 0.6;
  } else if (m == 1.0) { alb = vec3(0.02, 0.026, 0.03); rough = 0.06; f0 = 0.07; coat = 1.0; emit = vec3(1.0, 0.86, 0.62) * uBus * uLamps * 0.32 * step(1.0, vL.y); }
  else if (m == 2.0) { alb = vec3(0.02); rough = 0.6; }
  else if (m == 3.0) { alb = vec3(0.75); rough = 0.1; emit = vec3(1.0, 0.93, 0.78) * (0.25 + uLamps * 6.5); }
  else if (m == 4.0) { alb = vec3(0.34, 0.012, 0.01); rough = 0.16; emit = vec3(1.0, 0.03, 0.012) * (uLamps * 0.9 + stop_ * 3.4); }
  else if (m == 5.0 || m == 6.0) { alb = vec3(0.6, 0.2, 0.02); rough = 0.2; emit = vec3(1.0, 0.42, 0.03) * (m == 5.0 ? left : right) * 5.0; }
  else if (m == 7.0) { alb = vec3(0.016); rough = 0.85; }
  else if (m == 8.0) { alb = vec3(0.42); metal = 0.7; rough = 0.35; }
  else if (m == 9.0) { alb = vec3(0.72); rough = 0.5; }
  else if (m == 10.0) { alb = uBus > 0.5 ? mix(vec3(0.04, 0.16, 0.42), vec3(0.72, 0.09, 0.02), step(0.5, fract(dot(vI.rgb, vec3(3.1, 5.7, 7.3))))) : vec3(0.012, 0.045, 0.24); coat = 1.0; }
  else if (m == 11.0) {
    float ink = texture(uText, vec2(vT.x, vT.y * 0.5 + (uBus > 0.5 ? 0.5 : 0.0))).a;
    alb = uBus > 0.5 ? vec3(0.012) : mix(vec3(0.85), vec3(0.02), ink);
    emit = uBus > 0.5 ? vec3(1.0, 0.5, 0.05) * ink * 2.6 : alb * (0.15 + uLamps * 1.3);
  } else if (m == 12.0) { alb = vec3(0.6); metal = 1.0; rough = 0.25; }
  else if (m == 13.0) { alb = vec3(0.78, 0.77, 0.73); coat = 1.0; }
  else { alb = vec3(0.008); rough = 1.0; ao = 0.2; }
  alb = mix(m == 0.0 ? vI.rgb : alb, alb, FXV(FX_RUIDO));
  float sh = sunShadow(vP, N, -0.2);
  Surf sf = Surf(alb, rough, metal, N, ao, 0.0, vec3(1.0), f0, 0.0);
  vec3 col = shade(sf, vP, V, sh);
  if (coat > 0.0) {
    float gloss = coat * FXV(FX_RUGOSIDADE), fr = 0.04 + 0.96 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
    vec3 R = reflect(-V, N);
    col += envSpec(R, 0.04) * fr * gloss * smoothstep(-0.25, 0.3, R.y) + uSunCol * pow(max(dot(N, normalize(uSunDir + V)), 0.0), 500.0) * 5.0 * sh * fr * gloss;
  }
#ifdef HEADS
  col += headlights(vP, N, V, alb, rough) * uHeadOn * 0.7;
#endif
  emitPixel(col + emit * mix(uFlat * 0.4, 1.0, FXV(FX_CEU)), gFrac, N, vP);
}
`;
const RUA_DEPTH_VS = /* glsl */ `
in vec4 iA;
void main() { float c = cos(iA.w), s = sin(iA.w); gl_Position = projectionMatrix * viewMatrix * vec4(iA.xyz + vec3(position.x * c + position.z * s, position.y, -position.x * s + position.z * c), 1.0); }
`;

/** as cores mais comuns na rua: branco, prata, cinza, preto, vermelho, e de vez em quando uma de lembrar. */
const TINTAS = [[0.74, 0.74, 0.72], [0.74, 0.74, 0.72], [0.42, 0.44, 0.46], [0.5, 0.51, 0.52], [0.13, 0.14, 0.15], [0.02, 0.021, 0.024], [0.42, 0.015, 0.012], [0.03, 0.1, 0.32], [0.05, 0.22, 0.16], [0.55, 0.36, 0.06]];
const KOMBI = [[0.03, 0.27, 0.36], [0.5, 0.09, 0.03], [0.1, 0.32, 0.12], [0.62, 0.42, 0.05]];
const ONIBUS = [[0.76, 0.76, 0.74], [0.68, 0.7, 0.72], [0.75, 0.62, 0.12]];
const pick = (list, t) => list[Math.min(list.length - 1, Math.floor(t * list.length))];
const cor = ({ type, tint }) => (type.id === 'taxi' ? [0.86, 0.53, 0.012] : type.id === 'van' ? pick(KOMBI, tint) : type.id === 'onibus' ? pick(ONIBUS, tint) : pick(TINTAS, tint));

/** letreiros: a linha do ônibus em cima e o táxi embaixo. */
function letreiro() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = '#fff';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.font = '800 50px "Archivo", "Arial Black", Arial, sans-serif';
  x.fillText('474 copacabana', 256, 34);
  x.font = '900 60px "Archivo", "Arial Black", Arial, sans-serif';
  x.fillText('TÁXI', 256, 99);
  const t = new THREE.CanvasTexture(c);
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = 4;
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

export class Rua {
  /** `cars` = os veículos de ../transito.js; `lamps` = quanto os faróis ficam acesos. */
  constructor(view, { defines, trash, group, casters, lamps, count }) {
    this.text = letreiro();
    this.geos = [];
    const shade = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: RUA_DEPTH_VS, fragmentShader: DEPTH_FS });
    trash.push(shade);
    this.sets = Object.fromEntries(RUA.map(({ id }) => {
      const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: RUA_VS, fragmentShader: RUA_FS, defines, uniforms: { ...view.G, uText: { value: this.text }, uLamps: { value: lamps }, uBus: { value: id === 'onibus' ? 1 : 0 } } });
      trash.push(m);
      const geo = CARROS[id]();
      this.geos.push(geo);
      return [id, new Copias(geo, count, ['iA', 'iB', 'iC'], group, m).show(casters, shade)];
    }));
    this.old = new Map();
    this.clock = 0;
  }

  /** copia onde cada um está agora. `far` = metros além dos quais nem desenha. */
  update(cars, camera, dt, far = 420) {
    const e = camera.position;
    this.clock += dt;
    const on = this.clock % 0.76 < 0.38;
    for (const s of Object.values(this.sets)) s.n = 0;
    for (const c of cars) {
      const was = this.old.get(c.id);
      if (c.off || (c.x - e.x) ** 2 + (c.z - e.z) ** 2 > far * far) {
        this.old.delete(c.id);
        continue;
      }
      const o = was && Math.hypot(was[0] - c.x, was[2] - c.z) < 4 ? was : [c.x, c.y, c.z, c.yaw];
      const hazard = c.crashed || c.loose > 0;
      const flags = (c.brake || hazard ? 1 : 0) + (on && hazard ? 6 : 0) + (on && !hazard && c.pull > 0.3 ? 4 : 0);
      this.sets[c.type.id].put(c.x, c.y, c.z, c.yaw, ...o, ...cor(c), flags);
      this.old.set(c.id, [c.x, c.y, c.z, c.yaw]);
    }
    for (const s of Object.values(this.sets)) s.flush();
  }

  dispose() {
    this.text.dispose();
    for (const s of Object.values(this.sets)) s.geo.dispose();
    for (const g of this.geos) g.dispose();
  }
}
