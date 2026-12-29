/** o fantasma e o treino: grava uma corrida de verdade, guarda, lê de volta e confere se ele anda por onde o carro andou. uso: node testes/fantasma.mjs */
import assert from 'node:assert/strict';

const disco = new Map();
globalThis.localStorage = { getItem: (k) => disco.get(k) ?? null, setItem: (k, v) => disco.set(k, String(v)) };

const { Ajuda } = await import('../js/ajuda.js');
const { Trofeus } = await import('../js/conquistas.js');
const { Fantasma, Gravacao } = await import('../js/fantasma.js');
const { Guarda } = await import('../js/guarda.js');
const { montar } = await import('../js/modelos.js');
const { Race, STEP } = await import('../js/race.js');
const { findRoute } = await import('../js/routes.js');
const { buildTrack } = await import('../js/track.js');
const { wrapAngle } = await import('../js/util.js');
const { populate } = await import('../js/world.js');
const { JEITOS, pessoa } = await import('./pessoa.mjs');

let bad = 0;
const caso = (nome, fn) => {
  try {
    fn();
    console.log('ok', nome);
  } catch (e) {
    bad++;
    console.log('FALHOU', nome, '\n  ', e.message);
  }
};

/** uma volta inteira de uma pessoa comum, com tudo que aconteceu anotado a cada passo. */
function volta(mapa, rota, tipo, { solo = true, brinca = false } = {}) {
  const { map, route } = findRoute(mapa, rota);
  const track = buildTrack(map, route);
  const kind = montar(tipo, undefined);
  const race = new Race(track, { level: 0, kind, solo, colliders: populate(track, 1).colliders });
  const guiar = pessoa(race, new Ajuda(track, kind), JEITOS.comum, 1);
  const fita = new Gravacao();
  const real = [];
  /** segundos em que levou pancada ou caiu, e em que foi posta de volta na pista. */
  const pancadas = [];
  const postas = [];
  let fim = null;
  for (let n = 0; n < 36000 && !fim; n++) {
    guiar();
    if (brinca) race.player.input.trick = Math.floor(race.time / 2) % 2 === 0;
    race.step(STEP);
    const c = race.player;
    if (race.state === 'corrida') {
      fita.step(c);
      real.push({ t: race.clock, x: c.x, y: c.y, z: c.z, yaw: c.yaw, s: c.s, lift: c.lift, down: c.fallen > 0 });
    }
    for (const e of race.drain()) {
      if (e.type === 'chegada') fim = e;
      if (e.type === 'volta') postas.push(race.clock);
      if (e.type === 'tombo' || (e.type === 'bate' && (e.car === c || e.other === c))) pancadas.push(race.clock);
    }
  }
  assert.ok(fim, `${mapa}/${rota} não terminou`);
  const pacote = fita.close(race.player, fim.time, { model: kind.model, paint: 'limao' });
  return { track, race, kind, real, fim, pacote, pancadas, postas };
}

const voltas = [volta('serra', 'cume', 'carro'), volta('mata', 'rios', 'moto', { brinca: true }), volta('chapada', 'canion', 'caminhonete', { solo: false })];

for (const { track, kind, real, fim, pacote, pancadas, postas } of voltas) {
  caso(`${track.route.id}, ${kind.by}: anda onde a corrida andou, no mesmo instante`, () => {
    const f = Fantasma.open(JSON.parse(JSON.stringify(pacote)), track);
    assert.ok(f, 'abriu');
    f.fit(kind.spec);
    const miss = [];
    let worst = 0;
    let turn = 0;
    let height = 0;
    const t0 = real[0].t;
    for (const r of real) {
      const p = f.pose(r.t - t0, STEP);
      if (!p) continue;
      // no salto de volta para a pista não há caminho no meio
      const jump = postas.some((t) => Math.abs(t - r.t) < 0.21);
      if (jump) continue;
      // empinada, a moto gira em volta do eixo de trás e o meio dela muda de lugar
      if (r.lift < 0.004 && p.lift < 0.004) {
        const off = Math.hypot(p.x - r.x, p.z - r.z);
        miss.push(off);
        if (process.env.VER && off > 0.12) console.log(`   ${r.t.toFixed(2)}s s=${r.s.toFixed(0)} ${off.toFixed(2)} m${r.down ? ' caído' : ''}`);
        // uma pancada muda o rumo no meio de dois retratos: ali o fantasma corta caminho por um instante
        if (!pancadas.some((t) => Math.abs(t - r.t) < 0.11)) worst = Math.max(worst, off);
        height = Math.max(height, Math.abs(p.y - r.y));
      }
      if (!r.down) turn = Math.max(turn, Math.abs(wrapAngle(p.yaw - r.yaw)));
    }
    miss.sort((a, b) => a - b);
    const usual = miss[Math.floor(miss.length * 0.99)];
    console.log(`   afastou ${(usual * 100).toFixed(1)} cm em 99% da corrida, ${(worst * 100).toFixed(0)} cm no máximo e ${(miss.at(-1) * 100).toFixed(0)} cm em ${pancadas.length} pancada(s)`);
    assert.ok(usual < 0.05, `afastou ${usual.toFixed(3)} m`);
    assert.ok(worst < 0.12, `afastou ${worst.toFixed(2)} m sem ter batido`);
    assert.ok(miss.at(-1) < 0.6, `na pancada afastou ${miss.at(-1).toFixed(2)} m`);
    assert.ok(height < 0.35, `errou ${height.toFixed(2)} m na altura`);
    assert.ok(turn < 0.2, `errou ${turn.toFixed(2)} rad no rumo`);
    assert.equal(f.pose(fim.time, 0), null, 'some na chegada');
    assert.ok(f.pose(-2, 0).speed === 0, 'espera parado na largada');
  });

  caso(`${track.route.id}: diz em que segundo passou por cada metro`, () => {
    const f = Fantasma.open(pacote, track);
    let last = -1;
    for (let s = track.startS; s < track.finishS; s += 25) {
      const t = f.timeAt(s);
      const r = real.find((q) => q.s >= s);
      assert.ok(Math.abs(t - r.t) < 0.06, `no metro ${s}: ${t.toFixed(2)} e foi ${r.t.toFixed(2)}`);
      assert.ok(t >= last);
      last = t;
    }
    assert.equal(f.timeAt(1e5), fim.time);
  });

  caso(`${track.route.id}: cabe no aparelho`, () => {
    const kb = JSON.stringify(pacote).length / 1024;
    assert.ok(kb < 40, `${kb.toFixed(1)} kb`);
    console.log(`   ${fim.time.toFixed(1)} s em ${kb.toFixed(1)} kb`);
  });
}

caso('pacote estragado ou de outro percurso não vira fantasma', () => {
  const [{ track, pacote }, outra] = voltas;
  for (const ruim of [null, {}, { ...pacote, v: 9 }, { ...pacote, n: 1 }, { ...pacote, data: 'zz!' }, { ...pacote, data: pacote.data.slice(0, 400) }, { ...pacote, at: [1, null, 2] }, { ...pacote, time: 'x' }, outra.pacote]) assert.equal(Fantasma.open(ruim, track), null);
});

caso('só o mais rápido fica guardado, um para cada veículo', () => {
  disco.clear();
  const g = new Guarda();
  const [{ pacote }] = voltas;
  assert.equal(g.ghost('serra', 'cume'), null);
  assert.ok(g.haunt('serra', 'cume', pacote));
  assert.ok(!g.haunt('serra', 'cume', { ...pacote, time: pacote.time + 1 }));
  assert.ok(g.haunt('serra', 'cume', { ...pacote, time: pacote.time - 1 }));
  g.set({ vehicle: 'moto' });
  assert.equal(g.ghost('serra', 'cume'), null);
  assert.equal(new Guarda().ghost('serra', 'cume', 'carro').time, pacote.time - 1, 'continua lá ao abrir de novo');
});

caso('aparelho sem espaço: o fantasma vale até fechar a página', () => {
  disco.clear();
  const g = new Guarda();
  const { setItem } = localStorage;
  localStorage.setItem = () => {
    throw new Error('cheio');
  };
  assert.ok(g.haunt('serra', 'cume', voltas[0].pacote));
  assert.equal(g.ghost('serra', 'cume').time, voltas[0].pacote.time);
  localStorage.setItem = setItem;
});

caso('treino: ninguém mais na pista, o tempo vale e a posição não', () => {
  disco.clear();
  const [{ race }] = voltas;
  assert.equal(race.cars.length, 1);
  assert.equal(race.position(), 1);
  const g = new Guarda();
  const t = new Trofeus(g);
  const solta = new Race(race.track, { level: 0, solo: true });
  solta.state = 'corrida';
  t.begin(solta);
  solta.player.place(solta.track.finishS - 40, 0, 20);
  t.step('capo', 'desligada');
  solta.state = 'chegada';
  assert.deepEqual(t.finish({ position: 1, ...g.record('serra', 'cume', 80, null) }), [], 'nada que dependa de rival');
  assert.deepEqual(g.data.best, { 'serra/cume': { time: 80, position: null } });
  assert.equal(g.place('serra', 'cume'), null);
  assert.deepEqual(new Guarda().data.best, g.data.best, 'e continua assim ao abrir de novo');
  g.record('serra', 'cume', 85, 3);
  assert.deepEqual(g.data.best['serra/cume'], { time: 80, position: 3 });
  g.record('serra', 'cume', 79, null);
  assert.deepEqual(g.data.best['serra/cume'], { time: 79, position: 3 });
});

caso('passar o próprio fantasma é conquista', () => {
  disco.clear();
  const g = new Guarda();
  const t = new Trofeus(g);
  const solta = new Race(voltas[0].track, { level: 0, solo: true });
  solta.state = 'chegada';
  t.begin(solta);
  assert.deepEqual(t.finish({ position: 1, beat: true, ...g.record('serra', 'cume', 80, null) }).map((c) => c.id), ['fantasma']);
});

console.log(bad ? `\n${bad} problema(s)` : '\nfantasma ok');
process.exit(bad ? 1 : 0);
