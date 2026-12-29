/**
 * a carroceria de cada carro: como a forma de fábrica dobra e as peças que só aquele modelo tem.
 * medidas em metros, já no tamanho do modelo: x para a esquerda, y para cima, z para a frente.
 * materiais: 1 plástico preto, 2 prancha com o nome, 4 lente, 5 metal, 6 borracha, 7 cor da lataria, 8 vermelho.
 */
const both = (f) => [1, -1].forEach(f);

/** aerofólio: prancha com o nome virado para trás, hastes até a tampa e as pontas. */
function asa(p, { y, z, half, chord = 0.155, rake = -0.14, name = 0.05, legs = 0.5, foot, end = [0.088, 0.19], endY = 0 }) {
  p.bevel([0, y, z], [half, 0.017, chord], 0.012, 1, { rx: rake });
  p.bevel([0, y + 0.03, z - chord + 0.003], [half, name, 0.014], 0.007, 2, { rx: 0.12 });
  both((q) => {
    p.bevel([q * (half + 0.012), y + 0.012 + endY, z - 0.01], [0.013, ...end], 0.01, 7);
    if (foot) p.bevel([q * legs, (y + foot[0]) / 2, (z + foot[1]) / 2], [0.015, Math.max(0.02, (y - foot[0]) / 2 + 0.01), 0.055], 0.01, 1, { rx: Math.atan2(foot[1] - z, y - foot[0]) * -1 });
  });
}

/** farol de lâmina: moldura preta e a lente por cima. */
function lamina(p, x, y, z, w, h, turn = 0) {
  both((q) => {
    p.bevel([q * x, y, z], [w + 0.014, h + 0.014, 0.022], 0.012, 1, { rz: q * turn });
    p.bevel([q * x, y, z + 0.018], [w, h, 0.012], 0.008, 4, { rz: q * turn });
  });
}

const paraBarro = (p, z, x, h = 0.105) => both((q) => p.bevel([q * x, 0.235, z], [0.1, h, 0.008], 0.005, 6, { rx: -0.16 }));

export const CARROS = {
  /** pequeno e alegre: frente curta, teto alto, vidro de trás em pé, dois faróis grandes e uma aba no teto. */
  pipoca: {
    form: 1, rim: 1, sem: ['asa', 'farois', 'antena', 'escape'],
    foot: [0.68, 1.5, 0.45, 0.75], lamp: [0, 0.7, 1.72], tail: [0, 0.66, -1.72],
    low: [[-1.96, -1.67], [-1.66, -1.54], [-0.76, -0.64], [0.82, 0.68], [1.72, 1.58], [2.065, 1.77]],
    belt: [[-1.855, -1.62], [-1.735, -1.47], [0.78, 0.76], [1.87, 1.6]],
    roof: [[-1.16, -1.16], [0.02, 0.24]],
    top: [[-1.855, 0.05], [-1.735, 0.02], [0.78, 0.02], [1.87, 0.03]],
    waist: 0.015, tall: 0.055, wide: 0.97, slim: 1.0,
    parts(p, few) {
      p.bevel([0, 1.455, -1.33], [0.56, 0.014, 0.12], 0.012, 7, { rx: -0.2 });
      p.bevel([0, 1.472, -1.445], [0.55, 0.036, 0.012], 0.007, 2, { rx: 0.1 });
      const sides = few ? 14 : 26;
      both((q) => {
        p.lamp(q * 0.55, 0.69, 1.73, 0.118, 0.02, sides);
        p.lamp(q * 0.24, 0.52, 1.79, 0.082, 0.02, few ? 12 : 20, true);
        // bagageiro de teto
        p.path([[q * 0.44, 1.47, 0.12], [q * 0.44, 1.52, 0.02], [q * 0.44, 1.525, -0.55], [q * 0.44, 1.48, -0.68]], 0.012, 1, { sides: 6, seg: few ? 2 : 4 });
      });
      for (const z of [-0.02, -0.28, -0.52]) p.tube([-0.44, 1.522, z], [0.44, 1.522, z], 0.009, 0.009, 1, 6);
      paraBarro(p, -1.55, 0.755);
      p.lathe([0.42, 0.31, -1.6], [[0.04, -0.02, 0.05], [0.044, 0.09], [0.034, 0.094], [0.03, 0.02, undefined, 6], [0.0001, 0.02, undefined, 6]], few ? 9 : 16, 5, -1);
      p.tube([-0.5, 1.46, 0.1], [-0.52, 1.98, -0.12], 0.006, 0.0025, 1, 5);
    },
  },

  /** cupê de tração traseira: capô comprido, cabine recuada e baixa, tampa curta com rabo de pato. */
  rabeta: {
    form: 2, rim: 2, sem: ['asa', 'farois'],
    foot: [0.74, 1.82, 0.45, 0.75], lamp: [0, 0.69, 2.08], tail: [0, 0.68, -2.1],
    low: [[-1.96, -2.05], [-1.66, -1.65], [-0.76, -0.75], [0.82, 0.88], [1.72, 1.78], [2.065, 2.13]],
    belt: [[-1.855, -1.95], [-1.735, -1.44], [0.78, 0.56], [1.87, 1.94]],
    roof: [[-1.16, -0.9], [0.02, -0.06]],
    top: [[-1.855, 0.045], [-1.735, 0.015], [0.78, 0], [1.87, -0.012]],
    waist: 0, tall: -0.065, wide: 1.02, slim: 0.97, flare: [0.02, 0.05],
    parts(p, few) {
      // rabo de pato e o nome embaixo dele
      p.bevel([0, 1.01, -1.93], [0.74, 0.02, 0.095], 0.018, 7, { rx: 0.42 });
      p.bevel([0, 1.0, -2.0], [0.7, 0.034, 0.01], 0.006, 2, { rx: -0.1 });
      const sides = few ? 14 : 26;
      both((q) => {
        p.lamp(q * 0.63, 0.668, 2.03, 0.082, 0.02, sides);
        p.lamp(q * 0.445, 0.668, 2.035, 0.082, 0.02, sides);
        p.lamp(q * 0.3, 0.46, 2.12, 0.07, 0.02, few ? 12 : 20);
        // saída de ar no para-lama e saia
        p.bevel([q * 0.853, 0.72, 0.72], [0.006, 0.05, 0.075], 0.004, 6);
        p.bevel([q * 0.83, 0.29, 0.06], [0.03, 0.035, 0.72], 0.015, 1);
      });
      p.bevel([0, 0.285, 2.11], [0.74, 0.02, 0.07], 0.012, 1, { rx: 0.05 });
    },
  },

  /** sedã de tração nas quatro: porta-malas, tomada de ar no capô, faróis de lâmina e a asa alta. */
  cordilheira: {
    form: 3, rim: 0, sem: ['asa', 'farois', 'antena'],
    foot: [0.73, 1.92, 0.45, 0.75], lamp: [0, 0.72, 2.1], tail: [0, 0.74, -2.2],
    low: [[-1.96, -2.2], [-1.66, -1.72], [-0.76, -0.82], [0.82, 0.86], [1.72, 1.76], [2.065, 2.17]],
    belt: [[-1.855, -2.08], [-1.735, -1.44], [0.78, 0.88], [1.87, 1.97]],
    roof: [[-1.16, -1.0], [0.02, 0.2]],
    top: [[-1.855, 0.1], [-1.735, 0.045], [0.78, 0.01], [1.87, 0.01]],
    waist: 0.01, tall: 0.035, wide: 1.01, slim: 1.0, flare: [0.025, 0.025],
    parts(p, few, kit) {
      if (!kit.includes('asa')) asa(p, { y: 1.4, z: -1.93, half: 0.77, chord: 0.15, legs: 0.56, foot: [1.03, -1.88], end: [0.075, 0.17] });
      // tomada de ar aberta para a frente
      p.bevel([0, 0.99, 1.16], [0.235, 0.04, 0.21], 0.03, 7, { rx: -0.03 });
      p.bevel([0, 0.99, 1.365], [0.2, 0.026, 0.014], 0.008, 6);
      lamina(p, 0.6, 0.71, 2.05, 0.155, 0.056, 0.12);
      both((q) => p.lamp(q * 0.6, 0.47, 2.15, 0.088, 0.02, few ? 14 : 24));
      paraBarro(p, -1.73, 0.79);
      p.tube([0, 1.435, -0.82], [0, 1.8, -1.02], 0.006, 0.0025, 1, 5);
    },
  },

  /** motor no meio: curto, largo, quatro faróis no bico, caixa de ar no teto e a asa presa nas laterais. */
  lince: {
    form: 4, rim: 1, sem: ['asa', 'saltados', 'escape'],
    foot: [0.76, 1.66, 0.45, 0.75], lamp: [0, 0.86, 1.78], tail: [0, 0.72, -1.88],
    low: [[-1.96, -1.84], [-1.66, -1.58], [-0.76, -0.68], [0.82, 0.74], [1.72, 1.64], [2.065, 1.9]],
    belt: [[-1.855, -1.76], [-1.735, -1.56], [0.78, 0.9], [1.87, 1.72]],
    roof: [[-1.16, -0.66], [0.02, 0.32]],
    top: [[-1.855, 0.06], [-1.735, 0.05], [0.78, 0], [1.87, -0.02]],
    waist: 0, tall: -0.045, wide: 1.035, slim: 0.96, flare: [0.045, 0.06],
    parts(p, few, kit) {
      const wing = !kit.includes('asa');
      const sides = few ? 13 : 24;
      // berço com quatro faróis em cima do bico
      p.bevel([0, 0.835, 1.63], [0.56, 0.03, 0.1], 0.02, 1, { rx: 0.1 });
      for (const x of [-0.42, -0.14, 0.14, 0.42]) p.lamp(x, 0.905, 1.68, 0.092, 0.02, sides, true);
      // caixa de ar atrás do teto
      p.bevel([0, 1.4, -0.42], [0.25, 0.06, 0.26], 0.04, 7, { rx: 0.06 });
      p.bevel([0, 1.405, -0.158], [0.215, 0.036, 0.012], 0.008, 6);
      // grelhas do motor, tomadas laterais e saídas de escape no meio
      for (let i = 0; i < 4; i++) p.bevel([0, 1.29 - i * 0.075, -0.98 - i * 0.135], [0.44 - i * 0.012, 0.012, 0.045], 0.006, 1, { rx: -0.1 });
      both((q) => {
        p.bevel([q * 0.875, 0.8, -0.56], [0.05, 0.085, 0.16], 0.035, 7);
        p.bevel([q * 0.892, 0.8, -0.402], [0.03, 0.062, 0.012], 0.006, 6);
        p.lathe([q * 0.1, 0.46, -1.86], [[0.05, -0.02, 0.05], [0.056, 0.08], [0.044, 0.084], [0.04, 0.0, undefined, 6], [0.0001, 0.0, undefined, 6]], few ? 10 : 18, 5, -1);
        if (wing) p.bevel([q * 0.77, 1.17, -1.72], [0.014, 0.17, 0.2], 0.012, 7, { rx: 0.08 });
      });
      if (wing) {
        p.bevel([0, 1.31, -1.74], [0.77, 0.018, 0.19], 0.012, 1, { rx: -0.16 });
        p.bevel([0, 1.35, -1.915], [0.77, 0.055, 0.014], 0.007, 2, { rx: 0.1 });
        p.bevel([0, 1.13, -1.76], [0.76, 0.012, 0.1], 0.008, 1, { rx: -0.2 });
      }
      paraBarro(p, -1.6, 0.82);
    },
  },

  /** protótipo: baixo e largo, faixa de luz no bico, lâmina no chão e asa de dois andares. */
  cometa: {
    form: 5, rim: 2, sem: ['asa', 'farois', 'antena', 'escape', 'barro'],
    foot: [0.78, 1.96, 0.45, 0.75], lamp: [0, 0.68, 2.14], tail: [0, 0.72, -2.12],
    low: [[-1.96, -2.12], [-1.66, -1.73], [-0.76, -0.83], [0.82, 0.88], [1.72, 1.78], [2.065, 2.2]],
    belt: [[-1.855, -2.02], [-1.735, -1.66], [0.78, 0.96], [1.87, 2.0]],
    roof: [[-1.16, -1.0], [0.02, 0.14]],
    top: [[-1.855, 0.05], [-1.735, 0.0], [0.78, -0.01], [1.87, -0.06]],
    waist: -0.01, tall: -0.09, wide: 1.06, slim: 0.95, flare: [0.05, 0.06],
    parts(p, few, kit) {
      if (!kit.includes('asa')) asa(p, { y: 1.33, z: -1.96, half: 0.86, chord: 0.16, rake: -0.2, legs: 0.42, foot: [0.95, -1.9], end: [0.15, 0.24], endY: -0.09, name: 0.05 });
      if (!kit.includes('asa')) p.bevel([0, 1.16, -1.88], [0.85, 0.012, 0.1], 0.008, 1, { rx: -0.12 });
      // caixa de ar do teto, com a boca estreita
      p.bevel([0, 1.325, -0.12], [0.15, 0.035, 0.27], 0.028, 7);
      p.bevel([0, 1.332, 0.15], [0.12, 0.022, 0.012], 0.007, 6);
      // faixa de luz e os faróis de lâmina embaixo dela
      p.bevel([0, 0.742, 2.075], [0.8, 0.03, 0.022], 0.014, 1);
      both((q) => {
        p.bevel([q * 0.46, 0.744, 2.094], [0.31, 0.011, 0.01], 0.006, 4);
        for (let i = 0; i < 3; i++) p.bevel([q * (0.5 + i * 0.11), 0.655, 2.09 - i * 0.012], [0.042, 0.03, 0.012], 0.008, 4);
        // entradas de ar, lâminas na frente das rodas e saias
        p.bevel([q * 0.62, 0.44, 2.175], [0.17, 0.07, 0.02], 0.015, 6);
        p.bevel([q * 0.868, 0.5, 1.98], [0.012, 0.075, 0.12], 0.008, 1, { rx: 0.25 });
        p.bevel([q * 0.862, 0.625, 2.0], [0.055, 0.008, 0.1], 0.005, 1, { rx: 0.22 });
        p.bevel([q * 0.905, 0.25, 0.05], [0.055, 0.016, 0.82], 0.01, 1);
        p.bevel([q * 0.42, 0.33, -2.1], [0.012, 0.09, 0.1], 0.006, 1);
        p.bevel([q * 0.14, 0.33, -2.1], [0.012, 0.09, 0.1], 0.006, 1);
      });
      p.bevel([0, 0.318, 2.13], [0.86, 0.014, 0.15], 0.008, 1);
      p.bevel([0, 0.235, -2.06], [0.76, 0.012, 0.14], 0.008, 1, { rx: 0.18 });
      p.lathe([0, 0.44, -2.1], [[0.056, -0.02, 0.06], [0.062, 0.06], [0.05, 0.064], [0.046, 0.0, undefined, 6], [0.0001, 0.0, undefined, 6]], few ? 10 : 18, 5, -1);
      p.tube([0.24, 1.29, -0.72], [0.24, 1.5, -0.84], 0.006, 0.003, 1, 5);
    },
  },
};
