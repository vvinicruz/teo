/**
 * uma pessoa comum, no celular, em todos os percursos (o jeito dela de jogar está em pessoa.mjs).
 * serve para calibrar a dificuldade: quem joga assim tem de conseguir terminar e se divertir.
 *
 *   node testes/jogador.mjs [mapa] [veículo] [jeito]
 */
import { Ajuda } from '../js/ajuda.js';
import { LEVELS, Race, STEP } from '../js/race.js';
import { MAPS } from '../js/routes.js';
import { buildTrack } from '../js/track.js';
import { clamp } from '../js/util.js';
import { FROTA } from '../js/veiculos.js';
import { populate } from '../js/world.js';
import { JEITOS, pessoa } from './pessoa.mjs';

const args = process.argv.slice(2);
/** só o que foi pedido, ou tudo se não pediu nada. */
const pick = (list, name) => (list.some((x) => args.includes(name(x))) ? list.filter((x) => args.includes(name(x))) : list);
const ways = pick(Object.entries(JEITOS), ([n]) => n);
const clock = (t) => (t === null ? '--' : `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`);
let bad = 0;

for (const kind of pick(FROTA, (k) => k.id)) for (const map of pick(MAPS, (m) => m.id)) {
  for (const route of map.routes) {
    const track = buildTrack(map, route);
    const world = populate(track, 1);
    for (const [name, w] of ways) {
      const row = [];
      for (let level = 0; level < (process.env.RASTRO ? 1 : LEVELS.length); level++) {
        const race = new Race(track, { level, colliders: world.colliders, kind });
        const help = new Ajuda(track, kind);
        const { spec } = kind;
        const me = race.player;
        const guiar = pessoa(race, help, w, level);
        let hits = 0;
        let resets = 0;
        let falls = 0;
        let off = 0;
        let t = 0;
        let still = 0;
        let was = false;
        while (race.state !== 'chegada' && t < 300) {
          guiar();
          race.step(STEP);
          t += STEP;
          const out = Math.abs(me.d) > track.hw[clamp(Math.round(me.s), 0, track.n - 1)] + 0.6;
          if (process.env.RASTRO && out && !was) console.log(`   ${t.toFixed(1)}s s=${me.s.toFixed(0)} d=${me.d.toFixed(1)} saiu a ${(me.speed * 3.6).toFixed(0)} km/h (seguro ${(help.safe[Math.round(me.s)] * 3.6).toFixed(0)}) volante ${me.input.steer.toFixed(2)} escorrega ${(Math.atan2(me.side, Math.max(me.speed, 1)) * 57).toFixed(0)}°`);
          was = out;
          if (out) off += STEP;
          still = race.state === 'corrida' && me.fallen <= 0 && Math.abs(me.speed) < 1.5 ? still + STEP : 0;
          if (still > 2.5) {
            race.reset(true);
            still = 0;
          }
          for (const e of race.drain()) {
            if (e.type === 'bate' && e.car === me && e.power > 3 && e.what !== 'muda') {
              hits++;
              if (process.env.RASTRO) console.log(`   ${t.toFixed(1)}s s=${me.s.toFixed(0)} d=${me.d.toFixed(1)} bateu em ${e.what} a ${e.power.toFixed(1)} m/s, seguro ${(help.safe[Math.round(me.s)] * 3.6).toFixed(0)} km/h`);
            }
            if (e.type === 'tombo' && e.car === me) {
              falls++;
              if (process.env.RASTRO) console.log(`   ${t.toFixed(1)}s s=${me.s.toFixed(0)} TOMBO a ${e.power.toFixed(1)} m/s`);
            }
            if (e.type === 'volta') {
              resets++;
              if (process.env.RASTRO) console.log(`   ${t.toFixed(1)}s s=${me.s.toFixed(0)} VOLTA`);
            }
          }
        }
        row.push(`${LEVELS[level].name} P${race.position()} ${clock(race.done[0])} (${hits} bat, ${resets} volta, ${spec.fall ? `${falls} tombo, ` : ''}${off.toFixed(0)} s fora)`);
        if (race.state !== 'chegada') {
          bad++;
          row.push('✗ não terminou');
        }
        // na moto, levantar de um tombo também conta como volta
        if (name === 'comum' && (resets - falls > 6 || falls > 5)) {
          bad++;
          row.push('✗ voltas demais');
        }
      }
      console.log(`${map.id}/${route.id}`.padEnd(17), name.padEnd(10), row.join(' | ') + (kind.id === 'carro' ? '' : `  ${kind.id}`));
    }
  }
}
console.log(bad ? `\n${bad} problema(s)` : '\njogador ok');
process.exit(bad ? 1 : 0);
