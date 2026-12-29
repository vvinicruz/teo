/**
 * campeonato: os percursos de um mapa em sequência, sempre contra os mesmos três rivais. aqui só há conta, quem mostra é a página.
 *
 * de cada etapa fica guardada a ordem de chegada dos quatro (0 = você). pontos, classificação e etapa atual saem daí, então dá
 * para parar entre uma etapa e outra e continuar outro dia.
 */
import { premiar } from './caixa.js';
import { MAPS } from './routes.js';
import { VEICULOS } from './veiculos.js';

/** pontos de cada chegada, do primeiro ao quarto. */
export const PONTOS = [10, 7, 5, 3];
/** prêmio do campeão, do vice e do terceiro na dificuldade média. */
const PREMIO = [2500, 1500, 800];
const QUATRO = [0, 1, 2, 3];

const etapas = (map) => MAPS.find((m) => m.id === map).routes;

/** o prêmio de cada lugar do pódio naquela dificuldade. */
export const premios = (level) => PREMIO.map((v) => premiar(v, level));

/** classificação depois das etapas `runs`. quem soma mais fica na frente e, no empate, quem foi melhor na última. */
export function somar(runs) {
  const last = runs.at(-1);
  return QUATRO.map((i) => ({
    i, points: runs.reduce((sum, run) => sum + PONTOS[run.indexOf(i)], 0), gain: last ? PONTOS[last.indexOf(i)] : 0,
  })).sort((a, b) => b.points - a.points || b.gain - a.gain || a.i - b.i);
}

/** lê o que estava guardado de um mapa, sem confiar nele. `best` = melhor final até hoje; `now` = o que está em andamento. */
export function lerCopa(raw, map) {
  const out = { best: [1, 2, 3, 4].includes(raw?.best) ? raw.best : null, now: null };
  const { type, level, runs } = raw?.now ?? {};
  const order = (run) => Array.isArray(run) && run.length === 4 && QUATRO.every((i) => run.includes(i));
  if (Object.hasOwn(VEICULOS, type ?? '') && [0, 1, 2].includes(level) && Array.isArray(runs) && runs.length <= etapas(map).length && runs.every(order)) {
    out.now = { type, level, runs: runs.map((run) => [...run]) };
  }
  return out;
}

export class Campeonato {
  constructor(guarda) {
    this.guarda = guarda;
  }

  of(map) {
    return this.guarda.data.copas[map];
  }

  put(map, patch) {
    const { copas } = this.guarda.data;
    this.guarda.set({ copas: { ...copas, [map]: { ...copas[map], ...patch } } });
  }

  /** quantas etapas já foram corridas. */
  stage(map) {
    return this.of(map).now?.runs.length ?? 0;
  }

  /** o percurso da próxima etapa, ou nulo quando já correu todas. */
  next(map) {
    return etapas(map)[this.stage(map)] ?? null;
  }

  /** começou e ainda não acabou. */
  running(map) {
    return this.stage(map) > 0 && !!this.next(map);
  }

  /** começa do zero, com o veículo e a dificuldade escolhidos agora: os dois valem até a última etapa. */
  open(map) {
    const { vehicle, level } = this.guarda.data;
    this.put(map, { now: { type: vehicle, level, runs: [] } });
  }

  clear(map) {
    this.put(map, { now: null });
  }

  /** anota a ordem de chegada de uma etapa. devolve quanto ela valeu e, na última, como o campeonato acabou. */
  score(map, order) {
    const { now, best } = this.of(map);
    const runs = [...now.runs, order];
    const total = etapas(map).length;
    const done = runs.length === total;
    const place = somar(runs).findIndex((r) => r.i === 0) + 1;
    this.put(map, { now: { ...now, runs }, best: done ? Math.min(best ?? 4, place) : best });
    return { stage: runs.length, total, points: PONTOS[order.indexOf(0)], done, place, prize: done ? premios(now.level)[place - 1] ?? 0 : 0 };
  }
}
