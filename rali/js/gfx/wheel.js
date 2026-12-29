/** rodas dos veículos: pneu cravado torneado e o miolo desenhado no shader, para borrar quando gira. */
import * as THREE from '../../vendor/three-0.187.0.min.js';
import { TAU } from '../util.js';
import { BASE, HEAD, LIGHT, OUT, SKY, SOUL, VS_COMMON } from './glsl.js';

/**
 * torneia uma roda em volta do eixo x. `prof` = [raio, x, tipo] de dentro para fora; tipo 0 borracha, 1 banda, 2 aro.
 * aceita também uma lista de perfis, para o cubo solto da moto. `faces` = discos do miolo, cada um com anéis [raio, x];
 * `lugs` = cravos de verdade, caixinhas [ângulo, x, raio, meia volta, meia largura, altura, giro, quanto tomba para o lado].
 */
export function turned({ prof, wide, sides = 40, faces = [], lugs = [] }) {
  const pos = [];
  const nor = [];
  const uv = [];
  const mat = [];
  const idx = [];
  const skin = (rows, base) => {
    for (let i = 0; i < rows - 1; i++) {
      for (let k = 0; k < sides; k++) {
        const a = base + i * (sides + 1) + k;
        const b = a + sides + 1;
        idx.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  };
  for (const line of Array.isArray(prof[0][0]) ? prof : [prof]) {
    const n = line.length;
    const base = pos.length / 3;
    for (let i = 0; i < n; i++) {
      const a = line[Math.max(0, i - 1)];
      const b = line[Math.min(n - 1, i + 1)];
      let nr = b[1] - a[1];
      let nx = -(b[0] - a[0]);
      const l = Math.hypot(nr, nx) || 1;
      nr /= l;
      nx /= l;
      for (let k = 0; k <= sides; k++) {
        const t = (k / sides) * TAU;
        const c = Math.cos(t);
        const s = Math.sin(t);
        pos.push(line[i][1], line[i][0] * s, line[i][0] * c);
        nor.push(nx, nr * s, nr * c);
        uv.push(k / sides, line[i][1] / wide);
        mat.push(line[i][2], line[i][0]);
      }
    }
    skin(n, base);
  }
  for (const [t, x, r, along, across, tall, turn, lean = 0] of lugs) {
    const c = Math.cos(t);
    const s = Math.sin(t);
    const ct = Math.cos(turn);
    const st = Math.sin(turn);
    const cl = Math.cos(lean);
    const sl = Math.sin(lean);
    // eixos do cravo: para fora, no sentido da roda e de lado
    const out = [sl, cl * s, cl * c];
    const run = [0, c, -s];
    const flank = [cl, -sl * s, -sl * c];
    const at = (u, v, h) => {
      const p = u * ct - v * st;
      const q = u * st + v * ct;
      return [x + flank[0] * q + out[0] * h, s * r + out[1] * h + run[1] * p + flank[1] * q, c * r + out[2] * h + run[2] * p + flank[2] * q];
    };
    const quad = (p, normal) => {
      const o = pos.length / 3;
      for (const v of p) {
        pos.push(...v);
        nor.push(...normal);
        uv.push(t / TAU, v[0] / wide);
        mat.push(1, Math.hypot(v[1], v[2]));
      }
      idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    };
    const k = 0.84;
    const lo = [[-along, -across], [along, -across], [along, across], [-along, across]].map(([u, v]) => at(u, v, -0.004));
    const hi = [[-along * k, -across * k], [along * k, -across * k], [along * k, across * k], [-along * k, across * k]].map(([u, v]) => at(u, v, tall));
    quad([hi[0], hi[1], hi[2], hi[3]], out);
    const dirs = [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([u, v]) => {
      const p = u * ct - v * st;
      const q = u * st + v * ct;
      return [flank[0] * q, run[1] * p + flank[1] * q, run[2] * p + flank[2] * q];
    });
    for (let e = 0; e < 4; e++) quad([lo[e], lo[(e + 1) % 4], hi[(e + 1) % 4], hi[e]], dirs[e]);
  }
  /** daqui para a frente só vêm os miolos: a sombra da moto pula essa parte, porque o sol passa entre os raios. */
  const solid = idx.length;
  for (const rings of faces) {
    const base = pos.length / 3;
    const s = Math.sign(rings[0][1]) || 1;
    for (const [r, x] of rings) {
      for (let k = 0; k <= sides; k++) {
        const t = (k / sides) * TAU;
        pos.push(x, r * Math.sin(t), r * Math.cos(t));
        nor.push(s, 0, 0);
        uv.push(k / sides, r);
        mat.push(3, r);
      }
    }
    skin(rings.length, base);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
  g.setAttribute('aMat', new THREE.BufferAttribute(new Float32Array(mat), 2));
  g.setIndex(idx);
  g.userData.solid = solid;
  return g;
}

export const WHEEL_VS = /* glsl */ `
${VS_COMMON}
in vec2 aMat;
in mat4 iM;
in mat4 iPrev;
in vec4 iC; // cor do aro, giro
out vec3 vP; out vec3 vN; out vec3 vO; out vec2 vT; out vec2 vM; flat out vec4 vC; flat out vec3 vAx; flat out float vG; flat out float vS;
void main() {
  vO = position; vT = uv; vM = aMat; vC = iC;
  // canto da matriz: desenho do aro (inteiro, com 8 a mais no fantasma) e transparência (fração)
  float q = iPrev[3].w - 1.0;
  vS = floor(q + 0.001); vG = (q - vS) / 0.99;
  vec3 p = (iM * vec4(position, 1.0)).xyz;
  vN = mat3(iM) * normal; vAx = mat3(iM) * vec3(1.0, 0.0, 0.0);
  vP = p;
  place(p, (iPrev * vec4(position, 1.0)).xyz);
}
`;

export const WHEEL_DEPTH_VS = 'in mat4 iM;\nvoid main() { gl_Position = projectionMatrix * viewMatrix * iM * vec4(position, 1.0); }';

/** `face` = o miolo da roda; `band` = os blocos da banda de rodagem. */
export const wheelFS = ({ face, band }) => /* glsl */ `
precision highp float; precision highp int; precision highp sampler2DShadow;
${BASE}${SKY}${LIGHT}${HEAD}${OUT}${SOUL}
in vec3 vP; in vec3 vN; in vec3 vO; in vec2 vT; in vec2 vM; flat in vec4 vC; flat in vec3 vAx; flat in float vG; flat in float vS;
uniform float uDirt; uniform vec3 uDirtCol;
void main() {
  if (vG > 0.004 && ign(gl_FragCoord.xy) < vG) discard;
  fxBegin(vP);
  vec3 N = normalize(vN), V = normalize(cameraPosition - vP);
  if (vS > 7.5) { emitPixel(soul(vC.rgb, N, V), 0.0, N, vP); return; }
  // sem o desfoque de movimento os raios da roda aparecem congelados, um a um
  float spin = clamp(abs(vC.w) / 34.0, 0.0, 1.0) * 0.68 * FXV(FX_DESFOQUE);
  vec3 alb = vec3(0.016); float rough = 0.82, ao = 1.0, metal = 0.0;
  float ang = vT.x * TAU;
  if (vM.x > 2.5) {
${face}  } else if (vM.x > 1.5) { alb = vC.rgb * 0.9; rough = 0.35; }
  else if (vM.x > 0.5) {
${band}  } else {
    float t = smoothstep(0.35, 0.5, abs(fract(vM.y * 60.0) - 0.5));
    alb = vec3(0.018) + 0.008 * t;
  }
  float n = texture(uNoise, vec2(vT.x * 3.0, vM.y * 3.0) * mix(1.0, 0.12, spin)).g;
  float cov = smoothstep(0.52, 0.72, n + (vM.x > 0.5 && vM.x < 1.5 ? -0.03 : vM.x < 1.5 ? 0.02 : -0.08) + uDirt * 0.14) * mix(0.9, 0.55, spin) * FXV(FX_RUIDO);
  alb = mix(alb, uDirtCol * 0.9, cov); rough = mix(rough, 0.75, cov);
  float sh = sunShadow(vP, normalize(vN), -0.2);
  Surf sf = Surf(alb, rough, metal, N, ao * 0.8, 0.0, vec3(1.0), 0.04, 0.0);
  vec3 col = shade(sf, vP, V, sh);
#ifdef HEADS
  col += headlights(vP, N, V, alb, rough) * uHeadOn * 0.5;
#endif
  emitPixel(col, gFrac, N, vP);
}
`;

const R = 0.335;
const W = 0.115;

/** roda do carro: oito raios grossos de liga. */
export const RODA_CARRO = {
  build: (slim) => turned(slim ? {
    wide: W, sides: 16, prof: [[0.2, -W * 0.88, 2], [0.285, -W * 1.05, 0], [R, -W * 0.85, 1], [R, W * 0.85, 1], [0.285, W * 1.05, 0], [0.198, W * 0.7, 2]],
    faces: [[[0.198, W * 0.42], [0.0001, W * 0.74]]],
  } : {
    wide: W,
    prof: [
      [0.19, -W * 0.85, 2], [0.215, -W * 0.95, 2], [0.225, -W, 0], [0.285, -W * 1.06, 0], [0.318, -W * 0.96, 0], [R, -W * 0.8, 1],
      [R + 0.002, 0, 1], [R, W * 0.8, 1], [0.318, W * 0.96, 0], [0.285, W * 1.06, 0], [0.228, W * 0.99, 0], [0.222, W * 0.93, 2], [0.212, W * 0.95, 2],
      [0.2, W * 0.82, 2], [0.196, W * 0.35, 2],
    ],
    faces: [[[0.198, W * 0.42], [0.14, W * 0.62], [0.075, W * 0.72], [0.0001, W * 0.74]]],
  }),
  face: /* glsl */ `    // cinco desenhos: oito raios grossos, cinco pontas de estrela, doze raios finos em v, disco com furos na beira e favo
    float r = vM.y;
    float many = vS < 0.5 ? 8.0 : vS < 1.5 ? 5.0 : 12.0;
    float a = abs(fract(vT.x * many) - 0.5) / many * TAU * r;
    float wide = vS < 0.5 ? mix(0.021, 0.03, smoothstep(0.17, 0.05, r)) : vS < 1.5 ? mix(0.024, 0.046, smoothstep(0.19, 0.06, r)) : 0.0115;
    if (vS > 1.5) a = abs(abs(fract(vT.x * 12.0) - 0.5) / 12.0 * TAU * r - 0.05 * smoothstep(0.04, 0.19, r) * 0.55);
    float spoke = smoothstep(wide + 0.003, wide - 0.003, a);
    float full = 0.36;
    if (vS > 3.5) {
      vec2 k = abs(fract(vT.x * 11.0 + vec2(r, -r) * 27.0) - 0.5);
      spoke = smoothstep(0.36, 0.4, max(k.x, k.y)); a = 1.0; full = 0.42;
    } else if (vS > 2.5) {
      float d = length(vec2(r - 0.152, (fract(vT.x * 12.0) - 0.5) / 12.0 * TAU * r));
      spoke = smoothstep(0.011, 0.014, d); a = smoothstep(0.02, 0.011, d) + smoothstep(0.006, 0.0, abs(r - 0.118)); full = 0.93;
    }
    spoke = max(spoke, smoothstep(0.052, 0.046, r));
    spoke = max(spoke, smoothstep(0.178, 0.184, r));
    float edge = vS > 2.5 ? clamp(a, 0.0, 1.0) * spoke * step(vS, 3.5) : smoothstep(wide - 0.009, wide, a) * spoke;
    float cover = mix(spoke, full + (1.0 - full) * smoothstep(0.17, 0.045, r), spin);
    vec3 disc = mix(vec3(0.02), vec3(0.2, 0.19, 0.18), smoothstep(0.15, 0.14, r) * smoothstep(0.05, 0.06, r) * 0.7);
    alb = mix(disc, vC.rgb, cover);
    rough = mix(0.6, 0.35, cover); ao = mix(0.35, 1.0, cover);
    N = normalize(N + vAx * 0.0 + normalize(cross(vAx, normalize(vP))) * edge * 0.25 * (1.0 - spin));
    float bolt = smoothstep(0.007, 0.004, length(vec2(r - 0.033, (fract(vT.x * 5.0) - 0.5) / 5.0 * TAU * r)));
    alb = mix(alb, vec3(0.05), bolt * (1.0 - spin));
`,
  band: /* glsl */ `    // blocos de borracha da banda
    float row = floor((vT.y * 0.5 + 0.5) * 4.0);
    float u = fract(vT.x * 26.0 + row * 0.5);
    float v = fract((vT.y * 0.5 + 0.5) * 4.0);
    float block = smoothstep(0.08, 0.18, u) * smoothstep(0.96, 0.86, u) * smoothstep(0.04, 0.14, v) * smoothstep(0.98, 0.88, v);
    block = mix(block, 0.6, spin);
    alb = mix(vec3(0.006), vec3(0.028), block); ao = mix(0.4, 1.0, block);
`,
};
