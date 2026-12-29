/** regras novas da corrida: ré, obstáculos que caem para qualquer um, público, trânsito, nitro, turbo e rivais escolhidos. uso: node testes/regras.mjs */
import assert from 'node:assert/strict';
import { Driver } from '../js/driver.js';
import { AJUDAS, NITRO, TURBO } from '../js/physics.js';
import { LEVELS, Race, STEP } from '../js/race.js';
import { MAPS } from '../js/routes.js';
import { buildTrack } from '../js/track.js';
import { faixa, RUA, Transito } from '../js/transito.js';
import { FROTA, VEICULOS } from '../js/veiculos.js';
import { populate } from '../js/world.js';

let n = 0;
let bad = 0;
const caso = (nome, fn) => {
  n++;
  try {
    fn();
    console.log('  ✓', nome);
  } catch (e) {
    bad++;
    console.log('  FALHOU', nome, '\n   ', e.message);
  }
};
const pistas = new Map();
const pista = (map, route) => {
  const key = `${map}/${route}`;
  if (!pistas.has(key)) {
    const m = MAPS.find((x) => x.id === map);
    const track = buildTrack(m, m.routes.find((r) => r.id === route));
    pistas.set(key, { track, world: populate(track, 1) });
  }
  return pistas.get(key);
};
const solta = (race) => {
  race.state = 'corrida';
  race.clock = 1;
  return race;
};
/** põe um piloto automático no carro do jogador. */
const pilota = (race, skill) => {
  race.auto = new Driver(race.track, race.player, { skill });
  race.auto.awake = true;
  race.cruise = 99;
};
const roda = (race, T, cmd = () => ({}), each = () => {}) => {
  const list = [];
  for (let t = 0; t < T; t += STEP) {
    Object.assign(race.player.input, { steer: 0, throttle: 0, brake: 0, hand: false, trick: false, nitro: false }, cmd(t));
    race.step(STEP);
    list.push(...race.drain());
    each(t);
  }
  return list;
};

console.log('dificuldade');
caso('são três, do mais fácil ao mais difícil, e tudo cresce junto', () => {
  assert.deepEqual(LEVELS.map((l) => l.name), ['fácil', 'médio', 'difícil']);
  for (const k of ['add', 'ease', 'chase', 'share', 'nerve', 'traffic']) for (let i = 1; i < 3; i++) assert.ok(LEVELS[i][k] > LEVELS[i - 1][k], k);
  for (const l of LEVELS) assert.ok(l.line && l.line === l.line.toLowerCase());
});

console.log('obstáculos que se mexem');
const comQueda = MAPS.flatMap((m) => m.routes.map((r) => [m.id, r.id])).find(([m, r]) => pista(m, r).track.hazards.some((h) => h.type === 'cai'));
caso('o rival que chega primeiro faz a árvore cair, com o jogador longe', () => {
  const { track } = pista(...comQueda);
  const h = track.hazards.find((x) => x.type === 'cai');
  const race = solta(new Race(track, { level: 1 }));
  race.player.place(h.s - 400, 1, 0);
  race.cars[1].place(h.s - 90, 0, 22);
  race.cars[2].place(h.s - 420, 0, 0);
  race.cars[3].place(h.s - 440, 0, 0);
  const list = roda(race, 1.5);
  const e = list.find((x) => x.type === 'estala' && x.hazard === h);
  assert.ok(e, 'a árvore não começou a cair');
  assert.equal(e.by, race.cars[1]);
});
caso('e o jogador sozinho continua fazendo cair, no treino também', () => {
  const { track } = pista(...comQueda);
  const h = track.hazards.find((x) => x.type === 'cai');
  const race = solta(new Race(track, { solo: true }));
  race.player.place(h.s - 300, 0, 0);
  assert.ok(!roda(race, 0.5).some((x) => x.type === 'estala' && x.hazard === h), 'longe ainda não');
  race.player.place(h.s - 60, 0, 20);
  assert.ok(roda(race, 0.3).some((x) => x.type === 'estala' && x.hazard === h));
});

console.log('ré');
for (const kind of FROTA) {
  caso(`${kind.id}: preso no paredão, o jogo oferece a ré, e ela tira de lá`, () => {
    const { track } = pista('serra', 'lago');
    // uma árvore bem na frente do nariz
    const s = track.startS + 260;
    const at = {};
    track.toWorld(s, 0, at);
    const colliders = [];
    colliders[Math.floor(s / 8)] = [{ ax: at.x, az: at.z, bx: at.x, bz: at.z, r: 0.5, y: 20, what: 'arvore' }];
    const race = solta(new Race(track, { solo: true, kind, colliders }));
    race.player.place(s - 0.5 - kind.body.half - kind.body.r - 0.6, 0, 0);
    roda(race, 1.6, () => ({ throttle: 1 }));
    assert.ok(race.jam, 'percebeu que está preso');
    const antes = race.player.s;
    roda(race, 1.4, () => ({ brake: 1 }));
    assert.ok(race.player.s < antes - 1.2, `andou ${(antes - race.player.s).toFixed(2)} m para trás`);
    assert.ok(race.jam, 'enquanto está de ré o botão continua sendo ré');
    // mais um pouco de ré, e contorna: vira para longe da árvore e depois acerta a frente com a pista
    roda(race, 1.6, () => ({ brake: 1 }));
    let passou = false;
    const lado = () => {
      const p = race.player;
      const quero = p.s < s + 3 ? 3.4 : 0;
      // mira num ponto da pista à frente, como faz quem dirige
      const at2 = track.toWorld(p.s + 7 + p.speed * 0.4, quero, {});
      const a = Math.atan2(at2.x - p.x, at2.z - p.z) - p.yaw;
      return Math.max(-1, Math.min(1, Math.atan2(Math.sin(a), Math.cos(a)) * 2.5));
    };
    roda(race, 7, () => ({ throttle: 0.7, steer: lado() }), () => (passou ||= race.player.s > s + 6));
    assert.ok(passou, `e segue a corrida: parou em ${(race.player.s - s).toFixed(1)} m`);
    assert.ok(!race.jam);
  });
}
caso('acelerando na largada ou parado por querer não aparece ré', () => {
  const { track } = pista('serra', 'lago');
  const race = solta(new Race(track, { solo: true }));
  roda(race, 3, () => ({ throttle: 1 }), () => assert.ok(!race.jam));
  const parado = solta(new Race(track, { solo: true }));
  roda(parado, 3, () => ({}), () => assert.ok(!parado.jam));
});

console.log('público');
caso('quem está na beira pula para fora da pista quando o carro chega, uma vez só', () => {
  const { track } = pista('serra', 'lago');
  const s = track.startS + 240;
  const p = track.toWorld(s, 6.5, {});
  const crowd = [{ x: p.x, z: p.z, s, d: 6.5 }];
  const race = solta(new Race(track, { solo: true, crowd }));
  race.player.place(s - 12, 6.5, 14);
  const list = roda(race, 1.5, () => ({ throttle: 1 })).filter((e) => e.type === 'publico');
  assert.equal(list.length, 1);
  assert.equal(list[0].car, race.player);
  const i = Math.round(s);
  // para o lado de fora: a normal da pista aponta para d positivo
  const fora = {};
  track.toWorld(s, 8.5, fora);
  assert.ok(crowd[0].hit.x * (fora.x - p.x) + crowd[0].hit.z * (fora.z - p.z) > 0, `pulou para dentro da pista em ${i}`);
  // começar outra corrida põe todo mundo de volta
  new Race(track, { solo: true, crowd });
  assert.equal(crowd[0].hit, null);
});

console.log('rivais escolhidos');
caso('duelo: um rival só, com o veículo e a habilidade pedidos', () => {
  const { track } = pista('serra', 'lago');
  const race = new Race(track, { field: [{ kind: VEICULOS.moto, skill: 0.9, bias: 0 }], kind: VEICULOS.carro });
  assert.equal(race.cars.length, 2);
  assert.equal(race.cars[1].kind, VEICULOS.moto);
  assert.equal(race.position(), 2);
  assert.ok(race.cars[1].s > race.player.s);
  assert.equal(race.done.length, 2);
});

console.log('turbo e nitro');
const com = (kind, more) => ({ ...kind, key: `${kind.key}+`, spec: { ...kind.spec, ...more } });
for (const kind of FROTA) {
  caso(`${kind.id}: turbo puxa mais, nitro mais ainda, e o tanque acaba e volta`, () => {
    const { track } = pista('chapada', 'salina');
    const corre = (k, nitro) => {
      const race = solta(new Race(track, { solo: true, kind: k }));
      race.player.help = AJUDAS.leve;
      const { player } = race;
      player.place(track.startS + 40, 0, 8);
      pilota(race, 0.9);
      let t = 0;
      while (player.s < track.startS + 340 && t < 40) {
        if (!nitro) player.tank = 0;
        race.step(STEP);
        t += STEP;
      }
      return { t, player };
    };
    const base = corre(kind, true);
    assert.equal(base.player.tank, 0);
    assert.equal(base.player.burn, 0, 'sem a peça o botão não faz nada');
    const turbo = corre(com(kind, { turbo: 3, nitro: 3 }), false);
    const nitro = corre(com(kind, { turbo: 3, nitro: 3 }), true);
    assert.ok(turbo.t < base.t - 0.05, `turbo ${turbo.t.toFixed(2)} contra ${base.t.toFixed(2)}`);
    assert.ok(nitro.t < turbo.t - 0.05, `nitro ${nitro.t.toFixed(2)} contra ${turbo.t.toFixed(2)}`);
    assert.ok(nitro.player.tank < 1);
  });
}
caso('o tanque dura o que promete e enche sozinho devagar', () => {
  assert.equal(TURBO.length, NITRO.length);
  const { track } = pista('chapada', 'salina');
  const race = solta(new Race(track, { solo: true, kind: com(VEICULOS.carro, { turbo: 1, nitro: 2 }) }));
  const { player } = race;
  player.place(track.startS + 40, 0, 15);
  let on = 0;
  roda(race, 6, () => ({ throttle: 1, nitro: player.tank > 0.02 }), () => (on += player.burn > 0.5 ? STEP : 0));
  assert.ok(Math.abs(on - NITRO[2].time) < 0.7, `queimou ${on.toFixed(2)} s`);
  const vazio = player.tank;
  roda(race, 5, () => ({ throttle: 0 }));
  assert.ok(player.tank > vazio + 0.07 && player.tank < vazio + 0.2);
});

console.log('trânsito');
// a orla, e a mesma orla sem obra nenhuma para os casos que olham um carro só
const orla = pista('rio', 'orla').track;
const rua = { ...orla, hazards: [] };
caso('anda nas duas mãos, fica na faixa, guarda distância e deixa a largada livre', () => {
  const tr = new Transito(orla, { count: 14, seed: 3 });
  const me = { s: orla.startS, x: 0, z: 0, d: 0 };
  let menor = 99;
  for (let t = 0; t < 90; t += STEP) {
    me.s = orla.startS + t * 20;
    tr.step(STEP, [me]);
    for (const c of tr.cars) {
      if (c.off) continue;
      assert.ok(Math.abs(c.d) < 8 - c.type.wide / 2, `${c.type.id} fora da rua: ${c.d.toFixed(2)}`);
      for (const h of orla.hazards) {
        if (h.type !== 'obra' || Math.abs(h.s - c.s) > h.span + c.type.long / 2) continue;
        assert.ok(c.d + c.type.wide / 2 < h.lo + 0.35 || c.d - c.type.wide / 2 > h.hi - 0.35, `${c.type.id} por dentro da obra em ${h.s.toFixed(0)}: ${c.d.toFixed(2)}`);
      }
      assert.ok(Math.sign(c.d) === c.side, 'na mão certa');
      for (const o of tr.cars) if (o !== c && !o.off && o.side === c.side && Math.abs(o.d - c.d) < 1.2) menor = Math.min(menor, Math.abs(o.s - c.s) - (o.type.long + c.type.long) / 2);
    }
  }
  assert.ok(menor > 0.5, `encostou: ${menor.toFixed(2)} m`);
  assert.ok(tr.cars.filter((c) => !c.off).length >= 10);
  assert.ok(tr.cars.some((c) => c.side > 0) && tr.cars.some((c) => c.side < 0));
});
/** um carro só na rua, no começo de uma reta, e o jogador atrás dele a `gap` metros. */
const cena = (gap, lado) => {
  const race = solta(new Race(rua, { solo: true, level: 2 }));
  const c = race.traffic.cars.find((x) => x.side > 0 && !x.off && x.type.id !== 'onibus');
  race.traffic.cars.forEach((x) => x !== c && (x.off = true));
  race.traffic.enter = () => false;
  let best = [0, 0];
  for (let s = 200, a = 200; s < rua.finishS - 60; s++) {
    if (Math.abs(rua.kap[s]) > 0.002) a = s;
    if (s - a > best[1] - best[0]) best = [a, s];
  }
  c.s = best[0] + 5 + gap;
  race.traffic.follow(c);
  race.player.place(best[0] + 5, lado ? c.d - Math.sign(c.d) * lado : c.d, 30);
  return { race, c };
};
caso('com batida ele roda, para e avisa; passando rente conta como fino', () => {
  const { race, c: alvo } = cena(18, 0);
  const list = roda(race, 1.4, () => ({ throttle: 1 }));
  const e = list.find((x) => x.type === 'bate' && x.what === 'transito');
  assert.ok(e && e.other === alvo, 'bateu');
  assert.ok(alvo.crashed);
  roda(race, 4);
  assert.ok(Math.hypot(alvo.vx, alvo.vz) < 0.2, 'parou');
  const { race: outro } = cena(14, 0.84 + VEICULOS.carro.body.r + 0.12);
  const vistos = roda(outro, 1.6, () => ({ throttle: 1 }));
  assert.ok(!vistos.some((x) => x.type === 'bate'), 'essa era para passar');
  assert.ok(vistos.some((x) => x.type === 'raspa' && x.what === 'transito'), 'passou perto e ninguém viu');
});
caso('os rivais atravessam o trânsito cheio sem bater toda hora', () => {
  for (const kind of FROTA) {
    const race = solta(new Race(orla, { level: 2, kind }));
    pilota(race, 0.75);
    // raspar várias vezes no mesmo carro conta uma vez só
    const pares = new Set();
    let t = 0;
    for (; t < 200 && race.done.some((d) => d === null); t += STEP) {
      race.step(STEP);
      for (const e of race.drain()) if (e.type === 'bate' && e.what === 'transito') pares.add(`${e.car.id}/${e.other.id}/${Math.floor(e.car.s / 60)}`);
    }
    const hits = pares.size;
    const resets = race.drivers.reduce((a, d) => a + (d?.resets ?? 0), 0);
    console.log(`    ${kind.id}: ${t.toFixed(0)} s, ${hits} batidas em 4 pilotos, ${resets} voltas para a pista`);
    assert.ok(race.done.every((d) => d !== null), 'todos chegam');
    assert.ok(hits <= 16, `${hits} batidas`);
  }
});
caso('cada tipo da rua tem tamanho, peso e cápsula que combinam', () => {
  for (const r of RUA) {
    assert.ok(Math.abs((r.body.half + r.body.r) * 2 - r.long) < 0.45, r.id);
    assert.ok(Math.abs(r.body.r * 2 - r.wide) < 0.12, r.id);
  }
  assert.ok(faixa(5, true) === faixa(5, false), 'rua estreita tem uma faixa só de cada lado');
  assert.ok(faixa(8.4, true) > faixa(8.4, false) + 2);
});

console.log('fim da corrida');
caso('quem para antes da linha não chega de novo ao passar por ela, e quem cruza chega uma vez só', () => {
  const { track, world } = pista('serra', 'bosque');
  for (const antes of [12, 30, 60, 0]) {
    const race = solta(new Race(track, { level: 1, colliders: world.colliders }));
    race.player.place(track.finishS - (antes || 40), 0, 24);
    roda(race, 0.1);
    // a meta da história pode acabar aqui, com a linha logo adiante
    if (antes) race.stop();
    const list = roda(race, 10, () => ({ throttle: 1 }));
    assert.equal(list.filter((e) => e.type === 'chegada').length, antes ? 0 : 1, `parou ${antes} m antes`);
    assert.ok(race.player.s > track.finishS, 'passou pela linha');
    assert.ok(race.player.speed < 3, 'encostou');
  }
});

console.log(`\n${n - bad} de ${n} regras certas`);
process.exit(bad ? 1 : 0);
