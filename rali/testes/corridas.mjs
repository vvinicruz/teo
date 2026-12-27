/**
 * corre os 9 percursos inteiros sem gráficos, com o piloto automático no lugar do jogador.
 * aceita o nome de um mapa para rodar só ele: node testes/corridas.mjs serra
 */
import { Driver } from '../js/driver.js';
import { LEVELS, Race, STEP } from '../js/race.js';
import { MAPS } from '../js/routes.js';
import { buildTrack } from '../js/track.js';

let bad = 0;
const fail = (msg) => {
  bad++;
  console.log('   ✗', msg);
};
const clock = (t) => (t === null ? '--' : `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`);

const only = process.argv[2];
for (const map of MAPS.filter((m) => !only || m.id === only)) {
  for (const route of map.routes) {
    const track = buildTrack(map, route);
    for (let level = 0; level < LEVELS.length; level++) {
      const race = new Race(track, { level });
      const pilot = new Driver(track, race.player, { skill: 0.62 });
      const what = {};
      let t = 0;
      let top = 0;
      let hits = 0;
      let air = 0;
      let lean = 0;
      while (t < 260 && race.done.some((d) => d === null)) {
        pilot.awake = race.state === 'corrida';
        if (!race.auto) pilot.drive(STEP, race.cars);
        race.step(STEP);
        t += STEP;
        for (const e of race.drain()) if (e.type === 'bate') {
          hits++;
          what[e.what] = (what[e.what] ?? 0) + 1;
        }
        for (const c of race.cars) {
          top = Math.max(top, c.speed);
          air = Math.max(air, c.airTime);
          lean = Math.max(lean, Math.abs(c.roll), Math.abs(c.pitch));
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
      );
      if (race.done.some((d) => d === null)) fail('alguém não terminou');
      if (resets > 5) fail(`${resets} resgates`);
    }
  }
}
console.log(bad ? `\n${bad} problema(s)` : '\ncorridas ok');
process.exit(bad ? 1 : 0);
