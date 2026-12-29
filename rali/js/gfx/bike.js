/** a moto de trilha: quadro, motor, plásticos, garfo e balança que trabalham, rodas raiadas e o piloto em cima. os outros modelos trocam peças desta. */
import { TAU, lerp, smooth } from '../util.js';
import { MOTOS } from './motos.js';
import { Parts, curve, join } from './parts.js';
import { kitMoto } from './pecas.js';
import { CASCO, Corpo, MOTO, OCULTO, OSSO, OSSOS, ROUPA, TORSO, sculptRider } from './rider.js';
import { turned } from './wheel.js';

/** materiais só da moto, além dos nove comuns. */
const PLASTICO = 9;
const MOTOR = 10;
const QUADRO = 11;
const PLACA = 18;
const BANCO = 19;
const DISCO = 20;
const LANTERNA = 21;
const MOLA = 22;
const VIDRO = 23;
const BAU = 24;
const PISCA = 25;

const RAKE = -Math.atan2(-MOTO.up[2], MOTO.up[1]);
/** ponto do garfo a `t` metros do eixo da roda, subindo. */
const fork = (t, z = 0) => [MOTO.front[1] + MOTO.up[1] * t - MOTO.up[2] * z, MOTO.front[2] + MOTO.up[2] * t + MOTO.up[1] * z];

/** chapa que segue uma linha no meio da moto: [altura, frente, meia largura, quanto as bordas caem]. serve de para-lama e de máscara. */
function blade(p, line, m, { n = 14, k = 8, thick = 0.006, edge = 2.2 } = {}) {
  const pts = curve(line, n);
  const up = pts.map((_, i) => {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(n, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l];
  });
  const s = up[0][0] + up[0][1] * 0.2 >= 0 ? 1 : -1;
  const grid = pts.map(([y, z, w, d], i) => Array.from({ length: k + 1 }, (_, j) => {
    const u = (j / k) * 2 - 1;
    const f = d * Math.abs(u) ** edge * s;
    return [w * u, y - up[i][0] * f, z - up[i][1] * f];
  }));
  p.sheet(grid, (q, i) => [0, -up[i][0] * thick * s, -up[i][1] * thick * s], m);
}

/** volume comprido e arredondado (tanque, banco): cada estação = [topo, frente, meia largura, altura, meia largura embaixo]. */
function hull(p, line, m, { n = 12, sides = 14, pow = 0.62 } = {}) {
  const rows = curve(line, n).map(([top, z, w, h, b]) => Array.from({ length: sides }, (_, k) => {
    const t = (k / sides) * TAU;
    const c = Math.cos(t);
    const s = Math.sin(t);
    const v = Math.sign(s) * Math.abs(s) ** pow;
    return [Math.sign(c) * Math.abs(c) ** pow * lerp(b, w, v * 0.5 + 0.5), top - h * 0.5 + v * h * 0.5, z];
  }));
  p.loft(rows, m);
}

/** o piloto é o mesmo em todas: esculpido uma vez por detalhe. */
const pilotos = new Map();
const piloto = (cell) => {
  if (!pilotos.has(cell)) pilotos.set(cell, sculptRider(cell));
  return pilotos.get(cell);
};

const TANQUE = [[0.985, 0.385, 0.04, 0.05, 0.045], [1.03, 0.32, 0.08, 0.13, 0.1], [1.042, 0.21, 0.1, 0.2, 0.115], [1.022, 0.09, 0.095, 0.2, 0.112], [0.985, -0.03, 0.07, 0.15, 0.095]];
const ASSENTO = [[1.03, 0.15, 0.045, 0.04, 0.05], [1.0, 0.06, 0.062, 0.075, 0.075], [0.955, -0.12, 0.078, 0.085, 0.088], [0.94, -0.3, 0.084, 0.08, 0.092], [0.952, -0.48, 0.08, 0.068, 0.086], [0.972, -0.64, 0.06, 0.045, 0.07], [0.978, -0.7, 0.03, 0.02, 0.04]];
/** abas do radiador: nascem no tanque e abrem para a frente. */
const ABAS = {
  low: [[-0.11, 0.83], [0.04, 0.765], [0.2, 0.68], [0.36, 0.665], [0.475, 0.735]], high: [[-0.11, 0.93], [0.05, 0.985], [0.2, 1.01], [0.35, 0.985], [0.49, 0.905]],
  wide: (s, t) => lerp(0.094, 0.182, s ** 0.75) * (1 - 0.2 * (2 * t - 1) ** 2) - 0.03 * s * t,
};

function buildBike(cell, id, kit = '') {
  const line = MOTOS[id];
  const has = (k) => !line?.sem?.includes(k);
  const few = cell > 0.024;
  const p = new Parts();
  p.plain = cell > 0.045;
  const ring = few ? 12 : 26;
  const cano = { sides: few ? 5 : 8, seg: few ? 3 : 5 };
  const fio = { sides: few ? 3 : 5, seg: few ? 2 : 5 };
  const both = (f) => [1, -1].forEach(f);

  // ---------------------------------------------------------------- quadro e motor
  p.hold(OSSO.QUADRO);
  both((q) => {
    p.path([[q * 0.03, 0.985, 0.4], [q * 0.082, 0.87, 0.24], [q * 0.1, 0.7, 0.03], [q * 0.104, 0.5, -0.1], [q * 0.098, 0.36, -0.12]], 0.03, QUADRO, { ...cano, flat: 0.55 });
    p.path([[q * 0.018, 0.55, 0.385], [q * 0.066, 0.37, 0.33], [q * 0.08, 0.29, 0.21], [q * 0.085, 0.285, 0.0], [q * 0.092, 0.36, -0.12]], 0.016, QUADRO, cano);
    p.path([[q * 0.08, 0.81, -0.0], [q * 0.082, 0.885, -0.3], [q * 0.07, 0.925, -0.64]], 0.012, QUADRO, cano);
    p.path([[q * 0.09, 0.5, -0.12], [q * 0.088, 0.71, -0.35], [q * 0.072, 0.895, -0.58]], 0.011, QUADRO, cano);
    // pedaleiras com suporte
    p.bevel([q * 0.125, 0.4, -0.15], [0.022, 0.03, 0.028], 0.008, QUADRO);
    p.bevel([q * 0.19, 0.396, -0.17], [0.052, 0.009, 0.024], 0.004, 5);
    // radiadores atrás das abas
    if (has('radiador')) p.bevel([q * 0.092, 0.825, 0.315], [0.02, 0.09, 0.045], 0.008, MOTOR, { rx: RAKE * 0.35 });
  });
  p.path([[0, 0.93, 0.425], [0, 0.72, 0.425], [0, 0.54, 0.385]], 0.026, QUADRO, cano);
  p.lathe([0, 1.0, 0.405], [[0.0001, -0.02], [0.03, -0.02], [0.03, 0.02], [0.0001, 0.02]], 8, QUADRO, 1);
  p.tube([0, 0.94, 0.435], [0, 1.09, 0.36], 0.034, 0.034, QUADRO, few ? 8 : 12);
  // bloco do motor, cilindro inclinado, cabeçote e tampas
  p.bevel([0, 0.445, 0.07], [0.098, 0.115, 0.165], 0.045, MOTOR);
  p.bevel([0, 0.47, -0.06], [0.085, 0.09, 0.075], 0.035, MOTOR);
  p.bevel([0, 0.64, 0.165], [0.07, 0.105, 0.072], 0.02, MOTOR, { rx: 0.12 });
  p.bevel([0, 0.775, 0.182], [0.078, 0.05, 0.085], 0.024, QUADRO, { rx: 0.12 });
  p.bevel([0, 0.83, 0.188], [0.06, 0.018, 0.07], 0.012, 5, { rx: 0.12 });
  p.round([-0.095, 0.455, 0.02], [[0.098, 0], [0.098, 0.026], [0.09, 0.036], [0.07, 0.039], [0.066, 0.046], [0.03, 0.05], [0.0001, 0.05]], ring, MOTOR, -1);
  p.round([-0.095, 0.41, 0.165], [[0.055, 0], [0.055, 0.02], [0.046, 0.028], [0.0001, 0.03]], ring, MOTOR, -1);
  p.round([0.095, 0.43, 0.125], [[0.076, 0], [0.076, 0.022], [0.066, 0.032], [0.05, 0.034], [0.046, 0.04], [0.0001, 0.041]], ring, MOTOR, 1);
  p.round([0.085, 0.43, -0.065], [[0.05, 0], [0.05, 0.018], [0.04, 0.022], [0.0001, 0.022]], few ? 10 : 18, 1, 1);
  // protetor do motor
  p.bevel([0, 0.272, 0.08], [0.095, 0.007, 0.15], 0.004, 5);
  p.bevel([0, 0.34, 0.305], [0.085, 0.007, 0.095], 0.004, 5, { rx: -1.02 });
  // caixa do filtro e para-barro de dentro
  p.bevel([0, 0.745, -0.2], [0.075, 0.12, 0.15], 0.03, 1);
  p.bevel([0, 0.72, -0.375], [0.06, 0.16, 0.012], 0.006, 1, { rx: 0.16 });
  // mola do amortecedor traseiro
  const coil = few ? 0 : 6;
  p.tube([0, 0.4, -0.23], [0, 0.66, -0.13], 0.02, 0.024, 5, few ? 6 : 10);
  if (coil) p.path(Array.from({ length: coil * 7 + 1 }, (_, i) => {
    const t = i / (coil * 7);
    const a = t * coil * TAU;
    return [Math.cos(a) * 0.036, lerp(0.43, 0.63, t) + Math.sin(a) * 0.012, lerp(-0.218, -0.142, t) + Math.sin(a) * 0.034];
  }), 0.0062, MOLA, { sides: 5, seg: 1 });
  // escapamento: sai na frente do cilindro, contorna pela direita e termina na ponteira
  if (has('escape')) {
    p.path([[-0.025, 0.735, 0.24], [-0.045, 0.705, 0.335], [-0.085, 0.6, 0.355], [-0.118, 0.5, 0.27], [-0.13, 0.5, 0.11], [-0.128, 0.575, -0.06], [-0.12, 0.675, -0.2], [-0.115, 0.73, -0.29]], 0.021, 5, { sides: few ? 6 : 10, seg: few ? 3 : 6 });
    p.path([[-0.115, 0.735, -0.29], [-0.116, 0.752, -0.34], [-0.122, 0.812, -0.56], [-0.132, 0.862, -0.76], [-0.136, 0.88, -0.83]], (t) => 0.048 * smooth(-0.05, 0.16, t) * (1 - 0.28 * smooth(0.9, 1, t)), 5, { sides: few ? 8 : 14, seg: few ? 2 : 5 });
    p.path([[-0.1355, 0.878, -0.822], [-0.137, 0.885, -0.85]], 0.021, 6, { sides: 8, seg: 1 });
  }
  // pedal de freio e de câmbio
  p.path([[-0.135, 0.385, -0.12], [-0.15, 0.37, 0.0], [-0.155, 0.405, 0.06]], 0.008, 5, fio);
  p.path([[0.12, 0.425, -0.07], [0.145, 0.415, 0.0], [0.17, 0.42, 0.045]], 0.007, 5, fio);

  // ---------------------------------------------------------------- plásticos, tanque e banco
  const tank = line?.tank ?? TANQUE;
  hull(p, tank, PLASTICO, { n: few ? 6 : 12, sides: few ? 10 : 18 });
  // tampa, no ponto mais alto do tanque
  const lid = tank[2][0] - 1.042;
  p.lathe([0, 1.04 + lid, 0.235], [[0.03, -0.03], [0.03, 0.0], [0.0001, 0.0]], few ? 8 : 14, 1, 1);
  p.tube([0, 1.03 + lid, 0.235], [0, 1.056 + lid, 0.238], 0.031, 0.029, 1, few ? 8 : 14);
  p.tube([0, 1.056 + lid, 0.238], [0, 1.0565 + lid, 0.238], 0.029, 0.0005, 1, few ? 8 : 14);
  hull(p, line?.seat ?? ASSENTO, BANCO, { n: few ? 9 : 20, sides: few ? 10 : 18, pow: 0.55 });
  both((q) => {
    const { low, high, wide: open } = line?.abas ?? ABAS;
    if (has('abas')) p.panel(q, low, high, open, PLASTICO, { n: few ? 8 : 18, k: few ? 5 : 9, thick: 0.007 });
    // laterais: a placa com o número
    const wide = q > 0 ? 0.012 : 0.056;
    if (has('laterais')) p.panel(q, [[-0.1, 0.7], [-0.24, 0.63], [-0.44, 0.655], [-0.64, 0.815]], [[-0.1, 0.885], [-0.26, 0.905], [-0.46, 0.918], [-0.67, 0.95]],
      (s, t) => 0.1 + wide * smooth(0.02, 0.42, s) * smooth(1.12, 0.62, t) + 0.028 * Math.sin(s * Math.PI) * (1 - 0.6 * t) - 0.012 * t, PLACA, { n: few ? 6 : 14, k: few ? 4 : 7 });
  });
  if (has('rabeta')) {
    blade(p, [[0.93, -0.5, 0.082, 0.015], [0.955, -0.66, 0.1, 0.03], [1.005, -0.84, 0.095, 0.036], [1.052, -1.0, 0.078, 0.03], [1.07, -1.1, 0.05, 0.014]], PLASTICO, { n: few ? 7 : 16, k: few ? 4 : 8 });
    p.bevel([0, 1.012, -1.005], [0.034, 0.013, 0.03], 0.008, LANTERNA, { rx: -0.25 });
    p.bevel([0, 0.95, -0.985], [0.055, 0.045, 0.004], 0.003, 1, { rx: 0.35 });
  }

  // ---------------------------------------------------------------- guidão, mesas, máscara e para-lama dianteiro
  p.hold(OSSO.GUIDAO);
  const [ty, tz] = fork(0.905, -0.012);
  const [ly, lz] = fork(0.685, -0.012);
  p.bevel([0, ty, tz], [0.126, 0.015, 0.036], 0.01, MOTOR, { rx: RAKE });
  p.bevel([0, ly, lz], [0.128, 0.022, 0.038], 0.012, MOTOR, { rx: RAKE });
  both((q) => {
    const x = q * 0.098;
    p.path([[x, ...fork(0.44)], [x, ...fork(0.47)], [x, ...fork(0.92)], [x, ...fork(0.935)]], (t) => (t < 0.06 ? 0.031 : 0.0275), MOTOR, { sides: few ? 7 : 12, seg: 1 });
    p.tube([q * 0.045, ty, tz], [q * 0.045, 1.2, 0.352], 0.016, 0.014, MOTOR, few ? 6 : 10);
    // manoplas, manetes e protetores de mão
    const [gx, gy, gz] = MOTO.grip;
    p.path([[q * (gx - 0.066), gy - 0.0033, gz + 0.0218], [q * (gx + 0.068), gy + 0.0034, gz - 0.0224]], 0.0165, 6, { sides: few ? 6 : 10, seg: 1 });
    p.path([[q * (gx - 0.078), gy - 0.004, gz + 0.026], [q * (gx - 0.066), gy - 0.0033, gz + 0.0218]], 0.027, 1, { sides: few ? 6 : 10, seg: 1 });
    p.path([[q * 0.225, 1.25, 0.352], [q * 0.262, 1.25, 0.382], [q * 0.34, 1.245, 0.372], [q * 0.4, 1.24, 0.35]], 0.0055, 5, fio);
    p.bevel([q * 0.222, 1.252, 0.345], [0.02, 0.017, 0.022], 0.007, 1);
    if (!has('protetor')) return;
    const n = few ? 5 : 11;
    const k = few ? 3 : 6;
    const guard = Array.from({ length: n + 1 }, (_, i) => {
      const s = i / n;
      const gxx = lerp(0.215, 0.452, s);
      const back = 0.42 - 0.11 * smooth(0.55, 1, s) ** 1.6 - 0.018 * smooth(0.3, 0, s);
      const high = lerp(0.04, 0.052, smooth(0, 0.4, s)) * (1 - 0.42 * smooth(0.7, 1, s));
      return Array.from({ length: k + 1 }, (_, j) => {
        const t = (j / k) * 2 - 1;
        return [q * gxx, 1.252 + t * high + 0.012 * s, back - 0.012 * t * t];
      });
    });
    p.sheet(guard, (a, i) => [-q * 0.006 * smooth(0.6, 1, i / n), 0, -0.006], PLASTICO);
  });
  p.path([[0.408, 1.2656, 0.281], [0.26, 1.258, 0.33], [0.165, 1.222, 0.352], [0.075, 1.203, 0.354], [-0.075, 1.203, 0.354], [-0.165, 1.222, 0.352], [-0.26, 1.258, 0.33], [-0.408, 1.2656, 0.281]], 0.0125, 1, { sides: few ? 5 : 9, seg: few ? 2 : 4 });
  p.bevel([0, 1.237, 0.352], [0.085, 0.021, 0.024], 0.012, PLASTICO);
  p.bevel([0, 1.215, 0.405], [0.032, 0.022, 0.012], 0.006, 1, { rx: 0.5 });
  // máscara com farol e número
  if (has('mascara')) {
    blade(p, [[0.965, 0.6, 0.06, 0.02], [1.03, 0.578, 0.092, 0.05], [1.11, 0.545, 0.108, 0.06], [1.18, 0.508, 0.1, 0.055], [1.225, 0.478, 0.066, 0.03]], PLACA, { n: few ? 6 : 14, k: few ? 5 : 10, thick: 0.007, edge: 2 });
    p.lamp(0, 1.035, 0.588, 0.054, 0.06, few ? 14 : 24);
  }
  // para-lama alto, preso na mesa de baixo
  if (has('paralama')) blade(p, [[0.8, 0.4, 0.05, 0.03], [0.885, 0.49, 0.062, 0.03], [0.925, 0.62, 0.074, 0.034], [0.918, 0.78, 0.078, 0.036], [0.878, 0.94, 0.068, 0.03], [0.832, 1.05, 0.04, 0.012]], PLASTICO, { n: few ? 8 : 20, k: few ? 4 : 8 });
  if (!few) {
    // mangueira do freio e cabos
    p.path([[-0.222, 1.248, 0.37], [-0.16, 1.17, 0.47], [0.05, 1.02, 0.52], [0.088, 0.9, 0.55]], 0.0045, 6, fio);
    p.path([[0.222, 1.248, 0.37], [0.16, 1.16, 0.46], [0.05, 1.08, 0.42], [0.06, 0.95, 0.3]], 0.0045, 6, fio);
  }

  // ---------------------------------------------------------------- parte de baixo do garfo
  p.hold(OSSO.GARFO);
  both((q) => {
    const x = q * 0.098;
    p.path([[x, ...fork(0.02)], [x, ...fork(0.62)]], 0.0225, 5, { sides: few ? 7 : 12, seg: 1 });
    p.bevel([x, ...fork(0.0, -0.004)], [0.021, 0.045, 0.034], 0.013, MOTOR, { rx: RAKE });
    if (!has('guarda')) return;
    const n = few ? 3 : 7;
    const k = few ? 4 : 8;
    const guard = Array.from({ length: n + 1 }, (_, i) => {
      const t = lerp(0.035, 0.4, i / n);
      const r = 0.037 - 0.004 * smooth(0.7, 1, i / n);
      return Array.from({ length: k + 1 }, (_, j) => {
        const a = lerp(-1.75, 1.75, j / k) + q * 0.35;
        const [y, z] = fork(t, Math.cos(a) * r);
        return [x + Math.sin(a) * r, y, z];
      });
    });
    p.sheet(guard, (a, i, j) => {
      const g = lerp(-1.75, 1.75, j / k) + q * 0.35;
      return [-Math.sin(g) * 0.004, MOTO.up[2] * Math.cos(g) * 0.004, -MOTO.up[1] * Math.cos(g) * 0.004];
    }, PLASTICO);
  });
  p.tube([-0.122, MOTO.front[1], MOTO.front[2]], [0.122, MOTO.front[1], MOTO.front[2]], 0.011, 0.011, 5, 8);
  p.round([0.054, MOTO.front[1], MOTO.front[2]], [[0.07, -0.002], [0.128, -0.002], [0.128, 0.002], [0.07, 0.002], [0.07, -0.002]], few ? 16 : 32, DISCO, 1);
  p.bevel([0.066, ...fork(0.115, -0.055)], [0.022, 0.045, 0.026], 0.01, 1, { rx: RAKE });
  if (!few) p.path([[0.088, 0.88, 0.555], [0.118, 0.72, 0.62], [0.122, 0.56, 0.66], [0.07, 0.47, 0.67]], 0.0045, 6, fio);

  // ---------------------------------------------------------------- balança, corrente e freio de trás
  p.hold(OSSO.BALANCA);
  const [, py, pz] = MOTO.pivot;
  const [, ry, rz] = MOTO.rear;
  both((q) => {
    p.path([[q * 0.07, py, pz + 0.02], [q * 0.086, py - 0.008, pz - 0.14], [q * 0.09, lerp(py, ry, 0.62), lerp(pz, rz, 0.62)], [q * 0.092, ry, rz + 0.02], [q * 0.092, ry - 0.001, rz - 0.055]], (t) => lerp(0.034, 0.022, t), MOTOR, { sides: few ? 6 : 10, seg: few ? 2 : 4, flat: 0.5 });
  });
  p.bevel([0, py - 0.005, pz - 0.13], [0.09, 0.03, 0.03], 0.014, MOTOR);
  p.tube([-0.12, ry, rz], [0.12, ry, rz], 0.012, 0.012, 5, 8);
  p.tube([-0.115, py, pz], [0.115, py, pz], 0.017, 0.017, 5, 8);
  p.round([-0.056, ry, rz], [[0.06, -0.002], [0.116, -0.002], [0.116, 0.002], [0.06, 0.002], [0.06, -0.002]], few ? 16 : 30, DISCO, -1);
  p.round([0.06, ry, rz], [[0.05, -0.003], [0.108, -0.003], [0.113, 0], [0.108, 0.003], [0.05, 0.003], [0.05, -0.003]], few ? 16 : 30, DISCO, 1);
  p.bevel([-0.066, ry + 0.105, rz + 0.075], [0.02, 0.026, 0.04], 0.01, 1, { rx: 0.5 });
  const link = (y0, y1) => {
    const a = [0.06, y0, pz + 0.05];
    const b = [0.06, y1, rz];
    p.bevel([0.06, (y0 + y1) / 2, (a[2] + b[2]) / 2], [0.007, 0.0085, Math.hypot(b[2] - a[2], y1 - y0) / 2], 0.002, 6, { rx: Math.atan2(y1 - y0, a[2] - b[2]) });
  };
  link(py + 0.035, ry + 0.111);
  link(py - 0.03, ry - 0.111);
  p.bevel([0.06, ry - 0.075, rz + 0.13], [0.014, 0.03, 0.03], 0.008, 1, { rx: 0.3 });

  // ---------------------------------------------------------------- pala do capacete
  p.hold(OSSO.CABECA);
  const [, cy, cz] = CASCO;
  blade(p, [[cy + 0.128, cz + 0.02, 0.07, 0.022], [cy + 0.122, cz + 0.09, 0.092, 0.05], [cy + 0.118, cz + 0.17, 0.094, 0.046], [cy + 0.108, cz + 0.245, 0.076, 0.03], [cy + 0.1, cz + 0.275, 0.05, 0.018]], ROUPA.CAPACETE, { n: few ? 6 : 12, k: few ? 5 : 10, thick: 0.006 });
  // corpo do óculos, em volta da lente
  if (!few) {
    const rim = Array.from({ length: 29 }, (_, i) => {
      const a = (i / 28) * TAU;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const x = Math.sign(c) * Math.abs(c) ** 0.6 * 0.093;
      const y = 0.006 + Math.sign(s) * Math.abs(s) ** 0.6 * 0.045;
      return [x, cy + y, cz - 0.02 + 0.158 * Math.sqrt(Math.max(0, 1 - (x / 0.112) ** 2 - (y / 0.13) ** 2)) - 0.004];
    });
    p.path(rim, 0.0068, 1, { sides: 6, seg: 1, caps: false });
  }
  const tools = { blade, hull, fork, both, hold: (b) => p.hold(b), OSSO, M: { PLASTICO, MOTOR, QUADRO, PLACA, BANCO, LANTERNA, VIDRO, BAU, PISCA } };
  line?.parts(p, few, tools);
  kitMoto(p, kit, few, tools);
  return join(piloto(cell), p, { bones: true });
}

// ------------------------------------------------------------------ pintura

const v3 = (a) => `vec3(${a.map((n) => n.toFixed(5)).join(', ')})`;

/** materiais da moto (9 a 11 e 18 em diante) e da roupa do piloto (12 a 17). */
const MORE = /* glsl */ `
  else if (m < 9.5) {
    // plásticos: a cor do piloto, com faixas que sobem para a frente e o nome na aba
    rough = 0.34; coat = 0.6;
    float k = o.z * 0.62 - (o.y - 0.86);
    float band = 0.0;
    if (o.z > -0.15 && o.z < 0.53 && o.y < 1.03 && ax > 0.05) {
      band = aa(abs(k - 0.205) - 0.05);
      band = max(band, aa(abs(k - 0.125) - 0.012));
      band = max(band, aa(0.29 - k));
    }
    if (o.y > 0.78 && (o.z > 0.53 || o.z < -0.45)) band = max(band, aa(abs(ax - 0.034) - 0.011));
    if (uForm > 0.5 && o.z > -0.15 && o.z < 0.6 && o.y < 1.08) {
      // filete no tanque; metade de baixo escura; garras; tanque baixo escuro; dois filetes
      if (uForm < 1.5) band = aa(abs(o.y - 0.895 + (o.z - 0.1) * 0.12) - 0.009);
      else if (uForm < 2.5) band = aa(o.y - 0.83 + o.z * 0.18);
      else if (uForm < 3.5) band = aa(0.27 - abs(fract(o.z * 5.0 + o.y * 3.2) - 0.5) - (0.42 - o.z) * 0.62);
      else if (uForm < 4.5) band = aa(max(o.y - 0.7, -1.0)) + aa(abs(o.y - 0.735) - 0.008);
      else band = max(aa(abs(o.y - 0.9 - o.z * 0.16) - 0.012), aa(abs(o.y - 0.868 - o.z * 0.16) - 0.006));
    }
    alb = mix(uColA, uColB, band);
    if (uArt > 0.5) { bool up = abs(on.x) < 0.45; alb = estampa((o.z + 0.05) / 1.05, (o.y - 0.68) / 0.36, o.x / 0.1, vec2(o.z, up ? o.x : o.y) * 2.2, up); }
    if (o.y < 0.79 && o.z > 0.53) {
      // canela do garfo clara; para-lama colado na roda, na cor da moto
      bool hug = uForm > 4.5 || (uForm > 0.5 && uForm < 1.5);
      alb = hug ? mix(uColA, uColB, aa(abs(ax - 0.022) - 0.008)) : uColC;
    }
    if (o.y > 1.18) alb = mix(uColB, uColA, aa(abs(o.y - 1.262) - 0.012));
    if (abs(on.x) > 0.45 && o.z > 0.0 && o.z < 0.53 && o.y < 1.03) {
      vec2 q = vec2(o.x > 0.0 ? -(o.z - 0.245) : (o.z - 0.245), o.y - 0.925);
      float a = o.x > 0.0 ? 0.13 : -0.13;
      q = vec2(q.x * cos(a) + q.y * sin(a), q.y * cos(a) - q.x * sin(a));
      vec2 u = q / vec2(0.36, 0.046) + 0.5;
      if (u.x > 0.0 && u.x < 1.0 && u.y > 0.0 && u.y < 1.0) alb = mix(alb, uColC, texture(uText, vec2(u.x * 0.5, 0.25 + u.y * 0.125)).a);
      alb = colar(alb, (q + vec2(-0.03 * sign(o.x), 0.098)) / 0.14 + 0.5);
    }
  } else if (m < 10.5) {
    // alumínio fundido do motor, das mesas e da balança
    alb = vec3(0.27, 0.27, 0.28); metal = 0.75; rough = 0.46; coat = 0.0; dirtBias = -0.12;
    if (ax > 0.07 && ax < 0.115 && o.y > 0.73 && o.y < 0.93 && o.z > 0.24 && o.z < 0.4) { float f = smoothstep(0.2, 0.42, abs(fract(o.y * 90.0) - 0.5)); alb = mix(vec3(0.02), vec3(0.16), f); }
    if (o.y > 0.55 && o.y < 0.74 && ax < 0.075 && o.z < 0.26) ao *= 0.55 + 0.45 * smoothstep(0.15, 0.4, abs(fract(o.y * 46.0) - 0.5));
    vec3 g = o - ${v3(MOTO.front)};
    float t = dot(g, ${v3(MOTO.up)});
    if (o.z > 0.2 && ax < 0.13 && t > 0.65) {
      // mesas e torres do guidão anodizadas de preto; as tampas do garfo levam a cor da moto
      float cap = length(vec2(ax - 0.098, dot(g.zy, vec2(${v3(MOTO.up)}.y, -${v3(MOTO.up)}.z))));
      bool lid = t > 0.923 && ax > 0.066;
      if (lid) { alb = cap < 0.017 ? uColA : vec3(0.42); metal = 0.55; rough = 0.3; }
      else if (t > 0.88 || t < 0.715) { alb = vec3(0.03); metal = 0.25; rough = 0.42; }
    }
    N = relief(N, texture(uNoise, o.zy * 9.0 + o.x).g * 0.0004);
  } else if (m < 11.5) {
    // quadro pintado
    alb = mix(uColB, vec3(0.02), 0.45); rough = 0.36; coat = 0.45; dirtBias = -0.1;
  } else if (m < 12.5) {
    // camisa: nome e número nas costas, mangas de outra cor
    vec3 q = o - ${v3(TORSO.at)};
    float v = dot(q, ${v3(TORSO.up)}), w = dot(q, ${v3(TORSO.out)});
    float facing = dot(on, ${v3(TORSO.out)});
    rough = 0.82; coat = 0.0; f0 = 0.03; dirtBias = -0.2;
    float sleeve = aa(0.2 + max(v - 0.42, 0.0) * 0.25 - ax);
    float hem = aa(v - 0.055 - ax * 0.75 * step(facing, 0.0));
    float cut = aa(abs(v - 0.1 - ax * 0.75) - 0.012) * step(facing, 0.0) * step(ax, 0.19);
    alb = mix(uColA, uColB, max(max(sleeve, hem), cut));
    if (ax > 0.24) {
      // punho e listra da manga
      float reach = length(o - vec3(sign(o.x) * 0.335, 1.29, 0.22));
      alb = mix(alb, uColA, aa(abs(reach - 0.2) - 0.03));
      alb = mix(alb, vec3(0.015), aa(reach - 0.075));
    }
    if (facing < 0.15 && ax < 0.17) {
      vec2 u = vec2(-o.x / 0.335 + 0.5, (v - 0.402) / 0.084 + 0.5);
      if (u.x > 0.0 && u.x < 1.0 && u.y > 0.0 && u.y < 1.0) alb = mix(alb, uColC, texture(uText, vec2(u.x, 0.5 + u.y * 0.5)).a);
      vec2 t = vec2(-o.x / 0.225 + 0.5, (v - 0.245) / 0.225 + 0.5);
      if (t.x > 0.0 && t.x < 1.0 && t.y > 0.0 && t.y < 1.0) alb = mix(alb, uColC, texture(uText, vec2(0.5 + t.x * 0.25, t.y * 0.5)).a);
    }
    if (facing > 0.15 && ax < 0.13) {
      vec2 u = vec2(o.x / 0.22 + 0.5, (v - 0.36) / 0.028 + 0.5);
      if (u.x > 0.0 && u.x < 1.0 && u.y > 0.0 && u.y < 1.0) alb = mix(alb, uColC, texture(uText, vec2(u.x * 0.5, 0.25 + u.y * 0.125)).a);
    }
    float f = texture(uNoise, vec2(v * 1.6 + ax * 0.9, w * 1.2 + o.x * 0.8) * 1.5).r * 0.011 + texture(uNoise, vec2(v * 6.0 - ax * 3.0, w * 4.0 + o.x * 3.0)).g * 0.0024;
    N = relief(N, f);
  } else if (m < 13.5) {
    // calça: escura, com listra na coxa e joelheira de couro
    rough = 0.76; coat = 0.0; f0 = 0.03;
    alb = mix(uColB, vec3(0.018), 0.35);
    float d = o.z * 0.5 + o.y;
    alb = mix(alb, uColA, aa(abs(d - 1.0) - 0.028) * step(0.13, ax));
    alb = mix(alb, uColA, aa(abs(d - 0.935) - 0.01) * step(0.13, ax));
    if (o.z > 0.0 && o.y < 0.96) { alb = mix(alb, vec3(0.03), 0.8); rough = 0.6; }
    N = relief(N, texture(uNoise, vec2(o.y * 2.1 + o.z, o.z * 1.7 + o.x * 2.0)).r * 0.014 + texture(uNoise, vec2(o.y * 7.0, o.z * 5.0 + o.x * 5.0)).g * 0.002);
  } else if (m < 14.5) {
    // bota: casco claro, solado preto e três fivelas
    rough = 0.42; coat = 0.25;
    float up = o.y;
    alb = mix(vec3(0.03), uColC * 0.8, aa(0.545 - up) * aa(abs(o.z + 0.02) - 0.085));
    alb = mix(alb, uColA, aa(abs(up - 0.74) - 0.022));
    float b = aa(abs(fract((up - 0.55) / 0.075) - 0.5) - 0.17) * step(0.55, up) * step(up, 0.775) * step(0.0, on.x * sign(o.x)) * step(abs(o.z + 0.02), 0.07);
    alb = mix(alb, vec3(0.5), b * 0.8); metal = b * 0.7;
    if (up < 0.44) { alb = vec3(0.016); rough = 0.8; coat = 0.0; }
  } else if (m < 15.5) {
    // luva
    alb = mix(vec3(0.018), uColA, aa(1.279 - o.y) * step(o.z, 0.325)); rough = 0.7; coat = 0.0; dirtBias = -0.12;
    N = relief(N, texture(uNoise, o.xz * 9.0).g * 0.0025);
  } else if (m < 16.5) {
    // capacete: faixas, fita do óculos e entrada de ar na queixeira
    vec3 h = o - ${v3(CASCO)};
    float k = h.y + h.z * 0.42;
    alb = uColA;
    alb = mix(alb, uColB, aa(abs(k - 0.055) - 0.017) * step(h.z, 0.12));
    alb = mix(alb, uColC, aa(abs(k - 0.088) - 0.009) * step(h.z, 0.12));
    alb = mix(alb, uColB, aa(k + 0.045));
    alb = mix(alb, uColC, aa(abs(k + 0.058) - 0.006));
    if (h.z > 0.05 && h.y > 0.055 && ax < 0.1) alb = mix(uColB, uColA, aa(abs(ax - 0.045) - 0.012));
    float strap = aa(abs(h.y - 0.006 + min(h.z, 0.0) * 0.06) - 0.019) * step(h.z, 0.085);
    alb = mix(alb, vec3(0.02), strap); coat *= 1.0 - strap; rough = mix(rough, 0.8, strap);
    if (h.z < 0.0) alb = colar(alb, vec2(-h.x, h.y - 0.062) / 0.115 + 0.5);
    float vent = aa(boxD(vec2(ax, h.y), vec2(0.0, -0.086), vec2(0.04, 0.02), 0.012)) * step(0.14, h.z);
    alb = mix(alb, vec3(0.012) + 0.03 * step(0.5, fract(h.y * 120.0)), vent); coat *= 1.0 - vent;
    if (h.y < -0.098) { alb = vec3(0.015); coat = 0.0; rough = 0.7; }
    dirtBias = -0.16;
  } else if (m < 17.5) {
    // lente espelhada do óculos
    vec3 h = o - ${v3(CASCO)};
    alb = mix(vec3(0.5, 0.09, 0.01), vec3(0.04, 0.1, 0.3), smoothstep(-0.03, 0.05, h.y)) * 0.5;
    glass = 1.0; coat = 1.0; rough = 0.05; f0 = 0.12; dirtBias = -0.5;
  } else if (m < 18.5) {
    // placas de número: laterais e máscara do farol
    alb = uColC; rough = 0.36; coat = 0.55; dirtBias = -0.1;
    if (o.z > 0.4) {
      if (on.z < 0.0) alb = vec3(0.02);
      alb = mix(alb, uColA, aa(o.y - 1.085 - ax * 0.35));
      vec2 t = vec2(o.x, o.y - 1.152) / vec2(0.125, 0.105) + 0.5;
      if (on.z > 0.0 && t.x > 0.0 && t.x < 1.0 && t.y > 0.0 && t.y < 1.0) alb = mix(alb, vec3(0.012), texture(uText, vec2(0.5 + t.x * 0.25, t.y * 0.5)).a);
    } else if (o.z < -0.95) {
      // plaquinha pendurada na rabeta
      vec2 t = vec2(-o.x / 0.17 + 0.5, (o.y - 0.82) / 0.14 + 0.5);
      if (t.x > 0.0 && t.x < 1.0 && t.y > 0.0 && t.y < 1.0) alb = mix(alb, vec3(0.012), texture(uText, vec2(0.5 + t.x * 0.25, t.y * 0.5)).a);
    } else {
      float side = o.x > 0.0 ? -1.0 : 1.0;
      float k = o.z * 0.75 + o.y;
      alb = mix(alb, uColA, max(aa(k - 0.372), aa(0.665 - k)));
      alb = mix(alb, uColB, max(aa(abs(k - 0.384) - 0.007), aa(abs(k - 0.653) - 0.007)));
      vec2 t = vec2(side * (o.z + 0.385), o.y - 0.805) / vec2(0.235, 0.2) + 0.5;
      if (t.x > 0.0 && t.x < 1.0 && t.y > 0.0 && t.y < 1.0) alb = mix(alb, vec3(0.012), texture(uText, vec2(0.5 + t.x * 0.25, t.y * 0.5)).a);
    }
  } else if (m < 19.5) {
    // banco: capa preta com gomos e as laterais na cor da moto
    alb = vec3(0.016); rough = 0.8; coat = 0.0; dirtBias = -0.12;
    float g = smoothstep(0.42, 0.5, abs(fract(o.z * 9.0) - 0.5)) * step(0.4, on.y);
    N = relief(N, -g * 0.003);
    alb = mix(alb, uColA * 0.7, aa(abs(on.y + 0.05) - 0.22) * step(0.045, ax) * step(o.z, -0.02));
  } else if (m < 20.5) {
    // disco de freio e coroa furados
    vec2 q = (vT - 0.5) * 2.0;
    float r = length(q), a = atan(q.y, q.x);
    alb = vec3(0.55); metal = 1.0; rough = 0.3; coat = 0.0; dirtBias = -0.3;
    float hole = smoothstep(0.055, 0.04, length(vec2(r - 0.8 + 0.07 * sin(a * 9.0), (fract(a * 18.0 / TAU) - 0.5) / 18.0 * TAU * r)));
    alb = mix(alb, vec3(0.02), hole); ao *= 1.0 - 0.6 * hole;
  } else if (m < 21.5) {
    alb = vec3(0.7, 0.02, 0.015); rough = 0.12; dirtBias = -0.3;
    emit += vec3(1.0, 0.045, 0.02) * (0.6 * uLampOn + uBrake * 5.5) * step(on.z, 0.3);
  } else if (m < 22.5) { alb = uColA; rough = 0.35; coat = 0.4;
  } else if (m < 23.5) {
    // bolha: metade dos pixels deixa ver o que está atrás
    float edge = max(smoothstep(0.88, 0.93, abs(vT.x * 2.0 - 1.0)), smoothstep(0.93, 0.96, vT.y));
    if (ign(gl_FragCoord.xy + 7.0) < 0.5 * (1.0 - edge)) discard;
    alb = mix(vec3(0.03, 0.045, 0.055), vec3(0.012), edge); glass = 1.0; coat = 1.0; rough = 0.05; f0 = 0.1; dirtBias = -0.4;
  } else if (m < 24.5) {
    // baú de alumínio com vincos e cantos pretos
    float seam = smoothstep(0.38, 0.46, abs(fract(o.y * 13.0) - 0.5));
    alb = vec3(0.4, 0.41, 0.42); metal = 0.85; rough = 0.42; coat = 0.0; ao *= 1.0 - 0.3 * seam;
    float corner = step(0.165, abs(o.z + 0.66)) * step(o.y, 0.7);
    alb = mix(alb, vec3(0.02), corner); metal *= 1.0 - corner;
  } else { alb = vec3(0.75, 0.26, 0.02); rough = 0.15; coat = 1.0; emit += vec3(1.0, 0.36, 0.04) * uLampOn * 0.35; }
`;

// ------------------------------------------------------------------ roda raiada

const R = MOTO.R;
/** meia largura do pneu e o centro da curva dele. */
const W = 0.056;
const TOP = R - 0.0135;
const MID = TOP - W;

const RODA = {
  airy: true,
  build: (slim) => {
    if (slim) {
      return turned({
        wide: W, sides: 18, prof: [[0.236, -0.03, 2], [0.252, -0.04, 2], [MID, -W, 0], [TOP + 0.004, -0.028, 1], [TOP + 0.004, 0.028, 1], [MID, W, 0], [0.252, 0.04, 2], [0.236, 0.03, 2]],
        faces: [[[0.235, 0.009], [0.0325, 0.031]], [[0.235, -0.009], [0.0325, -0.031]]],
      });
    }
    const lugs = [];
    const n = 20;
    const on = (a) => [MID + Math.cos(a) * W, Math.sin(a) * W];
    const put = (t, a, along, across, tall) => {
      const [r, x] = on(a);
      lugs.push([t * TAU, x, r, along, across, tall, 0, a]);
    };
    for (let i = 0; i < n; i++) {
      put(i / n, 0, 0.018, 0.0125, 0.014);
      for (const q of [-1, 1]) {
        put((i + 0.5) / n, q * 0.36, 0.0165, 0.0095, 0.0135);
        put(i / n, q * 0.8, 0.02, 0.0085, 0.0125);
        put((i + 0.5) / n, q * 1.08, 0.014, 0.007, 0.01);
      }
    }
    const arc = [-2.25, -1.85, -1.45, -1.1, -0.75, -0.38, 0, 0.38, 0.75, 1.1, 1.45, 1.85, 2.25].map((a) => {
      const [r, x] = on(a);
      return [r, x, Math.abs(a) > 1.2 ? 0 : 1];
    });
    return turned({
      wide: W, sides: 44, lugs,
      prof: [
        [[0.234, 0, 2], [0.234, -0.018, 2], [0.24, -0.03, 2], [0.252, -0.0385, 2], [0.25, -0.0405, 2], ...arc, [0.25, 0.0405, 2], [0.252, 0.0385, 2], [0.24, 0.03, 2], [0.234, 0.018, 2], [0.234, 0, 2]],
        [[0.0001, -0.046, 2], [0.019, -0.046, 2], [0.02, -0.036, 2], [0.034, -0.034, 2], [0.034, -0.027, 2], [0.021, -0.018, 2], [0.021, 0.018, 2], [0.034, 0.027, 2], [0.034, 0.034, 2], [0.02, 0.036, 2], [0.019, 0.046, 2], [0.0001, 0.046, 2]],
      ],
      faces: [[[0.235, 0.009], [0.13, 0.0205], [0.0325, 0.031]], [[0.235, -0.009], [0.13, -0.0205], [0.0325, -0.031]]],
    });
  },
  face: /* glsl */ `    // raios de arame cruzados. mais finos que um pixel, viram pontilhado; girando rápido, um véu
    float r = vM.y;
    float px = length(fwidth(vO.yz)) * 0.7 + 1e-5;
    float rt = 0.0305;
    float q = sqrt(max(r * r - rt * rt, 1e-7));
    float b = atan(q, rt);
    float turn = vO.x > 0.0 ? 0.25 : 0.0;
    float d = min(abs(fract((ang + b) * 9.0 / TAU + turn) - 0.5), abs(fract((ang - b) * 9.0 / TAU + turn + 0.5) - 0.5)) / 9.0 * TAU * q;
    float w = 0.0018;
    float cov = clamp((max(w, px * 0.5) - d) / px + 0.5, 0.0, 1.0) * min(1.0, w / (px * 0.5));
    float veil = smoothstep(0.12, 0.5, spin);
    cov = mix(cov, 0.075, veil);
    if (cov < ign(gl_FragCoord.xy + 13.0)) discard;
    alb = vec3(mix(0.62, 0.3, veil)); metal = 0.7 * (1.0 - veil); rough = 0.3 + 0.4 * veil;
`,
  band: /* glsl */ `    // os cravos são de verdade; entre eles, a borracha fica no escuro
    float block = smoothstep(${(TOP - 0.001).toFixed(4)}, ${(TOP + 0.007).toFixed(4)}, length(vec2(max(vM.y - ${MID.toFixed(4)}, 0.0), vO.x)) + ${MID.toFixed(4)});
    block = mix(block, 0.6, spin);
    alb = mix(vec3(0.007), vec3(0.024), block); ao = mix(0.45, 1.0, block);
`,
};

export const MOTINHA = {
  hide: OCULTO,
  build: buildBike,
  lines: MOTOS,
  cells: [0.0175, 0.021, 0.034, 0.055],
  bones: OSSOS,
  rig: Corpo,
  paint: { base: '    alb = uColA;\n', more: MORE, dirt: { low: '0.95, 0.25', rear: '-0.3, -1.0', tall: '1.25, 0.45' } },
  wheel: RODA,
  lamp: [0, 1.035, 0.66],
  tail: [0, 1.0, -1.07],
  foot: [0.09, 0.86, 0.12, 0.42],
  near: [1.6, 3.2],
};
