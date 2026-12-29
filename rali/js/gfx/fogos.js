/** os fogos da virada em cima do mar: cada estouro é uma bola de faíscas calculada pelo relógio, sem guardar nada quadro a quadro. */
import * as THREE from '../../vendor/three-0.187.0.min.js';
import { AGUA } from '../cidade.js';
import { rng } from '../util.js';

/** quantos estouros existem ao mesmo tempo, faíscas em cada um e quanto dura do foguete subindo até apagar. */
const SHELLS = 9;
const SPARKS = 110;
const RISE = 1.5;
const LIFE = 4.6;

const FOGO_VS = /* glsl */ `
uniform float uTime;
in float iA; // número da faísca
uniform vec4 uShell[${SHELLS}]; // de onde estoura e quando o foguete saiu
uniform vec4 uTint[${SHELLS}];  // cor e jeito: 0 bola, 1 chorão, 2 anel
out vec2 vQ; flat out vec4 vLit;
void main() {
  int s = int(floor(iA / ${SPARKS}.0));
  float k = mod(iA, ${SPARKS}.0);
  vec4 S = uShell[s], T = uTint[s];
  float age = uTime - S.w - ${RISE.toFixed(1)};
  vec3 p, v;
  float glow, size;
  vec3 tone = T.rgb;
  if (age < 0.0) {
    // foguete subindo: um risco com umas faíscas atrás
    float t = clamp(age / ${RISE.toFixed(1)} + 1.0 - k * 0.012, 0.0, 1.0);
    float e = 1.0 - (1.0 - t) * (1.0 - t);
    p = vec3(S.x + sin(t * 9.0 + S.w) * 1.2, mix(2.0, S.y, e), S.z);
    v = vec3(0.0, 1.0, 0.0);
    glow = step(k, 14.0) * (1.0 - k / 15.0) * step(S.w, uTime);
    tone = vec3(1.0, 0.72, 0.36);
    size = 0.7;
  } else {
    float g = k * 2.399963, y = 1.0 - 2.0 * (k + 0.5) / ${SPARKS}.0, r = sqrt(max(1.0 - y * y, 0.0));
    vec3 d = vec3(cos(g) * r, y, sin(g) * r);
    float wild = fract(sin(k * 12.9898 + S.w * 4.1) * 43758.5453);
    if (T.w > 1.5) d = normalize(vec3(cos(g), 0.16 * (wild - 0.5), sin(g))) * mat3(0.9, 0.3, 0.3, -0.3, 0.95, 0.0, -0.3, -0.1, 0.95);
    float push = T.w > 0.5 && T.w < 1.5 ? 34.0 : 46.0, drag = T.w > 0.5 && T.w < 1.5 ? 1.0 : 1.7;
    float reach = push * (0.82 + 0.22 * wild) * (1.0 - exp(-drag * age)) / drag;
    float fall = T.w > 0.5 && T.w < 1.5 ? 4.6 : 2.4;
    p = S.xyz + d * reach - vec3(0.0, fall * age * age * 0.5 * (1.0 + 0.4 * wild), 0.0);
    v = d * push * exp(-drag * age) - vec3(0.0, fall * age, 0.0);
    float end = T.w > 0.5 && T.w < 1.5 ? 3.0 : 2.1;
    glow = smoothstep(end, end * 0.35, age + wild * 0.5) * (1.0 + 2.6 * exp(-age * 6.0));
    // no fim cada faísca pisca
    glow *= mix(1.0, step(0.45, fract(age * (7.0 + 5.0 * wild) + wild)), smoothstep(end * 0.55, end * 0.8, age));
    tone = mix(vec3(1.0, 0.95, 0.85), tone, smoothstep(0.0, 0.35, age));
    size = 0.62;
  }
  vec3 to = p - cameraPosition;
  float dist = length(to);
  vec3 R = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), U = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec2 sv = vec2(dot(v, R), dot(v, U));
  float l = length(sv);
  vec2 dir = l > 0.01 ? sv / l : vec2(0.0, 1.0);
  size = max(size, dist * 0.0016);
  vec2 q = dir * position.y * (size + min(l * 0.09, 4.5)) + vec2(dir.y, -dir.x) * position.x * size;
  vQ = position.xy;
  vec4 at = viewMatrix * vec4(p + R * q.x + U * q.y, 1.0);
  vLit = vec4(tone * glow * 7.0, -at.z);
  gl_Position = glow > 0.002 ? projectionMatrix * at : vec4(2.0, 2.0, 2.0, 1.0);
}
`;
const FOGO_FS = /* glsl */ `
precision highp float; precision highp int;
layout(location = 0) out vec4 o;
in vec2 vQ; flat in vec4 vLit;
uniform sampler2D uDepth;
uniform vec4 uProj;
void main() {
  float d = texelFetch(uDepth, ivec2(gl_FragCoord.xy), 0).r;
  if (uProj.x * uProj.y / (uProj.y - d * (uProj.y - uProj.x)) < vLit.w) discard;
  float a = max(1.0 - dot(vQ, vQ), 0.0);
  o = vec4(vLit.rgb * a * a, 0.0);
}
`;

const CORES = [[1, 0.16, 0.1], [0.2, 1, 0.3], [0.25, 0.5, 1], [1, 0.72, 0.2], [0.95, 0.25, 0.9], [0.3, 0.95, 1], [1, 0.95, 0.85]];

export class Fogos {
  /** `party` = o brilho deles na água, que o mar usa; `scene` = onde ficam as partículas. */
  constructor(view, track, scene, party) {
    this.view = view;
    this.city = track.city;
    this.party = party;
    this.random = rng(track.route.seed * 7 + 3);
    this.shells = Array.from({ length: SHELLS }, () => new THREE.Vector4(0, 0, 0, -99));
    this.tints = Array.from({ length: SHELLS }, () => new THREE.Vector4(1, 1, 1, 0));
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    geo.setAttribute('iA', new THREE.InstancedBufferAttribute(Float32Array.from({ length: SHELLS * SPARKS }, (_, i) => i), 1));
    geo.instanceCount = SHELLS * SPARKS;
    const { S } = view.post;
    this.mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: FOGO_VS, fragmentShader: FOGO_FS, uniforms: { ...view.G, uDepth: S.uDepth, uProj: S.uProj, uShell: { value: this.shells }, uTint: { value: this.tints } },
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    scene.add(this.mesh);
    this.base = view.G.uSH.value[0].clone();
    this.uv = {};
    this.p = {};
    this.next = -99;
  }

  /** solta o próximo foguete e soma o clarão de quem acabou de estourar. devolve os estouros deste quadro, para o som. */
  update(camera) {
    const { shells, tints, random, city } = this;
    const now = this.view.G.uTime.value;
    const e = camera.position;
    const pops = [];
    const free = shells.findIndex((s) => now - s.w > LIFE || now < s.w - 1);
    if (free >= 0 && (now > this.next || now < this.next - 5)) {
      city.uv(e.x, e.z, this.uv);
      const q = city.at(this.uv.u + (random() - 0.42) * 620 * city.du, -(AGUA + 130 + random() * 190), this.p);
      shells[free].set(q.x, 82 + random() * 58, q.z, now);
      tints[free].set(...CORES[Math.floor(random() * CORES.length)], random() < 0.3 ? 1 : random() < 0.3 ? 2 : 0);
      shells[free].told = false;
      this.next = now + 0.25 + random() * 0.7;
    }
    let [r, g, b] = [0, 0, 0];
    shells.forEach((s, i) => {
      const age = now - s.w - RISE;
      if (age < 0 || age > 2.4) return;
      if (!s.told) {
        s.told = true;
        pops.push(Math.hypot(s.x - e.x, s.y - e.y, s.z - e.z));
      }
      const k = Math.exp(-age * 2.6) + 0.16 * Math.max(0, 1 - age / 2.2);
      r += tints[i].x * k;
      g += tints[i].y * k;
      b += tints[i].z * k;
    });
    this.party.value.set(r, g, b, 0.55);
    // o clarão chega em tudo: é a parte da luz do céu que não tem direção
    const sh = this.view.G.uSH.value[0];
    sh.set(this.base.x + r * 0.05, this.base.y + g * 0.05, this.base.z + b * 0.05);
    return pops;
  }

  dispose() {
    this.view.G.uSH.value[0].copy(this.base);
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mat.dispose();
  }
}
