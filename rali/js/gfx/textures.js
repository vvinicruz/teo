/**
 * texturas fabricadas na hora com ruído procedural (técnicas 1, 2 e 3 do vídeo).
 * cada piso vira três coisas: cor, relevo (mapa de normais) e rugosidade. nenhum arquivo de imagem.
 */
import * as THREE from '../../vendor/three-0.187.0.min.js';
import { BASE, TILE_NOISE } from './glsl.js';

export const ROAD_W = 13; // metros cobertos pela largura da textura da pista
export const ROAD_L = 40; // metros até a textura da pista repetir
export const SIDE_M = 6;
export const ROCK_M = 9;

/** funções que descrevem cada piso: h = altura em metros. */
const SURFACES = /* glsl */ `
struct Mat { float h; vec3 alb; float rough; float mask; };

float track1(vec2 m, float c, float amp, float n, float ph, out float tread) {
  float cx = c + amp * sin(TAU * (n * m.y / ${ROAD_L.toFixed(1)}) + ph) + 0.05 * sin(TAU * (3.0 * m.y / ${ROAD_L.toFixed(1)}) + ph * 2.0);
  float best = 9.0;
  float e1 = m.x - cx - 0.77;
  float e2 = m.x - cx + 0.77;
  float e = abs(e1) < abs(e2) ? e1 : e2;
  best = abs(e);
  float zig = fract(m.y * 10.0 + abs(e) * 9.0);
  tread = smoothstep(0.12, 0.3, zig) * (1.0 - smoothstep(0.62, 0.8, zig));
  return best;
}

#if MAP == 0
// ------------------------------------------------------------------ neve
Mat side(vec2 uv) {
  Mat m;
  float big = fb(uv, ivec2(3), 4);
  float wind = fb(vec2(uv.x + 0.05 * sin(TAU * uv.y), uv.y), ivec2(5, 22), 4);
  float grain = fb(uv, ivec2(96), 3);
  float crumb = 1.0 - cell(uv, ivec2(34), 1.0).x;
  float lumps = smoothstep(0.52, 0.95, crumb) * smoothstep(0.05, 0.5, gn(uv * 9.0, ivec2(9)));
  m.h = big * 0.075 + wind * 0.02 + grain * 0.0045 + lumps * 0.022;
  float tone = 0.5 + 0.5 * fb(uv, ivec2(7), 4);
  m.alb = mix(vec3(0.80, 0.845, 0.905), vec3(0.925, 0.94, 0.955), tone);
  m.rough = 0.62 - 0.16 * smoothstep(-0.3, 0.5, wind);
  m.mask = 0.0;
  return m;
}
Mat road(vec2 m2) {
  Mat m;
  vec2 uv = vec2(m2.x / ${ROAD_W.toFixed(1)}, m2.y / ${ROAD_L.toFixed(1)});
  float ax = abs(m2.x);
  float big = fb(uv, ivec2(5, 14), 4);
  float mid = fb(uv, ivec2(30, 92), 4);
  float grain = fb(uv, ivec2(180, 560), 2);
  // a neve raspada pelos carros forma riscos compridos no sentido da pista
  float scrape = fb(uv, ivec2(120, 9), 4);
  float zone = smoothstep(4.4, 2.6, ax);
  float h = big * 0.034 + mid * 0.012 + grain * 0.0035 + scrape * 0.012 * zone;
  float press = 0.0, treads = 0.0;
  for (int k = 0; k < 9; k++) {
    float fk = float(k);
    float c = (h1(ivec2(k, 1)) - 0.5) * 5.6;
    float amp = 0.12 + 0.42 * h1(ivec2(k, 2));
    float ph = TAU * h1(ivec2(k, 3));
    float t;
    float e = track1(m2, c, amp, 1.0, ph, t);
    float fresh = 0.2 + 0.8 * h1(ivec2(k, 4)) * h1(ivec2(k, 4));
    // a marca aparece e some ao longo do caminho
    fresh *= 0.35 + 0.65 * smoothstep(-0.25, 0.3, gn(vec2(fk * 3.7, uv.y * 5.0), ivec2(64, 5)));
    float inside = 1.0 - smoothstep(0.085, 0.13, e + 0.02 * mid);
    float rim = exp(-pow((e - 0.16) / 0.035, 2.0));
    h = mix(h, min(h, -0.02) - 0.006 * t, inside * fresh * 0.85);
    h += rim * 0.009 * fresh * (0.6 + mid);
    press = max(press, inside * fresh);
    treads = max(treads, inside * t * fresh);
  }
  h += smoothstep(3.4, 4.8, ax) * 0.05 * (0.6 + big);
  float worn = zone * (0.36 + press * 0.4) + big * 0.7 + mid * 0.34 + scrape * 0.3;
  float ice = smoothstep(0.56, 0.92, worn);
  h = mix(h, h * 0.45 - 0.014, ice);
  vec3 snow = mix(vec3(0.78, 0.82, 0.88), vec3(0.90, 0.92, 0.945), sat(0.5 + big + mid * 0.5));
  vec3 packed = vec3(0.70, 0.75, 0.825) * (0.96 + 0.16 * mid);
  vec3 iceCol = mix(vec3(0.40, 0.46, 0.54), vec3(0.54, 0.60, 0.67), sat(0.5 + mid * 1.4));
  m.alb = mix(snow, packed, sat(press * 0.8 + zone * 0.25 * sat(0.5 + scrape * 2.0)));
  m.alb = mix(m.alb, iceCol, ice * 0.8);
  m.alb *= 1.0 - treads * 0.05;
  m.h = h;
  m.rough = mix(mix(0.6, 0.42, press), 0.16 + 0.14 * sat(0.5 + mid), ice);
  m.mask = ice;
  return m;
}
Mat rock(vec2 uv) {
  Mat m;
  vec2 w = 0.05 * vec2(fb(uv, ivec2(6), 4), fb(uv + 0.5, ivec2(6), 4));
  vec4 c = cell(uv + w, ivec2(5, 7), 0.95);
  vec4 c2 = cell(uv + w * 1.6 + 0.3, ivec2(13, 17), 1.0);
  float n = fb(uv, ivec2(9), 6);
  float crack = mix(1.0, smoothstep(0.0, 0.07, c.y - c.x), smoothstep(-0.2, 0.25, gn(uv * 4.0, ivec2(4))));
  crack *= mix(1.0, smoothstep(0.0, 0.1, c2.y - c2.x), 0.35);
  float facet = c.x * (0.5 + c.w) * 0.1 + c2.x * 0.035;
  m.h = 0.12 * c.z + facet + n * 0.17 - (1.0 - crack) * 0.07;
  float tone = 0.5 + n + (c.z - 0.5) * 0.35;
  m.alb = mix(vec3(0.185, 0.19, 0.205), vec3(0.40, 0.395, 0.39), sat(tone)) * (0.5 + 0.5 * crack);
  m.rough = 0.78;
  m.mask = 0.0;
  return m;
}
#elif MAP == 1
// ------------------------------------------------------------------ mata
Mat side(vec2 uv) {
  Mat m;
  float big = fb(uv, ivec2(4), 5);
  float soil = fb(uv, ivec2(40), 4);
  m.h = big * 0.09 + soil * 0.014;
  m.alb = mix(vec3(0.085, 0.055, 0.032), vec3(0.17, 0.105, 0.06), sat(0.5 + soil + big));
  m.rough = 0.86;
  // camadas de folhas secas
  for (int k = 0; k < 4; k++) {
    ivec2 per = ivec2(26 + k * 5);
    vec2 q = uv + vec2(0.37, 0.61) * float(k);
    vec2 p = q * vec2(per);
    ivec2 i = ivec2(floor(p));
    vec2 f = fract(p) - 0.5;
    ivec2 w = iw(i, per);
    float keep = step(0.3, h1(w + 31 * k));
    float a = TAU * h1(w + 57 + k);
    vec2 o = (h2(w + 11 * k) - 0.5) * 0.4;
    vec2 r = mat2(cos(a), -sin(a), sin(a), cos(a)) * (f - o);
    float len = 0.42, wid = 0.15 + 0.07 * h1(w + 5);
    float x = r.x / len;
    float leaf = 1.0 - smoothstep(0.8, 1.0, abs(r.y) / (wid * max(1.0 - x * x, 0.0) + 1e-3));
    leaf *= step(abs(x), 1.0) * keep;
    float vein = 1.0 - 0.35 * smoothstep(0.03, 0.0, abs(r.y));
    float t = h1(w + 99 + k);
    vec3 c = t < 0.4 ? mix(vec3(0.25, 0.13, 0.055), vec3(0.38, 0.21, 0.085), h1(w + 3))
      : t < 0.72 ? mix(vec3(0.17, 0.09, 0.045), vec3(0.26, 0.15, 0.07), h1(w + 4))
      : mix(vec3(0.12, 0.17, 0.04), vec3(0.28, 0.30, 0.07), h1(w + 6));
    m.alb = mix(m.alb, c * vein, leaf);
    m.h = mix(m.h, big * 0.09 + 0.012 + 0.012 * float(k) + 0.012 * x * x + 0.01 * r.y, leaf);
    m.rough = mix(m.rough, 0.5 + 0.2 * t, leaf);
  }
  float moss = smoothstep(0.08, 0.42, fb(uv + 0.3, ivec2(5), 5));
  m.alb = mix(m.alb, mix(vec3(0.07, 0.115, 0.022), vec3(0.17, 0.235, 0.05), sat(0.5 + soil * 1.4)), moss * 0.82);
  m.h += moss * (0.02 + 0.014 * soil);
  m.rough = mix(m.rough, 0.95, moss);
  m.mask = moss;
  return m;
}
Mat road(vec2 m2) {
  Mat m;
  vec2 uv = vec2(m2.x / ${ROAD_W.toFixed(1)}, m2.y / ${ROAD_L.toFixed(1)});
  float ax = abs(m2.x);
  float big = fb(uv, ivec2(5, 15), 5);
  float mid = fb(uv, ivec2(30, 92), 4);
  float grain = fb(uv, ivec2(150, 460), 3);
  float clod = 1.0 - cell(uv, ivec2(66, 203), 1.0).x;
  float h = big * 0.075 + mid * 0.024 + grain * 0.006 + smoothstep(0.55, 0.9, clod) * 0.013;
  float press = 0.0, treads = 0.0;
  for (int k = 0; k < 7; k++) {
    float c = k < 3 ? (float(k) - 1.0) * 1.55 : (h1(ivec2(k, 1)) - 0.5) * 5.4;
    float t;
    float e = track1(m2, c, 0.1 + 0.34 * h1(ivec2(k, 2)), 1.0, TAU * h1(ivec2(k, 3)), t);
    float fresh = (k < 3 ? 0.75 : 0.35) + 0.3 * h1(ivec2(k, 9));
    fresh *= 0.45 + 0.55 * smoothstep(-0.25, 0.3, gn(vec2(float(k) * 3.7, uv.y * 5.0), ivec2(64, 5)));
    float inside = 1.0 - smoothstep(0.1, 0.2, e + 0.06 * mid);
    float rim = exp(-pow((e - 0.25) / 0.06, 2.0));
    h = mix(h, min(h, -0.062 * fresh) - 0.013 * t * fresh, inside * 0.9);
    h += rim * 0.032 * fresh * (0.7 + mid * 1.4);
    press = max(press, inside * fresh);
    treads = max(treads, inside * t * fresh);
  }
  h += smoothstep(3.4, 4.7, ax) * 0.05 * (1.0 + mid);
  // água parada nos lugares mais baixos: superfície lisa, que vira espelho
  float level = -0.066 + 0.03 * fb(uv + 0.17, ivec2(3, 5), 3);
  float wet = smoothstep(0.012, -0.006, h - level) * smoothstep(5.0, 4.0, ax);
  float damp_ = smoothstep(0.09, 0.0, h - level);
  h = mix(h, level, wet);
  vec3 dry = mix(vec3(0.30, 0.135, 0.062), vec3(0.46, 0.225, 0.11), sat(0.5 + mid * 1.2 + big));
  vec3 mud = mix(vec3(0.145, 0.062, 0.03), vec3(0.225, 0.10, 0.05), sat(0.5 + mid));
  m.alb = mix(dry, mud, damp_);
  m.alb *= 1.0 - treads * 0.16;
  m.alb = mix(m.alb, vec3(0.10, 0.048, 0.024), wet);
  m.h = h;
  m.rough = mix(mix(0.82, 0.36, damp_), 0.035, wet);
  m.mask = wet;
  return m;
}
Mat rock(vec2 uv) {
  Mat m;
  vec2 w = 0.06 * vec2(fb(uv, ivec2(5), 4), fb(uv + 0.5, ivec2(5), 4));
  vec4 c = cell(uv + w, ivec2(4, 6), 0.95);
  float n = fb(uv, ivec2(8), 6);
  float crack = mix(1.0, smoothstep(0.0, 0.08, c.y - c.x), smoothstep(-0.15, 0.3, gn(uv * 4.0, ivec2(4))));
  m.h = 0.1 * c.z + c.x * 0.08 + 0.18 * n - 0.07 * (1.0 - crack);
  m.alb = mix(vec3(0.085, 0.078, 0.07), vec3(0.22, 0.2, 0.175), sat(0.5 + n * 1.3));
  float moss = smoothstep(-0.05, 0.32, fb(uv + 0.4, ivec2(5), 5));
  m.alb = mix(m.alb, vec3(0.10, 0.15, 0.032) * (0.8 + n), moss * 0.85) * (0.55 + 0.45 * crack);
  m.h += moss * 0.03;
  m.rough = mix(0.45, 0.95, moss);
  m.mask = moss;
  return m;
}
#elif MAP == 3
// ------------------------------------------------------------------ cidade
/** pedra portuguesa: pedrinhas de um palmo, quase brancas. a máscara é o tom de cada uma. */
Mat side(vec2 uv) {
  Mat m;
  float big = fb(uv, ivec2(4), 4);
  vec2 w = 0.0016 * vec2(fb(uv, ivec2(40), 3), fb(uv + 0.5, ivec2(40), 3));
  vec4 c = cell(uv + w, ivec2(72), 0.62);
  float gap = smoothstep(0.02, 0.17, c.y - c.x);
  float grain = fb(uv, ivec2(150), 3);
  m.h = gap * 0.007 * (0.8 + 0.4 * c.z) + big * 0.012 + grain * 0.0012;
  m.alb = mix(vec3(0.17, 0.15, 0.125), mix(vec3(0.56, 0.54, 0.5), vec3(0.76, 0.745, 0.71), c.z) * (0.9 + 0.2 * grain + 0.14 * big), gap);
  m.rough = mix(0.95, 0.62, gap);
  m.mask = c.z;
  return m;
}
/** asfalto: brita miúda, remendo, trinca e mancha de óleo. a máscara é o quanto o chão é liso. */
Mat road(vec2 m2) {
  Mat m;
  vec2 uv = vec2(m2.x / ${ROAD_W.toFixed(1)}, m2.y / ${ROAD_L.toFixed(1)});
  float big = fb(uv, ivec2(3, 9), 5);
  float mid = fb(uv, ivec2(26, 80), 4);
  vec4 g = cell(uv, ivec2(260, 800), 1.0);
  float stone = (1.0 - smoothstep(0.1, 0.62, g.x));
  float patchy = smoothstep(0.62, 0.66, h1(ivec2(floor(uv.y * 5.0), floor(uv.x * 2.0 + 0.5) + 40.0))) * step(0.06, fract(uv.y * 5.0)) * step(fract(uv.y * 5.0), 0.62);
  vec2 w = 0.02 * vec2(fb(uv, ivec2(18, 55), 4), 0.33 * fb(uv + 0.5, ivec2(18, 55), 4));
  vec4 c = cell(uv + w, ivec2(4, 12), 1.0);
  float crack = (1.0 - smoothstep(0.0, 0.012, c.y - c.x)) * smoothstep(-0.02, 0.22, gn(uv * vec2(3.0, 9.0), ivec2(3, 9)));
  float oil = smoothstep(0.16, 0.5, fb(uv + 0.3, ivec2(7, 21), 4)) * smoothstep(1.9, 0.5, abs(abs(m2.x) - 3.4));
  m.h = stone * 0.0022 * (0.4 + g.z) + mid * 0.004 + big * 0.012 - crack * 0.012 + patchy * 0.004;
  vec3 tar = mix(vec3(0.082, 0.083, 0.088), vec3(0.135, 0.133, 0.13), sat(0.5 + big * 1.3 + mid * 0.4));
  m.alb = mix(tar, tar * 0.72, patchy) * (0.82 + 0.5 * stone * g.w) * (1.0 - 0.55 * crack) * (1.0 - 0.34 * oil);
  m.rough = mix(0.86, 0.7, patchy) - 0.22 * oil;
  m.mask = oil;
  m.h += 0.0;
  return m;
}
/** granito dos morros do rio: liso, escorrido de preto, com fresta comprida. */
Mat rock(vec2 uv) {
  Mat m;
  float big = fb(uv, ivec2(3), 5);
  float run = fb(vec2(uv.x, uv.y), ivec2(26, 2), 5);
  float n = fb(uv, ivec2(14), 5);
  m.h = big * 0.3 + run * 0.05 + n * 0.06;
  float stain = smoothstep(-0.05, 0.4, run + big * 0.5);
  m.alb = mix(vec3(0.42, 0.385, 0.35), vec3(0.2, 0.185, 0.175), stain) * (0.86 + 0.3 * n);
  m.rough = 0.84;
  m.mask = 0.0;
  return m;
}
#else
// ------------------------------------------------------------------ chapada
Mat side(vec2 uv) {
  Mat m;
  float big = fb(uv, ivec2(3), 5);
  float fine = fb(uv, ivec2(60), 4);
  float ripple = fb(vec2(uv.x + 0.03 * sin(TAU * uv.y * 2.0), uv.y), ivec2(9, 40), 3);
  m.h = big * 0.06 + ripple * 0.016 + fine * 0.006;
  m.alb = mix(vec3(0.36, 0.15, 0.075), vec3(0.6, 0.335, 0.19), sat(0.5 + big * 1.0 + fine * 0.5));
  // capim seco rasteiro em manchas
  float dry = smoothstep(0.02, 0.3, fb(uv + 0.6, ivec2(5), 5)) * (0.55 + 0.9 * sat(0.5 + fine));
  m.alb = mix(m.alb, mix(vec3(0.24, 0.17, 0.07), vec3(0.42, 0.32, 0.15), sat(0.5 + fine * 1.4)), sat(dry) * 0.75);
  m.rough = 0.92;
  for (int k = 0; k < 3; k++) {
    ivec2 per = ivec2(18 + k * 22);
    vec4 c = cell(uv + 0.21 * float(k), per, 0.9);
    float r = 0.16 + 0.22 * c.w;
    float has = step(0.72 + 0.06 * float(k), c.z);
    float st = has * (1.0 - smoothstep(r * 0.82, r, c.x));
    float dome = has * sqrt(max(1.0 - (c.x * c.x) / (r * r), 0.0)) * r * ${SIDE_M.toFixed(1)} / float(per.x) * 0.9;
    vec3 sc = mix(vec3(0.27, 0.15, 0.10), vec3(0.62, 0.47, 0.36), fract(c.z * 7.3));
    m.alb = mix(m.alb, sc * (0.85 + fine * 0.5), st);
    m.h = max(m.h, mix(m.h, big * 0.06 + dome, st));
    m.rough = mix(m.rough, 0.7, st);
  }
  m.mask = 0.0;
  return m;
}
Mat road(vec2 m2) {
  Mat m;
  vec2 uv = vec2(m2.x / ${ROAD_W.toFixed(1)}, m2.y / ${ROAD_L.toFixed(1)});
  float ax = abs(m2.x);
  float big = fb(uv, ivec2(5, 15), 5);
  float mid = fb(uv, ivec2(34, 104), 4);
  float grain = fb(uv, ivec2(170, 520), 3);
  float wash = sin(TAU * (52.0 * uv.y) + big * 5.0) * smoothstep(-0.1, 0.35, gn(uv * vec2(2.0, 4.0), ivec2(2, 4)));
  float h = big * 0.05 + mid * 0.012 + grain * 0.004 + wash * 0.007;
  float press = 0.0, treads = 0.0;
  for (int k = 0; k < 8; k++) {
    float c = k < 2 ? (float(k) - 0.5) * 2.4 : (h1(ivec2(k, 1)) - 0.5) * 5.6;
    float t;
    float e = track1(m2, c, 0.1 + 0.4 * h1(ivec2(k, 2)), 1.0, TAU * h1(ivec2(k, 3)), t);
    float fresh = k < 2 ? 0.9 : 0.25 + 0.5 * h1(ivec2(k, 13));
    fresh *= 0.4 + 0.6 * smoothstep(-0.25, 0.3, gn(vec2(float(k) * 3.7, uv.y * 5.0), ivec2(64, 5)));
    float inside = 1.0 - smoothstep(0.1, 0.2, e + 0.03 * mid);
    float rim = exp(-pow((e - 0.23) / 0.05, 2.0));
    h = mix(h, min(h, -0.02 * fresh) - 0.007 * t * fresh, inside * 0.85);
    h += rim * 0.013 * fresh * (0.6 + mid);
    press = max(press, inside * fresh);
    treads = max(treads, inside * t * fresh);
  }
  vec3 dust = mix(vec3(0.44, 0.185, 0.088), vec3(0.66, 0.36, 0.2), sat(0.5 + big * 1.1 + mid * 0.6));
  vec3 hard = mix(vec3(0.33, 0.14, 0.072), vec3(0.47, 0.235, 0.13), sat(0.5 + mid));
  m.alb = mix(dust, hard, press * 0.75) * (1.0 - treads * 0.1);
  m.rough = mix(0.93, 0.7, press);
  // pedriscos juntam em manchas fora da trilha dos pneus
  float loose = (1.0 - press) * smoothstep(-0.05, 0.4, fb(uv + 0.37, ivec2(7, 21), 3) + ax * 0.075 - 0.12);
  vec2 chip = 0.0022 * vec2(gn(uv * vec2(130.0, 400.0), ivec2(130, 400)), 0.33 * gn(uv * vec2(130.0, 400.0) + 9.0, ivec2(130, 400)));
  for (int k = 0; k < 3; k++) {
    ivec2 per = ivec2(46 + 52 * k, 141 + 160 * k);
    vec4 c = cell(uv + chip + 0.13 * float(k), per, 1.0);
    float r = 0.09 + 0.24 * c.w * c.w;
    float has = step(1.0 - (0.2 + 0.1 * float(k)) * loose, c.z);
    float st = has * (1.0 - smoothstep(r * 0.8, r, c.x));
    float dome = has * sqrt(max(1.0 - (c.x * c.x) / (r * r), 0.0)) * r * 7.2 / float(per.x);
    vec3 sc = mix(vec3(0.30, 0.17, 0.11), vec3(0.66, 0.50, 0.38), fract(c.z * 9.7));
    m.alb = mix(m.alb, sc, st);
    h = max(h, mix(h, h + dome, st));
    m.rough = mix(m.rough, 0.72, st);
  }
  m.h = h;
  m.mask = 0.0;
  return m;
}
Mat rock(vec2 uv) {
  Mat m;
  float warp = 0.05 * gn(uv * 3.0, ivec2(3)) + 0.02 * gn(uv * 11.0, ivec2(11));
  float lay = fb(vec2(uv.x * 1.0, uv.y + warp), ivec2(2, 16), 4);
  float n = fb(uv, ivec2(10), 6);
  vec2 w = 0.05 * vec2(fb(uv, ivec2(6), 4), fb(uv + 0.5, ivec2(6), 4) * 0.6);
  vec4 c = cell(vec2(uv.x, uv.y + warp) + w, ivec2(4, 9), 0.95);
  float crack = mix(1.0, smoothstep(0.0, 0.07, c.y - c.x), smoothstep(-0.2, 0.25, gn(uv * 4.0, ivec2(4))));
  m.h = lay * 0.24 + n * 0.11 + c.z * 0.07 - 0.07 * (1.0 - crack);
  m.alb = mix(vec3(0.36, 0.145, 0.075), vec3(0.68, 0.385, 0.22), sat(0.5 + lay * 1.1 + n * 0.5));
  m.alb = mix(m.alb, vec3(0.78, 0.56, 0.38), smoothstep(0.28, 0.55, lay) * 0.5) * (0.5 + 0.5 * crack);
  m.rough = 0.88;
  m.mask = 0.0;
  return m;
}
#endif
`;

const VS = /* glsl */ `
out vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

/** a conta de um piso é cara: sai uma vez só, com o relevo e a cor juntos. `call` = a função do piso. */
const SURFACE_FS = (map, call) => /* glsl */ `
#define MAP ${map}
precision highp float; precision highp int;
in vec2 vUv;
layout(location = 0) out vec4 oH;
layout(location = 1) out vec4 oC;
${BASE}${TILE_NOISE}${SURFACES}
void main() {
  Mat m = ${call};
  oH = vec4(m.h, m.rough, m.mask, 1.0);
  oC = vec4(sqrt(sat(m.alb)), m.mask);
}
`;

const COPY_FS = /* glsl */ `
precision highp float;
uniform sampler2D uSrc; out vec4 o;
void main() { o = texelFetch(uSrc, ivec2(gl_FragCoord.xy), 0); }
`;

const NORMAL_FS = /* glsl */ `
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uH; uniform vec2 uPx; uniform vec2 uMeters; uniform float uCav;
void main() {
  float hl = textureLod(uH, vUv - vec2(uPx.x, 0.0), 0.0).r;
  float hr = textureLod(uH, vUv + vec2(uPx.x, 0.0), 0.0).r;
  float hd = textureLod(uH, vUv - vec2(0.0, uPx.y), 0.0).r;
  float hu = textureLod(uH, vUv + vec2(0.0, uPx.y), 0.0).r;
  vec4 c = textureLod(uH, vUv, 0.0);
  vec2 slope = vec2(hr - hl, hu - hd) / (2.0 * uPx * uMeters);
  float a1 = textureLod(uH, vUv, 3.0).r;
  float a2 = textureLod(uH, vUv, 5.0).r;
  float cav = clamp(1.0 + ((c.r - a1) * 0.9 + (c.r - a2) * 0.6) * uCav, 0.25, 1.0);
  o = vec4(clamp(slope / 1.6, -1.0, 1.0) * 0.5 + 0.5, c.g, cav);
}
`;

const NOISE_FS = /* glsl */ `
precision highp float; precision highp int;
in vec2 vUv; out vec4 o;
${BASE}${TILE_NOISE}
void main() {
  float a = 0.5 + 0.62 * fb(vUv, ivec2(4), 7);
  float b = 0.5 + 0.62 * fb(vUv + 0.37, ivec2(11), 6);
  vec4 c = cell(vUv, ivec2(12), 1.0);
  float d = h1(ivec2(vUv * 256.0));
  o = vec4(a, b, 1.0 - c.x, d);
}
`;

/** desenha um triângulo que cobre a tela inteira; usado também pelo pós-processamento. */
export class Quad {
  constructor() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.mesh = new THREE.Mesh(g, null);
    this.mesh.frustumCulled = false;
    this.scene = new THREE.Scene();
    this.scene.matrixWorldAutoUpdate = false;
    this.scene.add(this.mesh);
    this.cam = new THREE.Camera();
  }

  /** a cena já com este material, para compilar antes de precisar dele. */
  with(material) {
    this.mesh.material = material;
    return this.scene;
  }

  draw(renderer, material, target) {
    this.mesh.material = material;
    renderer.setRenderTarget(target);
    renderer.render(this.scene, this.cam);
  }

  /** o mesmo, para quem cobre a imagem inteira: limpar antes evita que o celular busque na memória o que vai sumir. */
  fill(renderer, material, target) {
    renderer.setRenderTarget(target);
    renderer.clear(true, false, false);
    this.draw(renderer, material, target);
  }
}

export const fsMat = (fragmentShader, uniforms = {}, extra = {}) => new THREE.ShaderMaterial({
  glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader, uniforms,
  depthTest: false, depthWrite: false, ...extra,
});

const codes = new Map();
const codeOf = (text) => {
  if (!codes.has(text)) codes.set(text, codes.size);
  return codes.get(text);
};
const kept = new WeakMap();

/**
 * aposenta materiais que saíram de cena. o primeiro de cada código fica guardado, oco, só para o programa compilado
 * continuar valendo: voltar a um mapa já visto não compila nada de novo.
 */
export function retire(renderer, mats) {
  if (!kept.has(renderer)) kept.set(renderer, new Set());
  const seen = kept.get(renderer);
  for (const m of mats) {
    const id = `${codeOf(m.vertexShader)}/${codeOf(m.fragmentShader)}/${m.side}/${m.blending}/${m.transparent}/${JSON.stringify(m.defines ?? null)}`;
    if (seen.has(id)) {
      m.dispose();
      continue;
    }
    seen.add(id);
    // sem as entradas ele não segura textura nem malha na memória
    for (const k of Object.keys(m.uniforms)) delete m.uniforms[k];
  }
}

function target(w, h, type, filter, wrapS = THREE.RepeatWrapping, count = 1) {
  return new THREE.WebGLRenderTarget(w, h, {
    count, type, format: THREE.RGBAFormat, depthBuffer: false, generateMipmaps: true,
    minFilter: filter, magFilter: THREE.LinearFilter, wrapS, wrapT: THREE.RepeatWrapping,
  });
}

/**
 * monta em `out` todas as texturas de um mapa, uma por vez. `size` = 1024 (alto) ou 512 (leve).
 * é um gerador: devolve a fração pronta depois de cada uma.
 */
export async function * makeTextures(vez, quad, mapIndex, size, aniso, out) {
  const nm = fsMat(NORMAL_FS, {
    uH: { value: null }, uPx: { value: new THREE.Vector2() }, uMeters: { value: new THREE.Vector2() }, uCav: { value: 14 },
  });
  const cm = fsMat(COPY_FS, { uSrc: { value: null } });
  const kinds = [
    ['side', 'side(vUv)', size, size, SIDE_M, SIDE_M, 16],
    ['road', `road(vec2((vUv.x - 0.5) * ${ROAD_W.toFixed(1)}, vUv.y * ${ROAD_L.toFixed(1)}))`, size, size * 2, ROAD_W, ROAD_L, 22],
    ['rock', 'rock(vUv)', size, size, ROCK_M, ROCK_M, 5],
  ];
  let done = 0;
  for (const [name, call, w, h, mx, my, cav] of kinds) {
    const wrap = name === 'road' ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    const skin = (k) => {
      out[k] = target(w, h, THREE.UnsignedByteType, THREE.LinearMipmapLinearFilter, wrap);
      out[k].texture.anisotropy = aniso;
      return out[k];
    };
    const raw = target(w, h, THREE.HalfFloatType, THREE.LinearMipmapLinearFilter, wrap, 2);
    const [height, color] = raw.textures;
    color.type = THREE.UnsignedByteType;
    color.generateMipmaps = false;
    color.minFilter = THREE.NearestFilter;
    color.magFilter = THREE.NearestFilter;
    const sm = fsMat(SURFACE_FS(mapIndex, call));
    try {
      await vez.pintar(quad, sm, raw);
      yield (done + 0.6) / 3;
      cm.uniforms.uSrc.value = color;
      await vez.pintar(quad, cm, skin(name));
      nm.uniforms.uH.value = height;
      nm.uniforms.uPx.value.set(1 / w, 1 / h);
      nm.uniforms.uMeters.value.set(mx, my);
      nm.uniforms.uCav.value = cav;
      await vez.pintar(quad, nm, skin(`${name}N`));
    } finally {
      raw.dispose();
      retire(vez.renderer, [sm]);
    }
    yield ++done / 3;
  }
  retire(vez.renderer, [nm, cm]);
}

export async function makeNoise(vez, quad) {
  const t = target(256, 256, THREE.UnsignedByteType, THREE.LinearMipmapLinearFilter);
  const m = fsMat(NOISE_FS);
  await vez.pintar(quad, m, t);
  m.dispose();
  return t;
}
