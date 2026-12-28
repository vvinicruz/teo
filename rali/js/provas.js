/**
 * pista de provas: uma reta plana de terra, sem fim, onde cada veículo mostra o que rende na mesma física da corrida.
 * é daqui que saem os números e as barras da garagem.
 */
import { MODELOS, NIVEL_MAX, PECAS, montar } from './modelos.js';
import { Car } from './physics.js';
import { clamp, lerp } from './util.js';

const N = 4000;
/** aderência de uma estrada de terra comum, como a dos mapas. */
const PISO = 0.9;
const zeros = new Float64Array(N);
const RETA = {
  n: N, startS: 100, finishS: N - 100, hw: new Float64Array(N).fill(8), bank: zeros, th: zeros, tx: zeros, tz: new Float64Array(N).fill(1), map: { barranco: 0 },
  toWorld: (s, d, out) => Object.assign(out, { x: -d, z: s, th: 0 }),
  project: (x, z, hint, out) => Object.assign(out, { i: clamp(Math.round(z), 0, N - 1), s: z, d: -x, over: 0 }),
  surfaceAt: (s, d, x, z, out) => Object.assign(out, { grip: PISO, drag: 0.045, off: 0, kind: 'pista', sink: 0 }),
  roadAt: () => 0, terrainAt: () => 0, mirror: () => 0,
};
const DT = 1 / 120;
const CEM = 100 / 3.6;

const cache = new Map();
/** velocidade máxima (km/h), segundos de 0 a 100, metros de 100 a 0, aderência de lado (g) e quanto do piso ruim a suspensão resolve. */
export function medir(kind) {
  if (cache.has(kind.key)) return cache.get(kind.key);
  const car = new Car(RETA, 0, kind);
  for (let i = 0; i < 60; i++) car.step(DT);
  car.input.throttle = 1;
  let t = 0;
  let cem = null;
  let seen = 0;
  while (t < 60) {
    car.step(DT);
    t += DT;
    if (cem === null && car.speed >= CEM) cem = t;
    if (cem !== null && t > 14 && Math.round(t * 120) % 120 === 0) {
      if (car.speed - seen < 0.03) break;
      seen = car.speed;
    }
  }
  const top = car.speed;
  // solta a reta de novo, a 100 por hora, e freia com tudo
  car.place(500, 0, CEM);
  for (let i = 0; i < 30; i++) {
    car.step(DT);
    car.vz = CEM;
  }
  Object.assign(car.input, { throttle: 0, brake: 1 });
  const from = car.z;
  let q = 0;
  while (car.speed > 0.4 && q++ < 1500) car.step(DT);
  const { spec } = kind;
  const out = {
    velocidade: top * 3.6, aceleracao: cem ?? 60, freio: car.z - from, tracao: PISO * spec.tyre,
    suspensao: (1.35 - spec.soft) * 0.5 + (spec.rough - 0.9) * 0.9 + (spec.deep - 0.3) * 0.6,
    peso: spec.mass,
  };
  cache.set(kind.key, out);
  return out;
}

/** quanto menor, melhor. */
const MENOS = { aceleracao: true, freio: true };
const limites = new Map();
/** o pior e o melhor número de cada tipo, contando o melhor modelo com todas as peças. */
function faixa(type) {
  if (!limites.has(type)) {
    const list = MODELOS[type].map((m) => medir(montar(type, m.id)));
    list.push(medir(montar(type, MODELOS[type].at(-1).id, PECAS.map(() => NIVEL_MAX))));
    limites.set(type, Object.fromEntries(PECAS.map(({ id }) => {
      const all = list.map((m) => m[id]);
      const lo = Math.min(...all);
      const hi = Math.max(...all);
      return [id, MENOS[id] ? [hi, lo] : [lo, hi]];
    })));
  }
  return limites.get(type);
}

/** as cinco barras da garagem, de 0 a 1, dentro do que existe para aquele tipo de veículo. */
export function barras(kind) {
  const m = medir(kind);
  const range = faixa(kind.id);
  return Object.fromEntries(PECAS.map(({ id }) => {
    const [bad, good] = range[id];
    return [id, clamp(lerp(0.22, 1, (m[id] - bad) / (good - bad || 1)), 0.05, 1)];
  }));
}
