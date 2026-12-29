/**
 * a meta de uma etapa da história: o que se pede, quanto já foi feito e se ainda dá tempo. aqui só há conta, quem mostra é o painel.
 *
 * lado = segundos de derrapagem, somando todas; borda e empina = segundos seguidos em duas rodas ou com a moto empinada;
 * salto = metros em um salto só; finos = raspões no trânsito, e acertar o público tira um; pontos = pontos de manobra;
 * chegar = chegar ao fim dentro do tempo, com poucas batidas ou os dois; vencer = chegar na frente do rival.
 */
import { mil } from './caixa.js';
import { rivalDe } from './rivais.js';
import { clamp } from './util.js';

/** depois de tantas tentativas perdidas a meta alivia, um tanto por vez e até um limite. */
const PACIENCIA = 2;
const ALIVIOS = 3;
/** encostar mais de leve do que isto (m/s) não conta como batida, e uma batida só não conta duas vezes. */
const LEVE = 2;
const FOLEGO = 0.9;

const um = (v) => v.toFixed(1).replace('.', ',');
const segundos = (v) => `${Number.isInteger(v) ? v : um(v)} segundos`;
export const relogio = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

/** quantas vezes a meta já aliviou. */
export const alivio = (fails) => clamp(fails - PACIENCIA + 1, 0, ALIVIOS);

/** os números desta tentativa: a meta da dificuldade escolhida, já com o alívio de quem vem tentando. */
export function meta(goal, level, fails = 0) {
  const k = alivio(fails);
  const out = { type: goal.type, eased: k > 0 };
  if (goal.rival) out.rival = goal.rival;
  if (goal.value) {
    const v = goal.value[level] * (1 - 0.12 * k);
    out.value = goal.type === 'finos' ? Math.max(1, goal.value[level] - k) : goal.type === 'pontos' ? Math.round(v / 50) * 50 : goal.type === 'salto' ? Math.round(v) : Math.round(v * 2) / 2;
  }
  if (goal.time) out.time = Math.round(goal.time[level] * (1 + 0.07 * k));
  if (goal.hits) out.hits = goal.hits[level] + k;
  return out;
}

/** a meta em uma frase, para a página, a conversa e a apresentação. */
export function frase(m) {
  const { type, value, time, hits } = m;
  if (type === 'lado') return `fique ${segundos(value)} de lado, somando todas as derrapagens`;
  if (type === 'borda') return `ande ${segundos(value)} seguidos em duas rodas`;
  if (type === 'empina') return `fique ${segundos(value)} seguidos com a moto empinada`;
  if (type === 'salto') return `voe mais de ${value} metros na mega rampa`;
  if (type === 'finos') return `tire ${value} ${value > 1 ? 'finos' : 'fino'} no trânsito`;
  if (type === 'pontos') return `faça ${mil(value)} pontos de manobra`;
  if (type === 'vencer') return `chegue na frente ${rivalDe(m.rival).de}`;
  const few = hits === undefined ? '' : `no máximo ${hits} batidas`;
  return time === undefined ? `chegue ao fim com ${few}` : `chegue em até ${relogio(time)}${few && `, com ${few}`}`;
}

/** quem corre esta etapa, para o painel: o nome curto da meta. */
const NOME = { lado: 'de lado', borda: 'em duas rodas', empina: 'empinando', salto: 'melhor salto', finos: 'finos', pontos: 'pontos' };

export class Missao {
  /** `goal` = o que `meta` devolveu. */
  constructor(goal) {
    this.goal = goal;
    /** quanto já foi feito, e quanto está sendo feito agora (o que ainda pode se perder). */
    this.value = 0;
    this.live = 0;
    this.hits = 0;
    this.calm = 0;
    this.up = null;
    /** vale = em andamento; feita; falhou. */
    this.state = 'vale';
    /** por que não deu, em uma frase. */
    this.why = '';
  }

  win() {
    if (this.state === 'vale') this.state = 'feita';
  }

  lose(why) {
    if (this.state !== 'vale') return;
    this.state = 'falhou';
    this.why = why;
  }

  /** uma vez por quadro, depois das manobras. */
  step(race, manobras, dt) {
    if (this.state !== 'vale' || race.state !== 'corrida') return;
    this.calm = Math.max(0, this.calm - dt);
    const { goal } = this;
    const { type } = goal;
    if (type === 'lado') this.count(manobras.spent.derrapagem ?? 0);
    else if (type === 'borda' || type === 'empina') {
      this.live = manobras.on[type === 'borda' ? 'edge' : 'wheelie']?.t ?? 0;
      this.count(Math.max(this.value, this.live));
    } else if (type === 'salto') this.fly(race);
    else if (type === 'pontos') {
      const v = manobras.view();
      this.live = v ? v.points * v.mult : 0;
      this.count(manobras.total);
    } else if (type === 'chegar' && goal.time !== undefined && race.clock > goal.time) this.lose('o tempo acabou');
  }

  count(value) {
    this.value = value;
    if (value >= this.goal.value) this.win();
  }

  /** mede cada voo, do ponto em que saiu do chão até onde pousou. passou da rampa sem chegar lá: não dá mais. */
  fly(race) {
    const me = race.player;
    if (me.airTime > 0) {
      this.up ??= { x: me.x, z: me.z };
      this.live = Math.hypot(me.x - this.up.x, me.z - this.up.z);
      return;
    }
    if (this.up) {
      this.count(Math.max(this.value, Math.hypot(me.x - this.up.x, me.z - this.up.z)));
      this.up = null;
      this.live = 0;
    }
    const { mega } = race.track;
    if (this.state === 'vale' && mega && me.s > mega.lip + 40) this.lose(this.value < 8 ? 'você não saiu do chão' : `o salto foi de ${Math.round(this.value)} metros`);
  }

  /** o que veio da corrida: raspão, batida, tombo e público. */
  happen(e, race) {
    const me = race.player;
    const { goal } = this;
    if (this.state !== 'vale' || race.state !== 'corrida') return;
    if (e.type === 'volta') this.up = null;
    if (goal.type === 'finos') {
      if (e.type === 'raspa' && e.what === 'transito') this.count(this.value + 1);
      else if (e.type === 'publico' && e.car === me) this.value = Math.max(0, this.value - 1);
      return;
    }
    if (goal.hits === undefined || this.calm > 0) return;
    const mine = e.car === me || e.other === me;
    if (!(e.type === 'tombo' && mine) && !(e.type === 'publico' && e.car === me) && !(e.type === 'bate' && mine && e.what !== 'muda' && e.power > LEVE)) return;
    this.calm = FOLEGO;
    this.hits++;
    if (this.hits > goal.hits) this.lose('bateu demais');
  }

  /** cruzou a linha. `points` = o total de manobra, com a última sequência já guardada. */
  finish(race, points) {
    const { goal } = this;
    if (this.state !== 'vale') return;
    if (goal.type === 'chegar') this.win();
    else if (goal.type === 'vencer') {
      const his = race.done[1];
      // empate até no milésimo é de quem joga, como na classificação
      if (his === null || his >= race.done[0]) this.win();
      else this.lose(`${rivalDe(goal.rival).name} chegou antes`);
    } else {
      if (goal.type === 'pontos') this.count(points);
      this.lose(this.short());
    }
  }

  /** quanto faltou. */
  short() {
    const { type, value } = this.goal;
    const left = value - this.value;
    if (type === 'pontos') return `faltaram ${mil(Math.max(10, left))} pontos`;
    if (type === 'finos') return left > 1 ? `faltaram ${left} finos` : 'faltou um fino';
    if (type === 'salto') return `o salto foi de ${Math.round(this.value)} metros`;
    return type === 'lado' ? `faltaram ${segundos(Math.max(0.1, left))}` : `o máximo foram ${segundos(this.value)}`;
  }

  /** quanto da meta já foi, de 0 a 1. */
  get part() {
    const { goal } = this;
    if (goal.value) return clamp(Math.max(this.value, this.live) / goal.value, 0, 1);
    return goal.hits ? clamp(this.hits / (goal.hits + 1), 0, 1) : 0;
  }

  /** o que o painel mostra: `name` = o que se conta, `now` e `of` = quanto e de quanto, `note` = um complemento, `part` = barra, `warn` = está por um fio. */
  view(race) {
    const { goal } = this;
    const { type, value, time, hits } = goal;
    const now = Math.max(this.value, this.live);
    if (type === 'vencer') {
      const him = race.cars[1];
      const gap = Math.round(him.s - race.player.s);
      const near = Math.abs(gap) < 4;
      return { name: rivalDe(goal.rival).name, now: race.state === 'largada' ? '' : near ? 'colado' : `${Math.abs(gap)} m`, note: near || race.state === 'largada' ? '' : gap > 0 ? 'na frente' : 'atrás', part: null, warn: gap > 25 };
    }
    if (type === 'chegar') {
      const left = time === undefined ? null : Math.max(0, time - Math.max(0, race.clock));
      const few = hits === undefined ? '' : `${this.hits} de ${hits} batidas`;
      if (left === null) return { name: 'batidas', now: String(this.hits), of: String(hits), part: this.part, warn: this.hits >= hits };
      return { name: 'tempo', now: `${Math.floor(left / 60)}:${um(left % 60).padStart(4, '0')}`, extra: few, part: left / time, warn: left < 12 || (hits !== undefined && this.hits >= hits) };
    }
    const show = type === 'pontos' ? mil : type === 'finos' ? String : type === 'salto' ? (v) => String(Math.round(v)) : um;
    const unit = { lado: ' s', borda: ' s', empina: ' s', salto: ' m' }[type] ?? '';
    return { name: NOME[type], now: show(now), of: `${type === 'pontos' ? mil(value) : String(value).replace('.', ',')}${unit}`, part: this.part, warn: false };
  }
}
