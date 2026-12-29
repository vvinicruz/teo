/** o que fica na calçada e na areia de copacabana: postes, orelhões, quiosques, postos de salvamento, guarda-sóis, grades e obras. */
import * as THREE from '../../vendor/three-0.187.0.min.js';
import { rng } from '../util.js';
import { STILL_FS } from './glsl.js';
import { Copias, INK, K, Kit, LIME, PAINT_FS, PAINT_VS, SNOW } from './kit.js';

const FERRO = [0.17, 0.18, 0.19];
const CONCRETO = [0.56, 0.55, 0.52];
const MADEIRA = [0.34, 0.2, 0.1];
const LARANJA = [0.86, 0.25, 0.01];

/** poste com um braço por cima da rua. o braço aponta para +z. */
function poste() {
  const k = new Kit();
  k.tube([[0, -0.1, 0], [0, 0.9, 0]], [0.13, 0.11], 7, FERRO, K.LISO);
  k.tube([[0, 0.9, 0], [0, 7.6, 0], [0, 8.35, 0.28], [0, 8.7, 0.95], [0, 8.8, 1.9]], [0.085, 0.06, 0.052, 0.045, 0.04], 6, FERRO, K.LISO);
  k.box([0, 8.8, 2.3], [0.15, 0.05, 0.46], [0.3, 0.31, 0.32], K.LISO);
  k.quad([-0.12, 8.74, 1.9], [0.12, 8.74, 1.9], [0.12, 8.74, 2.72], [-0.12, 8.74, 2.72], [1, 0.8, 0.52], K.LUZ, { both: true });
  return k.geometry();
}

/** orelhão: a casca em forma de ovo aberta na frente, com o telefone dentro. */
function orelhao() {
  const k = new Kit();
  k.tube([[0, -0.1, -0.1], [0, 1.1, -0.1]], 0.045, 6, FERRO, K.LISO);
  k.box([0, 1.18, -0.16], [0.17, 0.26, 0.09], [0.1, 0.12, 0.16], K.LISO);
  k.box([0.13, 1.2, -0.05], [0.035, 0.13, 0.035], INK, K.LISO);
  const rows = 6;
  const cols = 12;
  const at = (i, j) => {
    const a = (0.62 + (i / cols) * 4.98) + Math.PI * 0; // de um lado da abertura até o outro, por trás
    const b = -0.62 + (j / rows) * (Math.PI * 0.5 + 0.62);
    const r = 0.6 * Math.cos(b);
    return [Math.sin(a) * r, 1.5 + Math.sin(b) * 0.72, Math.cos(a) * r * 1.04 - 0.02];
  };
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) k.quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), [1, 1, 1], K.TINTA, { both: true });
  return k.geometry();
}

/** quiosque da orla: balcão de vidro, laje branca arredondada e deck. a frente é +z, virada para o calçadão. */
function quiosque() {
  const k = new Kit();
  k.box([0, 0.06, 0.4], [4.4, 0.06, 2.9], MADEIRA, K.TABUA, { faces: K.LISO, seed: 14 });
  k.box([0, 0.62, 0], [3.0, 0.52, 1.5], [0.7, 0.69, 0.66], K.LISO);
  k.box([0, 1.8, 0], [2.92, 0.7, 1.42], [0.03, 0.045, 0.05], K.VIDRO);
  k.box([0, 1.16, 1.62], [2.9, 0.035, 0.26], MADEIRA, K.LISO);
  for (const x of [-2.92, -0.98, 0.98, 2.92]) k.box([x, 1.8, 0], [0.05, 0.72, 1.47], [0.72, 0.71, 0.68], K.LISO);
  // laje oval
  const rim = 18;
  const P = (i, y, grow) => {
    const a = (i / rim) * Math.PI * 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const e = 0.62;
    return [Math.sign(c) * Math.abs(c) ** e * (3.9 + grow), y, Math.sign(s) * Math.abs(s) ** e * (2.4 + grow)];
  };
  for (let i = 0; i < rim; i++) {
    k.quad(P(i + 1, 2.56, -0.25), P(i, 2.56, -0.25), P(i, 2.68, 0), P(i + 1, 2.68, 0), SNOW, K.LISO, { ao: 0.8 });
    k.quad(P(i + 1, 2.68, 0), P(i, 2.68, 0), P(i, 2.86, 0), P(i + 1, 2.86, 0), SNOW, K.LISO);
    k.quad(P(i + 1, 2.86, 0), P(i, 2.86, 0), [0, 2.98, 0], [0, 2.98, 0], SNOW, K.LISO);
    k.quad(P(i, 2.56, -0.25), P(i + 1, 2.56, -0.25), [0, 2.56, 0], [0, 2.56, 0], [0.5, 0.49, 0.46], K.LISO, { ao: 0.5 });
  }
  for (const x of [-2, 0, 2]) k.quad([x - 0.4, 2.54, 1.2], [x + 0.4, 2.54, 1.2], [x + 0.4, 2.54, 1.8], [x - 0.4, 2.54, 1.8], [1, 0.78, 0.46], K.LUZ, { both: true });
  return k.geometry();
}

/** posto de salvamento: o bloco de concreto com a varanda em cima. */
function posto() {
  const k = new Kit();
  k.box([0, 1.55, 0], [1.5, 1.65, 1.5], CONCRETO, K.PEDRA);
  k.box([0, 3.3, 0], [2.1, 0.14, 2.1], [0.72, 0.71, 0.68], K.LISO);
  k.box([0, 4.55, -0.35], [1.35, 1.15, 1.1], [0.05, 0.07, 0.08], K.VIDRO);
  k.box([0, 5.85, 0], [2.0, 0.13, 2.0], [0.74, 0.73, 0.7], K.LISO);
  for (const [x, z] of [[-1.85, 1.85], [1.85, 1.85], [-1.85, -1.85], [1.85, -1.85]]) k.box([x, 4.6, z], [0.07, 1.2, 0.07], CONCRETO, K.LISO);
  for (const s of [-1, 1]) {
    k.box([0, 3.95, s * 2.02], [2.02, 0.42, 0.03], LARANJA, K.LISO);
    k.box([s * 2.02, 3.95, 0], [0.03, 0.42, 2.02], LARANJA, K.LISO);
  }
  k.box([0, 2.35, 1.52], [1.25, 0.42, 0.02], [0.012, 0.16, 0.08], K.TEXTO, { faces: K.LISO, seed: 2 });
  return k.geometry();
}

/** guarda-sol com duas cadeiras. */
function sombrinha() {
  const k = new Kit();
  const tilt = 0.12;
  k.tube([[0, -0.2, 0], [tilt, 2, 0]], 0.022, 4, [0.75, 0.75, 0.72], K.LISO);
  const n = 8;
  const P = (i) => [tilt * 0.8 + Math.sin((i / n) * Math.PI * 2) * 1.12, 1.62 + Math.sin((i / n) * Math.PI * 2) * -0.07, Math.cos((i / n) * Math.PI * 2) * 1.12];
  for (let i = 0; i < n; i++) k.quad(P(i), P(i + 1), [tilt, 2.08, 0], [tilt, 2.08, 0], SNOW, K.GOMO, { u0: i / n, u1: (i + 1) / n, both: true });
  for (const x of [-0.75, 0.7]) {
    k.quad([x - 0.26, 0.3, 0.9], [x + 0.26, 0.3, 0.9], [x + 0.26, 0.26, 0.38], [x - 0.26, 0.26, 0.38], SNOW, K.GOMO, { u0: 0, u1: 0.1, both: true });
    k.quad([x - 0.26, 0.26, 0.38], [x + 0.26, 0.26, 0.38], [x + 0.26, 0.85, 0.12], [x - 0.26, 0.85, 0.12], SNOW, K.GOMO, { u0: 0, u1: 0.1, both: true });
  }
  return k.geometry();
}

/** um pano da grade que fecha a rua: lona com o nome do rali e os pés de ferro. */
function grade() {
  const k = new Kit();
  k.box([0, 0.66, 0], [1.26, 0.47, 0.02], LIME, K.TEXTO, { faces: K.LISO, seed: 2 });
  for (const s of [-1, 1]) {
    k.tube([[s * 1.27, 0, 0], [s * 1.27, 1.2, 0]], 0.024, 5, [0.5, 0.51, 0.52], K.LISO);
    k.box([s * 0.95, 0.02, 0], [0.03, 0.02, 0.3], [0.4, 0.41, 0.42], K.LISO);
  }
  k.tube([[-1.27, 1.2, 0], [1.27, 1.2, 0]], 0.024, 5, [0.5, 0.51, 0.52], K.LISO);
  return k.geometry();
}

/** traves e rede de vôlei de praia. */
function rede() {
  const k = new Kit();
  for (const s of [-1, 1]) k.tube([[s * 4.6, -0.3, 0], [s * 4.6, 2.5, 0]], 0.045, 6, [0.8, 0.6, 0.05], K.LISO);
  k.quad([-4.6, 1.5, 0], [4.6, 1.5, 0], [4.6, 1.56, 0], [-4.6, 1.56, 0], SNOW, K.LISO, { both: true });
  k.quad([-4.6, 2.36, 0], [4.6, 2.36, 0], [4.6, 2.44, 0], [-4.6, 2.44, 0], SNOW, K.LISO, { both: true });
  for (let i = -11; i <= 11; i++) k.quad([i * 0.4 - 0.008, 1.5, 0], [i * 0.4 + 0.008, 1.5, 0], [i * 0.4 + 0.008, 2.4, 0], [i * 0.4 - 0.008, 2.4, 0], [0.12, 0.12, 0.13], K.LISO, { both: true });
  return k.geometry();
}

/** uma obra na rua: tapume listrado em volta do buraco, cones, areia e a placa. */
function obra(track, h) {
  const k = new Kit();
  const p = {};
  const spot = (s, d) => {
    track.toWorld(s, d, p);
    return { x: p.x, z: p.z, y: track.roadAt(s, d, p.x, p.z), th: p.th };
  };
  for (const w of h.shapes) {
    const l = Math.hypot(w.bx - w.ax, w.bz - w.az);
    const n = Math.max(1, Math.round(l / 1.7));
    const th = Math.atan2(w.bx - w.ax, w.bz - w.az) + Math.PI * 0.5;
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      k.at(w.ax + (w.bx - w.ax) * t, w.y - 0.95, w.az + (w.bz - w.az) * t, th);
      const half = l / n / 2 - 0.04;
      k.quad([half, 0.42, 0.05], [-half, 0.42, 0.05], [-half, 0.98, 0.05], [half, 0.98, 0.05], LARANJA, K.FITA, { u1: 3 });
      k.quad([-half, 0.42, -0.05], [half, 0.42, -0.05], [half, 0.98, -0.05], [-half, 0.98, -0.05], LARANJA, K.FITA, { u1: 3 });
      k.quad([-half, 0.98, -0.05], [half, 0.98, -0.05], [half, 0.98, 0.05], [-half, 0.98, 0.05], SNOW, K.LISO, { both: true });
      for (const s of [-1, 1]) k.box([s * (half - 0.15), 0.21, 0], [0.05, 0.22, 0.2], FERRO, K.LISO);
      if (i % 2 === 0) k.ball([half * 0.6, 1.06, 0], 0.085, [1, 0.55, 0.06], K.LUZ, { rows: 3, sides: 6 });
    }
  }
  const side = h.side;
  const r = rng(Math.floor(h.seed * 9999));
  const mid = spot(h.s + 0.4, side * 5.4);
  k.at(mid.x, mid.y, mid.z, mid.th);
  k.ball([0.5, -0.25, 1.3], 1.15, [0.55, 0.42, 0.28], K.PEDRA, { squash: 0.8, half: true, rows: 4 });
  k.ball([-0.3, -0.3, -1.4], 1.0, [0.2, 0.15, 0.11], K.PEDRA, { squash: 0.75, half: true, rows: 4 });
  k.quad([-1.2, 0.012, -3.2], [1.4, 0.012, -3.2], [1.4, 0.012, 0.2], [-1.2, 0.012, 0.2], [0.03, 0.025, 0.022], K.PEDRA, { both: true });
  // tubos empilhados
  for (const [x, y] of [[-0.35, 0.18], [0.05, 0.18], [-0.15, 0.5]]) k.tube([[x + 1.1, y, -2.6], [x + 1.1, y, 0.2]], 0.17, 8, [0.62, 0.61, 0.58], K.LISO);
  for (let i = 0; i < 7; i++) {
    const c = spot(h.s - h.span - 1.5 - i * 1.7, side * (3.3 + i * 0.72 + r() * 0.15));
    k.at(c.x, c.y, c.z, r() * 6);
    k.box([0, 0.02, 0], [0.19, 0.02, 0.19], INK, K.LISO);
    k.tube([[0, 0.03, 0], [0, 0.3, 0], [0, 0.31, 0], [0, 0.46, 0], [0, 0.47, 0], [0, 0.68, 0]], [0.14, 0.092, 0.09, 0.066, 0.064, 0.022], 7, null, K.LISO, { colors: [LARANJA, LARANJA, SNOW, SNOW, LARANJA, LARANJA] });
  }
  return k;
}

/** cada peça da rua: a malha, até onde se vê e quanto de espaço ocupa para fazer sombra. */
const PECAS = {
  postes: { make: poste, reach: 210, r: 2.6, h: 9, cap: 190 },
  orelhoes: { make: orelhao, reach: 110, r: 0.8, h: 2.3, cap: 30 },
  quiosques: { make: quiosque, reach: 380, r: 4.6, h: 3, cap: 12 },
  postos: { make: posto, reach: 420, r: 3, h: 6, cap: 6 },
  guardasois: { make: sombrinha, reach: 190, r: 1.3, h: 2.1, cap: 420 },
  grades: { make: grade, reach: 150, r: 1.4, h: 1.3, cap: 170 },
  redes: { make: rede, reach: 200, r: 4.7, h: 2.5, cap: 10 },
};

export class Mobilia {
  constructor(view, track, world, text, { defines, trash, own, group, still, night }) {
    this.view = view;
    const { G } = view;
    const uniforms = { ...G, uText: { value: text }, uGlow: { value: night ? 2.4 : 0.35 }, uWet: own.uWet };
    const mk = (fragmentShader, INST, extra = {}) => {
      const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: PAINT_VS, fragmentShader, uniforms, defines: { ...defines, INST }, ...extra });
      trash.push(m);
      return m;
    };
    const many = mk(PAINT_FS, 3);
    const manyCast = mk(STILL_FS, 3, { side: THREE.DoubleSide });
    this.geos = [];
    const { posts, phones, kiosks, towers, shades, fences, nets } = world.city;
    const boards = fences.flatMap((f) => {
      const n = 12;
      return Array.from({ length: n }, (_, i) => ({ x: f.ax + ((f.bx - f.ax) * (i + 0.5)) / n, z: f.az + ((f.bz - f.az) * (i + 0.5)) / n, y: f.y, th: f.th + Math.PI, seed: f.seed }));
    });
    const lists = {
      postes: posts.map((p) => ({ ...p, size: p.tall ? 1.32 : 1 })), orelhoes: phones, quiosques: kiosks, postos: towers, guardasois: shades.map((q) => ({ ...q, th: q.rot, size: q.h / 2.1, seed: q.tint })), grades: boards, redes: nets,
    };
    this.kinds = Object.entries(PECAS).filter(([id]) => lists[id].length).map(([id, k]) => {
      const base = k.make();
      this.geos.push(base);
      const items = lists[id].map((q) => ({ x: q.x, y: q.y, z: q.z, th: q.th, size: q.size ?? 1, seed: q.seed ?? 0 }));
      const cap = Math.min(k.cap, items.length);
      return { ...k, items, seen: new Copias(base, cap, ['iA', 'iB'], group, many), cast: new Copias(base, cap, ['iA', 'iB'], still, manyCast) };
    });
    // as obras são poucas e ficam onde estão
    const paint = mk(PAINT_FS, 0);
    const paintCast = mk(STILL_FS, 0, { side: THREE.DoubleSide });
    for (const h of track.hazards) {
      if (h.type !== 'obra') continue;
      const geo = obra(track, h).geometry();
      geo.computeBoundingSphere();
      this.geos.push(geo);
      for (const [parent, material] of [[group, paint], [still, paintCast]]) {
        const mesh = new THREE.Mesh(geo, material);
        mesh.matrixAutoUpdate = false;
        parent.add(mesh);
      }
    }
    this.eye = null;
  }

  /** escolhe o que está perto da câmera. só refaz a conta depois de andar alguns metros. */
  update(camera) {
    const e = camera.position;
    const m = camera.matrixWorld.elements;
    const l = Math.hypot(m[8], m[10]) || 1;
    const [fx, fz] = [-m[8] / l, -m[10] / l];
    const o = this.eye;
    if (o && (e.x - o.x) ** 2 + (e.z - o.z) ** 2 < 9 && fx * o.fx + fz * o.fz > 0.995) return;
    this.eye = { x: e.x, z: e.z, fx, fz };
    // atrás da câmera ninguém vê: fica só o que está no campo de visão, com folga
    const wide = Math.cos(Math.min(1.45, Math.atan(Math.tan((camera.fov * Math.PI) / 360) * Math.max(1, camera.aspect)) + 0.3));
    for (const { items, seen, reach, r } of this.kinds) {
      seen.n = 0;
      const pick = [];
      for (const q of items) {
        const dx = q.x - e.x;
        const dz = q.z - e.z;
        const d = Math.hypot(dx, dz);
        if (d > reach || (d > 14 + r && dx * fx + dz * fz < d * wide - r)) continue;
        q.far = d;
        pick.push(q);
      }
      if (pick.length > seen.cap) pick.sort((a, b) => a.far - b.far);
      for (const q of pick) seen.put(q.x, q.y, q.z, q.th, q.size, q.seed, q.seed, 0);
      seen.flush();
    }
  }

  /** sombra parada do pedaço `q` do mapa do sol. */
  shadow(q) {
    for (const { items, cast, r, h } of this.kinds) {
      cast.n = 0;
      for (const k of items) if (this.view.falls(q, k.x, k.y, k.z, r * k.size, h * k.size)) cast.put(k.x, k.y, k.z, k.th, k.size, k.seed, k.seed, 0);
      cast.flush();
    }
  }

  dispose() {
    for (const { seen, cast } of this.kinds) for (const c of [seen, cast]) c.geo.dispose();
    for (const g of this.geos) g.dispose();
  }
}
