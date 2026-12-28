/**
 * confere o filme das 12 técnicas em todos os percursos, sem gráficos: em cada plano o carro tem de seguir
 * na pista, sem bater, sem parar e na posição combinada.
 *
 *   node rali/testes/filme.mjs [mapa] [veículo]
 */
import { dirigir, EMBALO, formar, roteiro, segurar } from '../js/cenas.js';
import { Race, STEP } from '../js/race.js';
import { MAPS } from '../js/routes.js';
import { buildTrack } from '../js/track.js';
import { FROTA } from '../js/veiculos.js';
import { populate } from '../js/world.js';

const SOL = { bosque: [10, 14.5], lago: [-9, 8.5], aurora: [14, 22], jequitiba: [12, 19], rio: [-38, 34], temporal: [30, 42], poeira: [-30, 29], canion: [-8, 10], salina: [12, 25] };
const rad = Math.PI / 180;
const args = process.argv.slice(2);
const maps = MAPS.filter((m) => args.includes(m.id));
const kinds = FROTA.filter((k) => args.includes(k.id));
let bad = 0;
for (const kind of kinds.length ? kinds : FROTA) for (const map of maps.length ? maps : MAPS) {
  for (const route of map.routes) {
    const track = buildTrack(map, route);
    const world = populate(track, 1);
    const [side, high] = SOL[route.id].map((v) => v * rad);
    const sun = { x: Math.sin(side) * Math.cos(high), y: Math.sin(high), z: Math.cos(side) * Math.cos(high) };
    const race = new Race(track, { level: 1, colliders: world.colliders, kind });
    const pace = dirigir(race);
    const plan = roteiro(track, sun, world, pace);
    const notes = [];
    let low = 999;
    for (const [key, scene] of Object.entries(plan)) {
      formar(race, pace, scene);
      let hit = '';
      let slow = 999;
      let off = 0;
      let close = 99;
      const time = EMBALO + (key === 'x' ? 5.2 : 2.85);
      for (let t = 0; t < time; t += STEP) {
        segurar(race, scene.lugar);
        race.step(STEP);
        const me = race.player;
        for (const e of race.drain()) if (e.type === 'bate' && (e.car === me || e.other === me) && e.power > 2) hit = `bateu em ${e.what}`;
        if (t < EMBALO) continue;
        slow = Math.min(slow, me.speed * 3.6);
        off = Math.max(off, Math.abs(me.d) - track.hw[Math.round(me.s)]);
        for (let i = 1; i < 4; i++) close = Math.min(close, Math.hypot(race.cars[i].x - me.x, race.cars[i].z - me.z));
      }
      const why = [hit, slow < 40 && `só ${slow.toFixed(0)} km/h`, off > 0.8 && `saiu ${off.toFixed(1)} m`, close < 5 && `rival a ${close.toFixed(1)} m`, race.position() !== scene.lugar && `terminou em P${race.position()}`].filter(Boolean);
      if (why.length) notes.push(`   ${key} (s ${scene.s.toFixed(0)}): ${why.join(', ')}`);
      low = Math.min(low, slow);
    }
    bad += notes.length;
    console.log(`${notes.length ? 'ruim' : 'ok  '} ${kind.id} ${map.id}/${route.id}: ${Object.keys(plan).length} planos, menor velocidade ${low.toFixed(0)} km/h`);
    for (const n of notes) console.log(n);
  }
}
process.exit(bad ? 1 : 0);
