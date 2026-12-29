/**
 * o que cada moto tem de diferente da de fábrica: tanque, banco, abas, para-lamas, farol, escapamento e bagagem.
 * guidão, pedaleiras e eixos ficam no mesmo lugar em todas, porque é neles que o piloto se segura.
 * medidas em metros, no espaço da moto: x para a esquerda, y para cima, z para a frente.
 * `sem` = peças da moto de fábrica que este modelo não usa.
 */
import { TAU, lerp, smooth } from '../util.js';

/** para-lama que abraça a roda da frente, de `a` a `b` graus em volta do eixo (0 = para a frente, 90 = em cima). */
const abraco = (a, b, r, wide, drop) => Array.from({ length: 6 }, (_, i) => {
  const t = (lerp(a, b, i / 5) * Math.PI) / 180;
  return [0.345 + Math.sin(t) * r, 0.77 + Math.cos(t) * r, wide * (i === 0 || i === 5 ? 0.86 : 1), drop];
});

/** ponteira: cano que engrossa, com a boca escura na ponta. */
function ponteira(p, few, pts, r = 0.048) {
  p.path(pts, (t) => r * smooth(-0.06, 0.12, t) * (1 - 0.2 * smooth(0.92, 1, t)), 5, { sides: few ? 8 : 14, seg: few ? 2 : 5 });
  const [a, b] = pts.slice(-2);
  const k = 0.02 / Math.hypot(...b.map((v, i) => v - a[i]));
  p.path([b.map((v, i) => v - (v - a[i]) * k * 0.4), b.map((v, i) => v + (v - a[i]) * k)], r * 0.46, 6, { sides: 8, seg: 1 });
}

/** bolha: a chapa transparente e a borda dela. `line` = [altura, frente, meia largura], de baixo para cima. */
export function bolha(p, few, { VIDRO }, line, curve = 0.1) {
  const k = few ? 4 : 10;
  p.sheet(line.map(([y, z, w]) => Array.from({ length: k + 1 }, (_, j) => {
    const u = (j / k) * 2 - 1;
    return [w * u, y, z - curve * u * u];
  })), () => [0, 0, -0.004], VIDRO);
}

export const MOTOS = {
  /** 125 à moda antiga: farol redondo, para-lama colado na roda, banco reto e motor cheio de aletas. */
  mosquito: {
    form: 1, sem: ['radiador', 'abas', 'mascara', 'paralama', 'protetor', 'rabeta', 'guarda'], lamp: [0, 1.09, 0.66], tail: [0, 0.94, -1.02],
    tank: [[0.985, 0.385, 0.03, 0.04, 0.035], [1.03, 0.32, 0.075, 0.12, 0.085], [1.045, 0.21, 0.092, 0.17, 0.102], [1.022, 0.08, 0.082, 0.16, 0.096], [0.985, -0.03, 0.058, 0.11, 0.08]],
    seat: [[1.015, 0.13, 0.05, 0.05, 0.055], [0.995, 0.04, 0.076, 0.095, 0.086], [0.958, -0.12, 0.09, 0.115, 0.1], [0.945, -0.32, 0.094, 0.115, 0.102], [0.955, -0.54, 0.09, 0.105, 0.098], [0.965, -0.7, 0.076, 0.08, 0.084], [0.965, -0.76, 0.05, 0.05, 0.06]],
    parts(p, few, { blade, both, fork, hold, OSSO, M }) {
      const sides = few ? 14 : 28;
      hold(OSSO.QUADRO);
      // aletas do cilindro e do cabeçote
      for (let i = 0; i < 7; i++) p.bevel([0, 0.565 + i * 0.036, 0.155 + i * 0.0045], [0.098, 0.006, 0.105], 0.004, M.MOTOR, { rx: 0.12 });
      blade(p, [[0.86, -0.44, 0.07, 0.03], [0.905, -0.58, 0.082, 0.04], [0.9, -0.76, 0.086, 0.044], [0.845, -0.92, 0.082, 0.042], [0.76, -1.03, 0.066, 0.03]], M.PLASTICO, { n: few ? 7 : 16, k: few ? 4 : 8, edge: 2 });
      // lanterna redonda na rabeta de metal, com a placa pendurada
      p.bevel([0, 0.935, -0.99], [0.05, 0.028, 0.045], 0.018, M.QUADRO, { rx: -0.2 });
      p.lathe([0, 0.94, -1.03], [[0.0001, 0.012], [0.03, 0.006], [0.036, -0.006]], few ? 10 : 18, M.LANTERNA, -1);
      p.bevel([0, 0.82, -1.05], [0.075, 0.05, 0.004], 0.003, M.PLACA, { rx: 0.3 });
      // piscas redondos
      both((q) => p.round([q * 0.07, 0.94, -0.985], [[0.012, 0], [0.012, 0.05], [0.026, 0.055], [0.026, 0.08], [0.0001, 0.09]], few ? 8 : 14, M.PISCA, q));
      hold(OSSO.GUIDAO);
      // farol redondo no copo cromado e o mostrador
      p.lathe([0, 1.085, 0.5], [[0.0001, -0.075], [0.05, -0.06], [0.086, -0.01], [0.094, 0.05], [0.096, 0.066], [0.088, 0.07]], sides, 5, 1);
      p.lamp(0, 1.085, 0.562, 0.088, 0.0, sides);
      p.tube([0, 1.19, 0.42], [0, 1.235, 0.44], 0.038, 0.042, 1, few ? 8 : 16);
      both((q) => p.tube([q * 0.098, 1.085, 0.5], [q * 0.1, 1.06, 0.45], 0.012, 0.012, 5, 6));
      hold(OSSO.GARFO);
      blade(p, abraco(38, 158, 0.392, 0.064, 0.03), M.PLASTICO, { n: few ? 8 : 20, k: few ? 4 : 8 });
      both((q) => {
        p.tube([q * 0.09, ...fork(0.26)], [q * 0.05, 0.73, 0.75], 0.007, 0.007, 5, 5);
        // sanfona de borracha
        p.path([[q * 0.098, ...fork(0.33)], [q * 0.098, ...fork(0.62)]], (t) => (few ? 0.032 : 0.0315 + 0.004 * Math.sin(t * 9 * TAU)), 6, { sides: few ? 7 : 12, seg: few ? 1 : 54 });
      });
    },
  },

  /** enduro: aba comprida e pontuda, máscara de led, protetor de motor largo e bolsa de ferramenta na rabeta. */
  gafanhoto: {
    form: 2, sem: ['mascara'],
    abas: {
      low: [[-0.1, 0.8], [0.06, 0.72], [0.2, 0.6], [0.34, 0.55], [0.44, 0.6]], high: [[-0.1, 0.93], [0.05, 0.995], [0.2, 1.02], [0.37, 1.0], [0.56, 0.93]],
      wide: (s, t) => lerp(0.092, 0.2, s ** 0.8) * (1 - 0.22 * (2 * t - 1) ** 2) - 0.055 * s * (1 - t),
    },
    seat: [[1.035, 0.17, 0.045, 0.04, 0.05], [1.012, 0.06, 0.062, 0.08, 0.075], [0.975, -0.12, 0.078, 0.1, 0.088], [0.96, -0.3, 0.084, 0.1, 0.092], [0.975, -0.48, 0.08, 0.09, 0.086], [0.99, -0.64, 0.06, 0.06, 0.07], [0.995, -0.72, 0.03, 0.03, 0.04]],
    parts(p, few, { blade, both, hold, OSSO, M }) {
      hold(OSSO.QUADRO);
      // protetor de motor de plástico, que sobe pelos lados
      p.bevel([0, 0.262, 0.1], [0.12, 0.01, 0.2], 0.008, 1);
      p.bevel([0, 0.35, 0.345], [0.12, 0.01, 0.125], 0.008, 1, { rx: -0.98 });
      both((q) => p.bevel([q * 0.125, 0.33, 0.14], [0.008, 0.07, 0.17], 0.006, 1, { rz: q * -0.18 }));
      // bolsa na rabeta e o cano mais curto
      p.bevel([0, 1.045, -0.8], [0.075, 0.035, 0.11], 0.026, 1, { rx: 0.28 });
      p.bevel([0, 1.062, -0.8], [0.079, 0.008, 0.02], 0.005, 8, { rx: 0.28 });
      hold(OSSO.GUIDAO);
      blade(p, [[0.95, 0.625, 0.05, 0.03], [1.02, 0.61, 0.088, 0.06], [1.1, 0.57, 0.112, 0.075], [1.19, 0.515, 0.098, 0.065], [1.26, 0.465, 0.05, 0.03]], M.PLACA, { n: few ? 6 : 16, k: few ? 5 : 10, thick: 0.007, edge: 1.7 });
      // dois olhos de led e a faixa entre eles
      both((q) => p.bevel([q * 0.036, 1.04, 0.612], [0.026, 0.034, 0.008], 0.008, 4, { rx: -0.32, rz: q * -0.25 }));
      p.bevel([0, 1.04, 0.606], [0.075, 0.05, 0.008], 0.01, 1, { rx: -0.32 });
      // aparelho de navegação
      p.bevel([0, 1.29, 0.36], [0.045, 0.006, 0.032], 0.005, 1, { rx: 0.7 });
    },
  },

  /** cross pura: sem farol, placa de número grande, banco que sobe no tanque, quadro de alumínio e duas ponteiras. */
  marimbondo: {
    form: 3, sem: ['mascara', 'protetor', 'escape', 'rabeta'], tail: [0, 0.9, -0.9],
    abas: {
      low: [[-0.14, 0.86], [0.02, 0.8], [0.18, 0.7], [0.34, 0.68], [0.47, 0.76]], high: [[-0.14, 0.95], [0.04, 1.005], [0.2, 1.03], [0.38, 1.01], [0.6, 0.93]],
      wide: (s, t) => lerp(0.092, 0.19, s ** 0.7) * (1 - 0.16 * (2 * t - 1) ** 2) - 0.045 * s * t,
    },
    tank: [[0.985, 0.385, 0.035, 0.05, 0.045], [1.028, 0.32, 0.07, 0.12, 0.1], [1.04, 0.22, 0.086, 0.18, 0.112], [1.02, 0.11, 0.08, 0.18, 0.108], [0.985, 0.0, 0.06, 0.13, 0.09]],
    seat: [[1.055, 0.24, 0.036, 0.03, 0.04], [1.035, 0.12, 0.056, 0.06, 0.066], [0.985, -0.06, 0.07, 0.09, 0.082], [0.95, -0.26, 0.078, 0.085, 0.088], [0.962, -0.46, 0.074, 0.07, 0.08], [0.985, -0.6, 0.05, 0.04, 0.058], [0.99, -0.65, 0.026, 0.02, 0.034]],
    parts(p, few, { blade, both, hold, OSSO, M }) {
      const cano = { sides: few ? 5 : 8, seg: few ? 3 : 5 };
      hold(OSSO.QUADRO);
      both((q) => {
        // viga de alumínio do quadro
        p.path([[q * 0.05, 0.965, 0.38], [q * 0.108, 0.85, 0.22], [q * 0.122, 0.68, 0.02], [q * 0.12, 0.5, -0.1], [q * 0.11, 0.4, -0.12]], 0.044, M.MOTOR, { ...cano, flat: 0.42 });
        // duas ponteiras curtas, uma de cada lado
        ponteira(p, few, [[q * 0.1, 0.74, -0.26], [q * 0.118, 0.77, -0.36], [q * 0.134, 0.845, -0.58], [q * 0.142, 0.885, -0.7]], 0.05);
        p.path([[q * 0.03, 0.735, 0.24], [q * 0.07, 0.68, 0.32], [q * 0.118, 0.58, 0.25], [q * 0.135, 0.56, 0.08], [q * 0.128, 0.63, -0.1], [q * 0.108, 0.735, -0.25]], 0.02, 5, { sides: few ? 6 : 9, seg: few ? 3 : 6 });
      });
      blade(p, [[0.94, -0.48, 0.08, 0.015], [0.975, -0.64, 0.094, 0.03], [1.035, -0.8, 0.086, 0.034], [1.1, -0.95, 0.06, 0.02], [1.13, -1.02, 0.034, 0.008]], M.PLASTICO, { n: few ? 7 : 16, k: few ? 4 : 8 });
      hold(OSSO.GUIDAO);
      blade(p, [[0.955, 0.6, 0.068, 0.018], [1.03, 0.576, 0.11, 0.04], [1.12, 0.54, 0.125, 0.05], [1.2, 0.5, 0.112, 0.045], [1.25, 0.47, 0.074, 0.024]], M.PLACA, { n: few ? 6 : 14, k: few ? 5 : 10, thick: 0.007, edge: 2 });
      p.bevel([0, 1.262, 0.345], [0.075, 0.03, 0.03], 0.02, M.PLASTICO);
    },
  },

  /** de rali: torre de navegação com bolha, dois faróis redondos, tanques baixos dos lados e tanque de trás. */
  gaviao: {
    form: 4, sem: ['mascara', 'abas', 'paralama', 'rabeta', 'laterais'], lamp: [0, 1.1, 0.78], tail: [0, 0.98, -1.04],
    tank: [[1.0, 0.4, 0.05, 0.06, 0.055], [1.052, 0.32, 0.1, 0.16, 0.12], [1.065, 0.2, 0.125, 0.24, 0.14], [1.035, 0.07, 0.112, 0.23, 0.132], [0.988, -0.04, 0.074, 0.16, 0.1]],
    seat: [[1.03, 0.12, 0.045, 0.04, 0.05], [1.0, 0.04, 0.062, 0.08, 0.075], [0.958, -0.12, 0.08, 0.095, 0.09], [0.945, -0.3, 0.086, 0.09, 0.094], [0.965, -0.46, 0.08, 0.08, 0.086], [0.995, -0.56, 0.05, 0.05, 0.06]],
    parts(p, few, { blade, both, hold, OSSO, M, hull }) {
      const sides = few ? 12 : 24;
      const cano = { sides: few ? 5 : 7, seg: few ? 2 : 4 };
      hold(OSSO.QUADRO);
      both((q) => {
        // tanques baixos, na frente das pernas
        p.loft([[0.97, 0.36, 0.13], [0.9, 0.42, 0.17], [0.74, 0.42, 0.185], [0.56, 0.36, 0.175], [0.44, 0.28, 0.15]].map(([y, z, x]) => Array.from({ length: few ? 8 : 14 }, (_, k) => {
          const a = (k / (few ? 8 : 14)) * TAU * q;
          return [q * x + Math.cos(a) * 0.05, y, z - 0.06 + Math.sin(a) * 0.115];
        })), M.PLASTICO);
        // laterais e tanque de trás
        p.panel(q, [[-0.1, 0.68], [-0.28, 0.6], [-0.5, 0.62], [-0.74, 0.76]], [[-0.1, 0.89], [-0.28, 0.9], [-0.5, 0.94], [-0.78, 0.99]],
          (s, t) => 0.1 + 0.07 * smooth(0.02, 0.5, s) * smooth(1.15, 0.5, t) + 0.02 * Math.sin(s * Math.PI), M.PLACA, { n: few ? 6 : 14, k: few ? 4 : 7 });
        // cano que segura a torre
        p.path([[q * 0.05, 0.98, 0.42], [q * 0.09, 1.06, 0.6], [q * 0.085, 1.28, 0.62]], 0.011, 5, cano);
      });
      hull(p, [[1.0, -0.52, 0.07, 0.07, 0.08], [1.03, -0.64, 0.1, 0.13, 0.12], [1.03, -0.82, 0.098, 0.13, 0.11], [1.0, -0.98, 0.06, 0.07, 0.07]], M.PLASTICO, { n: few ? 5 : 10, sides: few ? 9 : 16, pow: 0.5 });
      p.bevel([0, 0.985, -1.03], [0.04, 0.014, 0.012], 0.006, M.LANTERNA);
      p.bevel([0, 0.3, 0.12], [0.14, 0.05, 0.21], 0.03, 5);
      // carenagem da torre com os dois faróis
      p.loft([[0.96, 0.62, 0.06, 0.03], [1.02, 0.68, 0.115, 0.07], [1.12, 0.7, 0.135, 0.09], [1.2, 0.68, 0.13, 0.08], [1.25, 0.64, 0.115, 0.05]].map(([y, z, w, d]) => Array.from({ length: few ? 10 : 20 }, (_, k) => {
        const a = (k / (few ? 10 : 20)) * TAU;
        return [Math.cos(a) * w, y, z - 0.02 + Math.sin(a) * d];
      })), M.PLASTICO);
      both((q) => p.lamp(q * 0.062, 1.105, 0.775, 0.052, 0.02, sides));
      bolha(p, few, M, [[1.235, 0.665, 0.125], [1.33, 0.62, 0.13], [1.43, 0.565, 0.12], [1.5, 0.525, 0.092]], 0.06);
      // rolo do roteiro e os instrumentos
      p.bevel([0, 1.32, 0.52], [0.065, 0.045, 0.03], 0.012, 1, { rx: 0.35 });
      p.bevel([0, 1.325, 0.488], [0.05, 0.032, 0.006], 0.004, M.PLACA, { rx: 0.35 });
      hold(OSSO.GUIDAO);
      blade(p, [[0.8, 0.42, 0.05, 0.03], [0.868, 0.52, 0.066, 0.034], [0.888, 0.68, 0.074, 0.036], [0.862, 0.84, 0.068, 0.032], [0.815, 0.95, 0.044, 0.014]], M.PLASTICO, { n: few ? 8 : 18, k: few ? 4 : 8 });
    },
  },

  /** big trail: bico, bolha, motor de dois cilindros deitados, barra de proteção e baús de alumínio. */
  jaguatirica: {
    form: 5, sem: ['mascara', 'abas', 'radiador', 'paralama', 'rabeta', 'laterais', 'escape', 'guarda'], lamp: [0, 1.1, 0.7], tail: [0, 0.95, -1.0],
    tank: [[1.0, 0.42, 0.07, 0.07, 0.07], [1.062, 0.34, 0.13, 0.19, 0.13], [1.085, 0.2, 0.155, 0.28, 0.16], [1.055, 0.06, 0.13, 0.27, 0.15], [0.99, -0.05, 0.078, 0.18, 0.11]],
    seat: [[1.01, 0.03, 0.06, 0.05, 0.065], [0.975, -0.06, 0.086, 0.09, 0.096], [0.95, -0.22, 0.104, 0.1, 0.112], [0.965, -0.38, 0.104, 0.1, 0.11], [1.02, -0.46, 0.098, 0.12, 0.104], [1.03, -0.62, 0.098, 0.11, 0.102], [1.03, -0.78, 0.076, 0.08, 0.084], [1.025, -0.84, 0.044, 0.04, 0.05]],
    parts(p, few, { blade, both, hold, OSSO, M }) {
      const sides = few ? 14 : 26;
      const cano = { sides: few ? 5 : 8, seg: few ? 3 : 5 };
      hold(OSSO.QUADRO);
      both((q) => {
        // cilindros deitados, com aletas e a tampa
        for (let i = 0; i < 4; i++) p.bevel([q * (0.125 + i * 0.026), 0.43, 0.2], [0.006, 0.07, 0.078], 0.004, M.MOTOR);
        p.bevel([q * 0.235, 0.43, 0.2], [0.04, 0.066, 0.082], 0.028, M.MOTOR);
        // barra de proteção em volta deles e do tanque
        p.path([[q * 0.06, 0.34, 0.34], [q * 0.28, 0.36, 0.34], [q * 0.305, 0.5, 0.33], [q * 0.27, 0.72, 0.38], [q * 0.1, 0.86, 0.42]], 0.0125, 1, cano);
        // carenagem do lado do tanque
        p.panel(q, [[-0.02, 0.86], [0.12, 0.8], [0.28, 0.78], [0.46, 0.88]], [[-0.02, 0.98], [0.12, 1.02], [0.3, 1.035], [0.54, 1.02]],
          (s, t) => lerp(0.14, 0.2, s ** 0.8) * (1 - 0.16 * (2 * t - 1) ** 2) - 0.03 * s * s, M.PLASTICO, { n: few ? 7 : 16, k: few ? 4 : 8, thick: 0.007 });
        // baús
        p.bevel([q * 0.268, 0.8, -0.66], [0.105, 0.17, 0.2], 0.022, M.BAU);
        p.bevel([q * 0.268, 0.962, -0.66], [0.109, 0.014, 0.204], 0.01, M.BAU);
        for (const z of [-0.56, -0.76]) p.bevel([q * 0.376, 0.92, z], [0.007, 0.04, 0.016], 0.004, 1);
        p.path([[q * 0.075, 0.93, -0.42], [q * 0.15, 0.94, -0.5], [q * 0.155, 0.94, -0.82], [q * 0.08, 0.96, -0.9]], 0.011, 1, cano);
      });
      // bagageiro com o rolo de dormir
      p.bevel([0, 1.0, -0.92], [0.13, 0.008, 0.1], 0.006, 1);
      p.round([-0.2, 1.082, -0.92], [[0.0001, 0], [0.072, 0.0], [0.078, 0.012], [0.078, 0.388], [0.072, 0.4], [0.0001, 0.4]], few ? 10 : 18, 8, 1);
      blade(p, [[0.88, -0.6, 0.08, 0.03], [0.87, -0.78, 0.086, 0.036], [0.82, -0.94, 0.08, 0.034], [0.72, -1.06, 0.064, 0.022]], 1, { n: few ? 5 : 12, k: few ? 4 : 7 });
      p.bevel([0, 0.95, -1.0], [0.07, 0.02, 0.012], 0.008, M.LANTERNA);
      p.bevel([0, 0.82, -1.03], [0.09, 0.055, 0.004], 0.003, M.PLACA, { rx: 0.25 });
      // escapamento baixo do lado direito
      p.path([[-0.2, 0.4, 0.26], [-0.2, 0.33, 0.2], [-0.13, 0.29, 0.0], [-0.13, 0.32, -0.3], [-0.15, 0.39, -0.46]], 0.022, 5, cano);
      ponteira(p, few, [[-0.15, 0.39, -0.45], [-0.158, 0.42, -0.54], [-0.17, 0.5, -0.78], [-0.176, 0.53, -0.88]], 0.056);
      p.bevel([0, 0.29, 0.1], [0.12, 0.03, 0.2], 0.02, 5);
      hold(OSSO.GUIDAO);
      // frente: farol largo, bico e bolha
      p.bevel([0, 1.1, 0.55], [0.115, 0.07, 0.07], 0.045, M.PLASTICO, { rx: -0.2 });
      p.bevel([0, 1.1, 0.614], [0.092, 0.042, 0.012], 0.02, 1, { rx: -0.2 });
      both((q) => p.bevel([q * 0.044, 1.1, 0.626], [0.036, 0.03, 0.01], 0.012, 4, { rx: -0.2 }));
      blade(p, [[1.02, 0.5, 0.075, 0.02], [1.01, 0.62, 0.082, 0.03], [0.975, 0.78, 0.068, 0.032], [0.925, 0.92, 0.036, 0.014]], M.PLASTICO, { n: few ? 6 : 14, k: few ? 4 : 8 });
      bolha(p, few, M, [[1.16, 0.575, 0.13], [1.28, 0.52, 0.15], [1.4, 0.455, 0.14], [1.5, 0.405, 0.1]], 0.07);
      p.lathe([0, 1.235, 0.44], [[0.0001, 0.03], [0.045, 0.03], [0.05, 0.0], [0.0001, 0.0]], sides, 1, -1, 0.6);
      hold(OSSO.GARFO);
      blade(p, abraco(20, 150, 0.4, 0.07, 0.036), M.PLASTICO, { n: few ? 8 : 20, k: few ? 4 : 8 });
      both((q) => p.bevel([q * 0.092, 0.68, 0.7], [0.008, 0.06, 0.05], 0.006, 1));
    },
  },
};
