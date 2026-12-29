/**
 * povoa o percurso: árvores, moitas, pedras, placas, casas e torcida (sem gráficos).
 * árvores perto da pista viram obstáculo de verdade (`colliders`).
 */
import { povoar } from './bairro.js';
import { clamp, fbm2, noise2, rng, smooth } from './util.js';

/** espécies por mapa. h = altura em metros, r = raio do tronco (fração da altura), w = peso no sorteio. */
export const SPECIES = {
  serra: [
    { id: 'abeto1', h: [11, 19], r: 0.02, w: 5 },
    { id: 'abeto2', h: [10, 17], r: 0.02, w: 4 },
    { id: 'abeto3', h: [8, 14], r: 0.02, w: 3 },
    { id: 'muda', h: [2.6, 5.4], r: 0.016, w: 2.2, low: true },
  ],
  mata: [
    { id: 'copa1', h: [12, 20], r: 0.022, w: 5 },
    { id: 'copa2', h: [10, 17], r: 0.02, w: 4 },
    { id: 'palmeira', h: [7, 11.5], r: 0.014, w: 2.6 },
    { id: 'samambaia', h: [1.7, 3.4], r: 0, w: 7, low: true },
  ],
  chapada: [
    { id: 'mandacaru', h: [3.2, 6.2], r: 0.035, w: 3 },
    { id: 'seca', h: [4.2, 7.2], r: 0.022, w: 3 },
    { id: 'ipe', h: [6.5, 10], r: 0.02, w: 1.7 },
    { id: 'moita', h: [0.9, 1.9], r: 0, w: 6, low: true },
  ],
  rio: [
    { id: 'amendoeira', h: [8.2, 11.4], r: 0.021, w: 1 },
    { id: 'coqueiro', h: [8, 12.5], r: 0.013, w: 1 },
  ],
};

const DENSITY = { serra: 0.86, mata: 0.97, chapada: 0.24 };

/** quanto a copa das árvores altas fecha o céu em cada lugar: 0 a 1, para escurecer a luz ambiente no chão. */
function canopy({ minX, maxX, minZ, maxZ }, trees, dark) {
  const G = 7;
  const gw = Math.ceil((maxX - minX) / G) + 2;
  const gh = Math.ceil((maxZ - minZ) / G) + 2;
  const grid = new Float32Array(gw * gh);
  for (const t of trees) {
    const cx = (t.x - minX) / G;
    const cz = (t.z - minZ) / G;
    for (let j = Math.floor(cz) - 1; j <= Math.floor(cz) + 1; j++) {
      for (let i = Math.floor(cx) - 1; i <= Math.floor(cx) + 1; i++) {
        if (i < 0 || j < 0 || i >= gw || j >= gh) continue;
        grid[i + j * gw] += dark * Math.exp(-((i + 0.5 - cx) ** 2 + (j + 0.5 - cz) ** 2) * 0.9);
      }
    }
  }
  return (x, z) => {
    const fx = clamp((x - minX) / G - 0.5, 0, gw - 1.01);
    const fz = clamp((z - minZ) / G - 0.5, 0, gh - 1.01);
    const i = Math.floor(fx);
    const j = Math.floor(fz);
    const u = fx - i;
    const v = fz - j;
    const a = grid[i + j * gw] * (1 - u) + grid[i + 1 + j * gw] * u;
    const b = grid[i + (j + 1) * gw] * (1 - u) + grid[i + 1 + (j + 1) * gw] * u;
    return clamp(a * (1 - v) + b * v, 0, 1);
  };
}

export function populate(track, amount = 1) {
  const { map, route, hw, n } = track;
  const kind = map.id;
  const list = SPECIES[kind];
  if (track.city) return povoar(track, amount, { list, canopy: (trees, dark) => canopy(track.bounds, trees, dark) });
  const r = rng(route.seed * 101 + 7);
  const { minX, maxX, minZ, maxZ } = track.bounds;
  const loc = {};
  const trees = [];
  const colliders = Array.from({ length: Math.ceil(n / 8) + 1 }, () => null);
  const tall = list.map((s, i) => [s, i]).filter(([s]) => !s.low);
  const low = list.map((s, i) => [s, i]).filter(([s]) => s.low);
  const pickFrom = (pool) => {
    const sum = pool.reduce((a, [s]) => a + s.w, 0);
    let k = r() * sum;
    for (const [s, i] of pool) {
      k -= s.w;
      if (k <= 0) return i;
    }
    return pool[0][1];
  };
  const wet = (x, z) => track.zones.some((q) => track.zoneAt(q, x, z) < (q.kind === 'lago' ? 1.1 : 1.35));
  const fallen = track.hazards.filter((h) => h.root);

  const plant = (cell, d0, d1, chance, smallShare) => {
    for (let gz = minZ; gz < maxZ; gz += cell) {
      for (let gx = minX; gx < maxX; gx += cell) {
        const a = r();
        const b = r();
        const c = r();
        const e = r();
        const x = gx + a * cell;
        const z = gz + b * cell;
        const far = track.farDist(x, z);
        if (far < d0 - 14 || far > d1 + 6) continue;
        const cluster = kind === 'chapada' ? 0.35 + 0.9 * smooth(-0.15, 0.4, fbm2(x / 30, z / 30, 3)) : smooth(-0.42, 0.12, fbm2(x / 44, z / 44, 3));
        // subindo a serra a mata rareia e sobra árvore pequena, até a crista ficar limpa
        const bare = track.peakAt(x, z) * (1 - 0.6 * smooth(50, 190, far));
        if (c > chance * cluster * (1 - 0.9 * bare)) continue;
        let dist = far;
        let s = -1;
        let d = 0;
        if (far < 60) {
          track.locate(x, z, loc, 4);
          dist = loc.dist;
          s = loc.s;
          d = loc.d;
        }
        if (dist < d0 || dist > d1) continue;
        const small = e < smallShare + 0.6 * bare || (s >= 0 && dist < hw[Math.round(s)] + 6.4);
        if (s >= 0) {
          const w = hw[clamp(Math.round(s), 0, n - 1)];
          if (dist < w + (small ? 3 : 6.2)) continue;
        }
        if (wet(x, z)) continue;
        if (fallen.some((h) => Math.hypot(h.root.x - x, h.root.z - z) < 3.6 || Math.hypot((h.root.x + h.tip.x) / 2 - x, (h.root.z + h.tip.z) / 2 - z) < 5)) continue;
        const y = track.terrainAt(x, z);
        const slope = Math.max(Math.abs(track.terrainAt(x + 1.5, z) - y), Math.abs(track.terrainAt(x, z + 1.5) - y)) / 1.5;
        if (slope > (kind === 'chapada' ? 0.42 : 0.85)) continue;
        // na beira de paredão a malha do chão é mais lisa que o cálculo: a árvore ficaria no ar
        if (kind === 'chapada' && [[5, 0], [-5, 0], [0, 5], [0, -5]].some(([i, j]) => Math.abs(track.terrainAt(x + i, z + j) - y) > 2.4)) continue;
        const v = pickFrom(small ? low : tall);
        const sp = list[v];
        const grow = clamp(0.5 + 0.5 * noise2(x / 60 + 9, z / 60) + (r() - 0.5) * 0.7, 0, 1);
        const h = sp.h[0] + (sp.h[1] - sp.h[0]) * grow;
        const one = { x, y: y - 0.05 * h * slope - 0.06, z, h, rot: r() * Math.PI * 2, v, tint: r(), s, d };
        // canto de onde a câmera do menu olha o veículo na largada, de frente e de trás
        if (s > track.startS - 52 && s < track.startS - 8 && d > 0 && d < 16) continue;
        trees.push(one);
        if (s >= 0 && dist < 17 && sp.r > 0) {
          const k = Math.floor(s / 8);
          (colliders[k] ??= []).push({ ax: x, az: z, bx: x, bz: z, r: Math.max(0.2, h * sp.r), y: y + h * 0.7, tree: trees.length - 1, soft: !!sp.low });
        }
      }
    }
  };
  const p = DENSITY[kind];
  const k = Math.sqrt(1 / amount);
  if (kind === 'chapada') {
    plant(5.4 * k, 6, 70, p * 1.25, 0.66);
    plant(12 * k, 70, 210, p * 1.3, 0.45);
  } else {
    plant(4.6 * k, 6, 46, p, kind === 'mata' ? 0.4 : 0.2);
    plant(7.4 * k, 46, 150, p, kind === 'mata' ? 0.05 : 0.08);
    plant(14 * k, 150, 330, p, 0);
  }

  const shade = canopy(track.bounds, trees.filter((t) => !list[t.v].low), kind === 'chapada' ? 0.2 : 0.42);

  // capim, galhos secos e folhagem baixa na beira
  const tufts = [];
  const q = {};
  const rate = { serra: 0.5, mata: 1.7, chapada: 1.1 }[kind] * amount;
  for (let s = 6; s < n - 6; s += 1) {
    for (const side of [-1, 1]) {
      let m = rate * (0.5 + noise2(s / 9, side * 7) * 1.1);
      for (; m > 0; m--) {
        if (m < 1 && r() > m) break;
        const w = hw[s];
        const d = side * (w + 0.9 + (r() ** 1.7) * 11);
        track.toWorld(s + r(), d, q);
        if (wet(q.x, q.z)) continue;
        const y = Math.abs(d) < 14 ? track.roadAt(s, d, q.x, q.z) : track.terrainAt(q.x, q.z);
        const one = { x: q.x, y: y - 0.03, z: q.z, h: 0.35 + r() * (kind === 'mata' ? 0.75 : 0.5), rot: r() * 6.283, v: Math.floor(r() * 4), s };
        // no menu, a câmera passeia por aqui: capim colado na lente taparia o veículo
        if (s > track.startS - 37 && s < track.startS - 20 && d > 0 && d < 10.5) continue;
        tufts.push(one);
      }
    }
  }

  // pedras soltas na beira
  const rocks = [];
  const every = { serra: 15, mata: 17, chapada: 8 }[kind];
  for (let s = 20; s < n - 20; s += every * (0.4 + r() * 1.2)) {
    const side = r() < 0.5 ? -1 : 1;
    const i = Math.round(s);
    const size = 0.25 + r() ** 2.4 * (kind === 'chapada' ? 2.3 : 1.5);
    const d = side * (hw[i] + 2.2 + size + r() * 9);
    track.toWorld(s, d, q);
    if (wet(q.x, q.z)) continue;
    if (track.hazards.some((h) => h.lo !== undefined && Math.abs(h.s - s) < 9)) continue;
    const y = track.heightAt(q.x, q.z, s);
    rocks.push({ x: q.x, y: y + size * 0.12, z: q.z, r: size, seed: r(), s });
    if (size > 0.55 && Math.abs(d) < 16) (colliders[Math.floor(s / 8)] ??= []).push({ ax: q.x, az: q.z, bx: q.x, bz: q.z, r: size * 0.82, y: y + size });
  }

  const decor = decorate(track, r, wet);
  for (const a of decor.arches) {
    for (const side of [-1, 1]) {
      track.toWorld(a.s, side * (a.w + 1.25), q);
      (colliders[Math.floor(a.s / 8)] ??= []).push({ ax: q.x, az: q.z, bx: q.x, bz: q.z, r: 0.5, y: a.y + 5 });
    }
  }
  return { trees, colliders, shade, tufts, rocks, decor };
}

/** placas de curva, arcos, casas e torcida. */
function decorate(track, r, wet) {
  const { hw, notes, hazards, startS, finishS, n } = track;
  const out = { signs: [], houses: [], people: [], arches: [], flags: [] };
  const p = {};
  const spot = (s, d) => {
    track.toWorld(s, d, p);
    return { x: p.x, z: p.z, th: p.th, y: track.heightAt(p.x, p.z, s), s, d };
  };
  const clear = (s, d) => !hazards.some((h) => h.shapes?.length && Math.abs(h.s - s) < 9 && Math.sign(d) === h.side) && !wet(p.x, p.z);
  for (const k of notes) {
    if (k.sev > 3) continue;
    const side = k.kind === 'L' ? 1 : -1;
    const count = k.sev === 1 ? 5 : k.sev === 2 ? 4 : 3;
    for (let i = 0; i < count; i++) {
      const s = k.s + k.len * (0.2 + (0.62 * i) / (count - 1));
      const d = side * (hw[Math.round(s)] + 2.5);
      const q = spot(s, d);
      if (clear(s, d)) out.signs.push({ ...q, side });
    }
  }
  // o que já está caído na pista ganha duas setas na frente, apontando o lado livre
  for (const h of hazards) {
    if (!['tronco', 'toras', 'pedra'].includes(h.type)) continue;
    const w = hw[Math.round(h.s)];
    for (const [k, back] of [[0.42, 5.2], [0.8, 4.4]]) out.signs.push({ ...spot(h.s - h.span - back, h.side * w * k), side: h.side });
  }
  out.arches.push({ ...spot(startS, 0), w: hw[startS], kind: 'largada' }, { ...spot(finishS, 0), w: hw[finishS], kind: 'chegada' });
  const crowd = (s0, side, count, spread, from = 3.4, deep = 2.6) => {
    for (let i = 0; i < count; i++) {
      const s = clamp(s0 + (r() - 0.5) * spread, 5, n - 6);
      const d = side * (hw[Math.round(s)] + from + r() * deep);
      const q = spot(s, d);
      if (!clear(s, d)) continue;
      out.people.push({ ...q, look: q.th + (side > 0 ? 1 : -1) * Math.PI * 0.5 + (r() - 0.5) * 0.9, look2: r(), seed: r(), h: 1.55 + r() * 0.3, flag: r() < 0.16 });
    }
  };
  crowd(startS - 20, -1, 13, 34);
  crowd(startS - 14, 1, 11, 30);
  crowd(finishS + 4, 1, 15, 34);
  crowd(finishS + 2, -1, 13, 32);
  for (const h of hazards) if (h.type === 'salto') crowd(h.s + 14, r() < 0.5 ? -1 : 1, 7, 13);
  for (const k of notes) if (k.sev <= 2) crowd(k.s + k.len * 0.5, k.kind === 'L' ? -1 : 1, 5, 9);
  // a torcida segue pelo caminho todo, em turmas na beira da pista: quem abre demais passa no meio delas
  for (let s = startS + 90; s < finishS - 50; s += 55 + r() * 60) {
    const i = Math.round(s);
    const bend = track.kap[i];
    if (hazards.some((h) => Math.abs(h.s - s) < 16)) continue;
    // na curva, do lado de dentro: do de fora é para onde quem erra escapa
    crowd(s, Math.abs(bend) > 0.004 ? -Math.sign(bend) : r() < 0.5 ? -1 : 1, 3 + Math.floor(r() * 4), 7, 1.7, 2.4);
  }
  if (track.mega) for (const side of [-1, 1]) for (const s of [track.mega.s0 + 12, track.mega.lip + 20, track.mega.lip + 90]) crowd(s, side, 12, 26, 3.2, 3.4);
  // casas em lugares planos, com janela acesa
  let tries = 0;
  const every = Math.floor((finishS - startS) / 4);
  for (let i = 0; i < 4; i++) {
    for (tries = 0; tries < 26; tries++) {
      const s = startS + every * i + r() * every;
      const side = r() < 0.5 ? -1 : 1;
      const d = side * (hw[Math.round(s)] + 15 + r() * 11);
      const q = spot(s, d);
      if (wet(q.x, q.z)) continue;
      const e = 4;
      const ys = [[e, e], [-e, e], [e, -e], [-e, -e]].map(([a, b]) => track.terrainAt(q.x + a, q.z + b));
      const lo = Math.min(...ys);
      const hi = Math.max(...ys);
      if (hi - lo > 1.5) continue;
      if (track.locate(q.x, q.z, {}, 3).dist < 14) continue;
      out.houses.push({ ...q, y: lo - 0.15, rise: hi - lo, rot: q.th + (side > 0 ? 1 : -1) * Math.PI * 0.5 + (r() - 0.5) * 0.5, seed: r() });
      break;
    }
  }
  return out;
}
