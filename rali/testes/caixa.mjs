/** o dinheiro do jogo: abrir a conta, prêmios, compra, peças e o que não pode acontecer. uso: node testes/caixa.mjs */
import assert from 'node:assert/strict';

const disco = new Map();
globalThis.localStorage = { getItem: (k) => disco.get(k) ?? null, setItem: (k, v) => disco.set(k, String(v)) };

const { Caixa, POR_CONQUISTA, completo, dinheiro, premio, troco } = await import('../js/caixa.js');
const { Trofeus } = await import('../js/conquistas.js');
const { Guarda } = await import('../js/guarda.js');
const { EXTRAS, MODELOS, NIVEL_MAX, PECAS, TIPOS, TODOS } = await import('../js/modelos.js');

const nova = (dados = {}) => {
  disco.clear();
  disco.set('rali:v1', JSON.stringify(dados));
  const guarda = new Guarda();
  return { guarda, caixa: new Caixa(guarda) };
};
let n = 0;
const caso = (nome, fn) => {
  fn();
  n++;
  console.log('ok', nome);
};

caso('quem nunca jogou começa sem nada, e só com os de fábrica', () => {
  const { guarda, caixa } = nova();
  assert.equal(caixa.saldo, 0);
  assert.deepEqual(TODOS.filter((m) => guarda.owns(m.id)).map((m) => m.id), TIPOS.map((t) => MODELOS[t][0].id));
});

caso('quem já jogava recebe uma vez só pelas taças e conquistas que tinha', () => {
  const dados = { best: { 'serra/bosque': { time: 90, position: 1 }, 'serra/lago': { time: 100, position: 2 }, 'mata/rio/moto': { time: 100, position: 3 }, 'chapada/poeira': { time: 90, position: 4 } }, feitos: ['voo', 'veloz'] };
  const { guarda, caixa } = nova(dados);
  assert.equal(caixa.saldo, 150 + 100 + 50 + 2 * POR_CONQUISTA);
  caixa.ganhar(50);
  const antes = caixa.saldo;
  assert.equal(new Caixa(new Guarda()).saldo, antes, 'abrir de novo não paga outra vez');
  assert.ok(guarda.data.cash === antes);
});

caso('uma taça conta uma vez, mesmo ganha com dois veículos', () => {
  const { caixa } = nova({ best: { 'serra/bosque': { time: 90, position: 2 }, 'serra/bosque/moto': { time: 95, position: 1 } } });
  assert.equal(caixa.saldo, 150);
});

caso('prêmio cresce com a posição e com o ritmo', () => {
  for (const l of [0, 1, 2]) for (const p of [2, 3, 4]) assert.ok(premio(p, l) < premio(p - 1, l));
  for (const p of [1, 2, 3, 4]) assert.ok(premio(p, 0) < premio(p, 1) && premio(p, 1) < premio(p, 2));
  assert.equal(dinheiro(1250), '$\u00a01.250');
  assert.equal(dinheiro(980), '$\u00a0980');
  assert.equal(dinheiro(1234567), '$\u00a01.234.567');
  assert.equal(troco(1009), 100);
  assert.equal(troco(1009, true), 50);
  // empinar a corrida toda não pode pagar um veículo por vez
  assert.equal(troco(4000), 400);
  assert.equal(troco(16000), 800);
  assert.equal(troco(100000), 1640);
});

caso('conquista nova paga na hora, e só uma vez', () => {
  const { guarda, caixa } = nova();
  const t = new Trofeus(guarda, () => caixa.ganhar(POR_CONQUISTA));
  t.give('voo');
  t.give('voo');
  assert.equal(caixa.saldo, POR_CONQUISTA);
});

caso('só compra com dinheiro, uma vez, e o comprado já entra em uso', () => {
  const { guarda, caixa } = nova();
  const m = MODELOS.moto[1];
  assert.equal(caixa.comprar(m.id), false);
  caixa.ganhar(m.price + 70);
  assert.equal(caixa.comprar(m.id), true);
  assert.equal(caixa.saldo, 70);
  assert.equal(guarda.data.models.moto, m.id);
  assert.equal(guarda.data.models.carro, MODELOS.carro[0].id, 'os outros tipos não mudam');
  caixa.ganhar(m.price);
  assert.equal(caixa.comprar(m.id), false, 'não compra duas vezes');
  assert.equal(caixa.comprar('nada'), false);
  const outra = new Guarda();
  assert.ok(outra.owns(m.id) && outra.data.models.moto === m.id, 'continua seu ao abrir de novo');
});

caso('peças: preço sobe, para no máximo e não sai para quem não é dono', () => {
  const { guarda, caixa } = nova({ cash: 1e6 });
  const [base, caro] = [MODELOS.carro[0], MODELOS.carro[5]];
  assert.equal(caixa.melhorar(caro.id, 0), 0);
  assert.equal(caixa.saldo, 1e6);
  PECAS.forEach((_, i) => {
    let last = 0;
    for (let l = 1; l <= NIVEL_MAX; l++) {
      const price = caixa.preco(base.id, i);
      assert.ok(price > last && price < caixa.preco(caro.id, i) * 6);
      last = price;
      const before = caixa.saldo;
      assert.equal(caixa.melhorar(base.id, i), l);
      assert.equal(caixa.saldo, before - price);
    }
    assert.equal(caixa.preco(base.id, i), null);
    assert.equal(caixa.melhorar(base.id, i), 0);
  });
  assert.ok(completo(guarda.data.parts[base.id]) && !completo(guarda.data.parts[caro.id]));
  assert.ok(completo(new Guarda().data.parts[base.id]), 'continua melhorado ao abrir de novo');
});

caso('turbo e nitro: o nitro só depois do turbo, param no máximo e continuam ao abrir de novo', () => {
  const { guarda, caixa } = nova({ cash: 1e6 });
  const [turbo, nitro] = EXTRAS.map((e, i) => i);
  const id = MODELOS.moto[0].id;
  assert.equal(caixa.falta(id, turbo), null);
  assert.equal(caixa.falta(id, nitro), 'turbo');
  assert.equal(caixa.instalar(id, nitro), 0, 'nitro sem turbo não instala');
  assert.equal(caixa.instalar(MODELOS.moto[3].id, turbo), 0, 'nem em moto que não é sua');
  assert.equal(caixa.saldo, 1e6);
  for (const i of [turbo, nitro]) {
    for (let l = 1; l <= NIVEL_MAX; l++) {
      const price = caixa.precoExtra(id, i);
      const before = caixa.saldo;
      assert.equal(caixa.instalar(id, i), l);
      assert.equal(caixa.saldo, before - price);
    }
    assert.equal(caixa.precoExtra(id, i), null);
    assert.equal(caixa.instalar(id, i), 0);
  }
  const outra = new Guarda();
  assert.deepEqual([outra.ride('moto').spec.turbo, outra.ride('moto').spec.nitro], [NIVEL_MAX, NIVEL_MAX]);
  assert.ok(!outra.ride('carro').spec.nitro, 'só no modelo em que foi instalado');
  assert.deepEqual(guarda.data.parts, {}, 'as peças são outra coisa');
});

caso('sem saldo não melhora nada', () => {
  const { guarda, caixa } = nova({ cash: 100 });
  assert.equal(caixa.melhorar('pioneiro', 0), 0);
  assert.equal(caixa.instalar('pioneiro', 0), 0);
  assert.equal(caixa.saldo, 100);
  assert.deepEqual(guarda.data.parts, {});
});

caso('conta estragada no aparelho não quebra o jogo', () => {
  for (const cash of [-5, 'mil', NaN, {}, Infinity]) {
    const { caixa } = nova({ cash });
    assert.ok(Number.isInteger(caixa.saldo) && caixa.saldo >= 0, String(cash));
  }
  assert.equal(nova({ cash: 12.7 }).caixa.saldo, 12);
});

// quanto custa chegar em cada coisa, em corridas vencidas na disputa e sem nenhuma manobra
for (const t of TIPOS) console.log(t, MODELOS[t].slice(1).map((m) => `${m.name} ${(m.price / premio(1, 1)).toFixed(1)}`).join(', '), 'vitórias');
console.log(`${n} casos certos`);
