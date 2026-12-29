/**
 * copacabana numa grade: ruas paralelas à praia, que faz uma curva aberta em volta do mar, e travessas que vão dela até o morro.
 * `u` = metros ao longo da praia; `v` = metros da avenida da praia para dentro, então o mar fica do lado negativo.
 * andando no sentido em que `u` cresce, o mar está à direita. aqui só há conta: o desenho está em gfx/cidade.js.
 */
import { blur, clamp, noise2, rng, smooth, wrapAngle } from './util.js';

export const CIDADE = {
  /** raio da curva da praia. */
  bend: 1800,
  /** de uma travessa à outra e de uma paralela à outra, de meio a meio de rua. */
  along: 130, deep: 110,
  /** quantas ruas paralelas e quantas travessas. */
  lines: 5, cols: 14,
  /** meia largura da rua, calçada dos prédios, altura do meio-fio e o quanto a esquina é arredondada. */
  road: 8, walk: 4, curb: 0.14, round: 16,
  /** calçadão, e daí a areia até a água. */
  prom: 7, beach: 64,
  /** curva de esquina: o raio da linha do meio da rua. */
  turn: 21,
};
const { bend, along, deep, lines, cols, road, walk, round, prom, beach, turn } = CIDADE;
/** da avenida da praia até onde começa a areia e até onde começa a água. */
export const AREIA = road + prom;
export const AGUA = AREIA + beach;
const LAST = (lines - 1) * deep;
/** as pontas da praia: depois delas a rua acaba no morro. */
export const PONTAS = [-along * 1.2, (cols + 0.2) * along];

/** metros da esquina até onde a pista começa a virar: a curva suavizada come um pouco mais que o raio dela. */
const REACH = (() => {
  const lead = 40;
  const len = (turn * Math.PI) / 2;
  const n = Math.ceil(lead * 2 + len);
  const k = new Float64Array(n);
  for (let i = 0; i < n; i++) k[i] = Math.max(0, Math.min(i + 0.5, lead + len) - Math.max(i - 0.5, lead)) / turn;
  const soft = blur(blur(k, 7), 7);
  let th = 0;
  let z = 0;
  for (let i = 1; i < n; i++) {
    const next = th + (soft[i - 1] + soft[i]) / 2;
    z += Math.cos((th + next) / 2);
    th = next;
  }
  return z - lead;
})();

/** para que lado aponta quem vai em (du, dv), já com a curva da praia. cresce para a esquerda. */
const rumo = (u, du, dv) => -u / bend + (du ? (du > 0 ? 0 : Math.PI) : dv * Math.PI * 0.5);

/**
 * o caderno da cidade: `Q3` segue três quadras, `L` e `R` viram na esquina para a esquerda ou a direita, e `!obra-d` põe um
 * obstáculo no meio do trecho. `from` = [travessa, paralela, sentido] de onde a pista começa. devolve os trechos do traçado e
 * as esquinas por onde ele passa.
 */
export function cityPath(path, from) {
  let [col, line, du] = from;
  let dv = 0;
  const segs = [];
  const nodes = [{ col, line, in: [du, 0], out: [du, 0] }];
  /** trechos retos desde a última esquina. */
  let run = [];
  let cut = 0;
  const straight = (end) => {
    const total = run.reduce((a, q) => a + q.len, 0);
    if (total < cut + end + 10) throw new Error('quadra curta demais para as duas esquinas');
    run[0].len -= cut;
    run[run.length - 1].len -= end;
    segs.push(...run);
    run = [];
  };
  for (const token of path.trim().split(/\s+/)) {
    const m = /^(?:Q(\d+)(?:!([a-z]+)(?:-([ed]))?)?|([LR]))$/.exec(token);
    if (!m) throw new Error(`trecho inválido: ${token}`);
    const [, count, feature, side, way] = m;
    if (count) {
      const unit = du ? (along * (bend + line * deep)) / bend : deep;
      run.push({
        kind: 'S', sev: 0, angle: 0, climb: 0, flat: true, radius: Infinity, len: unit * Number(count), bend: du ? -du / (bend + line * deep) : 0,
        feature: feature ?? null, side: side === 'e' ? -1 : side === 'd' ? 1 : 0,
      });
      for (let k = 0; k < Number(count); k++) {
        col += du;
        line += dv;
        if (col < 0 || col >= cols || line < 0 || line >= lines) throw new Error(`saiu da cidade em ${token}`);
        nodes.push({ col, line, in: [du, dv], out: [du, dv] });
      }
      continue;
    }
    straight(REACH);
    const left = way === 'L' ? 1 : -1;
    const next = [-dv * left, du * left];
    // a rua da praia é curva: a esquina vira um tiquinho a mais ou a menos que 90 graus para sair certinha na outra rua
    const lean = REACH / (bend + line * deep);
    const h0 = rumo(col * along - du * lean * bend, du, dv);
    const h1 = rumo(col * along + next[0] * lean * bend, next[0], next[1]);
    const angle = wrapAngle(h1 - h0);
    const len = (turn * Math.PI) / 2;
    segs.push({ kind: way, sev: 1, angle: 90, climb: 0, flat: true, radius: turn, len, bend: angle / len, feature: null, side: 0 });
    nodes[nodes.length - 1].out = next;
    [du, dv] = next;
    cut = REACH;
  }
  straight(0);
  return { segs, nodes };
}

/** a grade no lugar certo do mundo, a partir de onde a pista começa (o ponto zero, olhando para +z). */
export function grade([col, line, du]) {
  const u0 = col * along;
  const cx = -du * (bend + line * deep);
  const cz = 0;
  return {
    cx, cz, du, u0,
    /** da grade para o mundo. */
    at(u, v, out = {}) {
      const a = (du * (u - u0)) / bend;
      out.x = cx + (bend + v) * du * Math.cos(a);
      out.z = cz + (bend + v) * Math.sin(a);
      return out;
    },
    /** do mundo para a grade. */
    uv(x, z, out = {}) {
      const dx = (x - cx) * du;
      const dz = z - cz;
      out.u = u0 + du * bend * Math.atan2(dz, dx);
      out.v = Math.hypot(dx, dz) - bend;
      return out;
    },
    /** rumo, no mundo, de quem anda na direção em que `u` cresce. */
    th: (u) => (du > 0 ? 0 : Math.PI) - (u - u0) / bend,
  };
}

/** metros da beira do asfalto para dentro da calçada: negativo = no asfalto. vale até a última paralela e para o lado do mar. */
export function meioFio(u, v) {
  if (v < 0) return -v - road;
  const b = Math.abs(v - clamp(Math.round(v / deep), 0, lines - 1) * deep);
  if (v > LAST) return b - road;
  const k = Math.round(u / along);
  const a = Math.abs((u - k * along) * (1 + v / bend));
  const p = a - road - round;
  const q = b - road - round;
  if (p < 0 && q < 0) return round - Math.hypot(p, q);
  return Math.min(a, b) - road;
}

/** altura do chão natural: rua e calçada no zero, a areia descendo para o mar e o morro atrás da última rua. */
export function relevo(u, v, x, z) {
  if (v < 0) {
    const out = -v - AREIA;
    if (out <= -1) return 0;
    const dune = 0.16 * noise2(x / 9, z / 9) * smooth(2, 12, out) * (1 - smooth(beach - 16, beach, out));
    return -0.42 * smooth(-1, 1.2, out) - 1.25 * smooth(0, beach, out) - 9 * smooth(beach, beach + 90, out) + dune;
  }
  // o morro cresce depois dos prédios da última rua e nas duas pontas da praia
  const back = v - LAST - 58;
  const side = Math.max(PONTAS[0] - 20 - u, u - PONTAS[1] - 20);
  const up = Math.max(back, side);
  if (up <= 0) return 0;
  const rock = 0.5 + 0.5 * noise2(x / 150 + 7, z / 150);
  return smooth(0, 190, up) * (34 + 92 * rock) + smooth(6, 60, up) * 5 * noise2(x / 31, z / 31);
}

const PISO = { rua: 'pista', calcada: 'calcada', areia: 'areia', mar: 'agua' };
/** em que se está pisando: `edge` = metros do meio-fio para dentro da calçada. */
export function piso(u, v) {
  if (v < -AGUA) return PISO.mar;
  if (v < -AREIA) return PISO.areia;
  return meioFio(u, v) > 0 ? PISO.calcada : PISO.rua;
}

/** divide `size` metros em pedaços parecidos, entre `lo` e `hi` cada um. */
function split(r, size, lo, hi) {
  const n = Math.max(1, Math.round(size / r.range(lo, hi)));
  const cuts = Array.from({ length: n - 1 }, (_, i) => ((i + 1) / n) * size + r.range(-0.16, 0.16) * (size / n));
  return [0, ...cuts, size];
}

/**
 * os prédios. cada um é uma caixa: centro (x, z), giro `rot`, meias medidas `w` (ao longo da praia) e `l` (para dentro), altura `h` e
 * as quinas cortadas em `cut` (1 = u menor e v menor, 2 = u maior e v menor, 4 = u menor e v maior, 8 = u maior e v maior).
 */
export function predios(city) {
  const lots = [];
  const inner = road + walk;
  const p = {};
  const put = (r, u0, u1, v0, v1, { floors, cut = 0, front, kind = 0 }) => {
    const v = (v0 + v1) / 2;
    const u = (u0 + u1) / 2;
    city.at(u, v, p);
    lots.push({
      x: p.x, z: p.z, rot: city.th(u), u, v, w: ((u1 - u0) * (1 + v / bend)) / 2 + 0.12, l: (v1 - v0) / 2, h: 4.4 + floors * 3.05, floors, cut, front, kind,
      seed: r(), tint: r(), col: Math.floor(u / along), row: Math.floor(v / deep),
    });
  };
  for (let c = -1; c < cols; c++) {
    for (let row = 0; row < lines; row++) {
      const r = rng((c + 9) * 131 + row * 977 + 5);
      const back = row === lines - 1;
      const v0 = row * deep + inner;
      const v1 = back ? v0 + 30 : (row + 1) * deep - inner;
      const ranks = back ? [[v0, v1, 1]] : [[v0, (v0 + v1) / 2, 1], [(v0 + v1) / 2, v1, -1]];
      for (const [a, b, front] of ranks) {
        const edge = front > 0 ? a : b;
        const k = 1 / (1 + edge / bend);
        const from = c * along + inner * k;
        const span = along - 2 * inner * k;
        const beachside = row === 0 && front > 0;
        // de frente para o mar os prédios têm quase todos a mesma altura e encostam um no outro
        const cuts = split(r, span, beachside ? 21 : 17, beachside ? 30 : 27);
        const palace = beachside && c === 4;
        if (palace) {
          put(r, from, from + span, a, b, { floors: 6, cut: 3, front, kind: 2 });
          continue;
        }
        for (let i = 0; i + 1 < cuts.length; i++) {
          const first = i === 0;
          const last = i + 2 === cuts.length;
          const low = !beachside && r() < 0.16;
          const floors = low ? Math.floor(r.range(1, 4)) : Math.round(beachside ? r.range(10.4, 12.6) : r.range(7, 13));
          const near = front > 0 ? [1, 2] : [4, 8];
          put(r, from + cuts[i], from + cuts[i + 1], a, b, { floors, front, kind: low ? 1 : 0, cut: back ? 0 : (first ? near[0] : 0) | (last ? near[1] : 0) });
        }
      }
    }
  }
  return lots;
}

/** quanto a quina do prédio é cortada na esquina, em metros. */
export const QUINA = 7;

/** o contorno de um prédio visto de cima, em ordem, já no mundo. */
export function contorno(b) {
  const c = Math.cos(b.rot);
  const s = Math.sin(b.rot);
  // andando no sentido de u, o lado de dentro (v maior) está à esquerda
  const P = (u, v) => ({ x: b.x + u * s + v * c, z: b.z + u * c - v * s });
  const out = [];
  for (const [bit, su, sv] of [[1, -1, -1], [2, 1, -1], [8, 1, 1], [4, -1, 1]]) {
    if (!(b.cut & bit)) out.push(P(su * b.w, sv * b.l));
    else if (su * sv > 0) out.push(P(su * b.w, sv * (b.l - QUINA)), P(su * (b.w - QUINA), sv * b.l));
    else out.push(P(su * (b.w - QUINA), sv * b.l), P(su * b.w, sv * (b.l - QUINA)));
  }
  return out;
}
