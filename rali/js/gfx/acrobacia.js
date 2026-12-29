/**
 * o que a manobra muda só na imagem. para a física a moto segue com as duas rodas embaixo; quem empina, deita no ar e tira as
 * mãos do guidão é o desenho, girando em volta do eixo de trás ou do meio da moto. a caminhonete, do mesmo jeito, continua com
 * as quatro no chão nas contas e se equilibra em duas só na tela.
 */
import { lerp, smooth } from '../util.js';

/** para cima e para a frente de um corpo girado, na mesma ordem do desenho: vira, inclina e deita. */
export function eixos({ yaw, pitch, roll }, up, front) {
  const { sin, cos } = Math;
  up.x = cos(roll) * sin(pitch) * sin(yaw) - sin(roll) * cos(yaw);
  up.y = cos(roll) * cos(pitch);
  up.z = sin(roll) * sin(yaw) + cos(roll) * sin(pitch) * cos(yaw);
  front.x = cos(pitch) * sin(yaw);
  front.y = -sin(pitch);
  front.z = cos(pitch) * cos(yaw);
}

const u0 = {};
const f0 = {};
const u1 = {};
const f1 = {};

const AXES = ['x', 'y', 'z'];
const l0 = {};
const l1 = {};
/** para a esquerda de um corpo, a partir de para cima e para a frente. */
function esquerda(up, front, out) {
  out.x = up.y * front.z - up.z * front.y;
  out.y = up.z * front.x - up.x * front.z;
  out.z = up.x * front.y - up.y * front.x;
}

/** a caminhonete rola em volta das rodas do lado de fora da curva; as outras saem do chão e ficam penduradas. */
function borda(p, spec, out) {
  const { wheels } = out;
  Object.assign(out, p, { wheels });
  out.roll = p.roll + p.tilt * p.tiltSide;
  eixos(p, u0, f0);
  eixos(out, u1, f1);
  esquerda(u0, f0, l0);
  esquerda(u1, f1, l1);
  const at = -spec.half * p.tiltSide;
  for (const a of AXES) out[a] = p[a] + at * (l0[a] - l1[a]);
  wheels.forEach((r, i) => {
    const w = p.wheels[i];
    Object.assign(r, w);
    const d = { x: w.x - p.x, y: w.y - p.y, z: w.z - p.z };
    const dot = (v) => d.x * v.x + d.y * v.y + d.z * v.z;
    const side = dot(l0);
    const up = side * p.tiltSide > 0;
    const travel = dot(u0) - (up ? 0.13 * smooth(0.02, 0.25, p.tilt) : 0);
    const long = dot(f0);
    for (const a of AXES) r[a] = out[a] + l1[a] * side + u1[a] * travel + f1[a] * long;
    // no ar, a roda vai parando
    if (up) r.spin = w.spin * 0.5;
  });
  return out;
}

/** a pose com a manobra aplicada em `out`, ou a mesma `p` quando não há nenhuma. */
export function acrobacia(p, spec, out) {
  if (p.tilt > 0.004) return borda(p, spec, out);
  const lift = p.lift ?? 0;
  const trick = p.trick ?? 0;
  if (lift < 0.004 && trick < 0.004) return p;
  const { wheels } = out;
  Object.assign(out, p, { wheels });
  const flat = p.twist ? trick : 0;
  out.pitch = p.pitch - lift;
  out.yaw = p.yaw + p.twist * flat * 0.6;
  out.roll = p.roll - p.twist * flat * 0.85;
  // com a moto atravessada, a roda da frente continua apontando para onde ela vai
  out.steer = lerp(p.steer, -p.twist * 0.55, flat);
  out.free = p.twist ? 0 : trick;
  eixos(p, u0, f0);
  eixos(out, u1, f1);
  // o ponto que fica parado: o eixo de trás empinando, o meio da moto no ar
  const k = lift / (lift + trick);
  const h = lerp(0.72, spec.wheel, k);
  const f = lerp(0, -spec.rear, k);
  for (const a of AXES) out[a] = p[a] + h * (u0[a] - u1[a]) + f * (f0[a] - f1[a]);
  wheels.forEach((r, i) => {
    const w = p.wheels[i];
    Object.assign(r, w);
    const travel = (w.x - p.x) * u0.x + (w.y - p.y) * u0.y + (w.z - p.z) * u0.z;
    // a da frente fica pendurada no garfo
    const s = i ? travel : lerp(travel, -0.11, smooth(0.02, 0.2, lift));
    const at = i ? -spec.rear : spec.front;
    for (const a of AXES) r[a] = out[a] + u1[a] * s + f1[a] * at;
  });
  return out;
}
