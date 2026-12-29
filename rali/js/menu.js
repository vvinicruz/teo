/** as páginas do caderno: capa, história, escolha do percurso, campeonato, troféus, garagem, ajustes, técnicas, pausa e resultado. */
import { NIVEIS } from './ajuda.js';
import { dinheiro, mil } from './caixa.js';
import { PONTOS } from './campeonato.js';
import { CONQUISTAS, PERCURSOS, cups, titles } from './conquistas.js';
import { PaginaCopa } from './copa.js';
import { Garagem } from './garagem.js';
import { clock } from './guarda.js';
import { MANOBRAS } from './manobras.js';
import { modelo } from './modelos.js';
import { fitRoute } from './painel.js';
import { LEVELS } from './race.js';
import { HAZARDS, MAPS, findRoute } from './routes.js';
import { PERFIL, TACA, copa as trofeu, selo, taca } from './selos.js';
import { make, svg } from './svg.js';
import { TECNICAS, lineOf } from './tecnicas.js';
import { FROTA, VEICULOS } from './veiculos.js';

const km = (m) => `${(m / 1000).toFixed(1).replace('.', ',')} km`;
const ORDINAL = ['1º', '2º', '3º', '4º'];
/** resumo dos obstáculos do percurso, sem repetir. */
function hazardsOf(route) {
  const seen = new Map();
  for (const m of fitRoute(route, 50, 5).marks) seen.set(m.type, (seen.get(m.type) ?? 0) + 1);
  return [...seen].map(([type, n]) => ({ label: HAZARDS[type].label, n, block: HAZARDS[type].block }));
}

/** páginas que abrem por cima de outra e voltam para ela. */
const FOLHAS = ['historia', 'missao', 'percursos', 'campeonato', 'trofeus', 'garagem', 'manobras', 'ajustes', 'tecnicas'];
/** quem abre sem ter vindo da página de antes também sabe para onde voltar. */
const DE = { missao: ['inicio', 'historia'] };

export class Menu {
  /**
   * `act` = o que cada botão faz: pick, start, stage, view, change, vehicle, look, buy, tune, dress, levar, resume, restart, valer,
   * copa, quit, home, film, toggle, all e, da história, historiar, recomecar, correr, seguir, oficina e pular.
   */
  constructor(root, guarda, caixa, copa, act) {
    this.root = root;
    this.guarda = guarda;
    this.caixa = caixa;
    this.copa = copa;
    this.act = act;
    /** o modo história, de cronica.js. chega depois, porque também precisa destas páginas. */
    this.cronica = null;
    this.page = 'inicio';
    /** por onde a pessoa veio, para o voltar. */
    this.trail = [];
    this.$ = (sel) => root.querySelector(sel);
    this.garagem = new Garagem(this.$, guarda, caixa, {
      tap: act.tap, dress: act.dress, look: act.look,
      scene: (name) => this.page === 'garagem' && act.scene(name),
      levar: () => {
        act.levar();
        this.dress();
      },
      buy: (id) => {
        act.buy(id);
        this.dress();
      },
      tune: (id, full) => {
        act.tune(id, full);
        this.dress();
      },
    });
    this.torneio = new PaginaCopa(this.$, guarda, copa, {
      tap: act.tap, stage: act.stage, travel: act.pick,
      vehicle: () => {
        this.dress();
        act.vehicle();
      },
    });
    this.fleet();
    this.levels();
    this.home();
    this.helps();
    this.settings();
    this.techs();
    root.addEventListener('click', (e) => {
      const b = e.target.closest('[data-faz]');
      if (!b || b.disabled) return;
      act.tap();
      this.command(b.dataset.faz);
    });
  }

  command(name) {
    if (name === 'voltar' || name === 'fechar') this.leave();
    else if (name === 'comprar') this.garagem.buy();
    else if (name === 'etapa') this.torneio.go();
    else if (name === 'zerar') this.torneio.reset();
    else if (FOLHAS.includes(name)) {
      const trail = [...this.trail, this.page];
      this.go(name);
      this.trail = trail;
    } else this.act[name]?.();
  }

  /** o voltar: para a página de antes ou, na pausa, no resultado e no erro, para fora da corrida. */
  leave() {
    if (!FOLHAS.includes(this.page)) {
      if (this.page !== 'inicio') this.act.home();
      return;
    }
    const { trail } = this;
    this.go(trail.pop() ?? 'inicio');
    this.trail = trail;
  }

  /** abre uma página. o foco vai para o título, para o leitor de tela acompanhar. */
  go(page, quiet = false) {
    const from = this.page;
    this.page = page;
    this.since = performance.now();
    this.trail = [...(DE[page] ?? [])];
    this.root.hidden = page === null;
    for (const v of this.root.querySelectorAll('[data-pagina]')) v.hidden = v.dataset.pagina !== page;
    this.root.dataset.aberta = page ?? '';
    if (page === 'tecnicas') this.refreshTechs();
    if (page === 'percursos') this.refresh();
    if (page === 'campeonato') this.torneio.show(from === 'garagem');
    if (page === 'historia') this.cronica.render();
    if (page === 'missao') this.cronica.card();
    if (page === 'inicio') this.cover();
    if (page === 'trofeus') this.trophies();
    if (page === 'manobras') this.tricks();
    if (page === 'garagem') this.garagem.show('veiculos');
    if (page) {
      const body = this.root.querySelector(`[data-pagina="${page}"]`);
      body.querySelector('.rolagem')?.scrollTo(0, 0);
      if (page === 'percursos') this.reveal(false);
      // a etapa da vez, que pode estar lá embaixo
      const now = page === 'historia' && this.$('.missoes .agora');
      if (now) this.reveal(true, now);
      if (!quiet) body.querySelector('[data-foco]')?.focus({ preventScroll: true });
    }
    this.act.view(page);
  }

  // ------------------------------------------------------------------ veículo

  /** a escolha aparece antes de correr e na garagem, sempre com a mesma resposta. */
  fleet() {
    for (const box of this.root.querySelectorAll('[data-frota]')) {
      for (const v of FROTA) {
        const l = make('label');
        const i = Object.assign(make('input'), { type: 'radio', name: `veiculo-${box.dataset.frota}`, value: v.id });
        i.addEventListener('change', () => {
          this.act.tap();
          this.guarda.set({ vehicle: v.id });
          this.dress();
          this.refresh();
          this.garagem.show();
          this.act.vehicle();
        });
        const face = make('span');
        const draw = svg('svg', { viewBox: '0 0 40 23', 'aria-hidden': 'true' }, face);
        const [d, ...wheels] = PERFIL[v.id];
        svg('path', { d }, draw);
        for (const [cx, cy, r] of wheels) svg('circle', { cx, cy, r }, draw);
        face.append(v.name);
        l.append(i, face);
        box.append(l);
      }
    }
    this.dress();
  }

  get kind() {
    return VEICULOS[this.guarda.data.vehicle];
  }

  /** textos que mudam com o veículo, em qualquer lugar da página: data-veiculo diz qual deles entra ali. */
  dress() {
    const { kind } = this;
    document.body.dataset.tipo = kind.id;
    for (const i of this.root.querySelectorAll('[data-frota] input')) i.checked = i.value === kind.id;
    for (const el of document.querySelectorAll('[data-veiculo]')) {
      const text = kind[el.dataset.veiculo];
      el.textContent = 'quebra' in el.dataset ? text.replace(' ', '\n') : text;
    }
    this.$('#capa-garagem').textContent = modelo(kind.id, this.guarda.data.models[kind.id]).name;
    for (const el of this.root.querySelectorAll('[data-saldo]')) el.textContent = dinheiro(this.caixa.saldo);
  }

  // ------------------------------------------------------------------ capa

  cover() {
    const n = cups(this.guarda);
    this.$('#capa-tacas').textContent = `${n} de ${PERCURSOS.length} taças`;
    const now = [...MAPS].sort((a, b) => (b.id === this.guarda.data.map) - (a.id === this.guarda.data.map)).find((m) => this.copa.running(m.id));
    this.$('#capa-copa').textContent = now ? `${now.id}, etapa ${this.copa.stage(now.id) + 1}` : `${titles(this.guarda)} de ${MAPS.length} vencidos`;
    this.$('#capa-historia').textContent = this.cronica.line();
    this.dress();
  }

  // ------------------------------------------------------------------ troféus

  trophies() {
    const { guarda } = this;
    const won = titles(guarda);
    this.$('#tacas-quantas').textContent = `${cups(guarda)} de ${PERCURSOS.length}${won ? ` e ${won} ${won > 1 ? 'campeonatos' : 'campeonato'}` : ''}`;
    this.$('#estante').replaceChildren(...MAPS.map((m) => {
      const box = make('div');
      const shelf = make('ul', 'prateleira');
      shelf.append(...m.routes.map((r) => {
        const place = guarda.place(m.id, r.id);
        const li = make('li');
        li.append(taca(place), make('span', '', r.name), make('span', 'so-leitor', TACA[place] ?? (place ? 'sem taça ainda' : 'percurso ainda não corrido')));
        return li;
      }));
      // o troféu do campeonato fecha a prateleira do mapa
      const { best } = this.copa.of(m.id);
      const last = make('li');
      last.append(trofeu(best), make('span', '', 'campeonato'), make('span', 'so-leitor', TACA[best]?.replace('taça', 'troféu') ?? (best ? 'fora do pódio' : 'campeonato ainda não corrido')));
      shelf.append(last);
      box.append(make('h4', '', m.name), shelf);
      return box;
    }));
    const has = new Set(guarda.data.feitos);
    this.$('#feitos-quantos').textContent = `${has.size} de ${CONQUISTAS.length}`;
    this.$('#feitos').replaceChildren(...CONQUISTAS.map((c) => this.feat(c, has.has(c.id))));
  }

  /** uma conquista na lista: já feita ou, se é de juntar, com o tanto que falta. */
  feat(c, done) {
    const li = make('li', done ? 'feito' : '');
    const text = make('div');
    text.append(make('strong', '', c.name), make('span', 'frase', c.text));
    if (done) text.append(make('span', 'so-leitor', 'conquistada'));
    else if (c.goal > 1) {
      const n = Math.min(c.goal, c.of(this.guarda));
      const bar = make('span', 'andamento');
      const track = make('i');
      track.style.setProperty('--f', (n / c.goal).toFixed(3));
      bar.append(track, `${mil(n)} de ${mil(c.goal)}${c.unit ? ` ${c.unit}` : ''}`);
      text.append(bar);
    }
    li.append(selo(c.id), text);
    return li;
  }

  // ------------------------------------------------------------------ manobras

  /** o que dá ponto e como se faz. as do veículo de agora vêm primeiro, e as dos outros ficam no fim. */
  tricks() {
    const { melhor } = this.guarda.data.soma;
    this.$('#manobras-melhor').textContent = melhor ? `seu melhor em uma corrida: ${mil(melhor)} pontos` : '';
    const mine = (m) => (m.only === this.kind.id ? 0 : m.only ? 2 : 1);
    const list = [...MANOBRAS].sort((a, b) => mine(a) - mine(b));
    this.$('#lista-manobras').replaceChildren(...list.map((m) => {
      const li = make('li');
      const name = make('strong', '', m.name);
      if (m.only) name.append(make('small', '', `só ${VEICULOS[m.only].by}`));
      li.append(name, make('span', 'frase', m.how.replace('{mao}', this.kind.hand)), make('span', 'ganho', m.gain));
      return li;
    }));
  }

  // ------------------------------------------------------------------ percursos

  home() {
    const tabs = this.$('#mapas');
    for (const m of MAPS) {
      const l = make('label');
      const i = Object.assign(make('input'), { type: 'radio', name: 'mapa', value: m.id });
      i.addEventListener('change', () => this.pick(m.id, m.routes[0].id));
      l.append(i, make('span', '', m.name));
      tabs.append(l);
    }
    this.listOf = null;
    this.refresh();
  }

  /** a dificuldade se escolhe antes da corrida solta e antes de começar um campeonato. */
  levels() {
    for (const box of this.root.querySelectorAll('[data-ritmos]')) {
      LEVELS.forEach((v, k) => {
        const l = make('label');
        const i = Object.assign(make('input'), { type: 'radio', name: `ritmo-${box.dataset.ritmos}`, value: String(k) });
        i.addEventListener('change', () => {
          this.act.tap();
          this.guarda.set({ level: k });
          this.pace();
          this.torneio.prizes();
          this.cronica.pace(this.page);
        });
        l.append(i, make('span', '', v.name));
        box.append(l);
      });
    }
    this.pace();
  }

  pace() {
    const { level } = this.guarda.data;
    for (const i of this.root.querySelectorAll('[data-ritmos] input')) i.checked = Number(i.value) === level;
    for (const p of this.root.querySelectorAll('[data-ritmo-frase]')) p.textContent = LEVELS[level].line;
  }

  pick(map, route) {
    const same = map === this.guarda.data.map;
    this.act.tap();
    this.guarda.set({ map, route });
    this.refresh();
    if (same) this.reveal(true);
    this.act.pick();
  }

  /** rola a lista até o percurso escolhido. `whole` = aparecer inteiro; senão basta o nome dele estar à vista. */
  reveal(whole, one = this.$('#percursos input:checked').parentElement) {
    const box = one.closest('.rolagem');
    const a = one.getBoundingClientRect();
    const b = box.getBoundingClientRect();
    if ((whole ? a.bottom : a.top + 60) > b.bottom) box.scrollTop += Math.min(a.bottom - b.bottom + 10, a.top - b.top - 10);
    else if (a.top < b.top) box.scrollTop -= b.top - a.top + 10;
  }

  refresh() {
    const { map: mapId, route: routeId } = this.guarda.data;
    const { map } = findRoute(mapId, routeId);
    for (const i of this.root.querySelectorAll('[name="mapa"]')) i.checked = i.value === mapId;
    this.modes();
    this.$('#mapa-frase').textContent = map.blurb;
    const list = this.$('#percursos');
    if (this.listOf !== mapId) {
      this.listOf = mapId;
      list.replaceChildren(...map.routes.map((r) => {
        const l = make('label', 'percurso');
        const i = Object.assign(make('input'), { type: 'radio', name: 'percurso', value: r.id });
        i.addEventListener('change', () => this.pick(mapId, r.id));
        const draw = svg('svg', { viewBox: '0 0 56 56', class: 'traco', 'aria-hidden': 'true' });
        const fit = fitRoute(r, 56, 6);
        svg('path', { d: fit.d }, draw);
        svg('circle', { cx: fit.pts[0][0].toFixed(1), cy: fit.pts[0][1].toFixed(1), r: 3 }, draw);
        for (const m of fit.marks) {
          if (!HAZARDS[m.type].block) continue;
          const [x, y] = fit.pts[Math.min(m.at, fit.pts.length - 1)];
          svg('path', { d: `M${(x - 2.1).toFixed(1)} ${(y - 2.1).toFixed(1)}l4.2 4.2m0-4.2l-4.2 4.2`, class: 'marca-x' }, draw);
        }
        const text = make('span', 'percurso-texto');
        const hz = hazardsOf(r);
        const extra = make('span', 'percurso-mais');
        extra.append(make('span', '', r.blurb), make('span', 'obstaculos', `no caminho: ${hz.map((h) => h.label.replace(' na pista', '')).join(', ')}`));
        text.append(make('strong', '', r.name), make('span', '', `${r.when}, ${km(fit.length - 150)}`), extra);
        const time = make('span', 'percurso-tempo');
        l.append(i, draw, text, time);
        return l;
      }));
    }
    for (const l of list.children) {
      const i = l.querySelector('input');
      i.checked = i.value === routeId;
      const b = this.guarda.best(mapId, i.value);
      const t = l.querySelector('.percurso-tempo');
      t.replaceChildren();
      if (b) t.append(make('b', '', clock(b.time)), make('span', '', b.position ? `${ORDINAL[b.position - 1]} lugar` : 'no treino'));
    }
  }

  /** corrida ou treino, e se já há um fantasma esperando neste percurso. */
  modes() {
    const { mode, map, route, ghost } = this.guarda.data;
    const solo = mode === 'treino';
    this.sync('mode');
    this.$('#escolha-ritmo').hidden = solo;
    const line = this.$('#modo-frase');
    line.hidden = !solo;
    line.textContent = 'só você na pista, sem rivais. o tempo vale recorde e a manobra rende metade.';
    const has = this.guarda.ghost(map, route);
    this.$('#fantasma-frase').textContent = !ghost ? 'desligado: você corre sem ele' : has ? `o seu ${clock(has.time)} corre transparente ao seu lado` : 'aparece aqui depois da sua próxima chegada';
  }

  /** andamento do carregamento dentro do próprio botão de largar, nas páginas que têm um. */
  progress(f, text, waiting) {
    const busy = f < 1;
    for (const foot of this.root.querySelectorAll('.pe')) {
      foot.style.setProperty('--p', f.toFixed(3));
      foot.toggleAttribute('data-montando', busy);
      const b = foot.querySelector('.largar');
      if (!b) continue;
      b.toggleAttribute('data-esperando', waiting && busy);
      b.querySelector('span').textContent = waiting && busy ? `${text}…` : b.dataset.nome;
      foot.querySelector('[role="status"]').textContent = busy && !waiting ? `${text}…` : '';
    }
  }

  // ------------------------------------------------------------------ ajustes

  /** a assistência de direção se escolhe antes de largar, na pausa e nos ajustes: é a mesma nos três lugares. */
  helps() {
    for (const box of this.root.querySelectorAll('[data-assistencia]')) {
      const row = make('div', 'segmento');
      for (const [id, h] of Object.entries(NIVEIS)) {
        const l = make('label');
        const i = Object.assign(make('input'), { type: 'radio', name: `ajuda-${box.dataset.assistencia}`, value: id });
        i.dataset.ajuste = 'help';
        l.append(i, make('span', '', h.name));
        row.append(l);
      }
      box.append(make('legend', '', 'assistência de direção'), row, make('p', 'apoio'));
    }
  }

  settings() {
    const { data } = this.guarda;
    for (const el of this.root.querySelectorAll('[data-ajuste]')) {
      const key = el.dataset.ajuste;
      if (el.type === 'radio') el.checked = data[key] === el.value;
      else if (el.type === 'checkbox') el.checked = data[key];
      else el.value = Math.round(data[key] * 100);
      const set = () => {
        this.guarda.set({ [key]: el.type === 'radio' ? el.value : el.type === 'checkbox' ? el.checked : Number(el.value) / 100 });
        this.sync(key);
        if (key === 'mode' || key === 'ghost') this.modes();
        this.act.change(key);
      };
      el.addEventListener(el.type === 'range' ? 'input' : 'change', set);
    }
    this.sync('help');
  }

  sync(key) {
    for (const el of this.root.querySelectorAll(`[data-ajuste="${key}"]`)) {
      if (el.type === 'radio') el.checked = this.guarda.data[key] === el.value;
      else if (el.type === 'checkbox') el.checked = this.guarda.data[key];
      else if (el.type === 'range') el.value = Math.round(this.guarda.data[key] * 100);
    }
    if (key === 'help') for (const p of this.root.querySelectorAll('[data-assistencia] .apoio')) p.textContent = NIVEIS[this.guarda.data.help].text;
  }

  // ------------------------------------------------------------------ técnicas

  techs() {
    const list = this.$('#lista-tecnicas');
    this.switches = TECNICAS.map((t, i) => {
      const li = make('li');
      const l = make('label', 'chave');
      const text = make('span', 'chave-texto');
      const line = make('span', 'frase');
      text.append(make('strong', '', t.name), line);
      const input = Object.assign(make('input'), { type: 'checkbox', checked: true });
      input.setAttribute('role', 'switch');
      input.addEventListener('change', () => {
        this.act.toggle(i);
        this.refreshTechs();
      });
      l.append(text, input, make('span', 'pino'));
      li.append(l);
      list.append(li);
      return { input, line, t };
    });
  }

  refreshTechs() {
    const on = this.act.state();
    const map = this.guarda.data.map;
    this.switches.forEach((s, i) => {
      s.input.checked = on[i];
      s.line.textContent = lineOf(s.t, map, this.kind);
    });
    const n = on.filter(Boolean).length;
    this.$('#quantas').textContent = n === 12 ? 'todas ligadas' : n === 0 ? 'todas desligadas' : `${n} de 12 ligadas`;
    this.$('#todas').textContent = n === 12 ? 'desligar todas' : 'ligar todas';
  }

  // ------------------------------------------------------------------ resultado

  result(r, rows) {
    const solo = r.mode === 'treino';
    for (const el of this.root.querySelectorAll('[data-fim]')) el.hidden = el.dataset.fim !== r.mode;
    this.gains(r);
    if (r.mode === 'historia') {
      this.table(rows);
      return;
    }
    this.$('#fim-lugar').textContent = solo ? 'treino' : `${ORDINAL[r.position - 1]} lugar`;
    this.$('#fim-taca').replaceChildren(...(!solo && TACA[r.position] ? [taca(r.position), make('span', 'so-leitor', TACA[r.position])] : []));
    const d = r.previous === null ? 0 : Math.abs(r.time - r.previous);
    const gap = d.toFixed(1).replace('.', ',');
    this.$('#fim-nota').textContent = r.first ? 'primeiro tempo aqui' : r.record ? `seu novo recorde, ${gap} s mais rápido` : `a ${gap} s do seu melhor`;
    this.$('#fim-onde').textContent = `${r.stage ? `etapa ${r.stage.stage} de ${r.stage.total}` : r.map.name}, ${r.route.name}, ${r.kind.by}`;
    if (r.stage) this.$('#fim-copa').textContent = r.stage.done ? 'ver o resultado final' : 'ver a classificação';
    const i = r.map.routes.indexOf(r.route);
    const next = r.map.routes[i + 1] ? { map: r.map, route: r.map.routes[i + 1] } : (() => {
      const m = MAPS[(MAPS.indexOf(r.map) + 1) % MAPS.length];
      return { map: m, route: m.routes[0] };
    })();
    this.next = next;
    this.$('#proximo-nome').textContent = next.route.name;
    this.table(rows, !!r.stage);
  }

  /** o que toda chegada mostra: o tempo, o dinheiro, as conquistas novas e o fantasma que nasceu. */
  gains(r) {
    this.$('#fim-tempo').textContent = clock(r.time);
    this.$('#fim-chave').hidden = true;
    this.$('#fim-alma').hidden = !(r.born && this.guarda.data.ghost);
    this.earned(r.pay, r.mode === 'historia' ? 'etapa' : 'chegada');
    const feats = this.$('#fim-feitos');
    feats.hidden = !r.news.length;
    // muitas de uma vez: só os nomes, para a classificação não sumir lá embaixo
    feats.toggleAttribute('data-muitas', r.news.length > 2);
    feats.replaceChildren(...r.news.map((c) => this.feat(c, true)));
  }

  /** quanto a corrida rendeu, e de onde veio cada parte. */
  earned(pay, first) {
    const from = [[first, pay.prize + (pay.gift ?? 0)], [`${mil(pay.points)} pontos de manobra`, pay.tricks], ['conquistas', pay.medals]].filter(([, n]) => n > 0);
    const all = from.reduce((sum, [, n]) => sum + n, 0);
    const box = this.$('#fim-ganho');
    box.hidden = !all;
    box.replaceChildren(make('b', '', `+ ${dinheiro(all)}`), make('span', '', from.map(([name, n]) => (from.length > 1 ? `${name} ${dinheiro(n)}` : name)).join(', ')));
  }

  /** no treino não há classificação: a lista vem vazia. `points` = etapa de campeonato, em que a chegada vale ponto. */
  table(rows, points = false) {
    const body = this.$('#fim-tabela');
    if (!rows.length) {
      body.replaceChildren();
      return;
    }
    const first = rows[0].time;
    body.replaceChildren(...rows.map((r, i) => {
      const tr = make('tr', r.me ? 'voce' : '');
      const who = make('td', 'quem');
      const dot = make('i');
      dot.style.background = r.color;
      who.append(dot, make('span', '', r.name));
      tr.append(make('th', '', ORDINAL[i]), who, make('td', 'tempo', i ? `+${(r.time - first).toFixed(1).replace('.', ',')}` : clock(r.time)));
      if (points) tr.append(make('td', 'ganhou', `+${PONTOS[i]}`));
      tr.firstChild.scope = 'row';
      return tr;
    }));
  }
}
