/**
 * simula uma pessoa jogando no celular: vê a pista com atraso, vira o volante em degraus,
 * erra um pouco a mira, só desvia do obstáculo quando percebe e quase nunca freia.
 * serve para calibrar a dificuldade: quem joga assim tem de conseguir terminar e se divertir.
 *
 *   node testes/jogador.mjs [mapa] [veículo] [jeito]
 */
import { Ajuda } from '../js/ajuda.js';
import { lockAt } from '../js/physics.js';
import { LEVELS, Race, STEP } from '../js/race.js';
import { MAPS } from '../js/routes.js';
import { buildTrack } from '../js/track.js';
import { clamp, damp, noise2, rng, wrapAngle } from '../js/util.js';
import { FROTA } from '../js/veiculos.js';
import { populate } from '../js/world.js';

const WAYS = {
  // lag = atraso de reação; force = quanto exagera no volante (1 = exato); step = degrau do polegar
  iniciante: { lag: 0.34, force: 3, step: 0.34, noise: 0.5, sight: 0.8, brake: 0, help: 0.6, every: 0.16 },
  comum: { lag: 0.24, force: 2, step: 0.2, noise: 0.28, sight: 0.95, brake: 0.6, help: 0.6, every: 0.1 },
  'sem ajuda': { lag: 0.22, force: 1.7, step: 0.15, noise: 0.2, sight: 1.0, brake: 0.9, help: 0, every: 0.08 },
};
const args = process.argv.slice(2);
/** só o que foi pedido, ou tudo se não pediu nada. */
const pick = (list, name) => (list.some((x) => args.includes(name(x))) ? list.filter((x) => args.includes(name(x))) : list);
const ways = pick(Object.entries(WAYS), ([n]) => n);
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
        const r = rng(route.seed * 31 + level);
        const past = [];
        const p = {};
        let hand = 0;
        let wish = 0;
        let look = 0;
        let hits = 0;
        let resets = 0;
        let falls = 0;
        let off = 0;
        let t = 0;
        let still = 0;
        let was = false;
        while (race.state !== 'chegada' && t < 300) {
          past.push([me.x, me.z, me.yaw, me.s, me.d, me.speed, me.yawRate]);
          const seen = past[Math.max(0, past.length - 1 - Math.round(w.lag / STEP))];
          look -= STEP;
          if (look <= 0) {
            look = w.every;
            const [x, z, yaw0, s, d, u, turn] = seen;
            // o cérebro antecipa boa parte do giro que ainda não enxergou
            const yaw = yaw0 + turn * (w.lag + 0.12) * 0.85;
            const i = clamp(Math.round(s + 8 + u * w.sight), 0, track.n - 1);
            let goal = clamp(d * 0.5, -1.5, 1.5) + noise2(t * 0.35, level * 9) * w.noise * 2.4;
            // desvia do que fecha a pista só quando já dá para ver
            for (const h of track.hazards) {
              if (h.lo === undefined || h.s < s - 3 || h.s - s > 20 + u * 2.1) continue;
              if ((h.type === 'cai' || h.type === 'rola') && h.state === 'espera') continue;
              const edge = track.hw[Math.round(h.s)];
              const roomL = h.lo + edge;
              const roomR = edge - h.hi;
              goal = roomL > roomR ? -edge + roomL / 2 : edge - roomR / 2;
            }
            for (const c of race.cars) {
              if (c !== me && c.s > s && c.s - s < 6 + u * 0.35 && Math.abs(c.d - d) < 2 && c.speed < u) goal = c.d + (c.d > 0 ? -2.5 : 2.5);
            }
            track.toWorld(i, goal, p);
            const a = wrapAngle(Math.atan2(p.x - x, p.z - z) - yaw);
            const delta = Math.atan2(2 * (spec.front + spec.rear) * Math.sin(a), Math.max(4, Math.hypot(p.x - x, p.z - z)));
            const lock = lockAt(spec, Math.abs(u));
            // quem joga também reage ao ver o carro abrindo para a beira
            wish = clamp((delta / lock) * w.force + (d - goal) * 0.045 * w.force + (r() - 0.5) * w.noise * 0.4, -1, 1);
            wish = Math.round(wish / w.step) * w.step;
          }
          hand = damp(hand, wish, 14, STEP);
          const k = clamp(Math.round(me.s + me.speed * 0.9), 0, track.n - 1);
          const hot = me.speed > help.safe[k] * 1.12;
          const feet = help.pedals(me, 1, hot && w.brake ? w.brake : 0, w.help > 0 ? 1 : 0);
          me.input.steer = help.steer(me, hand, w.help);
          me.input.throttle = feet.brake > 0 ? 0 : feet.gas;
          me.input.brake = feet.brake;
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
