/**
 * povoa copacabana: árvores de rua, postes, quiosques, guarda-sóis, as grades que fecham as travessas e quem veio assistir.
 * os prédios saem de cidade.js. aqui só há conta: o desenho está em gfx/cidade.js.
 */
import { AREIA, CIDADE, PONTAS, contorno, meioFio, predios, relevo } from './cidade.js';
import { clamp, noise2, rng } from './util.js';

const { along, deep, lines, cols, road, walk } = CIDADE;
/** a que distância do meio da esquina fica a grade que fecha uma rua, e até onde ela vai para cada lado. */
const GRADE = { far: 15, wide: 15.6 };
/** de quanto em quanto há um poste: na orla e nas paralelas, e nas travessas. a esquina fica sem. o chão usa a mesma conta para acender à noite. */
export const POSTE = { along: along / 5, deep: deep / 4 };
/** daqui para lá da pista, em metros, ninguém enche a rua de detalhe. */
const REACH = 150;

/** `canopy` = conta de quanto as copas fecham o céu em cada lugar (world.js). */
export function povoar(track, amount, { list, canopy }) {
  const { city, route, n, hazards, startS, finishS, hw } = track;
  const r = rng(route.seed * 101 + 7);
  const colliders = Array.from({ length: Math.ceil(n / 8) + 1 }, () => null);
  const loc = {};
  const p = {};
  const at = (u, v) => {
    city.at(u, v, p);
    return { x: p.x, z: p.z, y: relevo(u, v, p.x, p.z) + (meioFio(u, v) > 0.28 && v > -AREIA ? CIDADE.curb : 0) };
  };
  const near = (u, v, reach = REACH) => {
    city.at(u, v, p);
    return track.farDist(p.x, p.z) < reach;
  };
  /** um obstáculo de pé, ou uma parede cortada em pedaços: cada um entra na lista do trecho da pista mais perto dele. */
  const solid = (a, b, rad, y) => {
    const k = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 7));
    const cut = (t) => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
    for (let i = 0; i < k; i++) {
      const A = cut(i / k);
      const B = cut((i + 1) / k);
      track.locate((A.x + B.x) / 2, (A.z + B.z) / 2, loc, 2);
      if (!(loc.dist < 30)) continue;
      (colliders[Math.floor(loc.s / 8)] ??= []).push({ ax: A.x, az: A.z, bx: B.x, bz: B.z, r: rad, y });
    }
  };
  /** uma caixa de meias medidas `w` e `l`, virada para `th`. */
  const crate = (q, w, l, h) => {
    const c = Math.cos(q.th);
    const s = Math.sin(q.th);
    const P = (a, b) => ({ x: q.x + a * c + b * s, z: q.z - a * s + b * c });
    const box = [P(-w, -l), P(w, -l), P(w, l), P(-w, l)];
    box.forEach((a, i) => solid(a, box[(i + 1) % 4], 0.12, q.y + h));
  };

  // --- prédios: a fachada é parede de verdade perto da pista
  const lots = predios(city);
  for (const b of lots) {
    if (track.farDist(b.x, b.z) > 60) continue;
    const ring = contorno(b);
    ring.forEach((a, i) => solid(a, ring[(i + 1) % ring.length], 0.1, 30));
  }

  // --- árvores de calçada, e coqueiros na beira da areia
  const trees = [];
  const [amendoeira, coqueiro] = ['amendoeira', 'coqueiro'].map((id) => list.findIndex((s) => s.id === id));
  const plant = (u, v, kind) => {
    const q = at(u, v);
    track.locate(q.x, q.z, loc, 3);
    const s = loc.dist < 60 ? loc.s : -1;
    // canto de onde a câmera do menu olha o veículo na largada
    if (s > startS - 52 && s < startS - 8 && loc.d > 0 && loc.d < 16) return;
    const sp = list[kind];
    const h = sp.h[0] + (sp.h[1] - sp.h[0]) * r();
    trees.push({ x: q.x, y: q.y - 0.08, z: q.z, h, rot: r() * Math.PI * 2, v: kind, tint: r(), s, d: s < 0 ? 0 : loc.d });
    if (s >= 0 && loc.dist < 30) (colliders[Math.floor(s / 8)] ??= []).push({ ax: q.x, az: q.z, bx: q.x, bz: q.z, r: Math.max(0.2, h * sp.r), y: q.y + h * 0.6, tree: trees.length - 1, soft: false });
  };
  const gap = 15.5 / Math.sqrt(amount);
  for (let l = 0; l < lines; l++) {
    for (let u = PONTAS[0]; u < PONTAS[1]; u += gap * (0.85 + r() * 0.3)) {
      if (Math.abs(u - Math.round(u / along) * along) < 27) continue;
      for (const side of [-1, 1]) if ((l || side > 0) && r() < 0.86 && near(u, l * deep)) plant(u + r() * 3, l * deep + side * (road + 1.5), amendoeira);
    }
  }
  for (let c = 0; c < cols; c++) {
    for (let v = 27; v < (lines - 1) * deep - 20; v += gap * (0.85 + r() * 0.3)) {
      if (Math.abs(v - Math.round(v / deep) * deep) < 27) continue;
      for (const side of [-1, 1]) if (r() < 0.86 && near(c * along, v)) plant(c * along + side * (road + 1.5), v, amendoeira);
    }
  }
  for (let u = PONTAS[0]; u < PONTAS[1]; u += 13 * (0.6 + r() * 0.8)) {
    if (!near(u, 0)) continue;
    const many = noise2(u / 60, 3.3) > 0.1 ? 2 : 1;
    for (let k = 0; k < many; k++) plant(u + r() * 4, -(AREIA + 2 + r() * 5 + k * 3), coqueiro);
  }

  // --- postes de luz e orelhões, sempre no meio-fio
  const posts = [];
  const phones = [];
  const lamp = (u, v, th, tall) => {
    if (!near(u, v)) return;
    const q = at(u, v);
    posts.push({ ...q, th, tall });
    solid(q, q, 0.11, q.y + 7);
  };
  for (let l = 0; l < lines; l++) {
    for (let k = -5; k <= cols * 5; k++) {
      if (k % 5 === 0) continue;
      const u = k * POSTE.along;
      for (const side of [-1, 1]) lamp(u, l * deep + side * (road + 0.6), city.th(u) - side * Math.PI * 0.5, l === 0);
    }
  }
  for (let c = 0; c < cols; c++) {
    for (let k = 0; k < (lines - 1) * 4; k++) {
      if (k % 4 === 0) continue;
      const u = c * along;
      for (const side of [-1, 1]) lamp(u + side * (road + 0.6), k * POSTE.deep, city.th(u) + (side > 0 ? Math.PI : 0), false);
    }
  }
  for (let c = 0; c < cols; c++) {
    for (let l = 0; l < lines; l++) {
      if (r() < 0.45 || !near(c * along, l * deep, 60)) continue;
      const u = c * along + (r() < 0.5 ? -1 : 1) * 31;
      const q = at(u, l * deep + road + 0.75);
      phones.push({ ...q, th: city.th(u) + Math.PI * 0.5, seed: r() });
      solid(q, q, 0.3, q.y + 1.9);
    }
  }

  // --- a orla: quiosque a cada quadra, posto de salvamento e guarda-sóis na areia
  const kiosks = [];
  const towers = [];
  const shades = [];
  for (let c = -1; c < cols; c++) {
    const u = (c + 0.5) * along;
    if (near(u, -road, 260)) {
      const q = { ...at(u, -(AREIA + 1.4)), th: city.th(u) + Math.PI * 0.5, seed: r() };
      q.y = CIDADE.curb;
      kiosks.push(q);
      if (near(u, 0, 60)) crate(q, 3, 1.5, 3);
    }
    if ((c + 9) % 4 === 0 && near(u, 0, 320)) {
      const t = u + 34;
      const q = { ...at(t, -(AREIA + 7)), th: city.th(t) + Math.PI * 0.5, n: towers.length + 2 };
      towers.push(q);
      if (near(t, 0, 60)) crate(q, 1.5, 1.5, 6);
    }
  }
  for (let u = PONTAS[0]; u < PONTAS[1]; u += 3.1) {
    if (!near(u, 0, 220)) continue;
    for (let k = 0; k < 3; k++) {
      const v = -(AREIA + 9 + r() ** 0.8 * 44);
      // a turma se junta perto dos quiosques e da água, e sobra areia livre no meio
      if (r() > 0.2 + 0.75 * Math.max(0, noise2(u / 26, v / 17) + 0.25)) continue;
      const q = at(u + r() * 3, v);
      shades.push({ ...q, h: 1.95 + r() * 0.35, tint: r(), rot: r() * Math.PI * 2 });
    }
  }

  const nets = [];
  for (let u = PONTAS[0] + 60; u < PONTAS[1]; u += 118 + r() * 60) {
    const v = -(AREIA + 20 + r() * 14);
    if (!near(u, v, 180)) continue;
    const q = { ...at(u, v), th: city.th(u) + Math.PI * 0.5 };
    nets.push(q);
    // ninguém arma guarda-sol no meio da quadra
    for (let k = shades.length - 1; k >= 0; k--) if (Math.hypot(shades[k].x - q.x, shades[k].z - q.z) < 8) shades.splice(k, 1);
  }

  // --- quem assiste: nas calçadas, e em peso atrás das grades
  const people = [];
  const fan = (q, s, d, look) => people.push({ ...q, th: 0, s, d, look: look + (r() - 0.5) * 0.9, look2: r(), seed: r(), h: 1.55 + r() * 0.3, flag: r() < 0.16 });
  const uv = {};
  const line = (s0, side, count, spread, from = 1.1, deepness = 2.3) => {
    for (let i = 0; i < count; i++) {
      const s = clamp(s0 + (r() - 0.5) * spread, 5, n - 6);
      const d = side * (hw[Math.round(s)] + from + r() * deepness);
      track.toWorld(s, d, p);
      const q = { x: p.x, z: p.z, y: track.heightAt(p.x, p.z, s) };
      const th = p.th;
      city.uv(q.x, q.z, uv);
      if (meioFio(uv.u, uv.v) < 0.5) continue;
      if (hazards.some((h) => h.shapes?.length && Math.abs(h.s - s) < 9 && Math.sign(d) === h.side)) continue;
      fan(q, s, d, th + (side > 0 ? 1 : -1) * Math.PI * 0.5);
    }
  };
  line(startS - 20, -1, 14, 36);
  line(startS - 14, 1, 12, 32);
  line(finishS + 4, 1, 16, 36);
  line(finishS + 2, -1, 14, 34);
  for (let s = startS + 45; s < finishS - 30; s += 24 + r() * 26) for (const side of [-1, 1]) if (r() < 0.62) line(s, side, 2 + Math.floor(r() * 4), 8);

  // --- as ruas que ficam fora da corrida são fechadas com grade, e a da frente mostra para onde virar
  const fences = [];
  const signs = [];
  city.nodes.forEach((q, i) => {
    const u = q.col * along;
    const v = q.line * deep;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ahead = a === q.out[0] && b === q.out[1];
      const back = a === -q.in[0] && b === -q.in[1];
      if ((ahead && i < city.nodes.length - 1) || (back && i > 0) || q.line + b < 0) continue;
      const th = city.th(u) + (a ? (a > 0 ? 0 : Math.PI) : b * Math.PI * 0.5);
      const P = (far, side) => at(u + a * far - b * side, v + b * far + a * side);
      const A = P(GRADE.far, -GRADE.wide);
      const B = P(GRADE.far, GRADE.wide);
      fences.push({ ...P(GRADE.far, 0), ax: A.x, az: A.z, bx: B.x, bz: B.z, th, seed: r() });
      solid(A, B, 0.22, 1.25);
      for (let k = 0; k < 9; k++) {
        const c = P(GRADE.far + 0.9 + r() * 2.6, (r() - 0.5) * 24);
        track.locate(c.x, c.z, loc, 3);
        if (loc.dist < 60) fan(c, loc.s, loc.d, th + Math.PI);
      }
      if (a !== q.in[0] || b !== q.in[1]) continue;
      const left = q.in[0] * q.out[1] - q.in[1] * q.out[0] > 0;
      for (let k = -2; k <= 2; k++) signs.push({ ...P(GRADE.far - 1.1, k * 3.3), th, s: i + k * 0.13, d: 0, side: left ? 1 : -1 });
    }
  });
  for (const h of hazards) {
    if (h.type !== 'obra') continue;
    for (const [back, k] of [[17, 0.86], [11, 0.62]]) {
      const s = h.s - h.span - back;
      track.toWorld(s, h.side * road * k, p);
      signs.push({ x: p.x, z: p.z, th: p.th, y: track.heightAt(p.x, p.z, s), s, d: h.side * road * k, side: h.side });
    }
  }

  const arches = [['largada', startS], ['chegada', finishS]].map(([kind, s]) => {
    track.toWorld(s, 0, p);
    const a = { x: p.x, z: p.z, th: p.th, y: 0, s, d: 0, w: hw[s], kind };
    for (const side of [-1, 1]) {
      const q = track.toWorld(s, side * (a.w + 1.25), {});
      solid(q, q, 0.5, 5);
    }
    return a;
  });
  return {
    trees, colliders, shade: canopy(trees, 0.4), tufts: [], rocks: [],
    decor: { signs, houses: [], people, arches, flags: [] },
    city: { lots, fences, posts, phones, kiosks, towers, shades, nets },
  };
}
