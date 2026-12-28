/**
 * assistência de direção: dá uma mão para manter o carro na curva sem dirigir por ninguém.
 * o volante de quem joga sempre manda; a ajuda só completa e nunca desvia de obstáculo.
 */
import { speedProfile } from './driver.js';
import { lockAt } from './physics.js';
import { clamp, lerp, smooth, wrapAngle } from './util.js';
import { VEICULOS } from './veiculos.js';

/**
 * o que cada nível de assistência faz: `wheel` = força no volante, `slide` = a mesma com o freio de mão puxado e
 * `feet` = o quanto cuida do acelerador e do freio. o que a física faz em cada nível está em AJUDAS, de physics.js.
 * `bonus` = quanto valem a mais os pontos de quem dirige com menos ajuda.
 */
export const NIVEIS = {
  desligada: { name: 'desligada', text: 'volante e freio só seus, e as manobras valem mais', wheel: 0, slide: 0, feet: 0, bonus: 1.25 },
  leve: { name: 'leve', text: 'um toque no volante, e quem freia é você', wheel: 0.25, slide: 0.08, feet: 0, bonus: 1.1 },
  completa: { name: 'completa', text: 'segura as curvas e freia antes das fechadas', wheel: 0.6, slide: 0.2, feet: 1, bonus: 1 },
};

export class Ajuda {
  constructor(track, kind = VEICULOS.carro) {
    this.track = track;
    /** velocidade segura em cada metro para quem ainda está pegando o jeito. */
    this.safe = speedProfile(track, 0.5, kind);
    this.p = {};
  }

  /** devolve o volante final. `user` = o que a pessoa pediu (-1 direita, 1 esquerda). */
  steer(car, user, amount) {
    if (amount <= 0 || car.speed < 3) return user;
    const { track } = this;
    const look = 7 + 0.42 * car.speed;
    const i = clamp(Math.round(car.s + look), 0, track.n - 1);
    // mira na pista à frente mantendo a faixa em que o carro já está
    const edge = Math.max(track.hw[i] - 1.7, 1);
    const d = clamp(car.d, -edge, edge) * 0.92;
    track.toWorld(i, d, this.p);
    const dx = this.p.x - car.x;
    const dz = this.p.z - car.z;
    const alpha = wrapAngle(Math.atan2(dx, dz) - car.yaw);
    if (Math.abs(alpha) > 1.4) return user;
    const { spec } = car;
    const delta = Math.atan2(2 * (spec.front + spec.rear) * Math.sin(alpha), Math.max(4, Math.hypot(dx, dz)));
    const maxSteer = lockAt(spec, car.speed);
    // compara o giro que a curva pede com o que o carro está fazendo: segura quando ele escapa de frente
    const need = (2 * Math.sin(alpha) * car.speed) / Math.max(4, Math.hypot(dx, dz));
    const road = clamp(delta / maxSteer + clamp(need - car.yawRate, -0.5, 0.5) * 0.9, -0.95, 0.95);
    // quanto mais a pessoa vira, menos a ajuda interfere
    const room = 1 - 0.72 * smooth(0.12, 0.85, Math.abs(user));
    return clamp(user + road * amount * room, -1, 1);
  }

  /** alivia o acelerador (e freia um pouco) quando a curva vem forte demais para a velocidade. */
  pedals(car, gas, brake, amount) {
    if (amount <= 0 || brake > 0.05) return { gas, brake };
    const { n } = this.track;
    const goal = this.safe[clamp(Math.round(car.s + car.speed * 0.2), 0, n - 1)] * lerp(1.45, 1.12, amount);
    const over = car.speed - goal;
    return { gas: gas * (1 - smooth(-1.5, 2.5, over)), brake: clamp((over - 2.5) * 0.12, 0, 0.75) * amount };
  }
}
