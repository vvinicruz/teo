/**
 * uma pessoa de mentira jogando no celular: vê a pista com atraso, vira o volante em degraus,
 * erra um pouco a mira, só desvia do obstáculo quando percebe e quase nunca freia.
 */
import { lockAt } from '../js/physics.js';
import { STEP } from '../js/race.js';
import { clamp, damp, noise2, rng, wrapAngle } from '../js/util.js';

export const JEITOS = {
  // lag = atraso de reação; force = quanto exagera no volante (1 = exato); step = degrau do polegar
  iniciante: { lag: 0.34, force: 3, step: 0.34, noise: 0.5, sight: 0.8, brake: 0, help: 0.6, every: 0.16 },
  comum: { lag: 0.24, force: 2, step: 0.2, noise: 0.28, sight: 0.95, brake: 0.6, help: 0.6, every: 0.1 },
  'sem ajuda': { lag: 0.22, force: 1.7, step: 0.15, noise: 0.2, sight: 1.0, brake: 0.9, help: 0, every: 0.08 },
};

/** devolve a função que mexe nos comandos do jogador, chamada antes de cada passo da corrida. `turn` muda os erros de uma corrida para outra. */
export function pessoa(race, help, w, turn = 0) {
  const { track, player: me } = race;
  const { spec } = me;
  const r = rng(track.route.seed * 31 + turn);
  const past = [];
  const p = {};
  let hand = 0;
  let wish = 0;
  let look = 0;
  let t = 0;
  return () => {
    past.push([me.x, me.z, me.yaw, me.s, me.d, me.speed, me.yawRate]);
    const seen = past[Math.max(0, past.length - 1 - Math.round(w.lag / STEP))];
    look -= STEP;
    if (look <= 0) {
      look = w.every;
      const [x, z, yaw0, s, d, u, spin] = seen;
      // o cérebro antecipa boa parte do giro que ainda não enxergou
      const yaw = yaw0 + spin * (w.lag + 0.12) * 0.85;
      const i = clamp(Math.round(s + 8 + u * w.sight), 0, track.n - 1);
      let goal = clamp(d * 0.5, -1.5, 1.5) + noise2(t * 0.35, turn * 9) * w.noise * 2.4;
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
    t += STEP;
  };
}
