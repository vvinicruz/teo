/** pintura dos veículos: tinta com verniz, vidro, faróis, plásticos e a sujeira que vai grudando ao longo da corrida. */
import { BASE, HEAD, LIGHT, OUT, SKY, SOUL, VS_COMMON } from './glsl.js';

/** `RIG` = o modelo tem ossos: cada ponto acompanha um ou dois deles. */
export const RIG = /* glsl */ `
#ifdef RIG
in vec3 aRig; // osso, outro osso, peso do outro
uniform vec4 uBone[RIG * 3];
vec3 boneAt(int b, vec4 v) { return vec3(dot(uBone[b * 3], v), dot(uBone[b * 3 + 1], v), dot(uBone[b * 3 + 2], v)); }
vec3 rigged(vec4 v) { return mix(boneAt(int(aRig.x + 0.5), v), boneAt(int(aRig.y + 0.5), v), aRig.z); }
#else
vec3 rigged(vec4 v) { return v.xyz; }
#endif
`;

export const BODY_VS = /* glsl */ `
${VS_COMMON}${RIG}
in vec2 aMat;
in vec3 aBase; // o mesmo ponto na forma de fábrica, onde a pintura é feita
uniform mat4 uModel, uPrevModel;
out vec3 vP; out vec3 vN; out vec3 vO; out vec3 vON; out vec2 vT; out vec2 vM;
#ifdef RIG
uniform float uBlind; // 1 quando a câmera está no lugar da cabeça
uniform vec4 uHide[4]; // osso que some (em w) e a junta para onde ele encolhe
#endif
void main() {
  vO = aBase; vON = normal; vT = uv; vM = aMat;
  vec3 at = position;
#ifdef RIG
  if (uBlind > 0.5) for (int i = 0; i < 4; i++) at = mix(at, uHide[i].xyz, (abs(aRig.x - uHide[i].w) < 0.5 ? 1.0 - aRig.z : 0.0) + (abs(aRig.y - uHide[i].w) < 0.5 ? aRig.z : 0.0));
#endif
  vec4 q = vec4(rigged(vec4(at, 1.0)), 1.0);
  vec3 p = (uModel * q).xyz;
  vN = mat3(uModel) * rigged(vec4(normal, 0.0));
  vP = p;
  place(p, (uPrevModel * q).xyz);
}
`;

/** só a silhueta, para o mapa de sombra. */
export const BODY_DEPTH_VS = /* glsl */ `
${RIG}
uniform mat4 uModel;
void main() { gl_Position = projectionMatrix * viewMatrix * uModel * vec4(rigged(vec4(position, 1.0)), 1.0); }
`;

const grime = ({ low, rear, tall }) => /* glsl */ `
uniform float uDirt;
uniform vec3 uDirtCol;
/** crosta de neve, barro ou poeira que vai cobrindo o carro. x = quanto cobre. */
float crust(vec3 o, vec3 n, float bias) {
  vec2 a = o.zy * 1.15, b = o.xy * 1.15, c = o.xz * 1.15;
  vec3 w = pow(abs(n), vec3(4.0)); w /= w.x + w.y + w.z;
  float k = texture(uNoise, a).r * w.x + texture(uNoise, b + 0.3).r * w.z + texture(uNoise, c + 0.6).r * w.y;
  float f = texture(uNoise, a * 2.7).g * w.x + texture(uNoise, b * 2.7).g * w.z + texture(uNoise, c * 2.7).g * w.y;
  float low = smoothstep(${low}, o.y);
  float rear = smoothstep(${rear}, o.z) * smoothstep(${tall}, o.y);
  float cover = low * 0.5 + rear * 0.26 + max(n.y, 0.0) * low * 0.2 + bias;
  return (k - 0.5) * 1.5 + (f - 0.5) * 0.2 + cover * (0.36 + 0.7 * uDirt) + uDirt * 0.12 - 0.3;
}
`;

/**
 * desenhos comprados na garagem, os mesmos para os três tipos de veículo. u = de trás (-1) para a frente (1), v = da soleira (0)
 * à cintura (1), w = de lado a lado (-1 a 1), q = o mesmo ponto em metros, up = a chapa olha para cima.
 */
const ESTAMPA = /* glsl */ `
uniform float uArt, uBadge;
float hash1(float n) { return fract(sin(n * 91.345) * 47453.5453); }
vec3 estampa(float u, float v, float w, vec2 q, bool up) {
  int k = int(uArt + 0.5);
  float b = 0.0, c = 0.0;
  if (k == 2) {
    // faixas de corrida: duas largas por cima e uma embaixo, dos lados
    b = up ? aa(abs(abs(w) - 0.25) - 0.13) : aa(abs(v - 0.13) - 0.09);
    c = up ? 0.0 : aa(abs(v - 0.27) - 0.02);
  } else if (k == 3) {
    // meio a meio: corte inclinado, com um filete claro
    float d = up ? u + 0.18 : u + (v - 0.5) * 0.42 + 0.18;
    b = aa(d);
    c = aa(abs(d - 0.05) - 0.02);
  } else if (k == 4) {
    // xadrez que se desfaz para a frente
    vec2 g = q / 0.115, i = floor(g);
    float few = clamp(0.5 - u * 0.95, 0.0, 1.0);
    b = mod(i.x + i.y, 2.0) * step(hash1(i.x * 7.0 + i.y * 31.0), few);
    b = mix(b, 0.5 * few, smoothstep(0.35, 1.1, fwidth(g.x) + fwidth(g.y)));
  } else if (k == 5) {
    // raio de ponta a ponta, mais grosso atrás
    float f = fract(u * 1.35 + 0.1);
    float line = f < 0.7 ? mix(0.4, 0.82, f / 0.7) : mix(0.82, 0.4, (f - 0.7) / 0.3);
    float d = abs(up ? w - (line - 0.6) * 2.2 : v - line) - mix(0.2, 0.05, clamp(u * 0.5 + 0.5, 0.0, 1.0));
    b = aa(d);
    c = aa(abs(d - 0.05) - 0.018);
  } else if (k == 6) {
    // chamas que nascem na frente e se esticam para trás
    float n = texture(uNoise, vec2(u * 0.3, v * 0.2 + w * 0.17)).r;
    float t = abs(fract((up ? w * 1.7 + 0.5 : v * 1.9) + (n - 0.5) * 1.2) - 0.5) * 2.0;
    float d = 0.84 - 1.75 * pow(1.0 - t, 1.6) * (0.3 + n) - u;
    b = aa(d);
    c = aa(abs(d - 0.035) - 0.018);
  } else if (k == 7) {
    // camuflada em três tons
    float n = texture(uNoise, q * 0.21).r, m = texture(uNoise, q * 0.25 + 0.41).r;
    vec3 t = mix(uColA, mix(uColA, uColB, 0.55) * 0.62, smoothstep(0.51, 0.53, m));
    return mix(t, uColB, smoothstep(0.53, 0.55, n));
  } else if (k == 8) {
    // geada: pontas de gelo que sobem da soleira
    float x = q.x * 4.4, y = q.x * 7.7 + 0.35, e = up ? 1.0 - abs(w) : v;
    float d = e - (0.16 + (up ? 0.34 : 0.7) * hash1(floor(x))) * (1.0 - abs(fract(x) - 0.5) * 2.0);
    float g = e - (0.08 + (up ? 0.18 : 0.36) * hash1(floor(y) + 50.0)) * (1.0 - abs(fract(y) - 0.5) * 2.0);
    b = aa(d * 0.2);
    c = aa(g * 0.2);
  } else if (k == 9) {
    // o calçadão de copacabana
    float f = (q.y + 0.05 * sin(q.x * 10.5)) / 0.17, e = fwidth(f) * 0.75 + 1e-4;
    b = mix(1.0 - smoothstep(-e, e, abs(fract(f) - 0.5) - 0.25), 0.5, smoothstep(0.5, 1.2, e));
  } else if (k == 10) {
    // malhada de boi
    b = smoothstep(0.515, 0.53, texture(uNoise, q * 0.24 + 0.23).r);
  } else if (k == 11) {
    // onça: rosetas partidas
    float n = texture(uNoise, q * 0.28).r + 0.5 * texture(uNoise, q * 0.65 + 0.3).g, f = fract(n * 5.0);
    b = smoothstep(0.42, 0.5, f) * smoothstep(0.86, 0.78, f) * 0.94;
  } else if (k == 12) {
    // vento: riscos que afinam para a frente
    float r = (up ? w * 4.5 : v * 6.5) + 40.0, i = floor(r), e = 0.75 * fwidth(r) + 1e-4;
    float d = abs(fract(r) - 0.5) - (0.2 + 0.26 * hash1(i + 9.0)) * clamp((1.7 * hash1(i) - 0.75 - u) * 1.3, 0.0, 1.0);
    b = 1.0 - smoothstep(-e, e, d);
  }
  return mix(mix(uColA, uColB, b), uColC, c);
}
/** o adesivo escolhido, por cima da tinta. t = o quadrado dele, de 0 a 1. */
vec3 colar(vec3 alb, vec2 t) {
  if (uBadge < 0.5 || t.x <= 0.0 || t.x >= 1.0 || t.y <= 0.0 || t.y >= 1.0) return alb;
  vec4 e = texture(uText, vec2(0.75 + t.x * 0.125, 0.25 + t.y * 0.25));
  return mix(alb, pow(min(e.rgb / max(e.a, 0.004), 1.0), vec3(2.2)), e.a);
}
`;

/**
 * pintura de um veículo. `base` = o que vai na lataria (material 0); `more` = materiais só dele, do 9 em diante;
 * `dirt` = até que altura e a partir de onde a sujeira gruda.
 */
export const bodyFS = ({ base, more = '', dirt }) => /* glsl */ `
precision highp float; precision highp int; precision highp sampler2DShadow;
${BASE}${SKY}${LIGHT}${HEAD}${OUT}${SOUL}
in vec3 vP; in vec3 vN; in vec3 vO; in vec3 vON; in vec2 vT; in vec2 vM;
uniform sampler2D uText;
uniform vec3 uColA, uColB, uColC;
uniform float uBrake, uLampOn, uGhost, uSoul, uKind, uForm;
uniform vec4 uNeon; // a luz embaixo do carro do jogador, que também sobe um pouco pela lataria
${grime(dirt)}
// o teto evita um fio aceso na beira de cada "if", onde o vizinho não calculou a mesma conta
float aa(float d) { float w = min(fwidth(d) * 0.75, 0.05) + 1e-5; return 1.0 - smoothstep(-w, w, d); }
float quadD(vec2 p, vec2 a, vec2 b, vec2 c, vec2 d) {
  vec2 e0 = b - a, e1 = c - b, e2 = d - c, e3 = a - d;
  float x = dot(p - a, normalize(vec2(e0.y, -e0.x)));
  x = max(x, dot(p - b, normalize(vec2(e1.y, -e1.x))));
  x = max(x, dot(p - c, normalize(vec2(e2.y, -e2.x))));
  return max(x, dot(p - d, normalize(vec2(e3.y, -e3.x))));
}
float boxD(vec2 p, vec2 c, vec2 h, float r) { vec2 q = abs(p - c) - h + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
/** relevo: inclina a normal conforme a altura h, em metros, muda de um pixel para o outro. */
vec3 relief(vec3 N, float h) {
  vec3 a = dFdx(vP), b = dFdy(vP);
  vec3 r1 = cross(b, N), r2 = cross(N, a);
  float det = dot(a, r1);
  if (abs(det) < 1e-12) return N;
  return normalize(abs(det) * N - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2) * FXV(FX_NORMAIS));
}
float seg(vec2 p, vec2 a, vec2 b) { vec2 ab = b - a; return length(p - a - ab * clamp(dot(p - a, ab) / dot(ab, ab), 0.0, 1.0)); }
${ESTAMPA}
void main() {
  if (uGhost > 0.0 && ign(gl_FragCoord.xy) < uGhost) discard;
  fxBegin(vP);
  vec3 N = normalize(vN), on = normalize(vON), o = vO, V = normalize(cameraPosition - vP);
  if (uSoul > 0.5) { emitPixel(soul(uColA, N, V), 0.0, N, vP); return; }
  float ax = abs(o.x);
  vec2 s = vec2(o.z, o.y);
  float m = floor(vM.x + 0.01), face = fract(vM.x + 0.001);
  vec3 alb = uColA, emit = vec3(0.0);
  float rough = 0.24, metal = 0.0, f0 = 0.045, ao = vM.y, glass = 0.0, coat = 1.0, dirtBias = 0.0;
  vec3 bump = vec3(0.0);

  if (m < 0.5) {
${base}  } else if (m < 1.5) { alb = vec3(0.014); rough = 0.45; coat = 0.0; dirtBias = -0.1; }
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
  else if (m < 8.5) { alb = vec3(0.65, 0.03, 0.02); rough = 0.5; coat = 0.0; }
${more}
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
  float sh = sunShadow(vP, N0_(), -0.06);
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
  if (uKind < 0.5) col += uNeon.rgb * uNeon.a * (alb * 0.8 + 0.03) * smoothstep(0.75, 0.2, o.y) * (0.45 - 0.55 * normalize(vN).y) * (1.0 - glass);
  emitPixel(col, gFrac, N, vP);
}
`.replace('N0_()', 'normalize(vN)');
