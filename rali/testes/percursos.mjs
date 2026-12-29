/** confere se todos os percursos são válidos: sem cruzar, sem subida impossível, sempre com passagem livre para os três veículos. */
import { performance } from 'node:perf_hooks';
import { MAPS, palco } from '../js/routes.js';
import { buildTrack } from '../js/track.js';
import { FROTA } from '../js/veiculos.js';

let bad = 0;
const fail = (msg) => {
  bad++;
  console.log('   ✗', msg);
};
const wet = (route) => /!(lago|vau)/.test(route.path);

for (const map of MAPS) {
  for (const route of map.routes) {
    const t0 = performance.now();
    const t = buildTrack(map, route);
    const ms = performance.now() - t0;
    let closest = Infinity;
    let where = '';
    for (let i = 0; i < t.n; i += 5) {
      for (let j = i + 90; j < t.n; j += 5) {
        const d = Math.hypot(t.x[i] - t.x[j], t.z[i] - t.z[j]);
        if (d < closest) {
          closest = d;
          where = `${i}-${j}`;
        }
      }
    }
    let grade = 0;
    for (let i = 10; i < t.n; i++) grade = Math.max(grade, Math.abs(t.y[i] - t.y[i - 10]) / 10);
    let gap = Infinity;
    for (const h of t.hazards) {
      if (h.lo === undefined) continue;
      const w = t.hw[Math.round(h.s)];
      gap = Math.min(gap, h.side > 0 ? h.lo + w : w - h.hi);
    }
    const kinds = {};
    for (const h of t.hazards) kinds[h.type] = (kinds[h.type] ?? 0) + 1;
    console.log(
      `${map.id}/${route.id}`.padEnd(20),
      `${(t.finishS - t.startS).toFixed(0)} m`.padEnd(8),
      `montado em ${ms.toFixed(0)} ms`.padEnd(20),
      `distância mínima entre trechos ${closest.toFixed(0)} m (${where})`.padEnd(52),
      `inclinação máx ${(grade * 100).toFixed(0)}%`.padEnd(22),
      `vão livre mín ${gap.toFixed(1)} m`,
    );
    console.log('   ', Object.entries(kinds).map(([k, v]) => `${v}× ${k}`).join(', '));
    if (closest < 40) fail(`trechos perto demais: ${closest.toFixed(1)} m em ${where}`);
    if (grade > 0.17) fail(`inclinação ${(grade * 100).toFixed(0)}%`);
    if (gap < 3.6) fail(`vão livre de só ${gap.toFixed(1)} m`);
    // de qualquer percurso dá para abrir o filme das 12 técnicas, e ele só sai do mapa se ali não houver água que espelhe
    const film = palco(map.id, route.id);
    if (!film.route || !wet(film.route)) fail('o filme das 12 técnicas não tem onde passar');
    else if (film.map !== map && map.routes.some(wet)) fail('o filme das 12 técnicas saiu do mapa sem precisar');
    const lines = FROTA.map((kind) => [kind, t.lineFor(kind)]);
    for (const a of [t.x, t.y, t.z, ...lines.flatMap(([, line]) => [line.d, line.k])]) {
      if (a.some((v) => !Number.isFinite(v))) fail('número inválido no traçado');
    }
    // a linha ideal nunca pode passar por dentro de um obstáculo nem sair da estrada
    for (const [kind, line] of lines) {
      for (const h of t.hazards) {
        if (h.lo === undefined) continue;
        const d = line.d[Math.round(h.s)];
        if (d > h.lo - kind.body.r && d < h.hi + kind.body.r) fail(`${kind.id}: a linha ideal bate em ${h.type} no metro ${h.s.toFixed(0)}`);
      }
      for (let i = 0; i < t.n; i++) if (Math.abs(line.d[i]) > t.hw[i]) { fail(`${kind.id}: a linha ideal sai da estrada no metro ${i}`); break; }
    }
  }
}
console.log(bad ? `\n${bad} problema(s)` : '\npercursos ok');
process.exit(bad ? 1 : 0);
