/**
 * o progresso da história: em que etapa a pessoa está, com o que se corre, contra quem e o que cada vitória rende.
 * aqui só há conta. quem mostra é cronica.js, e a corrida é a mesma de sempre, com outra gente e outra meta.
 */
import { premiar } from './caixa.js';
import { CAPITULOS, ETAPAS, etapa } from './capitulos.js';
import { alivio, meta } from './missao.js';
import { TODOS, montar, rival } from './modelos.js';
import { LEVELS } from './race.js';
import { rivalDe } from './rivais.js';
import { aparencia, marca } from './visual.js';

/** quanto rende repetir uma etapa já vencida, e quanto vale a chave de um veículo que a pessoa já tem. */
const REPRISE = 0.25;
const TROCADO = 0.5;
/** quanto o rival alivia a cada degrau de quem vem tentando. */
const FOLGA = 0.1;

/** o carro do tempo em que ele ganhava tudo: o melhor da garagem, pintado de campeão. só aparece no começo. */
const CAMPEAO = {
  model: 'cometa', parts: [1, 1, 3, 3, 3],
  look: { paint: 'preto', art: 'corrida', badge: 'coroa', rim: 'fabrica', glow: 'nenhuma', aros: {}, kits: { carro: ['asa'] } },
};

const dezena = (v) => Math.round(v / 10) * 10;
const lugar = (id) => ETAPAS.findIndex((e) => e.id === id);

/** a cara de um dos cinco na pista, com o que é dele ou com outro veículo. */
export function cara(id, type, model) {
  const r = rivalDe(id);
  const d = { paint: r.paint, art: r.art, badge: r.badge, rim: 'fabrica', glow: 'nenhuma', aros: {}, kits: type === r.type ? { [type]: r.kit } : {} };
  return { ...aparencia(d, type, model), name: r.name.split(' ')[0].toUpperCase(), num: r.num, model, who: id };
}

export class Historia {
  constructor(guarda, caixa) {
    this.guarda = guarda;
    this.caixa = caixa;
  }

  /** quantas etapas já foram, contando o prólogo. */
  get at() {
    return this.guarda.data.historia.at;
  }

  /** a etapa de agora, ou nulo quando a história acabou. */
  get now() {
    return ETAPAS[this.at] ?? null;
  }

  get over() {
    return !this.now;
  }

  done(id) {
    const i = lugar(id);
    return i >= 0 && i < this.at;
  }

  /** em que pé está um capítulo: feito, agora ou fechado. antes do prólogo, todos fechados. */
  chapter(i) {
    const cap = this.now ? this.now.cap ?? -1 : CAPITULOS.length;
    return i < cap ? 'feito' : i === cap ? 'agora' : 'fechado';
  }

  /** com o que se corre: no primeiro capítulo, sempre o carro velho da oficina; depois, o que a pessoa escolheu na garagem. */
  ride(event) {
    if (event.kind === 'prologo') return montar(event.type, CAMPEAO.model, CAMPEAO.parts);
    return this.guarda.ride(event.type, event.cap === 0 ? 'pioneiro' : undefined);
  }

  /** a meta da etapa na dificuldade de agora, aliviada para quem vem tentando. o prólogo não tem. */
  goal(event) {
    const { level, historia } = this.guarda.data;
    return event.goal ? meta(event.goal, level, event === this.now ? historia.fails : 0) : null;
  }

  /** tudo o que a corrida precisa saber desta etapa. `looks` e `field` vazios = sem rival na pista. */
  mount(id) {
    const event = etapa(id);
    const { level, historia, name, num } = this.guarda.data;
    const ride = this.ride(event);
    const { share } = LEVELS[level];
    const ease = event === this.now ? alivio(historia.fails) * FOLGA : 0;
    const field = [];
    const looks = [];
    if (event.kind === 'duelo') {
      const r = rivalDe(event.goal.rival);
      const kind = rival(ride, share);
      field.push({ kind, skill: Math.max(0, event.skill[level] - ease), bias: 0.6 });
      looks.push(cara(r.id, event.type, r.model));
      (event.junto ?? []).forEach((q, i) => {
        field.push({ kind, skill: q.skill, bias: i ? 0.4 : -0.7 });
        looks.push(cara(q.id, event.type, q.model));
      });
    }
    const hero = event.kind === 'prologo' ? { ...aparencia(CAMPEAO.look, event.type, CAMPEAO.model), name: name.trim() || 'BRAVO', num: num || '1', model: CAMPEAO.model } : null;
    return { event, goal: this.goal(event), ride, field, looks, hero, from: event.larga ?? null, again: event !== this.now };
  }

  /** quanto a etapa rende agora. */
  prize(event) {
    const k = lugar(event.id) < this.guarda.data.historia.far ? REPRISE : 1;
    return premiar((event.prize ?? 0) * k, this.guarda.data.level);
  }

  /**
   * a etapa acabou. perdendo, só conta mais uma tentativa. vencendo, paga, abre a próxima e, no duelo, quem perdeu entrega a
   * chave: `key` = o modelo que agora é seu, ou `gift` = o valor dele para quem já tinha; `marks` = pintura, desenho e adesivo.
   */
  settle(event, won) {
    const { guarda, caixa } = this;
    const { historia, owned, models, items } = guarda.data;
    const current = event === this.now;
    if (!won) {
      if (current) guarda.set({ historia: { ...historia, fails: historia.fails + 1 } });
      return null;
    }
    const out = { prize: this.prize(event), key: null, gift: 0, marks: [], first: current, last: event === ETAPAS.at(-1) };
    const patch = {};
    if (event.kind === 'duelo') {
      const r = rivalDe(event.goal.rival);
      const { price } = TODOS.find((m) => m.id === r.model);
      out.marks = marca(r.id).filter((key) => !items.includes(key));
      if (out.marks.length) patch.items = [...items, ...out.marks];
      if (!guarda.owns(r.model)) {
        out.key = r.model;
        patch.owned = [...owned, r.model];
        // entra em uso se for melhor do que o que a pessoa tinha
        if (price > TODOS.find((m) => m.id === models[r.type]).price) patch.models = { ...models, [r.type]: r.model };
      } else if (current && this.at >= historia.far) out.gift = dezena(price * TROCADO);
    }
    if (current) {
      const at = this.at + 1;
      patch.historia = { at, fails: 0, far: Math.max(at, historia.far) };
    }
    guarda.set(patch);
    caixa.ganhar(out.prize + out.gift);
    return out;
  }

  /** volta ao começo. a garagem, o dinheiro e o que já foi ganho ficam. */
  restart() {
    this.guarda.set({ historia: { at: 0, fails: 0, far: this.guarda.data.historia.far } });
  }
}
