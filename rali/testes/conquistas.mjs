/** taças e conquistas: cada uma só sai quando foi mesmo merecida, e nada se perde ao fechar a página. */
import assert from 'node:assert/strict';

const caixa = new Map();
globalThis.localStorage = { getItem: (k) => caixa.get(k) ?? null, setItem: (k, v) => caixa.set(k, String(v)) };
const { BEIRADA, CONQUISTAS, EMPINADA, FININHOS, PERCURSOS, SALTAO, SALTO, SHOW, Trofeus, VELOZ, cups } = await import('../js/conquistas.js');
const { Guarda } = await import('../js/guarda.js');
const { TODOS } = await import('../js/modelos.js');
const { Ajuda } = await import('../js/ajuda.js');
const { Race, STEP } = await import('../js/race.js');
const { MAPS, findRoute } = await import('../js/routes.js');
const { buildTrack } = await import('../js/track.js');
const { VEICULOS } = await import('../js/veiculos.js');
const { JEITOS, pessoa } = await import('./pessoa.mjs');

const abre = (dados) => {
  if (dados) caixa.set('rali:v1', JSON.stringify(dados));
  const g = new Guarda();
  return [g, new Trofeus(g)];
};
const zero = () => {
  caixa.clear();
  return abre();
};
/** corrida de verdade, parada depois da largada, para cada caso mexer no que quiser. */
const pista = (mapa = 'serra', rota = 'bosque', opt = {}) => {
  const { map, route } = findRoute(mapa, rota);
  const race = new Race(buildTrack(map, route), { level: 0, ...opt, kind: VEICULOS[opt.kind ?? 'carro'] });
  race.state = 'corrida';
  return race;
};
/** põe todo mundo em lugares da pista: [jogador, rival, rival, rival], de 0 a 1. */
const poe = (race, ...onde) => race.cars.forEach((c, i) => c.place(race.track.startS + (race.track.finishS - race.track.startS) * onde[i], 0, 20));
const chega = (g, t, race, position, time = 90) => {
  race.state = 'chegada';
  const { map, route } = race.track;
  return t.finish({ position, ...g.record(map.id, route.id, time, position) }).map((c) => c.id);
};

const casos = {
  'toda conquista tem nome, frase e meta que dá para alcançar': () => {
    assert.equal(new Set(CONQUISTAS.map((c) => c.id)).size, CONQUISTAS.length);
    for (const c of CONQUISTAS) {
      assert.ok(c.name && c.text, c.id);
      assert.equal(`${c.name}${c.text}`, `${c.name}${c.text}`.toLowerCase());
      if (c.of) assert.ok(c.goal >= 1, c.id);
    }
    assert.equal(CONQUISTAS.find((c) => c.id === 'ouro').goal, MAPS.reduce((n, m) => n + m.routes.length, 0));
  },
  'começo do zero: nada ganho, nenhuma taça': () => {
    const [g, t] = zero();
    assert.deepEqual([g.data.feitos, cups(g), t.take()], [[], 0, []]);
  },
  'quem já jogava recebe o que tinha feito, sem fila de avisos': () => {
    const [g, t] = abre({ best: { 'mata/rio': { time: 98, position: 2 }, 'serra/bosque': { time: 91, position: 1 }, 'serra/bosque/moto': { time: 95, position: 3 } } });
    assert.deepEqual(g.data.feitos, ['chegada', 'podio', 'vitoria']);
    assert.equal(cups(g), 2);
    assert.equal(g.place('serra', 'bosque'), 1);
    assert.equal(g.place('mata', 'rio'), 2);
    assert.equal(g.place('mata', 'temporal'), null);
    assert.deepEqual(t.take(), []);
  },
  'primeira corrida em quarto lugar: só a bandeirada': () => {
    const [g, t] = zero();
    const race = pista();
    t.begin(race);
    t.happen({ type: 'bate', car: race.player, power: 6, what: 'toras' });
    t.step('perto', true);
    assert.deepEqual(chega(g, t, race, 4), ['chegada']);
    assert.equal(cups(g), 0);
  },
  'vitória dá taça, e o resultado fica guardado ao fechar a página': () => {
    const [g, t] = zero();
    const race = pista();
    poe(race, 0.99, 0.5, 0.5, 0.5);
    t.begin(race);
    t.happen({ type: 'bate', car: race.player, power: 6, what: 'toras' });
    t.step('perto', true);
    assert.deepEqual(chega(g, t, race, 1), ['chegada', 'podio', 'vitoria']);
    const [outra, u] = abre();
    assert.deepEqual([outra.data.feitos, cups(outra), u.take()], [['chegada', 'podio', 'vitoria'], 1, []]);
  },
  'pista limpa: raspar de leve pode, bater, cair ou voltar para a pista não': () => {
    for (const [e, limpa] of [
      [null, true], [{ type: 'bate', power: 1.1, what: 'carro' }, true], [{ type: 'bate', power: 5, what: 'muda' }, true],
      [{ type: 'bate', power: 3, what: 'carro' }, false], [{ type: 'bate', power: 1.3, what: 'pedra' }, false],
      [{ type: 'tombo', power: 9 }, false], [{ type: 'volta' }, false],
    ]) {
      const [g, t] = zero();
      const race = pista();
      t.begin(race);
      if (e) t.happen({ car: race.player, ...e });
      t.step('perto', true);
      assert.equal(chega(g, t, race, 4).includes('limpa'), limpa, JSON.stringify(e));
    }
    // batida entre dois rivais não é com você
    const [g, t] = zero();
    const race = pista();
    t.begin(race);
    t.happen({ type: 'bate', car: race.cars[1], other: race.cars[2], power: 9, what: 'carro' });
    assert.ok(chega(g, t, race, 4).includes('limpa'));
  },
  'de trás para a frente: último na metade e primeiro no fim': () => {
    for (const [meio, vale] of [[0.6, true], [0.4, false]]) {
      const [g, t] = zero();
      const race = pista();
      t.begin(race);
      poe(race, 0.51, meio, 0.6, 0.6);
      t.step('perto', true);
      poe(race, 0.99, 0.9, 0.9, 0.9);
      t.step('perto', true);
      assert.equal(chega(g, t, race, 1).includes('virada'), vale);
    }
  },
  'de ponta a ponta: perder a frente no meio do caminho zera': () => {
    for (const [susto, vale] of [[false, true], [true, false]]) {
      const [g, t] = zero();
      const race = pista();
      t.begin(race);
      for (const [eu, outro] of [[0.1, 0.12], [0.18, 0.15], [0.5, susto ? 0.52 : 0.45], [0.95, 0.9]]) {
        poe(race, eu, outro, 0.05, 0.05);
        t.step('perto', true);
      }
      assert.equal(chega(g, t, race, 1).includes('ponta'), vale);
    }
  },
  'por um triz: conta o tempo do segundo, não a distância': () => {
    for (const [atras, vale] of [[6, true], [30, false]]) {
      const [g, t] = zero();
      const race = pista();
      t.begin(race);
      const fim = race.track.finishS;
      race.cars.forEach((c, i) => c.place(i ? fim - atras * i : fim, 0, 25));
      assert.equal(chega(g, t, race, 1).includes('triz'), vale);
    }
  },
  'coruja, osso duro, olho na estrada e no braço': () => {
    const corre = (rota, level, mode, help, position = 1) => {
      const [g, t] = zero();
      const race = pista('serra', rota, { level });
      t.begin(race);
      t.step(mode, help);
      return chega(g, t, race, position);
    };
    const tem = (list, ...ids) => ids.map((id) => list.includes(id));
    const ids = ['noite', 'campeao', 'dentro', 'braco'];
    assert.deepEqual(tem(corre('aurora', 2, 'capo', 'desligada'), ...ids), [true, true, true, true]);
    assert.deepEqual(tem(corre('bosque', 1, 'perto', 'leve'), ...ids), [false, false, false, false]);
    assert.deepEqual(tem(corre('aurora', 2, 'capo', 'desligada', 2), ...ids), [false, false, false, true]);
  },
  'trocar de câmera no meio da corrida perde o olho na estrada': () => {
    const [g, t] = zero();
    const race = pista();
    t.begin(race);
    for (const mode of ['capo', 'longe', 'capo']) t.step(mode, true);
    assert.ok(!chega(g, t, race, 1).includes('dentro'));
  },
  'levanta e vai: caiu e mesmo assim chegou ao pódio': () => {
    for (const [lugar, vale] of [[3, true], [4, false]]) {
      const [g, t] = zero();
      const race = pista('mata', 'rio', { kind: 'moto' });
      t.begin(race);
      t.happen({ type: 'tombo', car: race.player, power: 9 });
      assert.equal(chega(g, t, race, lugar).includes('queda'), vale);
    }
  },
  'olho vivo: só conta o obstáculo que fecha a pista e não foi encostado': () => {
    const [g, t] = zero();
    const race = pista();
    const { hazards } = race.track;
    t.begin(race);
    const toras = hazards.find((h) => h.type === 'toras');
    race.player.place(toras.s - 4, 0, 20);
    t.happen({ type: 'bate', car: race.player, power: 4, what: 'toras' });
    race.player.place(race.track.finishS, 0, 20);
    t.step('perto', true);
    t.step('perto', true);
    const fecham = hazards.filter((h) => ['tronco', 'cai', 'toras', 'pedra', 'rola'].includes(h.type)).length;
    assert.equal(g.data.soma.desvios, fecham - 1);
  },
  'voltar para a pista não conta como estrada rodada, e parar no meio guarda a soma': () => {
    const [g, t] = zero();
    const race = pista();
    t.begin(race);
    const me = race.player;
    const x = me.x;
    for (let i = 1; i <= 10; i++) {
      me.x = x + i * 2;
      t.step('perto', true);
    }
    me.x += 60;
    t.step('perto', true);
    assert.ok(Math.abs(g.data.soma.metros - 20) < 0.01, String(g.data.soma.metros));
    t.save();
    assert.ok(Math.abs(new Guarda().data.soma.metros - 20) < 0.01);
  },
  'recordes: a primeira vez não conta, melhorar conta': () => {
    const [g, t] = zero();
    for (const tempo of [100, 99, 101, 98]) {
      const race = pista();
      t.begin(race);
      chega(g, t, race, 4, tempo);
    }
    assert.equal(g.data.soma.recordes, 2);
  },
  'taça em tudo, ouro em tudo e o mapa inteiro': () => {
    const [g, t] = zero();
    PERCURSOS.forEach(({ map, route }, i) => g.record(map.id, route.id, 90, i % 3 + 1));
    t.check();
    assert.equal(cups(g), PERCURSOS.length);
    assert.ok(t.has('estante') && !t.has('ouro') && !t.has('serra'));
    for (const { map, route } of PERCURSOS) if (map.id === 'serra') g.record(map.id, route.id, 95, 1);
    t.check();
    assert.ok(t.has('serra') && !t.has('mata') && !t.has('ouro'));
    for (const { map, route } of PERCURSOS) g.record(map.id, route.id, 95, 1);
    t.check();
    assert.ok(t.has('mata') && t.has('chapada') && t.has('ouro'));
  },
  'manobras: emendar quatro diferentes, girar inteiro e empinar por muito tempo': () => {
    const [, t] = zero();
    t.begin(pista());
    t.trick({ type: 'fez', id: 'salto', mult: 3, t: 0 });
    t.trick({ type: 'fez', id: 'cavalo', mult: 1, t: 0 });
    t.trick({ type: 'fez', id: 'empinada', mult: 1, t: EMPINADA - 0.1 });
    t.trick({ type: 'guarda', points: 900, total: 900 });
    assert.deepEqual(t.take(), []);
    t.trick({ type: 'fez', id: 'raspao', mult: 4, t: 0 });
    t.trick({ type: 'fez', id: 'giro', mult: 1, t: 0 });
    t.trick({ type: 'fez', id: 'empinada', mult: 1, t: EMPINADA });
    assert.deepEqual(t.take().map((c) => c.id), ['sequencia', 'piao', 'empina']);
  },
  'duas rodas, voo de mega rampa e tanque cheio de nitro até secar': () => {
    const [, t] = zero();
    const race = pista('chapada', 'mega', { kind: 'caminhonete' });
    t.begin(race);
    t.trick({ type: 'fez', id: 'borda', mult: 1, t: BEIRADA - 0.1 });
    assert.ok(!t.has('beirada'));
    t.trick({ type: 'fez', id: 'borda', mult: 1, t: BEIRADA });
    assert.ok(t.has('beirada'));
    const me = race.player;
    const voa = (metros) => {
      const x = me.x;
      me.airTime = 0.1;
      t.step('perto', true);
      me.x = x + metros;
      me.airTime = 0;
      t.step('perto', true);
    };
    voa(SALTAO - 1);
    assert.ok(t.has('voo') && !t.has('mega'));
    voa(SALTAO + 1);
    assert.ok(t.has('mega'));
    const queima = (...tanque) => {
      for (const n of tanque) {
        me.tank = n;
        me.burn = n < tanque[0] ? 1 : 0;
        t.step('perto', true);
      }
    };
    queima(0.6, 0.3, 0);
    assert.ok(!t.has('nitro'), 'meio tanque não vale');
    queima(1, 0.5);
    me.burn = 0;
    t.step('perto', true);
    queima(0.5, 0.2, 0);
    assert.ok(!t.has('nitro'), 'soltou no meio');
    queima(1, 0.6, 0.2, 0);
    assert.ok(t.has('nitro'));
  },
  'hora do rush: cinco finos no trânsito, sem encostar em ninguém': () => {
    for (const [finos, bate, vale] of [[FININHOS, false, true], [FININHOS - 1, false, false], [FININHOS, true, false]]) {
      const [g, t] = zero();
      const race = pista('rio', 'ruas');
      t.begin(race);
      for (let i = 0; i < finos; i++) t.trick({ type: 'fez', id: 'raspao', mult: 1, t: 0 });
      if (bate) t.happen({ type: 'bate', car: race.player, power: 4, what: 'transito' });
      t.step('perto', true);
      assert.equal(chega(g, t, race, 4).includes('transito'), vale);
    }
  },
  'pontos: os de uma corrida e os de todas juntas': () => {
    const [g, t] = zero();
    t.points(SHOW - 10);
    assert.ok(!t.has('show'));
    t.points(SHOW);
    assert.ok(t.has('show') && !t.has('pontos'));
    assert.deepEqual([g.data.soma.pontos, g.data.soma.melhor], [SHOW * 2 - 10, SHOW]);
    t.points(50000);
    assert.ok(t.has('pontos'));
  },
  'garagem: comprar, encher de peça e ter todos': () => {
    const [g, t] = zero();
    t.check();
    assert.ok(!t.has('compra') && !t.has('oficina') && !t.has('colecao'));
    const loja = TODOS.filter((m) => m.price).map((m) => m.id);
    g.set({ owned: loja.slice(0, 1), parts: { [loja[0]]: [3, 3, 3, 3, 2] } });
    t.check();
    assert.ok(t.has('compra') && !t.has('oficina'));
    g.set({ parts: { [loja[0]]: [3, 3, 3, 3, 3] } });
    t.check();
    assert.ok(t.has('oficina') && !t.has('colecao'));
    g.set({ owned: loja });
    t.check();
    assert.ok(t.has('colecao'));
  },
  'dado estragado não vira conquista': () => {
    const [g] = abre({ feitos: ['voo', 'inventada', 7], soma: { metros: -5, desvios: 'x', placas: 3, outra: 9 } });
    assert.deepEqual(g.data.feitos, ['voo']);
    assert.deepEqual(g.data.soma, { metros: 0, desvios: 0, travessias: 0, placas: 3, recordes: 0, pontos: 0, melhor: 0 });
    assert.deepEqual(abre({ feitos: 'voo', soma: null })[0].data.feitos, []);
  },
  'corridas inteiras: velocidade, salto, água e desvios saem do que aconteceu na pista': () => {
    const vistos = new Set();
    for (const [mapa, rota, kind] of [['serra', 'lago', 'carro'], ['chapada', 'poeira', 'caminhonete'], ['mata', 'rio', 'moto']]) {
      const [g, t] = zero();
      g.set({ vehicle: kind });
      const { map, route } = findRoute(mapa, rota);
      const track = buildTrack(map, route);
      const race = new Race(track, { level: 0, kind: VEICULOS[kind] });
      const guiar = pessoa(race, new Ajuda(track, VEICULOS[kind]), JEITOS.comum, 1);
      t.begin(race);
      const me = race.player;
      let topo = 0;
      let metros = 0;
      let salto = 0;
      let ar = null;
      let fim = null;
      for (let n = 0; n < 36000 && !fim; n++) {
        const { x, z } = me;
        guiar();
        race.step(STEP);
        const d = Math.hypot(me.x - x, me.z - z);
        if (race.state === 'corrida') {
          topo = Math.max(topo, me.speed * 3.6);
          if (d < 2) metros += d;
          if (me.airTime > 0) ar ??= [x, z];
          else if (ar) {
            salto = Math.max(salto, Math.hypot(me.x - ar[0], me.z - ar[1]));
            ar = null;
          }
        }
        for (const e of race.drain()) {
          t.happen(e);
          if (e.type === 'chegada') fim = e;
        }
        if (n % 2) t.step('perto', true);
      }
      assert.ok(fim, `${mapa}/${rota} não terminou`);
      const { soma } = g.data;
      assert.ok(Math.abs(soma.metros - metros) < 25, `${soma.metros} rodados, ${metros} medidos`);
      assert.equal(t.has('veloz'), topo > VELOZ);
      assert.equal(t.has('voo'), salto > SALTO, `salto de ${salto.toFixed(1)} m`);
      assert.equal(soma.travessias, track.zones.length);
      const fecham = track.hazards.filter((h) => ['tronco', 'cai', 'toras', 'pedra', 'rola'].includes(h.type)).length;
      assert.ok(soma.desvios > 0 && soma.desvios <= fecham);
      for (const id of g.data.feitos) vistos.add(id);
    }
    assert.ok(vistos.has('veloz') && vistos.has('voo'), `${SALTO} m de salto ou ${VELOZ} km/h não saíram: ${[...vistos]}`);
  },
};

let bad = 0;
for (const [nome, caso] of Object.entries(casos)) {
  try {
    caso();
    console.log('  ✓', nome);
  } catch (e) {
    bad++;
    console.log('  ✗', nome, '\n   ', e.message.split('\n').slice(0, 12).join('\n    '));
  }
}
console.log(bad ? `${bad} problema(s)` : 'conquistas ok');
process.exit(bad ? 1 : 0);
