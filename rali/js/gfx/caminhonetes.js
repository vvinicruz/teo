/**
 * a carroceria de cada caminhonete: como a forma de fábrica dobra e as peças que só aquele modelo tem.
 * medidas em metros, já no tamanho do modelo: x para a esquerda, y para cima, z para a frente.
 * materiais: 1 plástico preto, 2 painel com o nome, 4 lente, 5 metal, 6 borracha, 7 cor da lataria, 8 vermelho, 10 madeira, 11 chifre.
 */
const both = (f) => [1, -1].forEach(f);
const cano = (few, r = 0) => ({ sides: few ? 6 : 10, seg: few ? 2 : 5, ...r });

/** pneu deitado ou em pé, com a roda de aço no meio. */
export function estepe(p, few, at, lean, face = -1) {
  p.lathe(at, [[0.215, -0.1, 0.4], [0.3, -0.135], [0.37, -0.125], [0.402, -0.09], [0.408, 0], [0.402, 0.09], [0.37, 0.125], [0.3, 0.135], [0.215, 0.1]], few ? 20 : 34, 6, face, lean);
  p.lathe(at, [[0.222, -0.05, 0.4, 9], [0.216, 0.1, undefined, 9], [0.205, 0.105, undefined, 9], [0.19, 0.05, undefined, 9], [0.1, 0.02, undefined, 9], [0.06, 0.035, undefined, 9], [0.0001, 0.035, undefined, 9]], few ? 16 : 28, 9, face, lean);
}

/** barra de luz: moldura preta e a fileira de lentes. */
export function barra(p, few, y, z, half, n, h = 0.034) {
  p.bevel([0, y, z], [half, h + 0.014, 0.034], 0.014, 1);
  const w = (half - 0.02) / n;
  for (let i = 0; i < n; i++) p.bevel([(i * 2 + 1 - n) * w, y, z + 0.03], [w - 0.008, h, 0.01], 0.006, 4);
}

export const CAMINHONETES = {
  /** miúda e antiga: farol redondo, para-choque de cano e a caçamba cercada de madeira. */
  mula: {
    form: 1, sem: ['santantonio', 'quebramato', 'estepe', 'carga', 'estribo'],
    foot: [0.77, 1.9, 0.45, 0.85], lamp: [0, 0.94, 2.2], tail: [0, 0.94, -2.2],
    low: [[-2.3, -2.09], [-2.03, -1.87], [-1.03, -0.87], [1.02, 0.88], [2.02, 1.88], [2.265, 2.08]],
    belt: [[-2.3, -2.09], [-0.695, -0.62], [0.88, 0.75], [2.265, 2.08]],
    roof: [[-0.58, -0.5], [0.33, 0.26]],
    waist: -0.02, tall: -0.03, wide: 0.95, slim: 0.95,
    parts(p, few) {
      const sides = few ? 12 : 22;
      const c = cano(few);
      p.path([[-0.8, 0.6, 2.05], [-0.74, 0.6, 2.21], [0, 0.6, 2.235], [0.74, 0.6, 2.21], [0.8, 0.6, 2.05]], 0.05, 5, c);
      p.path([[-0.78, 0.58, -2.0], [-0.72, 0.58, -2.2], [0, 0.58, -2.22], [0.72, 0.58, -2.2], [0.78, 0.58, -2.0]], 0.045, 5, c);
      both((q) => {
        p.lamp(q * 0.6, 0.945, 2.09, 0.108, 0.02, sides);
        p.lamp(q * 0.3, 0.72, 2.27, 0.066, 0.02, few ? 10 : 18, true);
        // cercado de madeira: esteios e três ripas
        for (const z of [-0.78, -1.34, -1.92]) p.bevel([q * 0.725, 1.34, z], [0.02, 0.2, 0.032], 0.006, 10);
        for (let i = 0; i < 3; i++) p.bevel([q * 0.752, 1.26 + i * 0.105, -1.36], [0.012, 0.036, 0.68], 0.006, 10);
      });
      for (let i = 0; i < 2; i++) p.bevel([0, 1.33 + i * 0.12, -0.735], [0.74, 0.036, 0.012], 0.006, 10);
      // fardos de capim e a caixa de ferramentas
      p.bevel([0.3, 0.98, -1.05], [0.33, 0.17, 0.2], 0.04, 12);
      p.bevel([-0.34, 0.95, -1.08], [0.28, 0.14, 0.18], 0.04, 12);
      p.bevel([0.1, 1.25, -1.06], [0.34, 0.12, 0.2], 0.04, 12);
      p.bevel([0, 1.735, 0.1], [0.22, 0.018, 0.012], 0.006, 1);
    },
  },

  /** cabine dupla, comprida: chifre no quebra-mato, bagageiro no teto e a caçamba curta. */
  boiadeira: {
    form: 2, rim: 1, sem: ['santantonio', 'carga', 'estepe', 'estribo'],
    foot: [0.82, 2.3, 0.45, 0.85], lamp: [0, 0.98, 2.5], tail: [0, 0.98, -2.5],
    low: [[-2.3, -2.43], [-2.03, -2.16], [-1.03, -1.16], [-0.7, -1.08], [0.7, 0.77], [1.02, 1.14], [2.02, 2.14], [2.265, 2.385]],
    belt: [[-2.3, -2.43], [-1.8, -1.96], [-0.76, -1.16], [-0.66, -1.06], [0.88, 1.0], [2.265, 2.385]],
    roof: [[-0.58, -0.92], [-0.44, -0.78], [0.33, 0.44]],
    waist: 0, tall: 0.02, wide: 1.0, slim: 1.0,
    parts(p, few) {
      const c = cano(few);
      both((q) => {
        // chifre de boi no quebra-mato
        p.path([[q * 0.05, 1.265, 2.565], [q * 0.22, 1.27, 2.57], [q * 0.4, 1.31, 2.575], [q * 0.53, 1.41, 2.58], [q * 0.56, 1.53, 2.585]], (t) => 0.036 * (1 - 0.86 * t), 11, { sides: few ? 6 : 10, seg: few ? 2 : 6 });
        // bagageiro
        p.path([[q * 0.6, 1.86, 0.18], [q * 0.6, 1.925, 0.1], [q * 0.6, 1.93, -0.7], [q * 0.6, 1.865, -0.8]], 0.014, 1, c);
        // estribo de chapa
        p.bevel([q * 0.92, 0.5, 0.02], [0.075, 0.016, 0.86], 0.01, 1);
        p.bevel([q * 0.88, 0.545, 0.66], [0.04, 0.045, 0.02], 0.008, 1);
        p.bevel([q * 0.88, 0.545, -0.62], [0.04, 0.045, 0.02], 0.008, 1);
      });
      p.path([[-0.09, 1.262, 2.562], [0, 1.255, 2.562], [0.09, 1.262, 2.562]], 0.034, 1, c);
      for (const z of [0.02, -0.3, -0.62]) p.tube([-0.6, 1.93, z], [0.6, 1.93, z], 0.011, 0.011, 1, 6);
      p.bevel([-0.24, 2.0, -0.34], [0.26, 0.065, 0.2], 0.03, 8);
      p.bevel([0.28, 1.99, -0.3], [0.2, 0.055, 0.24], 0.025, 1);
      // sacos de sal na caçamba
      p.bevel([0.28, 0.95, -1.62], [0.32, 0.13, 0.3], 0.07, 11);
      p.bevel([-0.34, 0.95, -1.66], [0.3, 0.13, 0.3], 0.07, 11);
      p.bevel([0, 1.17, -1.62], [0.32, 0.11, 0.28], 0.06, 11);
    },
  },

  /** suspensão alta: snorkel, bagageiro com barra de luz, para-lama largo e guincho. */
  onca: {
    form: 3, rim: 1, sem: ['santantonio', 'quebramato', 'estribo'],
    foot: [0.86, 2.1, 0.5, 0.95], lamp: [0, 1.12, 2.4], tail: [0, 1.12, -2.42],
    low: [[-2.3, -2.24], [0, 0], [2.265, 2.24]],
    belt: [[-2.3, -2.24], [0, 0], [2.265, 2.24]],
    roof: [[-0.58, -0.56], [0.33, 0.38]],
    lift: 0.14, waist: 0, tall: 0.03, wide: 1.0, slim: 1.0, flare: [0.07, 0.07],
    parts(p, few) {
      const c = cano(few);
      const sides = few ? 12 : 20;
      // para-choque curto com guincho e alça
      p.bevel([0, 0.82, 2.35], [0.62, 0.095, 0.085], 0.025, 1);
      p.tube([-0.2, 0.93, 2.36], [0.2, 0.93, 2.36], 0.052, 0.052, 5, few ? 8 : 14);
      p.path([[-0.34, 0.9, 2.42], [-0.33, 1.16, 2.45], [0, 1.2, 2.46], [0.33, 1.16, 2.45], [0.34, 0.9, 2.42]], 0.024, 1, c);
      both((q) => {
        p.lamp(q * 0.62, 1.09, 2.265, 0.112, 0.02, sides);
        p.path([[q * 0.56, 0.74, 2.33], [q * 0.8, 0.8, 2.16], [q * 0.92, 0.9, 1.98]], 0.028, 1, c);
        // degrau de cano
        p.path([[q * 0.8, 0.72, 0.8], [q * 0.93, 0.6, 0.66], [q * 0.94, 0.59, -0.62], [q * 0.8, 0.72, -0.76]], 0.03, 1, c);
        p.path([[q * 0.57, 1.99, 0.34], [q * 0.57, 2.09, 0.22], [q * 0.57, 2.1, -0.44], [q * 0.57, 2.0, -0.52]], 0.017, 1, c);
        p.bevel([q * 0.42, 0.75, 2.45], [0.022, 0.05, 0.035], 0.014, 8);
      });
      for (const z of [0.16, -0.1, -0.36]) p.tube([-0.57, 2.095, z], [0.57, 2.095, z], 0.012, 0.012, 1, 6);
      barra(p, few, 2.125, 0.29, 0.52, few ? 4 : 8);
      p.bevel([0.2, 2.145, -0.2], [0.26, 0.05, 0.18], 0.02, 1);
      // snorkel do lado direito
      p.path([[-0.87, 1.29, 1.18], [-0.9, 1.42, 1.0], [-0.86, 1.62, 0.72], [-0.77, 1.94, 0.42], [-0.765, 2.08, 0.4]], 0.036, 1, c);
      p.bevel([-0.765, 2.12, 0.42], [0.05, 0.05, 0.062], 0.02, 1);
    },
  },

  /** de deserto: capô caído, cabine baixa, para-lama que cobre pouco e a traseira só de cano com dois estepes. */
  carcara: {
    form: 4, rim: 2, sem: ['santantonio', 'quebramato', 'estepe', 'carga', 'estribo', 'parachoque'],
    foot: [0.88, 2.0, 0.5, 0.95], lamp: [0, 1.0, 2.36], tail: [0, 1.0, -2.36],
    low: [[-2.3, -2.2], [-2.03, -2.07], [-1.03, -1.07], [1.02, 1.1], [2.02, 2.1], [2.265, 2.26]],
    belt: [[-2.3, -2.2], [-0.695, -0.72], [0.88, 0.98], [2.265, 2.28]],
    roof: [[-0.58, -0.62], [0.33, 0.42]],
    lift: 0.1, waist: 0, tall: -0.07, top: [[-2.3, 0.02], [0.9, 0], [2.265, -0.13]], wide: 0.99, slim: 0.96, flare: [0.09, 0.09],
    parts(p, few) {
      const c = cano(few);
      const sides = few ? 12 : 20;
      // bico de cano com chapa de proteção
      p.path([[-0.52, 0.72, 2.22], [-0.5, 0.86, 2.42], [0, 0.88, 2.46], [0.5, 0.86, 2.42], [0.52, 0.72, 2.22]], 0.032, 1, c);
      p.path([[-0.4, 0.6, 2.3], [0, 0.62, 2.36], [0.4, 0.6, 2.3]], 0.026, 1, c);
      p.bevel([0, 0.6, 2.14], [0.5, 0.012, 0.24], 0.006, 5, { rx: 0.5 });
      // capota de cano: santantônio, descidas e a cruz
      p.path([[-0.66, 1.3, -0.76], [-0.62, 1.78, -0.72], [-0.5, 1.88, -0.7], [0.5, 1.88, -0.7], [0.62, 1.78, -0.72], [0.66, 1.3, -0.76]], 0.034, 7, c);
      both((q) => {
        p.path([[q * 0.56, 1.84, -0.72], [q * 0.6, 1.7, -1.15], [q * 0.62, 1.4, -1.8], [q * 0.62, 1.2, -2.14]], 0.03, 7, c);
        p.path([[q * 0.61, 1.62, -1.32], [q * 0.3, 1.5, -1.5], [0, 1.45, -1.56]], 0.022, 7, c);
        p.lamp(q * 0.36, 0.985, 2.44, 0.1, 0.02, sides, true);
        // amortecedor com mola, aparecendo atrás
        p.path([[q * 0.52, 0.72, -1.3], [q * 0.5, 1.24, -1.12]], 0.05, 8, { sides: few ? 6 : 10, seg: 1 });
        p.path([[q * 0.52, 0.7, -1.31], [q * 0.5, 1.3, -1.1]], 0.024, 5, { sides: 6, seg: 1 });
        // para-choque de trás em v
        p.path([[q * 0.5, 0.78, -2.2], [q * 0.3, 0.72, -2.42], [0, 0.71, -2.46]], 0.03, 1, c);
      });
      p.path([[-0.62, 1.2, -2.14], [0, 1.2, -2.17], [0.62, 1.2, -2.14]], 0.028, 7, c);
      barra(p, few, 1.965, 0.32, 0.56, few ? 5 : 9, 0.04);
      p.bevel([0, 1.925, 0.28], [0.5, 0.02, 0.05], 0.01, 1);
      estepe(p, few, [0, 1.5, -1.22], 0.72);
      estepe(p, few, [0, 1.34, -1.62], 0.72);
      p.tube([0.62, 1.86, -0.7], [0.62, 2.5, -0.86], 0.006, 0.002, 1, 5);
    },
  },

  /** diesel de estrada: frente alta com grade cromada, luzes no teto e duas chaminés atrás da cabine. */
  trovoada: {
    form: 5, rim: 2, sem: ['santantonio', 'quebramato', 'carga', 'estribo'],
    foot: [0.9, 2.42, 0.5, 0.95], lamp: [0, 1.12, 2.6], tail: [0, 1.1, -2.6],
    low: [[-2.3, -2.48], [-2.03, -2.16], [-1.03, -1.16], [1.02, 1.17], [2.02, 2.17], [2.265, 2.44]],
    belt: [[-2.3, -2.48], [-0.695, -0.74], [0.88, 0.96], [2.265, 2.44]],
    roof: [[-0.58, -0.6], [0.33, 0.44]],
    lift: 0.08, waist: 0.07, tall: 0.05, top: [[-2.3, 0], [0.9, 0.03], [2.265, 0.1]], wide: 1.02, slim: 1.03, flare: [0.05, 0.1],
    parts(p, few) {
      const c = cano(few);
      const sides = few ? 10 : 20;
      // para-choque cromado inteiriço e a barra da grade
      p.bevel([0, 0.74, 2.53], [0.93, 0.125, 0.09], 0.035, 5);
      p.bevel([0, 0.74, 2.62], [0.36, 0.05, 0.012], 0.008, 6);
      p.bevel([0, 0.7, -2.55], [0.92, 0.09, 0.08], 0.03, 5);
      both((q) => {
        p.lamp(q * 0.6, 0.745, 2.61, 0.066, 0.02, sides, true);
        // chaminés: cano, defletor furado e a ponta cortada
        p.path([[q * 0.66, 1.0, -0.86], [q * 0.66, 1.4, -0.86], [q * 0.66, 2.16, -0.86], [q * 0.665, 2.3, -0.9]], 0.05, 5, { sides: few ? 8 : 16, seg: few ? 1 : 3 });
        p.path([[q * 0.66, 1.42, -0.86], [q * 0.66, 1.92, -0.86]], 0.066, 5, { sides: few ? 8 : 16, seg: 1 });
        p.path([[q * 0.6655, 2.29, -0.898], [q * 0.667, 2.312, -0.904]], 0.04, 6, { sides: 8, seg: 1 });
        // degraus e tanque de lado
        p.path([[q * 0.93, 0.62, 0.72], [q * 0.93, 0.62, -0.72]], 0.14, 5, { sides: few ? 8 : 16, seg: 1 });
        for (const z of [0.42, -0.42]) p.path([[q * 0.93, 0.62, z + 0.03], [q * 0.93, 0.62, z - 0.03]], 0.147, 6, { sides: few ? 8 : 16, seg: 1 });
        p.bevel([q * 0.99, 0.785, 0.0], [0.07, 0.012, 0.5], 0.008, 1);
      });
      // cinco luzinhas no teto e a buzina
      for (let i = -2; i <= 2; i++) p.bevel([i * 0.23, 2.03, 0.3], [0.05, 0.02, 0.028], 0.012, 13);
      p.path([[0.3, 2.07, -0.36], [0.3, 2.075, 0.12]], (t) => 0.018 + 0.045 * t ** 4, 5, { sides: few ? 8 : 14, seg: few ? 2 : 6 });
      p.path([[-0.3, 2.07, -0.3], [-0.3, 2.075, 0.06]], (t) => 0.016 + 0.04 * t ** 4, 5, { sides: few ? 8 : 14, seg: few ? 2 : 6 });
      // caixa atravessada atrás da cabine
      p.bevel([0, 1.36, -0.95], [0.6, 0.1, 0.16], 0.03, 5);
    },
  },
};
