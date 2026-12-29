/**
 * pessoas de mentira jogando no celular: veem a pista com atraso, viram o volante em degraus e erram um pouco a mira.
 * quem está começando só desvia do obstáculo quando percebe e quase nunca freia; quem tem prática antecipa e freia antes.
 */
import { NIVEIS } from '../js/ajuda.js';
import { AJUDAS, lockAt } from '../js/physics.js';
import { STEP } from '../js/race.js';
import { clamp, damp, noise2, rng, wrapAngle } from '../js/util.js';

export const JEITOS = {
  // nivel = assistência escolhida; lag = atraso de reação; force = quanto exagera no volante (1 = exato); step = degrau do polegar
  iniciante: { nivel: 'completa', lag: 0.34, force: 3, step: 0.34, noise: 0.5, sight: 0.8, brake: 0, every: 0.16 },
  comum: { nivel: 'completa', lag: 0.24, force: 2, step: 0.2, noise: 0.28, sight: 0.95, brake: 0.6, every: 0.1 },
  leve: { nivel: 'leve', prat: true, lag: 0.2, force: 1.2, step: 0.12, noise: 0.18, sight: 0.45, every: 0.07 },
  desligada: { nivel: 'desligada', prat: true, lag: 0.18, force: 1.15, step: 0.1, noise: 0.12, sight: 0.42, every: 0.06 },
};

/** devolve a função que mexe nos comandos do jogador, chamada antes de cada passo da corrida. `turn` muda os erros de uma corrida para outra. */
export function pessoa(race, help, w, turn = 0) {
  race.player.help = AJUDAS[w.nivel];
  return w.prat ? pratica(race, help, w, turn) : novata(race, help, w, turn);
}

/** o meio do lado livre de um obstáculo que já dá para ver, ou nulo. */
function gapAhead(track, s, far) {
  let goal = null;
  for (const h of track.hazards) {
    if (h.lo === undefined || h.s < s - 3 || h.s - s > far) continue;
    if ((h.type === 'cai' || h.type === 'rola') && h.state === 'espera') continue;
    const edge = track.hw[Math.round(h.s)];
    const roomL = h.lo + edge;
    const roomR = edge - h.hi;
    goal = roomL > roomR ? -edge + roomL / 2 : edge - roomR / 2;
  }
  return goal;
}

/** na rua: o lugar mais perto por onde dá para passar sem encostar em ninguém do trânsito, ou nulo se não há o que desviar. */
function rua(race, s, d, u, far) {
  if (!race.traffic) return null;
  const me = race.player;
  const near = race.traffic.cars.filter((c) => !c.off && c.s > s - 4 && c.s - s < far && u - c.speed * c.side > 1);
  if (!near.some((c) => Math.abs(c.d - d) < me.body.r + c.body.r + 0.5)) return null;
  const edge = race.track.hw[clamp(Math.round(s + 10), 0, race.track.n - 1)] - 1;
  let best = null;
  for (let q = -edge; q <= edge; q += 0.5) {
    if (near.some((c) => Math.abs(c.d - q) < me.body.r + c.body.r + 0.5)) continue;
    // sair pela mão de quem vem no sentido contrário é a última escolha
    const cost = Math.abs(q - d) + (q < 0 ? 1.5 : 0);
    if (best === null || cost < best[0]) best = [cost, q];
  }
  return best && best[1];
}

/** volante que leva deste ponto até o alvo, sem limite. */
function toward(spec, x, z, yaw, p) {
  const a = wrapAngle(Math.atan2(p.x - x, p.z - z) - yaw);
  return Math.atan2(2 * (spec.front + spec.rear) * Math.sin(a), Math.max(4, Math.hypot(p.x - x, p.z - z)));
}

/** olha perto o bastante para não cortar a curva, conta com o próprio atraso e tira o pé antes de precisar. */
function pratica(race, help, w, turn) {
  const { track, player: me } = race;
  const { spec } = me;
  const { wheel, feet } = NIVEIS[w.nivel];
  const past = [];
  const p = {};
  const T = w.lag + 0.06;
  let hand = 0;
  let wish = 0;
  let look = 0;
  let over = 0;
  let t = 0;
  return () => {
    past.push([me.x, me.z, me.yaw, me.s, me.speed, me.yawRate, Math.atan2(me.vx, me.vz)]);
    if (past.length > 200) past.splice(0, 100);
    look -= STEP;
    if (look <= 0) {
      look = w.every;
      const [x0, z0, yaw0, s0, u, spin, dir] = past[Math.max(0, past.length - 1 - Math.round(w.lag / STEP))];
      const way = dir + spin * T * 0.5;
      const s = s0 + u * T;
      const goal = rua(race, s, me.d, u, 12 + u * 1.7) ?? gapAhead(track, s, 25 + u * 2) ?? (race.traffic ? clamp(me.d, 0.5, 4) : 0) + noise2(t * 0.35, turn * 9 + 3) * w.noise * 2;
      track.toWorld(clamp(Math.round(s + 5 + u * w.sight), 0, track.n - 1), goal, p);
      const delta = toward(spec, x0 + Math.sin(way) * u * T, z0 + Math.cos(way) * u * T, yaw0 + spin * T * 0.9, p);
      wish = Math.round(clamp((delta * w.force) / lockAt(spec, Math.abs(u)), -1, 1) / w.step) * w.step;
      over = u - help.safe[clamp(Math.round(s + u * 0.35), 0, track.n - 1)];
    }
    hand = damp(hand, wish, 16, STEP);
    const { gas, brake } = help.pedals(me, over > 0.5 ? 0 : 1, over > 1.5 ? 0.7 : 0, feet);
    me.input.steer = help.steer(me, hand, wheel);
    me.input.throttle = brake > 0 ? 0 : gas;
    me.input.brake = brake;
    t += STEP;
  };
}

function novata(race, help, w, turn) {
  const { track, player: me } = race;
  const { spec } = me;
  const { wheel, feet } = NIVEIS[w.nivel];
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
      // desvia do que fecha a pista só quando já dá para ver
      let goal = rua(race, s, d, u, 8 + u * (w.brake ? 1.5 : 1.1)) ?? gapAhead(track, s, 20 + u * 2.1) ?? clamp(d * 0.5, race.traffic ? 0 : -1.5, race.traffic ? 3 : 1.5) + noise2(t * 0.35, turn * 9) * w.noise * 2.4;
      for (const c of race.cars) {
        if (c !== me && c.s > s && c.s - s < 6 + u * 0.35 && Math.abs(c.d - d) < 2 && c.speed < u) goal = c.d + (c.d > 0 ? -2.5 : 2.5);
      }
      track.toWorld(i, goal, p);
      const lock = lockAt(spec, Math.abs(u));
      // quem joga também reage ao ver o carro abrindo para a beira
      wish = clamp((toward(spec, x, z, yaw, p) / lock) * w.force + (d - goal) * 0.045 * w.force + (r() - 0.5) * w.noise * 0.4, -1, 1);
      wish = Math.round(wish / w.step) * w.step;
    }
    hand = damp(hand, wish, 14, STEP);
    const k = clamp(Math.round(me.s + me.speed * 0.9), 0, track.n - 1);
    const hot = me.speed > help.safe[k] * 1.12;
    const { gas, brake } = help.pedals(me, 1, hot && w.brake ? w.brake : 0, feet);
    me.input.steer = help.steer(me, hand, wheel);
    me.input.throttle = brake > 0 ? 0 : gas;
    me.input.brake = brake;
    t += STEP;
  };
}
