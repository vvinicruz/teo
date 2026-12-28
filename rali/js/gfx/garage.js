/** a garagem: guarda os modelos dos três veículos, pinta os quatro da corrida e copia a física para o desenho. */
import * as THREE from '../../vendor/three-0.187.0.min.js';
import { clamp, damp, lerp, smooth } from '../util.js';
import { MOTINHA } from './bike.js';
import { CARRO } from './car.js';
import { DEPTH_FS } from './flora.js';
import { BODY_DEPTH_VS, BODY_VS, bodyFS } from './paint.js';
import { CAMINHONETE } from './truck.js';
import { RODA_CARRO, WHEEL_DEPTH_VS, WHEEL_VS, wheelFS } from './wheel.js';

export const PAINTS = [
  { id: 'limao', name: 'limão', a: '#7ed321', b: '#16341a', c: '#f2f5ea', rim: '#f4f4f0' },
  { id: 'laranja', name: 'laranja', a: '#ff6a13', b: '#20242c', c: '#fff4e4', rim: '#f4f4f0' },
  { id: 'amarelo', name: 'amarelo', a: '#ffc400', b: '#12306b', c: '#ffffff', rim: '#e9b200' },
  { id: 'turquesa', name: 'turquesa', a: '#17c3b2', b: '#0d2f47', c: '#fdf6e8', rim: '#f4f4f0' },
  { id: 'preto', name: 'preto', a: '#1b1d22', b: '#c9a24b', c: '#f3ead6', rim: '#c9a24b' },
];
export const RIVAL_PAINTS = [
  { a: '#2546b8', b: '#e8ecf4', c: '#ffffff', rim: '#f0f0ee', num: '27', name: 'azul' },
  { a: '#eceef0', b: '#d3222a', c: '#ffffff', rim: '#2a2c30', num: '14', name: 'branco' },
  { a: '#c8202a', b: '#f4efe4', c: '#ffffff', rim: '#f0f0ee', num: '9', name: 'vermelho' },
];

/** o desenho de cada veículo de veiculos.js. */
const MODELS = { carro: { ...CARRO, wheel: RODA_CARRO }, caminhonete: CAMINHONETE, moto: MOTINHA };
/** malhas já esculpidas nesta visita: trocar de veículo ou de percurso não esculpe de novo. */
const SHAPES = new Map();

/** esculpe (uma vez só) as malhas de um veículo: a fina do jogador, a leve dos rivais e das sombras, e a roda. */
function shapes(id, fine) {
  const key = `${id}/${fine}`;
  if (!SHAPES.has(key)) {
    const { build, cells, wheel } = MODELS[id];
    SHAPES.set(key, { fine: build(fine ? cells[0] : cells[1]), coarse: build(cells[2]), wheel: wheel.build() });
  }
  return SHAPES.get(key);
}

const col = (hex) => {
  const c = new THREE.Color(hex); // converte de srgb para linear
  return new THREE.Vector3(c.r, c.g, c.b);
};

/** textos do veículo: nome grande, nome pequeno, número e placa. */
function textAtlas(name, number) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const x = c.getContext('2d');
  x.fillStyle = '#fff';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  const fit = (text, cx, cy, w, h, weight, spacing = 0) => {
    let size = h;
    x.letterSpacing = `${spacing}px`;
    do {
      x.font = `${weight} ${size}px "Archivo", "Arial Black", "Helvetica Neue", Arial, sans-serif`;
      size -= 2;
    } while (x.measureText(text).width > w && size > 10);
    x.fillText(text, cx, cy + h * 0.04);
  };
  fit(name, 512, 128, 880, 168, 800, 26); // metade de cima: aerofólio
  fit(name, 256, 352, 490, 58, 800, 8); // nome pequeno
  fit(number, 640, 384, 236, 236, 900); // número da porta
  fit(number, 896, 450, 232, 112, 800, 8); // placa
  const t = new THREE.CanvasTexture(c);
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = 8;
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

const DIRT = { serra: [0.8, 0.84, 0.9], mata: [0.2, 0.092, 0.046], chapada: [0.5, 0.28, 0.16] };

export class Garage {
  /** cria os quatro veículos da corrida. `kind` = qual deles, de veiculos.js; `mapIndex` escolhe os materiais. */
  constructor(view, mapId, mapIndex, { heads, kind }, looks) {
    this.view = view;
    this.kind = kind;
    this.group = new THREE.Group();
    this.shade = new THREE.Group();
    this.back = new THREE.Group();
    view.main.add(this.group);
    view.casters.add(this.shade);
    view.mirrored.add(this.back);
    const { G, own, q } = view;
    const model = MODELS[kind.id];
    this.model = model;
    const defines = { MAP: mapIndex, BLOCKERS: q.blockers, TAPS: q.taps, ...(heads ? { HEADS: 1 } : {}) };
    const bones = model.bones ? { RIG: model.bones } : {};
    const shape = shapes(kind.id, q.tex >= 1024);
    this.shape = shape;
    const fragmentShader = bodyFS(model.paint);
    const pairs = kind.spec.half ? 4 : 2;
    this.dirt = { value: new THREE.Vector3(...DIRT[mapId]) };
    this.cars = looks.map((look, i) => {
      const u = {
        uModel: { value: new THREE.Matrix4() }, uPrevModel: { value: new THREE.Matrix4() }, uText: { value: null },
        uColA: { value: col(look.a) }, uColB: { value: col(look.b) }, uColC: { value: col(look.c) }, uBrake: { value: 0 }, uLampOn: { value: 0 },
        uGhost: { value: 0 }, uKind: { value: i }, uDirt: { value: 0.1 }, uDirtCol: this.dirt,
      };
      const rig = model.rig ? new model.rig(kind) : null;
      if (rig) Object.assign(u, { uBone: { value: rig.bones }, uBlind: { value: 0 }, uHide: { value: model.hide.map((h) => new THREE.Vector4(...h)) } });
      const mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: BODY_VS, fragmentShader, defines: { ...defines, ...bones }, uniforms: { ...G, ...own, ...u } });
      const geo = i === 0 ? shape.fine : shape.coarse;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      this.group.add(mesh);
      const twin = new THREE.Mesh(shape.coarse, mat);
      twin.frustumCulled = false;
      this.back.add(twin);
      const dm = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { uModel: u.uModel, ...(rig ? { uBone: u.uBone } : {}) }, defines: bones, fragmentShader: DEPTH_FS, vertexShader: BODY_DEPTH_VS,
      });
      const cast = new THREE.Mesh(shape.coarse, dm);
      cast.frustumCulled = false;
      this.shade.add(cast);
      const car = {
        u, mesh, twin, cast, mat, dm, look, rig, text: null, rim: col(look.rim),
        wheels: Array.from({ length: pairs }, () => ({ m: new THREE.Matrix4(), p: new THREE.Matrix4() })), first: true,
      };
      this.setText(car, look.name, look.num);
      return car;
    });
    const count = looks.length * pairs;
    const wg = new THREE.InstancedBufferGeometry();
    wg.index = shape.wheel.index;
    for (const [k, a] of Object.entries(shape.wheel.attributes)) wg.setAttribute(k, a);
    this.wm = new THREE.InstancedBufferAttribute(new Float32Array(count * 16), 16).setUsage(THREE.DynamicDrawUsage);
    this.wp = new THREE.InstancedBufferAttribute(new Float32Array(count * 16), 16).setUsage(THREE.DynamicDrawUsage);
    this.wc = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage);
    wg.setAttribute('iM', this.wm);
    wg.setAttribute('iPrev', this.wp);
    wg.setAttribute('iC', this.wc);
    wg.instanceCount = count;
    this.wheelDirt = { value: 0.2 };
    const wmat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: WHEEL_VS, fragmentShader: wheelFS(model.wheel), defines, uniforms: { ...G, uDirt: this.wheelDirt, uDirtCol: this.dirt }, side: THREE.DoubleSide,
    });
    this.wheels = new THREE.Mesh(wg, wmat);
    this.wheels.frustumCulled = false;
    this.group.add(this.wheels);
    const wback = new THREE.Mesh(wg, wmat);
    wback.frustumCulled = false;
    this.back.add(wback);
    const wdm = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, fragmentShader: DEPTH_FS, vertexShader: WHEEL_DEPTH_VS });
    let sg = wg;
    if (model.wheel.airy) {
      // o sol passa entre os raios: a sombra leva só o pneu e o aro
      sg = new THREE.InstancedBufferGeometry();
      sg.index = wg.index;
      sg.setAttribute('position', wg.attributes.position);
      sg.setAttribute('iM', this.wm);
      sg.instanceCount = count;
      sg.setDrawRange(0, shape.wheel.userData.solid);
    }
    this.wheelCast = new THREE.Mesh(sg, wdm);
    this.wheelCast.frustumCulled = false;
    this.shade.add(this.wheelCast);
    this.show(true);
    this.tmp = { e: new THREE.Euler(0, 0, 0, 'YXZ'), q: new THREE.Quaternion(), p: new THREE.Vector3(), one: new THREE.Vector3(1, 1, 1), m: new THREE.Matrix4(), m2: new THREE.Matrix4() };
  }

  /** esconde os quatro enquanto os shaders deles ainda estão sendo preparados. */
  show(on) {
    for (const g of [this.group, this.shade, this.back]) g.visible = on;
    if (on) this.view.own.uFoot.value.set(...this.model.foot);
  }

  setText(car, name, num) {
    car.text?.dispose();
    car.text = textAtlas(name, num);
    car.u.uText.value = car.text;
  }

  /** troca a pintura do jogador no menu. */
  repaint(i, look) {
    const c = this.cars[i];
    c.look = look;
    c.u.uColA.value.copy(col(look.a));
    c.u.uColB.value.copy(col(look.b));
    c.u.uColC.value.copy(col(look.c));
    c.rim = col(look.rim);
    this.setText(c, look.name, look.num);
  }

  /** ponto do mundo preso ao veículo `i`, na pose `c`: [direita, altura, frente] em metros. */
  point(c, [r, h, f], i = 0) {
    const { e, q } = this.tmp;
    e.set(c.pitch, c.yaw, c.roll + (this.cars[i].rig?.sway ?? 0));
    const p = new THREE.Vector3(-r, h, f).applyQuaternion(q.setFromEuler(e));
    return p.set(p.x + c.x, p.y + c.y, p.z + c.z);
  }

  /**
   * copia a física para o desenho. `ghost` = transparência do jogador logo depois de voltar para a pista,
   * `inside` = a câmera está no capacete dele.
   */
  update(poses, dt, { lamps = 1, ghost = 0, inside = false } = {}) {
    const eye = this.view.camera.position;
    const { e, q, p, one, m, m2 } = this.tmp;
    const { G, light } = this.view;
    const { model, kind } = this;
    const [close, clear] = model.near ?? [2.6, 4.6];
    const tyre = kind.spec.wheel;
    if (model.hide) this.cars[0].u.uBlind.value = inside ? 1 : 0;
    poses.forEach((c, i) => {
      const k = this.cars[i];
      const u = k.u;
      u.uPrevModel.value.copy(u.uModel.value);
      // a primeira pose vale já no primeiro quadro, sem borrão de quem acabou de aparecer
      if (k.first) k.rig?.update(c, u.uModel.value, dt, true);
      e.set(c.pitch, c.yaw, c.roll + (k.rig?.sway ?? 0));
      q.setFromEuler(e);
      p.set(c.x, c.y, c.z);
      u.uModel.value.compose(p, q, one);
      if (k.first) u.uPrevModel.value.copy(u.uModel.value);
      u.uBrake.value = damp(u.uBrake.value, c.brake ? 1 : 0, 22, dt);
      u.uLampOn.value = lamps;
      // rival entre a câmera e o carro fica translúcido, para ninguém dirigir às cegas
      const near = i === 0 ? 0 : 0.86 * (1 - smooth(close, clear, Math.hypot(c.x - eye.x, c.z - eye.z)));
      const see = i === 0 ? ghost : near;
      u.uGhost.value = see;
      u.uDirt.value = c.dirt;
      const M = u.uModel.value;
      k.rig?.update(c, M, dt, k.first);
      const f = new THREE.Vector3(0, 0, 1).transformDirection(M);
      const hp = new THREE.Vector3(...model.lamp).applyMatrix4(M);
      G.uHeadP.value[i].set(hp.x, hp.y, hp.z, lamps);
      G.uHeadD.value[i].set(f.x, f.y - 0.035, f.z, 0);
      const tp = new THREE.Vector3(...model.tail).applyMatrix4(M);
      G.uTail.value[i].set(tp.x, tp.y, tp.z, (0.3 + u.uBrake.value * 0.95) * lamps * (light?.preset.night ? 1 : 0));
      const n = k.wheels.length;
      for (let w = 0; w < n; w++) {
        const s = c.wheels[w];
        const slot = i * n + w;
        const W = k.wheels[w];
        W.p.copy(W.m);
        if (k.rig) {
          // moto: a roda anda presa no garfo ou na balança e deita junto com o quadro
          m.multiplyMatrices(M, k.rig.hubs[w]).multiply(m2.makeRotationX(s.angle));
        } else {
          const left = w % 2 === 0;
          // posição no chassi, altura vinda da suspensão
          m.makeRotationFromEuler(e.set(0, c.yaw + (w < 2 ? c.steer : 0), c.roll * 0.6));
          m2.makeRotationX(s.angle);
          m.multiply(m2);
          if (!left) m.multiply(m2.makeScale(-1, 1, -1));
          m.setPosition(s.x, s.y + tyre, s.z);
        }
        W.m.copy(m);
        if (k.first) W.p.copy(m);
        this.wm.array.set(m.elements, slot * 16);
        // giro muito rápido viraria serrilhado no desfoque: usa só o deslocamento
        m2.copy(m).setPosition(W.p.elements[12], W.p.elements[13], W.p.elements[14]);
        m2.elements[15] = 1 + see;
        this.wp.array.set(m2.elements, slot * 16);
        this.wc.array.set([k.rim.x, k.rim.y, k.rim.z, s.spin], slot * 4);
      }
      k.first = false;
    });
    this.wheelDirt.value = lerp(0.2, 1, clamp(poses[0].dirt, 0, 1));
    this.wm.needsUpdate = true;
    this.wp.needsUpdate = true;
    this.wc.needsUpdate = true;
  }

  dispose() {
    for (const g of [this.group, this.shade, this.back]) g.removeFromParent();
    for (const c of this.cars) {
      c.mat.dispose();
      c.dm.dispose();
      c.text.dispose();
    }
    this.wheels.geometry.dispose();
    this.wheels.material.dispose();
    this.wheelCast.geometry.dispose();
    this.wheelCast.material.dispose();
    for (const k of ['uHeadP', 'uHeadD', 'uTail']) this.view.G[k].value.forEach((v) => v.set(0, 0, 0, 0));
  }
}
