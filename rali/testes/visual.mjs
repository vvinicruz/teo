// personalização: o catálogo é coerente, só entra no veículo o que é da pessoa, e comprar cobra uma vez só. uso: node testes/visual.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const box = new Map();
globalThis.localStorage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, String(v)), removeItem: (k) => box.delete(k) };
const { ADESIVOS, AROS, CORES, DESENHOS, ITENS, KITS, LUZES, PARTES, RODAS, VISUAL, aparencia, chave, dono, lerVisual, marca, pecasDe, traz, usar } = await import('../js/visual.js');
const { RIVAIS } = await import('../js/rivais.js');
const { MODELOS, TIPOS } = await import('../js/modelos.js');
const { Guarda } = await import('../js/guarda.js');
const { Caixa } = await import('../js/caixa.js');
const paint = readFileSync(new URL('../js/gfx/paint.js', import.meta.url), 'utf8');
const pecas = readFileSync(new URL('../js/gfx/pecas.js', import.meta.url), 'utf8');

let n = 0;
const caso = (name, fn) => {
  fn();
  n++;
  console.log(`  ✓ ${name}`);
};
const nova = (extra = {}) => {
  box.clear();
  const guarda = new Guarda({ cash: 1000, ...extra });
  return { guarda, caixa: new Caixa(guarda) };
};

caso('cada lista começa com algo de graça e não repete nomes', () => {
  for (const list of [CORES, DESENHOS, ADESIVOS, RODAS, LUZES, AROS.carro, AROS.caminhonete]) {
    assert.equal(list[0].price, 0);
    assert.equal(new Set(list.map((x) => x.id)).size, list.length);
    assert.equal(new Set(list.map((x) => x.name)).size, list.length);
    for (const x of list) assert.ok(x.price >= 0 !== !!x.rival, `${x.id}: ou tem preço ou é de alguém`);
  }
  for (const t of TIPOS) assert.equal(KITS[t].length, 4);
});

caso('cada desenho da lista existe no desenho da lataria, e cada peça tem a sua malha', () => {
  for (const d of DESENHOS) if (d.n > 1) assert.ok(paint.includes(`k == ${d.n})`), d.id);
  assert.deepEqual(DESENHOS.map((d) => d.n).sort((a, b) => a - b), DESENHOS.map((_, i) => i));
  for (const t of TIPOS) for (const k of KITS[t]) assert.ok(pecas.includes(`kit.includes('${k.id}')`), k.id);
});

caso('os cinco rivais têm cor, desenho e adesivo próprios, e as peças deles cabem no modelo', () => {
  assert.deepEqual(RIVAIS.map((r) => r.type), ['carro', 'carro', 'caminhonete', 'caminhonete', 'moto']);
  for (const r of RIVAIS) {
    assert.ok(MODELOS[r.type].some((m) => m.id === r.model), r.model);
    assert.deepEqual(marca(r.id), [chave('cor', r.paint), chave('desenho', r.art), chave('adesivo', r.badge)]);
    for (const k of r.kit) assert.ok(KITS[r.type].some((x) => x.id === k) && !traz(r.model, k), `${r.id}: ${k}`);
  }
  assert.ok([...ITENS.values()].every((x) => !x.rival || RIVAIS.some((r) => r.id === x.rival)));
});

caso('peça que o modelo já traz não entra de novo', () => {
  const kits = { carro: ['rack', 'asa'], caminhonete: ['luz', 'snorkel'], moto: ['bolha', 'baus'] };
  assert.deepEqual(pecasDe(kits, 'carro', 'pipoca'), ['asa']);
  assert.deepEqual(pecasDe(kits, 'carro', 'rabeta'), ['rack', 'asa']);
  assert.deepEqual(pecasDe(kits, 'caminhonete', 'onca'), []);
  assert.deepEqual(pecasDe(kits, 'moto', 'jaguatirica'), []);
});

caso('o que estava guardado só vale se existe e se é da pessoa', () => {
  assert.deepEqual(lerVisual(null), VISUAL);
  assert.deepEqual(lerVisual({ paint: 'rubi', art: 'chamas', badge: 'floco', rim: 'ouro', glow: 'azul', aros: { carro: 'disco' }, kits: { carro: ['asa'] } }), VISUAL);
  const items = ['cor:rubi', 'desenho:chamas', 'adesivo:floco', 'roda:ouro', 'luz:azul', 'aro:carro:disco', 'kit:carro:asa', 'inventado', 7];
  const v = lerVisual({ items, paint: 'rubi', art: 'chamas', badge: 'floco', rim: 'ouro', glow: 'azul', aros: { carro: 'disco', caminhonete: 'disco' }, kits: { carro: ['asa', 'rack', 'nada'], moto: 'x' } });
  assert.equal(v.items.length, 7);
  assert.deepEqual([v.paint, v.art, v.badge, v.rim, v.glow], ['rubi', 'chamas', 'floco', 'ouro', 'azul']);
  assert.deepEqual(v.aros, { carro: 'disco', caminhonete: 'fabrica' });
  assert.deepEqual(v.kits, { carro: ['asa'], caminhonete: [], moto: [] });
  // quem já jogava tinha só a cor
  assert.equal(lerVisual({ paint: 'preto' }).paint, 'preto');
});

caso('duas visitas não dividem a mesma lista', () => {
  const a = nova().guarda.data;
  a.kits.carro.push('asa');
  a.items.push('x');
  assert.deepEqual(nova().guarda.data.kits.carro, []);
  assert.deepEqual(VISUAL.items, []);
});

caso('comprar cobra, põe no veículo, fica guardado e não cobra de novo', () => {
  const { guarda, caixa } = nova();
  assert.ok(caixa.levar('desenho', 'raio', 'carro'));
  assert.deepEqual([guarda.data.cash, guarda.data.art, guarda.data.items], [400, 'raio', ['desenho:raio']]);
  assert.equal(caixa.levar('desenho', 'raio', 'carro'), false);
  assert.equal(caixa.levar('desenho', 'chamas', 'carro'), false); // falta dinheiro
  assert.equal(caixa.levar('desenho', 'geada', 'carro'), false); // só na história
  assert.equal(caixa.levar('desenho', 'liso', 'carro'), false); // é de graça
  assert.equal(caixa.levar('desenho', 'nada', 'carro'), false);
  assert.equal(guarda.data.cash, 400);
  const again = new Guarda();
  assert.deepEqual([again.data.art, again.data.items], ['raio', ['desenho:raio']]);
});

caso('peça de carroceria é de cada tipo, e liga e desliga', () => {
  const { guarda, caixa } = nova({ cash: 3000 });
  assert.ok(caixa.levar('kit', 'larga', 'carro'));
  assert.ok(dono(guarda.data.items, 'kit', 'larga', 'carro'));
  assert.ok(!dono(guarda.data.items, 'kit', 'larga', 'caminhonete'));
  assert.ok(caixa.levar('kit', 'asa', 'carro'));
  assert.deepEqual(guarda.data.kits.carro, ['larga', 'asa']);
  guarda.set(usar(guarda.data, 'kit', 'larga', 'carro'));
  assert.deepEqual(guarda.data.kits, { carro: ['asa'], caminhonete: [], moto: [] });
  assert.ok(caixa.levar('aro', 'favo', 'carro'));
  assert.deepEqual(guarda.data.aros, { carro: 'favo', caminhonete: 'fabrica' });
});

caso('a aparência junta tudo do jeito que o desenho espera', () => {
  const base = aparencia(VISUAL, 'carro', 'pioneiro');
  assert.deepEqual(base, { a: '#7ed321', b: '#16341a', c: '#f2f5ea', rim: '#f4f4f0', art: 0, badge: 'nenhum', style: null, glow: null, kit: [] });
  const cheia = { ...VISUAL, paint: 'noite', art: 'vento', badge: 'asa', rim: 'ouro', glow: 'rosa', aros: { carro: 'disco', caminhonete: 'seis' }, kits: { carro: [], caminhonete: ['luz'], moto: ['baus'] } };
  const c = aparencia(cheia, 'caminhonete', 'mula');
  assert.deepEqual([c.a, c.art, c.badge, c.rim, c.style, c.glow, c.kit], ['#15181e', 12, 'asa', '#d99f16', 1, '#ff2f9a', ['luz']]);
  assert.equal(aparencia(cheia, 'moto', 'trilheira').style, null);
});

caso('toda parte da página sabe onde a escolha fica guardada', () => {
  for (const p of PARTES) assert.ok(p.key in VISUAL, p.id);
  assert.ok(PARTES.every((p) => p.list('carro').length > 0));
});

console.log(`${n} casos certos`);
