/**
 * céu hdr fabricado na hora (técnica 4 do vídeo).
 * o céu inteiro vira uma textura de alto alcance, e é ela que ilumina o mundo: a cor da sombra,
 * o reflexo na lataria e a névoa saem todos daqui.
 */
import * as THREE from '../../vendor/three-0.187.0.min.js';
import { BASE, SKY } from './glsl.js';
import { fsMat } from './textures.js';

/**
 * um céu por percurso. `sun` = [lado em relação à largada (+ esquerda), altura], em graus.
 * cores em luz linear. `fog` = [densidade, queda por metro de altura, máximo, neblina uniforme, brilho perto do sol].
 */
export const SKIES = {
  dourado: {
    sun: [10, 14.5], sunCol: [7.6, 4.6, 2.35], zenith: [0.25, 0.235, 0.31], horizon: [1.06, 0.78, 0.55], anti: [0.52, 0.45, 0.55], fall: 2.4, fill: 0.74,
    glow: [0.8, 0.5], cloud: [0.62, 0.85, 0.6, 3.0], cloudLit: [0.92, 0.7, 0.55], cloudDark: [0.25, 0.21, 0.26],
    fog: [0.0014, 0.05, 0.88, 0.00005, 0.5], exposure: 0.7, disc: 26, head: 0.35, shafts: 0.6, wind: 0.6,
    grade: { shadow: [0.88, 0.9, 1.26], light: [1.05, 0.98, 0.91], sat: 1.05, contrast: 1.15 },
  },
  rosado: {
    sun: [-9, 8.5], sunCol: [7.8, 3.8, 2.0], zenith: [0.19, 0.205, 0.37], horizon: [1.2, 0.68, 0.53], anti: [0.47, 0.37, 0.56], fall: 2.4, fill: 0.82,
    glow: [1.0, 0.55], cloud: [0.52, 0.8, 0.55, 2.4], cloudLit: [1.5, 0.8, 0.64], cloudDark: [0.23, 0.195, 0.32],
    fog: [0.0017, 0.05, 0.93, 0.0001, 0.55], exposure: 0.72, disc: 20, head: 0.4, shafts: 0.8, wind: 0.4,
    grade: { shadow: [0.88, 0.93, 1.2], light: [1.03, 0.99, 0.94], sat: 1.02, contrast: 1.14 },
  },
  aurora: {
    sun: [14, 22], sunCol: [0.3, 0.42, 0.66], zenith: [0.012, 0.022, 0.05], horizon: [0.05, 0.085, 0.13], anti: [0.03, 0.05, 0.09], fall: 3.2,
    glow: [0.12, 0.1], cloud: [0.25, 0.5, 0.7, 1.4], cloudLit: [0.1, 0.13, 0.19], cloudDark: [0.02, 0.03, 0.05],
    fog: [0.0011, 0.02, 0.9, 0.0002, 0.1], exposure: 2.7, disc: 9, moon: 1, stars: 1, aurora: 1, head: 1, shafts: 0.5, wind: 0.5, night: 1,
    grade: { shadow: [0.86, 0.98, 1.2], light: [1.03, 1.0, 0.96], sat: 1.08, contrast: 1.05 },
  },
  neblina: {
    sun: [12, 19], sunCol: [4.6, 3.7, 2.55], zenith: [0.62, 0.7, 0.76], horizon: [1.25, 1.18, 1.0], anti: [0.68, 0.76, 0.76], fall: 1.7,
    glow: [1.4, 0.9], cloud: [0.75, 0.35, 0.8, 1.2], cloudLit: [1.4, 1.3, 1.12], cloudDark: [0.72, 0.77, 0.8],
    fog: [0.0072, 0.03, 0.965, 0.0017, 0.5], exposure: 0.95, disc: 10, head: 0.5, shafts: 1.5, wind: 0.25, wet: 0.2,
    grade: { shadow: [0.94, 1.02, 1.06], light: [1.05, 1.02, 0.92], sat: 1.05, contrast: 1.08 },
  },
  limpo: {
    sun: [-38, 34], sunCol: [5.6, 4.9, 3.9], zenith: [0.13, 0.27, 0.62], horizon: [0.75, 0.92, 1.1], anti: [0.5, 0.7, 0.95], fall: 3.4,
    glow: [0.55, 0.4], cloud: [0.5, 0.85, 0.75, 1.0], cloudLit: [2.1, 2.0, 1.86], cloudDark: [0.46, 0.53, 0.64],
    fog: [0.0021, 0.022, 0.95, 0.0004, 0.32], exposure: 0.9, disc: 22, head: 0.15, shafts: 0.9, wind: 0.4, wet: 0.35,
    grade: { shadow: [0.94, 1.0, 1.1], light: [1.04, 1.01, 0.94], sat: 1.12, contrast: 1.07 },
  },
  temporal: {
    sun: [30, 42], sunCol: [0.42, 0.47, 0.52], zenith: [0.13, 0.155, 0.18], horizon: [0.42, 0.47, 0.5], anti: [0.3, 0.345, 0.375], fall: 2.2,
    glow: [0.15, 0.3], cloud: [0.95, 0.95, 0.75, 1.5], cloudLit: [0.5, 0.55, 0.58], cloudDark: [0.085, 0.1, 0.12],
    fog: [0.0056, 0.012, 0.96, 0.0016, 0.04], exposure: 1.75, disc: 0, head: 1, shafts: 0.15, wind: 1.6, rain: 1, wet: 1, night: 0.6,
    grade: { shadow: [0.93, 1.02, 1.08], light: [1.0, 1.02, 1.0], sat: 0.98, contrast: 1.1 },
  },
  tarde: {
    sun: [-30, 29], sunCol: [6.6, 5.1, 3.5], zenith: [0.13, 0.27, 0.58], horizon: [1.05, 0.95, 0.83], anti: [0.64, 0.73, 0.88], fall: 3.1,
    glow: [0.7, 0.45], cloud: [0.36, 0.8, 0.8, 1.1], cloudLit: [2.2, 2.0, 1.75], cloudDark: [0.62, 0.57, 0.62],
    fog: [0.0014, 0.012, 0.95, 0.00045, 0.4], exposure: 0.84, disc: 24, head: 0, shafts: 0.6, wind: 0.8,
    grade: { shadow: [0.95, 0.98, 1.12], light: [1.05, 1.0, 0.92], sat: 1.09, contrast: 1.08 },
  },
  poente: {
    sun: [-8, 10], sunCol: [8.4, 4.2, 1.9], zenith: [0.16, 0.19, 0.36], horizon: [1.35, 0.74, 0.44], anti: [0.42, 0.36, 0.5], fall: 2.4, fill: 0.95,
    glow: [1.15, 0.6], cloud: [0.48, 0.85, 0.55, 2.6], cloudLit: [1.7, 0.84, 0.5], cloudDark: [0.23, 0.19, 0.28],
    fog: [0.0013, 0.03, 0.9, 0.00016, 0.5], exposure: 1.02, disc: 18, head: 0.5, shafts: 0.95, wind: 0.7,
    grade: { shadow: [0.88, 0.94, 1.24], light: [1.04, 1.0, 0.93], sat: 1.0, contrast: 1.12 },
  },
  luar: {
    sun: [12, 25], sunCol: [0.5, 0.62, 0.86], zenith: [0.014, 0.024, 0.056], horizon: [0.085, 0.12, 0.18], anti: [0.04, 0.062, 0.11], fall: 3.0,
    glow: [0.2, 0.14], cloud: [0.42, 0.55, 0.65, 1.8], cloudLit: [0.26, 0.31, 0.42], cloudDark: [0.03, 0.04, 0.065],
    fog: [0.0009, 0.016, 0.9, 0.0002, 0.16], exposure: 2.3, disc: 13, moon: 1, stars: 1, head: 1, shafts: 0.45, wind: 0.5, night: 1,
    grade: { shadow: [0.88, 0.97, 1.2], light: [1.02, 1.0, 0.98], sat: 1.06, contrast: 1.06 },
  },
  nevasca: {
    sun: [24, 27], sunCol: [0.95, 1.0, 1.08], zenith: [0.44, 0.5, 0.58], horizon: [0.78, 0.84, 0.91], anti: [0.58, 0.65, 0.74], fall: 1.8,
    glow: [0.2, 0.3], cloud: [0.9, 0.5, 0.8, 1.6], cloudLit: [0.82, 0.88, 0.95], cloudDark: [0.4, 0.46, 0.54],
    fog: [0, 0.01, 1, 0.0105, 0.05], exposure: 0.98, disc: 0, head: 0.8, shafts: 0.2, wind: 1.9, gale: 1,
    grade: { shadow: [0.92, 0.99, 1.13], light: [1.0, 1.0, 1.01], sat: 0.98, contrast: 1.12 },
  },
  alvorada: {
    sun: [-58, 6.5], sunCol: [8.2, 3.9, 1.85], zenith: [0.15, 0.23, 0.48], horizon: [1.3, 0.76, 0.5], anti: [0.47, 0.42, 0.64], fall: 2.6, fill: 0.9,
    glow: [1.1, 0.6], cloud: [0.3, 0.7, 0.55, 3.4], cloudLit: [1.5, 0.84, 0.64], cloudDark: [0.25, 0.21, 0.35],
    fog: [0.0135, 0.058, 0.985, 0.00004, 0.5], exposure: 0.78, disc: 20, head: 0.3, shafts: 0.9, wind: 0.5,
    grade: { shadow: [0.88, 0.95, 1.22], light: [1.04, 0.99, 0.93], sat: 1.04, contrast: 1.12 },
  },
  manha: {
    sun: [-44, 20], sunCol: [6.6, 4.7, 2.7], zenith: [0.16, 0.3, 0.56], horizon: [1.12, 0.97, 0.76], anti: [0.54, 0.68, 0.8], fall: 2.9,
    glow: [0.95, 0.6], cloud: [0.4, 0.7, 0.75, 1.3], cloudLit: [1.9, 1.62, 1.3], cloudDark: [0.5, 0.52, 0.58],
    fog: [0.0042, 0.04, 0.95, 0.0005, 0.55], exposure: 0.86, disc: 20, head: 0.15, shafts: 1.3, wind: 0.35, wet: 0.3,
    grade: { shadow: [0.93, 1.0, 1.09], light: [1.05, 1.01, 0.92], sat: 1.1, contrast: 1.09 },
  },
  vagalumes: {
    sun: [22, 36], sunCol: [0.4, 0.55, 0.72], zenith: [0.016, 0.03, 0.058], horizon: [0.062, 0.105, 0.14], anti: [0.04, 0.072, 0.102], fall: 3,
    glow: [0.16, 0.12], cloud: [0.3, 0.5, 0.65, 1.5], cloudLit: [0.15, 0.19, 0.26], cloudDark: [0.02, 0.03, 0.045],
    fog: [0.0026, 0.03, 0.93, 0.0006, 0.12], exposure: 2.6, disc: 12, moon: 1, stars: 1, head: 1, shafts: 0.6, wind: 0.25, wet: 0.35, night: 1,
    grade: { shadow: [0.88, 1.0, 1.12], light: [1.03, 1.01, 0.95], sat: 1.1, contrast: 1.05 },
  },
  vendaval: {
    sun: [-24, 23], sunCol: [2.7, 1.65, 0.85], zenith: [0.44, 0.29, 0.165], horizon: [0.92, 0.58, 0.32], anti: [0.64, 0.41, 0.24], fall: 1.6,
    glow: [0.7, 0.45], cloud: [0.6, 0.4, 0.6, 2.2], cloudLit: [0.9, 0.59, 0.34], cloudDark: [0.38, 0.24, 0.14],
    fog: [0, 0.01, 1, 0.0088, 0.4], exposure: 1.0, disc: 6, head: 0.6, shafts: 0.4, wind: 1.9, gale: 1,
    grade: { shadow: [0.98, 0.97, 1.02], light: [1.03, 1.0, 0.95], sat: 1.02, contrast: 1.12 },
  },
  azul: {
    sun: [38, 27], sunCol: [5.6, 4.9, 4.0], zenith: [0.1, 0.22, 0.56], horizon: [0.72, 0.86, 1.02], anti: [0.42, 0.6, 0.9], fall: 3.2, fill: 0.8,
    glow: [0.5, 0.35], cloud: [0.4, 0.8, 0.7, 1.6], cloudLit: [1.7, 1.66, 1.6], cloudDark: [0.42, 0.5, 0.66],
    fog: [0.0011, 0.03, 0.9, 0.00006, 0.35], exposure: 0.62, disc: 24, head: 0, shafts: 0.5, wind: 0.5,
    grade: { shadow: [0.86, 0.95, 1.2], light: [1.04, 1.0, 0.95], sat: 1.08, contrast: 1.13 },
  },
  ouro: {
    sun: [-22, 17], sunCol: [7.4, 4.5, 2.2], zenith: [0.17, 0.27, 0.46], horizon: [1.15, 0.86, 0.56], anti: [0.5, 0.56, 0.62], fall: 2.7,
    glow: [1.0, 0.6], cloud: [0.42, 0.7, 0.7, 1.7], cloudLit: [1.8, 1.32, 0.9], cloudDark: [0.42, 0.4, 0.46],
    fog: [0.0034, 0.035, 0.95, 0.00045, 0.6], exposure: 0.88, disc: 20, head: 0.25, shafts: 1.2, wind: 0.4, wet: 0.35,
    grade: { shadow: [0.92, 0.99, 1.08], light: [1.06, 1.0, 0.9], sat: 1.1, contrast: 1.1 },
  },
  claro: {
    sun: [34, 24], sunCol: [6.4, 4.9, 3.3], zenith: [0.12, 0.26, 0.6], horizon: [0.98, 0.92, 0.84], anti: [0.56, 0.7, 0.92], fall: 3.2,
    glow: [0.7, 0.45], cloud: [0.28, 0.75, 0.85, 1.3], cloudLit: [2.1, 1.95, 1.75], cloudDark: [0.6, 0.6, 0.68],
    fog: [0.0011, 0.012, 0.94, 0.0003, 0.4], exposure: 0.84, disc: 24, head: 0, shafts: 0.5, wind: 0.7,
    grade: { shadow: [0.94, 0.98, 1.12], light: [1.05, 1.0, 0.93], sat: 1.1, contrast: 1.08 },
  },
  praia: {
    sun: [-52, 33], sunCol: [5.9, 5.0, 3.8], zenith: [0.09, 0.24, 0.62], horizon: [0.74, 0.92, 1.08], anti: [0.5, 0.72, 0.98], fall: 3.3, fill: 1.1,
    glow: [0.6, 0.4], cloud: [0.36, 0.85, 0.8, 1.1], cloudLit: [2.2, 2.1, 1.95], cloudDark: [0.56, 0.62, 0.72],
    fog: [0.0009, 0.012, 0.92, 0.00022, 0.35], exposure: 0.82, disc: 24, head: 0, shafts: 0.4, wind: 0.6,
    grade: { shadow: [0.92, 0.98, 1.12], light: [1.05, 1.01, 0.94], sat: 1.14, contrast: 1.08 },
  },
  entardecer: {
    sun: [24, 13], sunCol: [8.2, 4.4, 2.0], zenith: [0.16, 0.22, 0.44], horizon: [1.4, 0.84, 0.52], anti: [0.5, 0.44, 0.6], fall: 2.5, fill: 1.5,
    glow: [1.1, 0.6], cloud: [0.44, 0.8, 0.6, 2.2], cloudLit: [1.8, 1.0, 0.64], cloudDark: [0.3, 0.26, 0.38],
    fog: [0.0013, 0.02, 0.92, 0.0003, 0.55], exposure: 1.02, disc: 18, head: 0.45, shafts: 0.8, wind: 0.5,
    grade: { shadow: [0.9, 0.95, 1.2], light: [1.05, 1.0, 0.92], sat: 1.06, contrast: 1.1 },
  },
  virada: {
    sun: [-62, 31], sunCol: [0.34, 0.44, 0.66], zenith: [0.016, 0.022, 0.05], horizon: [0.12, 0.1, 0.13], anti: [0.075, 0.07, 0.1], fall: 2.6, fill: 1.2,
    glow: [0.14, 0.12], cloud: [0.34, 0.55, 0.65, 1.8], cloudLit: [0.17, 0.17, 0.23], cloudDark: [0.03, 0.03, 0.05],
    fog: [0.0008, 0.014, 0.9, 0.00025, 0.14], exposure: 2.1, disc: 13, moon: 1, stars: 0.6, head: 1, shafts: 0.3, wind: 0.5, wet: 0.25, night: 1, party: 1,
    grade: { shadow: [0.9, 0.96, 1.18], light: [1.04, 1.0, 0.95], sat: 1.12, contrast: 1.06 },
  },
};

/** o vento forte vem em rajadas: a neblina uniforme fica entre estas duas frações do valor do céu. */
export const GUST = [0.72, 1.75];

/** metros até onde se enxerga: com névoa que fecha de vez, o que está além disso nem precisa ser desenhado. */
const sight = ({ fog, gale }) => (gale ? Math.log(140) / (fog[3] * GUST[0]) : 9000);

const DOME_FS = /* glsl */ `
precision highp float; precision highp int;
in vec2 vUv; out vec4 o;
${BASE}
uniform vec3 uSun, uSunC, uZen, uHor, uAnti, uLit, uDark;
uniform float uFall, uStorm, uAurora, uSeed;
uniform vec2 uGlow;
uniform vec4 uCloud; // cobertura, densidade, escala, esticado
float vh(vec2 p) { return hash12(p + uSeed); }
float vn(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(vh(i), vh(i + vec2(1, 0)), f.x), mix(vh(i + vec2(0, 1)), vh(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.52;
  mat2 r = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 7; i++) { s += a * vn(p); p = r * p * 2.03 + 13.7; a *= 0.5; }
  return s;
}
float dens(vec2 p) {
  vec2 q = vec2(p.x / uCloud.w, p.y);
  vec2 w = vec2(fbm(q * 0.7 + 3.1), fbm(q * 0.7 + 8.4)) - 0.5;
  float n = fbm(q + w * 1.5);
  float edge = 1.0 - uCloud.x;
  return smoothstep(edge * 0.78 + 0.1, edge * 0.78 + 0.42, n);
}
void main() {
  float az = (vUv.x - 0.5) * TAU;
  float el = vUv.y * vUv.y * PI * 0.5;
  vec3 d = vec3(cos(el) * cos(az), sin(el), cos(el) * sin(az));
  float mu = dot(d, uSun);
  vec2 sh = normalize(uSun.xz);
  float side = 0.5 + 0.5 * dot(normalize(d.xz + 1e-5), sh);
  vec3 hor = mix(uAnti, uHor, pow(side, 1.6));
  float up = 1.0 - exp(-d.y * uFall);
  vec3 col = mix(hor, uZen, up);
  // brilho em volta do sol, mais forte perto do horizonte
  float m = max(mu, 0.0);
  vec3 sunTint = uSunC / max(max(uSunC.r, uSunC.g), uSunC.b);
  col += sunTint * uGlow.x * (0.55 * pow(m, 5.0) * (1.0 - up * 0.6) + 0.9 * pow(m, 40.0) + 1.6 * pow(m, 260.0));
  // nuvens numa camada alta
  vec2 p = d.xz / (d.y + 0.16);
  float ca = cos(0.6), sa = sin(0.6);
  p = mat2(ca, -sa, sa, ca) * p * uCloud.z * 1.6;
  float c = dens(p);
  if (c > 0.001) {
    vec2 toSun = normalize(mat2(ca, -sa, sa, ca) * sh) * 0.13;
    float occ = 0.0;
    for (int i = 1; i <= 5; i++) occ += dens(p + toSun * float(i)) * 0.2;
    float light = exp(-occ * 2.4 * uCloud.y);
    vec3 lit = mix(uDark, uLit, light);
    float thin = c * (1.0 - c) * 4.0;
    lit += sunTint * uGlow.x * (pow(m, 9.0) * thin * 1.5 + pow(m, 3.0) * light * 0.35);
    float a = c * uCloud.y * smoothstep(0.0, 0.14, d.y + 0.02);
    lit = mix(lit, hor, 0.55 * exp(-d.y * 7.0));
    col = mix(col, lit, sat(a * 1.15));
  }
  if (uStorm > 0.0) {
    // barriga pesada de tempestade
    float b = fbm(p * 0.6 + 40.0);
    col *= mix(1.0, 0.55 + 0.8 * b, uStorm * smoothstep(0.02, 0.3, d.y));
  }
  if (uAurora > 0.0) {
    // cortinas de aurora: faixas que serpenteiam e desbotam para cima
    // tudo dá um número inteiro de voltas em torno do horizonte: a cortina fecha sem emenda
    vec3 au = vec3(0.0);
    vec2 turn = vec2(cos(az), sin(az));
    for (int k = 0; k < 3; k++) {
      float fk = float(k);
      float wave = 0.24 + fk * 0.13 + 0.12 * sin(az * (1.0 + step(0.5, fk)) + fk * 3.7) + 0.05 * sin(az * (4.0 + fk) + 1.0 + fk * 7.8) + 0.025 * sin(az * (9.0 + fk * 3.0) + fk * 21.9);
      float t = (el - wave) / (0.34 + 0.1 * fk);
      float body = smoothstep(-0.02, 0.05, t) * exp(-max(t, 0.0) * 3.4);
      float rays = 0.55 + 0.45 * vn(turn * (26.0 + fk * 9.0) + 60.0 + fk * 7.0) * (0.6 + 0.4 * vn(turn * 90.0 + 200.0 + el * 2.0));
      float gate = smoothstep(0.25, 0.7, vn(turn * 1.1 + vec2(5.0 + fk * 5.0, 3.0 + fk)));
      vec3 tint = mix(vec3(0.10, 1.0, 0.42), vec3(0.55, 0.16, 0.85), sat(t * 1.5));
      au += tint * body * rays * gate * (0.34 - 0.07 * fk);
    }
    col += au * uAurora;
  }
  o = vec4(max(col, vec3(0.0)), 1.0);
}
`;

const PROBE_FS = /* glsl */ `
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uDome;
void main() {
  vec3 c = textureLod(uDome, vUv, 5.0).rgb;
  float m = clamp(max(max(c.r, c.g), c.b) / 16.0, 1.0 / 255.0, 1.0);
  m = ceil(m * 255.0) / 255.0;
  o = vec4(sqrt(clamp(c / (m * 16.0), 0.0, 1.0)), m);
}
`;

/** projeta o céu em 9 números por cor: é a luz ambiente que chega de cada direção. */
function harmonics(data, w, h, bounce) {
  const L = Array.from({ length: 9 }, () => [0, 0, 0]);
  const add = (x, y, z, weight, rgb) => {
    const Y = [0.282095, 0.488603 * y, 0.488603 * z, 0.488603 * x, 1.092548 * x * y, 1.092548 * y * z,
      0.315392 * (3 * z * z - 1), 1.092548 * x * z, 0.546274 * (x * x - y * y)];
    for (let k = 0; k < 9; k++) for (let c = 0; c < 3; c++) L[k][c] += rgb[c] * Y[k] * weight;
  };
  const zenithal = [0, 0, 0];
  for (let j = 0; j < h; j++) {
    const v0 = j / h;
    const v1 = (j + 1) / h;
    const e0 = (v0 * v0 * Math.PI) / 2;
    const e1 = (v1 * v1 * Math.PI) / 2;
    const el = (e0 + e1) / 2;
    const omega = ((Math.PI * 2) / w) * (Math.sin(e1) - Math.sin(e0));
    for (let i = 0; i < w; i++) {
      const az = ((i + 0.5) / w - 0.5) * Math.PI * 2;
      const o = (i + j * w) * 4;
      const m = (data[o + 3] / 255) * 16;
      const rgb = [0, 1, 2].map((c) => (data[o + c] / 255) ** 2 * m);
      add(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az), omega, rgb);
      for (let c = 0; c < 3; c++) zenithal[c] += (rgb[c] * Math.sin(el) * omega) / Math.PI;
    }
  }
  const ground = bounce(zenithal);
  const rings = 8;
  for (let j = 0; j < rings; j++) {
    const e0 = (-j / rings) * Math.PI * 0.5;
    const e1 = (-(j + 1) / rings) * Math.PI * 0.5;
    const el = (e0 + e1) / 2;
    const omega = ((Math.PI * 2) / 16) * (Math.sin(e0) - Math.sin(e1));
    for (let i = 0; i < 16; i++) {
      const az = (i / 16) * Math.PI * 2;
      add(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az), omega, ground);
    }
  }
  const K = [0.282095, 0.488603 * (2 / 3), 0.488603 * (2 / 3), 0.488603 * (2 / 3), 1.092548 / 4, 1.092548 / 4, 0.315392 / 4, 1.092548 / 4, 0.546274 / 4];
  return { sh: L.map((c, k) => new THREE.Vector3(c[0] * K[k], c[1] * K[k], c[2] * K[k])), ground, up: zenithal };
}

const v3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);

export class Sky {
  constructor(renderer, quad, size = 2048) {
    this.renderer = renderer;
    this.quad = quad;
    this.dome = new THREE.WebGLRenderTarget(size, size / 2, {
      type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
      wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping,
    });
    this.probe = new THREE.WebGLRenderTarget(64, 32, { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.mat = fsMat(DOME_FS, {
      uSun: { value: new THREE.Vector3() }, uSunC: { value: new THREE.Vector3() }, uZen: { value: new THREE.Vector3() },
      uHor: { value: new THREE.Vector3() }, uAnti: { value: new THREE.Vector3() }, uLit: { value: new THREE.Vector3() },
      uDark: { value: new THREE.Vector3() }, uFall: { value: 1 }, uStorm: { value: 0 }, uAurora: { value: 0 }, uSeed: { value: 0 },
      uGlow: { value: new THREE.Vector2() }, uCloud: { value: new THREE.Vector4() },
    });
    this.probeMat = fsMat(PROBE_FS, { uDome: { value: this.dome.texture } });
  }

  /** fabrica o céu do percurso e devolve toda a luz que sai dele. `albedo` = cor média do chão. */
  async build(vez, name, albedo, seed = 0) {
    const p = SKIES[name];
    const az = (p.sun[0] * Math.PI) / 180;
    const el = (p.sun[1] * Math.PI) / 180;
    const sun = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    const u = this.mat.uniforms;
    u.uSun.value.copy(sun);
    u.uSunC.value.copy(v3(p.sunCol));
    u.uZen.value.copy(v3(p.zenith));
    u.uHor.value.copy(v3(p.horizon));
    u.uAnti.value.copy(v3(p.anti));
    u.uLit.value.copy(v3(p.cloudLit));
    u.uDark.value.copy(v3(p.cloudDark));
    u.uFall.value = p.fall;
    u.uStorm.value = p.rain ?? 0;
    u.uAurora.value = p.aurora ?? 0;
    u.uSeed.value = seed * 0.37;
    u.uGlow.value.set(p.glow[0], p.glow[1]);
    u.uCloud.value.set(...p.cloud);
    await vez.pintar(this.quad, this.mat, this.dome);
    await vez.pintar(this.quad, this.probeMat, this.probe);
    // a placa já terminou: ler agora não faz a página esperar por ela
    const data = new Uint8Array(64 * 32 * 4);
    this.renderer.readRenderTargetPixels(this.probe, 0, 0, 64, 32, data);
    this.renderer.setRenderTarget(null);
    const light = harmonics(data, 64, 32, (up) => [0, 1, 2].map((c) => albedo[c] * (up[c] + p.sunCol[c] * sun.y * 0.55)));
    // `fill` baixa a luz ambiente sem mudar a cara do céu: sombra mais funda, sol mais marcado
    const fill = p.fill ?? 0.85;
    for (const c of light.sh) c.multiplyScalar(fill);
    return { preset: p, sun, sunCol: v3(p.sunCol), sh: light.sh, bounce: v3(light.ground).multiplyScalar(fill), up: v3(light.up), dome: this.dome.texture, sight: sight(p) };
  }
}

/** fundo: o céu de verdade, com sol ou lua, estrelas e a aurora ondulando. */
export const SKY_BG_VS = /* glsl */ `
uniform mat4 uInvVP;
out vec3 vDir;
out vec4 vCur;
void main() {
  vec4 a = uInvVP * vec4(position.xy, 1.0, 1.0);
  vDir = a.xyz / a.w - cameraPosition;
  vCur = vec4(position.xy, 1.0, 1.0);
  gl_Position = vec4(position.xy, 1.0, 1.0);
}
`;
export const SKY_BG_FS = /* glsl */ `
precision highp float; precision highp int;
layout(location = 0) out vec4 oCol;
layout(location = 1) out vec4 oAux;
in vec3 vDir; in vec4 vCur;
uniform mat4 uPrevVP;
${BASE}${SKY}
uniform vec3 uSunDir, uSunCol;
uniform vec4 uSkyFx; // disco, lua, estrelas, aurora
uniform float uTime, uFlash, uFlat;
uniform float uFxA[12]; uniform float uFxB[12]; uniform vec4 uWave;
float star(vec3 d) {
  vec3 q = d * 190.0;
  vec3 i = floor(q);
  float h = hash12(i.xy + i.z * 17.3);
  if (h < 0.984) return 0.0;
  vec3 o = vec3(hash12(i.yz), hash12(i.zx + 3.0), hash12(i.xy + 9.0)) * 0.6 + 0.2;
  float r = length(fract(q) - o);
  float tw = 0.7 + 0.3 * sin(uTime * (2.0 + h * 90.0) + h * 900.0);
  return smoothstep(0.22, 0.0, r) * (0.3 + 2.4 * fract(h * 711.0)) * tw;
}
void main() {
  vec3 d = normalize(vDir);
  float hdr = uWave.w < 0.0 ? uFxB[FX_CEU] : mix(uFxA[FX_CEU], uFxB[FX_CEU], smoothstep(0.0, 1.0, (uWave.w - 160.0) / 260.0));
  vec3 q = vec3(d.x, max(d.y, 0.0), d.z);
  if (uSkyFx.w > 0.0) {
    float az = atan(d.z, d.x);
    q.y = max(q.y + 0.014 * sin(az * 7.0 + uTime * 0.31) + 0.007 * sin(az * 19.0 - uTime * 0.53), 0.0);
  }
  vec3 c = skyTex(normalize(q), 0.0);
  float up = smoothstep(0.0, 0.05, d.y);
  float mu = dot(d, uSunDir);
  if (uSkyFx.z > 0.0) {
    float dark = smoothstep(0.35, 0.0, dot(c, vec3(0.6)));
    c += vec3(0.85, 0.92, 1.0) * star(d) * dark * up * uSkyFx.z * 0.5;
  }
  if (uSkyFx.x > 0.0) {
    if (uSkyFx.y > 0.5) {
      // lua com crateras
      vec3 side = normalize(cross(uSunDir, vec3(0.0, 1.0, 0.0)));
      vec3 upv = cross(side, uSunDir);
      vec2 m = vec2(dot(d, side), dot(d, upv)) / 0.026;
      float r = length(m);
      float disc = smoothstep(1.0, 0.94, r) * step(0.0, mu);
      float mare = 0.0;
      for (int i = 0; i < 6; i++) mare += smoothstep(0.5, 0.1, length(m - vec2(sin(float(i) * 2.4), cos(float(i) * 3.7)) * 0.55)) * 0.14;
      c = mix(c, vec3(1.0, 0.97, 0.9) * uSkyFx.x * (0.9 - mare) * sqrt(max(1.0 - r * r * 0.6, 0.05)), disc);
    } else {
      float disc = smoothstep(0.99972, 0.99990, mu);
      c += uSunCol / max(uSunCol.r, 0.01) * uSkyFx.x * disc * smoothstep(-0.01, 0.01, d.y);
    }
  }
  c += vec3(0.75, 0.82, 1.0) * uFlash * (0.4 + 0.6 * smoothstep(0.7, 0.0, d.y));
  oCol = vec4(mix(vec3(0.41, 0.6, 0.65) * uFlat, c, hdr), 0.0);
  vec4 prv = uPrevVP * vec4(cameraPosition + d * 6000.0, 1.0);
  vec2 v = clamp((vCur.xy - prv.xy / prv.w) * 0.5 / 0.2, -1.0, 1.0);
  oAux = vec4(0.5, 0.5, sign(v) * sqrt(abs(v)) * 0.5 + 0.5);
}
`;
