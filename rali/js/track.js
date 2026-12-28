/**
 * traçado, relevo e obstáculos de um percurso (sem gráficos).
 *
 * o traçado é amostrado a cada 1 m. `s` = distância ao longo da pista, `d` = distância lateral
 * até o centro (positivo = direita). a mesma função de altura serve para a física e para o desenho,
 * então o carro sempre encosta no chão que aparece na tela.
 */
import { RADIUS } from './routes.js';
import { clamp, fbm2, lerp, noise2, ridge2, rng, smooth } from './util.js';

/** sobra de pista antes da largada e depois da chegada. */
export const PAD = 60;
/** meia largura da faixa detalhada em volta da pista. */
export const RIBBON = 14;

const GRID = 10;
const MARGIN = 460;

export function parsePath(path) {
  return path.trim().split(/\s+/).map((token) => {
    const m = /^([SLR])(\d+)(?::(\d+))?(?:@(-?\d+))?(?:!([a-z]+)(?:-([ed]))?)?$/.exec(token);
    if (!m) throw new Error(`trecho inválido: ${token}`);
    const [, kind, a, angle, climb, feature, side] = m;
    const seg = {
      kind,
      sev: kind === 'S' ? 0 : Number(a),
      angle: angle ? Number(angle) : 0,
      climb: climb ? Number(climb) : 0,
      flat: climb === '0',
      feature: feature ?? null,
      side: side === 'e' ? -1 : side === 'd' ? 1 : 0,
    };
    seg.radius = kind === 'S' ? Infinity : RADIUS[seg.sev];
    seg.len = kind === 'S' ? Number(a) : (seg.angle * Math.PI * seg.radius) / 180;
    return seg;
  });
}

function blur(src, half) {
  const n = src.length;
  const sum = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) sum[i + 1] = sum[i] + src[i];
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - half);
    const b = Math.min(n - 1, i + half);
    out[i] = (sum[b + 1] - sum[a]) / (b - a + 1);
  }
  return out;
}

const bell = (t) => {
  const c = 1 - clamp(t * t, 0, 1);
  return c * c;
};

/**
 * desenho rápido do percurso, para os mini-mapas: pontos [x, y] já virados para a largada ficar embaixo.
 * esquerda na tela = esquerda de quem dirige.
 */
export function sketch(route, step = 6) {
  const segs = parsePath(route.path);
  const pts = [[0, 0]];
  let th = 0;
  let x = 0;
  let y = 0;
  let left = 0;
  const marks = [];
  for (const g of segs) {
    const k = g.kind === 'S' ? 0 : (g.kind === 'L' ? 1 : -1) / g.radius;
    left += g.len;
    if (g.feature) marks.push({ type: g.feature, at: pts.length + Math.floor(g.len / step / 2) });
    for (; left >= step; left -= step) {
      th += k * step;
      x -= Math.sin(th) * step;
      y -= Math.cos(th) * step;
      pts.push([x, y]);
    }
  }
  const [ex, ey] = pts[pts.length - 1];
  const turn = -Math.PI / 2 - Math.atan2(ey, ex);
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  return { points: pts.map(([a, b]) => [a * c - b * s, a * s + b * c]), marks, length: segs.reduce((a, g) => a + g.len, 0) };
}

export function buildTrack(map, route) {
  const r = rng(route.seed * 7919 + 17);
  const segs = [
    { kind: 'S', len: PAD, climb: 0, sev: 0, side: 0, feature: null, flat: false },
    ...parsePath(route.path),
    { kind: 'S', len: PAD, climb: 0, sev: 0, side: 0, feature: null, flat: false },
  ];
  let total = 0;
  for (const g of segs) {
    g.s0 = total;
    total += g.len;
    g.s1 = total;
  }
  const n = Math.round(total) + 1;

  // curvatura e inclinação por metro, com transições suaves entre os trechos.
  const kRaw = new Float64Array(n);
  const climbRaw = new Float64Array(n);
  const wavyRaw = new Float64Array(n).fill(1);
  const tight = new Float64Array(n);
  let gi = 0;
  for (let i = 0; i < n; i++) {
    while (gi < segs.length - 1 && i >= segs[gi].s1) gi++;
    const g = segs[gi];
    kRaw[i] = g.kind === 'S' ? 0 : (g.kind === 'L' ? 1 : -1) / g.radius;
    climbRaw[i] = g.climb / g.len;
    if (g.flat) wavyRaw[i] = 0;
    tight[i] = g.sev === 1 ? 1 : g.sev === 2 ? 0.6 : 0;
  }
  const kap = blur(blur(kRaw, 7), 7);
  const climb = blur(blur(climbRaw, 14), 14);
  const wavy = blur(wavyRaw, 18);
  const widen = blur(tight, 14);

  const x = new Float64Array(n);
  const z = new Float64Array(n);
  const y = new Float64Array(n);
  const th = new Float64Array(n);
  const hw = new Float64Array(n);
  const bank = new Float64Array(n);
  const phase = route.seed * 3.7;
  for (let i = 1; i < n; i++) {
    th[i] = th[i - 1] + (kap[i - 1] + kap[i]) * 0.5;
    const mid = (th[i - 1] + th[i]) * 0.5;
    x[i] = x[i - 1] + Math.sin(mid);
    z[i] = z[i - 1] + Math.cos(mid);
    y[i] = y[i - 1] + climb[i];
  }
  for (let i = 0; i < n; i++) {
    const w = wavy[i];
    y[i] += w * (1.5 * noise2(i / 95, phase) + 0.55 * noise2(i / 41, phase + 9));
    hw[i] = (route.width ?? map.halfWidth) + 0.45 * noise2(i / 55, phase + 21) + widen[i] * 1.0;
    bank[i] = clamp(-kap[i] * 2.6, -0.07, 0.07);
  }

  // acidentes do terreno que mudam a altura da pista.
  const zones = [];
  const bumps = [];
  const patches = [];
  const hazards = [];
  const notes = [];
  const at = (s) => clamp(Math.round(s), 0, n - 1);

  for (const g of segs) {
    const mid = (g.s0 + g.s1) / 2;
    if (g.feature === 'salto') {
      const lip = g.s0 + g.len * 0.52;
      for (let i = at(lip - 34); i <= at(lip + 26); i++) {
        const t = i - lip;
        const up = 1.75 * smooth(-34, -2, t);
        const down = 1 - smooth(0, 24, t);
        y[i] += up * down;
      }
      hazards.push({ type: 'salto', s: lip, d: 0, side: 0 });
    } else if (g.feature === 'lago') {
      const i0 = at(g.s0);
      const i1 = at(g.s1);
      const level = y[at(mid)];
      for (let i = at(g.s0 - 40); i <= at(g.s1 + 40); i++) {
        const w = smooth(g.s0 - 40, g.s0 - 4, i) * (1 - smooth(g.s1 + 4, g.s1 + 40, i));
        y[i] = lerp(y[i], level, w);
        const wide = smooth(g.s0 + 4, g.s0 + 40, i) * (1 - smooth(g.s1 - 40, g.s1 - 4, i));
        hw[i] += wide * 4.2;
        bank[i] *= 1 - w;
      }
      const cx = (x[i0] + x[i1]) / 2;
      const cz = (z[i0] + z[i1]) / 2;
      const half = Math.hypot(x[i1] - x[i0], z[i1] - z[i0]) / 2;
      zones.push({
        kind: 'lago', level, x: cx, z: cz, s0: g.s0, s1: g.s1,
        ux: (x[i1] - x[i0]) / (2 * half), uz: (z[i1] - z[i0]) / (2 * half),
        a: half - 2, b: 92, reach: half * 1.7 + 40, seed: route.seed,
      });
      hazards.push({ type: 'lago', s: g.s0, d: 0, side: 0 });
    } else if (g.feature === 'vau') {
      const c = at(mid);
      const level = y[c] - 0.5;
      for (let i = at(mid - 34); i <= at(mid + 34); i++) {
        y[i] = lerp(y[i], level + 0.02, 1 - smooth(8, 32, Math.abs(i - mid)));
        bank[i] *= smooth(6, 30, Math.abs(i - mid));
      }
      zones.push({
        kind: 'rio', level, x: x[c], z: z[c], s0: mid - 9, s1: mid + 9,
        ux: Math.sin(th[c]), uz: Math.cos(th[c]), a: 7.5, b: 190, reach: 240, seed: route.seed + mid,
      });
      hazards.push({ type: 'vau', s: mid - 9, d: 0, side: 0 });
    } else if (g.feature === 'monte') {
      const c = at(mid);
      const d0 = g.side * (hw[c] * 0.62);
      bumps.push({ s: mid, d: d0, h: 0.62, ls: 6.5, ld: 3.1 });
      hazards.push({ type: 'monte', s: mid, d: d0, side: g.side, half: 3 });
    } else if (g.feature === 'gelo' || g.feature === 'poca' || g.feature === 'areia') {
      patches.push({ type: g.feature, s: mid, d: 0, ls: 19, ld: hw[at(mid)] + 0.6 });
      hazards.push({ type: g.feature, s: mid - 14, d: 0, side: 0 });
    } else if (g.feature) {
      hazards.push({ type: g.feature, s: mid, d: 0, side: g.side });
    }
    if (g.kind !== 'S' && g.sev <= 5) {
      notes.push({ s: g.s0, kind: g.kind, sev: g.sev, len: g.len, angle: g.angle });
    }
  }

  const tx = new Float64Array(n);
  const tz = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    tx[i] = Math.sin(th[i]);
    tz[i] = Math.cos(th[i]);
  }

  // índice espacial das amostras, para achar o ponto da pista mais perto de qualquer lugar.
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < n; i++) {
    minX = Math.min(minX, x[i]);
    maxX = Math.max(maxX, x[i]);
    minZ = Math.min(minZ, z[i]);
    maxZ = Math.max(maxZ, z[i]);
  }
  minX -= MARGIN;
  minZ -= MARGIN;
  maxX += MARGIN;
  maxZ += MARGIN;
  const HC = 24;
  const hx = Math.ceil((maxX - minX) / HC);
  const hz = Math.ceil((maxZ - minZ) / HC);
  const cells = new Map();
  for (let i = 0; i < n; i += 3) {
    const key = Math.floor((x[i] - minX) / HC) + Math.floor((z[i] - minZ) / HC) * hx;
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(i);
  }

  const track = {
    map, route, n, length: n - 1, x, y, z, th, tx, tz, kap, hw, bank,
    zones, bumps, patches, hazards, notes, segs,
    bounds: { minX, maxX, minZ, maxZ },
    startS: PAD + 40, finishS: n - 1 - PAD - 110,
  };

  /** ajusta (s, d) a partir de um palpite próximo; barato, usado pelos carros a cada passo. */
  track.project = (px, pz, hint, out) => {
    let i = clamp(Math.round(hint), 0, n - 1);
    let t = 0;
    for (let k = 0; k < 14; k++) {
      t = (px - x[i]) * tx[i] + (pz - z[i]) * tz[i];
      const step = Math.round(clamp(t, -9, 9));
      const next = clamp(i + step, 0, n - 1);
      if (step === 0 || next === i) break;
      i = next;
    }
    const dx = px - x[i];
    const dz = pz - z[i];
    t = dx * tx[i] + dz * tz[i];
    out.i = i;
    out.s = clamp(i + t, 0, n - 1);
    out.d = -dx * tz[i] + dz * tx[i];
    out.over = i === 0 ? Math.min(0, t) : i === n - 1 ? Math.max(0, t) : 0;
    return out;
  };

  /** ponto mais perto sem palpite (procura no índice espacial). devolve dist = Infinity se estiver longe. */
  track.locate = (px, pz, out, maxRing = 3) => {
    const cx = Math.floor((px - minX) / HC);
    const cz = Math.floor((pz - minZ) / HC);
    let best = Infinity;
    let bi = -1;
    for (let ring = 0; ring <= maxRing; ring++) {
      if (bi >= 0 && best < (ring - 1) * HC * (ring - 1) * HC) break;
      for (let a = -ring; a <= ring; a++) {
        for (let b = -ring; b <= ring; b++) {
          if (Math.max(Math.abs(a), Math.abs(b)) !== ring) continue;
          const gx = cx + a;
          const gz = cz + b;
          if (gx < 0 || gz < 0 || gx >= hx || gz >= hz) continue;
          const list = cells.get(gx + gz * hx);
          if (!list) continue;
          for (const i of list) {
            const d2 = (px - x[i]) ** 2 + (pz - z[i]) ** 2;
            if (d2 < best) {
              best = d2;
              bi = i;
            }
          }
        }
      }
    }
    if (bi < 0) {
      out.dist = Infinity;
      out.i = -1;
      return out;
    }
    track.project(px, pz, bi, out);
    out.dist = Math.hypot(out.d, out.over);
    return out;
  };

  // base do terreno: média da altura da pista ponderada pela distância, numa grade larga.
  const gw = Math.ceil((maxX - minX) / GRID) + 2;
  const gh = Math.ceil((maxZ - minZ) / GRID) + 2;
  const base = new Float32Array(gw * gh);
  const far = new Float32Array(gw * gh);
  const step = 9;
  for (let j = 0; j < gh; j++) {
    const pz = minZ + j * GRID;
    for (let i = 0; i < gw; i++) {
      const px = minX + i * GRID;
      let sw = 0;
      let sy = 0;
      let md = Infinity;
      for (let k = 0; k < n; k += step) {
        const dx = px - x[k];
        const dz = pz - z[k];
        const d2 = dx * dx + dz * dz;
        if (d2 < md) md = d2;
        const w = 1 / ((d2 + 40) * (d2 + 40));
        sw += w;
        sy += w * y[k];
      }
      base[i + j * gw] = sy / sw;
      far[i + j * gw] = Math.sqrt(md);
    }
  }
  const sampleGrid = (grid, px, pz) => {
    const fx = clamp((px - minX) / GRID, 0, gw - 1.001);
    const fz = clamp((pz - minZ) / GRID, 0, gh - 1.001);
    const i = Math.floor(fx);
    const j = Math.floor(fz);
    const u = fx - i;
    const v = fz - j;
    const k = i + j * gw;
    return lerp(lerp(grid[k], grid[k + 1], u), lerp(grid[k + gw], grid[k + gw + 1], u), v);
  };
  track.farDist = (px, pz) => sampleGrid(far, px, pz);

  /** quanto um ponto está dentro de um lago ou rio: 1 = dentro, 0 = fora. `e` cresce para fora. */
  const zoneAt = (zone, px, pz) => {
    const dx = px - zone.x;
    const dz = pz - zone.z;
    if (dx * dx + dz * dz > zone.reach * zone.reach) return 9;
    const along = dx * zone.ux + dz * zone.uz;
    const across = -dx * zone.uz + dz * zone.ux;
    if (zone.kind === 'lago') {
      const e = Math.hypot(along / zone.a, across / zone.b);
      const ang = Math.atan2(across / zone.b, along / zone.a);
      const wob = noise2(Math.cos(ang) * 1.7 + zone.seed, Math.sin(ang) * 1.7) * 0.2 * Math.abs(Math.sin(ang));
      return e + wob;
    }
    const t = Math.abs(across);
    const bend = noise2(across / 70, zone.seed) * 26 * smooth(9, 70, t);
    const wide = zone.a + t * 0.05 + noise2(across / 23, zone.seed + 5) * 2.2 * smooth(6, 20, t);
    const end = smooth(zone.b * 0.8, zone.b, t) * 2;
    return Math.abs(along - bend) / wide + end;
  };
  track.zoneAt = zoneAt;

  track.mirror = (px, pz) => {
    let m = 0;
    for (const zone of zones) m = Math.max(m, 1 - smooth(0.93, 1.03, zoneAt(zone, px, pz)));
    return m;
  };

  const kind = map.id;
  const foot = y[track.startS];
  const ridge = (h) => (route.crest ? smooth(route.crest * 0.4, route.crest * 2.2, h - foot) : 0);
  /** 0 = estrada no vale, 1 = estrada na crista da serra. */
  track.peakAt = route.crest ? (px, pz) => ridge(sampleGrid(base, px, pz)) : () => 0;
  /** terreno natural fora da pista. `dist` = distância até a pista. */
  const terrain = (px, pz, dist) => {
    let h = sampleGrid(base, px, pz);
    const peak = ridge(h);
    if (peak > 0) {
      const n1 = fbm2(px / 70, pz / 70, 4);
      const valley = foot - 96 + 44 * ridge2(px / 320, pz / 320, 3);
      h += smooth(9, 60, dist) * (n1 * 7 + 1.0) + (1 - peak) * smooth(50, 380, dist) * (16 + 60 * ridge2(px / 420, pz / 420, 4));
      h = lerp(h, valley + n1 * 16, peak * smooth(8, 310, dist));
      h += smooth(7, 13, dist) * 0.25 * noise2(px / 5, pz / 5);
    } else if (kind === 'serra') {
      const n1 = fbm2(px / 70, pz / 70, 4);
      h += smooth(9, 60, dist) * (n1 * 7 + 1.0);
      h += smooth(50, 380, dist) * (16 + 60 * ridge2(px / 420, pz / 420, 4));
      h += smooth(7, 13, dist) * 0.25 * noise2(px / 5, pz / 5);
    } else if (kind === 'mata') {
      const n1 = fbm2(px / 46, pz / 46, 4);
      h += smooth(7, 26, dist) * (n1 * 9 + 1.4);
      h += smooth(40, 330, dist) * (18 + 52 * ridge2(px / 360, pz / 360, 3));
      h += smooth(7, 13, dist) * 0.3 * noise2(px / 4, pz / 4);
    } else {
      const canyon = route.id === 'canion' ? 1 : 0;
      const open = 0.5 + 0.5 * noise2(px / 210 + 3.3, pz / 210);
      const foot = canyon ? 13 + 15 * open : 38 + 90 * open;
      const rough = fbm2(px / 34, pz / 34, 4);
      const inner = dist + rough * 11;
      const wall = canyon ? 30 + 22 * noise2(px / 160, pz / 160) : 24 + 26 * noise2(px / 240, pz / 240);
      // paredão em degraus, como arenito
      let t = clamp((inner - foot) / (canyon ? 20 : 26), 0, 1);
      const steps = 4;
      const cell = Math.floor(t * steps);
      const frac = t * steps - cell;
      t = (cell + smooth(0.45, 0.95, frac)) / steps;
      h += wall * clamp(t, 0, 1);
      h += smooth(8, 40, dist) * (rough * 3.2 + 0.2);
      h += smooth(170, 420, dist) * (30 * ridge2(px / 380, pz / 380, 3));
      h += smooth(6, 12, dist) * 0.2 * noise2(px / 4, pz / 4);
    }
    for (const zone of zones) {
      const e = zoneAt(zone, px, pz);
      if (e < 2.2) h = lerp(zone.level, h, smooth(1.0, zone.kind === 'lago' ? 1.55 : 2.2, e));
    }
    return h;
  };

  const loc = { i: 0, s: 0, d: 0, over: 0, dist: 0 };
  track.terrainAt = (px, pz) => {
    const g = sampleGrid(far, px, pz);
    let dist = g;
    if (g < 60) {
      track.locate(px, pz, loc, 4);
      dist = lerp(loc.dist, g, smooth(45, 60, g));
    }
    return terrain(px, pz, dist);
  };

  const berm = { serra: 0.62, mata: 0.3, chapada: 0.34 }[kind];

  /**
   * altura da pista e do acostamento em coordenadas (s, d). `px, pz` = o mesmo ponto no mundo.
   * `soft` = o que a roda sente: a mureta de neve ou barro cede com o peso do carro.
   */
  track.roadAt = (s, d, px, pz, soft = false) => {
    const i = clamp(Math.floor(s), 0, n - 2);
    const f = clamp(s - i, 0, 1);
    const w = lerp(hw[i], hw[i + 1], f);
    const ad = Math.abs(d);
    let h = lerp(y[i], y[i + 1], f) + clamp(d, -9, 9) * lerp(bank[i], bank[i + 1], f);
    const calm = 1 - track.mirror(px, pz);
    const side = d < 0 ? 0 : 40;
    const amp = berm * (0.75 + 0.75 * noise2(s / 11, phase + side)) * calm * (soft ? 0.42 : 1);
    h += Math.max(0, amp) * bell((ad - w - 1.25) / 1.55);
    h += calm * 0.03 * noise2(px / 1.9, pz / 1.9);
    for (const b of bumps) {
      const ds = (s - b.s) / b.ls;
      if (ds > -1 && ds < 1) h += b.h * bell(ds) * bell((d - b.d) / b.ld);
    }
    if (ad > w + 2) {
      const out = smooth(w + 2, Math.max(w + 4, RIBBON), ad);
      h = lerp(h, terrain(px, pz, ad), out);
    }
    return h;
  };

  /** altura do chão em qualquer ponto, com palpite de `s` vindo do carro. */
  const pj = { i: 0, s: 0, d: 0, over: 0 };
  track.heightAt = (px, pz, hint) => {
    track.project(px, pz, hint, pj);
    if (Math.abs(pj.d) < RIBBON && pj.over === 0) return track.roadAt(pj.s, pj.d, px, pz);
    return track.terrainAt(px, pz);
  };

  /** aderência e arrasto do piso onde está a roda. */
  track.surfaceAt = (s, d, px, pz, out) => {
    const i = clamp(Math.round(s), 0, n - 1);
    const off = smooth(hw[i] + 0.1, hw[i] + 1.9, Math.abs(d));
    out.grip = lerp(map.grip, map.offGrip, off);
    out.drag = lerp(0.045, map.offDrag, off);
    out.off = off;
    out.kind = off > 0.5 ? 'fora' : 'pista';
    out.sink = 0;
    for (const zone of zones) {
      const e = zoneAt(zone, px, pz);
      if (e < 1.03) {
        const m = 1 - smooth(0.9, 1.03, e);
        if (zone.kind === 'rio') {
          out.grip = lerp(out.grip, 0.78, m);
          out.drag = lerp(out.drag, 0.55, m);
          out.sink = 0.2 * m;
          out.kind = 'agua';
        } else {
          out.grip = lerp(out.grip, map.id === 'serra' ? 0.5 : 0.76, m);
          out.drag = lerp(out.drag, map.id === 'serra' ? 0.02 : 0.1, m);
          out.sink = map.id === 'serra' ? 0 : 0.035 * m;
          out.kind = map.id === 'serra' ? 'gelo' : 'agua';
        }
      }
    }
    for (const p of patches) {
      const m = bell((s - p.s) / p.ls) * bell((d - p.d) / (p.ld * 1.25));
      if (m <= 0.08) continue;
      const k = smooth(0.08, 0.4, m);
      if (p.type === 'gelo') {
        out.grip = lerp(out.grip, 0.46, k);
        out.kind = 'gelo';
      } else if (p.type === 'poca') {
        out.grip = lerp(out.grip, 0.72, k);
        out.drag = lerp(out.drag, 0.34, k);
        out.sink = 0.07 * k;
        out.kind = 'agua';
      } else {
        out.grip = lerp(out.grip, 0.74, k);
        out.drag = lerp(out.drag, 0.3, k);
        out.kind = 'areia';
      }
    }
    return out;
  };

  /** converte (s, d) para o mundo. */
  track.toWorld = (s, d, out) => {
    const i = clamp(Math.floor(s), 0, n - 2);
    const f = s - i;
    const cx = lerp(x[i], x[i + 1], f);
    const cz = lerp(z[i], z[i + 1], f);
    const ax = lerp(tx[i], tx[i + 1], f);
    const az = lerp(tz[i], tz[i + 1], f);
    out.x = cx - az * d;
    out.z = cz + ax * d;
    out.th = lerp(th[i], th[i + 1], f);
    return out;
  };

  placeHazards(track, r);
  // cada veículo tem a sua linha: quanto mais estreito, mais perto passa da beira e dos obstáculos
  const lines = new Map();
  track.lineFor = (kind) => {
    if (!lines.has(kind.id)) lines.set(kind.id, racingLine(track, kind.margin));
    return lines.get(kind.id);
  };
  return track;
}

/** transforma cada obstáculo do caderno em formas de colisão no lugar certo da pista. */
function placeHazards(track, r) {
  const { hw, hazards, map } = track;
  const p = { x: 0, z: 0, th: 0 };
  const world = (s, d) => {
    track.toWorld(s, d, p);
    return { x: p.x, z: p.z, y: track.roadAt(s, d, p.x, p.z) };
  };
  hazards.sort((a, b) => a.s - b.s);
  for (const h of hazards) {
    const w = hw[Math.round(h.s)];
    const sd = h.side || (r() < 0.5 ? -1 : 1);
    h.shapes = [];
    if (h.type === 'tronco' || h.type === 'cai') {
      const reach = h.type === 'cai' ? 4.4 : 3.4;
      const skew = r.range(-2.2, 2.2);
      const tip = -sd * r.range(-0.1, 0.5);
      const rootD = sd * (w + reach);
      const a = world(h.s + skew, rootD);
      const b = world(h.s - skew * 0.4, tip);
      h.root = a;
      h.tip = b;
      h.radius = map.id === 'chapada' ? 0.36 : r.range(0.34, 0.42);
      h.seed = r();
      h.shapes.push({ ax: a.x, az: a.z, bx: b.x, bz: b.z, r: h.radius + 0.12, y: Math.max(a.y, b.y) + 0.9 });
      h.lo = Math.min(tip, rootD);
      h.hi = Math.max(tip, rootD);
      h.span = 4;
    } else if (h.type === 'toras') {
      h.logs = [];
      for (let k = 0; k < 4; k++) {
        const cs = h.s + (k - 1.5) * 1.5 + r.range(-0.3, 0.3);
        const cd = sd * r.range(w * 0.52, w * 0.7);
        const half = r.range(1.6, 2.1);
        const slant = r.range(-0.6, 0.6);
        const a = world(cs - slant, cd - half);
        const b = world(cs + slant, cd + half);
        const radius = r.range(0.24, 0.32);
        h.logs.push({ a, b, r: radius, seed: r() });
        h.shapes.push({ ax: a.x, az: a.z, bx: b.x, bz: b.z, r: radius + 0.08, y: Math.max(a.y, b.y) + 0.7 });
      }
      h.lo = sd > 0 ? 0.55 : -w - 2;
      h.hi = sd > 0 ? w + 2 : -0.55;
      h.span = 5;
    } else if (h.type === 'pedra' || h.type === 'rola') {
      h.rocks = [];
      const count = h.type === 'rola' ? 1 : 3;
      for (let k = 0; k < count; k++) {
        const radius = h.type === 'rola' ? 1.15 : r.range(0.62, 1.05) * (k === 0 ? 1.1 : 0.85);
        const cd = h.type === 'rola' ? sd * 1.9 : sd * (1.5 + k * 1.45 + r.range(-0.2, 0.2));
        const cs = h.s + (h.type === 'rola' ? 0 : r.range(-2.6, 2.6));
        const c = world(cs, cd);
        h.rocks.push({ ...c, r: radius, seed: r() });
        h.shapes.push({ ax: c.x, az: c.z, bx: c.x, bz: c.z, r: radius * 0.92, y: c.y + radius * 1.2 });
      }
      if (h.type === 'rola') {
        const from = world(h.s + 3, sd * 24);
        from.y = track.terrainAt(from.x, from.z);
        h.from = from;
        h.to = h.rocks[0];
      }
      h.lo = sd > 0 ? 0.45 : -w - 2;
      h.hi = sd > 0 ? w + 2 : -0.45;
      h.span = 4.5;
    } else if (h.type === 'monte') {
      h.lo = h.d - 2.2;
      h.hi = h.d + 2.2;
      h.span = 5;
      h.side = sd;
    }
    h.side = h.side || (h.lo !== undefined ? sd : 0);
  }
}

/**
 * linha ideal: corta as curvas e desvia dos obstáculos. usada pelos rivais e pelo piloto automático.
 * `edge` = folga da beira da pista; `clear` = folga do obstáculo; `early` = metros antes dele em que já tem de estar no lado livre.
 */
function racingLine(track, { edge, clear, early }) {
  const { n, x, z, tx, tz, hw, hazards } = track;
  const lo = new Float64Array(n);
  const hi = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    lo[i] = -(hw[i] - edge);
    hi[i] = hw[i] - edge;
  }
  for (const h of hazards) {
    if (h.lo === undefined) continue;
    const from = Math.max(0, Math.floor(h.s - h.span - early));
    const to = Math.min(n - 1, Math.ceil(h.s + h.span + 4));
    for (let i = from; i <= to; i++) {
      if (h.side > 0) hi[i] = Math.min(hi[i], h.lo - clear);
      else lo[i] = Math.max(lo[i], h.hi + clear);
    }
  }
  const d = new Float64Array(n);
  const px = new Float64Array(n);
  const pz = new Float64Array(n);
  const place = (i) => {
    px[i] = x[i] - tz[i] * d[i];
    pz[i] = z[i] + tx[i] * d[i];
  };
  for (let i = 0; i < n; i++) {
    d[i] = clamp(0, lo[i], hi[i]);
    place(i);
  }
  // puxa cada ponto para o meio dos vizinhos: estica a linha como um elástico dentro da pista.
  for (const reach of [28, 18, 10, 5]) {
    for (let k = 0; k < 70; k++) {
      for (let i = reach; i < n - reach; i++) {
        const mx = (px[i - reach] + px[i + reach]) * 0.5;
        const mz = (pz[i - reach] + pz[i + reach]) * 0.5;
        const want = -(mx - x[i]) * tz[i] + (mz - z[i]) * tx[i];
        d[i] = clamp(lerp(d[i], want, 0.5), lo[i], hi[i]);
        place(i);
      }
    }
  }
  const sm = blur(blur(d, 4), 4);
  for (let i = 0; i < n; i++) {
    d[i] = clamp(sm[i], lo[i], hi[i]);
    place(i);
  }
  // curvatura da linha, para saber a velocidade possível em cada ponto.
  const k = new Float64Array(n);
  for (let i = 6; i < n - 6; i++) {
    const a1 = Math.atan2(px[i] - px[i - 6], pz[i] - pz[i - 6]);
    const a2 = Math.atan2(px[i + 6] - px[i], pz[i + 6] - pz[i]);
    let da = a2 - a1;
    if (da > Math.PI) da -= Math.PI * 2;
    if (da < -Math.PI) da += Math.PI * 2;
    const len = Math.hypot(px[i + 6] - px[i], pz[i + 6] - pz[i]);
    k[i] = da / Math.max(len, 1);
  }
  return { d: Float64Array.from(d), k: blur(k, 3), lo, hi };
}
