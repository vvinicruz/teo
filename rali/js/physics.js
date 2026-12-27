/**
 * física do carro de rali: suspensão nas 4 rodas, pneu que escorrega, freio de mão, saltos e batidas.
 * tudo em metros, segundos e newtons. a mesma física vale para o jogador e para os rivais.
 *
 * convenções: frente = (sen yaw, cos yaw) em (x, z). yaw cresce para a esquerda.
 */
import { clamp, damp, lerp, smooth } from './util.js';

export const G = 9.81;
export const SPEC = {
  mass: 1120,
  inertiaYaw: 1650,
  inertiaPitch: 1750,
  inertiaRoll: 620,
  front: 1.27,
  rear: 1.21,
  half: 0.77,
  cg: 0.46,
  wheel: 0.335,
  spring: 34000,
  bump: 3300,
  rebound: 3900,
  power: 205000,
  maxForce: 10200,
  drag: 1.12,
};
const STATIC = (SPEC.mass * G) / (4 * SPEC.spring);
/** velocidade (m/s) no limite de giro de cada marcha. */
const GEARS = [13.5, 21, 29.5, 38, 46.5, 56];
export const REDLINE = 7600;

/** força lateral do pneu em terra solta: pico perto de 18 graus e queda suave depois. */
const grip = (a) => Math.sin(1.36 * Math.atan(7.6 * a));

export class Car {
  constructor(track, id) {
    this.track = track;
    this.id = id;
    this.input = { steer: 0, throttle: 0, brake: 0, hand: false };
    this.wheels = [0, 1, 2, 3].map((i) => ({
      lx: (i % 2 === 0 ? 1 : -1) * SPEC.half,
      lz: i < 2 ? SPEC.front : -SPEC.rear,
      comp: STATIC, load: 0, x: 0, y: 0, z: 0, ground: 0, slide: 0, spin: 0, angle: 0,
      surf: { grip: 1, drag: 0, off: 0, kind: 'pista', sink: 0 },
    }));
    this.pj = { i: 0, s: 0, d: 0, over: 0 };
    this.place(track.startS, 0, 0);
  }

  place(s, d, speed) {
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
    while (this.gear < 6 && speed > GEARS[this.gear - 1] * 0.9) this.gear++;
    this.shift = 0;
    this.rpm = 1100;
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
    for (const w of this.wheels) {
      w.comp = STATIC;
      w.slide = 0;
      w.spin = speed / SPEC.wheel;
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
    const { track, input, wheels } = this;
    const S = SPEC;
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
      const comp = w.ground - attach + STATIC;
      const rate = clamp((comp - w.comp) / dt, -6, 6);
      w.comp = comp;
      let n = 0;
      if (comp > 0) {
        n = S.spring * comp + (rate > 0 ? S.bump : S.rebound) * rate;
        if (comp > 0.2) n += (comp - 0.2) * S.spring * 5;
        n = clamp(n, 0, 26000);
      }
      if (n > 0) contacts++;
      w.load = n;
      w.y = Math.max(w.ground, attach - 0.13);
      sumN += n;
      tp -= n * w.lz;
      tr += n * w.lx;
    }
    this.contact = contacts / 4;

    // direção: o volante fecha com a velocidade e ajuda a contraesterçar quando a traseira sai.
    const maxSteer = lerp(0.6, 0.15, smooth(4, 46, speed));
    const want = clamp(input.steer, -1, 1) * maxSteer;
    this.steer = damp(this.steer, want, Math.abs(want) > Math.abs(this.steer) ? 11 : 15, dt);
    const drift = u > 3 ? Math.atan2(-v, u) : 0;
    const assist = clamp(drift * 0.62, -0.42, 0.42) * smooth(4, 12, u);
    const delta = clamp(this.steer + assist, -0.68, 0.68);
    this.wheelSteer = delta;

    // motor e câmbio
    this.throttle = damp(this.throttle, input.throttle, 14, dt);
    const reversing = input.brake > 0.1 && input.throttle < 0.1 && u < 1.2;
    let drive = 0;
    if (this.shift > 0) this.shift -= dt;
    if (reversing) {
      drive = -input.brake * 5200 * smooth(-9, -6, u);
      this.gear = 0;
      this.rpm = damp(this.rpm, 1500 + Math.abs(u) * 420, 8, dt);
    } else {
      if (this.gear === 0) this.gear = 1;
      const wheelSpeed = Math.max(Math.abs(u), 1.5) * (1 + 0.16 * this.throttle * smooth(24, 0, u));
      const rpm = (wheelSpeed / GEARS[this.gear - 1]) * REDLINE;
      if (this.shift <= 0 && this.contact > 0.2) {
        if (rpm > REDLINE * 0.965 && this.gear < 6) {
          this.gear++;
          this.shift = 0.13;
          this.shifted = 1;
        } else if (this.gear > 1 && rpm < REDLINE * (this.gear > 2 ? 0.55 : 0.5)) {
          this.gear--;
          this.shift = 0.09;
          this.shifted = -1;
        }
      }
      const free = this.contact < 0.2 ? REDLINE * (0.55 + 0.45 * this.throttle) : 0;
      this.rpm = damp(this.rpm, clamp(Math.max(rpm, free, 1100 + this.throttle * 1500), 900, REDLINE), 16, dt);
      const pull = Math.min(S.maxForce, S.power / Math.max(u, 4)) * (this.shift > 0 ? 0.35 : 1);
      const limit = 1 - smooth(54, 56.5, u);
      drive = this.throttle * pull * limit;
      if (this.throttle < 0.05) drive -= 900 * smooth(1, 6, u);
    }
    this.boost = damp(this.boost, this.throttle * smooth(2600, 5200, this.rpm), this.throttle > 0.4 ? 2.6 : 7, dt);

    // pneus, por eixo
    const nf = wheels[0].load + wheels[1].load;
    const nr = wheels[2].load + wheels[3].load;
    const mf = (wheels[0].surf.grip + wheels[1].surf.grip) * 0.5;
    const mr = (wheels[2].surf.grip + wheels[3].surf.grip) * 0.5;
    const cd = Math.cos(delta);
    const sd = Math.sin(delta);
    const vf = v - this.yawRate * S.front;
    const vr = v + this.yawRate * S.rear;
    const longF = u * cd - vf * sd;
    const latF = vf * cd + u * sd;
    const af = Math.atan2(latF, Math.max(Math.abs(longF), 2.4));
    const ar = Math.atan2(vr, Math.max(Math.abs(u), 2.4));
    const capF = mf * Math.min(nf, 15000);
    const capR = mr * Math.min(nr, 15000);
    const stop = clamp(u / 1.2, -1, 1);
    const brake = reversing ? 0 : input.brake * S.mass * G * 1.05 * stop;
    let xf = clamp(drive * 0.44 - brake * 0.6, -capF, capF);
    let xr = clamp(drive * 0.56 - brake * 0.4, -capR, capR);
    let latR = capR * Math.sqrt(Math.max(0.06, 1 - (0.8 * xr / Math.max(capR, 1)) ** 2));
    const latFcap = capF * Math.sqrt(Math.max(0.12, 1 - (0.72 * xf / Math.max(capF, 1)) ** 2));
    if (input.hand) {
      xr = -capR * 0.55 * stop;
      latR = capR * 0.36;
      xf *= 0.6;
    }
    const yf = -latFcap * grip(af);
    const yr = -latR * grip(ar);
    const spinF = Math.max(0, Math.abs(drive * 0.44) - capF * 0.95) / 3000;
    const spinR = Math.max(0, Math.abs(drive * 0.56) - capR * 0.95) / 3000;

    let fLong = xf * cd + yf * sd + xr;
    let fSide = -xf * sd + yf * cd + yr;
    let torque = -S.front * (yf * cd - xf * sd) + S.rear * yr;

    // resistência do piso fofo e do ar
    let soft = 0;
    for (const w of wheels) soft += w.surf.drag * w.load;
    const roll = soft * smooth(0, 1.5, speed) * (1 + speed * 0.012);
    if (speed > 0.05) {
      fLong -= (u / speed) * roll;
      fSide -= (v / speed) * roll * 0.6;
    }
    fLong -= S.drag * u * Math.abs(u);
    fSide -= S.drag * 2.2 * v * Math.abs(v);

    // ladeira
    const slopeF = ((wheels[0].ground + wheels[1].ground) - (wheels[2].ground + wheels[3].ground)) / (2 * (S.front + S.rear));
    const slopeR = ((wheels[1].ground + wheels[3].ground) - (wheels[0].ground + wheels[2].ground)) / (4 * S.half);
    const hold = S.mass * G * this.contact;
    const hill = clamp(slopeF, -0.7, 0.7);
    const side = clamp(slopeR, -0.7, 0.7);
    fLong -= hold * hill / Math.sqrt(1 + hill * hill);
    fSide -= hold * side / Math.sqrt(1 + side * side) * 0.85;

    // ajuda de direção: aproxima o giro do carro do que o volante pede.
    if (u > 3) {
      const cap = (mf * G * 1.2) / Math.max(u, 5);
      const target = clamp((u * Math.tan(this.steer)) / (S.front + S.rear), -cap, cap);
      const help = (input.hand ? 0.5 : 2.7) * this.contact * smooth(3, 11, u);
      torque += (target - this.yawRate) * help * S.inertiaYaw;
      const over = Math.abs(drift) - 0.6;
      if (over > 0 && !input.hand) {
        const back = Math.sign(drift) * over * 9 * this.contact;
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
        torque += (turn * 5.5 - this.yawRate * 0.5) * Math.min(edge, 1) * firm * 0.2 * S.inertiaYaw;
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
    tp -= fLong * S.cg * 0.75;
    tr -= fSide * S.cg * 0.85;
    this.pitchRate += (tp / S.inertiaPitch) * dt;
    this.rollRate += (tr / S.inertiaRoll) * dt;
    const calm = this.contact > 0 ? 2.2 : 0.7;
    this.pitchRate *= 1 - calm * dt;
    this.rollRate *= 1 - calm * dt;
    this.y += this.vy * dt;
    this.pitch = clamp(this.pitch + this.pitchRate * dt, -0.6, 0.6);
    this.roll = clamp(this.roll + this.rollRate * dt, -0.55, 0.55);

    // nunca atravessa o chão
    let deepest = 0;
    for (const w of wheels) deepest = Math.max(deepest, w.comp - 0.3);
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

    // dados para som, partículas e câmera
    this.speed = u;
    this.side = v;
    this.slip = Math.abs(ar) * smooth(3, 10, speed);
    this.gLong = damp(this.gLong, fLong / S.mass / G, 9, dt);
    this.gLat = damp(this.gLat, fSide / S.mass / G, 9, dt);
    for (let i = 0; i < 4; i++) {
      const w = wheels[i];
      const frontAxle = i < 2;
      const slideLat = frontAxle ? Math.abs(latF) : Math.abs(vr);
      const wheelspin = (frontAxle ? spinF : spinR) * 6;
      const locked = !frontAxle && input.hand ? Math.abs(u) : 0;
      w.slide = w.load > 0 ? slideLat + wheelspin + locked * 0.5 : 0;
      w.spin = locked ? w.spin * (1 - 12 * dt) : damp(w.spin, u / S.wheel + wheelspin * 3, 20, dt);
      w.angle += w.spin * dt;
    }

    track.project(this.x, this.z, this.hint, this.pj);
    this.s = this.pj.s;
    this.d = this.pj.d;
    this.hint = this.pj.s;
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

const BODY = { half: 1.18, r: 0.86 };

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
  const rx = cx - car.x;
  const rz = cz - car.z;
  const vx = car.vx + car.yawRate * rz;
  const vz = car.vz - car.yawRate * rx;
  const vn = vx * nx + vz * nz;
  if (vn >= 0) return 0;
  const rn = rz * nx - rx * nz;
  const j = (-(1 + bounce) * vn) / (1 / SPEC.mass + (rn * rn) / SPEC.inertiaYaw);
  car.vx += (j * nx) / SPEC.mass;
  car.vz += (j * nz) / SPEC.mass;
  car.yawRate += (rn * j) / SPEC.inertiaYaw;
  const tx = -nz;
  const tz = nx;
  const vt = vx * tx + vz * tz;
  const jt = clamp(-vt * SPEC.mass * 0.4, -rough * j, rough * j);
  car.vx += (jt * tx) / SPEC.mass;
  car.vz += (jt * tz) / SPEC.mass;
  car.yawRate += ((rz * tx - rx * tz) * jt) / SPEC.inertiaYaw;
  car.yawRate = clamp(car.yawRate, -3.2, 3.2);
  return -vn;
}

/** bate em algo parado (tronco, pedra, árvore). devolve a força do impacto em m/s. */
export function hitShape(car, sh) {
  if (sh.off || car.y > sh.y) return 0;
  const reach = BODY.half + BODY.r + sh.r;
  const mx = (sh.ax + sh.bx) * 0.5;
  const mz = (sh.az + sh.bz) * 0.5;
  const big = reach + Math.hypot(sh.bx - sh.ax, sh.bz - sh.az) * 0.5;
  if (Math.abs(car.x - mx) > big || Math.abs(car.z - mz) > big) return 0;
  const fx = Math.sin(car.yaw) * BODY.half;
  const fz = Math.cos(car.yaw) * BODY.half;
  closest(car.x - fx, car.z - fz, car.x + fx, car.z + fz, sh.ax, sh.az, sh.bx, sh.bz, cp);
  let nx = cp.ax - cp.bx;
  let nz = cp.az - cp.bz;
  let dist = Math.hypot(nx, nz);
  const min = BODY.r + sh.r;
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
  const hit = impulse(car, nx, nz, cp.ax - nx * BODY.r, cp.az - nz * BODY.r, 0.22, 0.3);
  if (hit > 0) {
    car.impact = Math.max(car.impact, hit);
    car.hitX = cp.bx + nx * sh.r;
    car.hitZ = cp.bz + nz * sh.r;
  }
  return hit;
}

/** batida entre dois carros. */
export function hitCars(a, b) {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  if (dx * dx + dz * dz > 18 || Math.abs(a.y - b.y) > 1.3) return 0;
  const ax = Math.sin(a.yaw) * BODY.half;
  const az = Math.cos(a.yaw) * BODY.half;
  const bx = Math.sin(b.yaw) * BODY.half;
  const bz = Math.cos(b.yaw) * BODY.half;
  closest(a.x - ax, a.z - az, a.x + ax, a.z + az, b.x - bx, b.z - bz, b.x + bx, b.z + bz, cp);
  let nx = cp.ax - cp.bx;
  let nz = cp.az - cp.bz;
  let dist = Math.hypot(nx, nz);
  if (dist >= BODY.r * 2) return 0;
  if (dist < 1e-4) {
    nx = dx || 1;
    nz = dz;
    dist = Math.hypot(nx, nz);
  }
  nx /= dist;
  nz /= dist;
  const push = Math.min(BODY.r * 2 - Math.min(dist, BODY.r * 2), 0.4) * 0.5;
  a.x += nx * push;
  a.z += nz * push;
  b.x -= nx * push;
  b.z -= nz * push;
  const cx = (cp.ax + cp.bx) / 2;
  const cz = (cp.az + cp.bz) / 2;
  const va = [a.vx + a.yawRate * (cz - a.z), a.vz - a.yawRate * (cx - a.x)];
  const vb = [b.vx + b.yawRate * (cz - b.z), b.vz - b.yawRate * (cx - b.x)];
  const vn = (va[0] - vb[0]) * nx + (va[1] - vb[1]) * nz;
  if (vn >= 0) return 0;
  const ra = (cz - a.z) * nx - (cx - a.x) * nz;
  const rb = (cz - b.z) * nx - (cx - b.x) * nz;
  const inv = 2 / SPEC.mass + (ra * ra + rb * rb) / SPEC.inertiaYaw;
  const j = (-1.3 * vn) / inv;
  a.vx += (j * nx) / SPEC.mass;
  a.vz += (j * nz) / SPEC.mass;
  b.vx -= (j * nx) / SPEC.mass;
  b.vz -= (j * nz) / SPEC.mass;
  a.yawRate += ((ra * j) / SPEC.inertiaYaw) * 0.6;
  b.yawRate -= ((rb * j) / SPEC.inertiaYaw) * 0.6;
  const hit = -vn;
  for (const c of [a, b]) {
    if (hit > c.impact) c.impact = hit;
    c.hitX = cx;
    c.hitZ = cz;
  }
  return hit;
}
