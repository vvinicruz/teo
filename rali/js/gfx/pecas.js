/**
 * peças de carroceria compradas na garagem. as do carro e da caminhonete são feitas em cima da forma de fábrica e dobram junto
 * com a lataria, então servem em todos os modelos; só o aerofólio tem um lugar para cada um. as da moto prendem no mesmo ponto
 * em todas. medidas em metros: x para a esquerda, y para cima, z para a frente. quem decide o que entra é visual.js.
 */
import { TAU } from '../util.js';
import { barra } from './caminhonetes.js';
import { bolha } from './motos.js';

const both = (f) => [1, -1].forEach(f);

/** disco fechado deitado: serve de roda, tampa e tambor. */
const tampa = (p, [x, y, z], r, h, m, n) => p.loft([-h, h].map((q) => Array.from({ length: n }, (_, k) => {
  const a = (k / n) * TAU;
  return [x + Math.cos(a) * r, y + q, z + Math.sin(a) * r];
})), m);

/** pneu deitado, com a roda no meio. */
function pneu(p, few, [x, y, z], R, w) {
  const n = few ? 14 : 28;
  const prof = [[R * 0.62, -w * 0.7], [R * 0.86, -w], [R, -w * 0.62], [R, w * 0.62], [R * 0.86, w], [R * 0.62, w * 0.7]];
  p.loft(Array.from({ length: n + 1 }, (_, i) => {
    const a = (i / n) * TAU;
    return prof.map(([r, h]) => [x + Math.cos(a) * r, y + h, z + Math.sin(a) * r]);
  }), 6, { caps: false });
  tampa(p, [x, y, z], R * 0.63, w * 0.34, 5, few ? 8 : 18);
}

/** para-lama largo: uma aba de borracha em volta da caixa de roda, com rebites. `r` = raio da caixa, `x` = lado da lataria. */
function aba(p, few, q, [cy, cz], r, x) {
  const n = few ? 9 : 22;
  const prof = [[x - 0.09, r + 0.1], [x + 0.005, r + 0.085], [x + 0.062, r + 0.05], [x + 0.074, r + 0.018], [x + 0.04, r - 0.004]];
  const at = (i) => ((-12 + (204 * i) / n) * TAU) / 360;
  p.sheet(Array.from({ length: n + 1 }, (_, i) => {
    const a = at(i);
    return prof.map(([px, pr]) => [q * px, cy + Math.sin(a) * pr, cz + Math.cos(a) * pr]);
  }), () => [-q * 0.01, 0, 0], 1);
  if (few) return;
  for (let i = 2; i < n - 1; i += 3) {
    const a = at(i);
    p.bevel([q * (x + 0.012), cy + Math.sin(a) * (r + 0.082), cz + Math.cos(a) * (r + 0.082)], [0.006, 0.009, 0.009], 0.004, 5);
  }
}

/** onde o aerofólio gigante fica em cada carro: altura e frente da prancha, onde a haste pisa e a meia largura. */
const ASA = {
  pioneiro: { y: 1.6, z: -1.74, foot: [0.93, -1.66], half: 0.88 },
  pipoca: { y: 1.74, z: -1.44, foot: [1.43, -1.12], half: 0.8 },
  rabeta: { y: 1.43, z: -1.96, foot: [0.97, -1.72], half: 0.92 },
  cordilheira: { y: 1.54, z: -2.0, foot: [1.02, -1.86], half: 0.92 },
  lince: { y: 1.52, z: -1.86, foot: [0.98, -1.62], half: 0.94 },
  cometa: { y: 1.46, z: -2.02, foot: [0.93, -1.86], half: 0.98 },
};

/** `p` dobra com a lataria; `own` já está nas medidas do modelo. */
export function kitCarro(p, own, kit, few, id) {
  if (kit.includes('milha')) {
    p.bevel([0, 0.835, 1.77], [0.54, 0.03, 0.08], 0.018, 1);
    for (const x of [-0.42, -0.14, 0.14, 0.42]) {
      p.lamp(x, 0.925, 1.81, 0.094, 0.02, few ? 13 : 24, true);
      p.tube([x, 0.84, 1.76], [x, 0.9, 1.75], 0.014, 0.014, 1, 6);
    }
  }
  if (kit.includes('rack')) {
    const c = { sides: few ? 5 : 8, seg: few ? 2 : 4 };
    both((q) => {
      p.path([[q * 0.54, 1.38, 0.0], [q * 0.53, 1.49, -0.08], [q * 0.53, 1.495, -0.56], [q * 0.53, 1.49, -1.06], [q * 0.53, 1.38, -1.14]], 0.016, 1, c);
      p.path([[q * 0.53, 1.56, -0.06], [q * 0.53, 1.56, -1.06]], 0.01, 1, { ...c, seg: 1 });
      for (const z of [-0.08, -0.56, -1.05]) p.tube([q * 0.53, 1.49, z], [q * 0.53, 1.56, z], 0.008, 0.008, 1, 5);
    });
    for (const z of [-0.08, -0.32, -0.56, -0.8, -1.05]) p.tube([-0.53, 1.493, z], [0.53, 1.493, z], 0.01, 0.01, 1, 5);
    p.path([[-0.53, 1.56, -0.06], [0, 1.56, -0.05], [0.53, 1.56, -0.06]], 0.01, 1, { ...c, seg: 1 });
    pneu(p, few, [0.12, 1.585, -0.7], 0.31, 0.085);
    // galão reserva e caixa de ferramentas
    p.bevel([-0.36, 1.575, -0.27], [0.12, 0.07, 0.15], 0.025, 8);
    p.bevel([0.26, 1.555, -0.22], [0.19, 0.05, 0.11], 0.014, 5);
    p.bevel([-0.36, 1.56, -0.78], [0.1, 0.055, 0.22], 0.03, 1);
  }
  if (kit.includes('larga')) both((q) => [[0.345, 1.27], [0.345, -1.21]].forEach((c) => aba(p, few, q, c, 0.412, 0.89)));
  if (kit.includes('asa')) {
    const { y, z, foot, half } = ASA[id] ?? ASA.pioneiro;
    own.bevel([0, y, z], [half, 0.02, 0.2], 0.014, 1, { rx: -0.17 });
    own.bevel([0, y + 0.115, z - 0.2], [half, 0.012, 0.085], 0.008, 7, { rx: -0.55 });
    own.bevel([0, y + 0.035, z - 0.2], [half, 0.058, 0.012], 0.007, 2, { rx: 0.1 });
    both((q) => {
      own.bevel([q * (half + 0.013), y - 0.0, z - 0.05], [0.013, 0.16, 0.28], 0.01, 7, { rx: -0.08 });
      own.bevel([q * (half + 0.028), y + 0.07, z - 0.05], [0.004, 0.012, 0.24], 0.003, 1, { rx: -0.08 });
      // hastes em pescoço de cisne: sobem por trás e pegam a prancha por cima
      own.path([[q * 0.44, foot[0] - 0.03, foot[1] + 0.02], [q * 0.44, (foot[0] + y) / 2, (foot[1] + z) / 2 + 0.1], [q * 0.44, y + 0.075, z + 0.11], [q * 0.44, y + 0.03, z + 0.0]], 0.022, 5, { sides: few ? 5 : 8, seg: few ? 2 : 6, flat: 0.5 });
      own.bevel([q * 0.44, foot[0], foot[1]], [0.04, 0.012, 0.07], 0.006, 5, { rx: -0.1 });
    });
  }
}

export function kitCaminhonete(p, kit, few) {
  const c = { sides: few ? 6 : 10, seg: few ? 2 : 5 };
  if (kit.includes('luz')) {
    barra(p, few, 1.925, 0.27, 0.62, few ? 5 : 10, 0.043);
    both((q) => {
      p.path([[q * 0.66, 1.76, 0.3], [q * 0.66, 1.9, 0.27], [q * 0.6, 1.925, 0.27]], 0.016, 1, c);
      p.lamp(q * 0.76, 1.43, 0.99, 0.07, 0.02, few ? 11 : 20, true);
      p.tube([q * 0.76, 1.24, 0.95], [q * 0.76, 1.37, 0.93], 0.012, 0.012, 1, 6);
    });
  }
  if (kit.includes('snorkel')) {
    p.path([[-0.85, 1.17, 1.24], [-0.905, 1.28, 1.1], [-0.89, 1.46, 0.8], [-0.79, 1.82, 0.4], [-0.785, 1.98, 0.37]], 0.04, 1, c);
    p.bevel([-0.785, 2.035, 0.4], [0.055, 0.06, 0.075], 0.022, 1);
    p.bevel([-0.785, 2.035, 0.472], [0.042, 0.045, 0.006], 0.004, 6);
    p.bevel([-0.862, 1.17, 1.24], [0.02, 0.05, 0.07], 0.012, 1);
  }
  if (kit.includes('pranchas')) {
    both((q) => {
      // duas pranchas de desatolar em pé na beira da caçamba, presas por três suportes
      for (const h of [1.315, 1.475]) {
        p.bevel([q * 0.865, h, -1.5], [0.014, 0.068, 0.56], 0.012, 8);
        if (!few) for (let i = 0; i < 9; i++) p.bevel([q * 0.882, h, -1.98 + i * 0.12], [0.006, 0.045, 0.018], 0.004, 8);
      }
      for (const z of [-1.06, -1.5, -1.94]) p.bevel([q * 0.843, 1.36, z], [0.01, 0.2, 0.016], 0.005, 1);
    });
    // a pá, do lado direito
    p.tube([-0.905, 1.4, -1.02], [-0.905, 1.4, -1.74], 0.014, 0.014, 10, 7);
    p.bevel([-0.905, 1.4, -1.86], [0.01, 0.1, 0.13], 0.008, 5);
    p.bevel([-0.905, 1.4, -1.0], [0.016, 0.05, 0.016], 0.008, 1);
  }
  if (kit.includes('larga')) both((q) => [[0.41, 1.52], [0.41, -1.53]].forEach((o) => aba(p, few, q, o, 0.527, 0.95)));
}

export function kitMoto(p, kit, few, { hold, OSSO, M }) {
  const c = { sides: few ? 5 : 8, seg: few ? 3 : 5 };
  hold(OSSO.QUADRO);
  if (kit.includes('barra')) both((q) => {
    p.path([[q * 0.05, 0.33, 0.35], [q * 0.25, 0.35, 0.35], [q * 0.285, 0.5, 0.34], [q * 0.25, 0.71, 0.4], [q * 0.08, 0.85, 0.43]], 0.0135, 8, c);
    p.path([[q * 0.284, 0.5, 0.34], [q * 0.16, 0.53, 0.37], [q * 0.04, 0.56, 0.4]], 0.0105, 8, c);
    p.path([[q * 0.274, 0.42, 0.345], [q * 0.28, 0.47, 0.342]], 0.026, 6, { sides: few ? 6 : 10, seg: 1 });
  });
  if (kit.includes('rolo')) {
    p.round([-0.23, 1.125, -0.86], [[0.0001, 0], [0.074, 0], [0.083, 0.014], [0.083, 0.446], [0.074, 0.46], [0.0001, 0.46]], few ? 10 : 20, 8, 1);
    for (const x of [-0.13, 0.1]) p.round([x, 1.125, -0.86], [[0.0835, 0], [0.087, 0.004], [0.087, 0.026], [0.0835, 0.03]], few ? 10 : 20, 1, 1);
    p.bevel([0, 1.03, -0.86], [0.12, 0.009, 0.12], 0.006, 1);
    both((q) => p.path([[q * 0.07, 0.93, -0.55], [q * 0.12, 1.02, -0.7], [q * 0.12, 1.025, -0.96]], 0.011, 1, c));
  }
  if (kit.includes('baus')) both((q) => {
    p.bevel([q * 0.292, 0.8, -0.66], [0.102, 0.165, 0.2], 0.022, M.BAU);
    p.bevel([q * 0.292, 0.958, -0.66], [0.106, 0.014, 0.204], 0.01, M.BAU);
    for (const z of [-0.56, -0.76]) p.bevel([q * 0.398, 0.918, z], [0.007, 0.04, 0.016], 0.004, 1);
    p.path([[q * 0.075, 0.92, -0.42], [q * 0.17, 0.94, -0.5], [q * 0.178, 0.94, -0.82], [q * 0.08, 0.95, -0.9]], 0.011, 1, c);
    p.path([[q * 0.178, 0.94, -0.52], [q * 0.182, 0.7, -0.5], [q * 0.13, 0.55, -0.32]], 0.011, 1, c);
  });
  hold(OSSO.GUIDAO);
  if (kit.includes('bolha')) {
    bolha(p, few, M, [[1.19, 0.6, 0.125], [1.29, 0.56, 0.145], [1.41, 0.5, 0.135], [1.52, 0.44, 0.095]], 0.075);
    both((q) => {
      p.path([[q * 0.06, 1.2, 0.44], [q * 0.085, 1.2, 0.54], [q * 0.085, 1.33, 0.5]], 0.008, 1, c);
      // dois farolinhos de neblina, um de cada lado
      p.lamp(q * 0.165, 1.06, 0.545, 0.046, 0.04, few ? 11 : 20, true);
      p.tube([q * 0.1, 1.06, 0.47], [q * 0.165, 1.06, 0.47], 0.009, 0.009, 1, 5);
    });
  }
}
