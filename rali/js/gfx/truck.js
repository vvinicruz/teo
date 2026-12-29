/** a caminhonete: cabine simples, caçamba aberta com santantônio e estepe, quebra-mato e o nome na tampa traseira. os outros modelos dobram esta forma. */
import { TAU, clamp, lerp } from '../util.js';
import { CAMINHONETES, estepe } from './caminhonetes.js';
import { dobra } from './dobra.js';
import { Parts, join } from './parts.js';
import { kitCaminhonete } from './pecas.js';
import { box, polygon, sculpt, smax, smin } from './sculpt.js';
import { turned } from './wheel.js';

const WF = 1.52;
const WR = -1.53;
const WY = 0.41;

/** fórmula da lataria. x = lado, y = altura, z = frente. */
function bodySdf() {
  const low = polygon([
    [2.2, 0.62], [2.265, 0.72], [2.265, 1.09], [2.2, 1.152], [1.0, 1.262], [0.86, 1.272], [-0.62, 1.272], [-0.7, 1.232], [-2.26, 1.222], [-2.3, 1.18], [-2.3, 0.7], [-2.24, 0.62], [-2.0, 0.57], [2.0, 0.57],
  ]);
  const cab = polygon([[0.88, 1.24], [0.33, 1.765], [0.17, 1.83], [-0.44, 1.842], [-0.58, 1.8], [-0.66, 1.24]]);
  return (x, y, z) => {
    x = Math.abs(x);
    const nose = Math.max(0, z - 1.5);
    const w = (y < 0.98 ? lerp(0.795, 0.858, clamp((y - 0.57) / 0.41, 0, 1)) : lerp(0.858, 0.838, clamp((y - 0.98) / 0.3, 0, 1))) - nose * nose * 0.05;
    let d = smax(low(z, y), x - w, 0.055);
    // caçamba: um vão aberto para cima, com as caixas de roda aparecendo dentro
    d = smax(d, -box(x, y, z, 0, 1.3, -1.485, 0.745, 0.49, 0.725, 0.03), 0.02);
    const g = lerp(0.805, 0.655, clamp((y - 1.27) / 0.56, 0, 1.1));
    d = smin(d, smax(cab(z, y), (x - g) * 0.96, 0.07), 0.02);
    d = smin(d, box(x, y, z, 0.68, 0.9, WR, 0.13, 0.12, 0.54, 0.05), 0.02);
    // para-lamas quadrados por fora da lataria
    for (const c of [WF, WR]) {
      const dz = Math.abs(z - c);
      const dy = y - WY;
      if (dz > 0.95) continue;
      const r = Math.hypot(dz, dy);
      const sq = Math.max(dz * 0.98, Math.max(dy, 0) * 1.05 + dz * 0.2);
      let f = r * 0.42 + sq * 0.58 - 0.594;
      f = smax(f, x - 0.962, 0.035);
      f = smax(f, 0.42 - y, 0.03);
      f = Math.max(f, 0.6 - x);
      d = smin(d, f, 0.022);
      d = smax(d, -Math.max(r - 0.525, 0.55 - x), 0.014);
    }
    // grade recuada, tomada de ar do capô e o ressalto do meio dele
    d = smax(d, -box(x, y, z, 0, 0.945, 2.29, 0.79, 0.125, 0.06, 0.02), 0.012);
    d = smin(d, box(x, y, z, 0, 1.222 - (z - 1.4) * 0.092, 1.42, 0.34, 0.045, 0.62, 0.03), 0.04);
    // retrovisores grandes
    d = smin(d, box(x, y, z, 0.985, 1.41, 0.6, 0.085, 0.098, 0.05, 0.028), 0.012);
    d = smin(d, box(x, y, z, 0.86, 1.36, 0.61, 0.09, 0.014, 0.02, 0.012), 0.01);
    return d;
  };
}

/** marcos da forma de fábrica, para a dobra. */
const FORMA = {
  solo: [[-2.3, 0.8], [-2.1, 0.99], [-1.0, 0.99], [-0.85, 0.72], [0.85, 0.72], [1.0, 0.99], [2.1, 0.99], [2.265, 0.8]],
  cima: [[-2.3, 1.2], [0.9, 1.265], [2.265, 1.15]],
  cinta: 1.272, teto: 1.842, eixos: [WF, WR], fora: [0.8, 0.95],
};

/** a escultura é uma só para todos os modelos. */
const molde = new Map();
const lataria = (cell) => {
  if (!molde.has(cell)) molde.set(cell, sculpt(bodySdf(), { x1: 1.1, y0: 0.5, y1: 1.92, z0: -2.42, z1: 2.42, cell }));
  return molde.get(cell);
};

function buildTruck(cell, id, kit = '') {
  const line = CAMINHONETES[id];
  const has = (k) => !line?.sem?.includes(k);
  const s = lataria(cell);
  const p = new Parts();
  const few = cell > 0.04;
  p.plain = cell > 0.06;
  const sides = few ? 14 : 22;
  const pipe = { sides: few ? 6 : 10, seg: few ? 3 : 6 };
  // para-choques de aço, protetor do motor e quebra-mato
  if (has('quebramato') && has('parachoque')) {
    p.bevel([0, 0.665, 2.335], [0.8, 0.088, 0.075], 0.02, 1);
    p.path([[-0.56, 0.68, 2.42], [-0.555, 0.98, 2.445], [-0.44, 1.13, 2.44], [0, 1.145, 2.445], [0.44, 1.13, 2.44], [0.555, 0.98, 2.445], [0.56, 0.68, 2.42]], 0.026, 1, pipe);
    p.path([[-0.555, 0.9, 2.442], [0, 0.905, 2.45], [0.555, 0.9, 2.442]], 0.018, 1, pipe);
  }
  if (has('parachoque')) p.bevel([0, 0.61, -2.355], [0.78, 0.07, 0.065], 0.018, 1);
  p.bevel([0, 0.515, 2.17], [0.46, 0.012, 0.2], 0.006, 5, { rx: 0.62 });
  p.bevel([0, 0.55, -0.02], [0.56, 0.05, 1.9], 0.02, 6);
  // santantônio com quatro faróis de milha
  if (has('santantonio')) p.path([[-0.69, 0.84, -0.93], [-0.685, 1.25, -0.92], [-0.645, 1.72, -0.885], [-0.53, 1.885, -0.875], [0, 1.9, -0.875], [0.53, 1.885, -0.875], [0.645, 1.72, -0.885], [0.685, 1.25, -0.92], [0.69, 0.84, -0.93]], 0.034, 7, pipe);
  for (const q of [-1, 1]) {
    if (has('santantonio')) {
      p.path([[q * 0.6, 1.8, -0.885], [q * 0.66, 1.62, -1.2], [q * 0.7, 1.24, -1.72], [q * 0.705, 1.05, -1.95]], 0.028, 7, pipe);
      p.lamp(q * 0.155, 2.005, -0.86, 0.088, 0, sides, true);
      p.lamp(q * 0.45, 1.995, -0.86, 0.088, 0, sides, true);
      p.tube([q * 0.155, 1.89, -0.875], [q * 0.155, 1.95, -0.875], 0.014, 0.014, 1, 6);
      p.tube([q * 0.45, 1.88, -0.875], [q * 0.45, 1.94, -0.875], 0.014, 0.014, 1, 6);
    }
    // faróis de milha no quebra-mato
    if (has('quebramato')) {
      p.lamp(q * 0.27, 0.822, 2.475, 0.082, 0.02, sides, true);
      p.bevel([q * 0.42, 0.6, 2.42], [0.022, 0.05, 0.035], 0.014, 8);
    }
    // estribo de cano, para-barros e ganchos
    if (has('estribo')) p.path([[q * 0.8, 0.6, 0.92], [q * 0.92, 0.5, 0.8], [q * 0.935, 0.49, 0.2], [q * 0.935, 0.49, -0.45], [q * 0.92, 0.5, -0.8], [q * 0.8, 0.6, -0.92]], 0.032, 1, pipe);
    p.bevel([q * 0.835, 0.34, -2.12], [0.13, 0.15, 0.008], 0.005, 6, { rx: -0.14 });
    p.bevel([q * 0.835, 0.36, 0.96], [0.115, 0.13, 0.008], 0.005, 6, { rx: -0.12 });
    p.bevel([q * 0.42, 0.55, -2.43], [0.022, 0.045, 0.03], 0.014, 8);
    // borda de borracha da caçamba
    p.bevel([q * 0.792, 1.232, -1.49], [0.042, 0.012, 0.76], 0.008, 6);
  }
  // estepe em pé, preso no santantônio
  if (has('estepe')) estepe(p, few, [0, 1.18, -1.16], 0.2);
  // galão reserva e caixa de ferramentas na caçamba
  if (has('carga')) {
    p.bevel([0.5, 1.02, -1.35], [0.09, 0.2, 0.15], 0.03, 8);
    p.bevel([0.5, 1.235, -1.35], [0.02, 0.016, 0.09], 0.01, 1);
    p.bevel([-0.5, 0.94, -1.36], [0.13, 0.13, 0.24], 0.016, 1);
  }
  // placa, escapamento, antena, limpadores
  p.bevel([0, 0.625, -2.428], [0.205, 0.066, 0.01], 0.006, 3);
  p.lathe([-0.66, 0.5, -2.2], [[0.05, -0.1, 0.05], [0.056, 0.1], [0.05, 0.106], [0.043, 0.1], [0.04, 0.0], [0.04, 0.0, undefined, 6], [0.0001, -0.01, undefined, 6]], few ? 10 : 16, 5, -1);
  p.tube([-0.79, 1.27, 0.86], [-0.8, 2.12, 0.62], 0.007, 0.0025, 1, 5);
  p.tube([0.1, 1.292, 0.9], [-0.36, 1.36, 0.8], 0.008, 0.006, 1, 5);
  p.tube([0.46, 1.292, 0.9], [0.02, 1.36, 0.8], 0.008, 0.006, 1, 5);
  kitCaminhonete(p, kit, few);
  if (!line) return join([{ s }], p);
  const extra = new Parts();
  extra.plain = p.plain;
  line.parts(extra, few);
  return join([{ s }], p, { bend: dobra(FORMA, line), extra });
}

/** tinta, número nas portas, vidros, vãos, grade com faróis quadrados, lanternas e o nome na tampa. */
const PAINT = /* glsl */ `
    bool side = abs(on.x) > 0.62;
    bool top = on.y > 0.6 && !side;
    bool front = on.z > 0.55, rear = on.z < -0.35;
    // faixas da pintura: cada piloto tem a sua
    float band;
    if (uKind < 0.5) {
      // jogador: três cunhas subindo para a traseira e capô escuro, para o sol não ofuscar
      float k = o.z + (o.y - 0.62) * 0.95;
      band = side ? aa(max(k + 0.62, -(k + 1.42))) : 0.0;
      band = max(band, side ? aa(abs(k + 0.43) - 0.075) : 0.0);
      band = max(band, side ? aa(abs(k + 0.22) - 0.035) : 0.0);
      band = max(band, !side && o.z > 0.95 && o.y > 1.1 ? aa(ax - 0.42) : 0.0);
      if (uForm > 0.5) {
        if (uForm < 1.5) {
          // mula: saia e blusa com um friso claro no meio, como as antigas
          band = aa(o.y - 0.99) * step(-2.2, o.z);
          band = max(band, o.y > 1.27 && o.y < 1.79 && !side ? 0.0 : step(1.79, o.y));
        } else if (uForm < 2.5) {
          // boiadeira: faixa larga na cintura, da porta até a tampa
          band = side ? max(aa(max(abs(o.y - 0.78) - 0.075, o.z - 0.86)), aa(max(abs(o.y - 0.68) - 0.012, o.z - 0.86))) : 0.0;
          band = max(band, top && o.z > 0.95 ? aa(abs(ax - 0.5) - 0.1) : 0.0);
        } else if (uForm < 3.5) {
          // onça: manchas na lataria, mais juntas para trás
          vec2 q = (side ? vec2(o.z, o.y) : vec2(o.z, o.x)) * 3.1;
          float n = texture(uNoise, q * 0.09).r + 0.5 * texture(uNoise, q * 0.21 + 0.3).g;
          float f = fract(n * 5.0);
          band = smoothstep(0.42, 0.5, f) * smoothstep(0.86, 0.78, f) * smoothstep(1.7, -1.2, o.z) * step(-2.2, o.z) * 0.92;
          band = max(band, top && o.z > 0.95 && o.y > 1.1 ? aa(ax - 0.42) : 0.0);
        } else if (uForm < 4.5) {
          // carcará: duas penas que nascem no bico e abrem para trás
          float d = o.y - 1.0 - (1.6 - o.z) * 0.07;
          band = side ? max(aa(abs(d) - 0.03 - (1.8 - o.z) * 0.024), aa(abs(d + 0.21 + (1.6 - o.z) * 0.035) - 0.008 - (1.8 - o.z) * 0.012)) : 0.0;
          band = max(band, !side && o.z > 0.95 && o.y > 1.0 ? aa(0.3 - ax) * step(ax, 0.62) : 0.0);
          band = max(band, step(1.8, o.y));
        } else {
          // trovoada: raio de ponta a ponta
          float t = abs(fract(o.z * 0.62 + 0.1) - 0.5) * 2.0;
          float d = o.y - 0.78 - 0.26 * smoothstep(0.35, 0.65, t);
          band = side ? max(aa(abs(d) - 0.05), aa(d + 0.12)) : 0.0;
          band = max(band, top && o.z > 0.95 ? aa(ax - 0.26) : 0.0);
        }
      }
    } else if (uKind < 1.5) {
      band = side ? aa(max(o.y - 0.96 - o.z * 0.04, 0.8 - o.y)) : aa(max(ax - 0.24, -1.0)) * step(o.z, 2.2);
      band = o.y > 1.75 || o.z < -2.2 ? 0.0 : band;
    } else if (uKind < 2.5) {
      band = side ? aa(abs(o.y - 1.0 + o.z * 0.07) - 0.06) : aa(abs(ax - 0.24) - 0.1);
      band = max(band, side ? aa(abs(o.y - 0.86 + o.z * 0.07) - 0.025) : 0.0);
      band *= step(-2.2, o.z);
    } else {
      band = side ? aa(max(o.z * 0.9 + o.y - 0.3, -(o.z * 0.9 + o.y + 0.2))) : aa(ax - 0.34);
      band *= step(-2.2, o.z);
    }
    alb = mix(uColA, uColB, band);
    if (uArt > 0.5) alb = estampa(o.z / 2.25, (o.y - 0.66) / 0.6, o.x / 0.84, vec2(abs(on.z) > 0.6 && !side ? o.z + o.y : o.z, side ? o.y : o.x), !side);
    // número nas portas e o nome embaixo dele
    if (side && ax > 0.7 && o.z > -0.6) {
      vec2 q = vec2(o.x > 0.0 ? -(o.z - 0.17) : (o.z - 0.17), o.y - 0.955);
      alb = mix(alb, uColC, aa(boxD(q, vec2(0.0), vec2(0.215, 0.19), 0.03)));
      vec2 t = q / vec2(0.39, 0.33) + 0.5;
      if (t.x > 0.0 && t.x < 1.0 && t.y > 0.0 && t.y < 1.0) alb = mix(alb, vec3(0.012), texture(uText, vec2(0.5 + t.x * 0.25, t.y * 0.5)).a);
      vec2 u = (q - vec2(0.0, -0.245)) / vec2(0.5, 0.064) + 0.5;
      if (u.x > 0.0 && u.x < 1.0 && u.y > 0.0 && u.y < 1.0) alb = mix(alb, uColC, texture(uText, vec2(u.x * 0.5, 0.25 + u.y * 0.125)).a);
    }
    // adesivo: na caçamba, no capô (para quem olha de frente) e no teto (para quem vem atrás)
    if (side) alb = colar(alb, vec2(sign(o.x) * -(o.z + 1.02), o.y - 1.085) / 0.27 + 0.5);
    else if (top) alb = colar(alb, o.y > 1.72 ? vec2(-o.x, o.z + 0.14) / 0.52 + 0.5 : vec2(o.x, 1.38 - o.z) / 0.5 + 0.5);
    // nome grande na tampa traseira
    if (rear && o.z < -2.2) {
      vec2 u = vec2(-o.x, o.y - 0.972) / vec2(1.5, 0.42) + 0.5;
      if (u.x > 0.0 && u.x < 1.0 && u.y > 0.0 && u.y < 1.0) alb = mix(alb, uColB, texture(uText, vec2(u.x, 0.5 + u.y * 0.5)).a);
    }
    // vidros
    float gl = 9.0;
    if (side && o.y > 1.27) {
      gl = quadD(s, vec2(0.735, 1.315), vec2(0.275, 1.755), vec2(-0.475, 1.765), vec2(-0.505, 1.305));
      gl = max(gl, 0.011 - abs(o.z - 0.47));
    }
    // cabine dupla: a coluna do meio parte o vidro em dois
    if (side && uForm > 1.5 && uForm < 2.5) gl = max(gl, 0.034 - abs(o.z + 0.03 + (o.y - 1.5) * 0.05));
    float slant = (o.y - 1.27) / 0.55;
    if (!side && o.y > 1.27 && o.z > 0.2) gl = max(max(ax - mix(0.735, 0.6, slant), 1.315 - o.y), o.y - 1.765);
    if (!side && o.y > 1.27 && o.z < -0.52) gl = max(max(ax - mix(0.7, 0.585, slant), 1.36 - o.y), o.y - 1.745);
    float inG = aa(gl);
    float rim = aa(gl - 0.024) * (1.0 - inG);
    alb = mix(alb, vec3(0.012), rim);
    rough = mix(rough, 0.6, rim); coat *= 1.0 - rim;
    if (inG > 0.0) {
      glass = inG;
      vec3 seat = vec3(0.012, 0.013, 0.015);
      float bar = side ? aa(abs(o.z + 0.2 + (o.y - 1.5) * 0.2) - 0.02) : max(aa(abs(o.y - 1.6) - 0.016), aa(abs(ax - 0.4) - 0.016));
      seat = mix(seat, uColA * 0.05 + 0.02, bar * 0.7);
      alb = mix(alb, seat, inG);
      rough = mix(rough, 0.045, inG);
      if (o.z > 0.2 && !side) { float st = aa(1.7 - o.y); alb = mix(alb, uColB * 0.7, st * inG); rough = mix(rough, 0.3, st); }
    }
    // vãos: portas, cabine e caçamba separadas, capô e tampa
    float gap = 9.0;
    if (side) {
      gap = min(seg(s, vec2(0.86, 0.67), vec2(0.84, 1.27)), seg(s, vec2(-0.545, 0.67), vec2(-0.545, 1.28)));
      gap = min(gap, seg(s, vec2(0.86, 0.665), vec2(-0.545, 0.665)));
      gap = min(gap, seg(s, vec2(0.95, 1.18), vec2(2.24, 1.06)));
      float h = boxD(s, vec2(-0.4, 1.14), vec2(0.08, 0.017), 0.012);
      if (uForm > 1.5 && uForm < 2.5) {
        gap = min(gap, seg(s, vec2(-0.03, 0.67), vec2(-0.02, 1.28)));
        h = min(h, boxD(s, vec2(0.11, 1.14), vec2(0.06, 0.017), 0.012));
      }
      alb = mix(alb, vec3(0.015), aa(h)); coat *= 1.0 - aa(h) * 0.8;
      gap = o.x < 0.0 ? min(gap, abs(length(s - vec2(-0.96, 1.05)) - 0.068)) : gap;
    } else if (top && o.z > 0.9) {
      gap = min(abs(ax - 0.76), abs(o.z - 0.94));
    } else if (rear && o.z < -2.2) {
      gap = max(abs(ax - 0.735), 0.7 - o.y);
      gap = min(gap, max(abs(o.y - 0.745), ax - 0.735));
      float h = aa(boxD(vec2(o.x, o.y), vec2(0.0, 1.175), vec2(0.13, 0.017), 0.01));
      alb = mix(alb, vec3(0.012), h); coat *= 1.0 - h;
    }
    float cut = (side || top) && o.y > 0.6 && o.y < 1.3 ? abs(o.z + 0.695) - 0.008 : 9.0;
    float gk = max(aa(gap - 0.0036), aa(cut));
    alb *= 1.0 - 0.9 * gk;
    coat *= 1.0 - gk;
    // tomada de ar do capô
    if (front && o.y > 1.17 && ax < 0.29 && o.z > 1.9 && o.z < 2.12) { alb = vec3(0.008); coat = 0.0; rough = 0.8; }
    // grade com o nome no meio, faróis quadrados e piscas
    if (o.z > 2.1 && o.y > 0.815 && o.y < 1.075 && ax < 0.795) {
      float bars = smoothstep(0.3, 0.46, abs(fract(o.y * 19.0) - 0.5));
      alb = mix(vec3(0.006), vec3(0.055), bars); rough = 0.5; coat = 0.0;
      vec2 u = vec2(o.x, o.y - 0.945) / vec2(0.62, 0.085) + 0.5;
      if (u.x > 0.0 && u.x < 1.0 && u.y > 0.0 && u.y < 1.0) { float k = texture(uText, vec2(u.x * 0.5, 0.25 + u.y * 0.125)).a; alb = mix(alb, vec3(0.75), k); }
      vec2 q = vec2(ax, o.y);
      // farol e moldura de cada modelo: quadrado, dois andares, largo; os de farol redondo usam a peça de vidro
      float lamp = aa(boxD(q, vec2(0.645, 0.965), vec2(0.115, 0.082), 0.014));
      float frame = aa(boxD(q, vec2(0.645, 0.945), vec2(0.135, 0.118), 0.016));
      if (uForm > 0.5) {
        if (uForm < 1.5) { lamp = 0.0; frame = aa(abs(boxD(q, vec2(0.0, 0.945), vec2(0.46, 0.1), 0.03)) - 0.01); if (boxD(q, vec2(0.0, 0.945), vec2(0.46, 0.1), 0.03) > 0.0) { alb = uColC * 0.85; rough = 0.35; coat = 0.6; } }
        else if (uForm < 2.5) { lamp = max(aa(boxD(q, vec2(0.645, 1.012), vec2(0.115, 0.042), 0.01)), aa(boxD(q, vec2(0.645, 0.912), vec2(0.115, 0.042), 0.01))); }
        else if (uForm < 3.5) {
          lamp = 0.0; frame = 0.0;
          float slot = aa(boxD(vec2(abs(fract(o.x * 9.0) - 0.5) / 9.0, o.y), vec2(0.0, 0.945), vec2(0.03, 0.095), 0.025)) * step(ax, 0.44);
          alb = mix(uColA, vec3(0.006), slot); rough = 0.35; coat = 0.8 * (1.0 - slot);
        } else if (uForm < 4.5) {
          frame = 0.0; lamp = aa(boxD(vec2(ax, o.y + (ax - 0.6) * 0.2), vec2(0.62, 1.0), vec2(0.13, 0.017), 0.01));
          float hole = aa(boxD(q, vec2(0.0, 0.94), vec2(0.5, 0.07), 0.04));
          alb = mix(uColB, vec3(0.006), hole); rough = 0.4; coat = 0.6 * (1.0 - hole);
        } else {
          frame = max(aa(boxD(q, vec2(0.68, 0.945), vec2(0.1, 0.125), 0.02)), step(ax, 0.56) * smoothstep(0.3, 0.42, abs(fract(o.y * 13.0) - 0.5)));
          lamp = aa(boxD(q, vec2(0.68, 0.945), vec2(0.078, 0.1), 0.02));
        }
      }
      alb = mix(alb, vec3(0.35), frame); rough = mix(rough, 0.25, frame); metal = mix(metal, 0.8, frame);
      float ribs = 0.5 + 0.5 * cos(o.x * 230.0);
      alb = mix(alb, mix(vec3(0.6, 0.6, 0.57), vec3(0.9), ribs * 0.6), lamp); metal *= 1.0 - lamp; rough = mix(rough, 0.08, lamp);
      emit += vec3(1.0, 0.9, 0.66) * uLampOn * lamp * (0.9 + 4.5 * exp(-dot(q - vec2(0.645, 0.965), q - vec2(0.645, 0.965)) * 130.0)) * (0.6 + 0.4 * ribs);
      float ind = uForm > 2.5 || (uForm > 0.5 && uForm < 1.5) ? 0.0 : aa(boxD(q, vec2(0.645, 0.853), vec2(0.115, 0.016), 0.006));
      alb = mix(alb, vec3(0.8, 0.24, 0.02), ind); metal *= 1.0 - ind;
      dirtBias -= 0.3 * max(lamp, ind);
    }
    // lanternas em pé
    if (rear && o.z < -2.2 && ax > 0.74) {
      vec2 q = vec2(ax, o.y);
      float be = aa(boxD(q, vec2(0.794, 0.965), vec2(0.046, 0.185), 0.012));
      alb = mix(alb, vec3(0.012), be); coat *= 1.0 - 0.7 * be;
      float red = aa(boxD(q, vec2(0.794, 1.022), vec2(0.037, 0.116), 0.008));
      float white = aa(boxD(q, vec2(0.794, 0.838), vec2(0.037, 0.045), 0.008));
      float rib = 0.55 + 0.45 * smoothstep(0.2, 0.5, abs(fract(q.y * 38.0) - 0.5));
      alb = mix(alb, vec3(0.75, 0.018, 0.012), red);
      alb = mix(alb, vec3(0.6) * rib, white);
      emit += vec3(1.0, 0.045, 0.02) * red * (0.55 * uLampOn + uBrake * 5.5) * (0.8 + 0.2 * rib);
      coat = max(coat, max(red, white));
      dirtBias -= 0.3 * be;
    }
    // para-lamas, soleira e retrovisores em plástico preto
    float black = max(step(0.874, ax) * step(o.y, 1.25), aa(o.y - 0.655));
    alb = mix(alb, vec3(0.017), black); coat *= 1.0 - black; rough = mix(rough, 0.55, black);
    // caixas de roda e o chão da caçamba, com pintura emborrachada
    if (ax < 0.86 && o.y < 0.98 && (length(s - vec2(1.52, 0.41)) < 0.56 || length(s - vec2(-1.53, 0.41)) < 0.56) && abs(on.x) < 0.75 && on.y < 0.5) { alb = vec3(0.01); coat = 0.0; ao *= 0.4; dirtBias += 0.12; }
    if (o.z < -0.72 && o.z > -2.24 && ax < 0.772 && o.y < 1.215 && o.y > 0.75) { alb = vec3(0.02); coat = 0.0; rough = 0.8; ao *= mix(0.45, 1.0, smoothstep(0.8, 1.22, o.y)); dirtBias = 0.05 + 0.1 * step(0.6, on.y); }
    if (on.y < -0.6) { alb = vec3(0.012); coat = 0.0; }
    if (ax > 0.87 && o.y > 1.28) { alb = vec3(0.014); coat = 0.35; if (on.z < -0.7) { rough = 0.03; metal = 1.0; alb = vec3(0.8); } }
    dirtBias -= glass * 0.24 + step(1.3, o.y) * 0.12;
`;

/** material 9: a roda de aço do estepe. dali em diante, os da carga e dos enfeites: madeira, chifre e saco, capim e luz de teto. */
const MORE = /* glsl */ `
  else if (m > 9.5) {
    float n = texture(uNoise, vec2(vP.x + vP.y * 3.0, vP.z) * vec2(1.4, 0.5)).g;
    if (m < 10.5) { alb = mix(vec3(0.13, 0.062, 0.026), vec3(0.3, 0.165, 0.075), n); rough = 0.8; }
    else if (m < 11.5) { alb = mix(vec3(0.5, 0.43, 0.32), vec3(0.74, 0.69, 0.58), n); rough = 0.55; }
    else if (m < 12.5) { alb = mix(vec3(0.24, 0.16, 0.045), vec3(0.52, 0.39, 0.14), texture(uNoise, vec2(o.x * 9.0 + o.y * 14.0, o.z * 2.4)).g); rough = 0.95; }
    else { alb = vec3(0.8, 0.3, 0.03); rough = 0.2; coat = 1.0; emit += vec3(1.0, 0.36, 0.04) * uLampOn * 1.6; }
    if (m < 12.5) { coat = 0.0; dirtBias = -0.1; }
  } else {
    vec2 q = (vT - 0.5) * 0.8;
    float r = length(q);
    float u = (fract(atan(q.y, q.x) / TAU * 8.0) - 0.5) / 8.0 * TAU * r;
    float hole = aa(length(vec2(r - 0.143, u * 0.92)) - 0.027);
    alb = mix(mix(uColC, vec3(0.7), 0.4) * 0.72, vec3(0.012), max(hole, aa(r - 0.05)));
    rough = 0.42; coat = 0.35 * (1.0 - hole); ao *= mix(0.6, 1.0, smoothstep(0.21, 0.16, r)); dirtBias = -0.1;
  }
`;

const R = 0.41;
const W = 0.145;

/** roda da caminhonete: aço com oito furos redondos e pneu de lama com cravos no ombro. */
const RODA = {
  build: (slim) => {
    if (slim) {
      return turned({
        wide: W, sides: 16, prof: [[0.2, -W * 0.85, 2], [0.31, -W * 1.05, 0], [R, -W * 0.8, 1], [R, W * 0.8, 1], [0.31, W * 1.05, 0], [0.202, W * 0.6, 2]],
        faces: [[[0.202, W * 0.24], [0.068, W * 0.6], [0.0001, W * 0.82]]],
      });
    }
    const lugs = [];
    for (let i = 0; i < 24; i++) {
      for (const q of [-1, 1]) lugs.push([((i + (q > 0 ? 0.5 : 0)) / 24) * TAU, q * W * 0.86, R - 0.017, 0.026, 0.02, 0.02, 0]);
    }
    return turned({
      wide: W, sides: 44, lugs,
      prof: [
        [0.19, -W * 0.8, 2], [0.222, -W * 0.9, 2], [0.232, -W * 0.95, 0], [0.31, -W * 1.07, 0], [0.372, -W * 1.02, 0], [0.398, -W * 0.9, 1], [R, -W * 0.7, 1],
        [R + 0.002, 0, 1], [R, W * 0.7, 1], [0.398, W * 0.9, 1], [0.372, W * 1.02, 0], [0.31, W * 1.07, 0], [0.234, W * 0.97, 0], [0.228, W * 0.9, 2], [0.216, W * 0.93, 2],
        [0.206, W * 0.8, 2], [0.2, W * 0.2, 2],
      ],
      faces: [[[0.202, W * 0.24], [0.17, W * 0.34], [0.11, W * 0.56], [0.068, W * 0.6], [0.062, W * 0.78], [0.036, W * 0.82], [0.0001, W * 0.82]]],
    });
  },
  face: /* glsl */ `    // disco de aço com oito furos; liga de seis raios; disco cheio com o anel de parafusos; calota lisa; ou cinco janelas de trilha
    float r = vM.y;
    float u = (fract(vT.x * 8.0) - 0.5) / 8.0 * TAU * r;
    float hole = smoothstep(0.029, 0.025, length(vec2(r - 0.143, u * 0.92)));
    float edge = smoothstep(0.036, 0.029, length(vec2(r - 0.143, u * 0.92))) * (1.0 - hole);
    if (vS > 0.5) {
      u = (fract(vT.x * 6.0) - 0.5) / 6.0 * TAU * r;
      float d = length(max(abs(vec2(r - 0.138, u)) - vec2(vS < 1.5 ? 0.034 : 0.012, vS < 1.5 ? r * 0.26 : 0.036), 0.0));
      hole = smoothstep(0.012, 0.008, d); edge = smoothstep(0.02, 0.012, d) * (1.0 - hole);
      if (vS > 1.5) { float b = length(vec2(r - 0.187, (fract(vT.x * 18.0) - 0.5) / 18.0 * TAU * r)); edge = max(edge, (0.4 + 2.0 * smoothstep(0.0075, 0.005, b)) * step(0.176, r)); }
      if (vS > 3.5) {
        u = abs(fract(vT.x * 5.0) - 0.5) / 5.0 * TAU * r;
        d = max(abs(r - 0.135) - 0.043, u - r * 0.4 + 0.012);
        hole = smoothstep(0.003, -0.003, d); edge = smoothstep(0.014, 0.004, d) * (1.0 - hole);
      } else if (vS > 2.5) { hole = 0.0; edge = 2.4 * smoothstep(0.005, 0.0, abs(r - 0.165)) + 1.6 * smoothstep(0.004, 0.0, abs(r - 0.112)); }
    }
    float blur = vS > 2.5 && vS < 3.5 ? 0.0 : 0.34 * smoothstep(0.034, 0.012, abs(r - 0.143));
    float cover = 1.0 - mix(hole, blur, spin);
    alb = mix(vec3(0.012), vC.rgb * (1.0 - 0.25 * edge * (1.0 - spin)), cover);
    rough = mix(0.7, 0.36, cover); ao = mix(0.3, 1.0, cover) * mix(0.62, 1.0, smoothstep(0.2, 0.15, r));
    float bolt = smoothstep(0.0085, 0.006, length(vec2(r - 0.088, (fract(vT.x * 6.0) - 0.5) / 6.0 * TAU * r)));
    alb = mix(alb, vec3(0.32), bolt * (1.0 - spin)); metal = bolt * (1.0 - spin);
    if (r < 0.064) { alb = vec3(0.02); rough = 0.45; }
`,
  band: /* glsl */ `    // blocos grandes, com sulcos fundos para soltar o barro
    float v = vT.y * 0.5 + 0.5;
    float row = floor(v * 3.0);
    float u = fract(vT.x * 24.0 + row * 0.5 + (v - 0.5) * 0.7);
    float w = fract(v * 3.0);
    float block = smoothstep(0.1, 0.18, u) * smoothstep(0.78, 0.7, u) * smoothstep(0.05, 0.13, w) * smoothstep(0.97, 0.89, w);
    block = max(block, step(0.411, vM.y) * 0.9);
    block = mix(block, 0.6, spin);
    alb = mix(vec3(0.005), vec3(0.026), block); ao = mix(0.3, 1.0, block);
`,
};

export const CAMINHONETE = {
  build: buildTruck,
  lines: CAMINHONETES,
  cells: [0.032, 0.038, 0.055, 0.075],
  paint: { base: PAINT, more: MORE, dirt: { low: '1.02, 0.42', rear: '-1.55, -2.35', tall: '1.3, 0.6' } },
  wheel: RODA,
  lamp: [0, 0.98, 2.4],
  tail: [0, 0.98, -2.42],
  foot: [0.82, 2.12, 0.45, 0.85],
};
