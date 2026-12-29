/** chão: faixa da pista, terreno em volta, montanhas ao longe e tudo que muda na superfície deles. */
import * as THREE from '../../vendor/three-0.187.0.min.js';
import { clamp, fbm2, lerp, noise2, ridge2, smooth } from '../util.js';
import { BASE, HEAD, LIGHT, OUT, SKY, VS_COMMON } from './glsl.js';
import { ROAD_L, ROAD_W, ROCK_M, SIDE_M } from './textures.js';

const f1 = (x) => x.toFixed(4);

const VS = /* glsl */ `
${VS_COMMON}
in vec4 aMix;
out vec3 vP;
out vec3 vN;
out vec4 vMix;
#ifdef ROAD
in vec4 aRoad;
out vec4 vRoad;
#endif
void main() {
  vP = position;
  vN = normal;
  vMix = aMix;
#ifdef ROAD
  vRoad = aRoad;
#endif
  place(position, position);
}
`;

const FS = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2DShadow;
${BASE}${SKY}${LIGHT}${HEAD}${OUT}
in vec3 vP; in vec3 vN; in vec4 vMix; // gelo, poça, areia (ou sombra da mata), espelho
#ifdef ROAD
in vec4 vRoad; // s, d, meia largura, rumo
#endif
uniform sampler2D uSide, uSideN, uRoad, uRoadN, uRock, uRockN, uTrail, uMirror;
uniform mat4 uMirrorM;
uniform vec4 uMirrorP;   // altura do espelho, ligado, 0, 0
uniform vec4 uTrailC;    // centro x, z, 1 / tamanho, alcance
uniform vec4 uCarA[4];   // x, y, z, rumo
uniform vec4 uFoot;      // sombra de contato: metade da largura e do comprimento, quanto entra e quanto sai da borda
uniform vec4 uNeon;      // luz embaixo do carro do jogador: cor e força
uniform float uWet;
#ifdef GALE
uniform vec4 uWind;
#endif

const mat2 R2 = mat2(0.79, 0.61, -0.61, 0.79);
vec2 slope(vec4 n) { return (n.rg * 2.0 - 1.0) * 1.6; }

vec2 ripple(vec2 p, float t) {
  vec2 a = texture(uNoise, p * 0.21 + vec2(t * 0.013, t * 0.02)).rg - 0.5;
  vec2 b = texture(uNoise, p * 0.47 - vec2(t * 0.02, t * 0.011)).gr - 0.5;
  return a + b;
}
vec2 rain(vec2 p, float t) {
  vec2 g = vec2(0.0);
  for (int k = 0; k < 2; k++) {
    vec2 q = p * (2.6 + float(k)) + float(k) * 7.3;
    vec2 i = floor(q), f = fract(q) - 0.5;
    float h = hash12(i);
    float a = fract(t * (0.9 + h * 0.5) + h * 9.0);
    vec2 o = f - (vec2(hash12(i + 3.0), hash12(i + 8.0)) - 0.5) * 0.5;
    float r = length(o);
    g += o / max(r, 0.02) * sin((r - a * 0.5) * 44.0) * smoothstep(0.09, 0.0, abs(r - a * 0.5)) * (1.0 - a);
  }
  return g;
}

void main() {
  fxBegin(vP);
  vec3 toEye = cameraPosition - vP;
  float dist = length(toEye);
  vec3 V = toEye / dist;
  vec3 N0 = normalize(vN);
  vec2 grad = -N0.xz / max(N0.y, 0.25);
  float fA = FXV(FX_RUIDO);
  float fN = FXV(FX_NORMAIS);
  float fR = FXV(FX_REFLEXO);

  vec4 big = texture(uNoise, vP.xz / 83.0);
  vec4 mid = texture(uNoise, vP.xz / 11.0 + 0.3);
  vec2 u1 = vP.xz / ${f1(SIDE_M)};
  vec2 u2 = R2 * vP.xz / ${f1(SIDE_M * 2.9)};
  float pick = smoothstep(0.36, 0.64, big.g + (mid.r - 0.5) * 0.5);
  float rw = 0.0; // quanto deste ponto é estrada
#ifdef ROAD
  float s = vRoad.x, d = vRoad.y, hw = vRoad.z;
  float ad = abs(d);
  rw = 1.0 - smoothstep(hw - 0.55, hw + 0.45, ad + (mid.g - 0.5) * 1.5 + (mid.r - 0.5) * 0.6);
#endif
  // textura que não vai aparecer não é lida: no meio da estrada não há mato, e no mato quase sempre só um desenho vale.
  // na divisa o peso dela é quase zero, então tanto faz o nível de detalhe que a placa escolher ali
  vec3 alb = vec3(0.0);
  vec2 det = vec2(0.0);
  float rough = 1.0, ao = 1.0;
  if (rw < 1.0) {
    vec4 n1 = texture(uSideN, u1), n2 = texture(uSideN, u2);
    if (pick < 1.0) { vec3 c = texture(uSide, u1).rgb; alb += c * c * (1.0 - pick); }
    if (pick > 0.0) { vec3 c = texture(uSide, u2).rgb; alb += c * c * pick; }
    det = slope(n1) * mix(1.0, 0.55, pick) + (slope(n2) * R2) * mix(0.35, 0.9, pick);
    rough = mix(n1.b, n2.b, pick);
    ao = mix(n1.a, n2.a, pick);
    alb *= 0.86 + 0.28 * big.r;
  }
  float wet = 0.0;
  float ice = 0.0;
  float bank = 0.0;
  float forest = 0.0;
#if MAP == 0
  vec3 flatC = vec3(0.86, 0.97, 1.0);
#elif MAP == 1
  vec3 flatC = vec3(0.17, 0.46, 0.09);
#else
  vec3 flatC = vec3(0.86, 0.5, 0.24);
#endif

#ifdef ROAD
  vec2 fwd = vec2(sin(vRoad.w), cos(vRoad.w));
  vec2 rgt = vec2(-fwd.y, fwd.x);
  // o desenho das marcas passeia de lado ao longo da pista, para não parecer carimbo
  float wander = (texture(uNoise, vec2(s / 310.0, 0.61)).r - 0.5) * 1.5;
  vec2 ru = vec2((d + wander) / ${f1(ROAD_W)} + 0.5, s / ${f1(ROAD_L)});
  vec4 cr = vec4(0.0);
  if (rw > 0.0) {
    cr = texture(uRoad, ru);
    vec4 nr = texture(uRoadN, ru);
    alb = mix(alb, cr.rgb * cr.rgb * (0.88 + 0.24 * big.g), rw);
    vec2 rs = slope(nr);
    det = mix(det, rgt * rs.x + fwd * rs.y, rw);
    rough = mix(rough, nr.b, rw);
    ao = mix(ao, nr.a, rw);
  }
  bank = smoothstep(1.7, 0.2, abs(ad - hw - 1.1));
#if MAP == 0
  ice = cr.a * rw;
  flatC = mix(flatC, vec3(0.74, 0.87, 0.93), rw);
#elif MAP == 1
  wet = cr.a * rw;
  flatC = mix(flatC, vec3(0.6, 0.35, 0.16), rw);
#else
  flatC = mix(flatC, vec3(0.93, 0.6, 0.32), rw);
#endif
  // trechos especiais: gelo liso, poça funda e areia
  if (vMix.x > 0.01) {
    float k = smoothstep(0.34, 0.5, vMix.x + (mid.g - 0.5) * 0.7);
    vec4 cr2 = textureLod(uRockN, vP.xz / 7.0, 1.0);
    float crack = 1.0 - smoothstep(0.55, 0.95, cr2.a);
    vec3 ic = mix(vec3(0.15, 0.215, 0.27), vec3(0.3, 0.38, 0.45), mid.r) + crack * 0.22;
    alb = mix(alb, ic, k);
    flatC = mix(flatC, vec3(0.42, 0.74, 0.9), k);
    det *= 1.0 - 0.82 * k;
    rough = mix(rough, 0.09 + crack * 0.2, k);
    ice = max(ice, k);
  }
  if (vMix.z > 0.01) {
    float k = smoothstep(0.3, 0.55, vMix.z + (mid.g - 0.5) * 0.5);
    vec2 w = vec2(sin(vP.x * 2.3 + vP.z * 5.1 + mid.r * 9.0), cos(vP.x * 2.3 + vP.z * 5.1 + mid.r * 9.0));
    alb = mix(alb, vec3(0.72, 0.5, 0.31) * (0.9 + 0.2 * mid.g), k);
    det = mix(det, det * 0.3 + w * 0.12, k);
    rough = mix(rough, 0.95, k);
  }
#else
  forest = vMix.z;
#endif

  // rocha nos barrancos
  float steep = smoothstep(0.80, 0.66, N0.y + (mid.g - 0.5) * 0.16);
#if MAP == 0
  steep *= smoothstep(0.2, 0.5, big.r + mid.r * 0.3);
#endif
  vec3 rockN = vec3(0.0);
  vec2 ra2 = vP.zy / ${f1(ROCK_M)}, rb2 = vP.xy / ${f1(ROCK_M)};
  if (steep > 0.004) {
    vec3 an = abs(N0);
    float kx = smoothstep(0.35, 0.65, an.x / (an.x + an.z + 1e-4));
    vec4 ra = texture(uRock, ra2), rb = texture(uRock, rb2);
    vec4 na = texture(uRockN, ra2), nb = texture(uRockN, rb2);
    vec4 rc = mix(rb, ra, kx), rn = mix(nb, na, kx);
    vec2 rs2 = slope(rn);
    rockN = -(vec3(0.0, rs2.y, rs2.x) * kx + vec3(rs2.x, rs2.y, 0.0) * (1.0 - kx));
    vec3 rock = rc.rgb * rc.rgb;
#if MAP == 2
    // camadas do arenito seguem a altura do paredão inteiro
    float lay = texture(uNoise, vec2(0.13, vP.y / 34.0 + (big.r - 0.5) * 0.08)).r;
    rock *= mix(vec3(0.72, 0.6, 0.55), vec3(1.25, 1.18, 1.08), smoothstep(0.35, 0.65, lay));
#endif
    alb = mix(alb, rock * (0.8 + 0.4 * big.g), steep);
    rough = mix(rough, rn.b, steep);
    ao = mix(ao, rn.a, steep);
    det *= 1.0 - steep;
    flatC = mix(flatC, MAP == 2 ? vec3(0.78, 0.33, 0.14) : vec3(0.4, 0.46, 0.52), steep);
  }

  // marcas de pneu frescas, gravadas numa textura que acompanha a corrida
  vec2 tc = vP.xz - uTrailC.xy;
  float tw = 1.0 - smoothstep(uTrailC.w - 4.0, uTrailC.w, max(abs(tc.x), abs(tc.y)));
  if (tw > 0.0 && fN > 0.01) {
    vec2 tu = vP.xz * uTrailC.z;
    float e = 0.055 * uTrailC.z;
    vec4 t0 = textureLod(uTrail, tu, 0.0) * tw;
    vec4 t1 = textureLod(uTrail, tu + vec2(e, 0.0), 0.0) * tw;
    vec4 t2 = textureLod(uTrail, tu + vec2(0.0, e), 0.0) * tw;
    vec3 q = vec3(-1.0, -0.32, 0.75);
    float h0 = dot(t0.rgb, q), h1 = dot(t1.rgb, q), h2 = dot(t2.rgb, q);
    float soft = (1.0 - ice * 0.85) * (1.0 - wet) * (1.0 - steep);
    det = mix(det, det * 0.35, t0.r * soft * 0.8);
    det += vec2(h1 - h0, h2 - h0) / 0.055 * 0.05 * soft;
    ao *= 1.0 - 0.22 * t0.r * soft;
#if MAP == 0
    alb = mix(alb, alb * vec3(0.80, 0.85, 0.92), t0.r * soft * 0.9);
    rough = mix(rough, 0.38, t0.r * soft * 0.7);
#elif MAP == 1
    alb = mix(alb, vec3(0.13, 0.058, 0.028), t0.r * soft * 0.75);
    rough = mix(rough, 0.3, t0.r * soft * 0.8);
#else
    alb = mix(alb, alb * vec3(0.78, 0.74, 0.72), t0.r * soft * 0.8);
#endif
  }

  float sss = 0.0, f0 = 0.04, thin = 0.0;
  vec3 tint = vec3(1.0);
#if MAP == 0
  sss = (1.0 - ice * 0.75) * (1.0 - steep);
  thin = 0.1 + 0.55 * bank;
  tint = vec3(1.0, 0.62, 0.5) * 0.85;
  f0 = mix(0.028, 0.035, ice);
#endif

  // água e gelo que espelham
  gMirror = vec4(0.0);
  float lake = smoothstep(0.42, 0.58, vMix.w + (mid.g - 0.5) * 0.25);
  float puddle = smoothstep(0.36, 0.46, vMix.y + (mid.g - 0.5) * 0.75 + (mid.r - 0.5) * 0.4);
  float mirror = 0.0;
  vec2 rip = vec2(0.0);
#if MAP == 0
  if (lake > 0.0) {
    vec4 cr2 = texture(uRockN, vP.xz / 23.0);
    vec4 cr3 = texture(uRockN, R2 * vP.xz / 9.0);
    float crack = (1.0 - smoothstep(0.35, 0.9, cr2.a)) + 0.5 * (1.0 - smoothstep(0.35, 0.8, cr3.a));
    float drift = smoothstep(0.6, 0.8, big.g * 0.6 + mid.r * 0.5);
#ifdef ROAD
    drift = max(drift * 0.7, smoothstep(0.5, 0.85, (1.0 - cr.a) * rw * mid.g * 1.25) * 0.3);
#endif
    vec3 ic = mix(vec3(0.018, 0.034, 0.046), vec3(0.045, 0.078, 0.1), mid.r) + crack * vec3(0.06, 0.072, 0.08);
    vec3 sn = vec3(0.82, 0.86, 0.91);
    float k = lake;
    alb = mix(alb, mix(ic, sn, drift), k);
    flatC = mix(flatC, vec3(0.42, 0.74, 0.9), k);
    det = mix(det, mix(det * 0.05, det * 0.8, drift), k);
    grad *= 1.0 - k;
    rough = mix(rough, mix(0.06 + crack * 0.14, 0.6, drift), k);
    sss = mix(sss, drift, k);
    ao = mix(ao, 1.0, k * (1.0 - drift));
    mirror = k * (1.0 - drift);
    rip = det * 0.05 + (mid.rg - 0.5) * 0.012;
    f0 = mix(f0, 0.24, k * (1.0 - drift));
  }
#elif MAP == 1
  float flow = max(lake, puddle);
  if (flow > 0.0) {
    float river = lake;
    vec2 w = ripple(vP.xz * mix(0.5, 1.4, river), uTime * mix(3.0, 14.0, river)) * mix(0.05, 0.22, river);
    w += rain(vP.xz, uTime) * uWet * 0.1;
    alb = mix(alb, mix(vec3(0.085, 0.04, 0.02), vec3(0.07, 0.055, 0.03), river), flow * 0.94);
    float edge = lake * (1.0 - lake) * 4.0;
    alb = mix(alb, vec3(0.55, 0.52, 0.45), edge * smoothstep(0.45, 0.7, mid.g) * 0.6);
    flatC = mix(flatC, vec3(0.3, 0.6, 0.78), flow);
    det = mix(det, w, flow);
    grad *= 1.0 - flow;
    rough = mix(rough, 0.03, flow);
    ao = mix(ao, 1.0, flow);
    wet = max(wet, flow);
    mirror = flow;
    rip = w * 0.35;
  }
  // barro molhado e poças pequenas nos sulcos
  float damp_ = uWet * (1.0 - flow);
  alb *= 1.0 - 0.38 * damp_;
  rough = mix(rough, max(rough * 0.5, 0.06), damp_ * 0.85);
  f0 = mix(0.035, 0.022, wet);
  if (wet > 0.3) det += rain(vP.xz, uTime) * uWet * 0.12 * wet;
#else
  if (lake > 0.0) {
    // salina: polígonos de sal debaixo de um dedo de água
    vec4 cr2 = texture(uRockN, vP.xz / 13.0);
    float ridge = 1.0 - smoothstep(0.5, 0.95, cr2.a);
    vec2 w = ripple(vP.xz * 0.6, uTime * 2.0) * 0.012;
    alb = mix(alb, mix(vec3(0.60, 0.62, 0.64), vec3(0.86, 0.86, 0.85), ridge) * (0.8 + 0.3 * mid.r), lake);
    flatC = mix(flatC, vec3(0.8, 0.84, 0.88), lake);
    det = mix(det, w + slope(cr2) * 0.1 * ridge, lake);
    grad *= 1.0 - lake;
    rough = mix(rough, mix(0.035, 0.4, ridge * 0.6), lake);
    ao = mix(ao, 1.0, lake);
    mirror = lake * (1.0 - ridge * 0.55);
    rip = w;
    f0 = mix(f0, 0.03, lake);
  }
#endif

#ifdef GALE
  // neve ou areia rasteira: véus compridos que o vento arrasta por cima de tudo
  {
    vec2 q = vec2(dot(vP.xz, uWind.xy), dot(vP.xz, vec2(-uWind.y, uWind.x)));
    float a = texture(uNoise, vec2(q.x / 46.0 - uTime * 0.36, q.y / 7.0)).r;
    float b = texture(uNoise, vec2(q.x / 120.0 - uTime * 0.17, q.y / 26.0 + 0.4)).g;
    float veil = smoothstep(0.44, 0.74, a * 0.62 + b * 0.46) * (1.0 - steep) * fA;
#if MAP == 0
    alb = mix(alb * 0.86, vec3(0.9, 0.93, 0.97), veil);
#else
    alb = mix(alb * 0.92, vec3(0.82, 0.56, 0.33), veil * 0.85);
#endif
    det *= 1.0 - 0.7 * veil;
    rough = mix(rough, 0.95, veil);
  }
#endif

  vec3 n = normalize(vec3(-(grad.x + det.x * fN), 1.0, -(grad.y + det.y * fN)));
  n = normalize(mix(n, normalize(N0 + rockN * fN * 0.8), steep));
#if MAP == 0
  // neve pousada nas saliências da rocha
  if (steep > 0.0) {
    float cap = steep * smoothstep(0.52, 0.72, n.y + (mid.r - 0.5) * 0.3);
    alb = mix(alb, vec3(0.85, 0.88, 0.92), cap);
    rough = mix(rough, 0.6, cap);
    sss = max(sss, cap);
  }
#endif

  if (mirror > 0.0 && uMirrorP.y > 0.5 && abs(vP.y - uMirrorP.x) < 0.4) {
    vec4 q = uMirrorM * vec4(vP.x, uMirrorP.x, vP.z, 1.0);
    vec2 uv = q.xy / q.w;
    float stretch = clamp(9.0 / dist, 0.04, 1.0);
    uv += rip * vec2(0.7, 1.6) * stretch;
    gMirror = vec4(textureLod(uMirror, clamp(uv, 0.002, 0.998), 0.0).rgb, mirror * fR);
  }
  rough = mix(rough, max(rough, 0.45), mirror * (1.0 - fR));

  alb = mix(flatC, alb, fA);
  ao *= 1.0 - 0.4 * forest;

  // sombra de contato embaixo de cada carro
  float under = 1.0, neon = 0.0;
  for (int i = 0; i < 4; i++) {
    vec3 q = vP - uCarA[i].xyz;
    if (dot(q, q) < 16.0) {
      float sn = sin(uCarA[i].w), cs = cos(uCarA[i].w);
      vec2 l = vec2(q.x * cs - q.z * sn, q.x * sn + q.z * cs);
      vec2 b = abs(l) - uFoot.xy;
      float o = length(max(b, 0.0)) + min(max(b.x, b.y), 0.0);
      under = min(under, mix(1.0, 0.2 + 0.8 * smoothstep(-uFoot.z, uFoot.w, o), exp(-max(-q.y, 0.0) * 2.0)));
      if (i == 0) neon = uNeon.a * exp(-max(o, 0.0) * 2.6 - max(-q.y, 0.0) * 1.2);
    }
  }
  ao *= under;

  Surf sf = Surf(alb, rough, 0.0, n, ao, sss, tint, f0, thin);
  float sh = sunShadow(vP, N0, -0.6);
  vec3 col = shade(sf, vP, V, sh);
#if MAP == 0
  // cristais que piscam conforme a câmera passa
  if (dist < 26.0) {
    vec2 g = vP.xz * 46.0;
    vec2 gi = floor(g);
    float h = hash12(gi);
    vec3 rn = normalize(n + (vec3(hash12(gi + 5.0), 0.5, hash12(gi + 11.0)) - 0.5) * 1.1);
    float gl = pow(max(dot(rn, normalize(uSunDir + V)), 0.0), 260.0) * step(0.8, h) * smoothstep(0.5, 0.1, length(fract(g) - 0.5));
    col += uSunCol * gl * 2.6 * sh * (1.0 - smoothstep(10.0, 26.0, dist)) * fR * fN * (1.0 - lake);
  }
#endif
#ifdef HEADS
  col += headlights(vP, n, V, alb, rough) * uHeadOn;
#endif
  col += uNeon.rgb * neon * (alb * 0.9 + 0.1);
  emitPixel(col, gFrac, n, vP);
}
`;

const MOUNT_FS = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2DShadow;
${BASE}${SKY}${LIGHT}${OUT}
in vec3 vP; in vec3 vN; in vec4 vMix; // sol direto, altura relativa, 0, 0
uniform sampler2D uRock, uRockN;
void main() {
  fxBegin(vP);
  vec3 V = normalize(cameraPosition - vP);
  vec3 N0 = normalize(vN);
  float fA = FXV(FX_RUIDO), fN = FXV(FX_NORMAIS);
  vec3 an = abs(N0);
  float kx = smoothstep(0.35, 0.65, an.x / (an.x + an.z + 1e-4));
  vec4 na = texture(uRockN, vP.zy / 260.0), nb = texture(uRockN, vP.xy / 260.0);
  vec4 nc = texture(uRockN, vP.zy / 71.0), nd = texture(uRockN, vP.xy / 71.0);
  vec2 s1 = (mix(nb, na, kx).rg * 2.0 - 1.0) * 1.9 + (mix(nd, nc, kx).rg * 2.0 - 1.0) * 1.1;
  vec3 dn = -(vec3(0.0, s1.y, s1.x) * kx + vec3(s1.x, s1.y, 0.0) * (1.0 - kx));
  vec3 n = normalize(N0 + dn * fN * 0.75);
  vec4 big = texture(uNoise, vP.xz / 700.0);
  vec4 mid = texture(uNoise, vP.xz / 130.0);
  vec4 rk = texture(uRock, vP.xz / 190.0);
  vec3 rock = rk.rgb * rk.rgb;
  float rough = 0.9, sss = 0.0;
#if MAP == 0
  float snow = smoothstep(0.60, 0.74, n.y + (mid.g - 0.5) * 0.34 + (big.r - 0.5) * 0.24);
  vec3 alb = mix(rock * vec3(0.62, 0.6, 0.68), vec3(0.84, 0.87, 0.92), snow);
  vec3 flatC = mix(vec3(0.42, 0.56, 0.66), vec3(0.88, 0.96, 1.0), smoothstep(0.55, 0.75, N0.y));
  // mata escura subindo a encosta
  float wood = smoothstep(0.34, 0.10, vMix.y + (mid.r - 0.5) * 0.3);
  alb = mix(alb, mix(vec3(0.028, 0.036, 0.034), vec3(0.5, 0.54, 0.6), smoothstep(0.45, 0.8, mid.b) * 0.42), wood * 0.9);
  sss = snow * (1.0 - wood);
#elif MAP == 1
  float crown = texture(uNoise, vP.xz / 47.0).b;
  vec3 alb = mix(vec3(0.028, 0.055, 0.015), vec3(0.085, 0.135, 0.032), crown * 0.7 + mid.r * 0.4);
  alb = mix(alb, rock * 0.7, smoothstep(0.6, 0.45, N0.y));
  n = normalize(N0 + vec3(mid.r - 0.5, 0.0, mid.g - 0.5) * 1.2 * fN + vec3(crown - 0.5) * 0.4 * fN);
  vec3 flatC = vec3(0.09, 0.42, 0.12);
#elif MAP == 3
  // mata atlântica por cima e granito escorrido onde é íngreme demais para ela
  float crown = texture(uNoise, vP.xz / 47.0).b;
  vec3 alb = mix(vec3(0.026, 0.05, 0.016), vec3(0.09, 0.135, 0.036), crown * 0.7 + mid.r * 0.4);
  float bare = smoothstep(0.7, 0.52, N0.y + (mid.g - 0.5) * 0.34 + (big.r - 0.5) * 0.24);
  vec4 face = mix(texture(uRock, vP.xy / 210.0), texture(uRock, vP.zy / 210.0), kx);
  alb = mix(alb, face.rgb * face.rgb * 1.15, bare);
  n = normalize(mix(N0 + vec3(mid.r - 0.5, 0.0, mid.g - 0.5) * 1.2 * fN + vec3(crown - 0.5) * 0.4 * fN, N0 + dn * fN * 0.45, bare));
  vec3 flatC = mix(vec3(0.1, 0.42, 0.14), vec3(0.52, 0.5, 0.48), bare);
#else
  float lay = texture(uNoise, vec2(0.13, vP.y / 90.0)).r;
  vec3 alb = mix(vec3(0.42, 0.18, 0.095), vec3(0.72, 0.42, 0.25), smoothstep(0.32, 0.68, lay));
  alb = mix(vec3(0.33, 0.24, 0.11) * (0.7 + 0.6 * mid.r), alb, smoothstep(0.86, 0.7, N0.y));
  alb *= 0.75 + 0.5 * mid.g;
  vec3 flatC = vec3(0.82, 0.42, 0.2);
#endif
  alb = mix(flatC, alb, fA);
  Surf sf = Surf(alb, rough, 0.0, n, 0.85, sss * 0.6, vec3(1.0, 0.7, 0.6), 0.03, 0.0);
  vec3 col = shade(sf, vP, V, mix(1.0, vMix.x, FXV(FX_SOMBRAS)));
  emitPixel(col, 0.0, n, vP);
}
`;

const COLS = [-17, -14, -12, -10.2, -8.8, -7.8, -7.1, -6.5, -5.9, -5.3, -4.7, -4, -3.2, -2.4, -1.6, -0.8, 0,
  0.8, 1.6, 2.4, 3.2, 4, 4.7, 5.3, 5.9, 6.5, 7.1, 7.8, 8.8, 10.2, 12, 14, 17];
const ROW = 1.5;
const CHUNK = 60;

const bell = (t) => {
  const c = 1 - clamp(t * t, 0, 1);
  return c * c;
};

function patchMix(track, s, d, px, pz, out) {
  out[0] = 0;
  out[1] = 0;
  out[2] = 0;
  for (const p of track.patches) {
    if (Math.abs(p.s - s) > p.ls) continue;
    const m = bell((s - p.s) / p.ls) * bell((d - p.d) / (p.ld * 1.25));
    const k = p.type === 'gelo' ? 0 : p.type === 'poca' ? 1 : 2;
    out[k] = Math.max(out[k], Math.min(1, m * 1.15));
  }
  out[3] = track.mirror(px, pz);
}

/** faixa detalhada da pista, em pedaços de 60 m para o que está fora da tela não ser desenhado. */
export function buildRibbon(track, group, material) {
  const rows = Math.floor(track.length / ROW);
  const nc = COLS.length;
  const pos = new Float32Array((rows + 1) * nc * 3);
  const p = {};
  for (let j = 0; j <= rows; j++) {
    const s = Math.min(j * ROW, track.length - 0.01);
    for (let c = 0; c < nc; c++) {
      const d = COLS[c];
      track.toWorld(s, d, p);
      const o = (j * nc + c) * 3;
      pos[o] = p.x;
      pos[o + 1] = Math.abs(d) > 13.9 ? track.terrainAt(p.x, p.z) : track.roadAt(s, d, p.x, p.z);
      pos[o + 2] = p.z;
    }
  }
  const nor = new Float32Array(pos.length);
  for (let j = 0; j <= rows; j++) {
    const ja = Math.max(0, j - 1) * nc;
    const jb = Math.min(rows, j + 1) * nc;
    for (let c = 0; c < nc; c++) {
      const ca = Math.max(0, c - 1);
      const cb = Math.min(nc - 1, c + 1);
      const a = (ja + c) * 3;
      const b = (jb + c) * 3;
      const e = (j * nc + ca) * 3;
      const f = (j * nc + cb) * 3;
      const ux = pos[b] - pos[a];
      const uy = pos[b + 1] - pos[a + 1];
      const uz = pos[b + 2] - pos[a + 2];
      const vx = pos[f] - pos[e];
      const vy = pos[f + 1] - pos[e + 1];
      const vz = pos[f + 2] - pos[e + 2];
      let nx = vy * uz - vz * uy;
      let ny = vz * ux - vx * uz;
      let nz = vx * uy - vy * ux;
      const l = Math.hypot(nx, ny, nz) || 1;
      if (ny < 0) {
        nx = -nx;
        ny = -ny;
        nz = -nz;
      }
      const o = (j * nc + c) * 3;
      nor[o] = nx / l;
      nor[o + 1] = ny / l;
      nor[o + 2] = nz / l;
    }
  }
  const per = Math.round(CHUNK / ROW);
  const mixv = [0, 0, 0, 0];
  for (let j0 = 0; j0 < rows; j0 += per) {
    const j1 = Math.min(rows, j0 + per);
    const count = (j1 - j0 + 1) * nc;
    const gp = pos.slice(j0 * nc * 3, (j1 + 1) * nc * 3);
    const gn = nor.slice(j0 * nc * 3, (j1 + 1) * nc * 3);
    const road = new Float32Array(count * 4);
    const mix = new Float32Array(count * 4);
    const idx = [];
    for (let j = j0; j <= j1; j++) {
      const s = Math.min(j * ROW, track.length - 0.01);
      const i = clamp(Math.round(s), 0, track.n - 1);
      for (let c = 0; c < nc; c++) {
        const v = (j - j0) * nc + c;
        road.set([s, COLS[c], track.hw[i], track.th[i]], v * 4);
        patchMix(track, s, COLS[c], gp[v * 3], gp[v * 3 + 2], mixv);
        mix.set(mixv, v * 4);
        if (j < j1 && c < nc - 1) idx.push(v, v + 1, v + nc, v + 1, v + nc + 1, v + nc);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(gp, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(gn, 3));
    g.setAttribute('aRoad', new THREE.BufferAttribute(road, 4));
    g.setAttribute('aMix', new THREE.BufferAttribute(mix, 4));
    g.setIndex(idx);
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, material);
    mesh.matrixAutoUpdate = false;
    mesh.renderOrder = 2;
    group.add(mesh);
  }
}

const TC = 96;

/** terreno em volta, mais fino perto da pista. `shade(x, z)` = quanto a mata fecha o céu ali. */
export function* buildTerrain(track, group, material, shade) {
  const { minX, maxX, minZ, maxZ } = track.bounds;
  const nx = Math.ceil((maxX - minX) / TC);
  const nz = Math.ceil((maxZ - minZ) / TC);
  const loc = {};
  // paredão é íngreme demais para a malha de 6 m: a crista vira dente de serra
  const fine = track.map.id === 'chapada' ? 4 : 6;
  for (let cz = 0; cz < nz; cz++) {
    for (let cx = 0; cx < nx; cx++) {
      const x0 = minX + cx * TC;
      const z0 = minZ + cz * TC;
      let near = Infinity;
      for (let a = 0; a <= 2; a++) for (let b = 0; b <= 2; b++) near = Math.min(near, track.farDist(x0 + (a * TC) / 2, z0 + (b * TC) / 2));
      if (near > 430) continue;
      const cell = near < 105 ? fine : near < 230 ? 12 : 24;
      const m = TC / cell;
      const w = m + 3;
      const hs = new Float32Array(w * w);
      const lay = near < 90;
      for (let j = 0; j < w; j++) {
        for (let i = 0; i < w; i++) {
          const px = x0 + (i - 1) * cell;
          const pz = z0 + (j - 1) * cell;
          hs[i + j * w] = track.terrainAt(px, pz);
        }
      }
      const count = (m + 1) * (m + 1) + (m + 1) * 4;
      const pos = new Float32Array(count * 3);
      const nor = new Float32Array(count * 3);
      const mix = new Float32Array(count * 4);
      const idx = [];
      let v = 0;
      const put = (i, j, drop) => {
        const px = x0 + i * cell;
        const pz = z0 + j * cell;
        const k = i + 1 + (j + 1) * w;
        let y = hs[k];
        if (lay) {
          track.locate(px, pz, loc, 2);
          if (loc.dist < 20) y -= 1.1 * (1 - smooth(12.6, 18, loc.dist));
        }
        pos.set([px, y - drop, pz], v * 3);
        const dx = (hs[k + 1] - hs[k - 1]) / (2 * cell);
        const dz = (hs[k + w] - hs[k - w]) / (2 * cell);
        const l = Math.hypot(dx, 1, dz);
        nor.set([-dx / l, 1 / l, -dz / l], v * 3);
        mix.set([0, 0, shade ? shade(px, pz) : 0, track.mirror(px, pz)], v * 4);
        return v++;
      };
      for (let j = 0; j <= m; j++) for (let i = 0; i <= m; i++) put(i, j, 0);
      for (let j = 0; j < m; j++) {
        for (let i = 0; i < m; i++) {
          const a = i + j * (m + 1);
          // corta o quadrado na diagonal mais nivelada, para a aresta seguir a crista
          const k = i + 1 + (j + 1) * w;
          if (Math.abs(hs[k] - hs[k + w + 1]) < Math.abs(hs[k + 1] - hs[k + w])) idx.push(a, a + m + 1, a + m + 2, a, a + m + 2, a + 1);
          else idx.push(a, a + m + 1, a + 1, a + 1, a + m + 1, a + m + 2);
        }
      }
      // saia nas bordas, para não abrir fresta entre pedaços de resolução diferente
      const drop = cell * 0.35;
      const edge = (f, flip) => {
        const start = v;
        for (let k = 0; k <= m; k++) put(...f(k), drop);
        for (let k = 0; k < m; k++) {
          const [i0, j0] = f(k);
          const [i1, j1] = f(k + 1);
          const a = i0 + j0 * (m + 1);
          const b = i1 + j1 * (m + 1);
          if (flip) idx.push(a, b, start + k, b, start + k + 1, start + k);
          else idx.push(a, start + k, b, b, start + k, start + k + 1);
        }
      };
      edge((k) => [k, 0], true);
      edge((k) => [k, m], false);
      edge((k) => [0, k], false);
      edge((k) => [m, k], true);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      g.setAttribute('aMix', new THREE.BufferAttribute(mix, 4));
      g.setIndex(idx);
      g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, material);
      mesh.matrixAutoUpdate = false;
      mesh.renderOrder = 2;
      mesh.userData.near = near;
      group.add(mesh);
    }
    yield (cz + 1) / nz;
  }
}

/** altura das montanhas do fundo. `out` = metros além do fim do terreno próximo. */
function mountainHeight(kind, px, pz, out, seed) {
  const rise = smooth(60, 1500, out);
  const far = smooth(200, 2600, out);
  if (kind === 'serra') {
    // maciços largos com crista quebrada; detalhe menor que a malha viraria agulha
    const mass = smooth(-0.3, 0.42, noise2(px / 1900 + seed, pz / 1900 + 4));
    const r = ridge2(px / 1250 + seed, pz / 1250, 4);
    const crag = ridge2(px / 460 + 7, pz / 460 + seed, 3);
    return rise * (60 + far * (120 + 760 * mass * (0.42 + 0.58 * r) + 240 * mass * crag) + 90 * fbm2(px / 520, pz / 520, 3));
  }
  if (kind === 'mata') {
    const r = ridge2(px / 1200 + seed, pz / 1200, 5);
    return rise * (60 + 480 * r * far + 90 * fbm2(px / 300, pz / 300, 4));
  }
  // mesas de topo reto
  const n = noise2(px / 900 + seed, pz / 900) + 0.35 * noise2(px / 260, pz / 260);
  const t = smooth(0.02, 0.2, n);
  const t2 = smooth(0.3, 0.42, n);
  const talus = smooth(-0.35, 0.05, n);
  return rise * (20 + 60 * talus + 165 * t + 95 * t2 + 10 * noise2(px / 90, pz / 90)) * (0.4 + 0.6 * far);
}

/** anel de montanhas: malha polar que começa onde o terreno próximo termina. */
export function buildMountains(track, group, material, sun) {
  const { minX, maxX, minZ, maxZ } = track.bounds;
  const cx = (minX + maxX) / 2;
  const cz = (minZ + maxZ) / 2;
  const seed = track.route.seed * 0.31;
  const kind = track.map.id;
  let base = 0;
  for (let i = 0; i < track.n; i += 50) base += track.y[i];
  base /= Math.ceil(track.n / 50);
  // quem corre na crista olha as montanhas de cima: o pé delas fica no fundo do vale
  const { crest } = track.route;
  if (crest) base = track.y[track.startS] - 110;
  const R0 = 60;
  const cols = 340;
  const rows = 54;
  const edgeAt = (ax, az) => {
    // distância do centro até onde a grade de terreno próximo acaba nesta direção
    let r = Math.hypot(maxX - minX, maxZ - minZ) / 2;
    for (; r > 80; r -= 24) {
      const x = cx + ax * r;
      const z = cz + az * r;
      if (x > minX && x < maxX && z > minZ && z < maxZ && track.farDist(x, z) < 395) break;
    }
    return r;
  };
  /** visto do alto aparece tudo: aqui a montanha nasce pela distância até a estrada, que não dá salto de um ângulo para o outro. */
  const beyond = (x, z, out) => {
    if (!crest) return out;
    let d2 = Infinity;
    for (let i = 0; i < track.n; i += 12) d2 = Math.min(d2, (x - track.x[i]) ** 2 + (z - track.z[i]) ** 2);
    return Math.min(out, Math.sqrt(d2) - 380);
  };
  const height = (x, z, polar) => {
    const out = beyond(x, z, polar);
    const inside = x > minX && x < maxX && z > minZ && z < maxZ;
    const h0 = inside ? track.terrainAt(x, z) : null;
    const h1 = base + 26 + mountainHeight(kind, x, z, Math.max(0, out), seed);
    if (h0 === null) return h1;
    return lerp(h0, h1, smooth(0, 170, out));
  };
  const pos = new Float32Array((cols + 1) * rows * 3);
  const outs = new Float32Array((cols + 1) * rows);
  for (let i = 0; i <= cols; i++) {
    const a = ((i % cols) / cols) * Math.PI * 2;
    const ax = Math.sin(a);
    const az = Math.cos(a);
    const e = edgeAt(ax, az);
    for (let j = 0; j < rows; j++) {
      const t = j / (rows - 1);
      const out = -R0 + 4200 * t * t * 0.86 + 420 * t;
      const x = cx + ax * (e + out);
      const z = cz + az * (e + out);
      const o = (i * rows + j) * 3;
      pos[o] = x;
      pos[o + 1] = height(x, z, out) - (out < 40 ? 2.5 : 0);
      pos[o + 2] = z;
      outs[i * rows + j] = out;
    }
  }
  const idx = [];
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows - 1; j++) {
      const a = i * rows + j;
      idx.push(a, a + 1, a + rows, a + 1, a + rows + 1, a + rows);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const nor = g.getAttribute('normal');
  for (let j = 0; j < rows; j++) for (let c = 0; c < 3; c++) nor.array[(cols * rows + j) * 3 + c] = nor.array[j * 3 + c];
  // sol direto: marcha pela própria malha em direção ao sol para projetar a sombra de um pico no outro
  const mix = new Float32Array((cols + 1) * rows * 4);
  const probe = (x, z) => {
    const dx = x - cx;
    const dz = z - cz;
    const r = Math.hypot(dx, dz);
    const e = edgeAt(dx / r, dz / r);
    return r < e ? -1e3 : base + 26 + mountainHeight(kind, x, z, Math.max(0, beyond(x, z, r - e)), seed);
  };
  const top = { serra: 900, mata: 420, chapada: 300 }[kind];
  for (let v = 0; v < (cols + 1) * rows; v++) {
    const x = pos[v * 3];
    const y = pos[v * 3 + 1];
    const z = pos[v * 3 + 2];
    let vis = 1;
    if (outs[v] > 200) {
      for (const step of [90, 200, 360, 600, 950, 1500]) {
        const over = probe(x + sun.x * step, z + sun.z * step) - (y + sun.y * step);
        vis = Math.min(vis, 1 - smooth(-6, 45, over));
        if (vis <= 0) break;
      }
    }
    mix[v * 4] = vis;
    mix[v * 4 + 1] = clamp((y - base) / top, 0, 1);
  }
  g.setAttribute('aMix', new THREE.BufferAttribute(mix, 4));
  // em fatias, como uma pizza: só entra no desenho o pedaço do horizonte que a câmera vê
  const slices = 20;
  const wide = cols / slices;
  return Array.from({ length: slices }, (_, k) => {
    const part = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(g.attributes)) part.setAttribute(name, a);
    const each = (rows - 1) * 6 * wide;
    part.setIndex(new THREE.BufferAttribute(new Uint16Array(idx.slice(k * each, (k + 1) * each)), 1));
    const mesh = new THREE.Mesh(part, material);
    mesh.matrixAutoUpdate = false;
    mesh.frustumCulled = false;
    mesh.renderOrder = 5;
    group.add(mesh);
    // cantos da fatia vistos de cima
    const rim = [];
    for (let i = k * wide; i <= (k + 1) * wide; i++) for (const j of [0, rows - 1]) rim.push(pos[(i * rows + j) * 3], pos[(i * rows + j) * 3 + 2]);
    return { mesh, rim };
  });
}

/** materiais do chão. `G` = valores compartilhados por todos os shaders. */
export function groundMaterials(G, own, mapIndex, { heads, blockers, taps, gale }) {
  const defines = { MAP: mapIndex, BLOCKERS: blockers, TAPS: taps };
  if (heads) defines.HEADS = heads;
  if (gale) defines.GALE = 1;
  const make = (extra, fragmentShader) => new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader, uniforms: { ...G, ...own }, defines: { ...defines, ...extra },
  });
  const far = make({}, MOUNT_FS);
  // na cidade o chão é outro: só o morro lá atrás vem daqui
  return mapIndex === 3 ? { far } : { road: make({ ROAD: 1 }, FS), land: make({}, FS), far };
}
