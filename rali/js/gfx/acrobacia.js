/**
 * o que a manobra muda só na imagem. para a física a moto segue com as duas rodas embaixo; quem empina, deita no ar e tira as
 * mãos do guidão é o desenho, girando em volta do eixo de trás ou do meio da moto.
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

/** a pose com a manobra aplicada em `out`, ou a mesma `p` quando não há nenhuma. */
export function acrobacia(p, spec, out) {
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
  for (const a of ['x', 'y', 'z']) out[a] = p[a] + h * (u0[a] - u1[a]) + f * (f0[a] - f1[a]);
  wheels.forEach((r, i) => {
    const w = p.wheels[i];
    Object.assign(r, w);
    const travel = (w.x - p.x) * u0.x + (w.y - p.y) * u0.y + (w.z - p.z) * u0.z;
    // a da frente fica pendurada no garfo
    const s = i ? travel : lerp(travel, -0.11, smooth(0.02, 0.2, lift));
    const at = i ? -spec.rear : spec.front;
    for (const a of ['x', 'y', 'z']) r[a] = out[a] + u1[a] * s + f1[a] * at;
  });
  return out;
}
