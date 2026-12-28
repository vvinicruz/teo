/**
 * dobra: a mesma escultura vira a carroceria de outro modelo. cada ponto anda conforme alguns marcos (eixos, bico, traseira,
 * base e topo do para-brisa, teto), e a pintura continua sendo feita nas medidas da forma de fábrica, então números, vidros
 * e lanternas vão junto. tudo acontece uma vez só, na montagem da malha.
 */
import { clamp, lerp } from '../util.js';

/** linha que passa por pontos [de, para]. fora deles segue sem esticar. */
export const linha = (pts) => (v) => {
  const n = pts.length - 1;
  if (v <= pts[0][0]) return pts[0][1] + v - pts[0][0];
  if (v >= pts[n][0]) return pts[n][1] + v - pts[n][0];
  let i = 1;
  while (v > pts[i][0]) i++;
  const [a, b] = [pts[i - 1], pts[i]];
  return lerp(a[1], b[1], (v - a[0]) / (b[0] - a[0]));
};
/** tabela de alturas ao longo do veículo: fora dos pontos, repete a ponta. */
export const tabela = (pts) => {
  const f = linha(pts);
  const n = pts.length - 1;
  return (v) => f(clamp(v, pts[0][0], pts[n][0]));
};

/**
 * `base` = a forma de fábrica: `solo` e `cima` dizem, ao longo do veículo, até que altura ele é rígido (as caixas de roda) e
 * onde fica o alto da lataria; `teto` é a altura do teto; `eixos` = [frente, trás].
 * `o` = o modelo: linhas `low`, `belt` e `roof` (de onde para onde vai cada marco, embaixo, na cintura e no teto), `lift` sobe
 * tudo, `waist` e `tall` sobem a cintura e o teto, `top` sobe o capô e a tampa em cada ponto, `wide` e `slim` alargam a lataria
 * e a cabine, `flare` = [frente, trás] abre os para-lamas.
 */
export function dobra(base, o) {
  const solo = tabela(base.solo);
  const cima = tabela(base.cima);
  const [low, belt, roof] = [o.low, o.belt, o.roof].map(linha);
  const top = tabela(o.top ?? [[0, 0], [1, 0]]);
  const { lift = 0, waist = 0, tall = 0, wide = 1, slim = 1, flare = [0, 0] } = o;
  const [wf, wr] = base.eixos;
  const bell = (d) => (Math.abs(d) < 1 ? (1 - d * d) ** 2 : 0);
  return (x, y, z, out) => {
    const s = solo(z);
    const c = cima(z);
    const a = clamp((y - s) / (c - s), 0, 1);
    const b = clamp((y - base.cinta) / (base.teto - base.cinta), 0, 1);
    const k = a * a * (3 - 2 * a);
    out[2] = lerp(lerp(low(z), belt(z), k), roof(z), b);
    out[1] = y + lift + a * lerp(waist + top(z), waist, b) + b * tall;
    const ax = Math.abs(x);
    const open = clamp((ax - base.fora[0]) / (base.fora[1] - base.fora[0]), 0, 1) * (1 - a);
    out[0] = x * lerp(wide, slim, b) + Math.sign(x) * open * (flare[0] * bell((z - wf) / 0.72) + flare[1] * bell((z - wr) / 0.72));
    return out;
  };
}

/** aplica a dobra em listas soltas de pontos e normais. a normal acompanha a deformação de verdade, medida em volta do ponto. */
export function dobrar(W, pos, nor) {
  const P = new Float32Array(pos.length);
  const N = new Float32Array(nor.length);
  const e = 0.004;
  const [o, x, y, z] = [[], [], [], []];
  for (let i = 0; i < pos.length; i += 3) {
    const [a, b, c] = [pos[i], pos[i + 1], pos[i + 2]];
    W(a, b, c, o);
    W(a + e, b, c, x);
    W(a, b + e, c, y);
    W(a, b, c + e, z);
    for (let k = 0; k < 3; k++) {
      P[i + k] = o[k];
      x[k] -= o[k];
      y[k] -= o[k];
      z[k] -= o[k];
    }
    const [nx, ny, nz] = [nor[i], nor[i + 1], nor[i + 2]];
    let l = 0;
    for (let k = 0; k < 3; k++) {
      const [p, q] = [(k + 1) % 3, (k + 2) % 3];
      const v = (y[p] * z[q] - y[q] * z[p]) * nx + (z[p] * x[q] - z[q] * x[p]) * ny + (x[p] * y[q] - x[q] * y[p]) * nz;
      N[i + k] = v;
      l += v * v;
    }
    l = Math.sqrt(l) || 1;
    for (let k = 0; k < 3; k++) N[i + k] /= l;
  }
  return [P, N];
}
