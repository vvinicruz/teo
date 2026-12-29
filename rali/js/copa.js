/** a página do campeonato: as escolhas antes da primeira etapa, a classificação entre uma e outra e o pódio no fim. */
import { dinheiro } from './caixa.js';
import { PONTOS, premios, somar } from './campeonato.js';
import { RIVAL_PAINTS } from './gfx/garage.js';
import { LEVELS } from './race.js';
import { MAPS } from './routes.js';
import { copa as desenho, taca } from './selos.js';
import { make } from './svg.js';
import { VEICULOS } from './veiculos.js';
import { cor } from './visual.js';

const LUGAR = ['campeão', 'vice-campeão', 'terceiro lugar', 'quarto lugar'];
/** "da serra gelada", "da mata fechada", "da chapada", "do rio de janeiro". */
const DE = (map) => `${map.id === 'rio' ? 'do' : 'da'} ${map.name}`;

export class PaginaCopa {
  /** `act` = o que muda no jogo: tap, travel (levar para o percurso da etapa), vehicle (trocar de veículo), stage (largar). */
  constructor($, guarda, copa, act) {
    this.$ = $;
    this.guarda = guarda;
    this.copa = copa;
    this.act = act;
    this.map = MAPS[0];
    const tabs = $('#copa-mapas');
    for (const m of MAPS) {
      const l = make('label');
      const i = Object.assign(make('input'), { type: 'radio', name: 'copa-mapa', value: m.id });
      i.addEventListener('change', () => {
        act.tap();
        this.open(m);
      });
      l.append(i, make('span', '', m.name));
      tabs.append(l);
    }
  }

  /** ao entrar na página: o mapa de agora, se já tem etapa corrida; senão, um campeonato que ficou pela metade. `stay` = só foi até a garagem. */
  show(stay = false) {
    const here = MAPS.find((m) => m.id === this.guarda.data.map);
    this.open(stay || this.copa.stage(here.id) ? here : MAPS.find((m) => this.copa.running(m.id)) ?? here);
  }

  /** abre o campeonato de um mapa e já vai buscando o percurso da próxima etapa. */
  open(map) {
    const { copa, guarda, act } = this;
    const { data } = guarda;
    this.map = map;
    const type = copa.running(map.id) ? copa.of(map.id).now.type : data.vehicle;
    const route = (copa.next(map.id) ?? map.routes.at(-1)).id;
    const [far, other] = [data.map !== map.id || data.route !== route, data.vehicle !== type];
    guarda.set({ map: map.id, route, vehicle: type });
    if (far) act.travel();
    if (other) act.vehicle();
    this.render();
    this.$('[data-pagina="campeonato"] .rolagem').scrollTop = 0;
  }

  /** o botão grande: larga a etapa ou, com tudo corrido, abre um campeonato novo. */
  go() {
    if (this.copa.next(this.map.id)) this.act.stage();
    else this.clear();
  }

  /** apagar os pontos pede um segundo toque. */
  reset() {
    const b = this.$('#copa-zerar');
    if (b.hasAttribute('data-certeza')) {
      this.clear();
      return;
    }
    b.setAttribute('data-certeza', '');
    b.textContent = 'apagar os pontos e recomeçar? toque de novo';
    this.sure = setTimeout(() => this.calm(), 4000);
  }

  calm() {
    clearTimeout(this.sure);
    const b = this.$('#copa-zerar');
    b.removeAttribute('data-certeza');
    b.textContent = 'recomeçar do zero';
  }

  clear() {
    this.copa.clear(this.map.id);
    this.open(this.map);
  }

  // ------------------------------------------------------------------ desenho

  render() {
    const { $, map, copa } = this;
    const n = copa.stage(map.id);
    const next = copa.next(map.id);
    const total = map.routes.length;
    this.calm();
    $('.copa-topo').toggleAttribute('data-final', !next);
    for (const i of $('#copa-mapas').querySelectorAll('input')) i.checked = i.value === map.id;
    for (const [sel, on] of [['#copa-antes', !n], ['#copa-tabela', n], ['#copa-ajuda', next], ['#copa-zerar', n && next]]) $(sel).hidden = !on;
    if (!n) this.before();
    else {
      this.standing(!next);
      if (next) this.between(n, total, next);
      else this.podium();
    }
    this.stages(n, !next);
    this.label(!next ? 'disputar de novo' : n ? `largar etapa ${n + 1}` : 'começar');
  }

  top(drawing, title, line) {
    this.$('#copa-taca').replaceChildren(...(drawing ? [drawing] : []));
    this.$('#copa-titulo').textContent = title;
    this.$('#copa-frase').textContent = line;
  }

  before() {
    const { best } = this.copa.of(this.map.id);
    const p = PONTOS;
    this.top(desenho(best), best ? `seu melhor: ${LUGAR[best - 1]}` : `campeonato ${DE(this.map)}`,
      `${this.map.routes.length} etapas seguidas contra os mesmos rivais. a chegada vale ${p[0]}, ${p[1]}, ${p[2]} ou ${p[3]} pontos.`);
    this.prizes();
  }

  prizes() {
    const [a, b, c] = premios(this.guarda.data.level).map(dinheiro);
    this.$('#copa-premios').textContent = `campeão ${a}, vice ${b}, terceiro ${c}`;
  }

  between(n, total, next) {
    const { type, level } = this.copa.of(this.map.id).now;
    this.top(null, `etapa ${n + 1} de ${total}: ${next.name}`, `${VEICULOS[type].by}, dificuldade: ${LEVELS[level].name}`);
  }

  podium() {
    const { level, runs } = this.copa.of(this.map.id).now;
    const place = somar(runs).findIndex((r) => r.i === 0) + 1;
    const prize = premios(level)[place - 1];
    this.top(desenho(place), `${LUGAR[place - 1]} ${DE(this.map)}`, prize ? `o prêmio de ${dinheiro(prize)} já está na sua conta` : 'desta vez o pódio escapou. a revanche é só começar de novo');
  }

  standing(over) {
    const { name, paint } = this.guarda.data;
    const own = cor(paint);
    const rows = somar(this.copa.of(this.map.id).now.runs);
    const mine = rows.find((r) => r.i === 0).points;
    const tied = rows.filter((r) => r.points === mine).length > 1;
    this.$('#copa-tabela caption').textContent = tied ? 'no empate, vale a última etapa' : over ? 'classificação final' : 'classificação';
    this.$('#copa-tabela tbody').replaceChildren(...rows.map((r, k) => {
      const tr = make('tr', r.i === 0 ? 'voce' : '');
      const who = make('td', 'quem');
      const dot = make('i');
      const face = r.i === 0 ? { name: name.toLowerCase(), a: own.a } : RIVAL_PAINTS[r.i - 1];
      dot.style.background = face.a;
      who.append(dot, make('span', '', face.name));
      tr.append(make('th', '', `${k + 1}º`), who, make('td', 'ganhou', `+${r.gain}`), make('td', 'soma', String(r.points)));
      tr.firstChild.scope = 'row';
      return tr;
    }));
  }

  /** a lista das etapas, com o que você fez nas que já correu. */
  stages(n, over) {
    const runs = this.copa.of(this.map.id).now?.runs ?? [];
    this.$('#etapas').replaceChildren(...this.map.routes.map((r, k) => {
      const li = make('li', k === n && !over ? 'agora' : '');
      if (k === n && !over) li.setAttribute('aria-current', 'step');
      const place = runs[k] ? runs[k].indexOf(0) + 1 : null;
      const mark = make('span', 'vez');
      mark.append(place && place < 4 ? taca(place) : String(place ? '4º' : k + 1));
      const text = make('span', 'etapa-texto');
      text.append(make('strong', '', r.name), make('span', '', place ? `${place}º lugar, ${PONTOS[place - 1]} pontos` : r.when));
      li.append(mark, text);
      return li;
    }));
  }

  /** o nome do botão grande, que some enquanto ele mostra o carregamento. */
  label(text) {
    const b = this.$('#largar-etapa');
    b.dataset.nome = text;
    if (!b.hasAttribute('data-esperando')) b.querySelector('span').textContent = text;
  }
}
