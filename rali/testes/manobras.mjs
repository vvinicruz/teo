/** manobras de propósito numa reta de verdade: o que vale ponto, o que emenda, o que derruba. uso: node testes/manobras.mjs [veículo] */
import assert from 'node:assert/strict';
import { NIVEIS } from '../js/ajuda.js';
import { acrobacia, eixos } from '../js/gfx/acrobacia.js';
import { EMENDA, MANOBRAS, MULTA, Manobras, TETO } from '../js/manobras.js';
import { AGULHA, AJUDAS, BORDA, EMPINA } from '../js/physics.js';
import { Race, STEP } from '../js/race.js';
import { MAPS } from '../js/routes.js';
import { buildTrack } from '../js/track.js';
import { FROTA, VEICULOS } from '../js/veiculos.js';

const map = MAPS.find((m) => m.id === 'serra');
const track = buildTrack(map, map.routes.find((r) => r.id === 'lago'));
/** a maior reta sem obstáculo do percurso. */
const reta = (() => {
  let best = [0, 0];
  for (let s = 150, a = 150; s < track.finishS - 60; s++) {
    if (Math.abs(track.kap[s]) > 0.0035 || track.hazards.some((h) => Math.abs(h.s - s) < 12)) a = s;
    if (s - a > best[1] - best[0]) best = [a, s];
  }
  return best[0] + 5;
})();

let n = 0;
let bad = 0;
const caso = (nome, fn) => {
  n++;
  try {
    fn();
    console.log('ok', nome);
  } catch (e) {
    bad++;
    console.log('FALHOU', nome, '\n  ', e.message);
  }
};

/** sozinho na reta por `T` segundos, com os comandos que `cmd` pedir. */
function sozinho(kind, nivel, v, cmd, T) {
  const race = new Race(track, { level: 0, kind });
  const me = race.player;
  me.help = AJUDAS[nivel];
  race.cars.forEach((c, i) => c !== me && c.place(track.startS - 60 - i * 10, 0, 0));
  me.place(reta, 0, v);
  race.state = 'corrida';
  race.clock = 1;
  const jogo = new Manobras(race, NIVEIS[nivel].bonus);
  const feitas = [];
  let falls = 0;
  let alto = 0;
  for (let t = 0; t < T; t += STEP) {
    Object.assign(me.input, { steer: 0, throttle: 1, brake: 0, hand: false, trick: false }, cmd(t, me));
    race.step(STEP);
    for (const e of race.drain()) {
      jogo.happen(e);
      if (e.type === 'tombo' && e.car === me) falls++;
    }
    jogo.step(STEP);
    alto = Math.max(alto, me.lift);
    feitas.push(...jogo.take());
  }
  return { jogo, me, race, feitas, falls, alto, nomes: feitas.filter((e) => e.type === 'fez').map((e) => e.id) };
}

/** uma corrida parada, só para fazer as contas da sequência. */
function conta(kind, bonus = 1) {
  const race = new Race(track, { level: 0, kind });
  race.state = 'corrida';
  race.cars.forEach((c, i) => c !== race.player && c.place(track.startS - 60 - i * 10, 0, 0));
  race.player.place(reta, 0, 0);
  return new Manobras(race, bonus);
}
const passa = (m, t) => {
  for (let i = 0; i < t * 60; i++) m.step(1 / 60);
};
/** quem se equilibra: segura quando a agulha está descendo e solta quando ela está subindo. */
const equilibra = (me) => !me.needle || me.needle.x + me.needle.v * 0.35 < 0;

const quais = process.argv.slice(2);
for (const kind of FROTA.filter((k) => !quais.length || quais.includes(k.id))) {
  console.log(`\n${kind.id}`);
  const bike = !!kind.spec.lean;

  caso('andar em linha reta não vale ponto', () => {
    const r = sozinho(kind, 'desligada', 20, () => ({}), 6);
    assert.equal(r.jogo.finish(), 0);
  });

  caso('freio de mão na curva vira derrapagem ou cavalo de pau', () => {
    const r = sozinho(kind, 'desligada', 20, (t) => ({ steer: t < 2.5 ? 1 : 0, hand: t > 0.15 && t < 2.2, throttle: t < 2.2 ? 0 : 1 }), 6);
    assert.ok(r.nomes.some((id) => ['derrapagem', 'cavalo', 'giro'].includes(id)) || r.falls > 0, `fez ${r.nomes}`);
  });

  caso('a sequência multiplica pelas manobras diferentes, até o teto', () => {
    const m = conta(kind);
    m.score('salto', 'salto', 100);
    m.score('salto', 'salto', 100);
    assert.equal(m.mult, 1, 'repetir não multiplica');
    m.score('raspao', 'raspão', 100);
    assert.equal(m.mult, 2);
    for (const id of ['giro', 'cavalo', 'passada', 'derrapagem', 'maos']) m.score(id, id, 100);
    assert.equal(m.mult, TETO);
    assert.equal(m.finish(), 800 * TETO);
  });

  caso('guarda sozinha quando passa o tempo de emendar', () => {
    const m = conta(kind, 1.25);
    m.score('salto', 'salto', 200);
    passa(m, EMENDA - 0.3);
    assert.equal(m.total, 0);
    passa(m, 0.6);
    assert.equal(m.total, 250);
    assert.deepEqual(m.take().map((e) => e.type), ['fez', 'guarda']);
  });

  caso('batida forte perde só o que não foi guardado', () => {
    const m = conta(kind);
    m.score('salto', 'salto', 200);
    passa(m, EMENDA + 0.2);
    m.score('raspao', 'raspão', 150);
    const { player } = m.race;
    m.happen({ type: 'bate', car: player, power: 1, what: 'pedra' });
    m.happen({ type: 'bate', car: player, power: 9, what: 'muda' });
    m.happen({ type: 'bate', car: m.race.cars[1], power: 9, what: 'pedra' });
    assert.equal(m.kinds.length, 1, 'encostão, muda e batida dos outros não contam');
    m.happen({ type: 'bate', car: player, power: 9, what: 'pedra' });
    assert.equal(m.kinds.length, 0);
    assert.equal(m.finish(), 200);
  });

  caso('volta para a pista também perde a sequência', () => {
    const m = conta(kind);
    m.score('salto', 'salto', 200);
    m.happen({ type: 'volta' });
    assert.equal(m.finish(), 0);
  });

  caso('passar rente a um obstáculo sem encostar vale raspão', () => {
    const h = track.hazards.find((x) => x.shapes?.length && x.type !== 'cai' && x.type !== 'rola');
    assert.ok(h, 'o percurso tem obstáculo parado');
    const achou = [];
    for (let d = -9; d <= 9; d += 0.25) {
      const race = new Race(track, { level: 0, kind });
      race.cars.forEach((c, i) => c !== race.player && c.place(track.startS - 60 - i * 10, 0, 0));
      race.state = 'corrida';
      race.player.place(h.s - 14, d, 20);
      let raspa = 0;
      let bate = 0;
      for (let t = 0; t < 1.6; t += STEP) {
        race.player.input.throttle = 1;
        race.step(STEP);
        for (const e of race.drain()) {
          if (e.type === 'raspa') raspa++;
          if (e.type === 'bate' && e.car === race.player && e.what === h.type) bate++;
        }
      }
      achou.push({ d, raspa, bate });
    }
    assert.ok(achou.some((x) => x.raspa === 1 && !x.bate), 'nenhuma passagem rente contou');
    assert.ok(achou.every((x) => !(x.raspa && x.bate)), 'bater não pode contar como raspão');
    assert.ok(achou.filter((x) => x.raspa).length < achou.length / 3, 'passar longe não é raspão');
  });

  caso('acertar o público derruba a sequência e tira pontos guardados, mas nunca fica devendo', () => {
    const m = conta(kind);
    m.score('salto', 'salto', 600);
    passa(m, EMENDA + 0.2);
    m.score('raspao', 'raspão', 200);
    m.take();
    m.happen({ type: 'publico', car: m.race.cars[1], power: 9 });
    assert.equal(m.fines, 0, 'só conta o que o jogador faz');
    m.happen({ type: 'publico', car: m.race.player, power: 9 });
    assert.deepEqual(m.take().map((e) => e.type), ['perde', 'multa']);
    assert.equal(m.total, 600 - MULTA);
    for (let i = 0; i < 5; i++) m.happen({ type: 'publico', car: m.race.player, power: 9 });
    assert.equal(m.finish(), 0);
    assert.equal(m.fines, 6);
  });

  caso('manobra enche o tanque de nitro, só de quem tem', () => {
    const m = conta(kind);
    const { player } = m.race;
    m.score('salto', 'salto', 300);
    assert.equal(player.tank, 0, 'sem nitro não enche nada');
    player.spec = { ...player.spec, nitro: 1 };
    m.score('salto', 'salto', 300);
    assert.ok(player.tank > 0.1 && player.tank < 0.5, `encheu ${player.tank}`);
  });

  if (kind.id === 'carro') {
    caso('o botão de manobra não faz nada no carro', () => {
      const r = sozinho(kind, 'completa', 20, () => ({ trick: true, steer: 0.4 }), 1.5);
      assert.equal(r.alto, 0);
      assert.equal(r.me.tilt, 0);
      assert.equal(r.me.needle, null);
    });
    continue;
  }

  if (!bike) {
    const sobe = (t) => (t < 0.5 ? 0.35 : 0);
    caso('duas rodas: sobe virando, equilibra com o botão e desce ao soltar', () => {
      let pico = 0;
      const boa = sozinho(kind, 'leve', 19, (t, me) => {
        pico = Math.max(pico, me.tilt);
        return { steer: sobe(t), trick: t < 4 && equilibra(me) };
      }, 7);
      const curta = sozinho(kind, 'leve', 19, (t) => ({ steer: sobe(t), trick: t < 0.5 }), 5);
      assert.equal(boa.falls + curta.falls, 0);
      assert.equal(boa.me.tilt, 0, 'voltou às quatro rodas');
      assert.ok(pico > BORDA.easy && pico < BORDA.over, `subiu ${pico.toFixed(2)}`);
      assert.ok(boa.nomes.includes('borda'), `fez ${boa.nomes}`);
      assert.ok(boa.feitas.find((e) => e.id === 'borda').t > 3);
      assert.ok(boa.jogo.finish() > curta.jogo.finish() * 3);
      assert.ok(boa.jogo.lasted.borda > 3);
    });
    caso('duas rodas: passou do ponto tomba, menos com a assistência completa', () => {
      const cmd = (t) => ({ steer: sobe(t), trick: true });
      assert.equal(sozinho(kind, 'completa', 19, cmd, 6).falls, 0);
      for (const nivel of ['leve', 'desligada']) assert.ok(sozinho(kind, nivel, 19, cmd, 5).falls >= 1, `${nivel} devia tombar`);
    });
    caso('duas rodas: não sobe parada, freando nem sem virar', () => {
      for (const cmd of [{ steer: 0 }, { steer: 0.4, brake: 1, throttle: 0 }]) assert.equal(sozinho(kind, 'leve', 19, () => ({ trick: true, ...cmd }), 1).me.tilt, 0);
      assert.equal(sozinho(kind, 'leve', 0, () => ({ trick: true, steer: 1, throttle: 0 }), 1).me.tilt, 0);
    });
    continue;
  }

  caso('empina, equilibra com o botão, baixa ao soltar e vale mais no verde', () => {
    const curta = sozinho(kind, 'leve', 18, (t) => ({ trick: t < 0.5 }), 5);
    const boa = sozinho(kind, 'leve', 18, (t, me) => ({ trick: t < 6 && equilibra(me) }), 11);
    for (const r of [curta, boa]) {
      assert.equal(r.falls, 0);
      assert.equal(r.me.lift, 0, 'a frente baixou');
      assert.deepEqual(r.nomes, ['empinada']);
    }
    assert.ok(boa.jogo.finish() > curta.jogo.finish() * 4);
    assert.ok(boa.feitas.find((e) => e.id === 'empinada').t > 5);
  });

  caso('o medidor: largar o botão derruba a agulha, segurar demais também, e no meio ela fica', () => {
    const at = (cmd, T) => {
      let mexeu = 0;
      const r = sozinho(kind, 'leve', 18, (t, me) => {
        if (me.needle) mexeu = Math.max(mexeu, me.needle.t);
        return { trick: cmd(t, me) };
      }, T);
      return { ...r, mexeu };
    };
    const solta = at((t, me) => !me.needle && t < 1.2, 4);
    assert.ok(solta.mexeu > 0.1 && solta.mexeu < 1.2 && solta.falls === 0, `sem segurar durou ${solta.mexeu.toFixed(2)} s`);
    const presa = at(() => true, 4);
    assert.ok(presa.mexeu < 1.6 && presa.falls > 0, `segurando sempre durou ${presa.mexeu.toFixed(2)} s`);
    let verde = 0;
    let total = 0;
    const boa = at((t, me) => {
      if (me.needle && t > 1.5) {
        total++;
        if (Math.abs(me.needle.x) < AGULHA.zone) verde++;
      }
      return equilibra(me);
    }, 6);
    assert.equal(boa.falls, 0);
    assert.ok(verde / total > 0.7, `ficou ${((verde / total) * 100).toFixed(0)}% no verde`);
  });

  caso('com assistência completa a moto não cai de tanto empinar, sem ela cai', () => {
    assert.equal(sozinho(kind, 'completa', 18, () => ({ trick: true }), 7).falls, 0);
    for (const nivel of ['leve', 'desligada']) {
      const r = sozinho(kind, nivel, 18, () => ({ trick: true }), 6);
      assert.ok(r.falls >= 1, `${nivel} devia cair`);
      assert.equal(r.nomes.length, 0, 'e o que não guardou se perde');
    }
  });

  caso('parada ela não empina', () => {
    const r = sozinho(kind, 'leve', 0, () => ({ trick: true, throttle: 0 }), 2);
    assert.equal(r.alto, 0);
  });

  caso('no ar: virando é moto de lado, sem virar é sem as mãos', () => {
    for (const [steer, id] of [[0, 'maos'], [0.6, 'lado'], [-0.6, 'lado']]) {
      const { track: t } = { track };
      const race = new Race(t, { level: 0, kind });
      const me = race.player;
      race.cars.forEach((c, i) => c !== me && c.place(t.startS - 60 - i * 10, 0, 0));
      me.help = AJUDAS.leve;
      race.state = 'corrida';
      me.place(reta, 0, 22);
      me.y += 3;
      me.vy = 4;
      const m = new Manobras(race);
      let topo = 0;
      for (let i = 0; i < 3 / STEP; i++) {
        const solta = me.airLeft() < 0.45;
        Object.assign(me.input, { steer: me.airTime > 0 ? steer : 0, throttle: 0.6, brake: 0, hand: false, trick: me.airTime > 0.1 && !solta });
        race.step(STEP);
        race.drain().forEach((e) => m.happen(e));
        m.step(STEP);
        topo = Math.max(topo, me.trick);
      }
      assert.ok(topo > 0.5, `${id} chegou a ${topo.toFixed(2)}`);
      assert.ok(m.tally[id] === 1, `fez ${JSON.stringify(m.tally)}`);
      assert.equal(m.tally.salto, 1);
      assert.equal(me.trick, 0);
    }
  });

  caso('a pose empinada gira no eixo de trás: a roda de trás não sai do lugar e a da frente sobe', () => {
    const { spec } = kind;
    for (const base of [{ yaw: 0, pitch: 0, roll: 0 }, { yaw: 2.1, pitch: -0.12, roll: 0.2 }, { yaw: -1, pitch: 0.1, roll: -0.3 }]) {
      const up = {};
      const front = {};
      eixos(base, up, front);
      const p = { x: 10, y: 4, z: -7, ...base, steer: 0, twist: 0, trick: 0, lift: 0.8 };
      const eixo = (q, u, f, at, h) => ['x', 'y', 'z'].map((a) => q[a] + u[a] * h + f[a] * at);
      p.wheels = [spec.front, -spec.rear].map((at) => {
        const [x, y, z] = eixo(p, up, front, at, 0);
        return { x, y, z, load: 1 };
      });
      const out = acrobacia(p, spec, { wheels: [{}, {}] });
      const u1 = {};
      const f1 = {};
      eixos(out, u1, f1);
      const antes = eixo(p, up, front, -spec.rear, spec.wheel);
      const depois = eixo(out, u1, f1, -spec.rear, spec.wheel);
      antes.forEach((v, i) => assert.ok(Math.abs(v - depois[i]) < 1e-9, 'eixo de trás parado'));
      const sobe = eixo(out, u1, f1, spec.front, spec.wheel)[1] - eixo(p, up, front, spec.front, spec.wheel)[1];
      assert.ok(sobe > 0.8, `a frente subiu ${sobe.toFixed(2)} m`);
      assert.ok(Math.abs(u1.x * f1.x + u1.y * f1.y + u1.z * f1.z) < 1e-9);
    }
    const quieta = { lift: 0, trick: 0 };
    assert.equal(acrobacia(quieta, spec, {}), quieta, 'sem manobra é a mesma pose, sem conta à toa');
  });
}

caso('a pose em duas rodas: as do lado de fora não saem do lugar, e as outras duas sobem', () => {
  const { spec } = VEICULOS.caminhonete;
  for (const tiltSide of [1, -1]) {
    for (const base of [{ yaw: 0, pitch: 0, roll: 0 }, { yaw: 2.1, pitch: -0.12, roll: 0.1 }]) {
      const p = { x: 10, y: 4, z: -7, ...base, steer: 0, twist: 0, trick: 0, lift: 0, tilt: 0.6, tiltSide };
      const up = {};
      const front = {};
      eixos(p, up, front);
      const left = { x: up.y * front.z - up.z * front.y, y: up.z * front.x - up.x * front.z, z: up.x * front.y - up.y * front.x };
      const lugar = (side, along) => Object.fromEntries(['x', 'y', 'z'].map((a) => [a, p[a] + left[a] * side + front[a] * along]));
      const spots = [[spec.half, spec.front], [-spec.half, spec.front], [spec.half, -spec.rear], [-spec.half, -spec.rear]];
      p.wheels = spots.map(([s, a]) => ({ ...lugar(s, a), spin: 9 }));
      const out = acrobacia(p, spec, { wheels: [{}, {}, {}, {}] });
      spots.forEach(([side], i) => {
        const d = Math.hypot(out.wheels[i].x - p.wheels[i].x, out.wheels[i].y - p.wheels[i].y, out.wheels[i].z - p.wheels[i].z);
        // virando para a esquerda ela se apoia nas da direita, que ficam do lado negativo
        if (side * tiltSide < 0) assert.ok(d < 1e-9, `roda ${i} apoiada andou ${d}`);
        else assert.ok(out.wheels[i].y - p.wheels[i].y > 0.6, `roda ${i} subiu só ${(out.wheels[i].y - p.wheels[i].y).toFixed(2)}`);
      });
      assert.ok(out.y > p.y + 0.2, 'o corpo sobe junto');
    }
  }
});

caso('a página lista todas as manobras, e cada uma diz como se faz', () => {
  assert.equal(new Set(MANOBRAS.map((m) => m.id)).size, MANOBRAS.length);
  for (const m of MANOBRAS) assert.ok(m.name && m.how && m.gain && m.name === m.name.toLowerCase(), m.id);
});

console.log(`\n${n - bad} de ${n} casos certos`);
process.exit(bad ? 1 : 0);
