/**
 * copacabana desenhada: asfalto com faixas, calçadas, o calçadão, areia, mar, morros e os prédios.
 * tudo sai da mesma grade (u, v) das contas em ../cidade.js: o chão sabe onde fica cada faixa e cada poste sem guardar imagem.
 */
import * as THREE from '../../vendor/three-0.187.0.min.js';
import { POSTE } from '../bairro.js';
import { AGUA, AREIA, CIDADE, PONTAS, QUINA, contorno, meioFio, relevo } from '../cidade.js';
import { clamp, fbm2, noise2, ridge2, rng, smooth } from '../util.js';
import { BASE, HEAD, LIGHT, OUT, SKY, STILL_FS, VS_COMMON } from './glsl.js';
import { ROAD_L, ROAD_W, SIDE_M } from './textures.js';

const f1 = (x) => x.toFixed(4);
const { along, deep, lines, cols, road, walk, round, prom, bend, curb } = CIDADE;
const LAST = (lines - 1) * deep;
/** nível do mar e até onde a cidade é plana. */
const MAR = -1.5;
const FIM = LAST + 34;

const GRID = /* glsl */ `
const float ALONG = ${f1(along)}, DEEP = ${f1(deep)}, BEND = ${f1(bend)}, ROAD = ${f1(road)};
float lineOf(float v) { return clamp(floor(v / DEEP + 0.5), 0.0, ${f1(lines - 1)}) * DEEP; }
/** metros até o meio da travessa e até o meio da paralela mais próximas. */
vec2 axes(vec2 q) { return vec2((q.x - floor(q.x / ALONG + 0.5) * ALONG) * (1.0 + q.y / BEND), q.y - lineOf(q.y)); }
/** metros do meio-fio para dentro da calçada; a mesma conta de cidade.js. */
float kerb(vec2 q) {
  if (q.y < 0.0) return -q.y - ROAD;
  vec2 k = abs(axes(q));
  if (q.y > ${f1(LAST)}) return k.y - ROAD;
  vec2 p = k - ROAD - ${f1(round)};
  return p.x < 0.0 && p.y < 0.0 ? ${f1(round)} - length(p) : min(k.x, k.y) - ROAD;
}
`;

/** luz do sol na cidade: longe demais para o mapa de sombra, quem tapa é a parede do outro lado da rua. */
const SUNNY = /* glsl */ `
#ifndef CITY_U
#define CITY_U
uniform vec4 uCity;
#endif
float street(vec2 q, float y) {
  float a = uCity.z * (q.x - uCity.w) / BEND, c = cos(a), s = sin(a);
  vec2 h = vec2(uSunDir.x * uCity.z, uSunDir.z);
  float su = uCity.z * (h.y * c - h.x * s), sv = h.x * c + h.y * s;
  vec2 k = axes(q);
  float wall = ROAD + ${f1(walk)}, up = uSunDir.y;
  if (abs(k.y) < wall + 0.6 && !(q.y < ROAD + 9.0 && sv < 0.0)) {
    float t = (wall - k.y * sign(sv)) / max(abs(sv), 0.01);
    float side = abs(k.x + su * t);
    return max(smoothstep(30.0, 42.0, y + up * t), 1.0 - smoothstep(wall - 2.0, wall + 2.0, side));
  }
  if (abs(k.x) < wall + 0.6) {
    float t = (wall - k.x * sign(su)) / max(abs(su), 0.01);
    return max(smoothstep(30.0, 42.0, y + up * t), 1.0 - smoothstep(wall - 2.0, wall + 2.0, abs(k.y + sv * t)));
  }
  return 1.0;
}
float citySun(vec3 P, vec3 N, vec2 q, float y) {
  float s = sunShadow(P, N, -0.3);
  vec2 f = abs((uShadowM1 * vec4(P, 1.0)).xy - 0.5);
  float far = smoothstep(0.41, 0.48, max(f.x, f.y));
  return far > 0.0 && dot(N, uSunDir) > 0.0 ? mix(s, street(q, y), far * FXV(FX_SOMBRAS)) : s;
}
`;

const CHAO_VS = /* glsl */ `
${VS_COMMON}
in vec2 aUV;
out vec3 vP; out vec3 vN; out vec2 vQ;
#ifdef FITA
in vec4 aMix; // lombada, poça, areia, 0
out vec4 vMix;
#endif
void main() {
  vP = position; vN = normal; vQ = aUV;
#ifdef FITA
  vMix = aMix;
#endif
  place(position, position);
}
`;

const CHAO_HEAD = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2DShadow;
${BASE}${SKY}${LIGHT}${HEAD}${OUT}${GRID}${SUNNY}
in vec3 vP; in vec3 vN; in vec2 vQ;
uniform sampler2D uSide, uSideN, uRoad, uRoadN, uTrail;
uniform vec4 uTrailC, uCarA[4], uFoot, uNeon;
uniform float uWet;
vec2 slope(vec4 n) { return (n.rg * 2.0 - 1.0) * 1.6; }
float aa(float d, float w) { return 1.0 - smoothstep(-w, w, d); }
/** sombra de contato embaixo de cada carro, e a luz colorida do carro do jogador. */
float gNeon = 0.0;
float under(vec3 P) {
  float k = 1.0;
  for (int i = 0; i < 4; i++) {
    vec3 q = P - uCarA[i].xyz;
    if (dot(q, q) < 16.0) {
      float sn = sin(uCarA[i].w), cs = cos(uCarA[i].w);
      vec2 l = vec2(q.x * cs - q.z * sn, q.x * sn + q.z * cs);
      vec2 b = abs(l) - uFoot.xy;
      float o = length(max(b, 0.0)) + min(max(b.x, b.y), 0.0);
      k = min(k, mix(1.0, 0.2 + 0.8 * smoothstep(-uFoot.z, uFoot.w, o), exp(-max(-q.y, 0.0) * 2.0)));
      if (i == 0) gNeon = uNeon.a * exp(-max(o, 0.0) * 2.6 - max(-q.y, 0.0) * 1.2);
    }
  }
  return k;
}
/** quanto de borracha ficou marcada ali. */
float skid(vec3 P) {
  vec2 tc = P.xz - uTrailC.xy;
  float tw = 1.0 - smoothstep(uTrailC.w - 4.0, uTrailC.w, max(abs(tc.x), abs(tc.y)));
  return tw > 0.0 ? textureLod(uTrail, P.xz * uTrailC.z, 0.0).r * tw : 0.0;
}
`;

/** asfalto: remendo, faixa, travessia de pedestre, sarjeta, lombada, poça e areia trazida pelo vento. */
const RUA_FS = /* glsl */ `
${CHAO_HEAD}
#ifdef FITA
in vec4 vMix;
#endif
void main() {
  fxBegin(vP);
  vec3 toEye = cameraPosition - vP;
  float dist = length(toEye);
  vec3 V = toEye / dist, N0 = normalize(vN);
  float fA = FXV(FX_RUIDO), fN = FXV(FX_NORMAIS);
  vec2 k = axes(vQ);
  vec2 far = abs(k);
  // de que rua é este pedaço: da travessa ou da paralela
  bool cross = far.x < far.y;
  float run = cross ? vQ.y : vQ.x, d = cross ? k.x : k.y, node = cross ? far.y : far.x;
  float w = max(fwidth(vQ.x), fwidth(vQ.y));
  vec4 big = texture(uNoise, vP.xz / 83.0), mid = texture(uNoise, vP.xz / 11.0 + 0.3);
  // a textura cobre só o meio da rua: dali para fora ela volta espelhada
  vec2 tu = vec2(1.0 - abs(mod(d / ${f1(ROAD_W)} + 0.5, 2.0) - 1.0), run / ${f1(ROAD_L)});
  vec4 cr = texture(uRoad, tu), nr = texture(uRoadN, tu);
  vec3 alb = cr.rgb * cr.rgb * (0.82 + 0.36 * big.g);
  vec2 det = slope(nr);
  float rough = nr.b, ao = nr.a;
  float edge = kerb(vQ);
  // sarjeta clara junto do meio-fio, com sujeira
  float gutter = smoothstep(-0.46, -0.4, edge);
  alb = mix(alb, vec3(0.27, 0.265, 0.25) * (0.7 + 0.5 * mid.r), gutter);
  alb *= 1.0 - 0.45 * smoothstep(-0.5, 0.0, edge) * mid.g;
  // tinta no chão, gasta onde passa mais roda
  float ad = abs(d);
  float open = smoothstep(24.0, 24.4, node) * step(edge, 0.0);
  float yellow = aa(abs(ad - 0.13) - 0.05, w) * open;
  float dash = max(aa(abs(fract(run / 6.0) - 0.5) * 6.0 - 1.1, w), step(node, 40.0));
  float white = aa(abs(ad - 4.0) - 0.055, w) * open * dash;
  float zebra = aa(abs(node - 20.4) - 1.8, w) * mix(aa(abs(fract(d / 0.96) - 0.5) * 0.96 - 0.23, w), 0.48, smoothstep(0.25, 0.6, w)) * step(ad, 8.4);
  float hold = aa(abs(node - 23.7) - 0.2, w) * step(0.0, (cross ? -1.0 : 1.0) * k.x * k.y) * smoothstep(0.2, 0.3, ad);
  white = max(white, max(zebra, hold));
  float worn = smoothstep(0.18, 0.5, mid.r * 0.7 + cr.r * 0.6 + 0.1 * big.r) * (0.72 + 0.28 * mid.b);
  alb = mix(alb, vec3(0.74, 0.74, 0.71), white * worn);
  alb = mix(alb, vec3(0.76, 0.47, 0.04), yellow * worn);
  rough = mix(rough, 0.55, max(white, yellow) * worn);
  det *= 1.0 - 0.4 * max(white, yellow);
  // tampa de bueiro
  vec2 lid = vec2(fract(run / 26.0) * 26.0 - 7.0, d - 1.9);
  float iron = aa(length(lid) - 0.33, w) * step(26.0, node);
  if (iron > 0.0) {
    float rib = step(0.5, fract(lid.x * 9.0)) * step(0.5, fract(lid.y * 9.0));
    alb = mix(alb, mix(vec3(0.05), vec3(0.13, 0.125, 0.12), rib) * aa(0.0, 1.0) * 1.4, iron);
    rough = mix(rough, 0.42, iron);
  }
  float wet = 0.0, sand = 0.0;
#ifdef FITA
  if (vMix.x > 0.02) {
    float hump = smoothstep(0.04, 0.12, vMix.x);
    float bar = aa(abs(fract((d + run * 0.0) / 1.1) - 0.5) * 1.1 - 0.275, w);
    alb = mix(alb, mix(vec3(0.055), vec3(0.78, 0.5, 0.03), bar) * (0.75 + 0.35 * mid.r), hump * (0.75 + 0.25 * mid.b));
  }
  wet = smoothstep(0.36, 0.46, vMix.y + (mid.g - 0.5) * 0.75 + (mid.r - 0.5) * 0.4);
  if (vMix.z > 0.01) {
    sand = smoothstep(0.3, 0.55, vMix.z + (mid.g - 0.5) * 0.6);
    alb = mix(alb, vec3(0.66, 0.53, 0.37) * (0.86 + 0.28 * mid.g), sand);
    rough = mix(rough, 0.95, sand);
    det = mix(det, det * 0.3 + (mid.rg - 0.5) * 0.4, sand);
  }
#endif
  // chão ainda úmido: escurece e brilha em manchas
  float damp_ = uWet * smoothstep(0.35, 0.7, big.r * 0.6 + mid.g * 0.5) * (1.0 - sand);
  alb *= 1.0 - 0.4 * damp_;
  rough = mix(rough, 0.16, damp_ * 0.9);
  det *= 1.0 - 0.6 * damp_;
  float f0 = 0.04;
  if (wet > 0.0) {
    alb = mix(alb, alb * 0.4, wet);
    det = mix(det, (texture(uNoise, vP.xz * 0.4 + uTime * 0.02).rg - 0.5) * 0.03, wet);
    rough = mix(rough, 0.03, wet);
    f0 = mix(f0, 0.025, wet);
    ao = mix(ao, 1.0, wet);
  }
  float t0 = skid(vP) * (1.0 - wet);
  alb = mix(alb, alb * 0.36, t0 * 0.85 * (1.0 - sand));
  alb = mix(vec3(0.23, 0.24, 0.27) + white * 0.5 + yellow * vec3(0.5, 0.3, 0.0), alb, fA);
  vec2 g = cross ? vec2(det.x, det.y) : vec2(det.y, det.x);
  vec3 n = normalize(vec3(N0.x - g.x * fN, N0.y, N0.z - g.y * fN));
  ao *= under(vP);
  Surf sf = Surf(alb, rough, 0.0, n, ao, 0.0, vec3(1.0), f0, 0.0);
  vec3 col = shade(sf, vP, V, citySun(vP, N0, vQ, 0.0));
#ifdef HEADS
  col += headlights(vP, n, V, alb, rough) * uHeadOn;
#endif
  col += uNeon.rgb * gNeon * (alb * 0.9 + 0.1);
  emitPixel(col, gFrac, n, vP);
}
`;

/** calçada, calçadão de ondas, meio-fio e areia. */
const CALCADA_FS = /* glsl */ `
${CHAO_HEAD}
void main() {
  fxBegin(vP);
  vec3 toEye = cameraPosition - vP;
  float dist = length(toEye);
  vec3 V = toEye / dist, N0 = normalize(vN);
  float fA = FXV(FX_RUIDO), fN = FXV(FX_NORMAIS);
  vec4 big = texture(uNoise, vP.xz / 71.0), mid = texture(uNoise, vP.xz / 9.0 + 0.3);
  float w = max(fwidth(vQ.x), fwidth(vQ.y));
  float out_ = -vQ.y - ${f1(AREIA)};
  vec3 alb, flatC;
  vec2 det = vec2(0.0);
  float rough = 0.7, ao = 1.0, f0 = 0.04, sss = 0.0;
  if (out_ > -0.02 || (out_ > -0.3 && N0.y < 0.5)) {
    // areia: pegada, marola seca e a faixa molhada que a onda alcança
    vec4 a = texture(uNoise, vP.xz / 2.7), b = texture(uNoise, vP.xz / 0.83 + 0.4);
    float e = 0.02;
    float ax = texture(uNoise, (vP.xz + vec2(0.35, 0.0)) / 2.7).b - a.b, az = texture(uNoise, (vP.xz + vec2(0.0, 0.35)) / 2.7).b - a.b;
    float near = 1.0 - smoothstep(20.0, 90.0, dist);
    det = vec2(ax, az) * 1.1 * near + (b.rg - 0.5) * 0.5 * near;
    alb = mix(vec3(0.6, 0.47, 0.32), vec3(0.75, 0.62, 0.45), big.g * 0.6 + a.r * 0.4) * (0.9 + 0.2 * b.g);
    rough = 0.93;
    float lick = 3.4 * sin(uTime * 0.42 + sin(vQ.x * 0.021) * 2.6) + 1.6 * sin(vQ.x * 0.055 + uTime * 0.2);
    float shore = ${f1(AGUA - AREIA)} - out_ - 5.0 - lick; // metros até a língua d'água
    float wet = 1.0 - smoothstep(0.0, 9.0, shore + (mid.r - 0.5) * 3.0);
    alb = mix(alb, alb * vec3(0.46, 0.45, 0.46), wet);
    rough = mix(rough, 0.13, wet * wet);
    det *= 1.0 - 0.9 * wet;
    float thin = 1.0 - smoothstep(0.0, 0.8, shore + (mid.g - 0.5) * 2.4);
    float lace = smoothstep(0.34, 0.62, texture(uNoise, vP.xz / 3.1 + vec2(uTime * 0.012, 0.0)).b + 0.5 * exp(-abs(shore + 0.6) * 1.3) - 0.12);
    alb = mix(alb, mix(vec3(0.2, 0.3, 0.29), vec3(0.88, 0.92, 0.92), lace), thin * 0.92);
    rough = mix(rough, mix(0.05, 0.6, lace), thin);
    flatC = mix(vec3(0.95, 0.83, 0.56), vec3(0.5, 0.78, 0.82), thin);
    sss = 0.2 * (1.0 - wet);
  } else {
    float edge = kerb(vQ);
    vec4 cs = texture(uSide, vP.xz / ${f1(SIDE_M)}), ns = texture(uSideN, vP.xz / ${f1(SIDE_M)});
    vec3 stone = cs.rgb * cs.rgb;
    float jag = (cs.a - 0.5) * 0.05;
    float ink = 0.0;
    vec3 white = stone;
    if (vQ.y < 0.0) {
      // as ondas: faixas pretas e brancas que sobem e descem juntas ao longo da praia
      float f = (edge + jag + 0.62 * sin(vQ.x * TAU / 4.7)) / 2.32;
      float band = abs(fract(f) - 0.5) * 2.32;
      ink = mix(aa(band - 0.58, max(w * 0.7, 0.012)), 0.5, smoothstep(0.5, 1.5, w));
    } else {
      // calçada dos prédios: barra preta nas beiras e um losango a cada passo
      vec2 k = axes(vQ);
      bool side = abs(abs(k.x) - 8.0 - edge) < 0.02;
      float run = side ? vQ.y : vQ.x;
      float line = min(abs(edge - 0.85), abs(edge - 3.35));
      vec2 q = vec2(abs(fract(run / 2.4) - 0.5) * 2.4, abs(edge - 2.1));
      float gem = min(abs(q.x + q.y - 0.62) - 0.12, q.x + q.y - 0.16);
      ink = max(aa(line + jag - 0.09, max(w, 0.01)), aa(gem + jag, max(w, 0.01))) * (1.0 - smoothstep(0.4, 1.1, w));
    }
    alb = mix(white * (0.86 + 0.24 * big.g), stone * vec3(0.075, 0.078, 0.085), ink);
    rough = mix(ns.b, 0.5, ink * 0.5);
    ao = ns.a;
    det = slope(ns) * 0.9;
    // chiclete, óleo e sombra de umidade
    alb *= 1.0 - 0.22 * smoothstep(0.45, 0.75, mid.r + big.b * 0.2);
    // guia de granito
    float stoneEdge = 1.0 - smoothstep(0.2, 0.23, edge);
    if (stoneEdge > 0.0 || N0.y < 0.5) {
      float joint = aa(abs(fract((vQ.x + vQ.y) / 1.1) - 0.5) * 1.1 - 0.54, 0.01);
      vec3 gr = mix(vec3(0.3, 0.29, 0.28), vec3(0.5, 0.48, 0.46), texture(uNoise, vP.xz * 1.9 + vP.y).g) * mix(0.6, 1.0, joint);
      float g = max(stoneEdge, step(N0.y, 0.5));
      alb = mix(alb, gr, g);
      rough = mix(rough, 0.7, g);
      det *= 1.0 - g;
    }
    float damp_ = uWet * smoothstep(0.35, 0.7, big.r * 0.6 + mid.g * 0.5);
    alb *= 1.0 - 0.32 * damp_;
    rough = mix(rough, 0.2, damp_ * 0.8);
    float t0 = skid(vP);
    alb = mix(alb, alb * 0.5, t0 * 0.7);
    flatC = mix(vec3(0.9, 0.9, 0.86), vec3(0.12), ink);
    if (edge > 11.0) ao *= 0.5;
  }
  alb = mix(flatC, alb, fA);
  vec3 n = N0.y > 0.5 ? normalize(vec3(N0.x - det.x * fN, N0.y, N0.z - det.y * fN)) : N0;
  ao *= under(vP);
  Surf sf = Surf(alb, rough, 0.0, n, ao, sss, vec3(1.0, 0.8, 0.6), f0, 0.0);
  vec3 col = shade(sf, vP, V, citySun(vP, N0, vQ, 0.0));
#ifdef HEADS
  col += headlights(vP, n, V, alb, rough) * uHeadOn;
#endif
  col += uNeon.rgb * gNeon * (alb * 0.9 + 0.1);
  emitPixel(col, gFrac, n, vP);
}
`;

const MAR_FS = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2DShadow;
${BASE}${SKY}${LIGHT}${HEAD}${OUT}
in vec3 vP; in vec3 vN; in vec2 vQ; // metros ao longo da praia e metros da linha d'água para fora
uniform vec4 uParty; // brilho dos fogos na água
void main() {
  fxBegin(vP);
  vec3 toEye = cameraPosition - vP;
  float dist = length(toEye);
  vec3 V = toEye / dist;
  float t = uTime, fN = FXV(FX_NORMAIS);
  vec2 a = texture(uNoise, vP.xz / 23.0 + vec2(t * 0.011, t * 0.017)).rg - 0.5;
  vec2 b = texture(uNoise, vP.xz / 61.0 - vec2(t * 0.009, t * 0.006)).gr - 0.5;
  vec2 c = texture(uNoise, vP.xz / 7.3 + vec2(-t * 0.03, t * 0.026)).rg - 0.5;
  float calm = 1.0 / (1.0 + dist * 0.004);
  vec2 g = (a * 0.34 + b * 0.3 + c * 0.16 * calm) * mix(0.3, 1.0, calm);
  // vagas que chegam na praia: cada uma cresce, quebra e vira espuma
  float swell = vQ.y / 27.0 + t * 0.085 + 0.34 * sin(vQ.x * 0.017) + 0.12 * sin(vQ.x * 0.061 + 2.0) + a.x * 0.35;
  float ph = fract(swell);
  float zone = exp(-max(vQ.y - 4.0, 0.0) / 42.0);
  float lift = smoothstep(0.55, 0.93, ph) * (1.0 - smoothstep(0.93, 1.0, ph));
  float torn = texture(uNoise, vec2(vQ.x / 19.0, floor(swell) * 0.37)).g;
  float crest = smoothstep(0.5, 0.95, lift) * smoothstep(0.42, 0.6, torn + zone * 0.35) * zone;
  float lace = texture(uNoise, vP.xz / 5.0 + vec2(t * 0.02, 0.0)).b;
  float trail = (1.0 - smoothstep(0.0, 0.5, ph)) * zone * smoothstep(0.45, 0.72, lace + 0.12);
  float foam = clamp(crest * smoothstep(0.2, 0.5, lace + lift * 0.4) + trail * 0.75 + (1.0 - smoothstep(-2.0, 7.0, vQ.y)) * smoothstep(0.36, 0.6, lace), 0.0, 1.0);
  vec3 shallow = vec3(0.075, 0.27, 0.25), deepC = vec3(0.008, 0.055, 0.085);
  vec3 body = mix(deepC, shallow, exp(-max(vQ.y, 0.0) / 60.0) * (0.75 + 0.5 * lift) + 0.03);
  vec3 alb = mix(body, vec3(0.86, 0.9, 0.9), foam);
  alb = mix(mix(vec3(0.12, 0.5, 0.62), vec3(0.95), foam), alb, FXV(FX_RUIDO));
  vec3 n = normalize(vec3(-g.x * fN, 1.0, -g.y * fN));
  float rough = mix(mix(0.07, 0.26, smoothstep(60.0, 900.0, dist)), 0.75, foam);
  Surf sf = Surf(alb, rough, 0.0, n, 1.0, 0.0, vec3(1.0), 0.022, 0.0);
  float sh = dist < 260.0 ? sunShadow(vP, vec3(0.0, 1.0, 0.0), -0.3) : 1.0;
  vec3 col = shade(sf, vP, V, sh);
#ifdef HEADS
  vec3 R = reflect(-V, n);
  col += uParty.rgb * pow(max(dot(R, normalize(vec3(uSunDir.x, 0.35, uSunDir.z))), 0.0), 6.0) * uParty.w;
#endif
  emitPixel(col, gFrac, n, vP);
}
`;

// ------------------------------------------------------------------ prédios

const PREDIO_VS = /* glsl */ `
${VS_COMMON}
in vec2 aQ; in vec4 aW; in vec4 aT; in vec2 aUV;
out vec3 vP; out vec2 vQ; out vec2 vG; flat out vec3 vN; flat out vec4 vW; flat out vec4 vT;
void main() {
  vP = position; vN = normal; vQ = aQ; vW = aW; vT = aT; vG = aUV;
  place(position, position);
}
`;
/** o que cada parede é. */
const FACE = { RUA: 0, EMPENA: 1, TETO: 2, LAJE: 3, MARQUISE: 4, CAIXA: 5, PALACIO: 6 };
const PREDIO_FS = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2DShadow;
${BASE}${SKY}${LIGHT}${HEAD}${OUT}${GRID}${SUNNY}
in vec3 vP; in vec2 vQ; in vec2 vG; flat in vec3 vN;
flat in vec4 vW; // vãos, largura da parede, o que é, semente
flat in vec4 vT; // cor, estilo, altura, 0
uniform sampler2D uText;
uniform float uNight;
float in2(vec2 p, vec2 lo, vec2 hi, vec2 w) {
  vec2 a = smoothstep(lo - w, lo + w, p) * (1.0 - smoothstep(hi - w, hi + w, p));
  return a.x * a.y;
}
vec3 wallTone(float t) {
  vec3 c = t < 0.2 ? vec3(0.78, 0.765, 0.73) : t < 0.36 ? vec3(0.74, 0.66, 0.53) : t < 0.48 ? vec3(0.62, 0.59, 0.55) : t < 0.58 ? vec3(0.76, 0.6, 0.47)
    : t < 0.67 ? vec3(0.56, 0.64, 0.66) : t < 0.75 ? vec3(0.74, 0.7, 0.5) : t < 0.83 ? vec3(0.48, 0.42, 0.36) : t < 0.91 ? vec3(0.6, 0.68, 0.6) : vec3(0.68, 0.5, 0.45);
  return c * (0.86 + 0.24 * fract(t * 37.0));
}
void main() {
  fxBegin(vP);
  vec3 toEye = cameraPosition - vP;
  float dist = length(toEye);
  vec3 V = toEye / dist, N = vN;
  vec3 T = normalize(vec3(N.z, 0.0, -N.x) + vec3(1e-5, 0.0, 0.0));
  float fA = FXV(FX_RUIDO), fN = FXV(FX_NORMAIS);
  float kind = floor(vW.z + 0.5), seed = vW.w;
  vec4 stain = texture(uNoise, vec2(vQ.x * 0.11 + seed * 7.0, vQ.y * 0.013));
  vec4 fine = texture(uNoise, vec2(vQ.x, vQ.y) * 0.23 + seed);
  vec3 wall = wallTone(vT.x) * (0.9 + 0.2 * fine.g) * (1.0 - 0.17 * smoothstep(0.45, 0.85, stain.g));
  vec3 alb = wall, emit = vec3(0.0), flatC = wallTone(vT.x);
  float rough = 0.85, ao = 1.0, f0 = 0.04, lit = 1.0, metal = 0.0;
  vec3 n = N;
  float y = vQ.y;
  if (kind == 2.0) {
    // laje de cobertura
    alb = mix(vec3(0.28, 0.27, 0.26), vec3(0.42, 0.4, 0.38), fine.r) * (0.8 + 0.4 * stain.r);
  } else if (kind == 3.0 || kind == 5.0) {
    alb = mix(wall, vec3(0.5, 0.49, 0.47) * (0.8 + 0.4 * fine.g), 0.55);
  } else if (kind == 4.0) {
    alb = vec3(0.6, 0.585, 0.56) * (0.78 + 0.36 * fine.g);
    if (N.y < -0.5) {
      alb *= 0.8; ao = 0.55;
      vec2 q = fract(vQ / vec2(2.6, 1.6)) - 0.5;
      emit = vec3(1.0, 0.82, 0.56) * uNight * smoothstep(0.1, 0.05, length(q * vec2(2.6, 1.6))) * 5.0;
    }
  } else if (kind == 1.0) {
    // empena cega: reboco manchado, uma janelinha aqui e ali
    alb = wall * (0.86 + 0.14 * smoothstep(0.7, 0.2, stain.g));
    vec2 cs = vec2(3.6, 3.05), c = floor(vec2(vQ.x, y - 4.4) / cs), p = vec2(vQ.x, y - 4.4) - c * cs;
    float has = step(0.86, hash12(c * vec2(1.0, 0.0) + seed * 91.0)) * step(4.4, y);
    float hole = in2(p, vec2(1.3, 1.1), vec2(2.1, 2.1), vec2(fwidth(vQ.x), fwidth(vQ.y))) * has;
    alb = mix(alb, vec3(0.06, 0.07, 0.08), hole);
    rough = mix(rough, 0.2, hole);
    emit = vec3(1.0, 0.7, 0.36) * hole * uNight * step(0.5, hash12(c + seed * 31.0)) * 0.9;
  } else {
    // de frente para a rua. a luz e o olho entram no vão: dá para ver o fundo da varanda e a sombra que a laje faz nela
    float vn = max(dot(V, N), 0.06), sn = dot(uSunDir, N);
    vec2 eye = vec2(dot(V, T), V.y) / vn, ray = vec2(dot(uSunDir, T), uSunDir.y) / max(sn, 0.05);
    vec2 w = max(fwidth(vQ), vec2(0.004));
    bool palace = kind == 6.0;
    float style = floor(vT.y * 4.0);
    float glassy = 0.0;
    if (y < 4.4) {
      // térreo: loja, porta de aço, portaria e boteco
      float unit = vW.y / max(1.0, floor(vW.y / 6.2 + 0.5));
      float id = floor(vQ.x / unit), h = hash12(vec2(id, seed * 57.0));
      vec2 p = vec2(vQ.x - id * unit, y);
      float open = in2(p, vec2(0.35, 0.3), vec2(unit - 0.35, 2.86), w);
      vec2 q = p - eye * 0.35;
      float inner = in2(q, vec2(0.35, 0.3), vec2(unit - 0.35, 2.86), vec2(0.02));
      lit = mix(1.0, step(q.y + ray.y * 0.35, 2.86), open);
      vec3 stoneC = mix(wall * 0.72, vec3(0.3, 0.27, 0.25), step(0.55, fract(seed * 13.0)));
      alb = stoneC * (0.85 + 0.3 * fine.r);
      vec3 shop;
      if (palace) {
        float r = length(vec2((fract(q.x / 3.0) - 0.5) * 3.0, max(q.y - 1.6, 0.0)) / vec2(1.05, 1.0));
        shop = mix(vec3(0.045, 0.05, 0.055), vec3(0.76, 0.74, 0.7), smoothstep(0.98, 1.02, r));
        emit = vec3(1.0, 0.8, 0.5) * uNight * 1.6 * (1.0 - smoothstep(0.95, 1.0, r)) * open;
        glassy = 1.0 - smoothstep(0.98, 1.02, r);
      } else if (h < 0.5) {
        float bar = min(abs(fract(q.x / 1.5) - 0.5) * 1.5, abs(q.y - 2.2));
        float goods = texture(uNoise, vec2(q.x * 0.21 + h * 9.0, q.y * 0.16)).g;
        shop = mix(vec3(0.05, 0.05, 0.055), vec3(0.42, 0.36, 0.3) * goods + hash12(vec2(id, 4.0)) * 0.05, 0.55);
        glassy = 1.0;
        emit = mix(vec3(1.0, 0.86, 0.66), vec3(0.8, 0.92, 1.0), step(0.33, h)) * (0.12 + uNight * 1.5) * (0.35 + goods) * open;
        shop = mix(vec3(0.62, 0.62, 0.6), shop, smoothstep(0.02, 0.04, bar));
      } else if (h < 0.72) {
        // porta de aço abaixada
        float rib = fract(p.y * 9.0);
        shop = mix(vec3(0.3, 0.31, 0.33), vec3(0.56, 0.57, 0.58), rib) * (0.7 + 0.4 * fine.r);
        shop *= mix(vec3(1.0), vec3(0.6, 0.8, 1.05), step(0.62, h));
      } else if (h < 0.86) {
        float door = step(abs(q.x - unit * 0.5), 0.95);
        shop = mix(vec3(0.42, 0.38, 0.33) * (0.8 + 0.4 * fine.g), vec3(0.09, 0.075, 0.06), door);
        glassy = door;
        emit = vec3(1.0, 0.78, 0.48) * uNight * 1.1 * door * open;
      } else {
        // boteco: azulejo no fundo e luz acesa o dia inteiro
        vec2 tile = fract(q * 6.0);
        shop = mix(vec3(0.5, 0.52, 0.5), mix(vec3(0.8, 0.82, 0.78), vec3(0.12, 0.26, 0.42), step(q.y, 1.5) * 0.6), step(0.06, min(tile.x, tile.y)));
        emit = vec3(1.0, 0.9, 0.7) * (0.16 + uNight * 1.7) * open * shop * 1.4;
      }
      shop = mix(stoneC * 0.5, shop, inner);
      alb = mix(alb, shop, open);
      glassy *= open * inner;
      // letreiro
      float sign_ = in2(p, vec2(0.3, 2.92), vec2(unit - 0.3, 3.56), w);
      if (sign_ > 0.0 && !palace && (h < 0.72 || h >= 0.86)) {
        float pick = floor(hash12(vec2(id + 7.0, seed * 29.0)) * 15.99);
        vec3 back = 0.5 + 0.5 * cos(TAU * (hash12(vec2(id, seed * 11.0)) + vec3(0.0, 0.33, 0.67)));
        back = mix(vec3(0.85), back * back * 0.8 + 0.02, step(0.25, fract(pick * 0.37)));
        vec2 uv = vec2(clamp((p.x - unit * 0.5) / 3.4 + 0.5, 0.0, 1.0), clamp((p.y - 2.92) / 0.64, 0.0, 1.0));
        float ink = texture(uText, (vec2(mod(pick, 2.0), floor(pick / 2.0)) + uv) / vec2(2.0, 8.0)).a * step(abs(p.x - unit * 0.5), 1.68);
        vec3 face = mix(back, dot(back, vec3(0.3, 0.6, 0.1)) > 0.4 ? vec3(0.03, 0.04, 0.09) : vec3(0.95), ink);
        alb = mix(alb, face, sign_);
        emit += face * sign_ * uNight * 0.9;
        rough = mix(rough, 0.4, sign_);
      }
      ao = 0.82;
      flatC = mix(flatC * 0.6, shop, 0.6);
    } else {
      float bays = max(1.0, vW.x), bw = vW.y / bays;
      vec2 size = vec2(bw, 3.05), c = floor(vec2(vQ.x, y - 4.4) / size), p = vec2(vQ.x, y - 4.4) - c * size;
      float h = hash12(c + seed * 131.0), h2 = hash12(c.yx + seed * 77.0 + 5.0);
      // vão, fundo e o que fecha embaixo, por estilo: varanda, fita de janelas, janela solta e vidro com brise
      vec2 lo, hi; float depth_, sill;
      vec3 guard = wall;
      if (palace) { lo = vec2(bw * 0.5 - 0.62, 0.55); hi = vec2(bw * 0.5 + 0.62, 2.55); depth_ = 0.4; sill = 0.0; }
      else if (style < 1.0) { lo = vec2(0.14, 1.12); hi = vec2(bw - 0.14, 2.82); depth_ = 1.35; sill = 1.0; guard = fract(seed * 7.0) < 0.4 ? vec3(0.2, 0.25, 0.27) : wall * mix(0.62, 1.1, fract(seed * 23.0)); }
      else if (style < 2.0) { lo = vec2(0.02, 0.95); hi = vec2(bw - 0.02, 2.5); depth_ = 0.24; sill = 0.0; }
      else if (style < 3.0) { lo = vec2(bw * 0.5 - 0.82, 0.92); hi = vec2(bw * 0.5 + 0.82, 2.38); depth_ = 0.28; sill = 0.0; }
      else { lo = vec2(0.1, 0.42); hi = vec2(bw - 0.1, 2.86); depth_ = 0.62; sill = 0.0; }
      float hole = in2(p, lo, hi, w);
      vec2 q = p - eye * depth_;
      float seen = in2(q, lo, hi, vec2(0.02));
      vec2 s = q + ray * depth_;
      float sunIn = in2(s, lo - vec2(0.0, 9.0), hi, vec2(0.03)) * step(lo.x, s.x) * step(s.x, hi.x);
      // atrás do vão: vidro, cortina e a luz de quem está em casa
      float pane = abs(fract((q.x - lo.x) / 1.15) - 0.5) * 1.15;
      float frame = step(0.53, pane) + step(q.y, lo.y + 0.05 - sill * 0.98);
      float curtain = step(q.x - lo.x, (hi.x - lo.x) * h2 * 0.75) * step(0.3, h);
      vec3 glass = mix(vec3(0.03, 0.038, 0.045), vec3(0.62, 0.59, 0.54) * (0.75 + 0.25 * sin(q.x * 30.0)), curtain * 0.75);
      float home = step(h, 0.46);
      vec3 lamp = mix(mix(vec3(1.0, 0.66, 0.32), vec3(1.0, 0.85, 0.62), h2), vec3(0.42, 0.62, 1.0), step(0.93, h2));
      vec3 room = lamp * home * (0.45 + 0.8 * fract(h * 61.0)) * mix(1.0, 0.62, curtain) * uNight;
      vec3 back = mix(glass, vec3(0.7, 0.7, 0.68), min(frame, 1.0));
      if (sill > 0.0) back = mix(back, wall * 0.9, step(0.62, abs(q.x / bw - 0.5) * 2.0));
      back = mix(wall * 0.62, back, seen);
      alb = mix(wall, back, hole);
      emit = room * hole * seen * (1.0 - min(frame, 1.0)) * 1.35;
      glassy = hole * seen * (1.0 - min(frame, 1.0)) * (1.0 - curtain * 0.6);
      lit = mix(1.0, sunIn, hole);
      ao = mix(1.0, mix(0.72, 0.42, sill), hole);
      // guarda-corpo, laje aparente, brise e aparelho de ar
      if (sill > 0.0) {
        float rail = step(p.y, 1.1) * step(0.12, p.y);
        alb = mix(alb, guard, rail);
        rough = mix(rough, 0.35, rail * step(guard.r, 0.3));
      }
      float slab = step(p.y, 0.13);
      alb = mix(alb, vec3(0.68, 0.67, 0.64) * (0.75 + 0.35 * fine.g), slab * (palace ? 0.5 : 0.85));
      if (style >= 2.0 && style < 3.0 && !palace) {
        float ac = in2(p, vec2(bw * 0.5 - 0.34, 0.42), vec2(bw * 0.5 + 0.34, 0.84), w) * step(0.62, h2);
        alb = mix(alb, vec3(0.66, 0.65, 0.62) * (0.6 + 0.4 * step(0.4, fract(p.y * 16.0))), ac);
      }
      if (style >= 3.0 && !palace) alb = mix(alb, wall * 1.08, step(fract(vQ.x / 1.2), 0.09));
      // longe demais para ver janela: a média do prédio
      float blur_ = smoothstep(0.28, 0.75, max(w.x / bw, w.y / 3.05));
      float part = (hi.x - lo.x) * (hi.y - lo.y) / (bw * 3.05);
      alb = mix(alb, mix(wall, vec3(0.13, 0.135, 0.14), part * 0.75), blur_);
      emit = mix(emit, vec3(1.0, 0.74, 0.42) * part * 0.36 * uNight, blur_);
      glassy *= 1.0 - blur_;
      lit = mix(lit, 0.75, blur_);
      ao = mix(ao, 0.85, blur_);
      flatC = mix(flatC, vec3(0.22, 0.3, 0.36), hole);
      if (palace) emit += wall * uNight * vec3(1.0, 0.8, 0.52) * 0.34 * exp(-(y - 4.4) / 15.0);
    }
    rough = mix(rough, 0.07, glassy);
    f0 = mix(f0, 0.06, glassy);
    // vidro que não é perfeitamente reto: cada um devolve um pedaço diferente do céu
    vec2 warp = (texture(uNoise, vec2(floor(vQ.x / 1.4), floor(y / 3.05)) * 0.137 + seed).rg - 0.5) * 0.05 * glassy;
    n = normalize(N + (T * warp.x + vec3(0.0, warp.y, 0.0)) * fN);
  }
  alb = mix(flatC, alb, fA);
  Surf sf = Surf(alb, rough, metal, n, ao, 0.0, vec3(1.0), f0, 0.0);
  float sh = citySun(vP, N, vG, vP.y);
  vec3 col = shade(sf, vP, V, sh * mix(1.0, lit, FXV(FX_SOMBRAS))) + emit * mix(0.4, 1.0, fA);
#ifdef HEADS
  col += headlights(vP, N, V, alb, rough) * uHeadOn;
#endif
  emitPixel(col, gFrac, n, vP);
}
`;

const SOMBRA_VS = 'void main() { gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }';

/** os letreiros das lojas: dezesseis nomes numa imagem só. */
const LOJAS = ['padaria do posto', 'suco & açaí', 'farmácia', 'boteco da onda', 'mercadinho', 'livraria maré', 'pastelaria', 'chaveiro 24h', 'hotel mirante', 'galeto', 'ótica sol', 'sorvete', 'pet da praia', 'sebo do leme', 'bikes', 'pizza em pé'];
function letreiros() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const x = c.getContext('2d');
  x.fillStyle = '#fff';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  LOJAS.forEach((name, i) => {
    let size = 78;
    do x.font = `800 ${size}px "Archivo", "Arial Black", "Helvetica Neue", Arial, sans-serif`;
    while (x.measureText(name).width > 480 && (size -= 4) > 30);
    x.fillText(name, (i % 2) * 512 + 256, 1024 - (Math.floor(i / 2) * 128 + 60));
  });
  const t = new THREE.CanvasTexture(c);
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = 4;
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

/** junta vértices com vários atributos de uma vez. `shape` = { nome: quantos números }. */
class Malha {
  constructor(shape) {
    this.shape = shape;
    this.data = Object.fromEntries(Object.keys(shape).map((k) => [k, []]));
    this.idx = [];
    this.n = 0;
  }

  v(...parts) {
    Object.keys(this.shape).forEach((k, i) => this.data[k].push(...parts[i]));
    return this.n++;
  }

  /** quem manda no lado de fora de cada triângulo é a normal: o que ficou do avesso é virado. */
  face() {
    const { idx } = this;
    const { position: p, normal: n } = this.data;
    for (let i = 0; i < idx.length; i += 3) {
      const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3];
      const [ux, uy, uz] = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]];
      const [vx, vy, vz] = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]];
      if ((uy * vz - uz * vy) * n[a] + (uz * vx - ux * vz) * n[a + 1] + (ux * vy - uy * vx) * n[a + 2] < 0) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
    }
  }

  geometry() {
    const g = new THREE.BufferGeometry();
    for (const [k, size] of Object.entries(this.shape)) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(this.data[k]), size));
    if (this.shape.normal) this.face();
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

/** as fachadas de uma coluna de quarteirões, com marquise, caixa d'água e parapeito. */
function fachadas(city, lots) {
  const m = new Malha({ position: 3, normal: 3, aQ: 2, aW: 4, aT: 4, aUV: 2 });
  const uv = {};
  const quad = (a, b, y0, y1, n, q, w, t) => {
    const g = [a, b].map((p) => {
      city.uv(p.x, p.z, uv);
      return [uv.u, uv.v];
    });
    const i = m.n;
    m.v([a.x, y0, a.z], n, [q[0], y0], w, t, g[0]);
    m.v([b.x, y0, b.z], n, [q[1], y0], w, t, g[1]);
    m.v([b.x, y1, b.z], n, [q[1], y1], w, t, g[1]);
    m.v([a.x, y1, a.z], n, [q[0], y1], w, t, g[0]);
    m.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  };
  /** tampa ou fundo de uma laje, a partir do contorno. */
  const lid = (ring, y, up, w, t) => {
    const i = m.n;
    for (const p of ring) {
      city.uv(p.x, p.z, uv);
      m.v([p.x, y, p.z], [0, up, 0], [p.x, p.z], w, t, [uv.u, uv.v]);
    }
    for (let k = 1; k + 1 < ring.length; k++) m.idx.push(i, i + (up > 0 ? k + 1 : k), i + (up > 0 ? k : k + 1));
  };
  const box = (cx, cz, rot, hw, hl, y0, y1, w, t) => {
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    const P = (a, b) => ({ x: cx + a * s + b * c, z: cz + a * c - b * s });
    const ring = [P(-hw, -hl), P(hw, -hl), P(hw, hl), P(-hw, hl)];
    walls(ring, y0, y1, () => w, t);
    lid(ring, y1, 1, w, t);
    return ring;
  };
  /** paredes em volta de um contorno. o contorno anda deixando o lado de fora à direita, e o desenho corre da direita para a esquerda. */
  const walls = (ring, y0, y1, what, t) => {
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length];
      const l = Math.hypot(b.x - a.x, b.z - a.z);
      if (l < 0.05) return;
      const n = [(b.z - a.z) / l, 0, -(b.x - a.x) / l];
      // x cresce para a direita de quem olha a parede de fora
      const flip = turnsOut(ring) ? 1 : -1;
      const N = n.map((k) => k * flip);
      const w = what(a, b, N, l);
      if (!w) return;
      if (flip > 0) quad(b, a, y0, y1, N, [0, l], w, t);
      else quad(a, b, y0, y1, N, [0, l], w, t);
    });
  };
  for (const lot of lots) {
    const r = rng(Math.floor(lot.seed * 1e6));
    // cada prédio recua um pouco diferente: a rua não vira um paredão só, e duas fachadas nunca brigam pelo mesmo lugar
    const back = 0.04 + r() * 0.42;
    const ring = contorno({ ...lot, w: lot.w - 0.02 - r() * 0.05, l: lot.l - back / 2, x: lot.x + Math.cos(lot.rot) * (lot.front * back) / 2, z: lot.z - Math.sin(lot.rot) * (lot.front * back) / 2 });
    const palace = lot.kind === 2;
    const t = [palace ? 0.05 : lot.tint, r(), lot.h, 0];
    const h = lot.h;
    walls(ring, 0, h, (a, b, N, l) => {
      city.uv((a.x + b.x) / 2 + N[0] * 2.2, (a.z + b.z) / 2 + N[2] * 2.2, uv);
      const edge = meioFio(uv.u, uv.v);
      const open = uv.v < LAST + 20 && edge < 7;
      const face = open ? (palace ? FACE.PALACIO : FACE.RUA) : FACE.EMPENA;
      return [Math.max(1, Math.round(l / (palace ? 3 : 2.5 + 1.5 * t[1]))), l, face, lot.seed];
    }, t);
    lid(ring, h, 1, [1, 1, FACE.TETO, lot.seed], t);
    // cobertura recuada ou caixa d'água, conforme o sorteio
    const c = Math.cos(lot.rot);
    const s = Math.sin(lot.rot);
    if (!lot.kind || palace) {
      const k = (r() - 0.5) * lot.w;
      const e = (r() - 0.5) * lot.l * 0.6;
      box(lot.x + k * s + e * c, lot.z + k * c - e * s, lot.rot, 2.4 + r() * 2.2, 2 + r() * 1.6, h - 0.1, h + 2.6 + r() * 2.2, [1, 1, FACE.CAIXA, lot.seed], t);
    }
    // parapeito fininho na frente dá o recorte contra o céu
    // marquise sobre a calçada
    if (!palace && r() < 0.78) {
      ring.forEach((a, i) => {
        const b = ring[(i + 1) % ring.length];
        const l = Math.hypot(b.x - a.x, b.z - a.z);
        const flip = turnsOut(ring) ? 1 : -1;
        const nx = ((b.z - a.z) / l) * flip;
        const nz = (-(b.x - a.x) / l) * flip;
        city.uv((a.x + b.x) / 2 + nx * 2.2, (a.z + b.z) / 2 + nz * 2.2, uv);
        if (!(uv.v < LAST + 20 && meioFio(uv.u, uv.v) < 7) || l < 5) return;
        const out = 1.35 + lot.seed * 0.5;
        const y = 3.68;
        const A = { x: a.x + nx * out, z: a.z + nz * out };
        const B = { x: b.x + nx * out, z: b.z + nz * out };
        const w = [1, l, FACE.MARQUISE, lot.seed];
        const [p, q, P2, Q2] = flip > 0 ? [b, a, B, A] : [a, b, A, B];
        quad(P2, Q2, y, y + 0.34, [nx, 0, nz], [0, l], w, t);
        const deck = (yy, up) => {
          const j = m.n;
          for (const [k, gx, gy] of [[p, 0, 0], [q, l, 0], [Q2, l, out], [P2, 0, out]]) {
            city.uv(k.x, k.z, uv);
            m.v([k.x, yy, k.z], [0, up, 0], [gx, gy], w, t, [uv.u, uv.v]);
          }
          if (up > 0) m.idx.push(j, j + 2, j + 1, j, j + 3, j + 2);
          else m.idx.push(j, j + 1, j + 2, j, j + 2, j + 3);
        };
        deck(y + 0.34, 1);
        deck(y, -1);
      });
    }
  }
  return m.geometry();
}
/** para que lado o contorno gira, visto de cima. */
function turnsOut(ring) {
  let a = 0;
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length];
    a += p.x * q.z - q.x * p.z;
  });
  return a > 0;
}

// ------------------------------------------------------------------ chão

/** folha de chão numa faixa da grade: `us` e `vs` são as linhas e colunas. */
function lencol(city, us, vs, height, m = new Malha({ position: 3, normal: 3, aUV: 2 })) {
  const p = {};
  const at = (u, v) => {
    city.at(u, v, p);
    return [p.x, height(u, v, p.x, p.z), p.z];
  };
  const base = m.n;
  const e = 0.8;
  for (const v of vs) {
    for (const u of us) {
      const a = at(u, v);
      const dx = at(u + e, v);
      const dz = at(u, v + e);
      const A = [dx[0] - a[0], dx[1] - a[1], dx[2] - a[2]];
      const B = [dz[0] - a[0], dz[1] - a[1], dz[2] - a[2]];
      let n = [A[1] * B[2] - A[2] * B[1], A[2] * B[0] - A[0] * B[2], A[0] * B[1] - A[1] * B[0]];
      const l = Math.hypot(...n) * (n[1] < 0 ? -1 : 1) || 1;
      n = n.map((k) => k / l);
      m.v(a, n, [u, v]);
    }
  }
  const w = us.length;
  const [a, b, c] = [at(us[0], vs[0]), at(us[1], vs[0]), at(us[0], vs[1])];
  const up = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) > 0;
  for (let j = 0; j + 1 < vs.length; j++) {
    for (let i = 0; i + 1 < w; i++) {
      const q = base + j * w + i;
      if (up) m.idx.push(q, q + 1, q + w, q + 1, q + w + 1, q + w);
      else m.idx.push(q, q + w, q + 1, q + 1, q + w, q + w + 1);
    }
  }
  return m;
}

/** a calçada de um quarteirão: a guia arredondada nas esquinas e uma aba para dentro, por baixo dos prédios. */
function calcada(city, m, c, row) {
  const last = row === lines - 1;
  const v0 = row * deep;
  const v1 = last ? LAST + 60 : (row + 1) * deep;
  const pts = [];
  const metric = (k, a, v) => k * along + a / (1 + v / bend);
  const arc = (k, su, line, sv, from) => {
    for (let i = 0; i <= 8; i++) {
      const q = from + (i / 8) * Math.PI * 0.5;
      const v = line + sv * (road + round) + Math.sin(q) * round;
      pts.push([metric(k, su * (road + round) + Math.cos(q) * round, v), v, metric(k, su * (road + round), line + sv * (road + round)), line + sv * (road + round)]);
    }
  };
  const edge = (a, b, inner) => {
    const n = Math.ceil(Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])) / 13);
    for (let i = 1; i < n; i++) {
      const t = i / n;
      const u = a[0] + (b[0] - a[0]) * t;
      const v = a[1] + (b[1] - a[1]) * t;
      pts.push([u, v, u + inner[0], v + inner[1]]);
    }
  };
  // esquina de baixo à esquerda, de baixo à direita, de cima à direita e de cima à esquerda
  arc(c, 1, v0, 1, Math.PI);
  edge(pts[pts.length - 1], [metric(c + 1, -(road + round), v0 + road), v0 + road], [0, round]);
  arc(c + 1, -1, v0, 1, -Math.PI * 0.5);
  if (last) {
    const u1 = metric(c + 1, -road, v1);
    const u0 = metric(c, road, v1);
    edge(pts[pts.length - 1], [u1, v1], [-round, 0]);
    pts.push([u1, v1, u1 - round, v1], [u0, v1, u0 + round, v1]);
    edge(pts[pts.length - 1], [pts[0][0], pts[0][1]], [round, 0]);
  } else {
    edge(pts[pts.length - 1], [metric(c + 1, -road, v1 - road - round), v1 - road - round], [-round, 0]);
    arc(c + 1, -1, v1, -1, 0);
    edge(pts[pts.length - 1], [metric(c, road + round, v1 - road), v1 - road], [0, -round]);
    arc(c, 1, v1, -1, Math.PI * 0.5);
    edge(pts[pts.length - 1], [pts[0][0], pts[0][1]], [round, 0]);
  }
  guia(city, m, pts, true);
}

/** `pts` = [u, v da beira, u, v de dentro]. faz o topo e o degrau até o asfalto. */
function guia(city, m, pts, closed) {
  const p = {};
  const P = (u, v) => ({ ...city.at(u, v, p) });
  const n = pts.length;
  const count = closed ? n : n - 1;
  for (let i = 0; i < count; i++) {
    const [u0, v0, a0, b0] = pts[i];
    const [u1, v1, a1, b1] = pts[(i + 1) % n];
    const A = P(u0, v0);
    const B = P(u1, v1);
    const C = P(a1, b1);
    const D = P(a0, b0);
    const j = m.n;
    for (const [q, u, v] of [[A, u0, v0], [B, u1, v1], [C, a1, b1], [D, a0, b0]]) m.v([q.x, curb, q.z], [0, 1, 0], [u, v]);
    const up = (B.z - A.z) * (C.x - A.x) - (B.x - A.x) * (C.z - A.z) > 0;
    if (up) m.idx.push(j, j + 1, j + 2, j, j + 2, j + 3);
    else m.idx.push(j, j + 2, j + 1, j, j + 3, j + 2);
    const l = Math.hypot(B.x - A.x, B.z - A.z);
    if (l < 1e-3) continue;
    // para fora = longe do ponto de dentro
    let nx = (B.z - A.z) / l;
    let nz = -(B.x - A.x) / l;
    const s = nx * (D.x + C.x - A.x - B.x) + nz * (D.z + C.z - A.z - B.z) > 0 ? -1 : 1;
    nx *= s;
    nz *= s;
    const k = m.n;
    for (const [q, u, v, y] of [[A, u0, v0, curb], [B, u1, v1, curb], [B, u1, v1, -0.12], [A, u0, v0, -0.12]]) m.v([q.x, y, q.z], [nx, 0, nz], [u, v]);
    const face = (B.x - A.x) * nz - (B.z - A.z) * nx > 0;
    if (face) m.idx.push(k, k + 2, k + 1, k, k + 3, k + 2);
    else m.idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
}

const range = (a, b, step) => {
  const n = Math.max(1, Math.round((b - a) / step));
  return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
};

/** a pista em si: uma fita no asfalto que sobe na lombada e guarda onde há poça e areia. */
const FITA = [-8.7, -7.4, -5.9, -4.4, -2.9, -1.4, 0, 1.4, 2.9, 4.4, 5.9, 7.4, 8.7];
const bell = (t) => {
  const c = 1 - clamp(t * t, 0, 1);
  return c * c;
};
function fita(track, group, material) {
  const { city, bumps, patches, n } = track;
  // perto de lombada a fita é fina; no resto, uma linha a cada três metros chega
  const rows = [];
  for (let s = 0; s < n - 1;) {
    rows.push(s);
    s += bumps.some((b) => Math.abs(b.s - s) < b.ls + 3.2) ? 0.5 : 3;
  }
  rows.push(n - 1.01);
  const p = {};
  const uv = {};
  const nc = FITA.length;
  const hs = rows.map((s) => FITA.map((d) => {
    track.toWorld(s, d, p);
    return { x: p.x, z: p.z, y: track.roadAt(s, Math.min(Math.abs(d), 7.9) * Math.sign(d), p.x, p.z) };
  }));
  for (let j0 = 0; j0 + 1 < rows.length; j0 += 26) {
    const j1 = Math.min(rows.length - 1, j0 + 26);
    const m = new Malha({ position: 3, normal: 3, aUV: 2, aMix: 4 });
    for (let j = j0; j <= j1; j++) {
      for (let c = 0; c < nc; c++) {
        const a = hs[Math.max(0, j - 1)][c];
        const b = hs[Math.min(rows.length - 1, j + 1)][c];
        const e = hs[j][Math.max(0, c - 1)];
        const f = hs[j][Math.min(nc - 1, c + 1)];
        const u = [b.x - a.x, b.y - a.y, b.z - a.z];
        const v = [f.x - e.x, f.y - e.y, f.z - e.z];
        let nn = [v[1] * u[2] - v[2] * u[1], v[2] * u[0] - v[0] * u[2], v[0] * u[1] - v[1] * u[0]];
        const l = Math.hypot(...nn) * (nn[1] < 0 ? -1 : 1) || 1;
        nn = nn.map((k) => k / l);
        const q = hs[j][c];
        city.uv(q.x, q.z, uv);
        let hump = 0;
        for (const k of bumps) if (Math.abs(k.s - rows[j]) < k.ls) hump = Math.max(hump, (k.h / 0.17) * bell((rows[j] - k.s) / k.ls));
        const mix = [hump, 0, 0, 0];
        for (const k of patches) {
          if (Math.abs(k.s - rows[j]) > k.ls) continue;
          const w = Math.min(1, bell((rows[j] - k.s) / k.ls) * bell((FITA[c] - k.d) / (k.ld * 1.25)) * 1.15);
          mix[k.type === 'poca' ? 1 : 2] = Math.max(mix[k.type === 'poca' ? 1 : 2], w);
        }
        m.v([q.x, q.y, q.z], nn, [uv.u, uv.v], mix);
      }
    }
    for (let j = 0; j < j1 - j0; j++) for (let c = 0; c + 1 < nc; c++) {
      const v = j * nc + c;
      m.idx.push(v, v + 1, v + nc, v + 1, v + nc + 1, v + nc);
    }
    const mesh = new THREE.Mesh(m.geometry(), material);
    mesh.matrixAutoUpdate = false;
    mesh.renderOrder = 2;
    group.add(mesh);
  }
}

// ------------------------------------------------------------------ morros, pão de açúcar e corcovado

/** altura da terra longe da cidade: a serra atrás da última rua e os costões nas duas pontas. */
function serra(u, v, x, z) {
  const back = v - LAST - 58;
  const side = Math.max(PONTAS[0] - 20 - u, u - PONTAS[1] - 20);
  // quem fecha a praia é um costão que entra no mar e acaba
  const sea = smooth(-330, -90, v);
  const near = relevo(u, Math.max(v, 0), x, z);
  const out = Math.max(back, Math.min(side, 700));
  const far = smooth(160, 1500, back) * (150 + 520 * ridge2(x / 900 + 3, z / 900, 4) + 60 * fbm2(x / 260, z / 260, 3));
  const tail = 1 - smooth(260, 620, side) * (1 - smooth(-40, 260, back));
  return (near * (1 + 0.35 * smooth(120, 400, out)) + far) * sea * tail - 14 * (1 - sea * tail);
}

function morros(city, material) {
  const us = [];
  for (let u = PONTAS[0] - 900; u <= PONTAS[1] + 900; u += u < PONTAS[0] - 200 || u > PONTAS[1] + 200 ? 36 : 24) us.push(u);
  const vs = [-340, -280, -220, -160, -110, -70, -30, 0, 40, 90, 150, 220, 300, 380, 440, FIM, FIM + 14, FIM + 28, FIM + 44, FIM + 62, FIM + 82, FIM + 106];
  for (let v = FIM + 140, step = 40; v < 3300; v += step, step *= 1.11) vs.push(v);
  const p = {};
  const w = us.length;
  const h = vs.length;
  const pos = new Float32Array(w * h * 3);
  const mix = new Float32Array(w * h * 4);
  vs.forEach((v, j) => us.forEach((u, i) => {
    city.at(u, v, p);
    const o = j * w + i;
    const y = serra(u, v, p.x, p.z);
    pos.set([p.x, y - (v < FIM + 4 && u > PONTAS[0] - 14 && u < PONTAS[1] + 14 ? 3 : 0), p.z], o * 3);
    mix.set([1, clamp(y / 420, 0, 1), 0, 0], o * 4);
  }));
  const idx = [];
  const [a, b, c] = [0, 1, w].map((o) => [pos[o * 3], pos[o * 3 + 2]]);
  const up = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]) > 0;
  const flat = (i, j) => vs[j + 1] <= FIM && us[i] > PONTAS[0] - 14 && us[i + 1] < PONTAS[1] + 14;
  const wide = 12;
  const slices = [];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const all = [];
  for (let i0 = 0; i0 + 1 < w; i0 += wide) {
    idx.length = 0;
    const i1 = Math.min(w - 1, i0 + wide);
    for (let i = i0; i < i1; i++) for (let j = 0; j + 1 < h; j++) {
      if (flat(i, j)) continue;
      const q = j * w + i;
      if (up) idx.push(q, q + 1, q + w, q + 1, q + w + 1, q + w);
      else idx.push(q, q + w, q + 1, q + 1, q + w, q + w + 1);
    }
    all.push(...idx);
    const rim = [];
    for (let i = i0; i <= i1; i += Math.max(1, i1 - i0)) for (const j of [0, h - 1]) rim.push(pos[(j * w + i) * 3], pos[(j * w + i) * 3 + 2]);
    slices.push({ idx: [...idx], rim });
  }
  g.setIndex(all);
  g.computeVertexNormals();
  g.setAttribute('aMix', new THREE.BufferAttribute(mix, 4));
  return slices.map(({ idx: part, rim }) => {
    const s = new THREE.BufferGeometry();
    for (const k of ['position', 'normal', 'aMix']) s.setAttribute(k, g.attributes[k]);
    s.setIndex(part);
    const mesh = new THREE.Mesh(s, material);
    mesh.matrixAutoUpdate = false;
    mesh.frustumCulled = false;
    mesh.renderOrder = 5;
    return { mesh, rim };
  });
}

/** morro solto de pedra: `prof` = perfil [raio, altura], do pé até a ponta. */
function pedra(x, z, y, prof, { lean = 0, squash = 1, rot = 0, seed = 1, top = 400 }) {
  const m = new Malha({ position: 3, aMix: 4 });
  const sides = 44;
  const cr = Math.cos(rot);
  const sr = Math.sin(rot);
  prof.forEach(([r, h]) => {
    for (let k = 0; k <= sides; k++) {
      const a = ((k % sides) / sides) * Math.PI * 2;
      const rough = 1 + 0.1 * noise2(Math.cos(a) * 1.6 + seed, Math.sin(a) * 1.6 + h / 130) + 0.045 * noise2(Math.cos(a) * 5 + seed, h / 40);
      const px = Math.sin(a) * r * rough + lean * h;
      const pz = Math.cos(a) * r * rough * squash;
      m.v([x + px * cr + pz * sr, y + h, z - px * sr + pz * cr], [1, clamp(h / top, 0, 1), 0, 0]);
    }
  });
  for (let j = 0; j + 1 < prof.length; j++) for (let k = 0; k < sides; k++) {
    const q = j * (sides + 1) + k;
    m.idx.push(q, q + 1, q + sides + 1, q + 1, q + sides + 2, q + sides + 1);
  }
  const g = m.geometry();
  g.computeVertexNormals();
  return g;
}

const PAO = [[330, -30], [262, 4], [232, 46], [214, 92], [196, 150], [178, 210], [156, 268], [128, 318], [94, 356], [58, 380], [26, 391], [0.5, 394]];
const URCA = [[420, -30], [350, 8], [300, 60], [246, 118], [186, 168], [120, 200], [56, 214], [0.5, 217]];
const LEME = [[250, -30], [214, 6], [186, 44], [148, 84], [96, 112], [44, 125], [0.5, 128]];
const CORCOVADO = [[760, 60], [560, 210], [380, 350], [236, 470], [130, 560], [62, 616], [24, 642], [9, 650], [0.5, 651]];

/** o cristo, de braços abertos, numa pedra que ninguém alcança. */
function cristo(x, y, z, th, k) {
  const m = new Malha({ position: 3, normal: 3 });
  const c = Math.cos(th);
  const s = Math.sin(th);
  const block = (cx, cy, hx0, hx1, hz, y0, y1) => {
    // tronco de pirâmide: meia largura embaixo e em cima
    const P = (a, b, yy) => [x + (a * c + b * s) * k, y + yy * k, z + (-a * s + b * c) * k];
    const ring = (h, yy) => [P(cx - h, -hz, yy), P(cx + h, -hz, yy), P(cx + h, hz, yy), P(cx - h, hz, yy)];
    const lo = ring(hx0, y0);
    const hi = ring(hx1, y1);
    const N = [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([a, b]) => [a * c + b * s, 0.12, -a * s + b * c]);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      const q = m.n;
      for (const v of [lo[i], lo[j], hi[j], hi[i]]) m.v(v, N[i]);
      m.idx.push(q, q + 2, q + 1, q, q + 3, q + 2);
    }
    const q = m.n;
    for (const v of hi) m.v(v, [0, 1, 0]);
    m.idx.push(q, q + 2, q + 1, q, q + 3, q + 2);
  };
  block(0, 0, 5.2, 4.2, 4.2, 0, 8);
  block(0, 0, 3.4, 2.7, 2.5, 8, 26);
  block(0, 0, 2.7, 2.9, 2.2, 26, 31);
  block(0, 0, 1.1, 1.0, 1.2, 31, 32.4);
  block(0, 0, 1.6, 1.3, 1.6, 32.2, 37.6);
  for (const e of [-1, 1]) {
    block(e * 6.2, 0, 4.4, 4.4, 1.5, 27, 30.6);
    block(e * 12.2, 0, 1.9, 1.9, 0.9, 27.8, 29.4);
  }
  return m.geometry();
}
const CRISTO_VS = /* glsl */ `
${VS_COMMON}
out vec3 vP; out vec3 vN;
void main() { vP = position; vN = normal; place(position, position); }
`;
const CRISTO_FS = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2DShadow;
${BASE}${SKY}${LIGHT}${OUT}
in vec3 vP; in vec3 vN;
uniform float uNight;
void main() {
  fxBegin(vP);
  vec3 N = normalize(vN), V = normalize(cameraPosition - vP);
  Surf sf = Surf(vec3(0.72, 0.71, 0.67), 0.8, 0.0, N, 0.95, 0.0, vec3(1.0), 0.04, 0.0);
  vec3 col = shade(sf, vP, V, 1.0) + vec3(0.85, 0.92, 1.0) * uNight * 0.8;
  emitPixel(col, gFrac, N, vP);
}
`;

// ------------------------------------------------------------------ tudo junto

/** materiais e malhas da cidade parada. o que é pequeno e se repete (poste, guarda-sol, grade) fica em mobilia.js. */
export class Cidade {
  constructor(view, track, world, tex, far, { defines, trash }) {
    const { G, own } = view;
    const { city } = track;
    this.view = view;
    this.trash = trash;
    G.uCity.value.set(city.cx, city.cz, city.du, city.u0);
    const night = { value: view.light.preset.night ? 1 : view.light.sun.y < 0.3 ? 0.42 : 0 };
    this.party = { value: new THREE.Vector4(0, 0, 0, 0) };
    this.text = letreiros();
    const skins = {
      uSide: { value: tex.side.texture }, uSideN: { value: tex.sideN.texture }, uRoad: { value: tex.road.texture }, uRoadN: { value: tex.roadN.texture },
    };
    const mk = (vertexShader, fragmentShader, uniforms, extra = {}, more = {}) => {
      const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader, fragmentShader, uniforms: { ...G, ...uniforms }, defines: { ...defines, ...extra }, ...more });
      trash.push(m);
      return m;
    };
    const ground = { ...own, ...skins };
    this.mats = {
      fita: mk(CHAO_VS, RUA_FS, ground, { FITA: 1 }),
      rua: mk(CHAO_VS, RUA_FS, ground, {}, { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 }),
      calcada: mk(CHAO_VS, CALCADA_FS, ground),
      mar: mk(CHAO_VS, MAR_FS, { uParty: this.party }),
      predio: mk(PREDIO_VS, PREDIO_FS, { uText: { value: this.text }, uNight: night }),
      cristo: mk(CRISTO_VS, CRISTO_FS, { uNight: night }),
      sombra: mk(SOMBRA_VS, STILL_FS, {}, {}, { side: THREE.DoubleSide }),
      far,
    };
    this.track = track;
    this.world = world;
  }

  /** `group` = o que se vê, `shade` = o que faz sombra parada. devolve as fatias de morro, para o horizonte escolher. */
  * build(group, shade) {
    const { track, world, mats } = this;
    const { city } = track;
    const add = (geometry, material, order, cast = false) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.matrixAutoUpdate = false;
      mesh.renderOrder = order;
      group.add(mesh);
      if (cast) {
        const c = new THREE.Mesh(geometry, mats.sombra);
        c.matrixAutoUpdate = false;
        shade.add(c);
      }
      return mesh;
    };
    fita(track, group, mats.fita);
    yield 0.2;
    const [end0, end1] = [PONTAS[0] - 22, PONTAS[1] + 22];
    // asfalto e calçadas, uma coluna de quarteirões por vez
    for (let c = -2; c < cols; c++) {
      const u0 = Math.max(end0, c * along);
      const u1 = Math.min(end1, (c + 1) * along);
      const mid = (c + 0.5) * along;
      if (track.farDist(city.at(mid, 160, {}).x, city.at(mid, 160, {}).z) > 1500) continue;
      const m = lencol(city, range(u0, u1, 16), [-8.5, 0, 14, 28, ...[1, 2, 3, 4].flatMap((l) => [l * deep - 28, l * deep - 14, l * deep, l * deep + 14, ...(l < 4 ? [l * deep + 28] : [LAST + 44])])], () => -0.024);
      add(m.geometry(), mats.rua, 2.2);
      const s = new Malha({ position: 3, normal: 3, aUV: 2 });
      for (let row = 0; row < lines; row++) calcada(city, s, c, row);
      // calçadão: do lado do mar, sem travessa que o corte
      const rim = range(u0, u1, 11).map((u) => [u, -road, u, -(AREIA + 0.02)]);
      guia(city, s, rim, false);
      const wall = range(u0, u1, 11).map((u) => [u, -AREIA, u, -(AREIA - 0.2)]);
      guia(city, s, wall, false);
      add(s.geometry(), mats.calcada, 2.1);
      // areia até debaixo d'água
      const reach = [AREIA - 0.02, AREIA + 0.5, AREIA + 1.3, AREIA + 4, AREIA + 8, AREIA + 13, AREIA + 19, AREIA + 26, AREIA + 34, AREIA + 42, AREIA + 50, AREIA + 57, AGUA, AGUA + 9, AGUA + 22].map((v) => -v);
      add(lencol(city, range(u0, u1, 6.5), reach, relevo).geometry(), mats.calcada, 2.3);
    }
    yield 0.4;
    const cells = new Map();
    for (const lot of world.city.lots) {
      if (!cells.has(lot.col)) cells.set(lot.col, []);
      cells.get(lot.col).push(lot);
    }
    let done = 0;
    for (const list of cells.values()) {
      add(fachadas(city, list), mats.predio, 1, true);
      yield 0.4 + (0.4 * ++done) / cells.size;
    }
    this.sea(add);
    const slices = morros(city, mats.far);
    for (const { mesh } of slices) group.add(mesh);
    const spot = (u, v) => city.at(u, v, {});
    const rock = (u, v, y, prof, o) => {
      const p = spot(u, v);
      const mesh = add(pedra(p.x, p.z, y, prof, { rot: city.th(u), ...o }), mats.far, 5);
      mesh.material = mats.far;
      return p;
    };
    // depois da ponta do leme, a pedra que todo mundo conhece
    rock(PONTAS[1] + 330, -60, MAR, LEME, { seed: 3, top: 170 });
    rock(PONTAS[1] + 1180, -560, MAR, PAO, { seed: 8, lean: 0.05, squash: 0.86, top: 420 });
    rock(PONTAS[1] + 1240, 60, MAR, URCA, { seed: 12, squash: 1.2, top: 300 });
    const peak = rock(5.4 * along, LAST + 1750, 0, CORCOVADO, { seed: 21, squash: 1.35, top: 700 });
    add(cristo(peak.x, 646, peak.z, city.th(5.4 * along) - Math.PI * 0.5, 1.9), mats.cristo, 4);
    for (const [u, v, s] of [[700, -2600, 5], [1500, -3100, 9]]) rock(u, v, MAR, LEME, { seed: s, squash: 1.7, top: 200 });
    yield 1;
    return slices;
  }

  /** o mar: perto da praia a malha acompanha a curva dela, e daí até o horizonte. */
  sea(add) {
    const { city } = this.track;
    const m = new Malha({ position: 3, normal: 3, aUV: 2 });
    const p = {};
    const us = range(PONTAS[0] - 1400, PONTAS[1] + 1400, 60);
    const outs = [-14, 0, 25, 60, 110, 190, 320, 560, 900, 1300, 1720];
    const w = us.length;
    for (const o of outs) for (const u of us) {
      city.at(u, -AGUA - o, p);
      m.v([p.x, MAR, p.z], [0, 1, 0], [u, o]);
    }
    for (let j = 0; j + 1 < outs.length; j++) for (let i = 0; i + 1 < w; i++) {
      const q = j * w + i;
      m.idx.push(q, q + w, q + 1, q + 1, q + w, q + w + 1);
    }
    // mar aberto: um disco enorme, com o miolo já coberto pela malha de cima
    const c = city.at((PONTAS[0] + PONTAS[1]) / 2, -1500, {});
    const rings = [0, 700, 1500, 3000, 8800];
    const base = m.n;
    for (const r of rings) for (let k = 0; k <= 40; k++) {
      const a = (k / 40) * Math.PI * 2;
      m.v([c.x + Math.sin(a) * r, MAR - 0.6, c.z + Math.cos(a) * r], [0, 1, 0], [Math.sin(a) * r, 1000]);
    }
    for (let j = 0; j + 1 < rings.length; j++) for (let k = 0; k < 40; k++) {
      const q = base + j * 41 + k;
      m.idx.push(q, q + 41, q + 1, q + 1, q + 41, q + 42);
    }
    const mesh = add(m.geometry(), this.mats.mar, 4);
    mesh.frustumCulled = false;
    this.mats.mar.side = THREE.DoubleSide;
  }

  dispose() {
    this.text.dispose();
  }
}

export { GRID, LAST, MAR, POSTE, QUINA };
