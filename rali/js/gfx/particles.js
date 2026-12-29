/**
 * partículas (técnica 8): neve, barro, poeira e água que saem de cada roda, fumaça, fogo do escape,
 * e o clima em volta da câmera (flocos, chuva, poeira no ar). tudo recebe luz e sombra do sol.
 */
import * as THREE from '../../vendor/three-0.187.0.min.js';
import { clamp, lerp } from '../util.js';
import { eixos } from './acrobacia.js';
import { BASE, HEAD, LIGHT, SKY } from './glsl.js';
import { retire } from './textures.js';

/** famílias de partícula: cada uma tem uma cor por mapa. */
export const P = { CHAO: 0, AGUA: 1, FUMACA: 2, FOGO: 3, LASCA: 4, FAISCA: 5, JATO: 6 };

const up = {};
const front = {};
const exit = {};

const TONES = {
  serra: [[0.9, 0.92, 0.95, 0], [0.75, 0.82, 0.88, 0], [0.5, 0.5, 0.53, 0], [9, 3.2, 0.7, 1], [0.12, 0.08, 0.05, 0], [12, 5.5, 1.6, 1], [1.5, 4.6, 15, 1]],
  mata: [[0.17, 0.085, 0.045, 0], [0.52, 0.5, 0.45, 0], [0.4, 0.42, 0.42, 0], [9, 3.2, 0.7, 1], [0.12, 0.13, 0.035, 0], [12, 5.5, 1.6, 1], [1.5, 4.6, 15, 1]],
  chapada: [[0.62, 0.36, 0.215, 0], [0.7, 0.72, 0.74, 0], [0.45, 0.43, 0.42, 0], [9, 3.2, 0.7, 1], [0.2, 0.13, 0.075, 0], [12, 5.5, 1.6, 1], [1.5, 4.6, 15, 1]],
  rio: [[0.66, 0.54, 0.39, 0], [0.66, 0.72, 0.75, 0], [0.62, 0.62, 0.64, 0], [9, 3.2, 0.7, 1], [0.3, 0.27, 0.23, 0], [12, 5.5, 1.6, 1], [1.5, 4.6, 15, 1]],
};

const LIT = /* glsl */ `
uniform vec4 uTone[7];
float shadeAt(vec3 P) {
  vec3 q = (uShadowM0 * vec4(P, 1.0)).xyz;
  vec2 e = abs(q.xy - 0.5);
  if (max(e.x, e.y) < 0.48 && q.z > 0.0 && q.z < 1.0) return textureLod(uShadow0, vec3(q.xy, q.z - 0.001), 0.0);
  q = (uShadowM1 * vec4(P, 1.0)).xyz;
  e = abs(q.xy - 0.5);
  if (max(e.x, e.y) < 0.48 && q.z > 0.0 && q.z < 1.0) return textureLod(uShadow1, vec3(q.xy, q.z - 0.0015), 0.0);
  return 1.0;
}
vec3 airLight(vec3 c, vec3 rd, vec3 tone, float glow) {
  float sh = mix(1.0, shadeAt(c), FXV(FX_SOMBRAS));
  float mu = max(dot(rd, uSunDir), 0.0);
  float ph = 0.42 + glow * (0.5 * mu * mu * mu + 1.5 * pow(mu, 14.0));
  vec3 amb = irradiance(vec3(0.0, 1.0, 0.0)) * 0.55 + irradiance(-rd) * 0.45;
  vec3 sun = uSunCol * sh * ph;
  vec3 l = mix(vec3(0.72, 0.8, 0.84) * uFlat, amb + sun, FXV(FX_CEU));
#ifdef HEADS
  float h = 0.0;
  for (int i = 0; i < 4; i++) {
    if (uHeadP[i].w > 0.001) h += headCone(c, i);
    if (uTail[i].w > 0.001) { vec3 v = uTail[i].xyz - c; l += vec3(1.0, 0.05, 0.02) * uTail[i].w * 0.8 / (1.0 + dot(v, v) * 1.3); }
  }
  // poeira colada num farol não pode virar clarão: a força satura
  l += vec3(1.0, 0.9, 0.72) * h / (1.0 + h * 1.6) * uHeadOn * 0.55;
#endif
  return tone * l;
}
`;

const AIR_VS = /* glsl */ `
#define VERT
precision highp sampler2DShadow;
${BASE}${SKY}${LIGHT}${HEAD}${LIT}
in vec4 iA; // x, y, z, tamanho
in vec4 iB; // semente, opacidade, família, idade
in vec4 iC; // velocidade
uniform vec3 uCamV;
out vec2 vQ; flat out vec4 vI; flat out vec4 vLit; flat out vec4 vFog; flat out float vZ; flat out vec3 vS; flat out float vOn; flat out vec3 vBall;
void main() {
  vec3 c = iA.xyz;
  fxBegin(c);
  float on = FXV(FX_PARTICULAS);
  vOn = on;
  vec3 to = c - cameraPosition;
  float dist = length(to);
  vec3 rd = to / max(dist, 0.01);
  vec3 R = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 U = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec2 q = position.xy;
  float size = iA.w;
  vec4 tone = uTone[int(iB.z + 0.5)];
#ifdef CHIP
  vec3 v = iC.xyz - uCamV;
  vec2 sv = vec2(dot(v, R), dot(v, U));
  float l = length(sv);
  vec2 dir = l > 0.01 ? sv / l : vec2(0.0, 1.0);
  vec2 p2 = dir * q.y * (size + min(l * 0.0075, 0.35) * on) + vec2(dir.y, -dir.x) * q.x * size;
  float glow = 0.8;
#else
  float a = iB.x * TAU + iB.w * (fract(iB.x * 7.0) - 0.5) * 1.6;
  float sn = sin(a), cs = cos(a);
  size *= mix(0.32, 1.0, on);
  vec2 p2 = vec2(q.x * cs - q.y * sn, q.x * sn + q.y * cs) * size;
  float glow = 1.0;
#endif
  vec3 p = c + R * p2.x + U * p2.y;
  vQ = q;
  vZ = -(viewMatrix * vec4(c, 1.0)).z;
  float close = smoothstep(0.7, 3.8, vZ);
  vI = vec4(iB.x, iB.y * close, size, iB.w);
  vec3 col = tone.a > 0.5 ? tone.rgb * (1.0 - iB.w) : airLight(c, rd, tone.rgb, glow);
  vLit = vec4(col, tone.a);
  // bolinha chapada do "antes": a cor média da família, com a mesma luz
  vBall = tone.a > 0.5 ? col : airLight(c, rd, tone.rgb * 0.6 + 0.4, 0.0);
  vS = normalize(vec3(dot(uSunDir, R), dot(uSunDir, U), 0.35));
#ifndef CHIP
  // luz em coordenadas do próprio floco girado
  vS.xy = vec2(vS.x * cs + vS.y * sn, -vS.x * sn + vS.y * cs);
#endif
  vFog = vec4(fogColor(rd), fogAmount(cameraPosition, rd, dist));
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`;
const AIR_FS = /* glsl */ `
precision highp float; precision highp int;
layout(location = 0) out vec4 o;
#define sat(x) clamp(x, 0.0, 1.0)
in vec2 vQ; flat in vec4 vI; flat in vec4 vLit; flat in vec4 vFog; flat in float vZ; flat in vec3 vS; flat in float vOn; flat in vec3 vBall;
uniform sampler2D uDepth, uNoise;
uniform vec4 uProj;
void main() {
  float d = texelFetch(uDepth, ivec2(gl_FragCoord.xy), 0).r;
  float z = uProj.x * uProj.y / (uProj.y - d * (uProj.y - uProj.x));
  float r2 = dot(vQ, vQ);
  if (r2 > 1.0) discard;
  float r = sqrt(r2);
#ifdef CHIP
  float soft = step(vZ, z);
  // pedaço torto, não bolinha: a borda é mordida pelo ruído
  float bite = texture(uNoise, vQ * vec2(0.045, 0.07) + vI.x * vec2(5.3, 9.7)).g - 0.5;
  float a = smoothstep(0.86, 0.6, r + bite * 1.5);
  float shade = 0.86 + 0.28 * vQ.y;
#else
  float soft = sat((z - vZ + vI.z * 0.25) / (vI.z * 0.85 + 0.05));
  vec2 s = vec2(vI.x * 3.7, vI.x * 9.1);
  float n = texture(uNoise, vQ * 0.16 + s + vI.w * 0.05).g * 0.62 + texture(uNoise, vQ * 0.42 + s.yx - vI.w * 0.08).r * 0.38;
  float a = smoothstep(0.02, 0.62, (1.0 - r2) * 1.25 - (1.0 - n) * (0.62 + 0.75 * vI.w));
  float nz = sqrt(1.0 - r2);
  float shade = 0.72 + 0.42 * dot(vec3(vQ, nz), vS) + (n - 0.5) * 0.35;
#endif
  if (vLit.a > 0.5) shade = 1.4 - r;
  // técnica desligada: bolinhas brancas chapadas, como no "antes" do vídeo
  float ball = step(r, 0.62);
  a = mix(ball * 0.9, a, vOn);
  soft = mix(step(vZ, z), soft, vOn);
  vec3 col = mix(vLit.a > 0.5 ? vLit.rgb : vBall, vLit.rgb * shade, vOn);
  a *= vI.y * soft;
  if (a < 0.004) discard;
  if (vLit.a < 0.5) col = mix(col, vFog.rgb, vFog.a * vOn);
  o = vec4(col * a, vLit.a > 0.5 ? a * 0.3 : a);
}
`;

const FALL_VS = /* glsl */ `
#define VERT
precision highp sampler2DShadow;
${BASE}${SKY}${LIGHT}${HEAD}${LIT}
in vec4 iA; // sementes
uniform vec3 uCamV, uBox, uVel;
uniform vec4 uDrop; // tamanho, alongamento, opacidade, vento turbulento
uniform vec4 uWind;
out vec2 vQ; flat out vec4 vLit; flat out float vZ; flat out float vA;
void main() {
  float t = uTime;
  vec3 base = iA.xyz * uBox;
  vec3 drift = uVel * (0.75 + 0.5 * iA.w) * t + vec3(uWind.x, 0.0, uWind.y) * uWind.z * 1.7 * t;
  drift += vec3(sin(t * 0.9 + iA.w * 40.0), sin(t * 0.7 + iA.x * 30.0) * 0.4, cos(t * 0.8 + iA.y * 50.0)) * uDrop.w;
  vec3 c = base + drift - cameraPosition;
  c = mod(c + uBox * 0.5, uBox) - uBox * 0.5 + cameraPosition;
  fxBegin(c);
  float on = FXV(FX_PARTICULAS);
  vec3 to = c - cameraPosition;
  float dist = length(to);
  vec3 rd = to / max(dist, 0.01);
  vec3 R = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 U = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 v = uVel - uCamV;
  // risco na direção em que o floco cruza a tela
  vec3 vv = v - rd * dot(v, rd);
  vec2 sv = vec2(dot(vv, R), dot(vv, U));
  float l = length(sv);
  vec2 dir = l > 0.01 ? sv / l : vec2(0.0, 1.0);
  float size = uDrop.x * (0.6 + 0.8 * fract(iA.w * 17.0));
  size = max(size, dist * 0.00075);
  vec2 p2 = dir * position.y * (size + l * uDrop.y) + vec2(dir.y, -dir.x) * position.x * size;
  vec3 p = c + R * p2.x + U * p2.y;
  vQ = position.xy;
  vZ = -(viewMatrix * vec4(c, 1.0)).z;
  vA = uDrop.z * on * smoothstep(0.6, 2.2, vZ) * (1.0 - smoothstep(uBox.x * 0.32, uBox.x * 0.5, dist)) * size / (size + l * uDrop.y * 0.55);
#ifdef BUGS
  // vaga-lume: acende devagar, apaga devagar, cada um no seu tempo
  float beat = fract(t * (0.16 + 0.14 * iA.w) + iA.x * 7.0);
  float shine = smoothstep(0.0, 0.16, beat) * smoothstep(0.62, 0.3, beat);
  vLit = vec4(mix(vec3(0.75, 1.0, 0.16), vec3(1.0, 0.78, 0.2), step(0.72, iA.y)) * shine * 2.6, 0.0);
#else
  vLit = vec4(airLight(c, rd, uTone[1].rgb, 1.0), 0.0);
#endif
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`;
const FALL_FS = /* glsl */ `
precision highp float; precision highp int;
layout(location = 0) out vec4 o;
in vec2 vQ; flat in vec4 vLit; flat in float vZ; flat in float vA;
uniform sampler2D uDepth;
uniform vec4 uProj;
void main() {
  float d = texelFetch(uDepth, ivec2(gl_FragCoord.xy), 0).r;
  float z = uProj.x * uProj.y / (uProj.y - d * (uProj.y - uProj.x));
  if (z < vZ) discard;
#ifdef BUGS
  // miolo aceso e um halo que só soma luz, sem tapar o que está atrás
  float r = length(vQ);
  float soft = max(1.0 - r, 0.0);
  o = vec4(vLit.rgb * vA * (smoothstep(0.24, 0.08, r) * 2.4 + soft * soft * soft * 0.3), 0.0);
#else
  float a = vA * smoothstep(1.0, 0.2, length(vQ));
  o = vec4(vLit.rgb * a, a);
#endif
}
`;

/** clima por céu: quantos flocos, velocidade e aparência. `box` = tamanho da caixa em volta da câmera; `bugs` = vaga-lumes. */
const WEATHER = {
  dourado: { n: 420, vel: [0.3, -0.9, 0.2], drop: [0.012, 0.007, 0.85, 0.5] },
  rosado: { n: 300, vel: [0.2, -0.7, 0.2], drop: [0.011, 0.007, 0.8, 0.5] },
  aurora: { n: 260, vel: [0.2, -0.6, 0.1], drop: [0.011, 0.007, 0.9, 0.5] },
  neblina: { n: 130, vel: [0.1, -0.08, 0.05], drop: [0.008, 0.005, 0.55, 0.7] },
  limpo: { n: 110, vel: [0.15, -0.05, 0.1], drop: [0.007, 0.005, 0.6, 0.8] },
  temporal: { n: 1100, vel: [1.6, -11, 0.9], drop: [0.0045, 0.02, 0.62, 0] },
  tarde: { n: 150, vel: [0.7, -0.05, 0.4], drop: [0.007, 0.005, 0.5, 0.9] },
  poente: { n: 210, vel: [0.8, -0.03, 0.4], drop: [0.007, 0.005, 0.6, 0.9] },
  luar: { n: 90, vel: [0.3, -0.04, 0.2], drop: [0.007, 0.005, 0.5, 0.8] },
  nevasca: { n: 4200, vel: [6.4, -2.6, 5.4], drop: [0.021, 0.0045, 1.3, 0.6] },
  alvorada: { n: 160, vel: [0.3, -0.25, 0.2], drop: [0.009, 0.006, 0.7, 0.5] },
  manha: { n: 150, vel: [0.12, -0.04, 0.08], drop: [0.007, 0.005, 0.7, 0.8] },
  vagalumes: { n: 420, vel: [0.1, 0.02, 0.08], drop: [0.16, 0, 1, 0.9], box: [84, 9, 84], bugs: true },
  vendaval: { n: 3600, vel: [10.5, -0.5, 8.8], drop: [0.014, 0.006, 1.1, 0.9] },
  azul: { n: 220, vel: [0.3, -0.5, 0.2], drop: [0.01, 0.006, 0.7, 0.5] },
  ouro: { n: 190, vel: [0.15, -0.05, 0.1], drop: [0.008, 0.005, 0.7, 0.9] },
  claro: { n: 150, vel: [0.7, -0.05, 0.4], drop: [0.007, 0.005, 0.45, 0.8] },
  praia: { n: 60, vel: [0.6, -0.03, 0.3], drop: [0.006, 0.004, 0.35, 0.6] },
  entardecer: { n: 90, vel: [0.4, -0.03, 0.2], drop: [0.007, 0.004, 0.5, 0.9] },
  // papel picado da virada caindo devagar
  virada: { n: 260, vel: [0.5, -0.7, 0.3], drop: [0.016, 0.006, 1.2, 0.3] },
};

class Pool {
  constructor(cap, chip) {
    this.cap = cap;
    this.chip = chip;
    this.next = 0;
    this.f = new Float32Array(cap * 16); // x y z  vx vy vz  s0 s1  vida idade  alfa família semente arrasto peso -
    this.live = 0;
  }

  add(x, y, z, vx, vy, vz, s0, s1, life, alpha, kind, drag, weight) {
    const { f } = this;
    const o = this.next * 16;
    this.next = (this.next + 1) % this.cap;
    f[o] = x;
    f[o + 1] = y;
    f[o + 2] = z;
    f[o + 3] = vx;
    f[o + 4] = vy;
    f[o + 5] = vz;
    f[o + 6] = s0;
    f[o + 7] = s1;
    f[o + 8] = life;
    f[o + 9] = 0;
    f[o + 10] = alpha;
    f[o + 11] = kind;
    f[o + 12] = Math.random();
    f[o + 13] = drag;
    f[o + 14] = weight;
  }

  clear() {
    this.f.fill(0);
    this.next = 0;
  }
}

const rnd = (a, b) => a + (b - a) * Math.random();

/** tamanho final e vida do que a roda levanta, do menor ao maior. */
const PADRAO = [0.7, 1.5];
const VIDA = [0.45, 1.0];
const AGUA = [0.8, 1.7];
const GOTA = [0.35, 0.75];
const GELO = [0.4, 0.9];
const BARRO = [0.5, 1.1];
const POEIRA = [1.1, 2.7];
const NUVEM = [0.8, 1.9];
const BORRACHA = [1.0, 2.6];
const RASTRO = [0.6, 1.5];

export class Particles {
  constructor(view, mapId, skyName, { heads }) {
    this.view = view;
    this.mapId = mapId;
    const { G, q, post } = view;
    const k = q.trees < 1 ? 0.6 : q.trees > 1 ? 1.4 : 1;
    this.k = k;
    this.scene = new THREE.Scene();
    view.overlay = this.scene;
    const tone = { value: TONES[mapId].map((t) => new THREE.Vector4(...t)) };
    this.camV = { value: new THREE.Vector3() };
    this.last = null;
    const shared = { ...G, uDepth: post.S.uDepth, uProj: post.S.uProj, uTone: tone, uCamV: this.camV };
    const blend = {
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, premultipliedAlpha: true,
    };
    const defines = { BLOCKERS: 1, TAPS: 1, ...(heads ? { HEADS: heads } : {}) };
    const quad = new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]);
    this.quad = quad;
    const set = (pool) => {
      const geo = new THREE.InstancedBufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(quad, 3));
      geo.setIndex([0, 1, 2, 0, 2, 3]);
      const buf = new THREE.InstancedInterleavedBuffer(new Float32Array(pool.cap * 12), 12, 1).setUsage(THREE.DynamicDrawUsage);
      ['iA', 'iB', 'iC'].forEach((n, i) => geo.setAttribute(n, new THREE.InterleavedBufferAttribute(buf, 4, i * 4)));
      const mat = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3, vertexShader: AIR_VS, fragmentShader: AIR_FS, uniforms: shared, defines: { ...defines, ...(pool.chip ? { CHIP: 1 } : {}) }, ...blend,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      return { pool, geo, buf, mesh, mat };
    };
    this.puffs = set(new Pool(Math.round(480 * k), false));
    this.chips = set(new Pool(Math.round(1300 * k), true));
    this.chips.mesh.renderOrder = 2;

    const w = WEATHER[skyName];
    const n = Math.round(w.n * k);
    const seeds = new Float32Array(n * 4);
    for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(quad, 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    geo.setAttribute('iA', new THREE.InstancedBufferAttribute(seeds, 4));
    geo.instanceCount = n;
    const mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: FALL_VS, fragmentShader: FALL_FS, defines: { ...defines, ...(w.bugs ? { BUGS: 1 } : {}) }, ...blend,
      uniforms: { ...shared, uBox: { value: new THREE.Vector3(...(w.box ?? [26, 15, 26])) }, uVel: { value: new THREE.Vector3(...w.vel) }, uDrop: { value: new THREE.Vector4(...w.drop) } },
    });
    this.fall = new THREE.Mesh(geo, mat);
    this.fall.frustumCulled = false;
    this.fall.renderOrder = 3;
    this.scene.add(this.fall);
    this.debt = new Float32Array(64);
    this.rain = skyName === 'temporal';
    this.stones = [];
  }

  puff(...a) {
    this.puffs.pool.add(...a);
  }

  chip(...a) {
    this.chips.pool.add(...a);
  }

  /** quantas partículas devem nascer agora para uma taxa por segundo, sem depender dos quadros. */
  due(slot, rate, dt) {
    this.debt[slot] += Math.min(rate * dt, 14);
    const n = Math.floor(this.debt[slot]);
    this.debt[slot] -= n;
    return n;
  }

  wheels(car, i, dt, share) {
    const { mapId } = this;
    const sin = Math.sin(car.yaw);
    const cos = Math.cos(car.yaw);
    const sp = Math.hypot(car.vx, car.vz);
    if (sp < 0.6 && car.axles[1][0].slide < 0.5) return;
    const { spray, flame } = car.kind;
    for (let w = 0; w < car.wheels.length; w++) {
      const h = car.wheels[w];
      const { front } = h;
      if (h.load <= 0) continue;
      const { kind, off } = h.surf;
      const slide = Math.min(h.slide, 11);
      const fast = clamp(sp / 38, 0, 1.15);
      // o carro foge das próprias partículas: quanto mais rápido, mais precisam nascer para encher a mesma área
      const part = (front ? 0.5 : 1) * share * (i === 0 ? 1 + fast * 1.5 : 1);
      let puffs = 0;
      let chips = 0;
      let fam = P.CHAO;
      let s1 = PADRAO;
      let life = VIDA;
      let alpha = 0.5;
      let up = 1;
      if (kind === 'agua') {
        fam = P.AGUA;
        puffs = 46 * fast + slide * 2;
        chips = 80 * fast;
        s1 = AGUA;
        life = GOTA;
        alpha = 0.5;
        up = 2.7;
      } else if (kind === 'gelo') {
        puffs = slide * 2 + fast * 4;
        chips = slide * 6 + fast * 6;
        s1 = GELO;
        alpha = 0.3;
        up = 0.7;
      } else if (mapId === 'serra') {
        puffs = fast * (34 + 34 * off) + slide * 7;
        chips = fast * (230 + 120 * off) + slide * 30;
        alpha = 0.6;
        up = 1.15 + off * 0.7;
      } else if (mapId === 'mata') {
        puffs = fast * (5 + 8 * off) + slide * 2.4;
        chips = fast * (22 + 20 * off) + slide * 9;
        s1 = BARRO;
        alpha = 0.3;
        if (this.rain) {
          fam = P.AGUA;
          puffs += fast * 15;
          alpha = 0.2;
        }
      } else if (mapId === 'rio' && kind !== 'areia') {
        // asfalto não levanta nada: só a borracha queimando quando o pneu desliza
        const burn = Math.max(0, slide - 1.8);
        fam = P.FUMACA;
        puffs = burn * 5.5;
        chips = burn * 0.8 + fast * 1.2;
        s1 = BORRACHA;
        life = RASTRO;
        alpha = 0.24;
        up = 0.8;
      } else {
        puffs = fast * (17 + 12 * off) + slide * 4.5 + (kind === 'areia' ? fast * 22 : 0);
        chips = fast * 10 + slide * 4 + (kind === 'areia' ? fast * 30 : 0);
        s1 = POEIRA;
        life = NUVEM;
        alpha = 0.38;
      }
      const base = i * 8 + w * 2;
      // esquerda = +x local; na moto a roda fica no meio e joga para os dois lados
      up *= spray.up;
      for (let k = this.due(base, puffs * part * spray.puff, dt); k > 0; k--) {
        const o = h.side || (Math.random() < 0.5 ? 1 : -1);
        const outX = cos * o;
        const outZ = -sin * o;
        const t = Math.random() * dt;
        const push = rnd(0.2, 1.4) + slide * 0.16 + fast * 1.1;
        const back = rnd(0.12, 0.55);
        const s = rnd(s1[0], s1[1]) * spray.size;
        this.puff(
          h.x - car.vx * t + rnd(-0.1, 0.1) - sin * 0.2, h.y + 0.1 + Math.random() * 0.12, h.z - car.vz * t + rnd(-0.1, 0.1) - cos * 0.2,
          car.vx * back + outX * push + rnd(-0.5, 0.5), rnd(0.3, 1.5) * up * (0.5 + fast), car.vz * back + outZ * push + rnd(-0.5, 0.5),
          s * 0.22, s, rnd(life[0], life[1]), alpha * rnd(0.7, 1.1), fam, 2.4, mapId === 'serra' || fam === P.AGUA ? 2.0 : 0.25,
        );
      }
      const cf = (mapId === 'mata' && kind !== 'agua') || fam === P.FUMACA ? P.CHAO : fam;
      for (let k = this.due(base + 1, chips * part * spray.chip, dt); k > 0; k--) {
        const o = h.side || (Math.random() < 0.5 ? 1 : -1);
        const outX = cos * o;
        const outZ = -sin * o;
        const t = Math.random() * dt;
        const push = rnd(-0.4, 2.0) + slide * 0.2;
        this.chip(
          h.x - car.vx * t - sin * 0.25, h.y + 0.06, h.z - car.vz * t - cos * 0.25,
          car.vx * rnd(0.1, 0.55) + outX * push + rnd(-0.7, 0.7), rnd(0.8, 3.6) * up * (0.35 + 0.65 * fast), car.vz * rnd(0.1, 0.55) + outZ * push + rnd(-0.7, 0.7),
          rnd(0.009, mapId === 'chapada' ? 0.026 : 0.04) * (0.4 + 0.6 * Math.random()), 0, rnd(0.35, 0.95), 0.95, cf, 0.5, 9.8,
        );
      }
    }
    // escape: vapor parado, fogo na troca de marcha
    const b = car.shifted === 1 && car.throttle > 0.7;
    car.shifted = 0;
    if (b && share > 0.4) {
      const { x: ex, y: ey, z: ez } = this.mouth(car);
      for (let k = 0; k < 4; k++) this.puff(ex, ey, ez, car.vx - sin * rnd(1, 4), rnd(0, 0.5), car.vz - cos * rnd(1, 4), 0.06 * flame, rnd(0.2, 0.34) * flame, rnd(0.06, 0.13), 0.9, P.FOGO, 1, 0);
      for (let k = 0; k < 5; k++) this.chip(ex, ey, ez, car.vx * 0.8 - sin * rnd(0, 6) + rnd(-1, 1), rnd(0, 2), car.vz * 0.8 - cos * rnd(0, 6) + rnd(-1, 1), 0.008, 0, rnd(0.15, 0.4), 1, P.FAISCA, 0.4, 6);
    }
  }

  /** a boca do escape no mundo, com o veículo deitado ou inclinado como estiver. `back` = metros atrás dela. */
  mouth(car, back = 0) {
    const [px, py, pz] = car.kind.pipe;
    eixos(car, up, front);
    const at = (a, b, c) => car[a] + (up[b] * front[c] - up[c] * front[b]) * px + up[a] * py + front[a] * (pz - back);
    exit.x = at('x', 'y', 'z');
    exit.y = at('y', 'z', 'x');
    exit.z = at('z', 'x', 'y');
    return exit;
  }

  /** nitro: um jato azul sai do escape enquanto queima, com uma ou outra faísca. */
  jet(car, i, dt, share) {
    const sin = Math.sin(car.yaw);
    const cos = Math.cos(car.yaw);
    const size = 0.55 + 0.45 * car.kind.flame;
    for (let k = this.due(58 + (i % 6), 110 * car.burn * share, dt); k > 0; k--) {
      const { x, y, z } = this.mouth(car, rnd(0, 0.45) * size);
      const t = Math.random() * dt;
      const v = rnd(2, 6);
      this.puff(x - car.vx * t, y + rnd(-0.03, 0.03), z - car.vz * t, car.vx - sin * v, rnd(-0.1, 0.4), car.vz - cos * v, 0.17 * size, rnd(0.2, 0.36) * size, rnd(0.05, 0.1), 0.95, P.JATO, 0.5, 0);
    }
    if (Math.random() < dt * 22 * share) {
      const { x, y, z } = this.mouth(car, 0.2);
      this.chip(x, y, z, car.vx * 0.85 - sin * rnd(1, 6) + rnd(-0.8, 0.8), rnd(0, 1.6), car.vz * 0.85 - cos * rnd(1, 6) + rnd(-0.8, 0.8), 0.008, 0, rnd(0.15, 0.4), 1, P.FAISCA, 0.4, 6);
    }
  }

  idle(car, i, dt) {
    const sin = Math.sin(car.yaw);
    const cos = Math.cos(car.yaw);
    for (let k = this.due(40 + i, 7 + car.throttle * 14, dt); k > 0; k--) {
      const { x, y, z } = this.mouth(car, 0.05);
      this.puff(x, y, z, -sin * rnd(0.5, 1.6) + rnd(-0.2, 0.2), rnd(0.1, 0.5), -cos * rnd(0.5, 1.6) + rnd(-0.2, 0.2), 0.08, rnd(0.4, 0.9), rnd(0.6, 1.3), 0.2, P.FUMACA, 1.6, -0.5);
    }
  }

  /** explosão de neve, terra ou lascas numa batida. */
  burst(x, y, z, power, vx = 0, vz = 0, fam = P.CHAO) {
    const n = clamp(Math.round(power * 3), 4, 34);
    for (let k = 0; k < n; k++) {
      const a = Math.random() * 6.283;
      const v = rnd(0.5, 1.2 + power * 0.32);
      this.puff(x + rnd(-0.4, 0.4), y + rnd(0.1, 0.9), z + rnd(-0.4, 0.4), vx * 0.3 + Math.cos(a) * v, rnd(0.5, 2.2), vz * 0.3 + Math.sin(a) * v, 0.25, rnd(0.8, 1.9), rnd(0.5, 1.2), 0.5, fam === P.LASCA || fam === P.FAISCA ? P.CHAO : fam, 2, 1.5);
    }
    for (let k = 0; k < n * 1.5; k++) {
      const a = Math.random() * 6.283;
      const v = rnd(1, 2 + power * 0.5);
      this.chip(x, y + rnd(0.1, 0.8), z, vx * 0.4 + Math.cos(a) * v, rnd(1, 4.5), vz * 0.4 + Math.sin(a) * v, rnd(0.012, 0.045), 0, rnd(0.5, 1.1), 1, k % 3 ? fam : P.LASCA, 0.4, 9.8);
    }
  }

  /** nuvem ao longo do tronco quando a árvore bate no chão. */
  thud(a, b) {
    for (let k = 0; k < 46 * this.k; k++) {
      const t = Math.random();
      const q = Math.random() * 6.283;
      const v = rnd(1, 4.5);
      this.puff(lerp(a.x, b.x, t), lerp(a.y, b.y, t) + rnd(0.1, 0.7), lerp(a.z, b.z, t), Math.cos(q) * v, rnd(0.4, 2.4), Math.sin(q) * v, 0.4, rnd(1.4, 3), rnd(0.8, 1.8), 0.55, P.CHAO, 1.8, 0.8);
      if (k % 2) this.chip(lerp(a.x, b.x, t), lerp(a.y, b.y, t) + 0.4, lerp(a.z, b.z, t), Math.cos(q) * v * 1.4, rnd(1, 5), Math.sin(q) * v * 1.4, rnd(0.015, 0.05), 0, rnd(0.6, 1.3), 1, k % 4 === 1 ? P.LASCA : P.CHAO, 0.4, 9.8);
    }
  }

  step(set, dt) {
    const { pool, buf, geo } = set;
    const { f, cap, chip } = pool;
    const out = buf.array;
    const { uWind } = this.view.G;
    const wx = uWind.value.x * uWind.value.z;
    const wz = uWind.value.y * uWind.value.z;
    let n = 0;
    for (let i = 0; i < cap; i++) {
      const o = i * 16;
      const life = f[o + 8];
      if (life <= 0) continue;
      f[o + 9] += dt;
      const t = f[o + 9] / life;
      if (t >= 1) {
        f[o + 8] = 0;
        continue;
      }
      const drag = Math.exp(-f[o + 13] * dt);
      f[o + 3] = wx + (f[o + 3] - wx) * drag;
      f[o + 5] = wz + (f[o + 5] - wz) * drag;
      f[o + 4] = f[o + 4] * drag - f[o + 14] * dt;
      f[o] += f[o + 3] * dt;
      f[o + 1] += f[o + 4] * dt;
      f[o + 2] += f[o + 5] * dt;
      const e = n * 12;
      out[e] = f[o];
      out[e + 1] = f[o + 1];
      out[e + 2] = f[o + 2];
      out[e + 3] = chip ? f[o + 6] : lerp(f[o + 6], f[o + 7], 1 - (1 - t) * (1 - t));
      out[e + 4] = f[o + 12];
      out[e + 5] = f[o + 10] * (chip ? Math.min(1, (1 - t) * 4) : Math.min(1, t * 9) * (1 - t) ** 1.25);
      out[e + 6] = f[o + 11];
      out[e + 7] = t;
      out[e + 8] = f[o + 3];
      out[e + 9] = f[o + 4];
      out[e + 10] = f[o + 5];
      n++;
    }
    geo.instanceCount = n;
    set.mesh.visible = n > 0;
    if (n) {
      buf.clearUpdateRanges();
      buf.addUpdateRange(0, n * 12);
      buf.needsUpdate = true;
    }
    pool.live = n;
  }

  update(dt, cars, camera, moving = []) {
    if (dt <= 0) return;
    const e = camera.position;
    if (this.last) {
      const v = this.camV.value.copy(e).sub(this.last).divideScalar(dt);
      if (v.length() > 90) v.set(0, 0, 0);
    }
    this.last = (this.last ?? new THREE.Vector3()).copy(e);
    cars.forEach((c, i) => {
      const far = Math.hypot(c.x - e.x, c.z - e.z);
      if (far > 120) return;
      const share = (i === 0 ? 1 : clamp(1.05 - far / 110, 0.12, 0.8)) * this.k;
      this.wheels(c, i, dt, share);
      if (c.burn > 0.1) this.jet(c, i, dt, share);
      if (Math.abs(c.speed) < 5 && far < 40) this.idle(c, i, dt);
    });
    moving.forEach((h, i) => {
      if (h.type !== 'rola' || h.state !== 'movendo') return;
      for (let k = this.due(50 + (i % 8), h.hop < 0.4 ? 40 : 6, dt); k > 0; k--) {
        this.puff(h.pos.x + rnd(-0.7, 0.7), h.pos.y - 0.7, h.pos.z + rnd(-0.7, 0.7), rnd(-1, 1), rnd(0.4, 1.6), rnd(-1, 1), 0.4, rnd(1.2, 2.4), rnd(0.8, 1.6), 0.45, P.CHAO, 2, 0.4);
      }
    });
    this.step(this.puffs, dt);
    this.step(this.chips, dt);
  }

  clear() {
    this.puffs.pool.clear();
    this.chips.pool.clear();
    this.last = null;
  }

  dispose() {
    for (const s of [this.puffs, this.chips]) s.geo.dispose();
    this.fall.geometry.dispose();
    retire(this.view.renderer, [this.puffs.mat, this.chips.mat, this.fall.material]);
    if (this.view.overlay === this.scene) this.view.overlay = null;
  }
}
