/**
 * o modo história na tela: a página dos capítulos, o cartão de cada etapa e a ordem das coisas, da conversa à corrida e de volta.
 * o que vale e o que falta quem sabe é historia.js; as falas estão em capitulos.js.
 */
import { dinheiro } from './caixa.js';
import { CAPITULOS, ETAPAS, PASSADO, etapa, etapasDe } from './capitulos.js';
import { frase, meta } from './missao.js';
import { TODOS, modelo } from './modelos.js';
import { medalha, retrato } from './retratos.js';
import { rivalDe } from './rivais.js';
import { findRoute } from './routes.js';
import { make, svg } from './svg.js';
import { VEICULOS } from './veiculos.js';
import { ITENS } from './visual.js';

/** o desenho de cada tipo de meta, em 24 por 24. */
const ICONE = {
  prologo: 'M5.5 21V4M5.5 5H18l-2.8 4L18 13H5.5',
  lado: 'M4 18c5 0 5-6 9-6h2M9.500 20.500c4 0 5-5 8.500-5M15 5l5 3.500-3 5.500-5-3.500z',
  borda: 'M4 20.500h16M8 17l9-10M8 17a2.200 2.200 0 1 1-3-3M17 7l3 3.500-9 7',
  empina: 'M4 20.500h16M11.500 16a3.500 3.500 0 1 1-7 0 3.500 3.500 0 0 1 7 0zM20.500 6.500a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM8 16l3.500-7 6-2.500M11.500 9L9 6.500',
  salto: 'M3 20h7.500l3-5M14.500 11.500c1.400-3.400 3.600-5 6.500-5M17.600 3.400L21 6.500l-3 3.400M3 15h3M3 10h5',
  finos: 'M4 7h7l3 2.500H4zM10 17h7l3 2.500H10zM3 13h18M17 11l3 2-3 2',
  pontos: 'M12 3.400l2.600 5.500 6 .8-4.400 4.200 1.100 6L12 17l-5.300 2.900 1.100-6-4.400-4.200 6-.8z',
  chegar: 'M20 13.500a8 8 0 1 1-16 0 8 8 0 0 1 16 0zM12 9v4.500l3 2M9.500 2.500h5M12 2.500v3',
  chave: 'M11.600 12.400L4 20M6.600 17.400l2.600 2.600M9 15l2 2M19.500 8.500a4.500 4.500 0 1 1-9 0 4.500 4.500 0 0 1 9 0z',
};

function icone(id) {
  const el = svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' });
  svg('path', { d: ICONE[id] }, el);
  return el;
}

const nomeDe = (id) => rivalDe(id).name.split(' ')[0];

export class Cronica {
  /**
   * `act` = o que muda no jogo: cast (põe a etapa na pista), travel (leva ao percurso), page (abre uma página), talk (abre ou
   * fecha a conversa por cima do jogo), race (larga), quit (sai da corrida), breu (escurece a tela), tap (o som do toque).
   */
  constructor($, { guarda, historia, conversa }, act) {
    this.$ = $;
    this.guarda = guarda;
    this.historia = historia;
    this.conversa = conversa;
    this.act = act;
    this.event = null;
    /** cada cena que começa cancela a que estava no meio. */
    this.turn = 0;
    /** o que já foi dito a quem perdeu, para não repetir a cada tentativa. */
    this.told = new Set();
    $('[data-pagina="historia"]').addEventListener('click', (e) => {
      const b = e.target.closest('[data-etapa]');
      if (!b) return;
      act.tap();
      this.open(b.dataset.etapa);
    });
  }

  // ------------------------------------------------------------------ página

  render() {
    const { $, historia } = this;
    const { at, over } = historia;
    this.calm();
    $('#historia-abre').hidden = at > 0;
    $('#historia-fim').hidden = !over;
    if (!$('#historia-abre svg.retrato')) $('#historia-abre').prepend(retrato('bravo', { antes: true, mood: 'riso' }));
    if (over && !$('#historia-gente').childElementCount) $('#historia-gente').append(...['zefa', ...CAPITULOS.map((c) => c.rival)].map((id) => medalha(id)));
    $('#historia-zerar').hidden = !at;
    $('#capitulos').replaceChildren(...CAPITULOS.map((c, i) => this.chapter(c, i)));
    $('#historia-vai').textContent = over ? 'rever o final' : at ? 'continuar' : 'começar a história';
    // só o prólogo já passou, e ele pode ser visto de novo
    $('#historia-acidente').hidden = !at;
  }

  /** o que a capa do jogo diz da história. */
  line() {
    const { now, at, over } = this.historia;
    if (over) return 'terminada';
    return at ? `capítulo ${now.cap + 1}, ${CAPITULOS[now.cap].name}` : 'cinco títulos, um acidente e tudo do zero';
  }

  /** um capítulo na lista: fechado, em andamento com as etapas à vista ou vencido, com a história de quem perdeu. */
  chapter(c, i) {
    const state = this.historia.chapter(i);
    const shut = state === 'fechado';
    const li = make('li', state);
    const head = make(shut ? 'div' : 'summary', 'capitulo-topo');
    const text = make('span', 'capitulo-texto');
    text.append(make('small', '', `capítulo ${i + 1}, ${VEICULOS[c.type].by}`), make('strong', '', c.name), make('span', '', state === 'feito' ? `${nomeDe(c.rival)} entregou a chave` : c.line));
    head.append(medalha(c.rival, { vulto: shut }), text);
    if (shut) {
      head.append(make('span', 'so-leitor', 'ainda fechado'));
      li.append(head);
      return li;
    }
    const box = make('details');
    box.open = state === 'agora';
    box.append(head);
    if (state === 'feito') box.append(make('p', 'passado', PASSADO[c.rival]));
    const list = make('ol', 'missoes');
    list.append(...etapasDe(i).map((e, k) => this.row(e, k)));
    box.append(list);
    li.append(box);
    return li;
  }

  row(e, k) {
    const { historia, guarda } = this;
    const done = historia.done(e.id);
    const now = e === historia.now;
    const li = make('li', done ? 'feita' : now ? 'agora' : '');
    if (now) li.setAttribute('aria-current', 'step');
    const mark = make('span', 'vez');
    if (done) mark.append(svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }));
    if (done) svg('path', { d: 'M5 12.500l4.500 4.500L19 7.500' }, mark.firstChild);
    else mark.textContent = String(k + 1);
    const text = make('span', 'etapa-texto');
    text.append(make('strong', '', e.name), make('span', '', frase(historia.goal(e) ?? meta(e.goal, guarda.data.level))));
    li.append(mark, text);
    if (done) {
      const b = Object.assign(make('button', 'secundario', 'repetir'), { type: 'button' });
      b.dataset.etapa = e.id;
      b.setAttribute('aria-label', `repetir ${e.name}`);
      li.append(b);
    }
    return li;
  }

  /** o botão grande da página: a etapa da vez ou, com tudo vencido, o final outra vez. */
  go() {
    if (this.historia.over) this.finale();
    else this.open(this.historia.now.id);
  }

  /** voltar ao começo pede um segundo toque. */
  reset() {
    const b = this.$('#historia-zerar');
    if (b.hasAttribute('data-certeza')) {
      this.historia.restart();
      this.told.clear();
      this.render();
      b.closest('.rolagem').scrollTo(0, 0);
      return;
    }
    b.setAttribute('data-certeza', '');
    b.textContent = 'voltar ao acidente? toque de novo';
    this.sure = setTimeout(() => this.calm(), 4000);
  }

  calm() {
    clearTimeout(this.sure);
    const b = this.$('#historia-zerar');
    b.removeAttribute('data-certeza');
    b.textContent = 'recomeçar a história';
  }

  // ------------------------------------------------------------------ da conversa à corrida

  /** começa uma cena nova. devolve uma função que diz se ela ainda vale. */
  scene() {
    const mine = ++this.turn;
    return () => mine === this.turn;
  }

  /** a pessoa saiu da história: nada do que estava no meio continua. */
  stop() {
    this.turn++;
    if (this.conversa.open) this.act.talk(false);
    this.act.breu(0);
  }

  names() {
    return { name: this.guarda.data.name };
  }

  /** abre uma etapa: o cenário vai sendo montado enquanto as pessoas conversam. */
  async open(id, dark = false) {
    const live = this.scene();
    const { historia, conversa, act } = this;
    const event = etapa(id);
    const first = event === historia.now;
    this.event = event;
    act.cast(historia.mount(id));
    act.travel(event);
    if (first) {
      act.talk(true);
      const chapter = CAPITULOS[event.cap];
      if (chapter && etapasDe(event.cap)[0] === event) {
        act.breu(1);
        if (!(await conversa.title(`capítulo ${event.cap + 1}`, chapter.name, chapter.line)) || !live()) return;
      }
      act.breu(0);
      if (!(await conversa.say(event.antes, { ...this.names(), young: event.kind === 'prologo' })) || !live()) return;
    } else if (dark) act.breu(0);
    act.talk(false);
    act.page('missao');
  }

  /** o cartão antes de largar: o que fazer, com o quê e quanto vale. também atualiza quando a dificuldade ou o veículo mudam. */
  card() {
    const { $, event, historia } = this;
    if (!event) return;
    const story = historia.mount(event.id);
    this.act.cast(story);
    const { goal, ride } = story;
    const { route } = findRoute(event.map, event.route);
    const duel = event.kind === 'duelo';
    $('#missao-nome').textContent = event.name;
    $('#missao-icone').replaceChildren(duel ? medalha(event.goal.rival) : icone(goal ? goal.type : 'prologo'));
    $('#missao-meta').textContent = goal ? frase(goal) : 'leve o carro até o fim da última etapa';
    $('#missao-dica').textContent = event.dica ?? (duel ? `${rivalDe(event.goal.rival).name}, número ${rivalDe(event.goal.rival).num}` : 'cinco títulos seguidos. só falta este.');
    $('#missao-alivio').hidden = !goal?.eased;
    const facts = [['percurso', `${route.name}, ${route.when}`], ['você corre', event.kind === 'prologo' ? 'com o carro de campeão' : `com ${VEICULOS[event.type].from.slice(1, 2)} ${VEICULOS[event.type].name} ${modelo(event.type, ride.model).name}`]];
    if (event.prize) {
      const { model, o } = duel ? rivalDe(event.goal.rival) : {};
      const key = duel && !this.guarda.owns(model) ? ` e a chave d${o} ${TODOS.find((m) => m.id === model).name}` : '';
      facts.push(['vale', dinheiro(historia.prize(event)) + key]);
    }
    $('#missao-fatos').replaceChildren(...facts.map(([k, v]) => {
      const row = make('div');
      row.append(make('dt', '', k), make('dd', '', v));
      return row;
    }));
    for (const el of $('[data-pagina="missao"]').querySelectorAll('[data-corre]')) el.hidden = event.kind === 'prologo';
  }

  /** a dificuldade mudou: a meta e o prêmio são outros. */
  pace(page) {
    if (page === 'historia') this.render();
    else if (page === 'missao') this.card();
  }

  /** larga a etapa do cartão. `intro` = com a apresentação, só da primeira vez. */
  run(intro = false) {
    const { event, historia, act } = this;
    act.cast(historia.mount(event.id));
    act.race(intro && event === historia.now);
  }

  // ------------------------------------------------------------------ depois da corrida

  /** a etapa acabou: a conversa de quem ganhou ou de quem perdeu e, depois, a folha do resultado. */
  async after(r) {
    const live = this.scene();
    const { conversa, act } = this;
    const { event, again } = r.story;
    const talk = r.won ? event.depois : event.perdeu;
    const known = again || (!r.won && this.told.has(event.id));
    if (talk && !known) {
      if (!r.won) this.told.add(event.id);
      act.talk(true);
      if (!(await conversa.say(talk, this.names())) || !live()) return;
      if (r.reward?.last && !(await this.ending(live))) return;
      act.talk(false);
    }
    this.last = r;
    act.page('fim');
    this.result(r);
  }

  /** a última conversa, com todo mundo, e o fim escrito no escuro. */
  async ending(live) {
    const { conversa } = this;
    return (await conversa.say(etapa('caio').final, this.names())) && live() && (await conversa.title('fim', 'de volta', 'cinco chaves, uma equipe e o rádio ligado')) && live();
  }

  async finale() {
    const live = this.scene();
    this.act.talk(true);
    await this.ending(live);
    if (live()) {
      this.act.talk(false);
      this.act.page('historia');
    }
  }

  /** o carro parou de rodas para cima e a tela já está preta. daqui a história pula um ano. */
  async wreck(again) {
    const live = this.scene();
    const { historia, conversa, act } = this;
    const event = etapa('acidente');
    if (!again) historia.settle(event, true);
    act.quit();
    if (again) {
      act.breu(0);
      act.page('historia');
      return;
    }
    // o próximo percurso já vai sendo montado por trás do escuro
    act.cast(historia.mount(historia.now.id));
    act.travel(historia.now);
    act.talk(true);
    if (!(await conversa.say(event.escuro, { ...this.names(), black: true })) || !live()) return;
    this.open(historia.now.id, true);
  }

  /** a folha do resultado: deu ou não deu, o que rendeu e para onde ir. */
  result(r) {
    const { $, historia } = this;
    const { event } = r.story;
    const duel = event.kind === 'duelo';
    const { reward } = r;
    $('#fim-lugar').textContent = r.won ? (duel ? 'vitória!' : 'missão feita!') : 'não deu desta vez';
    $('#fim-taca').replaceChildren(duel ? medalha(event.goal.rival) : icone(event.goal.type));
    $('#fim-nota').textContent = r.won ? '' : r.why;
    $('#fim-onde').textContent = `${event.name}, ${r.route.name}`;
    const key = $('#fim-chave');
    key.hidden = !reward?.key && !reward?.gift && !reward?.marks.length;
    if (!key.hidden) {
      const { model, de, o } = rivalDe(event.goal.rival);
      const it = `${o} ${TODOS.find((m) => m.id === model).name}`;
      const lines = [];
      if (reward.key) lines.push(make('strong', '', `${it} agora é ${o === 'a' ? 'sua' : 'seu'}`));
      else if (reward.gift) lines.push(make('strong', '', `você já tinha ${it}: valeu ${dinheiro(reward.gift)}`));
      if (reward.marks.length) lines.push(make('span', 'frase', `na garagem, aba visual: ${reward.marks.map((k) => this.mark(k)).join(', ')} ${de}`));
      const text = make('div');
      text.append(...lines);
      key.replaceChildren(icone('chave'), text);
    }
    const { now } = historia;
    const go = $('#historia-segue');
    go.textContent = !r.won ? 'tentar de novo' : now ? (r.story.again ? 'voltar à história' : 'continuar') : 'ver a história';
    go.dataset.faz = r.won ? 'seguir' : 'restart';
    $('#historia-repete').textContent = r.won ? 'correr de novo' : 'garagem';
    $('#historia-repete').dataset.faz = r.won ? 'restart' : 'oficina';
  }

  /** o que cada marca ganha é: "a cor geada", "o desenho calçadão", "o adesivo floco". */
  mark(key) {
    const { part, name } = ITENS.get(key);
    return `${part === 'cor' ? 'a' : 'o'} ${part} ${name}`;
  }

  /** o botão grande do resultado: a próxima etapa ou, se foi uma repetição, a página. */
  follow() {
    const { again } = this.last.story;
    this.act.quit();
    if (again || this.historia.over) this.act.page('historia');
    else this.open(this.historia.now.id);
  }
}
