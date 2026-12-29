/** a página da garagem: escolher e comprar veículos, melhorar as peças na oficina e pintar. */
import { completo, dinheiro } from './caixa.js';
import { PAINTS } from './gfx/garage.js';
import { cleanName, cleanNumber } from './guarda.js';
import { EXTRAS, MODELOS, NIVEL_MAX, PECAS, instalados, modelo, montar, niveis } from './modelos.js';
import { barras } from './provas.js';
import { make } from './svg.js';

export class Garagem {
  /** `act` = o que muda no jogo: look (só olhar um modelo), buy, tune, paint, tap, scene (de onde a câmera olha). */
  constructor($, guarda, caixa, act) {
    this.$ = $;
    this.guarda = guarda;
    this.caixa = caixa;
    this.act = act;
    /** modelo à mostra: o seu ou um que você está pensando em comprar. */
    this.seen = null;
    this.tab = 'veiculos';
    for (const i of $('#garagem-abas').querySelectorAll('input')) {
      i.addEventListener('change', () => {
        act.tap();
        this.open(i.value);
      });
    }
    this.lines = PECAS.map((p) => {
      const row = this.meter(p.name);
      $('#barras').append(row.li);
      return row;
    });
    this.parts = PECAS.map((p, i) => this.part(p, i));
    this.extras = EXTRAS.map((p, i) => this.extra(p, i));
    this.paints();
  }

  get type() {
    return this.guarda.data.vehicle;
  }

  /** uma barra com nome e nota de 0 a 100. */
  meter(name) {
    const li = make('li', 'medida');
    const bar = make('i');
    const note = make('b');
    const diff = make('small');
    li.append(make('span', '', name), bar, note, diff);
    return { li, bar, note, diff };
  }

  /** `v` = de 0 a 1; `ref` = com o que comparar, para mostrar o que ganha ou perde. */
  fill({ bar, note, diff }, v, ref = v) {
    const [n, r] = [Math.round(v * 100), Math.round(ref * 100)];
    bar.style.setProperty('--a', Math.min(v, ref).toFixed(3));
    bar.style.setProperty('--b', Math.max(v, ref).toFixed(3));
    bar.dataset.tom = n < r ? 'menos' : 'mais';
    note.textContent = String(n);
    diff.textContent = n === r ? '' : n > r ? `+${n - r}` : `−${r - n}`;
  }

  // ------------------------------------------------------------------ abertura

  /** chamada ao entrar na página e depois de trocar de tipo. */
  show(tab = this.tab) {
    this.seen = this.guarda.data.models[this.type];
    this.open(tab);
  }

  open(tab) {
    this.tab = tab;
    this.act.scene(tab === 'pintura' ? 'pintura' : 'garagem');
    for (const i of this.$('#garagem-abas').querySelectorAll('input')) i.checked = i.value === tab;
    for (const a of this.$('[data-pagina="garagem"]').querySelectorAll('[data-aba]')) a.hidden = a.dataset.aba !== tab;
    // na oficina e na pintura quem aparece é o seu
    if (tab !== 'veiculos') this.pick(this.guarda.data.models[this.type]);
    this.$('[data-pagina="garagem"] .rolagem').scrollTop = 0;
    this.refresh();
  }

  refresh() {
    if (this.tab === 'veiculos') this.models();
    if (this.tab === 'oficina') this.shop();
    this.foot();
  }

  // ------------------------------------------------------------------ modelos

  models() {
    const { data } = this.guarda;
    const { type, seen } = this;
    const box = this.$('#modelos');
    if (this.listOf !== type) {
      this.listOf = type;
      box.querySelectorAll('label').forEach((l) => l.remove());
      for (const m of MODELOS[type]) {
        const l = make('label');
        const i = Object.assign(make('input'), { type: 'radio', name: 'modelo', value: m.id });
        i.addEventListener('change', () => {
          this.act.tap();
          this.pick(m.id);
          this.refresh();
        });
        const face = make('span');
        face.append(make('b', '', m.name), make('small'));
        l.append(i, face);
        box.append(l);
      }
    }
    for (const l of box.querySelectorAll('label')) {
      const i = l.querySelector('input');
      const m = modelo(type, i.value);
      const mine = this.guarda.owns(m.id);
      i.checked = m.id === seen;
      l.dataset.estado = mine ? 'seu' : m.price <= this.caixa.saldo ? 'da' : 'falta';
      l.querySelector('small').textContent = m.id === data.models[type] ? 'em uso' : mine ? 'na garagem' : dinheiro(m.price);
    }
    this.$('#modelo-frase').textContent = modelo(type, seen).line;
    const now = barras(this.guarda.ride(type));
    const then = barras(this.guarda.ride(type, seen));
    PECAS.forEach(({ id }, i) => this.fill(this.lines[i], then[id], now[id]));
  }

  /** mostra um modelo. o que já é seu passa a ser usado; o que não é, fica só para olhar. */
  pick(id) {
    if (id === this.seen && id === this.guarda.data.models[this.type]) {
      this.act.look(null);
      return;
    }
    this.seen = id;
    if (this.guarda.owns(id)) {
      this.guarda.set({ models: { ...this.guarda.data.models, [this.type]: id } });
      this.act.look(null);
    } else this.act.look(id);
  }

  // ------------------------------------------------------------------ oficina

  /** um item da oficina: nome, nível, para que serve e o botão com o preço. `pay` = faz a compra e diz se deu. */
  item(name, line, box, pay) {
    const li = make('li');
    const text = make('div');
    const head = make('strong', '', name);
    const level = make('small');
    head.append(level);
    text.append(head, make('span', 'frase', line));
    const buy = make('button', 'secundario');
    buy.type = 'button';
    buy.addEventListener('click', () => {
      const id = this.guarda.data.models[this.type];
      if (!pay(id)) return;
      this.act.tune(id, completo(this.guarda.data.parts[id]));
      this.refresh();
    });
    li.append(text, buy);
    this.$(box).append(li);
    return { text, buy, level };
  }

  part(p, i) {
    const row = this.meter(p.name);
    const { text, buy, level } = this.item(p.part, p.line, '#pecas', (id) => this.caixa.melhorar(id, i));
    const line = make('div', 'medida');
    line.append(...row.li.childNodes);
    text.append(line);
    return { ...row, buy, level };
  }

  /** turbo e nitro: em vez de barra, três luzes de nível. */
  extra(p, i) {
    const { text, buy, level } = this.item(p.part, p.line, '#extras', (id) => this.caixa.instalar(id, i));
    const lights = make('div', 'luzes');
    lights.setAttribute('aria-hidden', 'true');
    for (let n = 0; n < NIVEL_MAX; n++) lights.append(make('i'));
    text.append(lights);
    return { buy, level, lights };
  }

  shop() {
    const { type, guarda, caixa } = this;
    const id = guarda.data.models[type];
    const list = niveis(guarda.data.parts[id]);
    const now = barras(guarda.ride(type));
    this.$('#oficina-frase').textContent = `peças do modelo ${modelo(type, id).name}. cada um tem as suas.`;
    const extras = instalados(guarda.data.extras[id]);
    this.extras.forEach(({ buy, level, lights }, i) => {
      const { part } = EXTRAS[i];
      const price = caixa.precoExtra(id, i);
      const needs = caixa.falta(id, i);
      level.textContent = extras[i] ? `nível ${extras[i]} de ${NIVEL_MAX}` : '';
      [...lights.children].forEach((l, n) => l.toggleAttribute('data-on', n < extras[i]));
      buy.disabled = !!needs || price === null || price > caixa.saldo;
      buy.textContent = needs ? `precisa do ${needs}` : price === null ? 'no máximo' : dinheiro(price);
      buy.setAttribute('aria-label', needs ? `${part}: instale o ${needs} antes` : price === null ? `${part} já está no máximo` : `${extras[i] ? 'melhorar' : 'instalar'} ${part} por ${dinheiro(price)}`);
    });
    const turn = {};
    this.turn = turn;
    this.parts.forEach((p, i) => {
      const { id: key, part } = PECAS[i];
      const price = caixa.preco(id, i);
      p.level.textContent = list[i] ? `nível ${list[i]} de ${NIVEL_MAX}` : '';
      p.buy.disabled = price === null || price > caixa.saldo;
      p.buy.textContent = price === null ? 'no máximo' : dinheiro(price);
      p.buy.setAttribute('aria-label', price === null ? `${part} já está no máximo` : `melhorar ${part} por ${dinheiro(price)}`);
      this.fill(p, now[key]);
      if (price === null) return;
      // o ganho do próximo nível sai de uma prova na pista: uma peça por vez, para a página não prender
      setTimeout(() => {
        if (this.turn !== turn) return;
        const next = barras(montar(type, id, list.map((n, k) => (k === i ? n + 1 : n)), guarda.data.extras[id]));
        this.gain(p, now[key], next[key]);
      }, 60 + i * 50);
    });
  }

  /** o tanto que o próximo nível acrescenta, à frente do que já tem. */
  gain({ bar, diff }, now, next) {
    bar.style.setProperty('--b', Math.max(now, next).toFixed(3));
    diff.textContent = `+${Math.max(1, Math.round(next * 100) - Math.round(now * 100))}`;
  }

  // ------------------------------------------------------------------ rodapé

  foot() {
    const go = this.$('#garagem-acao');
    const m = modelo(this.type, this.seen);
    const short = m.price - this.caixa.saldo;
    const sale = this.tab === 'veiculos' && !this.guarda.owns(m.id);
    go.dataset.faz = sale ? 'comprar' : 'fechar';
    go.disabled = sale && short > 0;
    go.textContent = !sale ? 'pronto' : short > 0 ? `faltam ${dinheiro(short)}` : `comprar por ${dinheiro(m.price)}`;
    this.$('#garagem-nota').hidden = !(sale && short > 0);
  }

  buy() {
    if (!this.caixa.comprar(this.seen)) return;
    this.act.buy(this.seen);
    this.refresh();
  }

  // ------------------------------------------------------------------ pintura

  paints() {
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
    });
  }
}
