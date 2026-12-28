/** passes de tela cheia: oclusão, luz volumétrica, névoa, desfoque de movimento, brilho e cor. */
import * as THREE from '../../vendor/three-0.187.0.min.js';
import { BASE, HEAD, LIGHT, SKY } from './glsl.js';
import { fsMat } from './textures.js';

const HEADER = 'precision highp float; precision highp int; precision highp sampler2DShadow;\nin vec2 vUv;\n';

const DEPTH = /* glsl */ `
uniform sampler2D uDepth;
uniform vec4 uProj; // perto, longe, tan(fov/2) * proporção, tan(fov/2)
uniform vec3 uCam, uFwd;
float linz(float d) { return uProj.x * uProj.y / (uProj.y - d * (uProj.y - uProj.x)); }
vec3 viewPos(vec2 uv, float z) { return vec3((uv * 2.0 - 1.0) * uProj.zw * z, -z); }
`;

/** a distância vai junto com a oclusão, em dois bytes: quem suaviza depois não precisa buscar em outra textura. */
const AO_FS = /* glsl */ `
${HEADER}
layout(location = 0) out vec4 o;
${BASE}${DEPTH}
vec4 pack(float ao, float z) {
  float k = clamp(log2(z) * 0.0625 + 0.15, 0.0, 0.9999) * 255.0;
  return vec4(ao, floor(k) / 255.0, fract(k), 1.0);
}
uniform sampler2D uAux;
uniform vec2 uPx;
void main() {
  float d = textureLod(uDepth, vUv, 0.0).r;
  float z = linz(d);
  if (d >= 0.99999) { o = pack(1.0, z); return; }
  vec3 P = viewPos(vUv, z);
  vec3 N = octDec(textureLod(uAux, vUv, 0.0).rg);
  float fade = 1.0 - smoothstep(60.0, 130.0, z);
  if (fade <= 0.0) { o = pack(1.0, z); return; }
  float R = mix(0.55, 1.6, smoothstep(4.0, 40.0, z));
  float rp = min(R / (z * uProj.w) * 0.5, 0.16);
  float phi = ign(gl_FragCoord.xy) * TAU;
  float s = 0.0;
  for (int i = 0; i < AO_TAPS; i++) {
    float t = (float(i) + 0.5) / float(AO_TAPS);
    float a = float(i) * 2.39996 + phi;
    vec2 uv = vUv + vec2(cos(a) * uProj.w / uProj.z, sin(a)) * rp * t;
    float q = linz(textureLod(uDepth, uv, 0.0).r);
    vec3 v = viewPos(uv, q) - P;
    float vv = dot(v, v);
    float vn = dot(v, N) - 0.012 - 0.0022 * z;
    float w = max(1.0 - vv / (R * R), 0.0);
    s += w * max(vn, 0.0) / (sqrt(vv) + 0.02);
  }
  float ao = clamp(1.0 - s * 2.9 / float(AO_TAPS), 0.0, 1.0);
  o = pack(mix(1.0, ao, fade), z);
}
`;

/** desfoque pequeno que respeita as bordas dos objetos. o pontilhado dos passes se cancela em blocos de 3 por 3. */
const SMOOTH_FS = /* glsl */ `
${HEADER}
layout(location = 0) out vec4 o;
uniform sampler2D uSrc;
uniform vec2 uTol; // tolerância, 1 = a distância está em dois bytes
float far(vec4 t) { return uTol.y > 0.5 ? exp2((t.g + t.b / 255.0 - 0.15) * 16.0) : t.a; }
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy), top = textureSize(uSrc, 0) - 1;
  vec4 m = texelFetch(uSrc, c, 0);
  float z = far(m);
  vec3 s = m.rgb * 12.0; float w = 12.0;
  for (int i = 0; i < 9; i++) {
    if (i == 4) continue;
    vec4 t = texelFetch(uSrc, clamp(c + ivec2(i % 3, i / 3) - 1, ivec2(0), top), 0);
    float k = 1.0 / (0.08 + abs(far(t) - z) / (z * uTol.x));
    s += t.rgb * k; w += k;
  }
  o = vec4(s / w, 1.0);
}
`;

const VOL_FS = /* glsl */ `
${HEADER}
layout(location = 0) out vec4 o;
${BASE}${SKY}${LIGHT}${HEAD}${DEPTH}
uniform mat4 uInvVP;
uniform vec4 uVol; // força dos feixes do sol, força dos faróis, alcance, 0
float litAt(vec3 P) {
  vec3 q = (uShadowM0 * vec4(P, 1.0)).xyz;
  vec2 e = abs(q.xy - 0.5);
  if (max(e.x, e.y) < 0.49 && q.z < 1.0) return textureLod(uShadow0, vec3(q.xy, q.z - 0.0006), 0.0);
  q = (uShadowM1 * vec4(P, 1.0)).xyz;
  e = abs(q.xy - 0.5);
  if (max(e.x, e.y) < 0.49 && q.z < 1.0) return textureLod(uShadow1, vec3(q.xy, q.z - 0.001), 0.0);
  return 1.0;
}
void main() {
  float d = textureLod(uDepth, vUv, 0.0).r;
  vec4 a = uInvVP * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  vec3 rd = a.xyz / a.w - uCam;
  float k = length(rd); rd /= k;
  float z = linz(d);
  float far = min(z / max(dot(rd, uFwd), 0.05), uVol.z);
  float jit = ign(gl_FragCoord.xy);
  float mu = dot(rd, uSunDir);
  float g = 0.62;
  float ph = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5) * 0.25 + 0.05;
  vec3 sum = vec3(0.0);
  float sunSum = 0.0, headSum = 0.0, prev = 0.0;
  for (int i = 0; i < VOL_STEPS; i++) {
    float t = (float(i) + jit) / float(VOL_STEPS);
    t = far * t * t;
    vec3 P = uCam + rd * t;
    float dt = far * (2.0 * (float(i) + jit) + 1.0) / float(VOL_STEPS * VOL_STEPS);
    float h = exp(-max(P.y - uFog.z, 0.0) * 0.07);
    float n = 0.6 + 0.8 * textureLod(uNoise, P.xz * 0.013 + vec2(P.y * 0.02 + uTime * 0.004, uTime * 0.006), 0.0).r;
    float den = h * n * dt;
    if (uVol.x > 0.0) sunSum += litAt(P) * den;
    if (uVol.y > 0.0) for (int j = 0; j < 4; j++) if (uHeadP[j].w > 0.001) headSum += headCone(P, j) * den;
  }
  sum = uSunCol * sunSum * ph * uVol.x * 0.0016 + vec3(1.0, 0.9, 0.72) * headSum * uVol.y * 0.0034;
  // halo de cada farol no ar frio: luz de um ponto espalhada ao longo do olhar, somada de uma vez só
  if (uVol.w > 0.0) for (int j = 0; j < 4; j++) {
    vec3 c = uHeadP[j].xyz - uCam;
    if (uHeadP[j].w < 0.001 || dot(c, c) > 8100.0) continue;
    vec3 dir = uHeadD[j].xyz;
    float face = dot(-rd, dir);
    if (face < -0.3) continue;
    vec3 side = normalize(cross(dir, vec3(0.0, 1.0, 0.0)));
    float s = 0.0;
    for (int k = 0; k < 4; k++) {
      float q = k < 2 ? -1.0 : 1.0;
      bool inner = (k & 1) == 1;
      vec3 v = c + side * q * (inner ? 0.285 : 0.585) + vec3(0.0, inner ? 0.03 : -0.065, 0.0) + dir * 0.06;
      float b = dot(v, rd);
      float r = sqrt(max(dot(v, v) - b * b, 0.0) + 0.0016);
      s += (atan((far - b) / r) + atan(b / r)) / r * (inner ? 1.0 : 0.7);
    }
    sum += vec3(1.0, 0.86, 0.62) * s * uVol.w * uHeadP[j].w * smoothstep(-0.3, 0.75, face);
  }
  o = vec4(sum, z);
}
`;

const COMPOSE_FS = /* glsl */ `
${HEADER}
layout(location = 0) out vec4 o;
${BASE}${SKY}${LIGHT}${DEPTH}
uniform sampler2D uColor, uAo, uVolT;
uniform mat4 uInvVP;
uniform float uVolOn;
void main() {
  vec4 c = textureLod(uColor, vUv, 0.0);
  float d = textureLod(uDepth, vUv, 0.0).r;
  vec4 a = uInvVP * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  vec3 rd = a.xyz / a.w - uCam;
  rd = normalize(rd);
  float dist = linz(d) / max(dot(rd, uFwd), 0.05);
  vec3 P = uCam + rd * dist;
  fxBegin(P);
  vec3 col = c.rgb;
  if (d < 0.99999) {
    float ao = mix(1.0, textureLod(uAo, vUv, 0.0).r, FXV(FX_OCLUSAO));
    // a oclusão escurece só a luz do céu, nunca o sol direto
    col *= mix(1.0, ao, c.a) * mix(1.0, 0.75 + 0.25 * ao, 1.0 - c.a);
    float f = fogAmount(uCam, rd, dist);
    col = mix(col, fogColor(rd), f);
  }
  if (uVolOn > 0.0) {
    fxBegin(uCam + rd * min(dist, 60.0));
    col += textureLod(uVolT, vUv, 0.0).rgb * FXV(FX_VOLUMETRICA);
  }
  // linha verde da varredura, igual à do vídeo
  if (uWave.w > 0.0 && d < 0.99999) {
    float r = distance(P, uWave.xyz);
    float w = 0.12 + uWave.w * 0.012;
    float line = exp(-pow((r - uWave.w) / w, 2.0)) + 0.16 * smoothstep(uWave.w - w * 14.0, uWave.w, r) * step(r, uWave.w);
    col = mix(col, vec3(0.25, 1.9, 0.5), sat(line) * 0.85);
  }
  // a cor em 11 bits tem degraus finos: um chiado do tamanho do degrau some com eles no céu
  col *= 1.0 + (ign(gl_FragCoord.xy) - 0.5) * vec3(0.0156, 0.0156, 0.0312);
  o = vec4(max(col, vec3(0.0)), 1.0);
}
`;

/** encolhe a imagem para o brilho. o primeiro passo vai direto a um quarto: quatro leituras cobrem os 16 pontos. */
const DOWN_FS = /* glsl */ `
${HEADER}
layout(location = 0) out vec4 o;
uniform sampler2D uSrc; uniform vec2 uPx; uniform float uFirst;
vec3 S(float x, float y) { return min(textureLod(uSrc, vUv + vec2(x, y) * uPx, 0.0).rgb, vec3(40.0)); }
void main() {
  vec3 c = S(-1.0, -1.0) + S(1.0, -1.0) + S(-1.0, 1.0) + S(1.0, 1.0);
  if (uFirst > 0.5) c *= 0.25;
  else c = S(0.0, 0.0) * 0.25 + c * 0.125 + (S(-2.0, 0.0) + S(2.0, 0.0) + S(0.0, -2.0) + S(0.0, 2.0)) * 0.0625;
  o = vec4(c, 1.0);
}
`;
const UP_FS = /* glsl */ `
${HEADER}
layout(location = 0) out vec4 o;
uniform sampler2D uSrc, uAdd; uniform vec2 uPx; uniform float uKeep;
vec3 S(float x, float y) { return textureLod(uSrc, vUv + vec2(x, y) * uPx, 0.0).rgb; }
void main() {
  vec3 c = S(0.0, 0.0) * 0.25 + (S(-1.0, 0.0) + S(1.0, 0.0) + S(0.0, -1.0) + S(0.0, 1.0)) * 0.125
    + (S(-1.0, -1.0) + S(1.0, -1.0) + S(-1.0, 1.0) + S(1.0, 1.0)) * 0.0625;
  o = vec4(textureLod(uAdd, vUv, 0.0).rgb * uKeep + c, 1.0);
}
`;

/** desfoque de movimento e cor num passe só. */
const GRADE_FS = /* glsl */ `
${HEADER}
layout(location = 0) out vec4 o;
${BASE}${DEPTH}
uniform sampler2D uSrc, uBloom, uNoise, uAux;
uniform vec4 uBlur;    // obturador, limite, leituras por altura de tela, 0
uniform vec4 uGrade;   // exposição, saturação, contraste, brilho
uniform vec3 uShade, uLight;
uniform vec4 uLens;    // vinheta, grão, tempo, gotas
uniform float uFxA[12]; uniform float uFxB[12]; uniform vec4 uWave;
uniform float uFade;
vec3 film(vec3 x) { return sat((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14)); }
vec2 vel(vec2 uv) {
  vec2 e = textureLod(uAux, uv, 0.0).ba * 2.0 - 1.0;
  e *= step(vec2(0.012), abs(e));
  return sign(e) * e * e * 0.2;
}
// cor de um ponto borrada no sentido em que ele anda; ca = quanto o vermelho e o azul se separam na borda da lente
vec3 smear(vec2 at, vec2 ca) {
  vec3 c = vec3(textureLod(uSrc, at - ca, 0.0).r, textureLod(uSrc, at, 0.0).g, textureLod(uSrc, at + ca, 0.0).b);
  if (uBlur.x <= 0.0) return c;
  vec2 v0 = vel(at);
  vec2 v = v0 * uBlur.x;
  float l = length(v * vec2(uProj.z / uProj.w, 1.0));
  v *= min(1.0, uBlur.y / max(l, 1e-5));
  l = min(l, uBlur.y);
  if (l < 0.0012) return c;
  float z0 = linz(textureLod(uDepth, at, 0.0).r);
  float jit = ign(gl_FragCoord.xy) - 0.5;
  vec3 sum = c; float w = 1.0;
  float m0 = length(v0) + 1e-5;
  // rastro curto precisa de poucas leituras
  int n = clamp(int(l * uBlur.z), 3, BLUR_TAPS);
  for (int i = 0; i < n; i++) {
    float t = (float(i) + 0.5 + jit) / float(n) - 0.5;
    vec2 uv = at + v * t;
    if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) continue;
    float zs = linz(textureLod(uDepth, uv, 0.0).r);
    // o que está na frente e parado (o carro) não escorre para dentro do borrão
    float same = smoothstep(0.35, 0.8, length(vel(uv)) / m0);
    float behind = smoothstep(-0.02, 0.0, (zs - z0) / z0);
    float k = max(same, behind);
    sum += min(textureLod(uSrc, uv, 0.0).rgb, vec3(30.0)) * k; w += k;
  }
  return sum / w;
}
void main() {
  float on = uWave.w < 0.0 ? uFxB[FX_COR] : mix(uFxA[FX_COR], uFxB[FX_COR], sat(uWave.w / 90.0));
  vec2 uv = vUv;
  vec2 c = vUv - 0.5;
  if (uLens.w > 0.0) {
    // pingos de chuva na lente
    vec2 q = vUv * vec2(9.0, 16.0);
    vec2 i = floor(q); vec2 f = fract(q) - 0.5;
    float h = hash12(i);
    float life = fract(uLens.z * 0.23 + h * 7.0);
    vec2 off = f - (vec2(hash12(i + 2.0), hash12(i + 5.0)) - 0.5) * 0.6;
    off.y += life * 0.25;
    float r = length(off * vec2(1.0, 0.8));
    float size = 0.13 * h * smoothstep(1.0, 0.75, life) * step(0.62, h);
    if (size > 0.002) uv += off * (1.0 - smoothstep(size * 0.35, size, r)) * 0.055 * uLens.w;
  }
  vec3 col = smear(uv, c * 0.0016 * on * dot(c, c) * 4.0);
  vec3 bloom = textureLod(uBloom, uv, 0.0).rgb * 0.2;
  // sem a correção de cor a imagem sai crua, só com o topo dobrado de leve para não estourar
  vec3 r0 = col * uGrade.x * 0.34;
  vec3 raw = pow(sat(mix(r0, 0.6 + 0.4 * (1.0 - exp((0.6 - r0) / 0.4)), step(0.6, r0))), vec3(1.0 / 2.2));
  col = mix(col, bloom, uGrade.w * 0.5) + bloom * uGrade.w * 0.25;
  col *= uGrade.x;
  col *= 1.0 - uLens.x * smoothstep(0.12, 0.62, dot(c * vec2(0.82, 1.0), c * vec2(0.82, 1.0)) * 1.9);
  float l = dot(col, vec3(0.25, 0.6, 0.15));
  float t = smoothstep(0.05, 1.5, l);
  col *= mix(uShade, uLight, t);
  col = max(mix(vec3(dot(col, vec3(0.25, 0.6, 0.15))), col, uGrade.y), 0.0);
  col = film(col * 0.4);
  col = pow(col, vec3(1.0 / 2.2));
  col = mix(col, col * col * (3.0 - 2.0 * col), (uGrade.z - 1.0) * 2.6);
  vec2 gp = gl_FragCoord.xy + fract(uLens.z * vec2(13.7, 7.1)) * 256.0;
  float gr = texelFetch(uNoise, ivec2(mod(gp, 256.0)), 0).a - 0.5;
  col += gr * uLens.y * (1.0 - 0.6 * t);
  col = mix(raw, col, on);
  o = vec4(sat(col) * uFade, 1.0);
}
`;

/** suaviza serrilhado e devolve nitidez ao ampliar para a tela. */
const FINAL_FS = /* glsl */ `
${HEADER}
layout(location = 0) out vec4 o;
uniform sampler2D uSrc; uniform vec2 uPx; uniform float uSharp;
float L(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
vec3 T(vec2 p) { return textureLod(uSrc, p, 0.0).rgb; }
void main() {
  vec3 m = T(vUv);
  float lm = L(m);
  float nw = L(T(vUv + vec2(-1.0, -1.0) * uPx)), ne = L(T(vUv + vec2(1.0, -1.0) * uPx));
  float sw = L(T(vUv + vec2(-1.0, 1.0) * uPx)), se = L(T(vUv + vec2(1.0, 1.0) * uPx));
  float lo = min(lm, min(min(nw, ne), min(sw, se))), hi = max(lm, max(max(nw, ne), max(sw, se)));
  vec3 col = m;
  if (hi - lo > max(0.035, hi * 0.09)) {
    vec2 dir = vec2(-((nw + ne) - (sw + se)), (nw + sw) - (ne + se));
    float red = max((nw + ne + sw + se) * 0.03125, 0.0078);
    float inv = 1.0 / (min(abs(dir.x), abs(dir.y)) + red);
    dir = clamp(dir * inv, -7.0, 7.0) * uPx;
    vec3 a = 0.5 * (T(vUv + dir * (1.0 / 3.0 - 0.5)) + T(vUv + dir * (2.0 / 3.0 - 0.5)));
    vec3 b = a * 0.5 + 0.25 * (T(vUv - dir * 0.5) + T(vUv + dir * 0.5));
    float lb = L(b);
    col = (lb < lo || lb > hi) ? a : b;
  } else {
    vec3 s = T(vUv + vec2(0.0, -uPx.y)) + T(vUv + vec2(0.0, uPx.y)) + T(vUv + vec2(-uPx.x, 0.0)) + T(vUv + vec2(uPx.x, 0.0));
    col = clamp(m + (m - s * 0.25) * uSharp, vec3(0.0), vec3(1.0));
  }
  o = vec4(col, 1.0);
}
`;

const half = (w, h, extra = {}) => new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), {
  type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...extra,
});
const byte = (w, h, extra = {}) => new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), {
  depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...extra,
});

const LEVELS = 4;

const PROBE_FS = `${HEADER}layout(location = 0) out vec4 o; uniform sampler2D uSrc; uniform float uSend;
void main() { o = uSend > 0.5 ? vec4(2.0, 0.5, 8.0, 0.0) : vec4(textureLod(uSrc, vUv, 0.0).rgb / 16.0, 1.0); }`;

/**
 * cor em alto alcance na metade da memória (11 + 11 + 10 bits). nem todo aparelho desenha nesse formato: pinta uma cor
 * conhecida, lê de volta e só usa se ela chegar certa.
 */
export async function lean(vez, quad) {
  const { renderer, gl } = vez;
  const slim = { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat };
  const a = half(4, 4, slim);
  const b = byte(4, 4);
  const mat = fsMat(PROBE_FS, { uSrc: { value: null }, uSend: { value: 1 } }, {
    transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  });
  const seen = new Uint8Array(4);
  await vez.montar(quad.with(mat), quad.cam, { target: a });
  try {
    renderer.setRenderTarget(a);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) {
      renderer.setClearColor(0, 0);
      renderer.clear(true, false, false);
      quad.draw(renderer, mat, a);
      mat.uniforms.uSend.value = 0;
      mat.uniforms.uSrc.value = a.texture;
      renderer.setRenderTarget(b);
      renderer.clear(true, false, false);
      quad.draw(renderer, mat, b);
      gl.readPixels(1, 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, seen);
    }
  } catch {
    seen.fill(0);
  }
  renderer.setRenderTarget(null);
  for (const k of [a, b, mat]) k.dispose();
  const ok = [32, 8, 128].every((v, i) => Math.abs(seen[i] - v) < 4);
  return ok ? slim : {};
}

export class Post {
  /** `kind` = formato das imagens intermediárias, escolhido por `lean`. */
  constructor(renderer, quad, G, q, kind) {
    this.renderer = renderer;
    this.quad = quad;
    this.G = G;
    this.kind = kind;
    const defs = { BLOCKERS: 1, TAPS: 1, AO_TAPS: q.ao, VOL_STEPS: q.vol, BLUR_TAPS: q.blur };
    const S = {
      uDepth: { value: null }, uProj: { value: new THREE.Vector4() }, uAux: { value: null }, uInvVP: { value: new THREE.Matrix4() },
      uCam: { value: new THREE.Vector3() }, uFwd: { value: new THREE.Vector3() },
    };
    this.S = S;
    const mk = (fs, own) => fsMat(fs, { ...G, ...S, ...own }, { defines: defs });
    this.ao = mk(AO_FS, {});
    this.smooth = mk(SMOOTH_FS, { uSrc: { value: null }, uTol: { value: new THREE.Vector2() } });
    this.vol = mk(VOL_FS, { uVol: { value: new THREE.Vector4(1, 1, 110, 0) } });
    this.compose = mk(COMPOSE_FS, { uColor: { value: null }, uAo: { value: null }, uVolT: { value: null }, uVolOn: { value: 1 } });
    this.down = mk(DOWN_FS, { uSrc: { value: null }, uPx: { value: new THREE.Vector2() }, uFirst: { value: 0 } });
    this.up = mk(UP_FS, { uSrc: { value: null }, uAdd: { value: null }, uPx: { value: new THREE.Vector2() }, uKeep: { value: 1 } });
    this.grade = mk(GRADE_FS, {
      uSrc: { value: null }, uBloom: { value: null }, uGrade: { value: new THREE.Vector4(1, 1, 1, 0.2) }, uShade: { value: new THREE.Vector3(1, 1, 1) },
      uLight: { value: new THREE.Vector3(1, 1, 1) }, uLens: { value: new THREE.Vector4(0.35, 0.03, 0, 0) }, uFade: { value: 1 },
      uBlur: { value: new THREE.Vector4(0, 0.055, 0, 0) },
    });
    this.final = mk(FINAL_FS, { uSrc: { value: null }, uPx: { value: new THREE.Vector2() }, uSharp: { value: 0.35 } });
    this.fx = { ao: true, vol: true, blur: true, bloom: true };
    /** desliga de vez a etapa cuja técnica não está em uso, em vez de só esconder o resultado. */
    this.on = { ao: true, vol: true, blur: true };
  }

  /** cada etapa e onde ela desenha (nulo = na tela), para montar os programas antes do primeiro quadro. */
  get steps() {
    return [
      [this.ao, this.aoA], [this.smooth, this.aoB], [this.vol, this.volA], [this.compose, this.hdr],
      [this.down, this.pyr[0]], [this.up, this.pyrUp[0]], [this.grade, this.ldr], [this.final, null],
    ];
  }

  resize(w, h) {
    if (this.w === w && this.h === h) return;
    this.dispose();
    this.w = w;
    this.h = h;
    const main = new THREE.WebGLRenderTarget(w, h, {
      count: 2, type: THREE.HalfFloatType, depthBuffer: true,
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    });
    main.textures[1].type = THREE.UnsignedByteType;
    main.textures[1].minFilter = THREE.NearestFilter;
    main.textures[1].magFilter = THREE.NearestFilter;
    main.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    main.depthTexture.minFilter = THREE.NearestFilter;
    main.depthTexture.magFilter = THREE.NearestFilter;
    this.main = main;
    const hw = Math.ceil(w / 2);
    const hh = Math.ceil(h / 2);
    this.aoA = byte(hw, hh);
    this.aoB = byte(hw, hh);
    this.volA = half(Math.ceil(w / 4), Math.ceil(h / 4));
    this.volB = half(Math.ceil(w / 4), Math.ceil(h / 4));
    this.hdr = half(w, h, this.kind);
    this.pyr = [];
    this.pyrUp = [];
    let bw = Math.ceil(w / 4);
    let bh = Math.ceil(h / 4);
    for (let i = 0; i < LEVELS; i++) {
      this.pyr.push(half(bw, bh, this.kind));
      this.pyrUp.push(i < LEVELS - 1 ? half(bw, bh, this.kind) : null);
      bw = Math.max(2, Math.ceil(bw / 2));
      bh = Math.max(2, Math.ceil(bh / 2));
    }
    this.ldr = byte(w, h);
    this.S.uDepth.value = main.depthTexture;
    this.S.uAux.value = main.textures[1];
  }

  dispose() {
    for (const k of ['main', 'aoA', 'aoB', 'volA', 'volB', 'hdr', 'ldr']) this[k]?.dispose();
    this.main?.depthTexture?.dispose();
    for (const t of [...(this.pyr ?? []), ...(this.pyrUp ?? [])]) t?.dispose();
  }

  /** do desenho principal até a imagem em alto alcance, antes das partículas. */
  light(camera, invVP) {
    const { renderer, quad, S } = this;
    const tan = Math.tan((camera.fov * Math.PI) / 360);
    S.uProj.value.set(camera.near, camera.far, tan * camera.aspect, tan);
    S.uInvVP.value.copy(invVP);
    S.uCam.value.copy(camera.position);
    camera.getWorldDirection(S.uFwd.value);
    const u = this.compose.uniforms;
    const vol = this.fx.vol && this.on.vol;
    if (this.fx.ao && this.on.ao) {
      quad.fill(renderer, this.ao, this.aoA);
      this.smooth.uniforms.uSrc.value = this.aoA.texture;
      this.smooth.uniforms.uTol.value.set(0.03, 1);
      quad.fill(renderer, this.smooth, this.aoB);
      u.uAo.value = this.aoB.texture;
    } else {
      renderer.setRenderTarget(this.aoB);
      renderer.setClearColor(0xffffff, 1);
      renderer.clear(true, false, false);
      u.uAo.value = this.aoB.texture;
    }
    if (vol) {
      quad.fill(renderer, this.vol, this.volA);
      this.smooth.uniforms.uSrc.value = this.volA.texture;
      this.smooth.uniforms.uTol.value.set(0.25, 0);
      quad.fill(renderer, this.smooth, this.volB);
    }
    u.uVolOn.value = vol ? 1 : 0;
    u.uVolT.value = this.volB.texture;
    u.uColor.value = this.main.textures[0];
    quad.fill(renderer, this.compose, this.hdr);
    return this.hdr;
  }

  /** desfoque, brilho, cor e saída para a tela. */
  finish(screen) {
    const { renderer, quad } = this;
    const src = this.hdr;
    if (!(this.fx.blur && this.on.blur)) this.grade.uniforms.uBlur.value.x = 0;
    if (this.fx.bloom) {
      let from = src;
      for (let i = 0; i < LEVELS; i++) {
        this.down.uniforms.uSrc.value = from.texture;
        this.down.uniforms.uPx.value.set(1 / from.width, 1 / from.height);
        this.down.uniforms.uFirst.value = i ? 0 : 1;
        quad.fill(renderer, this.down, this.pyr[i]);
        from = this.pyr[i];
      }
      let up = this.pyr[LEVELS - 1];
      for (let i = LEVELS - 2; i >= 0; i--) {
        this.up.uniforms.uSrc.value = up.texture;
        this.up.uniforms.uPx.value.set(1 / up.width, 1 / up.height);
        this.up.uniforms.uAdd.value = this.pyr[i].texture;
        // a primeira imagem vale por duas: é a que segura o halo fino em volta das luzes
        this.up.uniforms.uKeep.value = i ? 1 : 2;
        quad.fill(renderer, this.up, this.pyrUp[i]);
        up = this.pyrUp[i];
      }
      this.grade.uniforms.uBloom.value = up.texture;
    }
    this.grade.uniforms.uSrc.value = src.texture;
    quad.fill(renderer, this.grade, this.ldr);
    this.final.uniforms.uSrc.value = this.ldr.texture;
    this.final.uniforms.uPx.value.set(1 / this.ldr.width, 1 / this.ldr.height);
    quad.fill(renderer, this.final, screen);
  }
}
