/** o campeonato: pontos, desempate, prêmio, o que fica guardado e um inteiro corrido na pista por uma pessoa comum. uso: node testes/campeonato.mjs */
import assert from 'node:assert/strict';

const disco = new Map();
globalThis.localStorage = { getItem: (k) => disco.get(k) ?? null, setItem: (k, v) => disco.set(k, String(v)) };

const { Ajuda } = await import('../js/ajuda.js');
const { Caixa } = await import('../js/caixa.js');
const { Campeonato, PONTOS, lerCopa, premios, somar } = await import('../js/campeonato.js');
const { CONQUISTAS, Trofeus, titles } = await import('../js/conquistas.js');
const { Guarda } = await import('../js/guarda.js');
const { montar } = await import('../js/modelos.js');
const { Race, STEP } = await import('../js/race.js');
const { MAPS } = await import('../js/routes.js');
const { buildTrack } = await import('../js/track.js');
const { populate } = await import('../js/world.js');
const { JEITOS, pessoa } = await import('./pessoa.mjs');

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
const novo = (dados = {}) => {
  const g = new Guarda(dados);
  return { g, copa: new Campeonato(g) };
};
/** ordem de chegada com o jogador no lugar `p`. */
const ordem = (p, rivais = [1, 2, 3]) => [...rivais.slice(0, p - 1), 0, ...rivais.slice(p - 1)];

caso('a conta: 10, 7, 5 e 3 por chegada', () => {
  assert.deepEqual(PONTOS, [10, 7, 5, 3]);
  const s = somar([[0, 1, 2, 3], [1, 0, 3, 2]]);
  assert.deepEqual(s.map((r) => [r.i, r.points, r.gain]), [[1, 17, 10], [0, 17, 7], [3, 8, 5], [2, 8, 3]]);
  assert.deepEqual(somar([]).map((r) => r.points), [0, 0, 0, 0]);
});

caso('empate: vale quem foi melhor na última etapa', () => {
  assert.equal(somar([[1, 0, 2, 3], [0, 1, 2, 3]])[0].i, 0);
  assert.equal(somar([[0, 1, 2, 3], [1, 0, 2, 3]])[0].i, 1);
});

caso('cada mapa tem tantas etapas quantos percursos, na ordem deles', () => {
  for (const m of MAPS) {
    const { g, copa } = novo({ map: m.id, vehicle: 'moto', level: 2 });
    copa.open(m.id);
    assert.ok(!copa.running(m.id), 'sem etapa corrida ainda dá para trocar de ideia');
    m.routes.forEach((r, k) => {
      assert.equal(copa.next(m.id).id, r.id);
      const s = copa.score(m.id, ordem(1));
      assert.deepEqual([s.stage, s.total, s.points, s.done], [k + 1, m.routes.length, 10, k === m.routes.length - 1]);
      assert.equal(copa.running(m.id), !s.done);
    });
    assert.equal(copa.next(m.id), null);
    assert.equal(copa.of(m.id).best, 1);
    assert.deepEqual([copa.of(m.id).now.type, copa.of(m.id).now.level], ['moto', 2]);
    assert.equal(g.data.copas[m.id].now.runs.length, m.routes.length);
  }
});

caso('o prêmio só sai na última etapa e acompanha o ritmo dos rivais', () => {
  assert.deepEqual([0, 1, 2].map(premios), [[1750, 1050, 560], [2500, 1500, 800], [3750, 2250, 1200]]);
  const { copa } = novo({ level: 1 });
  copa.open('chapada');
  const etapas = MAPS.find((m) => m.id === 'chapada').routes.map(() => 0);
  const ganhos = etapas.map(() => copa.score('chapada', ordem(4)));
  assert.deepEqual(ganhos.map((s) => s.prize), etapas, 'último lugar não leva prêmio');
  copa.open('chapada');
  assert.deepEqual(etapas.map(() => copa.score('chapada', ordem(1)).prize), [...etapas.slice(1), 2500]);
});

caso('o melhor final não piora, e recomeçar não apaga ele', () => {
  const { copa } = novo();
  const corre = (p) => {
    copa.open('chapada');
    for (let k = 0; k < MAPS[2].routes.length; k++) copa.score('chapada', ordem(p));
  };
  corre(2);
  assert.equal(copa.of('chapada').best, 2);
  corre(4);
  assert.equal(copa.of('chapada').best, 2);
  copa.clear('chapada');
  assert.deepEqual(copa.of('chapada'), { best: 2, now: null });
  assert.equal(copa.next('chapada').id, MAPS[2].routes[0].id);
});

caso('fecha o jogo no meio e continua depois; cada mapa anda separado', () => {
  const { copa } = novo({ vehicle: 'caminhonete', level: 0 });
  copa.open('serra');
  copa.score('serra', ordem(3));
  copa.open('mata');
  const depois = novo().copa;
  assert.equal(depois.stage('serra'), 1);
  assert.equal(depois.next('serra').id, 'lago');
  assert.equal(depois.of('serra').now.type, 'caminhonete');
  assert.equal(depois.stage('mata'), 0);
  assert.equal(depois.stage('chapada'), 0);
});

caso('dado estragado ou de quem já jogava não derruba nada', () => {
  const vazio = { best: null, now: null };
  for (const ruim of [undefined, null, 7, 'x', [], {}, { best: 9 }, { now: {} }, { now: { type: 'barco', level: 1, runs: [] } }, { now: { type: 'carro', level: 5, runs: [] } },
    { now: { type: 'carro', level: 1, runs: [[0, 0, 1, 2]] } }, { now: { type: 'carro', level: 1, runs: [[0, 1, 2]] } }, { now: { type: 'carro', level: 1, runs: 'abc' } },
    { now: { type: 'toString', level: 1, runs: [] } }, { now: { type: 'carro', level: 1, runs: Array(9).fill([0, 1, 2, 3]) } }]) assert.deepEqual(lerCopa(ruim, 'serra'), vazio);
  disco.set('rali:v1', JSON.stringify({ map: 'mata', best: { 'serra/bosque': { time: 80, position: 1 } }, copas: { serra: { best: 1, now: 3 }, mata: 'oi' } }));
  const { data } = new Guarda();
  assert.deepEqual(data.copas, { serra: { best: 1, now: null }, mata: vazio, chapada: vazio, rio: vazio });
});

caso('conquistas: uma para cada mapa e a de vencer todos', () => {
  const { g, copa } = novo();
  const caixa = new Caixa(g);
  const t = new Trofeus(g, () => caixa.ganhar(100));
  const antes = caixa.saldo;
  for (const m of MAPS) {
    copa.open(m.id);
    for (const r of m.routes) copa.score(m.id, ordem(1, r.id.length % 2 ? [1, 2, 3] : [3, 1, 2]));
    t.check();
    assert.ok(t.has(`copa-${m.id}`));
  }
  assert.equal(titles(g), MAPS.length);
  assert.ok(t.has('triplice'));
  assert.equal(caixa.saldo - antes, 100 * (MAPS.length + 1));
  assert.equal(new Set(CONQUISTAS.map((c) => c.id)).size, CONQUISTAS.length);
});

caso('um campeonato inteiro na pista: a ordem de chegada bate com a posição de cada corrida', () => {
  const [, , m] = MAPS;
  const { g, copa } = novo({ map: m.id, level: 1 });
  copa.open(m.id);
  const kind = montar('carro');
  for (const route of m.routes) {
    const track = buildTrack(m, route);
    const race = new Race(track, { level: copa.of(m.id).now.level, kind, colliders: populate(track, 1).colliders });
    const guiar = pessoa(race, new Ajuda(track, kind), JEITOS.comum, 1);
    let fim = null;
    for (let n = 0; n < 36000 && !fim; n++) {
      guiar();
      race.step(STEP);
      for (const e of race.drain()) if (e.type === 'chegada') fim = e;
    }
    assert.ok(fim, `${route.id} não terminou`);
    // a mesma conta da classificação do jogo: tempo de quem chegou, previsão de quem ainda corre
    const rows = race.cars.map((c, i) => ({ i, time: race.done[i] ?? race.clock + Math.max(0, track.finishS - c.s) / Math.min(38, Math.max(20, c.speed)) })).sort((a, b) => a.time - b.time);
    const s = copa.score(m.id, rows.map((r) => r.i));
    assert.equal(rows.findIndex((r) => r.i === 0) + 1, fim.position, `${route.id}: posição`);
    assert.equal(s.points, PONTOS[fim.position - 1]);
  }
  const final = somar(copa.of(m.id).now.runs);
  assert.equal(final.reduce((sum, r) => sum + r.points, 0), 25 * m.routes.length);
  console.log(`   ${final.map((r) => `${['você', 'azul', 'branco', 'vermelho'][r.i]} ${r.points}`).join(', ')}`);
  assert.equal(g.data.copas[m.id].best, final.findIndex((r) => r.i === 0) + 1);
});

console.log(bad ? `\n${bad} problema(s)` : '\ncampeonato ok');
process.exit(bad ? 1 : 0);
