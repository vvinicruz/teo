/** as páginas do caderno: escolher veículo e percurso, garagem, ajustes, técnicas, pausa e resultado. */
import { PAINTS } from './gfx/garage.js';
import { cleanName, cleanNumber, clock } from './guarda.js';
import { fitRoute, svg } from './painel.js';
import { LEVELS } from './race.js';
import { HAZARDS, MAPS, findRoute } from './routes.js';
import { TECNICAS, lineOf } from './tecnicas.js';
import { FROTA, VEICULOS } from './veiculos.js';

const km = (m) => `${(m / 1000).toFixed(1).replace('.', ',')} km`;
const ORDINAL = ['1º', '2º', '3º', '4º'];
/** desenho de cada veículo de lado: traços e rodas [x, y, raio]. */
const PERFIL = {
  carro: ['M3 17.6v-5l3.4-1.3 4.8-5.1h11.2l6 5.1 6.6 1.2c1.2.3 2 1.1 2 2.2v2.9M13.8 18h11.8M12.6 11.3h12.6M3.2 6.4h5.2M5.4 6.6v4.6', [10, 18, 3.4], [29.4, 18, 3.4]],
  caminhonete: ['M2.6 17.4v-6.2h15.2V4.6h8.4l4.8 6.5 5.4 1.1c.9.2 1.4.8 1.4 1.7v3.5M14 18h12M17.8 11.2h12.6M14.4 11V5.4', [9.8, 18, 3.9], [30.2, 18, 3.9]],
  moto: ['M8.6 16.6l8.2-1.4h6.4l4-8.4M26.4 4.4l5 12.2M23.8 4.6l3.4-.6M6 8.4l10.4 1.5 8.8-1.3M29.2 9.8l6.4.7M16.8 15.2l1.2-5.1', [8.6, 16.6, 5], [31.4, 16.6, 5]],
};
const make = (tag, cls, text) => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined) el.textContent = text;
  return el;
};

/** resumo dos obstáculos do percurso, sem repetir. */
function hazardsOf(route) {
  const seen = new Map();
  for (const m of fitRoute(route, 50, 5).marks) seen.set(m.type, (seen.get(m.type) ?? 0) + 1);
  return [...seen].map(([type, n]) => ({ label: HAZARDS[type].label, n, block: HAZARDS[type].block }));
}

export class Menu {
  /** `act` = o que cada botão faz: pick, start, view, change, vehicle, paint, resume, restart, quit, film, toggle, all. */
  constructor(root, guarda, act) {
    this.root = root;
    this.guarda = guarda;
    this.act = act;
    this.page = 'inicio';
    this.back = 'inicio';
    this.$ = (sel) => root.querySelector(sel);
    this.fleet();
    this.home();
    this.garage();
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
    const { act } = this;
    if (name === 'voltar') this.go(this.back);
    else if (name === 'garagem' || name === 'ajustes' || name === 'tecnicas') {
      this.back = this.page;
      this.go(name);
    } else act[name]?.();
  }

  /** abre uma página. o foco vai para o título, para o leitor de tela acompanhar. */
  go(page, quiet = false) {
    this.page = page;
    this.root.hidden = page === null;
    for (const v of this.root.querySelectorAll('[data-pagina]')) v.hidden = v.dataset.pagina !== page;
    this.root.dataset.aberta = page ?? '';
    if (page === 'tecnicas') this.refreshTechs();
    if (page === 'inicio') this.refresh();
    if (page) {
      const body = this.root.querySelector(`[data-pagina="${page}"]`);
      body.querySelector('.rolagem')?.scrollTo(0, 0);
      if (!quiet) body.querySelector('[data-foco]')?.focus({ preventScroll: true });
    }
    this.act.view(page);
  }

  // ------------------------------------------------------------------ veículo

  /** a escolha aparece no início e na garagem, sempre com a mesma resposta. */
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
    for (const i of this.root.querySelectorAll('[data-frota] input')) i.checked = i.value === kind.id;
    for (const el of document.querySelectorAll('[data-veiculo]')) {
      const text = kind[el.dataset.veiculo];
      el.textContent = 'quebra' in el.dataset ? text.replace(' ', '\n') : text;
    }
  }

  // ------------------------------------------------------------------ início

  home() {
    const tabs = this.$('#mapas');
    for (const m of MAPS) {
      const l = make('label');
      const i = Object.assign(make('input'), { type: 'radio', name: 'mapa', value: m.id });
      i.addEventListener('change', () => this.pick(m.id, m.routes[0].id));
      l.append(i, make('span', '', m.name));
      tabs.append(l);
    }
    const levels = this.$('#ritmos');
    LEVELS.forEach((v, k) => {
      const l = make('label');
      const i = Object.assign(make('input'), { type: 'radio', name: 'ritmo', value: String(k) });
      i.addEventListener('change', () => {
        this.act.tap();
        this.guarda.set({ level: k });
      });
      l.append(i, make('span', '', v.name));
      levels.append(l);
    });
    this.listOf = null;
    this.refresh();
  }

  pick(map, route) {
    this.act.tap();
    this.guarda.set({ map, route });
    this.refresh();
    this.act.pick(map, route);
  }

  refresh() {
    const { map: mapId, route: routeId, level } = this.guarda.data;
    const { map } = findRoute(mapId, routeId);
    for (const i of this.root.querySelectorAll('[name="mapa"]')) i.checked = i.value === mapId;
    for (const i of this.root.querySelectorAll('[name="ritmo"]')) i.checked = Number(i.value) === level;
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
        extra.append(make('span', '', r.blurb), make('span', 'obstaculos', `no caminho: ${hz.map((h) => h.label).join(', ')}`));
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
      if (b) t.append(make('b', '', clock(b.time)), make('span', '', `${ORDINAL[b.position - 1]} lugar`));
    }
  }

  /** andamento do carregamento dentro do próprio botão. */
  progress(f, text, waiting) {
    const foot = this.$('#pe');
    foot.style.setProperty('--p', f.toFixed(3));
    foot.toggleAttribute('data-montando', f < 1);
    this.$('#largar').toggleAttribute('data-esperando', waiting && f < 1);
    this.$('#largar-texto').textContent = waiting && f < 1 ? `${text}…` : 'largar';
    this.$('#preparo').textContent = f < 1 && !waiting ? `${text}…` : '';
  }

  // ------------------------------------------------------------------ garagem

  garage() {
    const box = this.$('#pinturas');
    const { data } = this.guarda;
    for (const p of PAINTS) {
      const l = make('label', 'pintura');
      const i = Object.assign(make('input'), { type: 'radio', name: 'pintura', value: p.id, checked: p.id === data.paint });
      i.addEventListener('change', () => {
        this.act.tap();
        this.guarda.set({ paint: p.id });
        this.act.paint();
      });
      const s = make('span', 'amostra');
      s.style.setProperty('--a', p.a);
      s.style.setProperty('--b', p.b);
      l.append(i, s, make('span', '', p.name));
      box.append(l);
    }
    const name = this.$('#nome');
    const num = this.$('#numero');
    name.value = data.name;
    num.value = data.num;
    let t = 0;
    const save = () => {
      clearTimeout(t);
      t = setTimeout(() => {
        this.guarda.set({ name: name.value.trim() || 'RALI', num: num.value || '0' });
        this.act.paint();
      }, 180);
    };
    name.addEventListener('input', () => {
      const at = name.selectionStart;
      name.value = cleanName(name.value);
      name.setSelectionRange(at, at);
      save();
    });
    num.addEventListener('input', () => {
      num.value = cleanNumber(num.value);
      save();
    });
    this.$('#form-garagem').addEventListener('submit', (e) => {
      e.preventDefault();
      document.activeElement?.blur();
      this.go('inicio');
    });
  }

  // ------------------------------------------------------------------ ajustes

  settings() {
    const { data } = this.guarda;
    for (const el of this.root.querySelectorAll('[data-ajuste]')) {
      const key = el.dataset.ajuste;
      if (el.type === 'radio') el.checked = data[key] === el.value;
      else if (el.type === 'checkbox') el.checked = data[key];
      else el.value = Math.round(data[key] * 100);
      const set = () => {
        this.guarda.set({ [key]: el.type === 'radio' ? el.value : el.type === 'checkbox' ? el.checked : Number(el.value) / 100 });
        this.act.change(key);
      };
      el.addEventListener(el.type === 'range' ? 'input' : 'change', set);
    }
  }

  sync(key) {
    for (const el of this.root.querySelectorAll(`[data-ajuste="${key}"]`)) {
      if (el.type === 'radio') el.checked = this.guarda.data[key] === el.value;
      else if (el.type === 'range') el.value = Math.round(this.guarda.data[key] * 100);
    }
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
    this.$('#fim-lugar').textContent = `${ORDINAL[r.position - 1]} lugar`;
    this.$('#fim-tempo').textContent = clock(r.time);
    const d = r.previous === null ? 0 : Math.abs(r.time - r.previous);
    const gap = d.toFixed(1).replace('.', ',');
    this.$('#fim-nota').textContent = r.first ? 'primeiro tempo marcado neste percurso' : r.record ? `seu novo recorde, ${gap} s mais rápido` : `a ${gap} s do seu melhor`;
    this.$('#fim-onde').textContent = `${r.map.name}, ${r.route.name}, ${r.kind.by}`;
    const i = r.map.routes.indexOf(r.route);
    const next = r.map.routes[i + 1] ? { map: r.map, route: r.map.routes[i + 1] } : (() => {
      const m = MAPS[(MAPS.indexOf(r.map) + 1) % MAPS.length];
      return { map: m, route: m.routes[0] };
    })();
    this.next = next;
    this.$('#proximo-nome').textContent = next.route.name;
    this.table(rows);
  }

  table(rows) {
    const body = this.$('#fim-tabela');
    const first = rows[0].time;
    body.replaceChildren(...rows.map((r, i) => {
      const tr = make('tr', r.me ? 'voce' : '');
      const who = make('td', 'quem');
      const dot = make('i');
      dot.style.background = r.color;
      who.append(dot, make('span', '', r.name));
      tr.append(make('th', '', ORDINAL[i]), who, make('td', 'tempo', i ? `+${(r.time - first).toFixed(1).replace('.', ',')}` : clock(r.time)));
      tr.firstChild.scope = 'row';
      return tr;
    }));
  }
}
