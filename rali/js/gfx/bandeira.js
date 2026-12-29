/** quem bate a bandeira na largada e na chegada: a pessoa de colete, o braço e o pano, que é um tecido de verdade preso na haste. */
import * as THREE from '../../vendor/three-0.187.0.min.js';
import { fiscal } from '../entrada.js';
import { clamp, lerp, noise2 } from '../util.js';
import { DEPTH_FS } from './glsl.js';
import { Copias, K, Kit, LIME, PAINT_FS, PAINT_VS, SNOW } from './kit.js';
import { retire } from './textures.js';

const PELE = [0.36, 0.2, 0.12];
const CALCA = [0.03, 0.036, 0.055];
const PRETO = [0.012, 0.013, 0.016];
const FAIXA = [0.8, 0.82, 0.78];

/** o ombro que segura a bandeira, o comprimento do braço e o da haste, em metros. */
const OMBRO = [-0.21, 1.38, 0];
const BRACO = 0.58;
const HASTE = 1.42;
/** o pano: metros para fora da haste e ao longo dela, e em quantos pedaços. */
const PANO = [1.2, 0.86];
const NX = 9;
const NY = 7;

/** a pessoa sem o braço da bandeira, de frente para +z, com 1,75 m. */
function pessoa() {
  const k = new Kit();
  for (const s of [-1, 1]) {
    k.tube([[s * 0.11, 0.04, 0], [s * 0.105, 0.46, 0.012], [s * 0.09, 0.92, 0]], [0.07, 0.08, 0.108], 9, CALCA, K.LISO, { ao: 0.85 });
    k.box([s * 0.112, 0.05, 0.055], [0.056, 0.05, 0.145], PRETO, K.LISO);
  }
  k.tube([[0, 0.82, 0], [0, 0.98, 0]], [0.16, 0.182], 12, CALCA, K.LISO, { ao: 0.9 });
  // camisa branca por baixo e colete por cima
  k.tube([[0, 0.94, 0], [0, 1.1, 0], [0, 1.28, 0.004], [0, 1.4, 0], [0, 1.47, 0]], [0.182, 0.186, 0.212, 0.19, 0.085], 14, LIME, K.LISO);
  for (const y of [1.06, 1.2]) k.tube([[0, y - 0.024, 0], [0, y + 0.024, 0]], [0.202, 0.204], 14, FAIXA, K.LISO);
  k.quad([-0.1, 1.3, 0.208], [0.1, 1.3, 0.208], [0.1, 1.36, 0.2], [-0.1, 1.36, 0.2], [0.012, 0.03, 0.014], K.TEXTO, { seed: 2 });
  k.quad([0.15, 1.27, -0.212], [-0.15, 1.27, -0.212], [-0.15, 1.36, -0.205], [0.15, 1.36, -0.205], [0.012, 0.03, 0.014], K.TEXTO, { seed: 2 });
  // o outro braço, com a mão na cintura
  k.tube([[0.19, 1.39, 0], [0.33, 1.27, -0.05], [0.42, 1.14, -0.07]], [0.074, 0.064, 0.052], 8, SNOW, K.LISO);
  k.tube([[0.42, 1.14, -0.07], [0.34, 1.05, 0.03], [0.235, 0.99, 0.1]], [0.048, 0.042, 0.034], 8, PELE, K.LISO);
  k.ball([0.215, 0.98, 0.112], 0.047, PRETO, K.LISO, { rows: 5, sides: 7 });
  // cabeça, cabelo preso, óculos e boné
  k.tube([[0, 1.44, 0], [0, 1.55, 0.012]], [0.056, 0.052], 8, PELE, K.LISO);
  k.ball([0, 1.635, 0.012], 0.104, PELE, K.LISO, { squash: 1.2, rows: 9, sides: 14 });
  k.ball([0, 1.622, 0.118], 0.018, PELE, K.LISO, { squash: 1.3, rows: 4, sides: 6 });
  for (const s of [-1, 1]) k.ball([s * 0.104, 1.63, 0.004], 0.022, PELE, K.LISO, { squash: 1.4, rows: 4, sides: 6 });
  k.box([0, 1.655, 0.098], [0.088, 0.024, 0.022], PRETO, K.VIDRO);
  for (const s of [-1, 1]) k.box([s * 0.098, 1.66, 0.045], [0.006, 0.008, 0.055], PRETO, K.LISO);
  k.quad([-0.03, 1.565, 0.113], [0.03, 1.565, 0.113], [0.03, 1.574, 0.116], [-0.03, 1.574, 0.116], [0.2, 0.06, 0.05], K.LISO);
  k.ball([0, 1.64, -0.022], 0.108, PRETO, K.LISO, { squash: 1.12, rows: 7, sides: 12 });
  k.tube([[0, 1.63, -0.12], [0, 1.52, -0.17], [0, 1.38, -0.165]], [0.036, 0.04, 0.012], 7, PRETO, K.LISO);
  k.ball([0, 1.675, 0.004], 0.118, LIME, K.LISO, { half: true, rows: 6, sides: 14 });
  k.box([0, 1.69, 0.142], [0.078, 0.007, 0.07], LIME, K.LISO, { rx: 0.16 });
  return k.geometry();
}

/** o braço com a luva e a haste, apontando para −y a partir do ombro. `n` = vértices do braço; o resto é da haste, que gira na mão. */
function braco() {
  const k = new Kit();
  k.tube([[0, 0.02, 0], [0, -0.14, 0], [0, -0.27, 0]], [0.078, 0.066, 0.056], 8, SNOW, K.LISO);
  k.tube([[0, -0.25, 0], [0, -0.42, 0], [0, -BRACO + 0.05, 0]], [0.05, 0.044, 0.036], 8, PELE, K.LISO);
  k.ball([0, -BRACO, 0], 0.052, PRETO, K.LISO, { rows: 5, sides: 8 });
  const n = k.pos.length / 3;
  k.tube([[0, -BRACO + 0.2, 0], [0, -BRACO - HASTE + 0.2, 0]], [0.014, 0.012], 6, [0.62, 0.6, 0.55], K.LISO);
  k.ball([0, -BRACO - HASTE + 0.2, 0], 0.024, LIME, K.LISO, { rows: 4, sides: 6 });
  return { k, n };
}

/** para onde aponta quem partiu do alto, caiu `side` radianos para a própria direita e `front` para a frente. */
const aponta = (side, front) => [-Math.sin(side) * Math.cos(front), Math.cos(side) * Math.cos(front), Math.sin(front)];

export class Bandeirada {
  constructor(view, track, { defines, uniforms }) {
    this.view = view;
    this.track = track;
    this.group = new THREE.Group();
    this.shade = new THREE.Group();
    view.main.add(this.group);
    view.casters.add(this.shade);
    const mk = (fs, INST) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: PAINT_VS, fragmentShader: fs, uniforms: { ...view.G, ...uniforms }, defines: { ...defines, INST } });
    this.mats = [mk(PAINT_FS, 2), mk(DEPTH_FS, 2), mk(PAINT_FS, 0), mk(DEPTH_FS, 0)];
    this.body = new Copias(pessoa(), 1, ['iA', 'iB'], this.group, this.mats[0]).show(this.shade, this.mats[1]);
    this.build();
    this.reset(track.startS - 34);
  }

  /** a malha que se mexe: braço, haste e os dois lados do pano, refeitos a cada quadro. */
  build() {
    const { k, n } = braco();
    this.hand = n;
    this.count = k.pos.length / 3;
    this.base = Float32Array.from(k.pos);
    this.baseN = Float32Array.from(k.nor);
    for (const face of [0, 1]) {
      const first = k.pos.length / 3;
      for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) k.v([0, 0, 0], [0, 0, 1], i / (NX - 1), (j / (NY - 1)) * 3, SNOW, K.XADREZ, 1, 0, 8);
      for (let j = 0; j < NY - 1; j++) {
        for (let i = 0; i < NX - 1; i++) {
          const a = first + j * NX + i;
          const q = [a, a + 1, a + NX + 1, a, a + NX + 1, a + NX];
          k.idx.push(...(face ? [q[0], q[2], q[1], q[3], q[5], q[4]] : q));
        }
      }
    }
    this.geo = k.geometry();
    for (const name of ['position', 'normal']) this.geo.attributes[name].setUsage(THREE.DynamicDrawUsage);
    this.flag = [new THREE.Mesh(this.geo, this.mats[2]), new THREE.Mesh(this.geo, this.mats[3])];
    this.group.add(this.flag[0]);
    this.shade.add(this.flag[1]);
    for (const m of this.flag) {
      m.frustumCulled = false;
      m.matrixAutoUpdate = false;
    }
    this.p = new Float64Array(NX * NY * 3);
    this.q = new Float64Array(NX * NY * 3);
  }

  /** `mood` = espera, ergue, bate ou agita. */
  sinal(mood) {
    if (this.mood === mood) return;
    this.mood = mood;
    this.since = 0;
  }

  /** nova corrida: `from` = o metro em que o seu veículo larga. */
  reset(from) {
    this.spots = [fiscal(this.track, from), fiscal(this.track)];
    this.t = 0;
    this.end = false;
    this.mood = null;
    this.hit = null;
    this.sinal('espera');
    /** ângulos do braço e da haste: lado e frente de cada um. */
    this.pose = [2.55, 0.35, 0.3, 0.3];
    this.fresh = true;
  }

  /** onde o braço e a haste querem estar agora, e com que pressa vão. */
  goal() {
    const { t, since } = this;
    if (this.mood === 'ergue') return [[0.16, 0.05, 0.05 + Math.sin(t * 2.6) * 0.05, -0.04], 7];
    if (this.mood === 'bate') return [[0.1, 1.95, -0.1, 2.3], 17];
    if (this.mood === 'agita') {
      const w = since * 7.4;
      return [[0.35 + Math.sin(w) * 0.55, 0.5 + Math.cos(w) * 0.15, 0.1 + Math.sin(w - 0.55) * 1.15, 0.45 + Math.cos(w - 0.55) * 0.25], 13];
    }
    return [[2.5, 0.42, 0.24 + Math.sin(t * 0.9) * 0.05, 0.26 + Math.sin(t * 0.7) * 0.04], 6];
  }

  /**
   * `state` = largada, corrida…; `clock` = segundos de corrida; `cars` = quem está correndo; `hit` = quem foi atropelado.
   * devolve se há alguém por perto para ver.
   */
  update(camera, dt, { state, clock, cars, intro }) {
    const me = cars[0];
    const { startS, finishS } = this.track;
    // no meio do caminho ninguém vê: a pessoa já está esperando na chegada
    const end = me.s > (startS + finishS) / 2;
    if (end !== this.end) {
      this.end = end;
      this.hit = null;
      this.mood = null;
      this.sinal('espera');
      this.fresh = true;
    }
    this.since += dt;
    this.t += dt;
    if (intro) this.sinal(intro === 'bandeira' ? 'ergue' : 'espera');
    else if (state === 'largada') this.sinal(clock > -2.7 ? 'ergue' : 'espera');
    else if (!end) this.sinal(clock < 0.42 ? 'bate' : clock < 9 ? 'agita' : 'espera');
    else this.sinal(cars.some((c) => c.s > finishS - 190 && c.s < finishS + 30) ? 'agita' : 'espera');
    const at = this.spots[end ? 1 : 0];
    const eye = camera.position;
    const seen = Math.hypot(at.x - eye.x, at.z - eye.z) < 130;
    this.group.visible = seen;
    this.shade.visible = seen;
    if (!seen) {
      this.fresh = true;
      return false;
    }
    this.stand(at, me, dt);
    return true;
  }

  stand(at, me, dt) {
    const { hit } = this;
    let { x, z } = at;
    let { yaw } = at;
    // encostou o carro nele: pula para longe da pista, larga a bandeira e depois volta
    if (!hit && Math.hypot(me.x - x, me.z - z) < 1.7 && Math.hypot(me.vx, me.vz) > 3) this.hit = { on: 0, yaw: at.yaw + Math.PI / 2 + 0.35 };
    let down = 0;
    if (hit) {
      hit.on += dt;
      const away = clamp(hit.on / 0.5, 0, 1) * (1 - clamp((hit.on - 2.5) / 2, 0, 1)) * 2.2;
      x += Math.sin(hit.yaw) * away;
      z += Math.cos(hit.yaw) * away;
      yaw = hit.yaw;
      down = Math.max(hit.on, 0.01);
      if (hit.on > 4.6) {
        this.hit = null;
        this.fresh = true;
      }
    }
    const { body } = this;
    body.n = 0;
    body.put(x, at.y, z, yaw, 1.75, down, 0, 0);
    body.flush();
    this.move({ x, y: at.y, z, yaw }, dt);
  }

  move(at, dt) {
    const { pose, hit } = this;
    const [goal, rate] = this.goal();
    const k = this.fresh ? 1 : 1 - Math.exp(-rate * dt);
    for (let i = 0; i < 4; i++) pose[i] = lerp(pose[i], goal[i], k);
    // o corpo balança e se encolhe quando passa um carro, do mesmo jeito que a torcida (kit.js): o braço vai junto
    const [ox, oy, oz] = OMBRO;
    let sx = ox + Math.sin(this.view.G.uTime.value * 1.4) * 0.03 * oy;
    const s = Math.sin(at.yaw);
    const c = Math.cos(at.yaw);
    let { x, z } = at;
    for (const q of this.view.own.uCarA.value) {
      const dx = at.x - q.x;
      const dz = at.z - q.z;
      const r = Math.hypot(dx, dz);
      const push = (Math.max(0, 3.1 - r) * 0.32) / Math.max(r, 0.1);
      x += dx * push;
      z += dz * push;
    }
    const world = ([a, b, d]) => [a * c + d * s, b, -a * s + d * c];
    const arm = world(aponta(pose[0], pose[1]));
    const pole = world(aponta(pose[2], pose[3]));
    const join = world([sx, oy, oz]);
    const root = [x + join[0], at.y + join[1], z + join[2]];
    this.limb(root, arm, pole);
    const fist = root.map((v, i) => v + arm[i] * BRACO);
    const tip = fist.map((v, i) => v + pole[i] * (HASTE - 0.22));
    this.sew(tip, pole, dt, at.y, hit);
    this.fresh = false;
    for (const name of ['position', 'normal']) this.geo.attributes[name].needsUpdate = true;
  }

  /** leva a malha do braço e da haste para onde eles apontam. */
  limb(root, arm, pole) {
    const { base, baseN, count, hand } = this;
    const pos = this.geo.attributes.position.array;
    const nor = this.geo.attributes.normal.array;
    const frame = (dir) => {
      // a peça foi feita apontando para −y
      const y = [-dir[0], -dir[1], -dir[2]];
      const side = Math.abs(y[1]) > 0.98 ? [1, 0, 0] : [0, 1, 0];
      let a = [y[1] * side[2] - y[2] * side[1], y[2] * side[0] - y[0] * side[2], y[0] * side[1] - y[1] * side[0]];
      const l = Math.hypot(...a);
      a = a.map((v) => v / l);
      return [a, y, [a[1] * y[2] - a[2] * y[1], a[2] * y[0] - a[0] * y[2], a[0] * y[1] - a[1] * y[0]]];
    };
    const A = frame(arm);
    const B = frame(pole);
    const fist = root.map((v, i) => v + arm[i] * BRACO);
    for (let i = 0; i < count; i++) {
      const own = i < hand ? A : B;
      const from = i < hand ? root : fist;
      const px = base[i * 3];
      const py = base[i * 3 + 1] + (i < hand ? 0 : BRACO);
      const pz = base[i * 3 + 2];
      for (let j = 0; j < 3; j++) {
        pos[i * 3 + j] = from[j] + own[0][j] * px + own[1][j] * py + own[2][j] * pz;
        nor[i * 3 + j] = own[0][j] * baseN[i * 3] + own[1][j] * baseN[i * 3 + 1] + own[2][j] * baseN[i * 3 + 2];
      }
    }
  }

  /** o tecido: pontos presos na haste por um lado e uns nos outros, puxados pelo vento, pelo ar e pelo peso. */
  sew(tip, pole, dt, floor, loose) {
    const { p, q } = this;
    const gapX = PANO[0] / (NX - 1);
    const gapY = PANO[1] / (NY - 1);
    const wind = this.view.G.uWind.value;
    if (this.fresh) {
      for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
        const o = (j * NX + i) * 3;
        p[o] = tip[0] - pole[0] * gapY * j + wind.x * gapX * i * 0.5;
        p[o + 1] = tip[1] - pole[1] * gapY * j - gapX * i * 0.8;
        p[o + 2] = tip[2] - pole[2] * gapY * j + wind.y * gapX * i * 0.5;
      }
      q.set(p);
    }
    const steps = this.fresh ? 40 : clamp(Math.round(dt * 120), 1, 6);
    const h = this.fresh ? 1 / 120 : Math.min(dt, 0.05) / steps;
    const pull = (a, b, rest) => {
      const dx = p[b] - p[a];
      const dy = p[b + 1] - p[a + 1];
      const dz = p[b + 2] - p[a + 2];
      const l = Math.hypot(dx, dy, dz) || 1e-6;
      const f = ((l - rest) / l) * 0.5;
      p[a] += dx * f;
      p[a + 1] += dy * f;
      p[a + 2] += dz * f;
      p[b] -= dx * f;
      p[b + 1] -= dy * f;
      p[b + 2] -= dz * f;
    };
    for (let n = 0; n < steps; n++) {
      const t = this.t + n * h;
      for (let j = 0; j < NY; j++) for (let i = loose ? 0 : 1; i < NX; i++) {
        const o = (j * NX + i) * 3;
        const gust = wind.z * (9 + 9 * noise2(t * 2.3 + i * 0.35, j * 0.3));
        const f = [wind.x * gust, -4.6 + noise2(t * 3.1, i * 0.5 + j * 0.2) * 3, wind.y * gust];
        for (let a = 0; a < 3; a++) {
          const v = (p[o + a] - q[o + a]) * 0.982;
          q[o + a] = p[o + a];
          p[o + a] += v + f[a] * h * h;
        }
        if (p[o + 1] < floor + 0.03) p[o + 1] = floor + 0.03;
      }
      for (let it = 0; it < 4; it++) {
        if (!loose) for (let j = 0; j < NY; j++) for (let a = 0; a < 3; a++) {
          const o = j * NX * 3 + a;
          p[o] = tip[a] - pole[a] * gapY * j;
          q[o] = p[o];
        }
        for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
          const o = (j * NX + i) * 3;
          if (i + 1 < NX) pull(o, o + 3, gapX);
          if (j + 1 < NY) pull(o, o + NX * 3, gapY);
          if (i + 2 < NX) pull(o, o + 6, gapX * 1.94);
        }
      }
    }
    this.cloth();
  }

  cloth() {
    const { p, count } = this;
    const pos = this.geo.attributes.position.array;
    const nor = this.geo.attributes.normal.array;
    const total = NX * NY;
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      const o = j * NX + i;
      const l = (i ? o - 1 : o) * 3;
      const r = (i + 1 < NX ? o + 1 : o) * 3;
      const u = (j ? o - NX : o) * 3;
      const d = (j + 1 < NY ? o + NX : o) * 3;
      const ax = p[r] - p[l];
      const ay = p[r + 1] - p[l + 1];
      const az = p[r + 2] - p[l + 2];
      const bx = p[d] - p[u];
      const by = p[d + 1] - p[u + 1];
      const bz = p[d + 2] - p[u + 2];
      const nx = ay * bz - az * by;
      const ny = az * bx - ax * bz;
      const nz = ax * by - ay * bx;
      const len = Math.hypot(nx, ny, nz) || 1;
      for (const side of [0, 1]) {
        const w = (count + side * total + o) * 3;
        const sign = side ? -1 : 1;
        // os dois lados ficam um fio afastados, para um não fazer sombra no outro
        const off = 0.004 * sign;
        pos[w] = p[o * 3] + (nx / len) * off;
        pos[w + 1] = p[o * 3 + 1] + (ny / len) * off;
        pos[w + 2] = p[o * 3 + 2] + (nz / len) * off;
        nor[w] = (nx / len) * sign;
        nor[w + 1] = (ny / len) * sign;
        nor[w + 2] = (nz / len) * sign;
      }
    }
  }

  dispose() {
    this.group.removeFromParent();
    this.shade.removeFromParent();
    this.geo.dispose();
    this.body.geo.dispose();
    retire(this.view.renderer, this.mats);
  }
}
