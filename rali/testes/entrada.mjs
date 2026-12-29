/** a apresentação antes da largada: todo mundo chega reto e para no lugar, em todos os percursos e com os três veículos. uso: node testes/entrada.mjs [mapa] */
import assert from 'node:assert/strict';
import { Entrada, fiscal } from '../js/entrada.js';
import { Race, STEP } from '../js/race.js';
import { MAPS } from '../js/routes.js';
import { buildTrack } from '../js/track.js';
import { FROTA } from '../js/veiculos.js';

const args = process.argv.slice(2);
const maps = MAPS.filter((m) => args.includes(m.id));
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
for (const map of maps.length ? maps : MAPS) for (const route of map.routes) {
  const track = buildTrack(map, route);
  for (const kind of FROTA) for (const solo of [false, true]) {
    caso(`${map.id}/${route.id} ${kind.id}${solo ? ' no treino' : ''}`, () => {
      const race = new Race(track, { kind, solo });
      const slots = race.cars.map((c) => [c.s, c.d]);
      const e = new Entrada(race);
      assert.equal(race.state, 'entrada');
      assert.ok(e.length > 8 && e.length < 13, `dura ${e.length} s`);
      assert.deepEqual(e.list.map((q) => q.id), ['lugar', 'chega', 'voce', ...(solo ? [] : ['rivais']), 'bandeira']);
      const eye = { x: 0, y: 0, z: 0 };
      const camera = {
        snap() {},
        shot() {},
        cena([x, y, z], to) {
          Object.assign(eye, { x, y, z });
          assert.ok([...to, x, y, z].every(Number.isFinite), 'câmera sem lugar');
          const q = track.nearest?.(x, z) ?? null;
          const floor = track.heightAt(x, z, q?.s ?? track.startS);
          assert.ok(y > floor + 0.1, `${e.take.id}: câmera a ${(y - floor).toFixed(2)} m do chão`);
        },
      };
      let last = -1;
      let gone = 0;
      for (let t = 0; t < 20 && !e.done; t += STEP) {
        e.step(STEP);
        if (e.done) break;
        e.film(camera, STEP, race.player);
        race.cars.forEach((c, i) => {
          assert.ok(Math.abs(c.d - slots[i][1]) < 0.45, `${e.take.id}: piloto ${i} torto, ${(c.d - slots[i][1]).toFixed(2)} m`);
          assert.ok(c.s < slots[i][0] + 0.6, `${e.take.id}: piloto ${i} passou ${(c.s - slots[i][0]).toFixed(2)} m`);
          assert.ok(c.speed > -0.3, `${e.take.id}: piloto ${i} de ré`);
          assert.ok(c.fallen <= 0, `${e.take.id}: piloto ${i} caiu`);
        });
        if (e.take.id === 'voce' && e.t > e.take.time - 0.1) gone = Math.max(gone, slots[0][0] - race.player.s);
        last = e.i;
      }
      assert.equal(last, e.list.length - 1);
      assert.ok(gone < 1.2, `na tomada do seu veículo ele ainda estava a ${gone.toFixed(1)} m do lugar`);
      e.park();
      race.cars.forEach((c, i) => assert.deepEqual([c.s, c.d, c.speed], [...slots[i], 0]));
    });
  }
  caso(`${map.id}/${route.id}: a bandeira fica fora da pista, na largada e na chegada`, () => {
    const race = new Race(track, { kind: FROTA[0] });
    for (const from of [race.player.s, null]) {
      const f = fiscal(track, from);
      assert.ok(f.d > track.hw[Math.round(f.s)] + 0.3);
      assert.ok(from === null ? f.s < track.finishS && f.s > track.finishS - 8 : f.s > from + 6 && f.s < track.startS + 6);
      for (const c of from === null ? [] : race.cars) assert.ok(Math.abs(c.s - f.s) > 5 || Math.abs(c.d - f.d) > 2, 'em cima de um rival');
    }
  });
}
console.log(bad ? `\n${bad} problema(s)` : '\nentrada ok');
process.exit(bad ? 1 : 0);
