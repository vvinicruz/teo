/** pedaços de shader usados por todos os materiais do jogo. */

/** as 12 técnicas do vídeo, na ordem em que aparecem. o índice é o mesmo nos shaders. */
export const FX = {
  RUIDO: 0, NORMAIS: 1, RUGOSIDADE: 2, OCLUSAO: 3, CEU: 4, SOMBRAS: 5,
  REFLEXO: 6, DISPERSAO: 7, PARTICULAS: 8, VOLUMETRICA: 9, DESFOQUE: 10, COR: 11,
};
const fxDefs = Object.entries(FX).map(([k, i]) => `#define FX_${k} ${i}`).join('\n');

export const BASE = /* glsl */ `
#define PI 3.14159265359
#define TAU 6.28318530718
#define sat(x) clamp(x, 0.0, 1.0)
${fxDefs}
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
vec2 vogel(int i, float n, float phi) {
  float r = sqrt((float(i) + 0.5) / n);
  float t = float(i) * 2.39996323 + phi;
  return r * vec2(cos(t), sin(t));
}
float hash12(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
vec2 octEnc(vec3 n) {
  n /= abs(n.x) + abs(n.y) + abs(n.z);
  vec2 s = vec2(n.x >= 0.0 ? 1.0 : -1.0, n.y >= 0.0 ? 1.0 : -1.0);
  vec2 e = n.z >= 0.0 ? n.xy : (1.0 - abs(n.yx)) * s;
  return e * 0.5 + 0.5;
}
vec3 octDec(vec2 e) {
  e = e * 2.0 - 1.0;
  vec3 n = vec3(e, 1.0 - abs(e.x) - abs(e.y));
  float t = max(-n.z, 0.0);
  n.xy += vec2(n.x >= 0.0 ? -t : t, n.y >= 0.0 ? -t : t);
  return normalize(n);
}
`;

/** profundidade guardada em cor: dois bytes no mapa de sombra de cada quadro, três no mapa parado, que cobre o percurso inteiro. */
export const PACK = /* glsl */ `
vec4 pack2(float z) { float a = z * 255.0; return vec4(floor(a) / 255.0, fract(a), 0.0, 1.0); }
vec4 pack3(float z) { float a = z * 255.0, b = fract(a) * 255.0; return vec4(floor(a) / 255.0, floor(b) / 255.0, fract(b), 1.0); }
`;
/** sombra de quem se mexe, desenhada todo quadro. */
export const DEPTH_FS = `precision highp float;\nout vec4 o;${PACK}void main() { o = pack2(gl_FragCoord.z); }`;
/** sombra do que fica parado, desenhada uma vez só. */
export const STILL_FS = `precision highp float;\nout vec4 o;${PACK}void main() { o = pack3(gl_FragCoord.z); }`;

/** ruído que se repete sem emenda, usado para fabricar todas as texturas na hora. */
export const TILE_NOISE = /* glsl */ `
uint uh(uvec2 q) {
  q *= uvec2(1597334673u, 3812015801u);
  uint n = (q.x ^ q.y) * 1597334673u;
  n ^= n >> 15;
  return n * 2246822519u;
}
ivec2 iw(ivec2 p, ivec2 per) { return ((p % per) + per) % per; }
float h1(ivec2 p) { return float(uh(uvec2(p + 4096)) >> 8) / 16777215.0; }
vec2 h2(ivec2 p) { uint n = uh(uvec2(p + 4096)); return vec2(float(n & 0xffffu), float(n >> 16)) / 65535.0; }
float gn(vec2 p, ivec2 per) {
  ivec2 i = ivec2(floor(p));
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  vec4 a = TAU * vec4(h1(iw(i, per)), h1(iw(i + ivec2(1, 0), per)), h1(iw(i + ivec2(0, 1), per)), h1(iw(i + ivec2(1, 1), per)));
  float n00 = dot(vec2(cos(a.x), sin(a.x)), f);
  float n10 = dot(vec2(cos(a.y), sin(a.y)), f - vec2(1, 0));
  float n01 = dot(vec2(cos(a.z), sin(a.z)), f - vec2(0, 1));
  float n11 = dot(vec2(cos(a.w), sin(a.w)), f - vec2(1, 1));
  return mix(mix(n00, n10, u.x), mix(n01, n11, u.x), u.y) * 1.5;
}
/** soma de oitavas. uv de 0 a 1, per = repetições na primeira oitava. */
float fb(vec2 uv, ivec2 per, int oct) {
  float s = 0.0, a = 0.5;
  for (int k = 0; k < 9; k++) {
    if (k >= oct) break;
    s += a * gn(uv * vec2(per) + float(k) * 7.0, per);
    per *= 2;
    a *= 0.5;
  }
  return s;
}
/** células: x = distância ao centro mais perto, y = ao segundo, z = identidade. */
vec4 cell(vec2 uv, ivec2 per, float jit) {
  vec2 p = uv * vec2(per);
  ivec2 i = ivec2(floor(p));
  vec2 f = fract(p);
  float d1 = 9.0, d2 = 9.0, id = 0.0, an = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec2 q = ivec2(x, y);
    ivec2 w = iw(i + q, per);
    vec2 o = (h2(w) - 0.5) * jit + 0.5;
    float d = length(vec2(q) + o - f);
    if (d < d1) { d2 = d1; d1 = d; id = h1(w + 77); an = h1(w + 191); }
    else if (d < d2) d2 = d;
  }
  return vec4(d1, d2, id, an);
}
`;

export const SKY = /* glsl */ `
uniform sampler2D uSky;
vec2 domeUV(vec3 d) {
  float el = asin(clamp(d.y, 0.0, 1.0));
  return vec2(atan(d.z, d.x) / TAU + 0.5, sqrt(el / (PI * 0.5)) * 0.996 + 0.002);
}
vec3 skyTex(vec3 d, float lod) { return textureLod(uSky, domeUV(d), lod).rgb; }
`;

/** luz comum: sol, sombra suave, luz do céu, reflexo do céu e névoa. */
export const LIGHT = /* glsl */ `
// no vértice não existe pixel: o ruído da sombra vira constante
#ifdef VERT
#define PIXEL vec2(0.5)
#else
#define PIXEL gl_FragCoord.xy
#endif

uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform vec3 uSH[9];
uniform vec3 uBounce;
uniform float uTreeline;
uniform float uTime;
uniform float uPass;
uniform vec4 uFog;      // densidade, queda com a altura, altura base, máximo
uniform vec4 uFog2;     // neblina uniforme, brilho perto do sol, até que altura ela copia a cor do céu, 0
uniform float uFxA[12];
uniform float uFxB[12];
uniform vec4 uWave;     // origem e raio da onda que troca as técnicas
uniform sampler2DShadow uShadow0;
uniform sampler2DShadow uShadow1;
uniform sampler2D uShadowD0;
uniform sampler2D uShadowD1;
uniform mat4 uShadowM0;
uniform mat4 uShadowM1;
uniform vec4 uShadowS0; // uv por metro (x, y), alcance em metros, texel em metros
uniform vec4 uShadowS1;
uniform float uSoft;
uniform vec3 uLightX;
uniform vec3 uLightY;
uniform sampler2D uNoise;
uniform float uFlat;    // claridade da luz chapada, usada enquanto o céu hdri está desligado

float gW = 1.0;
#define FXV(i) mix(uFxA[i], uFxB[i], gW)
void fxBegin(vec3 P) {
  gW = uWave.w < 0.0 ? 1.0 : 1.0 - smoothstep(uWave.w * 0.93 - 1.0, uWave.w, distance(P, uWave.xyz));
}

vec3 irradiance(vec3 n) {
  vec3 c = uSH[0] + uSH[1] * n.y + uSH[2] * n.z + uSH[3] * n.x + uSH[4] * (n.x * n.y) + uSH[5] * (n.y * n.z)
    + uSH[6] * (3.0 * n.z * n.z - 1.0) + uSH[7] * (n.x * n.z) + uSH[8] * (n.x * n.x - n.y * n.y);
  return max(c, vec3(0.0));
}

float shadowMap(sampler2DShadow map, sampler2D dmap, vec3 q, vec4 S, float phi, float bias, vec2 tilt, const int seek, const int taps) {
  // o plano do chão entra na conta (tilt), então sol rasante não risca o piso com sombra falsa
  float zb = 0.0, nb = 0.0;
  for (int i = 0; i < seek; i++) {
    vec2 m = vogel(i, float(seek), phi) * 1.15;
    vec2 e = textureLod(dmap, q.xy + m * S.xy, 0.0).rg;
    float z = e.x + e.y / 255.0 - dot(m, tilt) / S.z;
    if (z < q.z - bias * 2.0) { zb += z; nb += 1.0; }
  }
  // coisa fina (roda de moto, antena) escapa da busca de vez em quando: confere o próprio ponto antes de dar sol pleno
  if (nb < 0.5) return textureLod(map, vec3(q.xy, q.z - bias * 2.0), 0.0);
  float dist = (q.z - zb / nb) * S.z;
  float rad = clamp(dist * uSoft, S.w * 1.1, 1.15);
  float s = 0.0;
  // de fora para dentro: no miolo da sombra as quatro primeiras já saem tapadas e o resto não muda nada
  for (int i = taps - 1; i >= 0; i--) {
    vec2 m = vogel(i, float(taps), phi) * rad;
    s += textureLod(map, vec3(q.xy + m * S.xy, q.z - bias + dot(m, tilt) / S.z), 0.0);
    if (i == taps - 4 && s < 0.004 && nb > float(seek) - 0.5) return 0.0;
  }
  return s / float(taps);
}

/** 1 = sol pleno, 0 = sombra. quem está de costas para o sol já está na própria sombra. */
float sunShadow(vec3 P, vec3 N, float back) {
  if (dot(N, uSunDir) < back) return mix(1.0, 0.0, FXV(FX_SOMBRAS));

  float on = FXV(FX_SOMBRAS);
  if (on < 0.004) return 1.0;
  float phi = ign(PIXEL) * TAU;
  float nl = dot(N, uSunDir);
  float graze = 1.0 - sat(nl);
  vec2 tilt = clamp(vec2(dot(N, uLightX), dot(N, uLightY)) / max(nl, 0.05), -9.0, 9.0) * step(0.02, nl);
  vec3 q = (uShadowM0 * vec4(P + N * uShadowS0.w * (0.6 + 1.0 * graze), 1.0)).xyz;
  vec2 e = abs(q.xy - 0.5);
  float inner = 1.0 - smoothstep(0.44, 0.49, max(e.x, e.y));
  float s = 1.0;
  if (inner < 1.0) {
    vec3 r = (uShadowM1 * vec4(P + N * uShadowS1.w * (0.5 + 0.8 * graze), 1.0)).xyz;
    vec2 f = abs(r.xy - 0.5);
    float outer = 1.0 - smoothstep(0.43, 0.49, max(f.x, f.y));
    if (outer > 0.0 && r.z < 1.0 && r.z > 0.0) s = mix(1.0, shadowMap(uShadow1, uShadowD1, r, uShadowS1, phi, 0.0009, tilt, (BLOCKERS + 1) / 2, (TAPS + 1) / 2), outer);
  }
  if (inner > 0.0 && q.z < 1.0 && q.z > 0.0) s = mix(s, shadowMap(uShadow0, uShadowD0, q, uShadowS0, phi, 0.00022, tilt, BLOCKERS, TAPS), inner);
  return mix(1.0, s, on);
}

/** sombra barata para folhagem: uma leitura só, espalhada pelo pontilhado. */
float quickShadow(vec3 P, float spread) {
  float on = FXV(FX_SOMBRAS);
  if (on < 0.004) return 1.0;
  vec2 j = vogel(0, 1.0, ign(PIXEL) * TAU) * spread;
  vec3 q = (uShadowM0 * vec4(P, 1.0)).xyz;
  vec2 e = abs(q.xy - 0.5);
  float s = 1.0;
  if (max(e.x, e.y) < 0.48 && q.z > 0.0 && q.z < 1.0) {
    s = textureLod(uShadow0, vec3(q.xy + j * uShadowS0.xy, q.z - 0.0016), 0.0);
  } else {
    q = (uShadowM1 * vec4(P, 1.0)).xyz;
    e = abs(q.xy - 0.5);
    if (max(e.x, e.y) < 0.48 && q.z > 0.0 && q.z < 1.0) s = textureLod(uShadow1, vec3(q.xy + j * uShadowS1.xy, q.z - 0.0022), 0.0);
  }
  return mix(1.0, s, on);
}

struct Surf {
  vec3 alb; float rough; float metal; vec3 n; float ao; float sss; vec3 tint; float f0; float thin;
};

float gFrac = 0.0;
vec4 gMirror = vec4(0.0); // reflexo plano (cor, peso), preenchido por água e gelo

vec3 envSpec(vec3 R, float rough) {
  float a = atan(R.z, R.x);
  vec3 sky = textureLod(uSky, vec2(a / TAU + 0.5, sqrt(asin(clamp(R.y, 0.012, 1.0)) / (PI * 0.5)) * 0.996 + 0.002), rough * 6.5).rgb;
  // faixa escura da mata no horizonte: dá estrutura ao reflexo na lataria
  float az = textureLod(uNoise, vec2(a * 1.9, 0.37), rough * 7.0).g;
  float line = uTreeline * (0.06 + 0.2 * az);
  float w = 0.03 + rough * 0.35;
  sky = mix(sky * vec3(0.16, 0.18, 0.2), sky, smoothstep(line - w, line + w, R.y));
  return mix(uBounce, sky, smoothstep(-0.06 - w, 0.03 + w * 0.5, R.y));
}

vec3 shade(Surf s, vec3 P, vec3 V, float sh) {
  float hdr = FXV(FX_CEU);
  vec3 L = uSunDir;
  float ndl = dot(s.n, L);
  float sssOn = s.sss * FXV(FX_DISPERSAO);
  // luz que entra e se espalha: o vermelho viaja mais longe dentro da neve e da folha
  vec3 wrap = sssOn * vec3(0.52, 0.38, 0.32);
  vec3 dif = sat((vec3(ndl) + wrap) / (1.0 + wrap));
  dif *= mix(vec3(1.0), dif * 0.4 + 0.6, sssOn);
  vec3 shc = mix(vec3(sh), pow(vec3(max(sh, 1e-4)), vec3(0.64, 0.88, 1.0)), sssOn);
  vec3 sun = mix(vec3(0.46) * uFlat, uSunCol, hdr);
  vec3 lit = sun * dif * shc;
  float back = pow(sat(dot(V, -normalize(L + s.n * 0.45))), 3.0) * s.thin * sssOn;
  lit += sun * s.tint * back * mix(0.35, 1.0, sh);

  vec3 amb = mix(vec3(0.52, 0.6, 0.64) * (0.82 + 0.26 * s.n.y) * uFlat, irradiance(s.n), hdr);
  float ao = mix(1.0, s.ao, FXV(FX_OCLUSAO));
  amb *= ao;
  vec3 kd = s.alb * (1.0 - s.metal);
  vec3 ambient = kd * amb;
  vec3 direct = kd * lit;

  float gl = FXV(FX_RUGOSIDADE);
  if (gl > 0.004) {
    float r = clamp(s.rough, 0.045, 1.0);
    float a = r * r;
    vec3 F0 = mix(vec3(s.f0), s.alb, s.metal);
    vec3 H = normalize(L + V);
    float nv = max(dot(s.n, V), 1e-3);
    float nl = max(ndl, 0.0);
    float nh = max(dot(s.n, H), 0.0);
    float vh = max(dot(V, H), 0.0);
    float a2 = a * a;
    float den = nh * nh * (a2 - 1.0) + 1.0;
    float D = a2 / (PI * den * den);
    float k = a * 0.5;
    float G = 0.25 / ((nl * (1.0 - k) + k) * (nv * (1.0 - k) + k));
    // superfície áspera reflete menos no ângulo rasante: sem isso a neve contra o sol vira um clarão
    vec3 F = F0 + (max(vec3(1.0 - r), F0) - F0) * pow(1.0 - vh, 5.0);
    direct += min(D * G, 60.0) * F * nl * PI * sun * sh * gl;
    // reflexo do céu
    vec4 c0 = vec4(-1.0, -0.0275, -0.572, 0.022);
    vec4 c1 = vec4(1.0, 0.0425, 1.04, -0.04);
    vec4 rr = r * c0 + c1;
    float a004 = min(rr.x * rr.x, exp2(-9.28 * nv)) * rr.x + rr.y;
    vec2 ab = vec2(-1.04, 1.04) * a004 + rr.zw;
    vec3 R = reflect(-V, s.n);
#ifdef MATTE
    // folha, casca e pedra refletem um céu tão borrado que a luz média do lado já serve
    vec3 env = irradiance(R);
#else
    float dull = smoothstep(0.5, 0.62, r);
    vec3 env = dull < 1.0 ? envSpec(R, r) : vec3(0.0);
    if (dull > 0.0) env = mix(env, irradiance(R), dull);
#endif
    env = mix(vec3(0.42, 0.52, 0.57) * uFlat, env, hdr);
    env = mix(env, gMirror.rgb, gMirror.a);
    float so = sat(pow(nv + ao, exp2(-12.0 * r - 1.0)) - 1.0 + ao);
    ambient += env * (F0 * ab.x + ab.y) * so * gl;
  }
  vec3 col = direct + ambient;
  float lum = dot(col, vec3(0.3, 0.5, 0.2)) + 1e-4;
  gFrac = sat(dot(ambient, vec3(0.3, 0.5, 0.2)) / lum);
  return col;
}

/** quanto de névoa existe entre a câmera e o ponto. */
float fogAmount(vec3 ro, vec3 rd, float dist) {
  float k = uFog.y * rd.y;
  float t = dist;
  float base = uFog.x * exp(-uFog.y * max(ro.y - uFog.z, -30.0));
  float integral = abs(k) > 1e-5 ? base * (1.0 - exp(-clamp(k * t, -20.0, 20.0))) / k : base * t;
  return (1.0 - exp(-max(integral, 0.0) - uFog2.x * dist)) * uFog.w;
}
vec3 fogColor(vec3 rd) {
  vec3 flatDir = normalize(vec3(rd.x, clamp(rd.y, 0.02, uFog2.z), rd.z));
  vec3 c = skyTex(flatDir, 4.0);
  float mu = max(dot(rd, uSunDir), 0.0);
  c += uSunCol * uFog2.y * (0.03 * mu * mu * mu + 0.1 * pow(mu, 24.0));
  return mix(vec3(0.41, 0.6, 0.65) * uFlat, c, FXV(FX_CEU));
}
`;

/** faróis: usados à noite, na tempestade e no fim de tarde. */
export const HEAD = /* glsl */ `
#ifdef HEADS
#if HEADS == 2
#define POSTES
#endif
#endif
uniform vec4 uHeadP[4];  // posição, força
uniform vec4 uHeadD[4];  // direção, 0
uniform vec4 uTail[4];   // posição da traseira, força da luz de freio
uniform float uHeadOn;
float headCone(vec3 P, int i) {
  vec3 v = P - uHeadP[i].xyz;
  float r2 = dot(v, v);
  float r = sqrt(r2);
  vec3 d = uHeadD[i].xyz;
  float c = dot(v, d) / max(r, 0.01);
  vec3 side = normalize(cross(d, vec3(0.0, 1.0, 0.0)) + 1e-6);
  float up = (v.y - d.y * dot(v, d)) / max(r, 0.01);
  float lat = dot(v, side) / max(r, 0.01);
  float core = exp(-(lat * lat) * 26.0 - (up + 0.015) * (up + 0.015) * 190.0);
  float wide = exp(-(lat * lat) * 7.0 - (up + 0.05) * (up + 0.05) * 44.0) * 0.42;
  return step(0.0, c) * (core + wide) * uHeadP[i].w * 260.0 / (r2 + 90.0) * smoothstep(0.0, 2.5, r);
}
#ifdef POSTES
#ifndef CITY_U
#define CITY_U
uniform vec4 uCity;
#endif
/** um poste aceso: a lâmpada está a h metros do chão, side para o lado e run para a frente. */
float lamp(vec3 n, float run, float side, float h) {
  vec3 l = vec3(run, h, side);
  float r2 = dot(l, l);
  return max(dot(n, l), 0.0) / (r2 * sqrt(r2));
}
/** os dois postes mais próximos de cada calçada da rua onde o ponto está. as distâncias são as de ../bairro.js. */
vec3 lamps(vec3 P, vec3 N, vec3 alb) {
  float dx = (P.x - uCity.x) * uCity.z, dz = P.z - uCity.y, a = atan(dz, dx), c = cos(a), s = sin(a);
  float u = uCity.w + uCity.z * 1800.0 * a, v = length(vec2(dx, dz)) - 1800.0;
  vec3 n = vec3(uCity.z * (N.z * c - N.x * uCity.z * s), N.y, N.x * uCity.z * c + N.z * s);
  float line = clamp(floor(v / 110.0 + 0.5), 0.0, 4.0) * 110.0, col = floor(u / 130.0 + 0.5) * 130.0;
  float dv = v - line, du = u - col, sea = step(line, 1.0), e = 0.0, tall = mix(8.6, 11.4, sea);
  float k = floor(u / 26.0);
  for (int i = 0; i < 2; i++) {
    float at = k + float(i), on = step(0.5, mod(at + 500.0, 5.0));
    float run = at * 26.0 - u, h = tall - P.y;
    if (h > 0.2) e += on * (lamp(n, run, -dv - 6.3, h) + lamp(n, run, -dv + 6.3, h)) * h * h * mix(1.0, 1.9, sea);
  }
  if (abs(du) < 30.0 && v > 4.0) {
    float j = floor(v / 27.5);
    for (int i = 0; i < 2; i++) {
      float at = j + float(i), on = step(0.5, mod(at + 400.0, 4.0)) * step(at, 15.5);
      float run = at * 27.5 - v, h = 8.6 - P.y;
      vec3 m = n.zyx;
      if (h > 0.2) e += on * (lamp(m, run, -du - 6.3, h) + lamp(m, run, -du + 6.3, h)) * h * h;
    }
  }
  return alb * e * mix(vec3(1.0, 0.66, 0.34), vec3(1.0, 0.85, 0.66), sea) * 0.85;
}
#endif
vec3 headlights(vec3 P, vec3 N, vec3 V, vec3 alb, float rough) {
  vec3 sum = vec3(0.0);
#ifdef POSTES
  sum += lamps(P, N, alb) / max(uHeadOn, 0.01);
#endif
  for (int i = 0; i < 4; i++) {
    if (uHeadP[i].w > 0.001) {
      vec3 v = uHeadP[i].xyz - P;
      float r = length(v);
      vec3 l = v / r;
      if (r < 130.0 && dot(l, uHeadD[i].xyz) < 0.0) {
        float e = headCone(P, i);
        // o que está de frente para o farol, como o para-choque do carro à frente, não pode estourar
        float nl = sat(dot(N, l) * 0.9 + 0.12);
        nl /= 1.0 + e * nl * 0.95;
        vec3 h = normalize(l + V);
        float sp = pow(max(dot(N, h), 0.0), mix(160.0, 6.0, rough)) * mix(1.6, 0.05, rough);
        sum += vec3(1.0, 0.93, 0.78) * e * (alb * nl + sp * 0.35 * step(0.0, dot(N, l)));
      }
    }
    if (uTail[i].w > 0.001) {
      vec3 v = uTail[i].xyz - P;
      float r2 = dot(v, v);
      sum += vec3(1.0, 0.06, 0.03) * uTail[i].w * alb * (0.25 + 0.75 * sat(dot(N, normalize(v)))) / (1.0 + r2 * 1.6);
    }
  }
  return sum;
}
`;

/** saídas do desenho principal: cor hdr + (normal, velocidade) para oclusão e desfoque. */
export const OUT = /* glsl */ `
layout(location = 0) out vec4 oCol;
layout(location = 1) out vec4 oAux;
in vec4 vCur;
in vec4 vPrv;
vec2 encVel() {
  vec2 v = (vCur.xy / vCur.w - vPrv.xy / max(vPrv.w, 0.01)) * 0.5;
  v = clamp(v / 0.2, -1.0, 1.0);
  return sign(v) * sqrt(abs(v)) * 0.5 + 0.5;
}
void emitPixel(vec3 col, float frac, vec3 Nw, vec3 P) {
  if (uPass > 0.5) {
    vec3 rd = P - cameraPosition;
    float d = length(rd);
    rd /= d;
    col = mix(col, fogColor(rd), fogAmount(cameraPosition, rd, d));
  }
  oCol = vec4(min(col, vec3(60.0)), frac);
  oAux = vec4(octEnc(normalize((viewMatrix * vec4(Nw, 0.0)).xyz)), encVel());
}
`;

/** luz própria do fantasma: miolo fraco e beirada acesa, na claridade da cena. aparece igual na sombra, à noite e contra a neve. */
export const SOUL = /* glsl */ `
vec3 soul(vec3 c, vec3 N, vec3 V) {
  float edge = 1.0 - abs(dot(N, V));
  return c * uFlat * (0.2 + 0.1 * N.y + 0.8 * edge * edge);
}
`;

export const VS_COMMON = /* glsl */ `
uniform mat4 uPrevVP;
out vec4 vCur;
out vec4 vPrv;
void place(vec3 P, vec3 Pprev) {
  vCur = projectionMatrix * viewMatrix * vec4(P, 1.0);
  vPrv = uPrevVP * vec4(Pprev, 1.0);
  gl_Position = vCur;
}
`;
