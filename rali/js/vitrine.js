/** a aba visual da garagem: escolher a parte, experimentar no veículo e comprar. o que existe e quanto custa fica em visual.js. */
import { dinheiro } from './caixa.js';
import { cleanName, cleanNumber } from './guarda.js';
import { rivalDe } from './rivais.js';
import { PERFIL } from './selos.js';
import { make, svg } from './svg.js';
import { PARTES, cor, dono, traz, usar } from './visual.js';

/** as fichas da página. `parts` = os grupos de itens de cada uma; o nome da ficha é também de onde a câmera olha. */
const FICHAS = [
  { id: 'cor', name: 'cor', parts: ['cor'] },
  { id: 'desenho', name: 'desenho', parts: ['desenho'] },
  { id: 'adesivo', name: 'adesivo', parts: ['adesivo'] },
  { id: 'carroceria', name: 'carroceria', bike: 'acessórios', parts: ['kit'] },
  { id: 'rodas', name: 'rodas', parts: ['roda', 'aro'] },
  { id: 'luz', name: 'luz', parts: ['luz'] },
  { id: 'nome', name: 'nome', parts: [] },
];
/** o que a pessoa lê em cima de cada ficha. quando muda na moto, a segunda frase é a dela. */
const FRASE = {
  cor: ['a cor vale para os três tipos de veículo.'],
  desenho: ['os desenhos usam as cores da pintura escolhida.'],
  adesivo: ['vai no teto, no capô e dos lados.', 'vai no capacete e nas laterais.'],
  carroceria: ['dá para usar várias de uma vez. servem em todos os modelos deste tipo e não mudam o desempenho.'],
  rodas: ['a cor vale para os três tipos de veículo. o aro é de cada um.', 'a cor vale para os três tipos de veículo.'],
  luz: ['uma luz embaixo do veículo, que aparece mais à noite.'],
  nome: [''],
};
const TITULO = { roda: 'cor da roda', aro: 'desenho do aro' };

/** desenho pequeno de cada aro: `raios` = quantos e a grossura; `furos` = quantos, o tamanho e a distância do centro. */
const ARO = {
  carro: [{ raios: [8, 2.6] }, { raios: [5, 4.4] }, { raios: [12, 1.3] }, { furos: [[12, 1.1, 9.4]] }, { furos: [[6, 2, 4.6], [12, 2, 9.2]] }],
  caminhonete: [{ furos: [[8, 1.9, 8.4]] }, { raios: [6, 4] }, { furos: [[18, 0.75, 10.4]] }, { furos: [[1, 2.6, 0]] }, { furos: [[5, 3.1, 7.8]] }],
};
const volta = (n, f) => Array.from({ length: n }, (_, k) => f(Math.sin((k / n) * Math.PI * 2), Math.cos((k / n) * Math.PI * 2)));

function roda(box, { raios, furos }, color) {
  svg('circle', { cx: 18, cy: 18, r: 17, fill: '#1a1c1e' }, box);
  svg('circle', { cx: 18, cy: 18, r: 12.5, fill: color }, box);
  if (raios) {
    svg('circle', { cx: 18, cy: 18, r: 10.6, fill: '#101214' }, box);
    svg('path', { d: volta(raios[0], (s, c) => `M18 18L${(18 + s * 11.4).toFixed(1)} ${(18 - c * 11.4).toFixed(1)}`).join(''), stroke: color, 'stroke-width': raios[1], fill: 'none' }, box);
    svg('circle', { cx: 18, cy: 18, r: 3, fill: color }, box);
  }
  for (const [n, r, at] of furos ?? []) volta(n, (s, c) => svg('circle', { cx: 18 + s * at, cy: 18 - c * at, r, fill: '#101214' }, box));
}

export class Vitrine {
  /** `act` = tap, dress (experimenta no veículo, sem guardar; nulo desfaz), scene, levar (comprou) e foot (o rodapé mudou). */
  constructor($, guarda, caixa, act) {
    Object.assign(this, { $, guarda, caixa, act });
    this.ficha = 'cor';
    /** item que ainda não é seu e está sendo experimentado: { part, id }. */
    this.prova = null;
    for (const f of FICHAS) {
      const l = make('label');
      const i = Object.assign(make('input'), { type: 'radio', name: 'ficha', value: f.id, checked: f.id === 'cor' });
      i.addEventListener('change', () => {
        act.tap();
        this.open(f.id);
      });
      l.append(i, make('span', '', f.name));
      $('#fichas').append(l);
    }
    this.fields();
  }

  get type() {
    return this.guarda.data.vehicle;
  }

  /** abre uma ficha. o que estava só sendo experimentado sai do veículo. */
  open(ficha = this.ficha) {
    this.ficha = ficha;
    this.drop();
    const bike = this.type === 'moto';
    for (const l of this.$('#fichas').querySelectorAll('label')) {
      const f = FICHAS.find((x) => x.id === l.firstChild.value);
      l.firstChild.checked = f.id === ficha;
      l.lastChild.textContent = (bike && f.bike) || f.name;
    }
    const line = (bike && FRASE[ficha][1]) || FRASE[ficha][0];
    this.$('#vitrine-frase').textContent = line;
    this.$('#vitrine-frase').hidden = !line;
    this.$('#campos').hidden = ficha !== 'nome';
    this.act.scene(ficha);
    this.draw();
  }

  /** desfaz a experiência. */
  drop() {
    if (!this.prova) return;
    this.prova = null;
    this.act.dress(null);
  }

  draw() {
    const { type } = this;
    const groups = FICHAS.find((f) => f.id === this.ficha).parts.map((id) => PARTES.find((p) => p.id === id)).filter((p) => p.list(type).length);
    this.$('#vitrine').replaceChildren(...groups.map((part) => {
      const set = make('fieldset', 'cartas');
      set.append(make('legend', TITULO[part.id] && groups.length > 1 ? '' : 'so-leitor', TITULO[part.id] ?? part.name));
      set.append(...part.list(type).map((item) => this.card(part, item)));
      return set;
    }));
    this.state();
  }

  card(part, item) {
    const { type } = this;
    const l = make('label', 'carta');
    const i = Object.assign(make('input'), { type: part.id === 'kit' ? 'checkbox' : 'radio', name: `carta-${part.id}`, value: item.id });
    i.dataset.parte = part.id;
    i.addEventListener('change', () => {
      this.act.tap();
      this.pick(part.id, item.id);
    });
    const face = make('span');
    face.append(this.mini(part.id, item, type), make('b', '', item.name), make('small'));
    l.append(i, face);
    return l;
  }

  /** o desenho de cada cartão, com a cor que está no veículo. */
  mini(part, item, type) {
    const { a, b, rim } = cor(this.guarda.data.paint);
    if (part === 'cor') {
      const s = make('span', 'amostra');
      s.style.setProperty('--a', item.a);
      s.style.setProperty('--b', item.b);
      return s;
    }
    const box = { desenho: '0 0 60 36', adesivo: '-7 -7 114 114', roda: '0 0 36 36', aro: '0 0 36 36', luz: '0 0 60 36', kit: '0 0 24 24' }[part];
    const el = svg('svg', { viewBox: box, class: `mini ${part}`, 'aria-hidden': 'true' });
    if (part === 'desenho') {
      svg('path', { d: 'M0 0h60v36H0z', fill: a }, el);
      if (item.mini) svg('path', { d: item.mini, fill: b }, el);
    } else if (part === 'adesivo') {
      for (const [, d] of item.art) svg('path', { d, fill: '#fff', stroke: '#fff', 'stroke-width': 9, 'stroke-linejoin': 'round' }, el);
      for (const [color, d] of item.art) svg('path', { d, fill: color }, el);
      if (!item.art.length) svg('path', { d: 'M20 80L80 20', class: 'nada' }, el);
    } else if (part === 'roda') roda(el, ARO.carro[0], item.color ?? rim);
    else if (part === 'aro') roda(el, ARO[type][item.style ?? 0], '#e4e5df');
    else if (part === 'luz') {
      svg('path', { d: 'M0 0h60v36H0z', fill: '#1b2027' }, el);
      if (item.color) svg('ellipse', { cx: 30, cy: 29, rx: 25, ry: 5.5, fill: item.color }, el);
      const g = svg('g', { transform: 'translate(10 5)', class: 'perfil' }, el);
      const [d, ...wheels] = PERFIL[type];
      svg('path', { d }, g);
      for (const [cx, cy, r] of wheels) svg('circle', { cx, cy, r }, g);
    } else svg('path', { d: item.icon, class: 'traco-peca' }, el);
    return el;
  }

  /** o que está no veículo, o que é seu, o que dá para comprar e o que só sai na história. */
  state() {
    const { guarda, caixa, prova, type } = this;
    const { data } = guarda;
    const model = data.models[type];
    const now = prova ? { ...data, ...usar(data, prova.part, prova.id, type) } : data;
    for (const i of this.$('#vitrine').querySelectorAll('input')) {
      const part = PARTES.find((p) => p.id === i.dataset.parte);
      const item = part.list(type).find((x) => x.id === i.value);
      const mine = dono(data.items, part.id, item.id, type);
      const comes = part.id === 'kit' && traz(model, item.id);
      const on = part.id === 'kit' ? now.kits[type].includes(item.id) : (part.id === 'aro' ? now.aros[type] : now[part.key]) === item.id;
      i.checked = comes || on;
      i.disabled = comes;
      const l = i.parentElement;
      l.dataset.estado = comes ? 'traz' : mine ? 'seu' : item.rival ? 'preso' : item.price <= caixa.saldo ? 'da' : 'falta';
      l.querySelector('small').textContent = comes ? 'já vem nele' : mine ? '' : item.rival ? rivalDe(item.rival).de : dinheiro(item.price);
    }
    this.act.foot();
  }

  /** o que já é seu entra na hora e fica guardado. o que não é aparece no veículo só para experimentar. */
  pick(part, id) {
    const { data } = this.guarda;
    const again = this.prova?.part === part && this.prova.id === id;
    const mine = dono(data.items, part, id, this.type);
    this.prova = mine || again ? null : { part, id };
    if (mine) this.guarda.set(usar(data, part, id, this.type));
    this.act.dress(this.prova && usar(data, part, id, this.type));
    this.state();
  }

  /** o item em prova e o que falta para ele ser seu, para o botão do rodapé. */
  get sale() {
    const { prova, type } = this;
    if (!prova) return null;
    const item = PARTES.find((p) => p.id === prova.part).list(type).find((x) => x.id === prova.id);
    return { item, rival: item.rival ? rivalDe(item.rival) : null, short: Math.max(0, (item.price ?? 0) - this.caixa.saldo) };
  }

  buy() {
    const { prova, type } = this;
    if (!prova || !this.caixa.levar(prova.part, prova.id, type)) return;
    this.prova = null;
    this.act.dress(null);
    this.act.levar();
    this.state();
  }

  // ------------------------------------------------------------------ nome e número

  fields() {
    const { guarda, $ } = this;
    const name = $('#nome');
    const num = $('#numero');
    name.value = guarda.data.name;
    num.value = guarda.data.num;
    let t = 0;
    const save = () => {
      clearTimeout(t);
      t = setTimeout(() => {
        guarda.set({ name: name.value.trim() || 'RALI', num: num.value || '0' });
        this.act.dress(null);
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
    $('#form-garagem').addEventListener('submit', (e) => {
      e.preventDefault();
      document.activeElement?.blur();
    });
  }
}
