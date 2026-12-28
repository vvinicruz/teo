/**
 * o piloto da moto: esqueleto, poses e corpo.
 *
 * mãos e pés têm lugar certo (guidão e pedaleira) e o resto do corpo se ajeita em volta deles, como de verdade.
 * em pé nas retas e nos saltos, sentado com a perna de dentro para fora nas curvas, pé no chão quando para, e
 * solto no chão quando cai. medidas em metros, no espaço da moto: x para a esquerda, y para cima, z para a frente.
 */
import * as THREE from '../../vendor/three-0.187.0.min.js';
import { clamp, damp, lerp, smooth } from '../util.js';
import { box, sculpt, smax, smin } from './sculpt.js';

/** números dos ossos. nos pares, o primeiro é o da esquerda. */
export const OSSO = { QUADRO: 0, GUIDAO: 1, GARFO: 2, BALANCA: 3, BACIA: 4, TRONCO: 5, CABECA: 6, BRACO: [7, 9], ANTEBRACO: [8, 10], COXA: [11, 13], CANELA: [12, 14], PE: [15, 16], MAO: [17, 18] };
export const OSSOS = 19;

/** a moto em medidas: eixos, inclinação do garfo, centro de giro do guidão e da balança. */
export const MOTO = {
  R: 0.345,
  front: [0, 0.345, 0.77],
  rear: [0, 0.345, -0.7],
  up: [0, 0.895, -0.446],
  head: [0, 1.0, 0.405],
  pivot: [0, 0.425, -0.115],
  grip: [0.335, 1.262, 0.305],
  peg: [0.19, 0.4, -0.17],
};

const BRACO = [0.3, 0.275];
const PERNA = [0.43, 0.42];
const TRONCO = 0.52;
/** punho em relação à manopla e tornozelo em relação à pedaleira. */
const PULSO = [0.0, 0.026, -0.082];
const TORNOZELO = [-0.018, 0.108, -0.045];

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** dobra um membro de dois ossos: devolve em `mid` onde fica o cotovelo (ou joelho) e puxa `end` para perto se não alcança. */
const tA = V();
const tB = V();
function bend(root, end, pole, [a, b], mid) {
  tA.copy(end).sub(root);
  let d = tA.length();
  const most = (a + b) * 0.995;
  if (d > most) {
    end.copy(root).addScaledVector(tA, most / d);
    tA.copy(end).sub(root);
    d = most;
  }
  d = Math.max(d, Math.abs(a - b) + 0.02);
  tA.normalize();
  tB.copy(pole).addScaledVector(tA, -pole.dot(tA)).normalize();
  const k = (a * a - b * b + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, a * a - k * k));
  return mid.copy(root).addScaledVector(tA, k).addScaledVector(tB, h);
}

/** matriz de um osso que sai de `a` para `b`, com a dobra virada para `pole`. */
const fx = V();
const fy = V();
const fz = V();
function frame(a, b, pole, out) {
  fx.copy(b).sub(a).normalize();
  fz.crossVectors(fx, pole).normalize();
  fy.crossVectors(fz, fx);
  return out.makeBasis(fx, fy, fz).setPosition(a);
}

const at = (list, i = 0) => (Array.isArray(list) ? list[i] : list);

/**
 * um corpo por moto. `solve` recebe a postura e acha onde fica cada junta; `update` decide a postura a partir da física
 * e escreve os ossos que o shader lê.
 */
export class Corpo {
  constructor() {
    /** três linhas de cada matriz, uma atrás da outra, do jeito que o shader quer. */
    this.bones = new Float32Array(OSSOS * 12);
    this.now = Array.from({ length: OSSOS }, () => new THREE.Matrix4());
    this.hubs = [new THREE.Matrix4(), new THREE.Matrix4()];
    this.j = {
      hip: V(), neck: V(), hips: [V(), V()], knees: [V(), V()], ankles: [V(), V()], shoulders: [V(), V()], elbows: [V(), V()], wrists: [V(), V()],
      trunk: new THREE.Matrix4(), pelvis: new THREE.Matrix4(), head: new THREE.Matrix4(),
    };
    this.s = { up: 0, lean: 0, out: [0, 0], down: 0, back: 0, look: 0, tuck: 0, hurt: 0, bar: 0, hop: 0, sway: 0 };
    this.sway = 0;
    /** de onde a câmera do capacete filma, em relação à moto: um pouco atrás dos olhos, para o guidão entrar no quadro. */
    this.eye = V(0, 1.76, -0.2);
    this.t = Math.random() * 20;
    this.pose = {
      hip: V(), bend: 0, roll: 0, twist: 0, look: 0, nod: 0, level: 0, elbow: 0.5,
      feet: [{ p: V(), pitch: 0, yaw: 0 }, { p: V(), pitch: 0, yaw: 0 }], hands: [V(), V()],
    };
    this.m = [0, 1, 2, 3, 4].map(() => new THREE.Matrix4());
    this.e = new THREE.Euler(0, 0, 0, 'YXZ');
    this.v = [0, 1, 2, 3].map(() => V());
  }

  /** acha as juntas para a postura pedida. usado também uma vez, parado, para esculpir o corpo em volta delas. */
  solve(p) {
    const { j, e, v } = this;
    const [pole, side] = v;
    j.hip.copy(p.hip);
    e.set(p.bend, p.twist, p.roll, 'YZX');
    j.trunk.makeRotationFromEuler(e).setPosition(p.hip);
    e.set(p.bend * 0.5, p.twist * 0.4, p.roll * 0.45, 'YZX');
    j.pelvis.makeRotationFromEuler(e).setPosition(p.hip);
    j.neck.set(0, TRONCO, 0).applyMatrix4(j.trunk);
    e.set(p.nod, p.look, p.level, 'YXZ');
    j.head.makeRotationFromEuler(e).setPosition(j.neck);
    for (let i = 0; i < 2; i++) {
      const q = i ? -1 : 1;
      j.hips[i].set(q * 0.095, -0.012, 0.012).applyMatrix4(j.pelvis);
      j.ankles[i].copy(p.feet[i].p);
      // joelho para a frente e um pouco para fora; com a perna esticada para fora, acompanha
      side.set(q * (0.24 + 0.5 * Math.max(0, Math.abs(p.feet[i].p.x) - 0.2) * 3), 0.25, 1).normalize();
      bend(j.hips[i], j.ankles[i], side, PERNA, j.knees[i]);
      j.shoulders[i].set(q * 0.182, TRONCO - 0.052, -0.012).applyMatrix4(j.trunk);
      j.wrists[i].copy(p.hands[i]);
      // cotovelo alto e aberto: postura de quem anda na trilha
      pole.set(q * 1, 0.1 + p.elbow, -0.75).normalize();
      bend(j.shoulders[i], j.wrists[i], pole, BRACO, j.elbows[i]);
    }
    return j;
  }

  /** matriz de cada osso do corpo na postura atual, em relação ao espaço da moto. */
  frames(out) {
    const { j, pose, e, v } = this;
    const [, , pole] = v;
    out[OSSO.BACIA].copy(j.pelvis);
    out[OSSO.TRONCO].copy(j.trunk);
    out[OSSO.CABECA].copy(j.head);
    for (let i = 0; i < 2; i++) {
      const q = i ? -1 : 1;
      pole.copy(j.elbows[i]).sub(j.shoulders[i]).cross(tA.copy(j.wrists[i]).sub(j.elbows[i]));
      if (pole.lengthSq() < 1e-8) pole.set(0, q, 0);
      this.limb(j.shoulders[i], j.elbows[i], j.wrists[i], pole, out[OSSO.BRACO[i]], out[OSSO.ANTEBRACO[i]]);
      pole.copy(j.knees[i]).sub(j.hips[i]).cross(tA.copy(j.ankles[i]).sub(j.knees[i]));
      if (pole.lengthSq() < 1e-8) pole.set(1, 0, 0);
      this.limb(j.hips[i], j.knees[i], j.ankles[i], pole, out[OSSO.COXA[i]], out[OSSO.CANELA[i]]);
      const f = pose.feet[i];
      e.set(f.pitch, f.yaw, 0, 'YXZ');
      out[OSSO.PE[i]].makeRotationFromEuler(e).setPosition(j.ankles[i]);
    }
    return out;
  }

  limb(a, b, c, normal, upper, lower) {
    // o mesmo eixo de dobra serve aos dois ossos: a manga e a calça não torcem na junta
    tB.copy(normal).normalize();
    fx.copy(b).sub(a).normalize();
    fy.crossVectors(tB, fx).normalize();
    fz.crossVectors(fx, fy);
    upper.makeBasis(fx, fy, fz).setPosition(a);
    fx.copy(c).sub(b).normalize();
    fy.crossVectors(tB, fx).normalize();
    fz.crossVectors(fx, fy);
    lower.makeBasis(fx, fy, fz).setPosition(b);
  }

  /** postura de descanso, em que o corpo é esculpido: meio agachado, no meio do caminho entre sentar e ficar em pé. */
  static rest(pose) {
    pose.hip.set(0, 1.14, -0.3);
    pose.bend = 0.74;
    pose.roll = 0;
    pose.twist = 0;
    pose.look = 0;
    pose.nod = 0;
    pose.level = 0;
    pose.elbow = 0.5;
    for (let i = 0; i < 2; i++) {
      const q = i ? -1 : 1;
      pose.feet[i].p.set(q * (MOTO.peg[0] + TORNOZELO[0]), MOTO.peg[1] + TORNOZELO[1], MOTO.peg[2] + TORNOZELO[2]);
      pose.feet[i].pitch = 0;
      pose.feet[i].yaw = q * 0.1;
      pose.hands[i].set(q * (MOTO.grip[0] + PULSO[0]), MOTO.grip[1] + PULSO[1], MOTO.grip[2] + PULSO[2]);
    }
    return pose;
  }

  /** `c` = estado da física já misturado entre dois passos; `M` = matriz da moto no mundo. */
  update(c, M, dt, first) {
    const { s, pose, now, m, e, v } = this;
    this.t += dt;
    const speed = Math.abs(c.speed);
    const to = (k, goal, fast) => {
      s[k] = first ? goal : damp(s[k], goal, fast, dt);
      return s[k];
    };
    const { sin, cos, abs, max, min } = Math;
    const hurt = to('hurt', c.fallen > 0 ? 1 : 0, c.fallen > 0 ? 9 : 30);
    const lean = to('lean', c.roll, 14);
    const tight = smooth(0.24, 0.5, abs(lean));
    const air = c.airTime > 0.06 ? 1 : 0;
    // em pé na reta rápida, no buraco e no ar; sentado na curva fechada e parado
    const rough = smooth(0.15, 0.7, c.off ?? 0);
    const wish = max(air, smooth(6, 16, speed) * (0.62 + 0.38 * max(rough, smooth(24, 34, speed))) * (1 - 0.92 * tight));
    const up = to('up', wish, air ? 9 : 4.5);
    const back = to('back', clamp(-(c.gLong ?? 0), -0.5, 1), 6);
    const tuck = to('tuck', smooth(26, 42, speed) * (1 - tight) * (1 - air), 2.5);
    const hop = to('hop', clamp((c.wheels[1].press ?? 0), -0.12, 0.2), 16);
    const bar = to('bar', c.steer, 18);
    const stop = to('down', c.fallen > 0 ? 0 : 1 - smooth(0.8, 3, speed), 6);
    /** parado, a moto descansa um pouco para o lado do pé que está no chão. */
    this.sway = -0.085 * stop;
    const look = to('look', clamp(c.steer * 1.1 - lean * 0.42, -0.75, 0.75), 6);

    const breath = sin(this.t * 1.7) * 0.004 * (1 - up);
    pose.hip.set(-lean * 0.05 * tight * -1 + 0.045 * stop, lerp(1.043, 1.262, up) - tuck * 0.045 - hop * 0.35 * up + breath - 0.012 * stop, lerp(-0.235, -0.37, up) - back * 0.085 + 0.03 * tight * (1 - up));
    pose.bend = lerp(0.42, 0.98, up) + tuck * 0.14 + back * 0.1 - 0.1 * stop + 0.1 * tight * (1 - up);
    // na curva a moto deita e o piloto fica mais em pé do que ela
    pose.roll = -lean * lerp(0.42, 0.2, up) + 0.03 * stop;
    pose.twist = clamp(bar * 0.35, -0.2, 0.2);
    pose.look = look;
    pose.nod = -0.02 + tuck * 0.1 - up * 0.06 - c.pitch * 0.5;
    pose.level = -lean * 0.62 + 0.02 * stop;
    pose.elbow = lerp(0.35, 0.7, max(up, tight));
    // empinando, o corpo vai para trás e os braços esticam; sem as mãos, o peito abre
    const wheelie = smooth(0.1, 0.7, c.lift ?? 0);
    const free = c.free ?? 0;
    pose.hip.z -= 0.1 * wheelie;
    pose.hip.y -= 0.05 * wheelie;
    pose.bend -= 0.06 * wheelie + 0.5 * free;
    pose.nod += 0.12 * wheelie - 0.1 * free;
    for (let i = 0; i < 2; i++) {
      const q = i ? -1 : 1;
      const inner = lean * -q > 0 ? 1 : 0;
      const goal = inner * smooth(0.4, 0.62, abs(lean)) * smooth(5, 9, speed) * (1 - air);
      s.out[i] = first ? goal : damp(s.out[i], goal, 7, dt);
      const o = s.out[i];
      const f = pose.feet[i];
      f.p.set(q * (MOTO.peg[0] + TORNOZELO[0]), MOTO.peg[1] + TORNOZELO[1], MOTO.peg[2] + TORNOZELO[2]);
      f.pitch = up * 0.1 - 0.04;
      f.yaw = q * 0.1;
      // perna de dentro esticada para a frente, com a sola perto do chão
      const low = 0.13 + 0.33 * abs(sin(lean)) + 0.05;
      f.p.x = lerp(f.p.x, q * 0.36, o);
      f.p.y = lerp(f.p.y, max(0.3, low) / max(cos(lean), 0.5) * 0.82, o);
      f.p.z = lerp(f.p.z, 0.36, o);
      f.pitch = lerp(f.pitch, -0.3, o);
      if (i === 0) {
        f.p.x = lerp(f.p.x, 0.3, stop);
        f.p.y = lerp(f.p.y, 0.225, stop);
        f.p.z = lerp(f.p.z, -0.2, stop);
        f.pitch = lerp(f.pitch, 0.62, stop);
      }
    }

    // guidão, garfo e balança acompanham a direção e a suspensão
    const [turn, slide] = m;
    const ax = tA.set(...MOTO.up);
    turn.makeRotationAxis(ax, bar);
    const [hx, hy, hz] = MOTO.head;
    m[2].makeTranslation(hx, hy, hz);
    m[3].makeTranslation(-hx, -hy, -hz);
    now[OSSO.QUADRO].identity();
    now[OSSO.GUIDAO].copy(m[2]).multiply(turn).multiply(m[3]);
    const E = M.elements;
    const lift = (w) => clamp((w.x - c.x) * E[4] + (w.y - c.y) * E[5] + (w.z - c.z) * E[6], -0.22, 0.28);
    const lf = c.fallen > 0 ? 0 : lift(c.wheels[0]);
    const lr = c.fallen > 0 ? 0 : lift(c.wheels[1]);
    s.lf = first ? lf : damp(s.lf ?? lf, lf, 40, dt);
    s.lr = first ? lr : damp(s.lr ?? lr, lr, 40, dt);
    const t = s.lf / MOTO.up[1];
    slide.makeTranslation(0, MOTO.up[1] * t, MOTO.up[2] * t);
    now[OSSO.GARFO].copy(now[OSSO.GUIDAO]).multiply(slide);
    const [, py, pz] = MOTO.pivot;
    const L = Math.hypot(MOTO.rear[1] - py, MOTO.rear[2] - pz);
    const a0 = Math.asin((MOTO.rear[1] - py) / L);
    const a1 = Math.asin(clamp((MOTO.rear[1] + s.lr - py) / L, -0.7, 0.7));
    m[2].makeTranslation(0, py, pz);
    m[3].makeTranslation(0, -py, -pz);
    now[OSSO.BALANCA].copy(m[2]).multiply(turn.makeRotationX(a1 - a0)).multiply(m[3]);
    this.hubs[0].copy(now[OSSO.GARFO]).multiply(m[4].makeTranslation(...MOTO.front)).scale(v[3].set(0.8, 1, 1));
    this.hubs[1].copy(now[OSSO.BALANCA]).multiply(m[4].makeTranslation(...MOTO.rear));

    for (let i = 0; i < 2; i++) {
      const q = i ? -1 : 1;
      pose.hands[i].set(q * (MOTO.grip[0] + PULSO[0]), MOTO.grip[1] + PULSO[1], MOTO.grip[2] + PULSO[2]).applyMatrix4(now[OSSO.GUIDAO]);
      now[OSSO.MAO[i]].copy(now[OSSO.GUIDAO]);
      if (free > 0) pose.hands[i].lerp(tA.set(q * 0.74, 1.98, -0.12), free);
    }
    if (hurt > 0.01) this.fall(c, hurt);
    this.solve(pose);
    this.eye.set(0, 0.25, -0.17).applyMatrix4(this.j.head);
    this.write(max(hurt, free));
  }

  /** caído: o piloto solta a moto e escorrega ao lado dela, de costas para o chão. */
  fall(c, k) {
    const { pose } = this;
    const { sin, cos } = Math;
    const r = c.roll;
    const q = r > 0 ? -1 : 1; // lado do chão: -1 = direita
    // eixo que sobe do chão e eixo que corre pelo chão, para o lado em que ela caiu
    const ux = sin(r);
    const uy = cos(r);
    const ox = -cos(r) * Math.sign(r || 1);
    const oy = Math.abs(sin(r));
    const spot = (out, tall, z, to, w = k) => to.lerp(tA.set(ox * out + ux * tall, oy * out + uy * tall, z), w);
    const roll = this.t * 3.1;
    spot(1.42, 0.2, -0.5, pose.hip);
    pose.bend = lerp(pose.bend, 0.35 + 0.2 * sin(roll), k);
    pose.roll = lerp(pose.roll, q * 0.35 + 0.1 * sin(roll * 0.7), k);
    pose.twist = lerp(pose.twist, 0.3 * sin(roll * 0.5), k);
    pose.nod = lerp(pose.nod, 0.2, k);
    pose.level = lerp(pose.level, q * 0.3, k);
    pose.look = lerp(pose.look, 0.4 * sin(roll * 0.6), k);
    pose.elbow = lerp(pose.elbow, 0.2, k);
    spot(1.05, 0.13, 0.12, pose.feet[0].p);
    spot(1.6, 0.16, 0.2 + 0.1 * sin(roll), pose.feet[1].p);
    pose.feet[0].pitch = lerp(pose.feet[0].pitch, 0.5, k);
    pose.feet[1].pitch = lerp(pose.feet[1].pitch, 0.2, k);
    spot(2.0, 0.16, -0.1, pose.hands[q > 0 ? 0 : 1]);
    spot(1.35, 0.42 + 0.1 * sin(roll), 0.05, pose.hands[q > 0 ? 1 : 0]);
  }

  /** ossos -> três linhas por matriz, já descontada a postura em que o corpo foi esculpido. `loose` = o quanto as mãos largaram o guidão. */
  write(loose = 0) {
    const { now, bones, j } = this;
    this.frames(now);
    for (let i = 0; i < 2; i++) {
      if (loose > 0.01) {
        // mão solta: acompanha o antebraço
        this.m[4].copy(now[OSSO.ANTEBRACO[i]]).setPosition(j.wrists[i]).multiply(HAND[i]);
        now[OSSO.MAO[i]].copy(this.m[4]);
      }
    }
    for (let b = 0; b < OSSOS; b++) {
      const k = b >= OSSO.BACIA && b < OSSO.MAO[0] ? this.m[3].multiplyMatrices(now[b], INV[b]) : now[b];
      const q = k.elements;
      const o = b * 12;
      bones[o] = q[0];
      bones[o + 1] = q[4];
      bones[o + 2] = q[8];
      bones[o + 3] = q[12];
      bones[o + 4] = q[1];
      bones[o + 5] = q[5];
      bones[o + 6] = q[9];
      bones[o + 7] = q[13];
      bones[o + 8] = q[2];
      bones[o + 9] = q[6];
      bones[o + 10] = q[10];
      bones[o + 11] = q[14];
    }
  }
}

/** o molde: as juntas na postura de descanso e o inverso de cada osso nela. */
const MOLDE = new Corpo();
Corpo.rest(MOLDE.pose);
MOLDE.solve(MOLDE.pose);
const REST = MOLDE.frames(MOLDE.now);
const INV = REST.map((r) => r.clone().invert());
/** a mão em relação ao fim do antebraço, na postura de descanso. */
const HAND = [0, 1].map((i) => REST[OSSO.ANTEBRACO[i]].clone().setPosition(MOLDE.j.wrists[i]).invert());

const arr = (p) => [p.x, p.y, p.z];
const J = {
  hip: arr(MOLDE.j.hip), neck: arr(MOLDE.j.neck), thigh: arr(MOLDE.j.hips[0]), knee: arr(MOLDE.j.knees[0]), ankle: arr(MOLDE.j.ankles[0]),
  shoulder: arr(MOLDE.j.shoulders[0]), elbow: arr(MOLDE.j.elbows[0]), wrist: arr(MOLDE.j.wrists[0]),
};
/** eixo das costas e a direção para onde o peito aponta. */
export const TORSO = { at: J.hip, up: [0, Math.cos(MOLDE.pose.bend), Math.sin(MOLDE.pose.bend)], out: [0, -Math.sin(MOLDE.pose.bend), Math.cos(MOLDE.pose.bend)] };
export const CABECA = J.neck;
/** o que some quando a câmera está no capacete: cabeça, tronco e braços até o cotovelo, cada um encolhido na sua junta. */
export const OCULTO = [[...J.neck, OSSO.CABECA], [...J.hip, OSSO.TRONCO], [...J.elbow, OSSO.BRACO[0]], [-J.elbow[0], J.elbow[1], J.elbow[2], OSSO.BRACO[1]]];

// ------------------------------------------------------------------ corpo esculpido

const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const unit = (a) => {
  const l = Math.hypot(...a) || 1;
  return a.map((v) => v / l);
};
const mix3 = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));

/** membro: cápsula que afina de `ra` para `rb`. */
const limb = (a, b, ra, rb) => {
  const d = sub3(b, a);
  const l2 = dot3(d, d);
  return (x, y, z) => {
    const t = clamp(((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / l2, 0, 1);
    return Math.hypot(x - a[0] - d[0] * t, y - a[1] - d[1] * t, z - a[2] - d[2] * t) - lerp(ra, rb, t);
  };
};
const ball = (c, r) => (x, y, z) => Math.hypot(x - c[0], y - c[1], z - c[2]) - r;
/** interpola uma tabela [[posição, valor], ...]. */
const table = (rows) => (t) => {
  if (t <= rows[0][0]) return rows[0][1];
  for (let i = 1; i < rows.length; i++) {
    if (t <= rows[i][0]) {
      const k = (t - rows[i - 1][0]) / (rows[i][0] - rows[i - 1][0]);
      return lerp(rows[i - 1][1], rows[i][1], k * k * (3 - 2 * k));
    }
  }
  return rows[rows.length - 1][1];
};

/** coordenadas do tronco: de lado, ao longo das costas e para a frente do peito. */
const along = (x, y, z) => {
  const p = [x - TORSO.at[0], y - TORSO.at[1], z - TORSO.at[2]];
  return [p[0], dot3(p, TORSO.up), dot3(p, TORSO.out)];
};

function jerseySdf() {
  const { shoulder: S, elbow: E, wrist: W } = J;
  const wide = table([[-0.06, 0.158], [0.06, 0.146], [0.2, 0.158], [0.34, 0.176], [0.45, 0.158], [0.53, 0.1]]);
  const deep = table([[-0.06, 0.118], [0.06, 0.104], [0.2, 0.114], [0.34, 0.122], [0.45, 0.1], [0.53, 0.07]]);
  const arm = limb(S, E, 0.066, 0.056);
  const fore = limb(E, mix3(E, W, 0.98), 0.055, 0.037);
  const cap = ball(mix3(S, E, 0.06), 0.076);
  const pad = ball(E, 0.058);
  return (x, y, z) => {
    x = Math.abs(x);
    const [u, v, w] = along(x, y, z);
    const a = wide(v);
    const b = deep(v);
    // quase quadrado: costas largas e chatas, como de quem usa colete por baixo
    const f = w - 0.008;
    const k = (Math.abs(u / a) ** 2.5 + Math.abs(f / b) ** 2.3) ** (1 / 2.4);
    let d = (k - 1) * Math.min(a, b) * 0.9;
    d = smax(d, -0.052 - v, 0.03);
    d = smax(d, v - 0.525, 0.05);
    d = smin(d, cap(x, y, z), 0.07);
    d = smin(d, arm(x, y, z), 0.05);
    const l = smin(fore(x, y, z), pad(x, y, z), 0.03);
    d = smin(d, l, 0.02);
    return d;
  };
}

function braceSdf() {
  // colar de proteção no pescoço
  const c = [0, 0.555, -0.004];
  return (x, y, z) => {
    const [u, v, w] = along(x, y, z);
    const r = Math.hypot(u, (w - c[2]) * 1.08);
    const h = v - c[1] + (w - c[2]) * 0.22;
    return Math.hypot(Math.max(Math.abs(r - 0.112) - 0.022, 0), Math.max(Math.abs(h) - 0.014, 0)) - 0.012;
  };
}

function trousersSdf() {
  const { thigh: H, knee: K, ankle: A } = J;
  const top = limb(H, K, 0.093, 0.07);
  const shin = limb(K, mix3(K, A, 0.55), 0.062, 0.058);
  const cap = ball([K[0], K[1] + 0.004, K[2] + 0.012], 0.074);
  const bum = ball([0.058, J.hip[1] - 0.012, J.hip[2] - 0.045], 0.108);
  return (x, y, z) => {
    x = Math.abs(x);
    const [u, v, w] = along(x, y, z);
    const k = Math.hypot(u / 0.158, (v + 0.0) / 0.125, (w - 0.005) / 0.118);
    let d = (k - 1) * 0.11;
    d = smin(d, bum(x, y, z), 0.05);
    d = smin(d, top(x, y, z), 0.045);
    d = smin(d, smin(shin(x, y, z), cap(x, y, z), 0.025), 0.02);
    return d;
  };
}

function bootSdf() {
  const { knee: K, ankle: A } = J;
  const dir = unit(sub3(A, K));
  const from = mix3(K, A, 0.32);
  const shaft = limb(from, mix3(K, A, 1.02), 0.069, 0.054);
  const s = Math.sin(0.1);
  const c = Math.cos(0.1);
  return (x, y, z) => {
    x = Math.abs(x);
    let d = shaft(x, y, z);
    // cano cortado reto, com a boca aberta para a calça entrar
    const t = (x - from[0]) * dir[0] + (y - from[1]) * dir[1] + (z - from[2]) * dir[2];
    d = smax(d, -t - 0.012, 0.012);
    // placa da canela
    const px = x - A[0];
    const pz = z - A[2];
    const lx = px * c - pz * s;
    const lz = px * s + pz * c;
    const ly = y - A[1];
    let f = box(lx, ly, lz, 0, -0.052, 0.062, 0.047, 0.042, 0.135, 0.034);
    f = smin(f, box(lx, ly, lz, 0, -0.028, 0.02, 0.046, 0.055, 0.06, 0.04), 0.05);
    // bico mais baixo e arredondado
    f = smax(f, (ly + 0.012) * 0.86 + (lz - 0.06) * 0.5 - 0.022, 0.05);
    d = smin(d, f, 0.035);
    // sola reta, com salto
    d = smin(d, box(lx, ly, lz, 0, -0.098, 0.066, 0.05, 0.011, 0.142, 0.012), 0.008);
    d = smax(d, -box(lx, ly, lz, 0, -0.113, 0.012, 0.08, 0.012, 0.026, 0.006), 0.006);
    return d;
  };
}

function gloveSdf() {
  const [gx, gy, gz] = MOTO.grip;
  const W = J.wrist;
  const cuff = limb([W[0], W[1], W[2] - 0.034], [gx, gy + 0.018, gz - 0.035], 0.04, 0.036);
  const fingers = [-0.036, -0.012, 0.012, 0.036];
  return (x, y, z) => {
    x = Math.abs(x);
    // a manopla vira um pouco para trás na ponta
    const bz = gz - (x - gx) * 0.33;
    const by = gy + (x - gx) * 0.05;
    let d = cuff(x, y, z);
    d = smin(d, box(x, y, z, gx, by + 0.02, bz - 0.022, 0.05, 0.022, 0.034, 0.018), 0.03);
    for (const o of fingers) {
      const fxx = gx + o;
      const a = Math.atan2(y - by, z - bz);
      const r = Math.hypot(y - by, z - bz);
      // dedos dobrados em volta da manopla, abertos só atrás
      const bendy = Math.hypot(Math.abs(r - 0.029), x - fxx) - 0.0125;
      d = smin(d, smax(bendy, Math.abs(a - 0.35) - 2.2, 0.01), 0.006);
    }
    const thumb = limb([gx - 0.045, by - 0.0, bz - 0.03], [gx - 0.062, by - 0.024, bz + 0.012], 0.014, 0.011);
    return smin(d, thumb(x, y, z), 0.012);
  };
}

/** capacete de trilha: casco, queixeira avançada e a janela dos óculos. medidas a partir da base do pescoço. */
export const CASCO = [CABECA[0], CABECA[1] + 0.158, CABECA[2] + 0.052];
function helmetSdf() {
  const [, cy, cz] = CASCO;
  return (x, y, z) => {
    const px = Math.abs(x);
    const py = y - cy;
    const pz = z - cz;
    // casco: mais comprido atrás
    const back = pz < 0 ? 0.158 : 0.146;
    let d = (Math.hypot(px / 0.126, py / 0.142, pz / back) - 1) * 0.128;
    d = smax(d, -0.1 - py - pz * 0.16, 0.03);
    // queixeira
    const w = 0.088 - Math.max(0, pz - 0.06) * 0.42;
    let j = smax(Math.max(px - w, Math.abs(py + 0.086) - 0.04), pz - 0.192 + px * 0.5, 0.03);
    j = smax(j, 0.0 - pz, 0.02);
    d = smin(d, j - 0.012, 0.035);
    // vinco lateral que dá velocidade ao desenho
    d = smin(d, box(px, py, pz, 0.112, 0.03 - pz * 0.2, -0.04, 0.008, 0.01, 0.09, 0.008), 0.03);
    // janela dos óculos e o vão do pescoço
    d = smax(d, -box(px, py, pz, 0, 0.006, 0.2, 0.094, 0.047, 0.1, 0.03), 0.01);
    d = smax(d, -(Math.hypot(px / 0.085, (pz + 0.02) / 0.1, (py + 0.17) / 0.13) - 1) * 0.08, 0.01);
    return d;
  };
}

function goggleSdf() {
  const [, cy, cz] = CASCO;
  return (x, y, z) => {
    const px = Math.abs(x);
    const py = y - cy;
    const pz = z - cz;
    // lente curva dentro da janela
    let d = (Math.hypot(px / 0.112, py / 0.13, (pz + 0.02) / 0.158) - 1) * 0.115;
    d = smax(d, box(px, py, pz, 0, 0.006, 0.14, 0.092, 0.045, 0.1, 0.028), 0.008);
    return d;
  };
}

// ------------------------------------------------------------------ a que osso cada ponto pertence

const L = 0;
const armDir = unit(sub3(J.elbow, J.shoulder));
const elbowDir = unit(mix3(armDir, unit(sub3(J.wrist, J.elbow)), 0.5));
const legDir = unit(sub3(J.knee, J.thigh));
const kneeDir = unit(mix3(legDir, unit(sub3(J.ankle, J.knee)), 0.5));

function rigJersey(x, y, z) {
  const i = x >= 0 ? L : 1;
  const q = [Math.abs(x), y, z];
  const w = smooth(-0.03, 0.085, dot3(sub3(q, J.shoulder), armDir)) * smooth(0.12, 0.185, q[0]);
  if (w > 0.999) return [OSSO.BRACO[i], OSSO.ANTEBRACO[i], smooth(-0.045, 0.045, dot3(sub3(q, J.elbow), elbowDir))];
  if (w > 0) return [OSSO.TRONCO, OSSO.BRACO[i], w];
  return [OSSO.BACIA, OSSO.TRONCO, smooth(-0.03, 0.16, along(x, y, z)[1])];
}

function rigTrousers(x, y, z) {
  const i = x >= 0 ? L : 1;
  const q = [Math.abs(x), y, z];
  const w = smooth(-0.05, 0.11, dot3(sub3(q, J.thigh), legDir)) * smooth(0.0, 0.05, q[0]);
  if (w > 0.999) return [OSSO.COXA[i], OSSO.CANELA[i], smooth(-0.055, 0.055, dot3(sub3(q, J.knee), kneeDir))];
  return [OSSO.BACIA, OSSO.COXA[i], w];
}

function rigBoot(x, y) {
  const i = x >= 0 ? L : 1;
  return [OSSO.CANELA[i], OSSO.PE[i], smooth(0.06, -0.035, y - J.ankle[1])];
}

const rigGlove = (x) => [OSSO.MAO[x >= 0 ? L : 1], OSSO.MAO[x >= 0 ? L : 1], 0];
const rigHead = () => [OSSO.CABECA, OSSO.CABECA, 0];
const rigBrace = () => [OSSO.TRONCO, OSSO.TRONCO, 0];

/** material de cada peça de roupa, no shader da moto. */
export const ROUPA = { CAMISA: 12, CALCA: 13, BOTA: 14, LUVA: 15, CAPACETE: 16, OCULOS: 17 };

/** esculpe o piloto. `cell` = tamanho do grão: menor, mais detalhe. */
export function sculptRider(cell) {
  const { neck, shoulder, elbow, wrist, knee, ankle, hip, thigh } = J;
  const reach = Math.max(shoulder[0], elbow[0], wrist[0]) + 0.09;
  const fine = cell * 0.72;
  return [
    {
      m: ROUPA.CAMISA, rig: rigJersey,
      s: sculpt(jerseySdf(), { x1: reach, y0: Math.min(hip[1] - 0.12, wrist[1] - 0.08), y1: neck[1] + 0.1, z0: Math.min(hip[2] - 0.2, elbow[2] - 0.1), z1: Math.max(wrist[2], neck[2]) + 0.14, cell }),
    },
    { m: 1, rig: rigBrace, s: sculpt(braceSdf(), { x1: 0.17, y0: neck[1] - 0.14, y1: neck[1] + 0.12, z0: neck[2] - 0.28, z1: neck[2] + 0.2, cell: fine }) },
    {
      m: ROUPA.CALCA, rig: rigTrousers,
      s: sculpt(trousersSdf(), { x1: Math.max(knee[0], thigh[0]) + 0.1, y0: lerp(knee[1], ankle[1], 0.55) - 0.09, y1: hip[1] + 0.17, z0: hip[2] - 0.2, z1: knee[2] + 0.11, cell }),
    },
    {
      m: ROUPA.BOTA, rig: rigBoot,
      s: sculpt(bootSdf(), { x1: Math.max(ankle[0], knee[0]) + 0.09, y0: ankle[1] - 0.13, y1: lerp(knee[1], ankle[1], 0.32) + 0.09, z0: ankle[2] - 0.12, z1: Math.max(ankle[2] + 0.26, knee[2] + 0.08), cell: fine }),
    },
    {
      m: ROUPA.LUVA, rig: rigGlove,
      s: sculpt(gloveSdf(), { x1: MOTO.grip[0] + 0.08, y0: MOTO.grip[1] - 0.07, y1: MOTO.grip[1] + 0.09, z0: wrist[2] - 0.09, z1: MOTO.grip[2] + 0.07, cell: cell > 0.045 ? 0.03 : cell > 0.018 ? 0.013 : 0.0085 }),
    },
    { m: ROUPA.CAPACETE, rig: rigHead, s: sculpt(helmetSdf(), { x1: 0.16, y0: CASCO[1] - 0.17, y1: CASCO[1] + 0.17, z0: CASCO[2] - 0.19, z1: CASCO[2] + 0.23, cell: fine }) },
    { m: ROUPA.OCULOS, rig: rigHead, s: sculpt(goggleSdf(), { x1: 0.13, y0: CASCO[1] - 0.07, y1: CASCO[1] + 0.08, z0: CASCO[2] + 0.02, z1: CASCO[2] + 0.17, cell: fine }) },
  ];
}
