/**
 * os modelos da garagem e as peças da oficina: o de fábrica não muda em nada, todo modelo novo e toda peça valem o que
 * custam, e qualquer um deles termina todos os percursos. aceita o nome de um tipo: node testes/modelos.mjs moto
 */
import assert from 'node:assert/strict';
import { Driver } from '../js/driver.js';
import { EXTRAS, MODELOS, NIVEL_MAX, PECAS, TIPOS, TODOS, instalados, montar, precoPeca, rival } from '../js/modelos.js';
import { Car, hitCars } from '../js/physics.js';
import { FAIXA, barras, medir } from '../js/provas.js';
import { LEVELS, Race, STEP } from '../js/race.js';
import { MAPS } from '../js/routes.js';
import { buildTrack } from '../js/track.js';
import { VEICULOS } from '../js/veiculos.js';

const tipos = TIPOS.filter((t) => process.argv.includes(t));
const alvo = tipos.length ? tipos : TIPOS;
/** quanto menor, melhor. */
const MENOS = { aceleracao: true, freio: true };
const ganho = (id, de, para) => (MENOS[id] ? de - para : para - de) / de;
/** todos os percursos em cada tipo de chão, para medir o tempo de volta. */
const pistas = MAPS.flatMap((map) => map.routes.map((route) => ({ nome: `${map.id}/${route.id}`, track: buildTrack(map, route) })));

/** uma volta com o piloto automático, sem rivais por perto. devolve o tempo, ou nulo se não chegou. */
function volta(track, kind) {
  const car = new Car(track, 0, kind);
  car.place(track.startS, track.lineFor(kind).d[Math.round(track.startS)], 0);
  const piloto = new Driver(track, car, { skill: 0.62 });
  piloto.awake = true;
  for (let t = 0; t < 240; t += STEP) {
    piloto.drive(STEP);
    car.step(STEP);
    if (car.s >= track.finishS) return t;
  }
  return null;
}

const casos = {
  'seis de cada tipo, com nome, frase e preço que só sobe': () => {
    assert.equal(new Set(TODOS.map((m) => m.id)).size, TODOS.length);
    for (const t of TIPOS) {
      const list = MODELOS[t];
      assert.equal(list.length, 6, t);
      list.forEach((m, i) => {
        assert.equal(`${m.name}${m.line}`, `${m.name}${m.line}`.toLowerCase());
        assert.ok(i === 0 ? m.price === 0 : m.price > list[i - 1].price, m.id);
      });
    }
  },
  'o de fábrica sem peças é exatamente o de sempre, e os rivais também': () => {
    for (const t of TIPOS) {
      const base = MODELOS[t][0].id;
      assert.equal(montar(t, base), VEICULOS[t]);
      assert.equal(montar(t, 'não existe'), VEICULOS[t]);
      for (const { share } of LEVELS) assert.equal(rival(VEICULOS[t], share), VEICULOS[t]);
    }
  },
  'cada peça melhora o que promete, em todos os níveis e em todos os modelos': () => {
    for (const t of alvo) {
      for (const m of MODELOS[t]) {
        PECAS.forEach(({ id }, i) => {
          let antes = medir(montar(t, m.id));
          for (let n = 1; n <= NIVEL_MAX; n++) {
            const agora = medir(montar(t, m.id, PECAS.map((_, k) => (k === i ? n : 0))));
            assert.ok(ganho(id, antes[id], agora[id]) > 0.006, `${m.id} ${id} ${n}: ${antes[id]} -> ${agora[id]}`);
            // e não estraga nenhuma das outras
            for (const { id: outra } of PECAS) assert.ok(ganho(outra, antes[outra], agora[outra]) > -0.02, `${m.id}: ${id} ${n} piorou ${outra}`);
            antes = agora;
          }
        });
      }
    }
  },
  'turbo dá mais arrancada a cada nível, e nitro sem turbo não existe': () => {
    assert.deepEqual(instalados([0, 3]), EXTRAS.map(() => 0));
    assert.deepEqual(instalados([9, -2]), [NIVEL_MAX, 0]);
    for (const t of alvo) {
      const base = MODELOS[t][0].id;
      assert.equal(montar(t, base, null, [0, 2]), VEICULOS[t]);
      let antes = medir(montar(t, base));
      for (let n = 1; n <= NIVEL_MAX; n++) {
        const kind = montar(t, base, null, [n, n]);
        assert.deepEqual([kind.spec.turbo, kind.spec.nitro], [n, n]);
        const agora = medir(kind);
        assert.ok(ganho('aceleracao', antes.aceleracao, agora.aceleracao) > 0.006, `${t} turbo ${n}: ${antes.aceleracao} -> ${agora.aceleracao}`);
        antes = agora;
      }
      assert.ok(!rival(montar(t, base, null, [3, 3]), 0.5).spec.nitro, 'os rivais não ganham nitro');
    }
  },
  'os números anotados para as barras são os que se mede hoje': () => {
    for (const t of alvo) {
      const feitas = [...MODELOS[t].map((m) => medir(montar(t, m.id))), medir(montar(t, MODELOS[t].at(-1).id, PECAS.map(() => NIVEL_MAX)))];
      for (const { id } of PECAS) {
        const v = feitas.map((m) => m[id]);
        const [lo, hi] = [Math.min(...v), Math.max(...v)];
        const [pior, melhor] = MENOS[id] ? [hi, lo] : [lo, hi];
        for (const [era, e] of [[FAIXA[t][id][0], pior], [FAIXA[t][id][1], melhor]]) assert.ok(Math.abs(era / e - 1) < 0.003, `${t} ${id}: anotado ${era}, medido ${e.toFixed(3)}`);
      }
    }
  },
  'as barras ficam entre 0 e 1, e o mais caro ganha do de fábrica em tudo': () => {
    for (const t of alvo) {
      const list = MODELOS[t].map((m) => barras(montar(t, m.id)));
      for (const b of list) for (const v of Object.values(b)) assert.ok(v >= 0.05 && v <= 1);
      for (const { id } of PECAS) assert.ok(list.at(-1)[id] > list[0][id], `${t} ${id}`);
    }
  },
  'os rivais acompanham só uma parte do ganho': () => {
    for (const t of alvo) {
      const meu = montar(t, MODELOS[t].at(-1).id, PECAS.map(() => NIVEL_MAX));
      let antes = medir(VEICULOS[t]).velocidade;
      for (const { share } of LEVELS) {
        const { velocidade } = medir(rival(meu, share));
        assert.ok(velocidade > antes && velocidade < medir(meu).velocidade, `${t} ${share}`);
        antes = velocidade;
      }
    }
  },
  'peça fica mais cara a cada nível e a cada modelo, e no máximo não se compra mais': () => {
    for (const part of PECAS) {
      const [a, b] = [MODELOS.carro[0], MODELOS.carro[5]];
      assert.ok(precoPeca(a, part, 0) < precoPeca(a, part, 1) && precoPeca(a, part, 1) < precoPeca(a, part, 2));
      assert.ok(precoPeca(b, part, 0) > precoPeca(a, part, 0));
      assert.equal(precoPeca(a, part, NIVEL_MAX), null);
    }
  },
  'batida entre pesos diferentes: a força é a mesma, e o mais leve sai mais empurrado': () => {
    const { track } = pistas[0];
    const leve = new Car(track, 0, montar('caminhonete', 'mula'));
    const pesada = new Car(track, 1, montar('caminhonete', 'trovoada'));
    leve.place(400, 0, 24);
    pesada.place(403.4, 0, 14);
    const antes = [leve.vx * leve.spec.mass + pesada.vx * pesada.spec.mass, leve.vz * leve.spec.mass + pesada.vz * pesada.spec.mass];
    const [v0, w0] = [Math.hypot(leve.vx, leve.vz), Math.hypot(pesada.vx, pesada.vz)];
    assert.ok(hitCars(leve, pesada) > 0);
    const depois = [leve.vx * leve.spec.mass + pesada.vx * pesada.spec.mass, leve.vz * leve.spec.mass + pesada.vz * pesada.spec.mass];
    antes.forEach((v, i) => assert.ok(Math.abs(v - depois[i]) < 1e-6 * (1 + Math.abs(v))));
    const [dv, dw] = [Math.abs(Math.hypot(leve.vx, leve.vz) - v0), Math.abs(Math.hypot(pesada.vx, pesada.vz) - w0)];
    assert.ok(dv > dw * 1.4, `${dv} ${dw}`);
  },
  'todo modelo termina todos os percursos, e no fim das contas o mais caro é o mais rápido': () => {
    for (const t of alvo) {
      let antes = Infinity;
      for (const m of MODELOS[t]) {
        let soma = 0;
        for (const { nome, track } of pistas) {
          const tempo = volta(track, montar(t, m.id));
          assert.ok(tempo !== null, `${m.id} não terminou ${nome}`);
          soma += tempo;
        }
        console.log('   ', m.id.padEnd(12), `${(soma / pistas.length).toFixed(1)} s em média`);
        assert.ok(soma < antes * 0.999, `${m.id} não é mais rápido que o anterior`);
        antes = soma;
      }
    }
  },
  'corrida inteira com o mais forte e todas as peças: os quatro chegam': () => {
    for (const t of alvo) {
      const kind = montar(t, MODELOS[t].at(-1).id, PECAS.map(() => NIVEL_MAX));
      for (const { nome, track } of pistas.filter((_, i) => i % 5 === 2)) {
        const race = new Race(track, { level: 2, kind });
        const piloto = new Driver(track, race.player, { skill: 0.62 });
        for (let s = 0; s < 260 && race.done.some((d) => d === null); s += STEP) {
          piloto.awake = race.state === 'corrida';
          if (!race.auto) piloto.drive(STEP, race.cars);
          race.step(STEP);
        }
        assert.ok(race.done.every((d) => d !== null), `${t} ${nome}: ${race.done}`);
      }
    }
  },
};

let bad = 0;
for (const [nome, caso] of Object.entries(casos)) {
  try {
    caso();
    console.log('  ✓', nome);
  } catch (e) {
    bad++;
    console.log('  ✗', nome, '\n   ', e.message);
  }
}
console.log(bad ? `${bad} problema(s)` : 'modelos ok');
process.exit(bad ? 1 : 0);
