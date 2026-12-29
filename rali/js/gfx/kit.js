/**
 * peças pintadas: um montador de caixas, tubos e bolas que já nasce no lugar, e a tinta delas (madeira, pano, placa, letreiro, gente).
 * serve para casas, arcos, bandeiras e torcida da corrida e para tudo que fica na calçada da cidade.
 */
import * as THREE from '../../vendor/three-0.187.0.min.js';
import { TAU, clamp, lerp } from '../util.js';
import { BASE, HEAD, LIGHT, OUT, SKY, VS_COMMON } from './glsl.js';

const norm = (v) => {
  const l = Math.hypot(...v) || 1;
  return v.map((k) => k / l);
};

/** tipos de superfície pintada, escolhidos por vértice. */
export const K = {
  LISO: 0, TABUA: 1, JANELA: 2, SETA: 3, TEXTO: 4, PANO: 5, FITA: 6, TELHA: 7, XADREZ: 8, PEDRA: 9,
  CASACO: 10, CALCA: 11, GORRO: 12, BRACO: 13, PELE: 14, CABELO: 15, LUZ: 16, GOMO: 17, VIDRO: 18, TINTA: 19,
};

/** montador de peças simples já nas coordenadas finais. */
export class Kit {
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

  ball(c, r, col, kind, { squash = 1, half = false, sway = 0, rows = 7, sides = 10 } = {}) {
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

/** muitas cópias de uma peça só. cada uma leva seus números em `names`, de quatro em quatro. */
export class Copias {
  constructor(base, cap, names, parent, material) {
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = base.index;
    for (const [k, a] of Object.entries(base.attributes)) geo.setAttribute(k, a);
    this.w = names.length * 4;
    this.buf = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * this.w), this.w, 1).setUsage(THREE.DynamicDrawUsage);
    names.forEach((n, i) => geo.setAttribute(n, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)));
    geo.instanceCount = 0;
    this.geo = geo;
    this.cap = cap;
    this.n = 0;
    this.meshes = [];
    this.show(parent, material);
  }

  /** desenha as mesmas cópias em mais um lugar: a sombra de quem se mexe. */
  show(parent, material) {
    const mesh = new THREE.Mesh(this.geo, material);
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    parent.add(mesh);
    this.meshes.push(mesh);
    return this;
  }

  put(...v) {
    if (this.n >= this.cap) return;
    this.buf.array.set(v, this.n++ * this.w);
  }

  flush() {
    const { n, buf } = this;
    this.geo.instanceCount = n;
    for (const m of this.meshes) m.visible = n > 0;
    if (!n) return;
    buf.clearUpdateRanges();
    buf.addUpdateRange(0, n * this.w);
    buf.needsUpdate = true;
  }
}

/** `INST` = 0 peça fixa, 1 placa de curva, 2 torcida, 3 cópia parada: iA = lugar e rumo, iB = tamanho, cor e semente. */
export const PAINT_VS = /* glsl */ `
${VS_COMMON}
in vec3 aCol; in vec4 aFx;
uniform float uTime; uniform vec4 uWind;
#if INST == 1
in vec4 iA; // x, y, z, rumo
in vec4 iB; // lado, tombo, semente
#elif INST == 2
in vec4 iA;
in vec4 iB; // altura, segundos no chão, semente, quanto some
uniform vec4 uCarA[4];
#elif INST == 3
in vec4 iA;
in vec4 iB;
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
#elif INST == 3
  p *= iB.x;
#else
  float sd = iB.z, t = uTime;
  // quem pulou para não ser atropelado: deita no ar, escorrega, espera e levanta
  float down = iB.y > 0.0 ? smoothstep(0.0, 0.3, iB.y) * (1.0 - smoothstep(1.7, 2.3, iB.y)) : 0.0;
  // braços: giram em volta do ombro
  if (aFx.z > 0.0) {
    float q = aFx.w;
    vec2 pv = vec2(0.2 * q, 1.36);
    float up = mix(0.15, 1.0, step(0.35, fract(sd * 7.0)));
    float a = q * (mix(2.3, 0.15, max(up, down)) + sin(t * (5.0 + sd * 4.0) + sd * 40.0 + q) * 0.42 * up * (1.0 - down));
    float ca = cos(a), sa = sin(a);
    vec2 r = p.xy - pv;
    p.xy = pv + vec2(ca * r.x + sa * r.y, -sa * r.x + ca * r.y);
    n.xy = vec2(ca * n.x + sa * n.y, -sa * n.x + ca * n.y);
  }
  float jump = max(0.0, sin(t * (4.0 + 3.0 * sd) + sd * 60.0)) * step(0.55, fract(sd * 3.7)) * 0.13 * (1.0 - down);
  p *= iB.x / 1.75;
  p.y += jump;
  p.x += sin(t * 1.4 + sd * 30.0) * 0.03 * p.y * (1.0 - down);
  if (down > 0.0) {
    float f = down * 1.5, cf = cos(f), sf = sin(f);
    p = vec3(p.x, p.y * cf - p.z * sf, p.y * sf + p.z * cf);
    n = vec3(n.x, n.y * cf - n.z * sf, n.y * sf + n.z * cf);
    p.y += 0.13 * down + 0.75 * max(0.0, sin(min(iB.y / 0.5, 1.0) * 3.14159265));
  }
#endif
  float c = cos(iA.w), s = sin(iA.w);
  p = vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c);
  n = vec3(n.x * c + n.z * s, n.y, -n.x * s + n.z * c);
  p += iA.xyz;
#if INST == 2
  // torcida encolhe para trás quando um carro passa perto
  for (int i = 0; i < 4; i++) {
    vec2 d = iA.xz - uCarA[i].xz;
    float r = length(d);
    p.xz += d / max(r, 0.1) * max(0.0, 3.1 - r) * 0.32 * (1.0 - down);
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
export const PAINT_FS = /* glsl */ `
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
    float ink = texture(uText, vec2(vT.x, (vT.y + 3.0 - vF.w) * 0.25)).a;
    alb = mix(vC, mix(vec3(0.94), vec3(0.02, 0.05, 0.02), step(0.4, dot(vC, vec3(0.3, 0.6, 0.1)))), ink); rough = 0.45; snowy = 0.0;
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
  } else if (k < 16.0 && k >= 10.0) {
    float h = fract(vI.z * 5.31);
    vec3 skin = mix(vec3(0.6, 0.37, 0.25), vec3(0.13, 0.065, 0.04), smoothstep(0.1, 0.95, fract(vI.z * 13.7)));
    if (k == 10.0 || k == 13.0) alb = mix(mix(vec3(0.05, 0.06, 0.09), hue(h) * vec3(0.62, 0.5, 0.6) + 0.02, step(0.3, fract(vI.z * 11.0))), vec3(0.7), step(0.9, fract(vI.z * 17.0)));
    else if (k == 11.0) alb = mix(vec3(0.03, 0.035, 0.05), vec3(0.12, 0.1, 0.085), fract(vI.z * 23.0));
    else if (k == 12.0) alb = hue(fract(vI.z * 9.7)) * vec3(0.7, 0.55, 0.6) + 0.03;
    else if (k == 15.0) alb = mix(vec3(0.018, 0.012, 0.01), vec3(0.16, 0.075, 0.03), step(0.7, fract(vI.z * 19.0)) * fract(vI.z * 37.0));
#if MAP == 3
    // calor do rio: bermuda colorida e boné em metade da turma
    if (k == 11.0) alb = mix(alb, hue(fract(vI.z * 41.0)) * vec3(0.5, 0.45, 0.55) + 0.05, step(0.35, fract(vI.z * 29.0)));
#endif
    rough = 0.85; snowy = 0.0;
    if (k == 14.0 || (k == 13.0 && vF.y > 1.5)) { alb = skin; ao = 1.0; rough = 0.6; }
  } else if (k == 16.0) {
    // lâmpada
    alb = vec3(0.75); emit = vC * (uGlow > 1.0 ? 7.0 : 0.0); rough = 0.2; snowy = 0.0; ao = 1.0;
  } else if (k == 17.0) {
    // guarda-sol: um gomo de cada cor
    vec3 a = vI.y < 0.16 ? vec3(0.8, 0.06, 0.03) : vI.y < 0.36 ? vec3(0.9, 0.55, 0.02) : vI.y < 0.54 ? vec3(0.02, 0.2, 0.62) : vI.y < 0.7 ? vec3(0.02, 0.42, 0.2) : vI.y < 0.85 ? vec3(0.85, 0.22, 0.02) : vec3(0.6, 0.03, 0.28);
    alb = mix(a, vI.y > 0.62 ? vec3(0.86, 0.6, 0.05) : vec3(0.88), step(0.5, fract(vT.x * 4.0))) * mix(0.8, 1.0, vT.y);
    thin = 0.55; rough = 0.75; snowy = 0.0;
  } else if (k == 18.0) {
    alb = vC; rough = 0.08; f0 = 0.07; snowy = 0.0;
  } else if (k == 19.0) {
    // peça pintada com a cor da cópia
    alb = mix(vC, vI.y < 0.5 ? vec3(0.82, 0.24, 0.02) : vec3(0.02, 0.16, 0.5), 0.92); rough = 0.35; snowy = 0.0;
  }
  float dn = FXV(FX_RUIDO), sss = 0.0;
#if MAP == 0
  float cap = smoothstep(0.42, 0.62, N0.y * snowy + (n1 - 0.5) * 0.5) * step(0.05, snowy);
  alb = mix(alb, vec3(0.85, 0.88, 0.93), cap * dn); rough = mix(rough, 0.6, cap); sss = cap;
#elif MAP == 1
  alb *= 1.0 - 0.3 * uWet * dn; rough = mix(rough, rough * 0.5, uWet);
#elif MAP == 2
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

export function textAtlas() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const x = c.getContext('2d');
  x.fillStyle = '#fff';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.font = '800 104px "Archivo", "Arial Black", "Helvetica Neue", Arial, sans-serif';
  x.letterSpacing = '6px';
  // um letreiro por linha: a semente da peça escolhe qual
  ['largada', 'chegada', 'rali bravo', 'mega rampa'].forEach((text, i) => x.fillText(text, 512, 66 + i * 128));
  const t = new THREE.CanvasTexture(c);
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = 4;
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

export const LIME = [0.2, 0.64, 0.035];
export const INK = [0.012, 0.016, 0.02];
export const SNOW = [0.9, 0.9, 0.88];

export function arch(kit, a) {
  kit.at(a.x, a.y, a.z, a.th);
  const W = a.w + 1.25;
  const H = 5.5;
  const end = a.kind === 'chegada';
  const mega = a.kind === 'mega';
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
  pts.forEach((p, i) => colors.push(Math.floor(i / 3) % 2 ? (end ? INK : mega ? [0.86, 0.25, 0.01] : LIME) : SNOW));
  kit.tube(pts, 0.46, 14, null, K.LISO, { colors });
  kit.box([0, H - 1.02, 0], [W - 1.15, 0.52, 0.06], end ? INK : mega ? [0.09, 0.022, 0.004] : [0.018, 0.09, 0.024], K.TEXTO, { faces: K.LISO, seed: end ? 1 : mega ? 3 : 0 });
  if (end) kit.box([0, H - 1.72, 0], [W - 1.15, 0.17, 0.055], SNOW, K.XADREZ, { faces: K.LISO, seed: 28 });
}

export function banner(kit, q, col, seed) {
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

export function house(kit, h, mapId) {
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

/** uma pessoa da torcida. `far` = de longe, com um quarto da malha; `summer` = de bermuda, camiseta e boné. */
export function person({ far = false, summer = false } = {}) {
  const k = new Kit();
  const n = (fine, plain) => (far ? plain : fine);
  const thin = (pts) => (far && pts.length > 2 ? [pts[0], pts[pts.length - 1]] : pts);
  const skin = [0.5, 0.3, 0.2];
  for (const s of [-1, 1]) {
    if (summer) {
      k.tube([[s * 0.1, 0, 0.02], [s * 0.1, 0.48, 0.015]], [0.045, 0.062], n(7, 4), skin, K.PELE, { ao: 0.85 });
      k.tube([[s * 0.1, 0.44, 0.015], [s * 0.088, 0.88, 0]], [0.1, 0.1], n(7, 4), INK, K.CALCA, { ao: 0.85 });
    } else k.tube(thin([[s * 0.1, 0, 0.02], [s * 0.1, 0.42, 0.015], [s * 0.085, 0.86, 0]]), far ? [0.062, 0.095] : [0.062, 0.07, 0.095], n(7, 4), INK, K.CALCA, { ao: 0.8 });
    if (!far) k.box([s * 0.1, 0.045, 0.06], [0.055, 0.05, 0.13], [0.03, 0.025, 0.02], K.LISO);
    k.tube(thin([[s * 0.2, 1.36, 0], [s * 0.22, 1.6, 0.03], [s * 0.23, 1.82, 0.05]]), far ? [0.06, 0.042] : [0.062, 0.052, 0.045], n(6, 3), INK, K.BRACO, { sway: 1, seed: s, ao: summer ? 2 : 1 });
    if (summer && !far) k.tube([[s * 0.2, 1.33, 0], [s * 0.215, 1.52, 0.022]], [0.078, 0.07], 6, INK, K.BRACO, { sway: 1, seed: s });
    else if (!far) k.tube([[s * 0.23, 1.8, 0.05], [s * 0.232, 1.92, 0.055]], [0.045, 0.03], 6, INK, K.BRACO, { sway: 1, seed: s, ao: 2 });
  }
  const trunk = [[0, 0.8, 0], [0, 0.98, 0], [0, 1.24, 0], [0, 1.4, 0], [0, 1.47, 0]];
  if (far) k.tube([trunk[0], trunk[2], trunk[4]], [0.17, 0.21, 0.08], 5, INK, K.CASACO);
  else k.tube(trunk, [0.17, 0.185, 0.21, 0.185, 0.08], 10, INK, K.CASACO);
  if (!far) k.tube([[0, 1.44, 0], [0, 1.54, 0.01]], [0.055, 0.055], 6, skin, K.PELE);
  const ball = far ? { rows: 3, sides: 5 } : {};
  k.ball([0, 1.62, 0.01], 0.108, skin, K.PELE, { squash: 1.15, ...ball });
  k.ball([0, 1.65, -0.012], 0.12, INK, summer ? K.CABELO : K.GORRO, { half: true, squash: 1.0, ...ball, rows: far ? 1 : 7 });
  if (summer && !far) k.box([0, 1.665, 0.13], [0.075, 0.008, 0.06], INK, K.GORRO);
  return k.geometry();
}

export function signGeo() {
  const k = new Kit();
  k.box([0, 0.98, 0], [0.62, 0.33, 0.018], [0.6, 0.6, 0.6], K.SETA, { faces: K.LISO });
  for (const s of [-1, 1]) k.box([s * 0.42, 0.38, 0.04], [0.028, 0.62, 0.02], [0.24, 0.17, 0.1], K.LISO);
  return k.geometry();
}
