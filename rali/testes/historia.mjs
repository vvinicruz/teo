/** o modo história: o roteiro fecha, cada meta se ganha e se perde por conta certa, e o progresso não paga duas vezes. uso: node testes/historia.mjs */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const disco = new Map();
globalThis.localStorage = { getItem: (k) => disco.get(k) ?? null, setItem: (k, v) => disco.set(k, String(v)), removeItem: (k) => disco.delete(k) };

const { Acidente, CENA } = await import('../js/acidente.js');
const { CAPITULOS, ETAPAS, GENTE, PASSADO, etapa, etapasDe, lerHistoria } = await import('../js/capitulos.js');
const { Caixa } = await import('../js/caixa.js');
const { Guarda } = await import('../js/guarda.js');
const { Historia } = await import('../js/historia.js');
const { Missao, alivio, frase, meta } = await import('../js/missao.js');
const { MODELOS } = await import('../js/modelos.js');
const { Radio } = await import('../js/radio.js');
const { RIVAIS, rivalDe } = await import('../js/rivais.js');
const { Race } = await import('../js/race.js');
const { MAPS, findRoute } = await import('../js/routes.js');
const { buildTrack } = await import('../js/track.js');
const { ITENS, marca } = await import('../js/visual.js');

let bad = 0;
const caso = (nome, fn) => {
  disco.clear();
  try {
    fn();
    console.log('ok', nome);
  } catch (e) {
    bad++;
    console.log('FALHOU', nome, '\n  ', e.message);
  }
};
const nova = (dados = {}) => {
  const guarda = new Guarda(dados);
  const caixa = new Caixa(guarda);
  return { guarda, caixa, h: new Historia(guarda, caixa) };
};
/** tudo o que alguém fala em uma etapa. */
const falas = (e) => [...(e.antes ?? []), ...(e.escuro ?? []), ...(e.depois ?? []), ...(e.perdeu ?? []), ...(e.final ?? []), ...Object.values(e.radio ?? {}), ...(e.pista ?? []).map((p) => p.slice(1))];

// ------------------------------------------------------------------ roteiro

caso('cinco capítulos, de carro, caminhonete e, por último, moto, cada um fechado por um duelo', () => {
  assert.deepEqual(CAPITULOS.map((c) => c.type), ['carro', 'carro', 'caminhonete', 'caminhonete', 'moto']);
  assert.deepEqual(CAPITULOS.map((c) => c.rival), RIVAIS.map((r) => r.id));
  assert.equal(ETAPAS[0].kind, 'prologo');
  assert.deepEqual(ETAPAS.slice(1).map((e) => e.cap), [0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4]);
  CAPITULOS.forEach((c, i) => {
    const all = etapasDe(i);
    assert.ok(all.length >= 3, c.name);
    assert.ok(all.every((e) => e.type === c.type), `${c.name}: tipo de veículo`);
    assert.equal(all.at(-1).kind, 'duelo');
    assert.equal(all.at(-1).goal.rival, c.rival);
    assert.ok(all.slice(0, -1).every((e) => e.kind === 'missao'));
    assert.ok(PASSADO[c.rival].length > 80, `${c.rival} tem história`);
  });
});

caso('cada etapa corre num percurso que existe, e tem nome, conversa antes e depois e o que dizer a quem perde', () => {
  assert.equal(new Set(ETAPAS.map((e) => e.id)).size, ETAPAS.length);
  for (const e of ETAPAS) {
    assert.ok(MAPS.find((m) => m.id === e.map)?.routes.some((r) => r.id === e.route), `${e.id}: ${e.map}/${e.route}`);
    assert.ok(e.antes.length >= 2, e.id);
    if (e.kind === 'prologo') continue;
    assert.ok(e.depois.length >= 1 && e.perdeu.length >= 1, e.id);
    assert.ok(e.prize > 0, e.id);
  }
  assert.ok(etapa('acidente').escuro.length >= 4);
  assert.ok(ETAPAS.at(-1).final.length >= 5, 'todo mundo aparece no fim');
});

caso('as falas são de gente que existe, em minúsculas, curtas para a caixa e com um humor que o retrato sabe fazer', () => {
  const rostos = readFileSync(new URL('../js/retratos.js', import.meta.url), 'utf8');
  for (const e of ETAPAS) {
    for (const [quem, texto, humor = 'calmo'] of falas(e)) {
      assert.ok(GENTE[quem], `${e.id}: ${quem}`);
      assert.ok(texto.length <= 130, `${e.id}: ${texto.length} letras em "${texto}"`);
      assert.equal(texto, texto.toLowerCase(), e.id);
      assert.ok(new RegExp(`\\b${humor}: `).test(rostos), `${e.id}: humor ${humor}`);
    }
  }
  for (const id of Object.keys(GENTE)) if (GENTE[id].retrato) assert.ok(new RegExp(`\\n  ${id}: `).test(rostos), `falta o rosto de ${id}`);
});

caso('as missões pedem derrapagem, duas rodas na caminhonete, salto, empinada, finos, pontos e relógio', () => {
  const tipos = (type) => ETAPAS.filter((e) => e.type === type && e.kind === 'missao').map((e) => e.goal.type);
  assert.deepEqual(tipos('carro'), ['lado', 'chegar', 'finos', 'chegar']);
  assert.deepEqual(tipos('caminhonete'), ['borda', 'salto', 'chegar', 'chegar']);
  assert.deepEqual(tipos('moto'), ['empina', 'pontos']);
  assert.ok(MAPS.find((m) => m.id === 'chapada').routes.find((r) => r.id === etapa('rampa').route).path.includes('!mega'));
});

// ------------------------------------------------------------------ metas

caso('o difícil pede mais do que o médio, e o médio mais do que o fácil', () => {
  for (const e of ETAPAS) {
    if (!e.goal) continue;
    const m = [0, 1, 2].map((level) => meta(e.goal, level));
    if (m[0].value) assert.ok(m[0].value < m[1].value && m[1].value < m[2].value, e.id);
    if (m[0].time) assert.ok(m[0].time > m[1].time && m[1].time > m[2].time, e.id);
    if (m[0].hits) assert.ok(m[0].hits > m[1].hits && m[1].hits > m[2].hits, e.id);
    if (e.skill) assert.ok(e.skill[0] < e.skill[1] && e.skill[1] < e.skill[2], e.id);
    for (const x of m) assert.ok(!/undefined|NaN|null/.test(frase(x)), frase(x));
  }
});

caso('quem tenta muito recebe uma meta mais leve, até um limite', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 40].map(alivio), [0, 0, 1, 2, 3, 3, 3]);
  for (const e of ETAPAS.filter((x) => x.goal && x.kind === 'missao')) {
    const a = meta(e.goal, 1);
    const b = meta(e.goal, 1, 9);
    assert.ok(!a.eased && b.eased, e.id);
    if (a.value) assert.ok(b.value < a.value && b.value > 0, e.id);
    if (a.time) assert.ok(b.time > a.time, e.id);
    if (a.hits) assert.ok(b.hits > a.hits, e.id);
  }
});

/** uma corrida de mentira, só com o que a missão olha. */
const pista = (mega) => ({ state: 'corrida', clock: 10, done: [null, null], cars: [{ s: 0 }, { s: 0 }], player: { s: 0, x: 0, z: 0, airTime: 0 }, track: { mega } });
const truques = (o = {}) => ({ spent: {}, on: {}, total: 0, view: () => null, ...o });

caso('derrapagem soma, empinada e duas rodas têm de ser seguidas', () => {
  const lado = new Missao({ type: 'lado', value: 8 });
  lado.step(pista(), truques({ spent: { derrapagem: 5 } }), 0.1);
  assert.equal(lado.state, 'vale');
  lado.step(pista(), truques({ spent: { derrapagem: 8.1 } }), 0.1);
  assert.equal(lado.state, 'feita');
  for (const [type, key] of [['borda', 'edge'], ['empina', 'wheelie']]) {
    const m = new Missao({ type, value: 4 });
    for (const t of [1, 2, 3]) m.step(pista(), truques({ on: { [key]: { t } } }), 0.1);
    m.step(pista(), truques(), 0.1);
    m.step(pista(), truques({ on: { [key]: { t: 2 } } }), 0.1);
    assert.equal(m.state, 'vale', `${type}: duas vezes três segundos não valem quatro seguidos`);
    assert.equal(m.view(pista()).now, '3,0');
    m.step(pista(), truques({ on: { [key]: { t: 4 } } }), 0.1);
    assert.equal(m.state, 'feita', type);
  }
});

caso('o salto conta do chão ao chão, e passar da rampa sem chegar lá encerra', () => {
  const race = pista({ s0: 100, lip: 150 });
  const m = new Missao({ type: 'salto', value: 80 });
  const voa = (z, airTime) => {
    Object.assign(race.player, { z, s: z, airTime });
    m.step(race, truques(), 0.1);
  };
  voa(140, 0);
  voa(151, 0.1);
  voa(200, 1);
  assert.equal(m.state, 'vale');
  voa(235, 0);
  assert.equal(m.state, 'feita');
  const curto = new Missao({ type: 'salto', value: 80 });
  const r2 = pista({ s0: 100, lip: 150 });
  for (const [z, a] of [[151, 0.1], [185, 1], [200, 0]]) {
    Object.assign(r2.player, { z, s: z, airTime: a });
    curto.step(r2, truques(), 0.1);
  }
  assert.equal(curto.state, 'falhou');
  assert.match(curto.why, /49 metros/);
});

caso('fino no trânsito soma, e acertar o público tira um', () => {
  const race = pista();
  const m = new Missao({ type: 'finos', value: 3 });
  const fino = { type: 'raspa', what: 'transito' };
  m.happen(fino, race);
  m.happen(fino, race);
  m.happen({ type: 'raspa', what: 'pedra' }, race);
  m.happen({ type: 'publico', car: race.player }, race);
  assert.equal(m.value, 1);
  m.happen(fino, race);
  m.happen(fino, race);
  assert.equal(m.state, 'feita');
});

caso('entrega: o tempo acaba, a batida leve não conta e a mesma batida não conta duas vezes', () => {
  const race = pista();
  const m = new Missao({ type: 'chegar', time: 100, hits: 2 });
  const bate = (power) => m.happen({ type: 'bate', car: race.player, what: 'pedra', power }, race);
  bate(1);
  assert.equal(m.hits, 0);
  bate(9);
  bate(9);
  assert.equal(m.hits, 1);
  for (let i = 0; i < 2; i++) {
    m.step(race, truques(), 1);
    bate(9);
  }
  assert.equal(m.state, 'falhou');
  assert.equal(m.why, 'bateu demais');
  const tarde = new Missao({ type: 'chegar', time: 100 });
  tarde.step({ ...race, clock: 101 }, truques(), 0.1);
  assert.equal(tarde.why, 'o tempo acabou');
  const boa = new Missao({ type: 'chegar', time: 100, hits: 2 });
  boa.finish(race, 0);
  assert.equal(boa.state, 'feita');
});

caso('duelo: ganha quem cruza antes, e quem não chegou perdeu', () => {
  const fim = (done) => {
    const m = new Missao({ type: 'vencer', rival: 'tico' });
    m.finish({ ...pista(), done }, 0);
    return m;
  };
  assert.equal(fim([100, null]).state, 'feita');
  assert.equal(fim([100, 104]).state, 'feita');
  assert.equal(fim([100, 100]).state, 'feita', 'empate é de quem joga');
  assert.equal(fim([104, 100]).state, 'falhou');
  assert.equal(fim([104, 100]).why, 'tico geada chegou antes');
});

caso('pontos: a última sequência ainda conta na chegada, e a falta é dita em número', () => {
  const m = new Missao({ type: 'pontos', value: 1500 });
  m.finish(pista(), 1500);
  assert.equal(m.state, 'feita');
  const f = new Missao({ type: 'pontos', value: 1500 });
  f.finish(pista(), 1200);
  assert.equal(f.why, 'faltaram 300 pontos');
});

// ------------------------------------------------------------------ progresso

caso('a história inteira: cada vitória abre a próxima, os cinco entregam a chave e a marca, e no fim ela acaba', () => {
  const { guarda, h } = nova();
  let cash = guarda.data.cash;
  for (const e of ETAPAS) {
    assert.equal(h.now, e);
    const mounted = h.mount(e.id);
    assert.equal(mounted.again, false);
    assert.equal(mounted.ride.type ?? e.type, e.type);
    assert.equal(mounted.field.length, mounted.looks.length);
    assert.equal(mounted.field.length, e.kind === 'duelo' ? 1 + (e.junto?.length ?? 0) : 0, e.id);
    assert.equal(!!mounted.hero, e.kind === 'prologo');
    const out = h.settle(e, true);
    if (e.kind === 'duelo') {
      const r = rivalDe(e.goal.rival);
      assert.equal(out.key, r.model);
      assert.ok(guarda.owns(r.model));
      assert.deepEqual(out.marks, marca(r.id));
      assert.ok(out.marks.every((k) => ITENS.get(k) && guarda.data.items.includes(k)));
      assert.equal(guarda.data.models[r.type], MODELOS[r.type].filter((m) => guarda.owns(m.id)).sort((a, b) => b.price - a.price)[0].id, 'fica em uso o melhor');
    }
    assert.ok(guarda.data.cash >= cash + (e.prize ?? 0) * 0.5, `${e.id} paga`);
    cash = guarda.data.cash;
    assert.equal(out.last, e === ETAPAS.at(-1));
  }
  assert.ok(h.over && h.now === null);
  assert.deepEqual(CAPITULOS.map((_, i) => h.chapter(i)), CAPITULOS.map(() => 'feito'));
});

caso('perder não paga e não anda: só conta a tentativa, que alivia a meta e o rival', () => {
  const { guarda, h } = nova({ historia: { at: 3, far: 3, fails: 0 }, level: 1 });
  const antes = h.mount('tico').field[0].skill;
  const cash = guarda.data.cash;
  for (let i = 0; i < 4; i++) assert.equal(h.settle(etapa('tico'), false), null);
  assert.equal(guarda.data.historia.fails, 4);
  assert.equal(guarda.data.cash, cash);
  assert.equal(h.at, 3);
  assert.ok(h.mount('tico').field[0].skill < antes);
  h.settle(etapa('tico'), true);
  assert.equal(guarda.data.historia.fails, 0);
});

caso('repetir paga um quarto, não anda e não dá a chave outra vez', () => {
  const { guarda, h } = nova();
  for (const e of ETAPAS.slice(0, 4)) h.settle(e, true);
  const at = h.at;
  const first = nova({ historia: { at: 3, far: 3 } }).h.prize(etapa('tico'));
  const out = h.settle(etapa('tico'), true);
  assert.equal(h.at, at);
  assert.ok(Math.abs(out.prize - first / 4) <= 10, `${out.prize} de ${first}`);
  assert.equal(out.key, null);
  assert.equal(out.gift, 0);
  assert.deepEqual(out.marks, []);
  assert.equal(h.mount('tico').again, true);
  h.settle(etapa('gelo'), false);
  assert.equal(guarda.data.historia.fails, 0, 'perder uma repetição não mexe na etapa da vez');
});

caso('quem já tinha comprado o veículo do rival recebe em dinheiro, uma vez só', () => {
  const { h } = nova({ historia: { at: 3, far: 3 }, owned: ['pipoca'] });
  const out = h.settle(etapa('tico'), true);
  assert.equal(out.key, null);
  assert.ok(out.gift > 0);
  h.restart();
  for (const e of ETAPAS.slice(0, 3)) h.settle(e, true);
  assert.equal(h.settle(etapa('tico'), true).gift, 0);
});

caso('recomeçar volta ao acidente sem tirar nada da pessoa, e o que já foi pago não volta a pagar inteiro', () => {
  const { guarda, h } = nova();
  for (const e of ETAPAS.slice(0, 7)) h.settle(e, true);
  const { cash, owned, items } = guarda.data;
  h.restart();
  assert.equal(h.now.id, 'acidente');
  assert.equal(guarda.data.cash, cash);
  assert.deepEqual(guarda.data.owned, owned);
  assert.deepEqual(guarda.data.items, items);
  h.settle(ETAPAS[0], true);
  const again = h.settle(etapa('gelo'), true);
  assert.ok(again.prize < etapa('gelo').prize / 2, String(again.prize));
});

caso('no primeiro capítulo corre-se com o carro velho da oficina; depois, com o que a pessoa escolher', () => {
  const { h } = nova({ historia: { at: 1 }, owned: ['cometa'], models: { carro: 'cometa', caminhonete: 'boi', moto: 'cutia' } });
  assert.equal(h.mount('gelo').ride.model, 'pioneiro');
  assert.equal(h.mount('finos').ride.model, 'cometa');
  assert.equal(h.mount('acidente').hero.model, 'cometa');
});

caso('o progresso guardado com defeito não quebra a página', () => {
  for (const raw of [null, undefined, 3, 'x', {}, { at: -4 }, { at: 2.5 }, { at: 'dois', far: null }]) assert.deepEqual(lerHistoria(raw), { at: 0, fails: 0, far: 0 });
  assert.deepEqual(lerHistoria({ at: 999, fails: 999, far: 1 }), { at: ETAPAS.length, fails: 99, far: ETAPAS.length });
  assert.deepEqual(lerHistoria({ at: 4, fails: 2, far: 9 }), { at: 4, fails: 2, far: 9 });
});

// ------------------------------------------------------------------ rádio

caso('no rádio cada fala sai uma vez, no lugar dela, sem uma por cima da outra', () => {
  const race = { ...pista(), clock: 0, solo: false, progress: () => race.at, at: 0 };
  race.cars = [race.player, { s: 30 }];
  const radio = new Radio(etapa('tico'), race, null);
  const heard = [];
  for (let t = 0; t < 180; t += 0.1) {
    race.clock = t;
    race.at = t / 180;
    race.player.s = t * 20;
    race.cars[1].s = t < 60 ? race.player.s + 30 : race.player.s - 30;
    const line = radio.step(0.1);
    if (line) heard.push([t, line[1]]);
  }
  const { larga, passou, meio, fim } = etapa('tico').radio;
  assert.deepEqual(heard.map((h) => h[1]), [larga, passou, meio, fim].map((l) => l[1]));
  for (let i = 1; i < heard.length; i++) assert.ok(heard[i][0] - heard[i - 1][0] >= 5.9);
  const p = etapa('acidente');
  assert.ok(p.pista.length >= 3 && p.pista.every((l, i) => !i || l[0] > p.pista[i - 1][0]), 'as falas do acidente têm lugar na pista');
});

caso('no acidente o carro sabe em que metro da pista está, e para sempre no mesmo lugar, de rodas para o ar, dentro da estrada', () => {
  const { map, route } = findRoute('mata', 'temporal');
  const track = buildTrack(map, route);
  const ends = [];
  for (const dt of [1 / 60, 1 / 30, 0.1]) {
    const race = new Race(track, { level: 1 });
    race.roll(CENA.bate - 60, 30);
    const cena = new Acidente(race);
    const car = race.player;
    for (let t = 0; t < 40 && !cena.done; t += dt) {
      cena.step(dt);
      for (const k of ['x', 'y', 'z', 'yaw', 'pitch', 'roll', 's', 'd', 'speed']) assert.ok(Number.isFinite(car[k]), `${k} = ${car[k]} em ${cena.t.toFixed(2)} s`);
      const p = track.locate(car.x, car.z, {}, 4);
      assert.ok(Math.abs(car.s - p.i) <= 3, `diz ${car.s}, está em ${p.i}`);
    }
    assert.ok(cena.done, 'a cena acaba');
    assert.ok(cena.bloco.u[1] < -0.97, 'parou de rodas para o ar');
    const { i, d } = track.locate(car.x, car.z, {}, 4);
    assert.ok(Math.abs(d) < 3.2, `parou a ${d.toFixed(1)} m do meio da pista`);
    ends.push([i, d]);
  }
  for (const [i, d] of ends) assert.ok(Math.hypot(i - ends[0][0], d - ends[0][1]) < 1.2, `lugares diferentes: ${JSON.stringify(ends)}`);
});

if (bad) process.exit(1);
console.log('historia ok');
