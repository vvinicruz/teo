/** o carro de rali: lataria esculpida, aerofólio com nome, faróis redondos e a pintura dele. os outros modelos dobram esta forma. */
import { clamp, lerp } from '../util.js';
import { CARROS } from './carros.js';
import { dobra } from './dobra.js';
import { Parts, join } from './parts.js';
import { kitCarro } from './pecas.js';
import { box, polygon, sculpt, smax, smin } from './sculpt.js';

const WF = 1.27;
const WR = -1.21;
const WY = 0.345;

/** fórmula da lataria. x = lado, y = altura, z = frente. */
function bodySdf() {
  const low = polygon([[1.9, 0.33], [1.965, 0.47], [1.95, 0.72], [1.87, 0.79], [0.72, 0.915], [-1.7, 0.94], [-1.82, 0.9], [-1.855, 0.58], [-1.8, 0.34], [-1.55, 0.265], [1.6, 0.25]]);
  const cab = polygon([[0.78, 0.88], [0.17, 1.33], [0.02, 1.378], [-0.6, 1.392], [-1.16, 1.376], [-1.27, 1.34], [-1.735, 0.92]]);
  return (x, y, z) => {
    x = Math.abs(x);
    const end = Math.max(0, Math.abs(z - 0.05) - 1.15);
    const w = (y < 0.66 ? lerp(0.775, 0.83, clamp((y - 0.25) / 0.41, 0, 1)) : lerp(0.83, 0.785, clamp((y - 0.66) / 0.27, 0, 1))) - end * end * 0.075;
    let d = smax(low(z, y), x - w, 0.07);
    const g = lerp(0.755, 0.6, clamp((y - 0.92) / 0.46, 0, 1.1));
    d = smin(d, smax(cab(z, y), (x - g) * 0.95, 0.075), 0.025);
    // para-lamas quadrados, bem anos 80
    for (const c of [WF, WR]) {
      const dz = Math.abs(z - c);
      const dy = y - WY;
      if (dz > 0.8) continue;
      const r = Math.hypot(dz, dy);
      const sq = Math.max(dz * 0.98, Math.max(dy, 0) * 1.06 + dz * 0.2);
      let f = r * 0.42 + sq * 0.58 - 0.475;
      f = smax(f, x - 0.9, 0.045);
      f = smax(f, 0.31 - y, 0.03);
      f = Math.max(f, 0.5 - x);
      d = smin(d, f, 0.035);
      const arch = Math.max(r - 0.412, 0.5 - x);
      d = smax(d, -arch, 0.014);
    }
    // para-choques
    d = smin(d, box(x, y, z, 0, 0.445, 1.965, 0.8, 0.095, 0.1, 0.045), 0.018);
    d = smin(d, box(x, y, z, 0, 0.455, -1.875, 0.8, 0.105, 0.085, 0.045), 0.018);
    // grade rebaixada, tomada de ar do capô e do teto
    d = smax(d, -box(x, y, z, 0, 0.665, 1.97, 0.7, 0.072, 0.055, 0.02), 0.012);
    d = smin(d, box(x, y, z, 0, 0.873 - (z - 1.2) * 0.09, 1.2, 0.2, 0.05, 0.17, 0.028), 0.03);
    d = smin(d, box(x, y, z, 0, 1.415, -0.12, 0.17, 0.052, 0.2, 0.03), 0.03);
    // retrovisores
    d = smin(d, box(x, y, z, 0.875, 0.995, 0.5, 0.085, 0.052, 0.045, 0.026), 0.012);
    d = smin(d, box(x, y, z, 0.77, 0.965, 0.51, 0.06, 0.018, 0.02, 0.012), 0.01);
    return d;
  };
}

/** marcos da forma de fábrica, para a dobra. */
const FORMA = {
  solo: [[-1.96, 0.5], [-1.7, 0.757], [1.72, 0.757], [1.9, 0.5]],
  cima: [[-1.87, 0.86], [-1.735, 0.93], [0.72, 0.93], [1.87, 0.8], [1.97, 0.7]],
  cinta: 0.93, teto: 1.39, eixos: [WF, WR], fora: [0.7, 0.87],
};

/** a escultura é uma só para todos os modelos. */
const molde = new Map();
const lataria = (cell) => {
  if (!molde.has(cell)) molde.set(cell, sculpt(bodySdf(), { x1: 1.0, y0: 0.18, y1: 1.5, z0: -2.02, z1: 2.12, cell }));
  return molde.get(cell);
};

/** números de material: 0 lataria, 1 plástico preto, 2 aerofólio, 3 placa, 4 lente de farol, 5 metal, 6 borracha, 7 cor da lataria lisa. */
function buildCar(cell, id, kit = '') {
  const line = CARROS[id];
  const has = (k) => !line?.sem?.includes(k) && !(k === 'asa' && kit.includes('asa'));
  const s = lataria(cell);
  const p = new Parts();
  p.plain = cell > 0.06;
  if (has('asa')) {
    p.bevel([0, 1.462, -1.5], [0.8, 0.017, 0.155], 0.012, 1, { rx: -0.14 });
    p.bevel([0, 1.492, -1.652], [0.8, 0.05, 0.014], 0.007, 2, { rx: 0.12 });
  }
  for (const q of [-1, 1]) {
    if (has('asa')) {
      p.bevel([q * 0.815, 1.475, -1.51], [0.014, 0.088, 0.19], 0.01, 7);
      p.bevel([q * 0.5, 1.395, -1.44], [0.016, 0.07, 0.05], 0.01, 1, { rx: 0.25 });
    }
    // para-barros. os de trás acompanham cada modelo
    if (!line) p.bevel([q * 0.78, 0.235, -1.655], [0.1, 0.105, 0.008], 0.005, 6, { rx: -0.16 });
    if (has('barro')) p.bevel([q * 0.78, 0.235, 0.815], [0.09, 0.09, 0.008], 0.005, 6, { rx: -0.14 });
    // faróis redondos: dois embutidos por fora, dois saltados por dentro
    if (has('farois')) p.lamp(q * 0.585, 0.665, 1.965, 0.093);
    if (has('farois') && has('saltados')) {
      p.lamp(q * 0.285, 0.76, 1.965, 0.118);
      p.tube([q * 0.285, 0.55, 1.95], [q * 0.285, 0.67, 1.945], 0.012, 0.012, 5);
    }
  }
  // placa, escapamento, antena, gancho e limpadores
  p.bevel([0, 0.7, -1.868], [0.205, 0.066, 0.012], 0.006, 3, { rx: 0.09 });
  if (has('escape')) p.lathe([0.5, 0.31, -1.86], [[0.046, -0.02, 0.05], [0.052, 0.12], [0.047, 0.126], [0.04, 0.12], [0.036, 0.04], [0.036, 0.04, undefined, 6], [0.0001, 0.03, undefined, 6]], 16, 5, -1);
  if (has('antena')) {
    p.tube([0.2, 1.38, -0.62], [0.2, 1.93, -0.84], 0.006, 0.0025, 1, 5);
    p.bevel([0.2, 1.39, -0.62], [0.018, 0.014, 0.022], 0.006, 1);
  }
  p.bevel([-0.52, 0.33, 2.03], [0.018, 0.045, 0.03], 0.012, 8);
  p.bevel([-0.52, 0.34, -1.95], [0.018, 0.045, 0.03], 0.012, 8);
  p.tube([0.1, 1.0, -1.735], [-0.26, 1.12, -1.6], 0.007, 0.005, 1, 5);
  p.tube([0.3, 0.945, 0.74], [-0.22, 1.02, 0.6], 0.007, 0.005, 1, 5);
  p.tube([-0.2, 0.945, 0.74], [-0.6, 1.0, 0.6], 0.007, 0.005, 1, 5);
  // piso escuro por baixo
  p.bevel([0, 0.3, 0.02], [0.52, 0.03, 1.7], 0.01, 6);
  const few = cell > 0.04;
  const extra = new Parts();
  extra.plain = p.plain;
  kitCarro(p, extra, kit, few, id);
  if (!line) return join([{ s }], p, { extra });
  line.parts(extra, few, kit);
  return join([{ s }], p, { bend: dobra(FORMA, line), extra });
}

/** tinta, números, vidros, vãos, grade e lanternas, desenhados direto na lataria. */
const PAINT = /* glsl */ `
    bool side = abs(on.x) > 0.62;
    bool top = on.y > 0.6 && !side;
    bool front = on.z > 0.55, rear = on.z < -0.35;
    // faixas da pintura
    float band;
    if (uKind < 0.5) {
      // jogador: cunhas escuras subindo para a traseira
      float k = o.z * 0.55 + o.y;
      band = aa(max(abs(o.y - 0.47 + o.z * 0.02) - 0.085, -(o.z + 1.9)));
      band = max(band, side ? aa(max(max(-(o.z + 1.75), o.z + 0.72 + (o.y - 0.6) * 0.9), 0.5 - o.y)) : 0.0);
      band = max(band, side ? aa(max(max(-(o.z + 0.55 + (o.y - 0.6) * 0.9), o.z + 0.42 + (o.y - 0.6) * 0.9), 0.5 - o.y)) : 0.0);
      band = max(band, !side && (top || front) && o.z > 0.6 ? aa(abs(ax - 0.47) - 0.07) : 0.0);
      if (uForm > 0.5) {
        if (uForm < 1.5) {
          // pipoca: saia e blusa, com o teto e um friso na cor de baixo
          band = max(aa(o.y - 0.5), aa(abs(o.y - 0.56) - 0.012)) * step(o.z, 1.95);
          band = max(band, step(1.3, o.y));
        } else if (uForm < 2.5) {
          // rabeta: duas faixas do bico ao rabo e uma fina na soleira
          band = side ? aa(abs(o.y - 0.405) - 0.035) : aa(abs(ax - 0.15) - 0.075);
          band = max(band, side ? aa(abs(o.y - 0.345) - 0.009) : 0.0);
        } else if (uForm < 3.5) {
          // cordilheira: três barras inclinadas que engrossam para trás
          float d = o.z + (o.y - 0.6) * 1.15;
          band = side ? max(aa(max(d + 0.78, -(d + 1.5))), max(aa(abs(d + 0.6) - 0.06), aa(abs(d + 0.42) - 0.028))) : 0.0;
          band = max(band, top && o.z > 0.7 ? aa(0.44 - ax) * step(ax, 0.62) : 0.0);
        } else if (uForm < 4.5) {
          // lince: frente escura e duas listras que abraçam a lateral
          float d = o.z - (o.y - 0.6) * 0.55;
          band = side ? max(aa(0.86 - d), max(aa(abs(d - 0.74) - 0.03), aa(abs(d - 0.63) - 0.014))) : aa(1.08 - o.z) * step(0.5, o.z);
          band = max(band, o.y > 1.3 ? aa(abs(ax - 0.3) - 0.05) : 0.0);
        } else {
          // cometa: metade de baixo escura, com a borda em dentes
          float t = abs(fract(o.z * 0.85 + 0.2) - 0.5);
          band = side ? aa(o.y - 0.44 - 0.3 * t) : aa(ax - 0.2) * step(0.4, o.z) * step(o.z, 1.8);
          band = max(band, step(1.32, o.y));
        }
      }
    } else if (uKind < 1.5) {
      band = side ? aa(max(o.y - 0.62 - o.z * 0.05, 0.36 - o.y)) : aa(max(ax - 0.24, -1.0));
      band = o.y > 1.3 ? 0.0 : band;
    } else if (uKind < 2.5) {
      band = side ? aa(abs(o.y - 0.7 + o.z * 0.1) - 0.045) : aa(abs(ax - 0.2) - 0.09);
      band = max(band, side ? aa(abs(o.y - 0.57 + o.z * 0.1) - 0.02) : 0.0);
    } else {
      band = side ? aa(max(o.z * 0.9 + o.y - 0.1, -(o.z * 0.9 + o.y + 0.32))) : aa(ax - 0.3);
      band = max(band, aa(o.y - 0.44));
    }
    alb = mix(uColA, uColB, band);
    if (uArt > 0.5) alb = estampa(o.z / 1.9, (o.y - 0.36) / 0.57, o.x / 0.72, vec2(abs(on.z) > 0.6 && !side ? o.z + o.y : o.z, side ? o.y : o.x), !side);
    // números nas portas, no capô e no teto
    vec4 ink = vec4(0.0);
    if (side && ax > 0.6) {
      vec2 q = vec2(o.x > 0.0 ? -(o.z - 0.1) : (o.z - 0.1), o.y - 0.655);
      float r = boxD(q, vec2(0.0), vec2(0.2, 0.175), 0.03);
      alb = mix(alb, uColC, aa(r));
      vec2 t = q / vec2(0.36, 0.30) + 0.5;
      if (t.x > 0.0 && t.x < 1.0 && t.y > 0.0 && t.y < 1.0) ink = texture(uText, vec2(0.5 + t.x * 0.25, t.y * 0.5));
      alb = mix(alb, vec3(0.012), ink.a);
      vec2 u = (q - vec2(0.0, -0.235)) / vec2(0.42, 0.055) + 0.5;
      if (u.x > 0.0 && u.x < 1.0 && u.y > 0.0 && u.y < 1.0) alb = mix(alb, uColC, texture(uText, vec2(u.x * 0.5, 0.25 + u.y * 0.125)).a * step(0.4, 1.0));
    } else if (top && o.z > 0.2) {
      vec2 t = vec2(-o.x, o.z - 1.5) / vec2(0.34, -0.26) + 0.5;
      t = vec2(1.0 - t.x, 1.0 - t.y);
      alb = mix(alb, uColC, aa(boxD(vec2(o.x, o.z), vec2(0.0, 1.55), vec2(0.17, 0.12), 0.02)) * step(1.42, o.z) * 0.0);
    }
    // adesivo: atrás da porta, no capô (para quem olha de frente) e no teto (para quem vem atrás)
    if (side) alb = colar(alb, vec2(sign(o.x) * -(o.z + 0.64), o.y - 0.71) / 0.28 + 0.5);
    else if (top) alb = colar(alb, o.y > 1.25 ? vec2(-o.x, o.z + 0.72) / 0.62 + 0.5 : vec2(o.x, 1.43 - o.z) / 0.42 + 0.5);
    // vidros
    vec2 c1 = s;
    float w1 = quadD(c1, vec2(0.52, 0.975), vec2(0.095, 1.295), vec2(-0.335, 1.31), vec2(-0.335, 0.965)) ;
    float w2 = quadD(c1, vec2(-0.43, 0.965), vec2(-0.43, 1.312), vec2(-1.085, 1.305), vec2(-1.43, 0.975));
    float gl = 9.0;
    if (side && o.y > 0.93) gl = min(w1, w2);
    float slant = (o.y - 0.93) / 0.42;
    if (!side && o.y > 0.93 && o.z > 0.1) gl = max(max(ax - mix(0.665, 0.535, slant), 0.965 - o.y), o.y - 1.318);
    if (!side && o.y > 0.95 && o.z < -1.2) gl = max(max(ax - mix(0.63, 0.52, slant), 0.99 - o.y), o.y - 1.315);
    float inG = aa(gl);
    float rim = aa(gl - 0.022) * (1.0 - inG);
    alb = mix(alb, vec3(0.012), rim);
    rough = mix(rough, 0.6, rim); coat *= 1.0 - rim;
    if (inG > 0.0) {
      glass = inG;
      // interior escuro com encosto dos bancos e santantônio
      vec3 v = -V;
      vec3 seat = vec3(0.012, 0.013, 0.015);
      float bar = 0.0;
      if (side) bar = aa(abs(o.z + 0.42 + (o.y - 1.1) * 0.2) - 0.018);
      else bar = max(aa(abs(o.y - 1.2) - 0.014), aa(abs(ax - 0.36) - 0.014));
      seat = mix(seat, uColA * 0.05 + 0.02, bar * 0.7);
      alb = mix(alb, seat, inG);
      rough = mix(rough, 0.045, inG);
      // faixa no alto do para-brisa
      if (o.z > 0.1 && !side) { float st = aa(1.262 - o.y); alb = mix(alb, uColB * 0.7, st * inG); rough = mix(rough, 0.3, st); }
    }
    // vãos de porta, capô e tampa traseira
    float gap = 9.0;
    if (side) {
      gap = min(seg(s, vec2(0.63, 0.36), vec2(0.62, 0.93)), seg(s, vec2(-0.385, 0.40), vec2(-0.385, 0.945)));
      gap = min(gap, seg(s, vec2(0.63, 0.355), vec2(-0.385, 0.355)));
      gap = min(gap, seg(s, vec2(1.02, 0.86), vec2(1.9, 0.765)));
      float h = boxD(s, vec2(-0.25, 0.845), vec2(0.065, 0.014), 0.01);
      alb = mix(alb, vec3(0.015), aa(h)); coat *= 1.0 - aa(h) * 0.8;
      float cap = abs(length(s - vec2(-1.02, 0.78)) - 0.062);
      gap = o.x < 0.0 ? min(gap, cap) : gap;
    } else if (top && o.z > 0.7) {
      gap = min(abs(ax - 0.70), abs(o.z - 0.76));
      float vent = aa(boxD(vec2(ax, o.z), vec2(0.43, 1.12), vec2(0.09, 0.16), 0.02)) * step(0.5, fract(o.z * 22.0));
      alb = mix(alb, vec3(0.01), vent * 0.0);
    } else if (rear) {
      gap = min(abs(o.y - 0.565), 9.0);
      gap = min(gap, max(abs(ax - 0.79) , 0.55 - o.y));
    }
    float gk = aa(gap - 0.0032);
    alb *= 1.0 - 0.88 * gk;
    coat *= 1.0 - gk;
    // tomadas de ar pretas
    if (front && o.y > 0.82 && ax < 0.17 && o.z > 1.3) { alb = vec3(0.008); coat = 0.0; rough = 0.8; }
    if (front && o.y > 1.385 && ax < 0.145) { alb = vec3(0.008); coat = 0.0; rough = 0.8; }
    // grade, cada modelo com a sua
    if (o.z > 1.88 && o.y > 0.585 && o.y < 0.745 && ax < 0.7) {
      float g = smoothstep(0.35, 0.5, abs(fract(o.y * 34.0) - 0.5));
      float hole = 1.0;
      if (uForm > 0.5) {
        vec2 q = vec2(ax, o.y - 0.665);
        if (uForm < 1.5) hole = aa(boxD(q, vec2(0.0), vec2(0.36, 0.062), 0.03));
        else if (uForm < 2.5) { g = step(0.62, fract(o.x * 26.0)) * 0.7; hole = 1.0 - aa(ax - 0.012); }
        else if (uForm < 3.5) { g = max(step(0.7, fract(o.x * 30.0 + o.y * 30.0)), step(0.7, fract(o.x * 30.0 - o.y * 30.0))) * 0.8; hole = aa(boxD(q, vec2(0.0), vec2(0.37, 0.055), 0.02)); }
        else if (uForm < 4.5) { g = 0.0; hole = aa(boxD(q, vec2(0.3, 0.0), vec2(0.19, 0.03), 0.02)); }
        else g = 0.1;
      }
      alb = mix(alb, mix(vec3(0.006), vec3(0.05), g), hole); rough = mix(rough, 0.5, hole); coat *= 1.0 - hole;
    }
    // boca do para-choque dos modelos mais novos
    if (uForm > 2.5 && o.z > 1.9 && o.y > 0.36 && o.y < 0.56) {
      float w = uForm < 3.5 ? 0.42 : uForm < 4.5 ? 0.5 : 0.4;
      float hole = aa(boxD(vec2(ax, o.y), vec2(0.0, 0.455), vec2(w, 0.052), 0.02));
      alb = mix(alb, vec3(0.006) + 0.03 * step(0.6, fract(o.y * 40.0)), hole); coat *= 1.0 - hole; rough = mix(rough, 0.6, hole);
    }
    // piscas na frente
    float ind = o.z > 1.8 ? aa(boxD(vec2(ax, o.y), vec2(0.68, 0.45), vec2(0.07, 0.026), 0.008)) : 0.0;
    alb = mix(alb, vec3(0.8, 0.24, 0.02), ind);
    // friso dos para-choques
    if (abs(o.z) > 1.86) { float fr = aa(abs(o.y - 0.45) - 0.018) * (1.0 - ind); alb = mix(alb, vec3(0.02), fr); coat *= 1.0 - fr; }
    // lanternas
    if (rear && o.y > 0.55 && o.y < 0.86) {
      vec2 q = vec2(ax, o.y);
      float be, red, inn;
      if (uForm > 1.5 && uForm < 2.5) {
        // quatro lanternas redondas
        be = aa(boxD(q, vec2(0.585, 0.715), vec2(0.185, 0.086), 0.08));
        red = max(aa(length(q - vec2(0.675, 0.715)) - 0.068), aa(length(q - vec2(0.495, 0.715)) - 0.068));
        inn = max(aa(length(q - vec2(0.675, 0.715)) - 0.03), aa(length(q - vec2(0.495, 0.715)) - 0.03));
        red *= 1.0 - inn;
      } else {
        // caixa da lanterna: [meio de lado, meia largura, meia altura], uma por modelo
        vec4 c = uForm < 0.5 ? vec4(0.61, 0.165, 0.092, 0.715) : uForm < 1.5 ? vec4(0.71, 0.066, 0.108, 0.71) : uForm < 3.5 ? vec4(0.58, 0.2, 0.066, 0.735) : uForm < 4.5 ? vec4(0.58, 0.2, 0.04, 0.75) : vec4(0.4, 0.42, 0.017, 0.79);
        be = aa(boxD(q, c.xw, c.yz, 0.016));
        float cut = c.x - c.y * 0.02;
        if (uForm > 0.5 && uForm < 1.5) {
          red = aa(boxD(q, vec2(c.x, c.w + 0.034), vec2(c.y - 0.012, 0.062), 0.01));
          inn = aa(boxD(q, vec2(c.x, c.w - 0.066), vec2(c.y - 0.012, 0.03), 0.01));
        } else if (uForm > 4.5) {
          red = aa(boxD(q, c.xw, c.yz - 0.005, 0.004)); inn = 0.0;
        } else {
          red = aa(boxD(q, vec2(cut + c.y * 0.485, c.w), vec2(c.y * 0.473, c.z - 0.018), 0.01));
          inn = aa(boxD(q, vec2(cut - c.y * 0.44, c.w), vec2(c.y * 0.375, c.z - 0.018), 0.01));
        }
      }
      alb = mix(alb, vec3(0.012), be); coat *= 1.0 - 0.7 * be;
      float rib = 0.55 + 0.45 * smoothstep(0.2, 0.5, abs(fract(q.x * 38.0) - 0.5));
      alb = mix(alb, vec3(0.75, 0.018, 0.012), red);
      alb = mix(alb, vec3(0.22, 0.03, 0.015) * rib, inn);
      emit += vec3(1.0, 0.045, 0.02) * red * (0.55 * uLampOn + uBrake * 5.5) * (0.8 + 0.2 * rib);
      emit += vec3(1.0, 0.05, 0.02) * inn * uBrake * 0.7 * rib;
      coat = max(coat, red);
      dirtBias -= 0.3 * be;
      // nome pequeno de cada lado da placa
      vec2 t = vec2(-(o.x) * 1.0, o.y - 0.845);
      vec2 u = (t - vec2(o.x > 0.0 ? -0.36 : 0.36, 0.0)) / vec2(0.26, 0.036) + 0.5;
      if (u.x > 0.0 && u.x < 1.0 && u.y > 0.0 && u.y < 1.0) alb = mix(alb, vec3(0.015), texture(uText, vec2(u.x * 0.5, 0.25 + u.y * 0.125)).a);
    }
    // soleira e caixa de roda
    float sill = aa(o.y - 0.325);
    alb = mix(alb, vec3(0.018), sill); coat *= 1.0 - sill;
    if (ax < 0.77 && o.y < 0.72 && (length(s - vec2(1.27, 0.345)) < 0.44 || length(s - vec2(-1.21, 0.345)) < 0.44) && abs(on.x) < 0.75) { alb = vec3(0.01); coat = 0.0; ao *= 0.4; dirtBias += 0.12; }
    if (on.y < -0.6) { alb = vec3(0.012); coat = 0.0; }
    if (ax > 0.81 && o.y > 0.93) { alb = vec3(0.014); coat = 0.35; if (on.z < -0.7) { alb = vec3(0.02); rough = 0.03; metal = 1.0; alb = vec3(0.8); } }
    dirtBias -= glass * 0.24 + step(1.0, o.y) * 0.12;
`;

export const CARRO = {
  build: buildCar,
  lines: CARROS,
  cells: [0.03, 0.036, 0.05, 0.088],
  paint: { base: PAINT, dirt: { low: '0.86, 0.34', rear: '-1.2, -1.85', tall: '1.0, 0.5' } },
  lamp: [0, 0.74, 2.02],
  tail: [0, 0.62, -2.05],
  /** sombra de contato no chão: metade da largura e do comprimento, e quanto ela entra e sai da borda. */
  foot: [0.72, 1.72, 0.45, 0.75],
};
