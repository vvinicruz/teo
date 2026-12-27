/**
 * roteiro do filme das 12 técnicas: procura no percurso o trecho em que cada uma aparece melhor.
 * o céu pede sol na frente, a sombra pede floresta do lado do sol, o espelho pede água, e assim por diante.
 * só matemática, sem gráficos, para dar para conferir no node.
 */
import { clamp } from './util.js';

/** metros que o carro anda durante um plano, e no plano final, que é mais longo. */
const RUN = 84;
const LONG = 175;

/** quantos metros cada rival está à frente (ou atrás) do jogador, para cada posição na corrida. */
export const PELOTAO = { 4: [13, 24, 37], 3: [15, 28, -13], 2: [16, -12, -25], 1: [-12, -22, -35] };
/** posição do jogador em cada plano: como no vídeo, ele larga em último e termina na frente. */
const LUGAR = [4, 4, 4, 4, 3, 3, 3, 3, 2, 2, 2, 1];

/** nota de cada trecho para cada técnica; nulo = a técnica pede um lugar exato (gelo, poça ou lago). */
const NOTA = [
  (f) => f.dir + f.esq - f.curva * 25,
  (f) => f.esq * 0.5 - f.curva * 60,
  (f) => f.sol + f.lado * 0.6 - f.curva * 40,
  (f) => f.dir * 2.2 - f.curva * 25,
  (f) => f.frente * 2.4 + f.sol * 0.4 - f.curva * 40,
  (f) => f.troca * 3 + (1 - Math.abs(f.sol - 0.5) * 2) * 1.6 + Math.abs(f.lado) * 0.6 - f.curva * 40,
  null,
  (f) => f.frente * 1.1 + f.lado * 0.9 + f.solDir * 1.8 - f.curva * 25,
  (f) => f.sol * 1.6 + f.frente * 0.9 - f.lado * 0.3 - f.curva * 30,
  (f) => (1 - f.sol) * 1.6 + (f.dir + f.esq) * 0.6 - f.curva * 25,
  (f) => f.dir + f.esq + f.sol * 0.6 + f.ritmo * 1.2 - f.curva * 70,
  (f) => f.sol * 1.3 + Math.abs(f.lado) * 0.8 - f.curva * 30,
];
const FINAL = (f) => f.frente * 2.2 + (1 - Math.abs(f.sol - 0.6) * 2) * 1.2 + f.troca + (f.dir + f.esq) * 0.4 + f.ritmo * 1.5 - f.curva * 260;

/**
 * `sun` = direção do sol; `world` = árvores do percurso e quanto a copa delas fecha o céu; `pace` = velocidade possível em cada metro.
 * devolve { antes, 0..11, x }, cada um com { s, lugar }.
 */
export function roteiro(track, sun, world, pace) {
  const { shade } = world;
  const { x, y, z, tx, tz, kap, hazards, zones, patches, startS, finishS } = track;
  const flat = Math.hypot(sun.x, sun.z) || 1;
  const sx = sun.x / flat;
  const sz = sun.z / flat;
  const rise = sun.y / flat;
  const top = Math.max(...pace);
  const beside = (i, d) => [x[i] - tz[i] * d, z[i] + tx[i] * d];
  // árvores altas separadas por quadra, para achar depressa as que fazem sombra num ponto
  const CELL = 12;
  const blocks = new Map();
  for (const t of world.trees) {
    if (t.h < 3) continue;
    const key = `${Math.floor(t.x / CELL)}/${Math.floor(t.z / CELL)}`;
    if (!blocks.has(key)) blocks.set(key, []);
    blocks.get(key).push(t);
  }
  /** 1 se o sol bate neste ponto do chão, 0 se a sombra de alguma árvore passa por ele. */
  const lit = ([px, pz], py) => {
    const far = Math.min(130, 20 / rise);
    let last = '';
    for (let t = 2; t < far; t += CELL * 0.5) {
      const cx = Math.floor((px + sx * t) / CELL);
      const cz = Math.floor((pz + sz * t) / CELL);
      const key = `${cx}/${cz}`;
      if (key === last) continue;
      last = key;
      for (const tree of blocks.get(key) ?? []) {
        const dx = tree.x - px;
        const dz = tree.z - pz;
        const along = dx * sx + dz * sz;
        const up = (py + along * rise - tree.y) / tree.h;
        if (along > 1 && up < 0.96 && Math.abs(dz * sx - dx * sz) < tree.h * 0.17 * (1 - up * 0.85)) return 0;
      }
    }
    return 1;
  };
  const first = startS + 45;
  const water = (a, b) => zones.some((q) => b > q.s0 - 14 && a < q.s1 + 14);

  const facts = (s, run) => {
    const f = { s, frente: 0, lado: 0, curva: 0, dir: 0, esq: 0, sol: 0, solDir: 0, ritmo: 0, troca: 0 };
    let n = 0;
    let was = null;
    for (let q = s; q <= s + run; q += 7) {
      const i = clamp(Math.round(q), 0, track.n - 1);
      f.frente += tx[i] * sx + tz[i] * sz;
      f.lado += -tz[i] * sx + tx[i] * sz;
      f.curva += Math.abs(kap[i]);
      f.dir += shade(...beside(i, 12));
      f.esq += shade(...beside(i, -12));
      const road = (lit(beside(i, -2), y[i]) + lit(beside(i, 2), y[i])) / 2;
      f.sol += road;
      f.solDir += lit(beside(i, 6), y[i] + 0.6);
      if (was !== null) f.troca += Math.abs(road - was);
      was = road;
      f.ritmo += pace[i] / top;
      n++;
    }
    for (const k of Object.keys(f)) if (k !== 's') f[k] /= n;
    // obstáculo que fecha a pista junta os carros e estraga o plano
    f.multa = 0;
    for (const h of hazards) {
      const gap = h.s - s;
      if (h.lo !== undefined && gap > -14 && gap < run + 46) f.multa += 6;
      else if (h.type === 'salto' && gap > -10 && gap < run) f.multa += 2;
      else if (gap > -20 && gap < run) f.multa += 0.6;
    }
    if (water(s - 14, s + run)) f.multa += 5;
    return f;
  };
  const list = (run) => {
    const all = [facts(first, run)];
    for (let s = first + 6; s <= finishS - run - 60; s += 6) all.push(facts(s, run));
    return all;
  };
  const short = list(RUN);
  const last = short[short.length - 1].s;

  const used = [];
  const best = (rule, all = short) => {
    let top1 = all[0];
    let score = -Infinity;
    for (const f of all) {
      const near = used.some((u) => Math.abs(u - f.s) < RUN * 0.8) ? 1.2 : 0;
      const v = rule(f) - f.multa - near;
      if (v > score) {
        score = v;
        top1 = f;
      }
    }
    used.push(top1.s);
    return top1.s;
  };

  const out = { antes: { s: best(FINAL, list(LONG)), lugar: 4 } };
  const patch = patches.find((p) => p.type === 'gelo' || p.type === 'poca');
  const lake = zones.find((q) => q.kind === 'lago');
  const river = zones.find((q) => q.kind === 'rio');
  NOTA.forEach((rule, i) => {
    let s;
    if (i === 2 && patch) s = clamp(patch.s - RUN * 0.62, first, last);
    else if (i === 6 && lake) s = lake.s0 + (lake.s1 - lake.s0 - RUN) * 0.5;
    else if (i === 6 && river) s = river.s0 - RUN * 0.42;
    else if (i === 6 && patch) s = clamp(patch.s - RUN * 0.5, first, last);
    else s = best(rule ?? NOTA[4]);
    out[i] = { s, lugar: LUGAR[i] };
  });
  out.x = { s: out.antes.s, lugar: 1 };
  return out;
}
