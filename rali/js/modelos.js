/**
 * a garagem inteira: os modelos de cada tipo, quanto custam, o que muda na física de um para o outro e as peças da oficina.
 * o primeiro de cada lista é o de fábrica: é de graça e tem exatamente os números de veiculos.js.
 * o desenho de cada um está em gfx/carros.js, gfx/caminhonetes.js e gfx/motos.js.
 */
import { lerp } from './util.js';
import { VEICULOS } from './veiculos.js';

/** o que a oficina melhora. `part` = a peça que se compra; `line` = o que ela muda na pista. */
export const PECAS = [
  { id: 'velocidade', name: 'velocidade', part: 'câmbio de corrida', line: 'troca de marcha mais rápido e vai mais longe na reta', cost: 1 },
  { id: 'aceleracao', name: 'aceleração', part: 'motor preparado', line: 'sai mais forte das curvas', cost: 1.15 },
  { id: 'freio', name: 'freio', part: 'discos ventilados', line: 'para em menos metros', cost: 0.85 },
  { id: 'tracao', name: 'tração', part: 'pneus de garra', line: 'escorrega menos em qualquer piso', cost: 1.3 },
  { id: 'suspensao', name: 'suspensão', part: 'amortecedores', line: 'perde menos embalo em buraco, água e areia', cost: 0.9 },
];
export const NIVEL_MAX = 3;
/**
 * o que não vem de fábrica em nenhum modelo e a oficina instala: vira `spec.turbo` e `spec.nitro`, que a física já entende.
 * `after` = o que tem de estar instalado antes.
 */
export const EXTRAS = [
  { id: 'turbo', name: 'turbo', part: 'turbo', line: 'empurra mais com o pé embaixo, e assobia', cost: 1.5 },
  { id: 'nitro', name: 'nitro', part: 'nitro', line: 'um botão que dispara o motor. a garrafa enche com manobra', cost: 1.9, after: 'turbo' },
];

export const MODELOS = {
  carro: [
    { id: 'pioneiro', name: 'pioneiro', line: 'o de fábrica: equilibrado e fácil de entender', price: 0 },
    {
      id: 'pipoca', name: 'pipoca', line: 'pequeno e leve: freia curto e vira rápido, mas sofre na reta', price: 1800,
      size: { side: 0.9, top: 1.47, nose: 1.78, tail: -1.68 },
      spec: { mass: 910, front: 1.13, rear: 1.09, half: 0.745, cg: 0.47, power: 190000, force: 9700, top: 52, drag: 1.06, brake: 1.12, bite: 1.05, tyre: 1.045, soft: 1.1, rough: 0.99, drive: [0.56, 0.44] },
    },
    {
      id: 'rabeta', name: 'rabeta', line: 'tração traseira: solta a traseira fácil e rende manobra', price: 3200,
      size: { side: 0.96, top: 1.34, nose: 2.14, tail: -2.08 },
      spec: { mass: 1070, front: 1.33, rear: 1.2, cg: 0.44, power: 252000, force: 11600, top: 57, drag: 1.06, brake: 1.1, bite: 1.03, tyre: 1.045, soft: 0.96, rough: 1.01, drive: [0.16, 0.84] },
    },
    {
      id: 'cordilheira', name: 'cordilheira', line: 'sedã de tração nas quatro: firme em qualquer piso', price: 5400,
      size: { side: 0.97, top: 1.44, nose: 2.18, tail: -2.2 },
      spec: { mass: 1210, front: 1.31, rear: 1.27, half: 0.78, power: 268000, force: 12800, top: 58, drag: 1.12, brake: 1.14, bite: 1.06, tyre: 1.055, soft: 0.8, rough: 1.05, drive: [0.46, 0.54] },
    },
    {
      id: 'lince', name: 'lince', line: 'motor no meio e pouco peso: dispara e pede mão firme', price: 8600,
      size: { side: 1.0, top: 1.4, nose: 1.92, tail: -1.92 },
      spec: { mass: 990, front: 1.19, rear: 1.13, half: 0.79, cg: 0.44, power: 322000, force: 12600, top: 60, drag: 1.14, brake: 1.18, bite: 1.09, tyre: 1.075, soft: 0.88, rough: 1.06, drive: [0.34, 0.66] },
    },
    {
      id: 'cometa', name: 'cometa', line: 'protótipo de campeonato: o mais rápido de todos', price: 12800,
      size: { side: 1.04, top: 1.31, nose: 2.26, tail: -2.2 },
      spec: { mass: 1060, front: 1.33, rear: 1.28, half: 0.82, cg: 0.42, power: 372000, force: 13800, top: 63, drag: 1.14, brake: 1.24, bite: 1.13, tyre: 1.11, soft: 0.72, rough: 1.12, drive: [0.45, 0.55] },
    },
  ],
  caminhonete: [
    { id: 'tropeira', name: 'tropeira', line: 'a de fábrica: pesada, alta e boa de barro', price: 0 },
    {
      id: 'mula', name: 'mula', line: 'curta e leve: a mais fácil de colocar na curva', price: 1900,
      size: { side: 0.97, top: 1.82, nose: 2.28, tail: -2.24 },
      spec: { mass: 1420, front: 1.38, rear: 1.37, half: 0.79, cg: 0.68, wheel: 0.385, power: 254000, force: 13400, top: 49, drag: 1.54, brake: 1.06, bite: 1.04, tyre: 0.965, soft: 0.56, rough: 1.1 },
    },
    {
      id: 'boiadeira', name: 'boiadeira', line: 'cabine dupla e entre-eixos longo: anda reta e não assusta', price: 3400,
      size: { side: 1.03, top: 2.02, nose: 2.62, tail: -2.55 },
      spec: { mass: 1960, front: 1.64, rear: 1.66, cg: 0.75, power: 372000, force: 18000, top: 52.5, drag: 1.74, brake: 1.06, bite: 1.05, tyre: 0.955, soft: 0.46, rough: 1.13 },
    },
    {
      id: 'onca', name: 'onça', line: 'suspensão alta e pneu enorme: água e areia não seguram ela', price: 5600,
      size: { side: 1.08, top: 2.18, nose: 2.5, tail: -2.42 },
      spec: { mass: 1790, front: 1.52, rear: 1.53, half: 0.86, cg: 0.78, wheel: 0.44, power: 368000, force: 18600, top: 51.5, drag: 1.76, brake: 1.08, bite: 1.06, tyre: 0.985, soft: 0.24, rough: 1.22, stop: 0.3, deep: 0.43, droop: 0.25 },
    },
    {
      id: 'carcara', name: 'carcará', line: 'feita para o deserto: engole buraco e salta sem reclamar', price: 9000,
      size: { side: 1.1, top: 2.02, nose: 2.5, tail: -2.48 },
      spec: { mass: 1660, front: 1.6, rear: 1.57, half: 0.88, cg: 0.7, wheel: 0.43, power: 438000, force: 18400, top: 57, drag: 1.68, brake: 1.14, bite: 1.09, tyre: 1.01, soft: 0.3, rough: 1.26, stop: 0.32, deep: 0.46, droop: 0.28 },
    },
    {
      id: 'trovoada', name: 'trovoada', line: 'diesel gigante: empurra quem estiver na frente', price: 13200,
      size: { side: 1.12, top: 2.3, nose: 2.64, tail: -2.64 },
      spec: { mass: 2280, front: 1.67, rear: 1.66, half: 0.88, cg: 0.76, wheel: 0.44, power: 648000, force: 25800, top: 58, drag: 1.9, brake: 1.16, bite: 1.11, tyre: 1.035, soft: 0.34, rough: 1.2, drive: [0.45, 0.55] },
    },
  ],
  moto: [
    { id: 'cutia', name: 'cutia', line: 'a de fábrica: leve, ágil e honesta', price: 0 },
    {
      id: 'mosquito', name: 'mosquito', line: 'a mais leve: muda de direção num piscar', price: 1500,
      spec: { mass: 182, power: 38500, force: 1680, top: 45.5, drag: 0.34, brake: 1.06, bite: 1.05, tyre: 1.035, soft: 0.95, lock: [0.45, 0.1] },
    },
    {
      id: 'gafanhoto', name: 'gafanhoto', line: 'suspensão de enduro: passa por raiz e pedra sem pular', price: 2900,
      spec: { mass: 196, power: 46500, force: 1880, top: 48, brake: 1.06, bite: 1.05, tyre: 1.03, soft: 0.7, rough: 1.1, fall: 9.8, stop: 0.25, deep: 0.36 },
    },
    {
      id: 'marimbondo', name: 'marimbondo', line: 'nervosa: sai da curva empinando e voa nos saltos', price: 5000,
      spec: { mass: 188, power: 55000, force: 2120, top: 50, drag: 0.35, brake: 1.12, bite: 1.08, tyre: 1.055, soft: 0.78, rough: 1.1, fall: 9.4, stop: 0.25, deep: 0.36 },
    },
    {
      id: 'gaviao', name: 'gavião', line: 'moto de rali: estável, rápida e feita para chão ruim', price: 8000,
      size: { nose: 1.08 },
      spec: { mass: 206, front: 0.79, rear: 0.72, power: 64500, force: 2330, top: 54.5, drag: 0.35, brake: 1.14, bite: 1.1, tyre: 1.07, soft: 0.6, rough: 1.18, fall: 10.6, stop: 0.26, deep: 0.38 },
    },
    {
      id: 'jaguatirica', name: 'jaguatirica', line: 'big trail de viagem: a mais forte e a mais difícil de derrubar', price: 11800,
      size: { nose: 1.12, tail: -1.16 },
      spec: { mass: 268, front: 0.82, rear: 0.75, cg: 0.7, power: 96000, force: 3140, top: 59, drag: 0.42, brake: 1.18, bite: 1.13, tyre: 1.085, soft: 0.62, rough: 1.16, fall: 12, stop: 0.25, deep: 0.37 },
    },
  ],
};

export const TIPOS = Object.keys(MODELOS);
/** todos os modelos, cada um com o tipo dele. */
export const TODOS = TIPOS.flatMap((type) => MODELOS[type].map((m) => ({ ...m, type })));
export const modelo = (type, id) => MODELOS[type].find((m) => m.id === id) ?? MODELOS[type][0];

const ZERO = PECAS.map(() => 0);
const nivel = (v) => Math.min(NIVEL_MAX, Math.max(0, Math.round(v) || 0));
/** o nível de cada peça, e só os que existem. */
export const niveis = (list) => PECAS.map((_, i) => nivel(list?.[i]));
/** o nível de cada extra. sem o que vem antes, não vale nada. */
export const instalados = (list) => {
  const out = EXTRAS.map((_, i) => nivel(list?.[i]));
  return out.map((n, i) => (EXTRAS[i].after && !out[EXTRAS.findIndex((e) => e.id === EXTRAS[i].after)] ? 0 : n));
};

/** o que acompanha o peso e o tamanho quando o modelo não diz outra coisa: mola, amortecedor, limites do pneu e inércia. */
function crescer(S, o) {
  const k = (o.mass ?? S.mass) / S.mass;
  const l = ((o.front ?? S.front) + (o.rear ?? S.rear)) / (S.front + S.rear);
  const w = S.half ? (o.half ?? S.half) / S.half : 1;
  const g = (o.top ?? S.top) / S.top;
  return {
    ...S,
    inertiaYaw: S.inertiaYaw * k * l * l, inertiaPitch: S.inertiaPitch * k * l * l, inertiaRoll: S.inertiaRoll * k * w * w,
    spring: S.spring * k, bump: S.bump * k, rebound: S.rebound * k, load: S.load * k, axle: S.axle * k,
    coast: S.coast * k, back: S.back * k, slip: S.slip * k, gears: S.gears.map((v) => v * g),
    ...o,
  };
}

/** quanto cada nível de cada peça muda nos números. */
function ajustar(S, n) {
  const [vel, ace, fre, tra, sus] = n;
  return {
    ...S,
    top: S.top * (1 + 0.04 * vel), gears: S.gears.map((v) => v * (1 + 0.03 * vel)), drag: S.drag * (1 - 0.11 * vel), shift: S.shift * (1 - 0.2 * vel),
    power: S.power * (1 + 0.07 * ace), force: S.force * (1 + 0.045 * ace), hook: S.hook * (1 + 0.04 * ace),
    brake: S.brake * (1 + 0.05 * fre), bite: S.bite * (1 + 0.045 * fre),
    tyre: S.tyre * (1 + 0.016 * tra),
    soft: S.soft * (1 - 0.13 * sus), rough: S.rough * (1 + 0.035 * sus), bump: S.bump * (1 + 0.09 * sus), rebound: S.rebound * (1 + 0.09 * sus),
    ...(S.fall ? { fall: S.fall + 0.7 * sus } : {}),
  };
}

const feitos = new Map();
/** o veículo pronto para correr, com as peças e os extras que tiver. o de fábrica sem nada é o próprio objeto de veiculos.js. */
export function montar(type, id, parts = ZERO, extras = null) {
  const base = VEICULOS[type] ?? VEICULOS.carro;
  const m = modelo(base.id, id);
  const n = niveis(parts);
  const x = instalados(extras);
  const key = `${m.id}/${n.join('')}${x.some(Boolean) ? `+${x.join('')}` : ''}`;
  if (key === base.key) return base;
  if (!feitos.has(key)) {
    const { spec = {}, body, size, cam, pipe, spray, flame, grid } = m;
    const extra = Object.fromEntries(Object.entries({ pipe, flame, grid }).filter(([, v]) => v !== undefined));
    feitos.set(key, {
      ...base, ...extra, model: m.id, key, spec: { ...ajustar(crescer(base.spec, spec), n), ...Object.fromEntries(EXTRAS.map((e, i) => [e.id, x[i]])) },
      body: { ...base.body, ...body }, size: { ...base.size, ...size }, cam: { ...base.cam, ...cam }, spray: { ...base.spray, ...spray },
    });
  }
  return feitos.get(key);
}

/**
 * os rivais correm com o de fábrica e acompanham só uma parte do seu ganho (`share`, de 0 a 1): quem investe na garagem
 * sente a diferença, e quem não investe corre contra os mesmos de sempre.
 */
export function rival(kind, share) {
  const base = VEICULOS[kind.id];
  if (kind === base) return base;
  const key = `${base.key}~${kind.key}~${share}`;
  if (!feitos.has(key)) {
    const a = base.spec;
    const b = kind.spec;
    const w = b.mass / a.mass;
    const mix = (k, by = 1) => lerp(a[k], b[k] / by, share);
    feitos.set(key, {
      ...base, key, spec: {
        ...a, power: mix('power', w), force: mix('force', w), drag: mix('drag', w), top: mix('top'), gears: a.gears.map((v, i) => lerp(v, b.gears[i], share)),
        brake: mix('brake'), bite: mix('bite'), hook: mix('hook'), shift: mix('shift'), tyre: mix('tyre'), soft: mix('soft'), rough: mix('rough'), ...(a.fall ? { fall: mix('fall') } : {}),
      },
    });
  }
  return feitos.get(key);
}

const redondo = (v) => Math.round(v / 10) * 10;
/** preço do próximo nível de uma peça: cresce com o nível e com o modelo. nulo quando já está no máximo. */
export const precoPeca = (model, part, level) => (level >= NIVEL_MAX ? null : redondo((240 + model.price * 0.055) * part.cost * [1, 1.8, 3][level]));
