/**
 * física dos veículos: suspensão em cada roda, pneu que escorrega, freio de mão, saltos, batidas
 * e, na moto, o equilíbrio e o tombo. os números de cada um estão em veiculos.js.
 * tudo em metros, segundos e newtons. a mesma física vale para o jogador e para os rivais.
 *
 * convenções: frente = (sen yaw, cos yaw) em (x, z). yaw cresce para a esquerda; inclinação positiva deita para a direita.
 */
import { clamp, damp, lerp, smooth } from './util.js';
import { VEICULOS } from './veiculos.js';

export const G = 9.81;
/** quanto as rodas viram com o volante no fim do curso, nesta velocidade. */
export const lockAt = (S, speed) => lerp(S.lock[0], S.lock[1], smooth(4, 46, speed));

/**
 * o quanto a física ajuda quem pilota, conforme a assistência escolhida. os rivais usam sempre a completa.
 * `counter` = volante que vira sozinho contra a derrapagem; `hold` = força que segura o giro pedido pelo volante, e `loose` a mesma
 * com o freio de mão puxado; `align` = moto apontada para onde está indo; `catch` = endireita quem já ia rodar;
 * `nose` = barranco que vira a frente de volta para a pista; `care` = cuida para a moto não cair nas manobras.
 */
export const AJUDAS = {
  completa: { counter: 0.62, hold: 2.7, loose: 0.5, align: 1, catch: 9, nose: 5.5, care: 1 },
  leve: { counter: 0.46, hold: 2.1, loose: 0.4, align: 0.75, catch: 6, nose: 4, care: 0.5 },
  desligada: { counter: 0.3, hold: 2, loose: 0.35, align: 0.8, catch: 4, nose: 2.5, care: 0 },
};

/**
 * manobra de equilíbrio, em radianos: de onde o medidor assume, onde fica equilibrado e de onde já não volta. a moto anda só na
 * roda de trás (`lift`); a caminhonete, só nas duas rodas de um lado (`tilt`).
 */
export const EMPINA = { easy: 0.7, even: 0.92, over: 1.16 };
export const BORDA = { easy: 0.42, even: 0.6, over: 0.8 };
/**
 * a agulha do medidor vai de -1 (cai de volta no chão) a 1 (passa do ponto). segurar o botão empurra para cima, soltar deixa descer,
 * e ela foge do meio cada vez mais depressa. `zone` = a faixa do meio, que rende mais.
 */
export const AGULHA = { push: 4.3, drag: 1.15, zone: 0.36 };
/** quanto cada nível do turbo soma de força com ele cheio. */
export const TURBO = [0, 0.07, 0.13, 0.19];
/** o nitro em cada nível: segundos com o tanque cheio, quanto empurra a mais e quantos m/s passa da final. */
export const NITRO = [null, { time: 2.1, push: 0.42, top: 4 }, { time: 2.8, push: 0.52, top: 5.5 }, { time: 3.6, push: 0.62, top: 7 }];
/** segundos para o tanque encher sozinho. manobra enche bem mais rápido. */
const REFILL = 48;

/** força lateral do pneu em terra solta: pico perto de 18 graus e queda suave depois. */
const grip = (a) => Math.sin(1.36 * Math.atan(7.6 * a));

/** soma um valor das rodas do mesmo eixo. */
const sum = (axle, of) => {
  let v = 0;
  for (const w of axle) v += of(w);
  return v;
};
const loadOf = (w) => w.load;
const gripOf = (w) => w.surf.grip;
const groundOf = (w) => w.ground;

export class Car {
  constructor(track, id, kind = VEICULOS.carro) {
    this.track = track;
    this.id = id;
    this.kind = kind;
    this.spec = kind.spec;
    this.body = kind.body;
    this.help = AJUDAS.completa;
    /** o quanto a agulha do medidor é arisca, conforme a dificuldade. */
    this.nerve = 1;
    this.input = { steer: 0, throttle: 0, brake: 0, hand: false, trick: false, nitro: false };
    const S = this.spec;
    /** nitro no tanque, de 0 a 1. só existe em quem comprou. */
    this.tank = S.nitro ? 1 : 0;
    /** esquerda e direita da frente, esquerda e direita de trás; na moto, só frente e trás. */
    const spots = S.half ? [[1, 1], [-1, 1], [1, 0], [-1, 0]] : [[0, 1], [0, 0]];
    /** quanto a mola afunda com o veículo parado. */
    this.rest = (S.mass * G) / (spots.length * S.spring);
    this.wheels = spots.map(([side, front]) => ({
      lx: side * S.half,
      lz: front ? S.front : -S.rear,
      front: !!front, side,
      comp: this.rest, load: 0, x: 0, y: 0, z: 0, ground: 0, slide: 0, spin: 0, angle: 0,
      surf: { grip: 1, drag: 0, off: 0, kind: 'pista', sink: 0 },
    }));
    this.axles = [this.wheels.filter((w) => w.front), this.wheels.filter((w) => !w.front)];
    this.pj = { i: 0, s: 0, d: 0, over: 0 };
    this.place(track.startS, 0, 0);
  }

  place(s, d, speed) {
    const S = this.spec;
    const p = this.track.toWorld(s, d, {});
    this.x = p.x;
    this.z = p.z;
    this.yaw = p.th;
    this.y = this.track.roadAt(s, d, p.x, p.z);
    this.vx = Math.sin(p.th) * speed;
    this.vz = Math.cos(p.th) * speed;
    this.vy = 0;
    this.yawRate = 0;
    this.pitch = 0;
    this.roll = 0;
    this.pitchRate = 0;
    this.rollRate = 0;
    this.steer = 0;
    this.hint = s;
    this.s = s;
    this.d = d;
    this.gear = 1;
    while (this.gear < S.gears.length && speed > S.gears[this.gear - 1] * 0.9) this.gear++;
    this.shift = 0;
    this.rpm = S.idle;
    this.speed = speed;
    this.side = 0;
    this.airTime = 0;
    this.contact = 1;
    this.impact = 0;
    this.landing = 0;
    this.throttle = 0;
    this.boost = 0;
    this.gLong = 0;
    this.gLat = 0;
    this.slip = 0;
    this.bank = 0;
    /** segundos que a moto ainda fica no chão depois de um tombo. */
    this.fallen = 0;
    /** manobras da moto: quanto a frente está levantada, o quanto a do ar está aberta (0 a 1) e para que lado. */
    this.lift = 0;
    this.trick = 0;
    this.twist = 0;
    /** a caminhonete em duas rodas: quanto está de lado e para que lado deitou. */
    this.tilt = 0;
    this.tiltSide = 1;
    /** o medidor de equilíbrio enquanto a manobra dura: { x, v, t }. */
    this.needle = null;
    /** o quanto o nitro está queimando, de 0 a 1. */
    this.burn = 0;
    /** segundos que faltam para pousar, e em quantos passos refaz essa conta. só vale durante uma manobra. */
    this.eta = 0;
    this.look = 0;
    /** caiu sozinha, por exagerar na manobra. */
    this.oops = false;
    for (const w of this.wheels) {
      w.comp = this.rest;
      w.slide = 0;
      w.spin = speed / S.wheel;
    }
    this.updateWheels();
    for (const w of this.wheels) w.y = w.ground;
  }

  updateWheels() {
    const { track } = this;
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    for (const w of this.wheels) {
      w.x = this.x + fx * w.lz + fz * w.lx;
      w.z = this.z + fz * w.lz - fx * w.lx;
      track.project(w.x, w.z, this.hint + w.lz, this.pj);
      const p = this.pj;
      track.surfaceAt(p.s, p.d, w.x, w.z, w.surf);
      const onRoad = Math.abs(p.d) < 14 && p.over === 0;
      w.ground = (onRoad ? track.roadAt(p.s, p.d, w.x, w.z, true) : track.terrainAt(w.x, w.z)) - w.surf.sink;
    }
  }

  step(dt) {
    if (this.fallen > 0) {
      this.tumble(dt);
      return;
    }
    const { track, input, wheels, axles, rest } = this;
    const S = this.spec;
    const H = this.help;
    const [front, rear] = axles;
    const pair = front.length;
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    const u = this.vx * sin + this.vz * cos;
    const v = -this.vx * cos + this.vz * sin;
    const speed = Math.hypot(u, v);

    this.updateWheels();

    // suspensão
    let sumN = 0;
    let tp = 0;
    let tr = 0;
    let contacts = 0;
    for (const w of wheels) {
      const attach = this.y - w.lz * Math.sin(this.pitch) + w.lx * Math.sin(this.roll);
      const comp = w.ground - attach + rest;
      const rate = clamp((comp - w.comp) / dt, -6, 6);
      w.comp = comp;
      let n = 0;
      if (comp > 0) {
        n = S.spring * comp + (rate > 0 ? S.bump : S.rebound) * rate;
        if (comp > S.stop) n += (comp - S.stop) * S.spring * 5;
        n = clamp(n, 0, S.load);
      }
      if (n > 0) contacts++;
      w.load = n;
      w.y = Math.max(w.ground, attach - S.droop);
      sumN += n;
      tp -= n * w.lz;
      tr += n * w.lx;
    }
    this.contact = contacts / wheels.length;

    // direção: o volante fecha com a velocidade e ajuda a contraesterçar quando a traseira sai.
    const poised = Math.max(this.lift, this.tilt);
    const want = clamp(input.steer, -1, 1) * lockAt(S, speed) * (poised > 0 ? 1 - 0.5 * smooth(0.1, 0.5, poised) : 1);
    this.steer = damp(this.steer, want, Math.abs(want) > Math.abs(this.steer) ? 11 : 15, dt);
    const drift = u > 3 ? Math.atan2(-v, u) : 0;
    const assist = clamp(drift * H.counter, -0.42, 0.42) * smooth(4, 12, u);
    const delta = clamp(this.steer + assist, -0.68, 0.68);
    this.wheelSteer = delta;

    // motor e câmbio
    this.throttle = damp(this.throttle, input.throttle, 14, dt);
    const reversing = input.brake > 0.1 && input.throttle < 0.1 && u < 1.2;
    let drive = 0;
    let thrust = 0;
    if (S.nitro) this.nitro(dt, !reversing);
    if (this.shift > 0) this.shift -= dt;
    if (reversing) {
      drive = -input.brake * S.back * smooth(-9, -6, u);
      this.gear = 0;
      this.rpm = damp(this.rpm, 1500 + Math.abs(u) * 420, 8, dt);
    } else {
      if (this.gear === 0) this.gear = 1;
      const wheelSpeed = Math.max(Math.abs(u), 1.5) * (1 + 0.16 * this.throttle * smooth(24, 0, u));
      const { redline } = S;
      const rpm = (wheelSpeed / S.gears[this.gear - 1]) * redline;
      if (this.shift <= 0 && this.contact > 0.2) {
        if (rpm > redline * 0.965 && this.gear < S.gears.length) {
          this.gear++;
          this.shift = S.shift;
          this.shifted = 1;
        } else if (this.gear > 1 && rpm < redline * (this.gear > 2 ? 0.55 : 0.5)) {
          this.gear--;
          this.shift = 0.09;
          this.shifted = -1;
        }
      }
      const free = this.contact < 0.2 ? redline * (0.55 + 0.45 * this.throttle) : 0;
      this.rpm = damp(this.rpm, clamp(Math.max(rpm, free, S.idle + this.throttle * 1500), S.idle * 0.8, redline), 16, dt);
      const more = S.turbo ? 1 + TURBO[S.turbo] * this.boost : 1;
      let { top } = S;
      if (this.burn > 0) {
        // o nitro empurra o veículo inteiro, sem passar pelo pneu: senão ele só faria a roda patinar
        const N = NITRO[S.nitro];
        thrust = Math.min(S.force, S.power / Math.max(u, 4)) * N.push * this.burn * (1 - smooth(top + N.top - 1, top + N.top + 1.5, u));
        top += N.top * this.burn;
      }
      const pull = Math.min(S.force * more, (S.power * more) / Math.max(u, 4)) * (this.shift > 0 ? 0.35 : 1);
      const limit = 1 - smooth(top, top + 2.5, u);
      drive = this.throttle * pull * limit;
      if (this.throttle < 0.05) drive -= S.coast * smooth(1, 6, u);
    }
    this.boost = damp(this.boost, this.throttle * smooth(2600, 5200, this.rpm), this.throttle > 0.4 ? 2.6 : 7, dt);

    // pneus, por eixo
    const nf = sum(front, loadOf);
    const nr = sum(rear, loadOf);
    const mf = (sum(front, gripOf) / pair) * S.tyre;
    const mr = (sum(rear, gripOf) / pair) * S.tyre;
    const cd = Math.cos(delta);
    const sd = Math.sin(delta);
    const vf = v - this.yawRate * S.front;
    const vr = v + this.yawRate * S.rear;
    const longF = u * cd - vf * sd;
    const latF = vf * cd + u * sd;
    const af = Math.atan2(latF, Math.max(Math.abs(longF), 2.4));
    const ar = Math.atan2(vr, Math.max(Math.abs(u), 2.4));
    const capF = mf * Math.min(nf, S.axle);
    const capR = mr * Math.min(nr, S.axle);
    const stop = clamp(u / 1.2, -1, 1);
    const brake = reversing ? 0 : input.brake * S.mass * G * S.brake * stop;
    let xf = clamp(drive * S.drive[0] - brake * S.brakes[0], -capF * S.bite, capF * S.hook);
    let xr = clamp(drive * S.drive[1] - brake * S.brakes[1], -capR * S.bite, capR * S.hook);
    let latR = capR * Math.sqrt(Math.max(0.06, 1 - (0.8 * xr / Math.max(capR, 1)) ** 2));
    const latFcap = capF * Math.sqrt(Math.max(0.12, 1 - (0.72 * xf / Math.max(capF, 1)) ** 2));
    if (input.hand) {
      xr = -capR * 0.55 * stop;
      latR = capR * 0.36;
      xf *= 0.6;
    }
    // pneu de moto deitado já puxa para dentro da curva, sem precisar escorregar
    const camber = S.lean ? (this.roll * S.camber) / Math.max(mf, 0.3) : 0;
    const yf = -latFcap * grip(af - camber);
    const yr = -latR * grip(ar - camber);
    const spinF = Math.max(0, Math.abs(drive * S.drive[0]) - capF * 0.95) / S.slip;
    const spinR = Math.max(0, Math.abs(drive * S.drive[1]) - capR * 0.95) / S.slip;

    let fLong = xf * cd + yf * sd + xr + thrust;
    let fSide = -xf * sd + yf * cd + yr;
    let torque = -S.front * (yf * cd - xf * sd) + S.rear * yr;

    // resistência do piso fofo e do ar
    let soft = 0;
    for (const w of wheels) soft += w.surf.drag * w.load;
    const roll = soft * S.soft * smooth(0, 1.5, speed) * (1 + speed * 0.012);
    if (speed > 0.05) {
      fLong -= (u / speed) * roll;
      fSide -= (v / speed) * roll * 0.6;
    }
    fLong -= S.drag * u * Math.abs(u);
    fSide -= S.drag * 2.2 * v * Math.abs(v);

    // ladeira
    const slopeF = (sum(front, groundOf) - sum(rear, groundOf)) / (pair * (S.front + S.rear));
    const slopeR = pair > 1 ? ((wheels[1].ground + wheels[3].ground) - (wheels[0].ground + wheels[2].ground)) / (4 * S.half)
      : track.bank[clamp(Math.round(this.s), 0, track.n - 1)] * Math.cos(this.headingError());
    const hold = S.mass * G * this.contact;
    const hill = clamp(slopeF, -0.7, 0.7);
    const side = clamp(slopeR, -0.7, 0.7);
    fLong -= hold * hill / Math.sqrt(1 + hill * hill);
    fSide -= hold * side / Math.sqrt(1 + side * side) * 0.85;

    // ajuda de direção: aproxima o giro do carro do que o volante pede.
    if (u > 3) {
      const cap = (mf * G * 1.2) / Math.max(u, 5);
      let target = clamp((u * Math.tan(this.steer)) / (S.front + S.rear), -cap, cap);
      if (S.lean) {
        // moto só faz a curva que a inclinação dela aguenta: primeiro deita, depois vira
        const room = Math.min(G * Math.tan(Math.min(Math.abs(this.roll) + 0.3, 1.2)), mf * G) / Math.max(u, 5);
        target = clamp(target, -room, room);
        // e o piloto mantém a moto apontada para onde ela está indo, a não ser que trave a roda de trás
        torque += drift * S.align * H.align * (input.hand ? 0.12 : 1) * this.contact * smooth(3, 11, u) * S.inertiaYaw;
      }
      const help = (input.hand ? H.loose : H.hold) * this.contact * smooth(3, 11, u);
      torque += (target - this.yawRate) * help * S.inertiaYaw;
      const over = Math.abs(drift) - 0.6;
      if (over > 0 && !input.hand) {
        const back = Math.sign(drift) * over * H.catch * this.contact;
        torque += (back - this.yawRate * 1.4) * S.inertiaYaw;
      }
    }

    // barranco de neve, barro ou areia na beira: devolve o carro para a pista sem parar ele de vez
    const edge = Math.abs(this.d) - track.hw[clamp(Math.round(this.s), 0, track.n - 1)] + 0.45;
    if (edge > 0 && edge < 7 && this.contact > 0) {
      const i = clamp(Math.round(this.s), 0, track.n - 1);
      const o = Math.sign(this.d);
      // direção para fora da pista neste ponto
      const ox = -track.tz[i] * o;
      const oz = track.tx[i] * o;
      const firm = track.map.barranco * (1 - track.mirror(this.x, this.z)) * this.contact;
      const going = Math.max(0, this.vx * ox + this.vz * oz);
      const push = firm * (Math.min(edge, 1.6) * 0.8 + going * 0.34 * Math.min(edge, 1));
      this.vx -= ox * push * dt;
      this.vz -= oz * push * dt;
      this.bank = Math.min(1, going * 0.25) * Math.min(1, edge);
      if (u > 5) {
        // a frente é empurrada para dentro, como quando o bico encosta no monte de neve
        const turn = clamp(-this.headingError() * o, -0.6, 0.6) * o;
        torque += (turn * H.nose - this.yawRate * 0.5) * Math.min(edge, 1) * firm * 0.2 * S.inertiaYaw;
      }
    } else {
      this.bank = 0;
    }

    // integra o movimento
    const ax = (fLong * sin - fSide * cos) / S.mass;
    const az = (fLong * cos + fSide * sin) / S.mass;
    this.vx += ax * dt;
    this.vz += az * dt;
    this.yawRate += (torque / S.inertiaYaw) * dt;
    this.yawRate *= 1 - (this.contact > 0 ? 0.6 : 0.15) * dt;
    if (speed < 0.6 && input.throttle < 0.05 && input.brake < 0.05) {
      this.vx *= 1 - 5 * dt;
      this.vz *= 1 - 5 * dt;
      this.yawRate *= 1 - 6 * dt;
    }
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.yaw += this.yawRate * dt;

    const vyBefore = this.vy;
    this.vy += (sumN / S.mass - G) * dt;
    tp -= fLong * S.cg * S.lift;
    this.pitchRate += (tp / S.inertiaPitch) * dt;
    const calm = this.contact > 0 ? 2.2 : 0.7;
    this.pitchRate *= 1 - calm * dt;
    if (S.lean) {
      this.balance(dt, u, mf);
    } else {
      tr -= fSide * S.cg * 0.85;
      this.rollRate += (tr / S.inertiaRoll) * dt;
      this.rollRate *= 1 - calm * dt;
      if (this.contact === 0 && this.airTime > 0.5) {
        // voo comprido: o ar endireita, e ele cai com as quatro rodas seguindo a curva do salto
        const firm = smooth(0.5, 0.9, this.airTime);
        const nose = clamp(-Math.atan2(this.vy, Math.max(u, 5)) * 0.6, -0.3, 0.3);
        this.pitchRate += ((nose - this.pitch) * 9 - this.pitchRate * 3.4) * firm * dt;
        this.rollRate -= (this.roll * 6 + this.rollRate * 2.5) * firm * dt;
      }
    }
    this.y += this.vy * dt;
    this.pitch = clamp(this.pitch + this.pitchRate * dt, -0.6, 0.6);
    const most = S.lean ? S.lean + 0.08 : 0.55;
    this.roll = clamp(this.roll + this.rollRate * dt, -most, most);

    // nunca atravessa o chão
    let deepest = 0;
    for (const w of wheels) deepest = Math.max(deepest, w.comp - S.deep);
    if (deepest > 0) {
      this.y += deepest;
      if (this.vy < 0) this.vy *= 0.35;
    }

    if (contacts === 0) {
      this.airTime += dt;
    } else {
      if (this.airTime > 0.16) this.landing = Math.min(1, Math.max(this.landing, -vyBefore / 7));
      this.airTime = 0;
    }

    if (S.lean && (input.trick || this.lift > 0 || this.trick > 0)) this.stunt(dt, u, H.care);
    else if (S.edge && (input.trick || this.tilt > 0)) this.edge(dt, u, H.care);

    // dados para som, partículas e câmera
    this.speed = u;
    this.side = v;
    this.slip = Math.abs(ar) * smooth(3, 10, speed);
    this.gLong = damp(this.gLong, fLong / S.mass / G, 9, dt);
    this.gLat = damp(this.gLat, fSide / S.mass / G, 9, dt);
    for (const w of wheels) {
      const slideLat = w.front ? Math.abs(latF) : Math.abs(vr);
      const wheelspin = (w.front ? spinF : spinR) * 6;
      const locked = !w.front && input.hand ? Math.abs(u) : 0;
      w.slide = w.load > 0 ? slideLat + wheelspin + locked * 0.5 : 0;
      w.spin = locked ? w.spin * (1 - 12 * dt) : damp(w.spin, u / S.wheel + wheelspin * 3, 20, dt);
      w.angle += w.spin * dt;
    }

    this.locate();
  }

  /** acha o ponto da pista em que o veículo está. */
  locate() {
    this.track.project(this.x, this.z, this.hint, this.pj);
    this.s = this.pj.s;
    this.d = this.pj.d;
    this.hint = this.pj.s;
  }

  /** moto: quem segura o equilíbrio é o piloto, que deita para dentro da curva e nivela a moto no ar. */
  balance(dt, u, grip) {
    const S = this.spec;
    const most = grip * G * 1.15;
    const asked = clamp((u * u * Math.tan(this.steer)) / (S.front + S.rear), -most, most);
    const pulled = asked * 0.7 - this.gLat * G * 0.3;
    const goal = this.contact > 0 ? clamp(-Math.atan(pulled / G), -S.lean, S.lean) * smooth(1.2, 6, u) : this.roll * 0.45;
    this.rollRate += ((goal - this.roll) * 110 - this.rollRate * 18.5) * dt;
    if (this.contact === 0) {
      const nose = clamp(-Math.atan2(this.vy, Math.max(u, 5)) * 0.75, -0.35, 0.4);
      this.pitchRate += ((nose - this.pitch) * 11 - this.pitchRate * 3) * dt;
    }
  }

  /** segundos até as rodas encostarem de novo. segue o voo olhando o chão que vem pela frente, porque os saltos caem em descida. */
  airLeft() {
    const { track, rest } = this;
    const pace = Math.hypot(this.vx, this.vz);
    let was = 1;
    // perto a conta é fina; longe, no voo da mega rampa, basta de décimo em décimo
    for (let t = 0.05, step = 0.05; t < 4.5; t += step) {
      const ground = track.heightAt(this.x + this.vx * t, this.z + this.vz * t, this.hint + pace * t);
      const h = this.y + this.vy * t - 0.5 * G * t * t - rest - ground;
      if (h <= 0) return t - (step * -h) / Math.max(was - h, 1e-3);
      was = h;
      step = t < 1.2 ? 0.05 : 0.1;
    }
    return 4.5;
  }

  /**
   * botão de manobra da moto. no chão empina: sobe rápido, depois devagar até o ponto de equilíbrio, e passando dele vira.
   * no ar joga a moto de lado, se a pessoa estiver virando, ou solta as mãos. tem de voltar antes de pousar.
   * `care` = 1 não deixa cair, 0 é por conta de quem pilota.
   */
  stunt(dt, u, care) {
    const { input } = this;
    const flying = this.contact === 0 && this.airTime > 0.1;
    const { easy, even, over } = EMPINA;
    // refaz a conta do pouso a cada poucos passos e, entre uma e outra, só desconta o tempo
    this.eta = flying ? this.eta - dt : 0;
    if (!flying) this.look = 0;
    else if (--this.look <= 0) {
      this.look = 8;
      this.eta = this.airLeft();
    }
    const steady = !flying && this.contact > 0 && u > 4 && input.brake < 0.05;
    if (this.needle && steady) {
      this.sway(dt, input.trick, care);
      this.lift = this.needle ? even + this.needle.x * (this.needle.x > 0 ? over - even : even - easy + 0.04) : easy - 0.06;
    } else {
      this.needle = null;
      if (input.trick && steady && this.lift < easy) {
        this.lift += lerp(2.7, 1.1, smooth(0.22, easy, this.lift)) * dt;
        if (this.lift >= easy) this.poise();
      } else if (this.lift > 0) {
        const drop = input.brake > 0.05 || u < 3 ? 4.5 : flying ? 1.6 : 0.9 + Math.max(0, even - this.lift) * 2.6;
        this.lift = Math.max(0, this.lift - drop * dt);
      }
    }

    const open = input.trick && flying && (care < 1 || this.eta > 0.2);
    if (open && this.trick < 0.05) this.twist = Math.abs(input.steer) > 0.22 ? Math.sign(input.steer) : 0;
    this.trick = damp(this.trick, open ? 1 : 0, open ? 10 : 13, dt);
    if (!open && this.trick < 0.03) this.trick = this.look = 0;

    // passou do ponto empinando, ou pousou com a moto atravessada ou sem as mãos no guidão
    if (care < 1 && (this.lift >= over || (this.contact > 0 && this.trick > (care > 0 ? 0.65 : 0.5)))) {
      this.oops = this.drop(Math.cos(this.yaw), -Math.sin(this.yaw));
    }
  }

  /**
   * a agulha do medidor de equilíbrio, igual para a moto e para a caminhonete. com a assistência completa ela é mais mansa e,
   * se passar do ponto, a manobra só acaba.
   */
  sway(dt, press, care) {
    const { push, drag } = AGULHA;
    const n = this.needle;
    n.t += dt;
    const nerve = this.nerve * (care >= 1 ? 0.62 : care > 0 ? 0.85 : 1);
    const flee = (0.9 + 0.3 * Math.min(n.t, 14)) * nerve;
    const wind = (Math.sin(n.t * 2.3 + n.phase) + 0.7 * Math.sin(n.t * 5.3 + n.phase * 1.7)) * (0.5 + 0.1 * Math.min(n.t, 12)) * nerve;
    n.v += (flee * n.x + (press ? push : -push) + wind - drag * n.v - (care >= 1 ? 1.4 * n.x : 0)) * dt;
    n.x += n.v * dt;
    if (n.x <= -1 || (n.x >= 1 && care >= 1)) this.needle = null;
    else n.x = Math.min(n.x, 1);
  }

  /** começa a se equilibrar. cada tentativa balança de um jeito. */
  poise() {
    this.tries = (this.tries ?? 0) + 1;
    this.needle = { x: -0.8, v: 1.1, t: 0, phase: this.tries * 1.9 };
  }

  /** o botão de manobra da caminhonete: virando, ela sobe e anda só nas duas rodas de um lado. */
  edge(dt, u, care) {
    const { input } = this;
    const { easy, even, over } = BORDA;
    const steady = this.contact > 0.4 && u > 8 && input.brake < 0.05 && !input.hand;
    if (this.needle && steady) {
      this.sway(dt, input.trick, care);
      this.tilt = this.needle ? even + this.needle.x * (this.needle.x > 0 ? over - even : even - easy + 0.03) : easy - 0.05;
    } else {
      this.needle = null;
      if (input.trick && steady && this.tilt < easy && (this.tilt > 0 || Math.abs(input.steer) > 0.2)) {
        if (this.tilt === 0) this.tiltSide = Math.sign(input.steer);
        this.tilt += lerp(1.9, 0.8, this.tilt / easy) * dt;
        if (this.tilt >= easy) this.poise();
      } else if (this.tilt > 0) {
        this.tilt = Math.max(0, this.tilt - (steady ? 1.1 : 2.6) * dt);
        // as rodas que estavam no ar batem no chão
        if (this.tilt === 0) this.landing = Math.max(this.landing, 0.45);
      }
    }
    if (care < 1 && this.tilt >= over) this.oops = this.drop(Math.cos(this.yaw) * -this.tiltSide, -Math.sin(this.yaw) * -this.tiltSide);
  }

  /** queima o nitro enquanto o botão estiver apertado, com o pé no acelerador. */
  nitro(dt, ahead) {
    const on = this.input.nitro && ahead && this.tank > 0 && this.throttle > 0.4 && this.contact > 0;
    this.burn = damp(this.burn, on ? 1 : 0, on ? 9 : 5, dt);
    if (this.burn < 0.01) this.burn = 0;
    if (on) this.tank = Math.max(0, this.tank - dt / NITRO[this.spec.nitro].time);
    else this.fill(dt / REFILL);
  }

  /** põe nitro no tanque. */
  fill(part) {
    if (this.spec.nitro) this.tank = Math.min(1, this.tank + part);
  }

  /** o veículo cai para o lado de onde veio a pancada e desliza deitado. */
  drop(nx, nz, time = 1.35) {
    if (this.fallen > 0) return false;
    this.fallen = time;
    const right = -nx * Math.cos(this.yaw) + nz * Math.sin(this.yaw);
    this.fallSide = Math.abs(right) > 0.25 ? Math.sign(right) : this.roll < 0 ? -1 : 1;
    this.vy = Math.max(this.vy, 1.4);
    this.shift = 0;
    this.gear = 1;
    this.lift = 0;
    this.tilt = 0;
    this.trick = 0;
    this.needle = null;
    this.burn = 0;
    return true;
  }

  tumble(dt) {
    const { wheels, axles } = this;
    this.fallen = Math.max(0, this.fallen - dt);
    const v = Math.hypot(this.vx, this.vz);
    const keep = v > 0 ? Math.max(0, v - 8.5 * dt) / v : 0;
    this.vx *= keep;
    this.vz *= keep;
    this.yawRate = clamp(this.yawRate, -2.6, 2.6) * (1 - 2.2 * dt);
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.yaw += this.yawRate * dt;
    this.updateWheels();
    const f = sum(axles[0], groundOf) / axles[0].length;
    const r = sum(axles[1], groundOf) / axles[1].length;
    // veículo largo deitado descansa na lateral, com o meio dele longe do chão
    const ground = (f + r) / 2 + Math.abs(Math.sin(this.roll)) * this.spec.half * 1.15;
    this.vy -= G * dt;
    this.y += this.vy * dt;
    if (this.y < ground) {
      this.y = ground;
      this.vy = this.vy < -1 ? this.vy * -0.22 : 0;
    }
    this.pitch = damp(this.pitch, Math.atan2(r - f, this.spec.front + this.spec.rear), 9, dt);
    this.roll = damp(this.roll, this.fallSide * 1.34, 7.5, dt);
    this.rollRate = 0;
    this.pitchRate = 0;
    this.throttle = damp(this.throttle, 0, 9, dt);
    this.boost = 0;
    this.rpm = damp(this.rpm, this.spec.idle, 3, dt);
    this.steer = damp(this.steer, 0, 5, dt);
    this.wheelSteer = this.steer;
    this.speed = this.vx * Math.sin(this.yaw) + this.vz * Math.cos(this.yaw);
    this.side = -this.vx * Math.cos(this.yaw) + this.vz * Math.sin(this.yaw);
    this.gLong = damp(this.gLong, 0, 6, dt);
    this.gLat = damp(this.gLat, 0, 6, dt);
    this.contact = 1;
    this.airTime = 0;
    for (const w of wheels) {
      w.y = Math.max(w.ground, this.y);
      w.load = 0;
      w.slide = v * 0.6;
      w.spin *= 1 - 1.6 * dt;
      w.angle += w.spin * dt;
    }
    this.locate();
  }

  /** ângulo entre o carro e a direção da pista. */
  headingError() {
    const i = clamp(Math.round(this.s), 0, this.track.n - 1);
    let a = this.yaw - this.track.th[i];
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }
}

/** pontos mais próximos entre dois segmentos no plano. */
function closest(p1x, p1z, q1x, q1z, p2x, p2z, q2x, q2z, out) {
  const d1x = q1x - p1x;
  const d1z = q1z - p1z;
  const d2x = q2x - p2x;
  const d2z = q2z - p2z;
  const rx = p1x - p2x;
  const rz = p1z - p2z;
  const a = d1x * d1x + d1z * d1z;
  const e = d2x * d2x + d2z * d2z;
  const f = d2x * rx + d2z * rz;
  let s = 0;
  let t = 0;
  if (e < 1e-6) {
    s = clamp(-(d1x * rx + d1z * rz) / a, 0, 1);
  } else {
    const c = d1x * rx + d1z * rz;
    const b = d1x * d2x + d1z * d2z;
    const den = a * e - b * b;
    s = den > 1e-6 ? clamp((b * f - c * e) / den, 0, 1) : 0.5;
    t = (b * s + f) / e;
    if (t < 0) {
      t = 0;
      s = clamp(-c / a, 0, 1);
    } else if (t > 1) {
      t = 1;
      s = clamp((b - c) / a, 0, 1);
    }
  }
  out.ax = p1x + d1x * s;
  out.az = p1z + d1z * s;
  out.bx = p2x + d2x * t;
  out.bz = p2z + d2z * t;
  return out;
}

const cp = {};

function impulse(car, nx, nz, cx, cz, bounce, rough) {
  const { mass, inertiaYaw } = car.spec;
  const rx = cx - car.x;
  const rz = cz - car.z;
  const vx = car.vx + car.yawRate * rz;
  const vz = car.vz - car.yawRate * rx;
  const vn = vx * nx + vz * nz;
  if (vn >= 0) return 0;
  const rn = rz * nx - rx * nz;
  const j = (-(1 + bounce) * vn) / (1 / mass + (rn * rn) / inertiaYaw);
  car.vx += (j * nx) / mass;
  car.vz += (j * nz) / mass;
  car.yawRate += (rn * j) / inertiaYaw;
  const tx = -nz;
  const tz = nx;
  const vt = vx * tx + vz * tz;
  const jt = clamp(-vt * mass * 0.4, -rough * j, rough * j);
  car.vx += (jt * tx) / mass;
  car.vz += (jt * tz) / mass;
  car.yawRate += ((rz * tx - rx * tz) * jt) / inertiaYaw;
  car.yawRate = clamp(car.yawRate, -3.2, 3.2);
  return -vn;
}

/** bate em algo parado (tronco, pedra, árvore). devolve a força do impacto em m/s. */
export function hitShape(car, sh) {
  car.gap = 9;
  if (sh.off || car.y > sh.y) return 0;
  const { body } = car;
  const reach = body.half + body.r + sh.r;
  const mx = (sh.ax + sh.bx) * 0.5;
  const mz = (sh.az + sh.bz) * 0.5;
  const big = reach + Math.hypot(sh.bx - sh.ax, sh.bz - sh.az) * 0.5;
  if (Math.abs(car.x - mx) > big || Math.abs(car.z - mz) > big) return 0;
  const fx = Math.sin(car.yaw) * body.half;
  const fz = Math.cos(car.yaw) * body.half;
  closest(car.x - fx, car.z - fz, car.x + fx, car.z + fz, sh.ax, sh.az, sh.bx, sh.bz, cp);
  let nx = cp.ax - cp.bx;
  let nz = cp.az - cp.bz;
  let dist = Math.hypot(nx, nz);
  const min = body.r + sh.r;
  /** folga entre o veículo e a coisa: passar raspando vale ponto. */
  car.gap = dist - min;
  if (dist >= min) return 0;
  if (dist < 1e-4) {
    nx = car.x - mx || 1e-3;
    nz = car.z - mz;
    dist = Math.hypot(nx, nz);
  }
  nx /= dist;
  nz /= dist;
  if (sh.soft) {
    // muda ou arbusto: quebra, tira um pouco da velocidade e o carro segue
    sh.off = true;
    const v = Math.hypot(car.vx, car.vz);
    car.vx *= 0.94;
    car.vz *= 0.94;
    car.hitX = sh.ax;
    car.hitZ = sh.az;
    return v * 0.12;
  }
  const push = Math.min(min - Math.min(dist, min), 0.5);
  car.x += nx * push;
  car.z += nz * push;
  const hit = impulse(car, nx, nz, cp.ax - nx * body.r, cp.az - nz * body.r, 0.22, 0.3);
  if (hit > 0) {
    car.impact = Math.max(car.impact, hit);
    car.hitX = cp.bx + nx * sh.r;
    car.hitZ = cp.bz + nz * sh.r;
  }
  return hit;
}

/** batida entre dois veículos: o mais pesado empurra, o mais leve é empurrado. `a.gap` fica com a folga entre eles. */
export function hitCars(a, b) {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  const { mass: ma, inertiaYaw: ia } = a.spec;
  const { mass: mb, inertiaYaw: ib } = b.spec;
  const touch = a.body.r + b.body.r;
  a.gap = 9;
  if (dx * dx + dz * dz > (a.body.half + b.body.half + touch) ** 2 + 1.4 || Math.abs(a.y - b.y) > 1.3) return 0;
  const ax = Math.sin(a.yaw) * a.body.half;
  const az = Math.cos(a.yaw) * a.body.half;
  const bx = Math.sin(b.yaw) * b.body.half;
  const bz = Math.cos(b.yaw) * b.body.half;
  closest(a.x - ax, a.z - az, a.x + ax, a.z + az, b.x - bx, b.z - bz, b.x + bx, b.z + bz, cp);
  let nx = cp.ax - cp.bx;
  let nz = cp.az - cp.bz;
  let dist = Math.hypot(nx, nz);
  a.gap = dist - touch;
  if (dist >= touch) return 0;
  if (dist < 1e-4) {
    nx = dx || 1;
    nz = dz;
    dist = Math.hypot(nx, nz);
  }
  nx /= dist;
  nz /= dist;
  const push = Math.min(touch - Math.min(dist, touch), 0.4);
  const share = mb / (ma + mb);
  a.x += nx * push * share;
  a.z += nz * push * share;
  b.x -= nx * push * (1 - share);
  b.z -= nz * push * (1 - share);
  const cx = (cp.ax + cp.bx) / 2;
  const cz = (cp.az + cp.bz) / 2;
  const va = [a.vx + a.yawRate * (cz - a.z), a.vz - a.yawRate * (cx - a.x)];
  const vb = [b.vx + b.yawRate * (cz - b.z), b.vz - b.yawRate * (cx - b.x)];
  const vn = (va[0] - vb[0]) * nx + (va[1] - vb[1]) * nz;
  if (vn >= 0) return 0;
  const ra = (cz - a.z) * nx - (cx - a.x) * nz;
  const rb = (cz - b.z) * nx - (cx - b.x) * nz;
  const inv = 1 / ma + 1 / mb + (ra * ra) / ia + (rb * rb) / ib;
  const j = (-1.3 * vn) / inv;
  a.vx += (j * nx) / ma;
  a.vz += (j * nz) / ma;
  b.vx -= (j * nx) / mb;
  b.vz -= (j * nz) / mb;
  a.yawRate += ((ra * j) / ia) * 0.6;
  b.yawRate -= ((rb * j) / ib) * 0.6;
  const hit = -vn;
  for (const c of [a, b]) {
    if (hit > c.impact) c.impact = hit;
    c.hitX = cx;
    c.hitZ = cz;
  }
  return hit;
}
