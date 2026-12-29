/** objetos do percurso: obstáculos, arcos de largada e chegada, placas de curva, casas e torcida. */
import * as THREE from '../../vendor/three-0.187.0.min.js';
import { TAU, clamp, lerp, rng, smooth } from '../util.js';
import { BASE, DEPTH_FS, HEAD, LIGHT, OUT, PACK, SKY, STILL_FS, VS_COMMON } from './glsl.js';
import { Mesher, NEAR_FS, NEAR_VS, bough, frond, leafCard } from './flora.js';
import { Copias, K, Kit, LIME, PAINT_FS, PAINT_VS, SNOW, arch, banner, house, person, signGeo, textAtlas } from './kit.js';
import { rampa } from './rampa.js';
import { ROCK_M, retire } from './textures.js';

const norm = (a) => {
  const l = Math.hypot(...a) || 1;
  return a.map((v) => v / l);
};

// ------------------------------------------------------------------ árvore no chão

/** tronco com raiz arrancada numa ponta e galhos quebrados. deitado ao longo de +y, em metros. */
function deadTree(mapId, seed, L, R, lush, whole) {
  const r = rng(Math.floor(seed * 9999) + 3);
  const m = new Mesher();
  const bx = r.range(-0.16, 0.16);
  const bz = r.range(-0.1, 0.1);
  const axis = (t) => [bx * Math.sin(t * 3.1), L * t, bz * Math.sin(t * 3.1)];
  const pts = [];
  const rad = [];
  const n = 9;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push(axis(t));
    rad.push(R * lerp(1, whole ? 0.16 : 0.8, t ** (whole ? 0.9 : 1.1)) * (t < 0.08 ? 1.25 : 1));
  }
  m.tube(pts, rad, 14, 0, { vScale: 0.42, ao: () => 0.85, sway: () => 0, rib: (a) => 1 + 0.05 * Math.sin(a * 3 + seed * 20) + 0.035 * Math.sin(a * 7), cap: !whole });
  // torrão de terra e raízes
  const clod = [];
  for (let i = 0; i <= 5; i++) clod.push([0, -0.42 + i * 0.13, 0]);
  m.tube(clod, [0.1, 0.62, 0.86, 0.82, 0.52, R * 1.1].map((q) => q * (0.7 + R)), 14, 0, { vScale: 0.5, ao: () => 0.6, rib: (a) => 1 + 0.16 * Math.sin(a * 5 + seed * 9) + 0.1 * Math.sin(a * 11) });
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * TAU + r.range(-0.2, 0.2);
    const len = r.range(0.55, 1.25);
    const d = [Math.cos(a), r.range(-0.55, 0.1), Math.sin(a)];
    const p0 = [d[0] * 0.3, -0.15, d[2] * 0.3];
    const p1 = [p0[0] + d[0] * len * 0.55, p0[1] + d[1] * len * 0.4, p0[2] + d[2] * len * 0.55];
    const p2 = [p1[0] + d[0] * len * 0.4 + r.range(-0.16, 0.16), p1[1] + r.range(-0.3, 0.2), p1[2] + d[2] * len * 0.4 + r.range(-0.16, 0.16)];
    m.tube([p0, p1, p2], [0.095, 0.05, 0.012], 6, 0, { vScale: 1.2, ao: () => 0.7 });
  }
  // tocos de galho
  for (let k = 0; k < 13; k++) {
    const t = r.range(0.2, 0.96);
    const a = r() * TAU;
    const p = axis(t);
    const len = r.range(0.18, 0.55);
    const d = norm([Math.cos(a), r.range(0.2, 0.7), Math.sin(a)]);
    m.tube([p, p.map((v, i) => v + d[i] * (R * 0.6 + len))], [0.045, 0.018], 5, 0, { vScale: 1, ao: () => 0.9, cap: true });
  }
  if (mapId === 'serra') {
    const rows = whole ? 20 : 6;
    let turn = r() * TAU;
    for (let l = 0; l < rows; l++) {
      const t = lerp(whole ? 0.13 : 0.24, 0.985, l / (rows - 1));
      const count = Math.round(lerp(8, 5, t));
      for (let k = 0; k < count; k++) {
        turn += TAU / count + r.range(-0.2, 0.2);
        if (r() > lush) continue;
        const len = L * (whole ? 0.23 : 0.17) * (1.04 - t) ** 0.84 * r.range(0.75, 1.15) + (whole ? 0.24 : 0.55);
        bough(m, axis(t), turn, len, { rise: lerp(0.1, 0.5, t), droop: 0.5 + r.range(-0.1, 0.12), fold: r.range(0.5, 0.9), width: 0.44, segs: 3, q: r() < 0.5 ? 0 : 1, ao0: 0.35, ao1: 0.95, top: 0 });
      }
    }
  } else if (mapId === 'mata') {
    // a que já estava no chão foi serrada para abrir passagem: sobra o tronco grosso, com a madeira clara no corte
    const limbs = whole ? 9 : 2;
    for (let k = 0; k < limbs; k++) {
      const t = whole ? lerp(0.5, 0.98, k / (limbs - 1)) : 0.3 + k * 0.17;
      const a = k * 2.39996 + r();
      const p = axis(t);
      const len = r.range(0.7, 1.35) * (1.15 - t * 0.5);
      const d = norm([Math.cos(a), 0.55, Math.sin(a)]);
      const e = p.map((v, i) => v + d[i] * len);
      m.tube([p, e], [0.07, 0.02], 6, 0, { vScale: 1, ao: () => 0.75 });
      const cards = Math.round(26 * lush);
      for (let c = 0; c < cards; c++) {
        const u = r() * 2 - 1;
        const q = r() * TAU;
        const h = Math.sqrt(1 - u * u);
        const o = [h * Math.cos(q), u, h * Math.sin(q)];
        // galho serrado: folhas soltas em volta da ponta, sem formar bola
        const s = whole ? r.range(0.45, 0.8) : r.range(0.05, 0.62);
        leafCard(m, e.map((v, i) => v + o[i] * s), o, r.range(0.75, 1.1), 0, r.range(0.55, 1), 0, r, whole ? 0.5 : 1.4);
      }
    }
    for (let k = 0; k < 5; k++) frond(m, axis(r.range(0.1, 0.5)), r() * TAU, r.range(0.5, 0.9), 1.2, 1.1, 0.2, 2, r, 0.5, 0, 4);
  } else {
    const limb = (p, d, len, rr, lvl) => {
      const q = p.map((v, i) => v + d[i] * len);
      m.tube([p, q], [rr, rr * 0.55], 5, 0, { vScale: 1, ao: () => 0.9 });
      if (lvl === 0) {
        for (let k = 0; k < 2 * lush; k++) leafCard(m, q, d, r.range(0.5, 0.8), 1, 0.9, 0, r, 0.8);
        return;
      }
      for (let k = 0; k < 3; k++) limb(q, norm(d.map((v) => v + r.range(-0.7, 0.7))), len * r.range(0.55, 0.8), rr * 0.55, lvl - 1);
    };
    for (let k = 0; k < 7; k++) {
      const a = k * 2.39996;
      limb(axis(lerp(0.42, 0.98, k / 6)), norm([Math.cos(a), 0.8, Math.sin(a)]), r.range(0.5, 0.95), 0.07, 2);
    }
  }
  return m.geometry();
}

function logPile(h, c) {
  const m = new Mesher();
  for (const l of h.logs) {
    const a = [l.a.x - c.x, l.a.y - c.y + l.r * 0.86, l.a.z - c.z];
    const b = [l.b.x - c.x, l.b.y - c.y + l.r * 0.86, l.b.z - c.z];
    const mid = a.map((v, i) => (v + b[i]) / 2);
    const rib = (q) => 1 + 0.04 * Math.sin(q * 3 + l.seed * 30);
    m.tube([mid, a], [l.r, l.r], 16, 0, { vScale: 0.5, ao: (t, q) => 0.75 + 0.25 * Math.sin(q), cap: true, rib });
    m.tube([mid, b], [l.r, l.r], 16, 0, { vScale: 0.5, ao: (t, q) => 0.75 + 0.25 * Math.sin(q), cap: true, rib });
  }
  return m.geometry();
}

const CAST_ONE_FS = /* glsl */ `
precision highp float;
in vec2 vUv2; in vec4 vExt; out vec4 o;
uniform sampler2D uLeaf;
${PACK}
void main() {
  if (vExt.x > 0.5 && vExt.x < 1.5 && texture(uLeaf, vUv2).a < 0.4) discard;
#ifdef STILL
  o = pack3(gl_FragCoord.z);
#else
  o = pack2(gl_FragCoord.z);
#endif
}
`;

// ------------------------------------------------------------------ pedras

/** pedra lascada: esfera cortada por planos ao acaso. */
export function boulder(seed, sub) {
  const r = rng(seed * 77 + 5);
  const t = (1 + Math.sqrt(5)) / 2;
  let v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(norm);
  let f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  for (let k = 0; k < sub; k++) {
    const mid = new Map();
    const half = (a, b) => {
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      if (!mid.has(key)) {
        v.push(norm(v[a].map((c, i) => c + v[b][i])));
        mid.set(key, v.length - 1);
      }
      return mid.get(key);
    };
    f = f.flatMap(([a, b, c]) => {
      const x = half(a, b);
      const y = half(b, c);
      const z = half(c, a);
      return [[a, x, z], [b, y, x], [c, z, y], [x, y, z]];
    });
  }
  const planes = Array.from({ length: 13 }, () => [norm([r.range(-1, 1), r.range(-0.8, 1), r.range(-1, 1)]), r.range(0.6, 0.9)]);
  v = v.map((p) => {
    let q = p;
    for (let k = 0; k < 2; k++) {
      for (const [n, h] of planes) {
        const e = q[0] * n[0] + q[1] * n[1] + q[2] * n[2] - h;
        if (e > 0) q = q.map((c, i) => c - n[i] * e * 0.94);
      }
    }
    const w = 1 + 0.05 * Math.sin(p[0] * 5 + seed) * Math.sin(p[1] * 6 + 2) * Math.sin(p[2] * 5 + 4);
    return [q[0] * w * 1.14, q[1] * w * 0.98, q[2] * w * 1.08];
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v.flat()), 3));
  g.setIndex(f.flat());
  g.computeVertexNormals();
  return g;
}

const ROCK_VS = /* glsl */ `
${VS_COMMON}
in vec4 iA; // x, y, z, tamanho
in vec4 iQ; // rotação
in vec4 iB; // chão, semente
out vec3 vP; out vec3 vL; out vec3 vLN; flat out vec4 vQ; flat out vec4 vI;
vec3 turn(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main() {
  vL = position * iA.w; vLN = normal; vQ = iQ; vI = iB;
  vec3 p = iA.xyz + turn(iQ, vL);
  vP = p;
  place(p, p);
}
`;
const ROCK_FS = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2DShadow;
${BASE}${SKY}${LIGHT}${HEAD}${OUT}
in vec3 vP; in vec3 vL; in vec3 vLN; flat in vec4 vQ; flat in vec4 vI;
uniform sampler2D uRock, uRockN;
uniform float uWet;
vec3 turn(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main() {
  fxBegin(vP);
  vec3 V = normalize(cameraPosition - vP);
  vec3 ln = normalize(vLN);
  vec3 w = pow(abs(ln), vec3(4.0)); w /= w.x + w.y + w.z;
  vec3 q = vL * ${(2.4 / ROCK_M).toFixed(4)} + vI.y;
  vec4 a = texture(uRock, q.zy), b = texture(uRock, q.xz), c = texture(uRock, q.xy);
  vec4 na = texture(uRockN, q.zy), nb = texture(uRockN, q.xz), nc = texture(uRockN, q.xy);
  vec4 col0 = a * w.x + b * w.y + c * w.z;
  vec4 nn = na * w.x + nb * w.y + nc * w.z;
  vec2 sa = (na.rg - 0.5) * 3.2, sb = (nb.rg - 0.5) * 3.2, sc = (nc.rg - 0.5) * 3.2;
  vec3 bump = vec3(sb.x * w.y + sc.x * w.z, sa.y * w.x + sc.y * w.z, sa.x * w.x + sb.y * w.y);
  vec3 N0 = normalize(turn(vQ, ln));
  vec3 N = normalize(turn(vQ, normalize(ln - bump * 0.55 * FXV(FX_NORMAIS))));
  vec3 alb = col0.rgb * col0.rgb * mix(0.8, 1.2, fract(vI.y * 13.0));
  float rough = nn.b, sss = 0.0;
  float low = smoothstep(-0.05, 0.4, vP.y - vI.x);
  float ao = nn.a * mix(0.35, 1.0, low);
  float n = texture(uNoise, vP.xz * 0.55).g;
  vec3 flatC = MAP == 2 ? vec3(0.8, 0.38, 0.18) : vec3(0.4, 0.46, 0.52);
#if MAP == 0
  float cap = smoothstep(0.42, 0.6, N0.y + (n - 0.5) * 0.7 + bump.x * 0.05);
  alb = mix(alb, vec3(0.85, 0.88, 0.93), cap); rough = mix(rough, 0.6, cap); sss = cap; ao = mix(ao, 1.0, cap * 0.7);
#elif MAP == 1
  float moss = smoothstep(0.3, 0.75, N0.y * 0.6 + n * 0.75);
  alb = mix(alb * 0.75, vec3(0.075, 0.12, 0.022), moss * 0.85);
  rough = mix(rough, 0.35, uWet * (1.0 - moss) * 0.7);
#elif MAP == 2
  alb = mix(alb, vec3(0.55, 0.32, 0.19), smoothstep(0.55, 0.95, N0.y + (n - 0.5) * 0.4) * 0.5);
#endif
  alb = mix(flatC, alb, FXV(FX_RUIDO));
  float sh = sunShadow(vP, N0, -0.4);
  Surf sf = Surf(alb, rough, 0.0, N, ao, sss, vec3(1.0, 0.66, 0.52), 0.04, 0.15 * sss);
  vec3 col = shade(sf, vP, V, sh);
#ifdef HEADS
  col += headlights(vP, N, V, alb, rough) * uHeadOn;
#endif
  emitPixel(col, gFrac, N, vP);
}
`;

export class Props {
  constructor(view, mapId, mapIndex, track, world, tex, flora, { heads, text }) {
    this.view = view;
    this.track = track;
    this.world = world;
    const { G, own, q } = view;
    const defines = { MAP: mapIndex, BLOCKERS: q.blockers, TAPS: q.taps, ...(heads ? { HEADS: heads } : {}) };
    this.group = new THREE.Group();
    /** sombra de quem se mexe (`shade`) e do que fica parado (`rest`). */
    this.shade = new THREE.Group();
    this.rest = new THREE.Group();
    this.back = new THREE.Group();
    view.main.add(this.group);
    view.casters.add(this.shade);
    view.still.add(this.rest);
    view.mirrored.add(this.back);
    this.mats = [];
    this.geos = [];
    this.sets = [];
    const night = heads || view.light.sun.y < 0.3;
    const glow = { value: night ? (view.light.preset.night ? 1.5 : 2.6) : 0.35 };
    const mk = (vs, fs, uniforms, extra = {}) => {
      const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vs, fragmentShader: fs, uniforms: { ...G, ...uniforms }, defines: { ...defines, ...extra.defines }, side: extra.side ?? THREE.FrontSide });
      this.mats.push(m);
      return m;
    };
    const keep = (g) => {
      this.geos.push(g);
      return g;
    };
    const pose = (mesh, cull = false) => {
      mesh.matrixAutoUpdate = false;
      mesh.frustumCulled = cull;
      return mesh;
    };

    // --- obstáculos de madeira
    this.trees = [];
    for (const h of track.hazards) {
      if (h.type !== 'tronco' && h.type !== 'cai' && h.type !== 'toras') continue;
      const u = {
        uModel: { value: new THREE.Matrix4() }, uPrevModel: { value: new THREE.Matrix4() }, uFloor: { value: new THREE.Vector3(-999, -999, 1) }, uLeaf: flora.own.uLeaf,
      };
      let geo;
      let entry;
      if (h.type === 'toras') {
        const c = { x: h.logs[0].a.x, y: h.logs[0].a.y, z: h.logs[0].a.z };
        geo = keep(logPile(h, c));
        u.uModel.value.makeTranslation(c.x, c.y, c.z);
        u.uPrevModel.value.copy(u.uModel.value);
        entry = { h, u, at: new THREE.Vector3(c.x, c.y, c.z) };
      } else {
        const L = Math.hypot(h.tip.x - h.root.x, h.tip.y - h.root.y, h.tip.z - h.root.z);
        const whole = h.type === 'cai';
        const R = h.radius * (whole ? 0.85 : 1.22);
        geo = keep(deadTree(mapId, h.seed, L, R, whole ? 0.95 : 0.62, whole));
        u.uFloor.value.set(h.root.y, h.tip.y, L);
        entry = { h, u, L, R, at: new THREE.Vector3(h.root.x, h.root.y, h.root.z) };
      }
      const mesh = pose(new THREE.Mesh(geo, mk(NEAR_VS, NEAR_FS, u, { defines: { ONE: 1 }, side: THREE.DoubleSide })));
      const still = h.type !== 'cai';
      const cast = pose(new THREE.Mesh(geo, mk(NEAR_VS, CAST_ONE_FS, u, { defines: { ONE: 1, ...(still ? { STILL: 1 } : {}) }, side: THREE.DoubleSide })));
      this.group.add(mesh);
      (still ? this.rest : this.shade).add(cast);
      entry.still = still;
      // bola em volta da árvore inteira, da raiz à ponta
      const [p, q] = h.type === 'toras' ? [h.logs[0].a, h.logs[h.logs.length - 1].b] : [h.root, h.tip];
      entry.mid = new THREE.Vector3((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2);
      entry.reach = Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) * (still ? 0.6 : 1.1) + 3;
      entry.mesh = mesh;
      entry.cast = cast;
      this.trees.push(entry);
      this.poseTree(entry, true);
    }

    // --- pedras
    const uRock = { uRock: { value: tex.rock.texture }, uRockN: { value: tex.rockN.texture }, uWet: own.uWet };
    const rockMat = mk(ROCK_VS, ROCK_FS, uRock);
    const rockCast = mk(ROCK_VS, DEPTH_FS, {});
    const rockStill = mk(ROCK_VS, STILL_FS, {});
    const list = world.rocks.map((k) => ({ ...k, ground: k.y - k.r * 0.12 }));
    this.rolling = [];
    for (const h of track.hazards) {
      for (const k of h.rocks ?? []) {
        const item = { x: k.x, y: k.y + k.r * 0.55, z: k.z, r: k.r, seed: k.seed, s: h.s, ground: k.y, big: true };
        if (h.type === 'rola') this.rolling.push({ h, item, q: new THREE.Quaternion(), last: { ...h.from } });
        list.push(item);
      }
    }
    const e = new THREE.Euler();
    for (const k of list) {
      const t = rng(Math.floor(k.seed * 9973));
      k.q = new THREE.Quaternion().setFromEuler(e.set(t.range(-0.3, 0.3), t() * TAU, t.range(-0.3, 0.3)));
      k.shape = Math.floor(t() * 3);
    }
    this.rocks = list;
    const names = ['iA', 'iQ', 'iB'];
    this.rockSets = [];
    this.rockFar = [];
    this.rockRest = [];
    this.rockRoll = [];
    for (let i = 0; i < 3; i++) {
      const base = keep(boulder(i + 1, 2));
      this.rockSets.push(this.copies(keep(boulder(i + 1, 3)), 60, rockMat, names));
      this.rockFar.push(this.copies(base, 90, rockMat, names));
      // as paradas entram no mapa parado; as que rolam, no de cada quadro
      const mine = list.filter((k) => k.shape === i);
      const roll = this.rolling.filter((k) => k.item.shape === i).length;
      const rest = this.copies(base, Math.max(1, mine.length - roll), rockStill, names, { parent: this.rest });
      rest.list = mine.filter((k) => !this.rolling.some((r) => r.item === k));
      this.rockRest.push(rest);
      if (!roll) continue;
      const loose = this.copies(base, roll, rockCast, names, { parent: this.shade });
      loose.list = this.rolling.filter((k) => k.item.shape === i).map((k) => k.item);
      this.rockRoll.push(loose);
    }

    // --- placas de curva
    this.signs = world.decor.signs.map((k) => ({ ...k, fall: 0, going: 0 }));
    const uText = { uText: { value: text }, uGlow: glow, uWet: own.uWet, uCarA: own.uCarA };
    this.signSet = this.copies(keep(signGeo()), Math.max(1, this.signs.length), mk(PAINT_VS, PAINT_FS, uText, { defines: { INST: 1 } }), ['iA', 'iB'], { cast: mk(PAINT_VS, DEPTH_FS, uText, { defines: { INST: 1 } }) });
    this.people = world.decor.people;
    // a torcida de perto e a de longe, que é a maior parte e quase não custa
    const skin = mk(PAINT_VS, PAINT_FS, uText, { defines: { INST: 2 } });
    const shadow = mk(PAINT_VS, DEPTH_FS, uText, { defines: { INST: 2 } });
    const summer = mapId === 'rio';
    this.crowd = [
      { reach: 34, set: this.copies(keep(person({ summer })), 46, skin, ['iA', 'iB'], { cast: shadow }) },
      { reach: 150, set: this.copies(keep(person({ summer, far: true })), 170, skin, ['iA', 'iB'], { cast: shadow }) },
    ];

    // --- arcos, bandeiras, fitas e casas: peças fixas
    const paint = mk(PAINT_VS, PAINT_FS, uText, { defines: { INST: 0 } });
    const paintCast = mk(PAINT_VS, STILL_FS, uText, { defines: { INST: 0 }, side: THREE.DoubleSide });
    const fixed = (kit) => {
      if (!kit.idx.length) return;
      const geo = keep(kit.geometry());
      geo.computeBoundingSphere();
      this.group.add(pose(new THREE.Mesh(geo, paint), true));
      this.rest.add(pose(new THREE.Mesh(geo, paintCast), true));
      this.back.add(pose(new THREE.Mesh(geo, paint), true));
    };
    const p = {};
    const spot = (s, d) => {
      track.toWorld(s, d, p);
      return { x: p.x, z: p.z, th: p.th, y: track.heightAt(p.x, p.z, s) };
    };
    world.decor.arches.forEach((a, k) => {
      const kit = new Kit();
      arch(kit, a);
      const s0 = k ? track.finishS : track.startS;
      const hues = [LIME, [0.03, 0.12, 0.55], [0.75, 0.05, 0.03], [0.85, 0.5, 0.02]];
      for (const side of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
          const s = s0 - 12 + i * 7 + (k ? 3 : -8);
          const g = spot(s, side * (track.hw[Math.round(s)] + 2.2));
          banner(kit, { ...g, rot: g.th + (side > 0 ? Math.PI : 0) }, hues[(i + k) % 4], i * 0.21 + k);
        }
        // fita listrada separando a torcida
        let prev = null;
        for (let i = 0; i <= 14; i++) {
          const s = clamp(s0 - 38 + i * 3, 4, track.n - 5);
          const g = spot(s, side * (track.hw[Math.round(s)] + 2.85));
          kit.at(0, 0, 0, 0);
          kit.tube([[g.x, g.y - 0.2, g.z], [g.x, g.y + 1.05, g.z]], 0.022, 5, [0.5, 0.36, 0.2], K.LISO);
          if (prev) {
            for (const hgt of [0.62, 0.98]) kit.quad([prev.x, prev.y + hgt - 0.05, prev.z], [g.x, g.y + hgt - 0.05, g.z], [g.x, g.y + hgt + 0.03, g.z], [prev.x, prev.y + hgt + 0.03, prev.z], SNOW, K.FITA, { u1: 5, sway: 0.25, seed: i * 0.3, both: true });
          }
          prev = g;
        }
      }
      fixed(kit);
    });
    for (const h of world.decor.houses) {
      const kit = new Kit();
      house(kit, h, mapId);
      fixed(kit);
    }
    const stakes = new Kit();
    for (const h of track.hazards) {
      if (h.type !== 'monte' && h.type !== 'salto') continue;
      for (const side of [-1, 1]) {
        const s = h.s - (h.type === 'salto' ? 3 : 0);
        const g = spot(s, side * (track.hw[Math.round(s)] + 0.9));
        stakes.at(g.x, g.y, g.z, g.th);
        stakes.tube([[0, -0.3, 0], [0, 1.25, 0]], 0.022, 5, [0.55, 0.4, 0.2], K.LISO);
        stakes.quad([0, 0.92, 0], [side * -0.42, 0.98, 0], [side * -0.42, 1.18, 0], [0, 1.24, 0], [0.9, 0.24, 0.01], K.LISO, { sway: 0.4, both: true });
      }
    }
    fixed(stakes);
    if (track.mega) fixed(rampa(track));
    this.frame = 0;
  }

  /** muitas cópias de uma malha, com a sombra ao lado quando ela se mexe junto. */
  copies(base, cap, material, names, { parent = this.group, cast = null } = {}) {
    const set = new Copias(base, cap, names, parent, material);
    if (cast) set.show(this.shade, cast);
    this.sets.push(set.geo);
    return set;
  }

  sow(set, k) {
    set.put(k.x, k.y, k.z, k.r, k.q.x, k.q.y, k.q.z, k.q.w, k.ground, k.seed, 0, 0);
  }

  /** quem faz sombra dentro do pedaço `q`: pedras em `sets`, árvores conforme `still`. */
  pick(q, sets, still) {
    const { view } = this;
    for (const t of this.trees) if (t.still === still) t.cast.visible = view.falls(q, t.mid.x, t.mid.y, t.mid.z, t.reach);
    for (const s of sets) {
      s.n = 0;
      for (const k of s.list) if (view.falls(q, k.x, k.y, k.z, k.r * 1.6)) this.sow(s, k);
      s.flush();
    }
  }

  /** sombra do que fica parado, para o mapa que só é refeito aos poucos. */
  cast(q) {
    this.pick(q, this.rockRest, true);
  }

  /** sombra do que se mexe, todo quadro. */
  move(q) {
    this.pick(q, this.rockRoll, false);
  }

  /** gira a árvore do ângulo em pé até deitada, sempre apoiada na raiz. */
  poseTree(t, first = false) {
    const { h, u } = t;
    if (h.type === 'toras') return;
    const dir = new THREE.Vector3(h.tip.x - h.root.x, h.tip.y - h.root.y, h.tip.z - h.root.z).normalize();
    const flat = new THREE.Vector3(dir.x, 0, dir.z).normalize();
    const a = h.type === 'cai' ? h.angle ?? 0 : Math.PI / 2;
    const k = Math.sin(a);
    const up = new THREE.Vector3(0, 1, 0);
    const y = up.clone().multiplyScalar(Math.cos(a)).addScaledVector(k > 0.98 ? dir : flat.clone().lerp(dir, k), k).normalize();
    const x = new THREE.Vector3().crossVectors(y, new THREE.Vector3(-flat.z, 0, flat.x)).normalize();
    const z = new THREE.Vector3().crossVectors(x, y).normalize();
    u.uPrevModel.value.copy(u.uModel.value);
    u.uModel.value.makeBasis(x, y, z).setPosition(h.root.x, h.root.y + lerp(0.1, t.R * 0.82, k), h.root.z);
    if (first) u.uPrevModel.value.copy(u.uModel.value);
    t.angle = a;
  }

  /** atualiza o que se mexe e escolhe o que está perto. devolve as placas atropeladas agora. */
  update(camera, cars, dt) {
    const e = camera.position;
    const hit = [];
    this.frame++;
    for (const t of this.trees) {
      const near = t.at.distanceToSquared(e) < 260 * 260;
      t.mesh.visible = near;
      if (!near) continue;
      if (t.h.type === 'cai' && (t.h.angle !== t.angle || t.live)) {
        t.live = t.h.angle !== t.angle;
        this.poseTree(t);
      }
    }
    for (const k of this.rolling) {
      const { h, item, q, last } = k;
      const w = h.pos;
      const dx = w.x - last.x;
      const dz = w.z - last.z;
      const l = Math.hypot(dx, dz);
      if (l > 1e-4 && l < 6) q.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(dz / l, 0, -dx / l), l / item.r));
      item.x = w.x;
      item.y = w.y - (h.state === 'espera' ? 0.2 : 0);
      item.z = w.z;
      item.ground = w.y - item.r * 0.8 - (h.hop ?? 0);
      item.q = q;
      k.last = { x: w.x, y: w.y, z: w.z };
    }
    if (this.frame % 6 === 1 || this.rolling.some((k) => k.h.state === 'movendo')) {
      for (const s of [...this.rockSets, ...this.rockFar]) s.n = 0;
      const seen = [];
      for (const k of this.rocks) {
        const d = (k.x - e.x) ** 2 + (k.z - e.z) ** 2;
        const far = 42 + k.r * 130;
        if (d < far * far) seen.push([d, k]);
      }
      seen.sort((a, b) => a[0] - b[0]);
      for (const [d, k] of seen) this.sow((d < (k.r * 24) ** 2 ? this.rockSets : this.rockFar)[k.shape], k);
      for (const s of [...this.rockSets, ...this.rockFar]) s.flush();
    }
    // placas
    const set = this.signSet;
    set.n = 0;
    for (const k of this.signs) {
      const d = (k.x - e.x) ** 2 + (k.z - e.z) ** 2;
      if (d > 170 * 170) continue;
      if (!k.going) {
        for (const c of cars) {
          const px = k.x - c.x;
          const pz = k.z - c.z;
          const along = px * Math.sin(c.yaw) + pz * Math.cos(c.yaw);
          const side = -px * Math.cos(c.yaw) + pz * Math.sin(c.yaw);
          if (Math.abs(along) < 2.2 && Math.abs(side) < 1.35) {
            k.going = 1;
            hit.push(k);
          }
        }
      } else if (k.fall < 1) k.fall = Math.min(1, k.fall + dt * 5.5);
      set.put(k.x, k.y, k.z, k.th, k.side, k.fall, k.s % 1, 0);
    }
    set.flush();
    this.cheer(e, cars[0], dt);
    return hit;
  }

  /** a torcida perto da câmera `e`. quem está entre ela e o jogador `me` some aos poucos, e quem levou um susto cai para o lado. */
  cheer(e, me, dt) {
    const [near, far] = this.crowd;
    const vx = me.x - e.x;
    const vz = me.z - e.z;
    const l2 = vx * vx + vz * vz || 1;
    near.set.n = 0;
    far.set.n = 0;
    for (const k of this.people) {
      if (k.gone) continue;
      const px = k.x - e.x;
      const pz = k.z - e.z;
      const dd = px * px + pz * pz;
      if (dd > far.reach * far.reach) {
        k.hit = null;
        continue;
      }
      // distância até a linha que vai da câmera ao jogador
      const t = clamp((px * vx + pz * vz) / l2, 0, 0.8);
      const block = Math.hypot(px - vx * t, pz - vz * t) < 1.5 + t * 0.9 || dd < 5.3;
      k.fade = clamp((k.fade ?? 0) + (block ? 0.12 : -0.12), 0, 1);
      if (k.fade >= 1) continue;
      let [x, z, look, down] = [k.x, k.z, k.look, 0];
      if (k.hit) {
        const h = k.hit;
        h.on = (h.on ?? 0) + dt;
        // pula, escorrega e depois volta andando para onde estava
        const away = smooth(0, 0.55, h.on) * (1 - smooth(2.5, 4.5, h.on)) * (1.3 + h.power * 1.3);
        x += h.x * away;
        z += h.z * away;
        down = Math.max(h.on, 0.01);
        look = Math.atan2(h.x, h.z);
        if (h.on > 4.6) k.hit = null;
      }
      (dd < near.reach * near.reach && near.set.n < near.set.cap ? near : far).set.put(x, k.y, z, look, k.h, down, k.seed, k.fade);
    }
    near.set.flush();
    far.set.flush();
  }

  /** tira a torcida de perto de um lugar, até a próxima largada. */
  clear({ x, z }, far) {
    for (const k of this.people) if (Math.hypot(k.x - x, k.z - z) < far) k.gone = true;
  }

  reset() {
    for (const k of this.signs) {
      k.fall = 0;
      k.going = 0;
    }
    for (const k of this.people) {
      k.hit = null;
      k.gone = false;
    }
    for (const t of this.trees) this.poseTree(t, true);
    for (const k of this.rolling) {
      k.last = { ...k.h.pos };
      k.q.identity();
    }
    this.frame = 0;
  }

  dispose() {
    for (const g of [this.group, this.shade, this.rest, this.back]) g.removeFromParent();
    retire(this.view.renderer, new Set(this.mats));
    for (const g of [...this.geos, ...this.sets]) g.dispose();
  }
}
