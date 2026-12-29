/**
 * corre todos os percursos inteiros sem gráficos, com o piloto automático no lugar do jogador.
 * aceita o nome de um mapa e o de um veículo: node testes/corridas.mjs serra moto
 */
import { Driver } from '../js/driver.js';
import { LEVELS, Race, STEP } from '../js/race.js';
import { MAPS } from '../js/routes.js';
import { buildTrack } from '../js/track.js';
import { FROTA } from '../js/veiculos.js';

let bad = 0;
const fail = (msg) => {
  bad++;
  console.log('   ✗', msg);
};
const clock = (t) => (t === null ? '--' : `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`);

const args = process.argv.slice(2);
const maps = MAPS.filter((m) => args.includes(m.id));
const kinds = FROTA.filter((k) => args.includes(k.id));
for (const kind of kinds.length ? kinds : FROTA) for (const map of maps.length ? maps : MAPS) {
  for (const route of map.routes) {
    const track = buildTrack(map, route);
    for (let level = 0; level < LEVELS.length; level++) {
      const race = new Race(track, { level, kind });
      const pilot = new Driver(track, race.player, { skill: 0.62 });
      const what = {};
      let t = 0;
      let top = 0;
      let hits = 0;
      let air = 0;
      let lean = 0;
      let falls = 0;
      while (t < 260 && race.done.some((d) => d === null)) {
        pilot.awake = race.state === 'corrida';
        if (!race.auto) pilot.drive(STEP, race.around);
        race.step(STEP);
        t += STEP;
        for (const e of race.drain()) {
          if (e.type === 'tombo') falls++;
          if (e.type !== 'bate') continue;
          hits++;
          what[e.what] = (what[e.what] ?? 0) + 1;
        }
        for (const c of race.cars) {
          top = Math.max(top, c.speed);
          air = Math.max(air, c.airTime);
          if (c.fallen <= 0) lean = Math.max(lean, Math.abs(c.roll), Math.abs(c.pitch));
          if (!Number.isFinite(c.x + c.y + c.z + c.yaw)) {
            fail('carro com posição inválida');
            t = 999;
            break;
          }
        }
      }
      const resets = race.drivers.reduce((a, d) => a + (d?.resets ?? 0), 0) + pilot.resets;
      console.log(
        `${map.id}/${route.id}`.padEnd(18), LEVELS[level].name.padEnd(9),
        'tempos', race.done.map(clock).join(' '), ` P${race.position()}`,
        ` máx ${(top * 3.6).toFixed(0)} km/h`, ` voo ${air.toFixed(2)} s`,
        ` batidas ${hits} ${JSON.stringify(what)}`, ` resgates ${resets}`, ` inclinação ${lean.toFixed(2)}`,
        ...(kind.spec.fall ? [` tombos ${falls}`] : []), ...(kind.id === 'carro' ? [] : [` ${kind.id}`]),
      );
      if (race.done.some((d) => d === null)) fail('alguém não terminou');
      if (resets > 5) fail(`${resets} resgates`);
      // na rua cheia, quatro motos no meio dos carros caem mais
      if (falls > (map.traffic ? 10 : 6)) fail(`${falls} tombos`);
    }
  }
}
console.log(bad ? `\n${bad} problema(s)` : '\ncorridas ok');
process.exit(bad ? 1 : 0);
