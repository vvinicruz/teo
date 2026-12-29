/** a garagem: guarda as malhas de cada modelo, pinta os quatro da corrida e o fantasma, e copia a física para o desenho. */
import * as THREE from '../../vendor/three-0.187.0.min.js';
import { montar } from '../modelos.js';
import { clamp, damp, lerp, smooth } from '../util.js';
import { adesivo } from '../visual.js';
import { MOTINHA } from './bike.js';
import { CARRO } from './car.js';
import { DEPTH_FS } from './glsl.js';
import { BODY_DEPTH_VS, BODY_VS, bodyFS } from './paint.js';
import { retire } from './textures.js';
import { CAMINHONETE } from './truck.js';
import { RODA_CARRO, WHEEL_DEPTH_VS, WHEEL_VS, wheelFS } from './wheel.js';

export const RIVAL_PAINTS = [
  { a: '#2546b8', b: '#e8ecf4', c: '#ffffff', rim: '#f0f0ee', num: '27', name: 'azul' },
  { a: '#eceef0', b: '#d3222a', c: '#ffffff', rim: '#2a2c30', num: '14', name: 'branco' },
  { a: '#c8202a', b: '#f4efe4', c: '#ffffff', rim: '#f0f0ee', num: '9', name: 'vermelho' },
];

/** o desenho de cada tipo de veículo. */
const MODELS = { carro: { ...CARRO, wheel: RODA_CARRO }, caminhonete: CAMINHONETE, moto: MOTINHA };
/** detalhe da malha: de perto (e de perto em aparelho simples), na corrida, e na sombra, no espelho e longe. */
const [FINE, PLAIN, RACE, LIGHT] = [0, 1, 2, 3];
/** malhas prontas nesta visita, da que está há mais tempo sem uso para a mais nova: trocar de percurso não esculpe de novo. */
const SHAPES = new Map();
const KEEP = 18;

/** `kit` = as peças de carroceria compradas, que entram na mesma malha. */
function shape(type, id, level, kit) {
  const key = `${type}/${id}/${level}/${kit}`;
  const geo = SHAPES.get(key) ?? MODELS[type].build(MODELS[type].cells[level], id, kit);
  SHAPES.delete(key);
  SHAPES.set(key, geo);
  return geo;
}

/** as duas rodas de cada tipo: a inteira e a simples. */
const WHEELS = new Map();
function wheelsOf(type) {
  if (!WHEELS.has(type)) WHEELS.set(type, [false, true].map(MODELS[type].wheel.build));
  return WHEELS.get(type);
}

/** quem é quem na lista: o jogador, os três rivais e o fantasma. */
export const GHOST = 4;
/** quanto o fantasma some: ele é um aviso de onde você estava, não um carro na pista. */
const FAINT = 0.6;

const col = (hex) => {
  const c = new THREE.Color(hex); // converte de srgb para linear
  return new THREE.Vector3(c.r, c.g, c.b);
};

/** textos do veículo: nome grande, nome pequeno, número e placa. e o adesivo, com a borda branca de quem foi recortado. */
function textAtlas(name, number, badge) {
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
  x.save();
  x.translate(768 + 7, 256 + 7);
  x.scale(1.14, 1.14);
  x.lineJoin = 'round';
  x.lineWidth = 9;
  x.strokeStyle = '#fff';
  const art = adesivo(badge).art.map(([color, d]) => [color, new Path2D(d)]);
  for (const [, d] of art) x.stroke(d);
  for (const [color, d] of art) {
    x.fillStyle = color;
    x.fill(d);
  }
  x.restore();
  const t = new THREE.CanvasTexture(c);
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = 4;
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

/** daqui para longe, em metros, o rival troca para a malha simples. */
const AFAR = 17;

const DIRT = { serra: [0.8, 0.84, 0.9], mata: [0.2, 0.092, 0.046], chapada: [0.5, 0.28, 0.16], rio: [0.3, 0.27, 0.22] };

export class Garage {
  /**
   * cria os veículos da corrida. `type` = carro, caminhonete ou moto; `mapIndex` escolhe os materiais; `looks` = cores,
   * nome, número e modelo de cada um, com o fantasma por último.
   */
  constructor(view, mapId, mapIndex, { heads, type }, looks) {
    this.view = view;
    this.type = type;
    this.kind = montar(type);
    const { kind } = this;
    this.group = new THREE.Group();
    this.shade = new THREE.Group();
    this.back = new THREE.Group();
    view.main.add(this.group);
    view.casters.add(this.shade);
    view.mirrored.add(this.back);
    const { G, own, q } = view;
    const model = MODELS[type];
    this.model = model;
    const defines = { MAP: mapIndex, BLOCKERS: q.blockers, TAPS: q.taps, ...(heads ? { HEADS: heads } : {}) };
    const bones = model.bones ? { RIG: model.bones } : {};
    this.level = q.tex >= 1024 ? FINE : PLAIN;
    const fragmentShader = bodyFS(model.paint);
    const pairs = kind.spec.half ? 4 : 2;
    this.dirt = { value: new THREE.Vector3(...DIRT[mapId]) };
    this.cars = looks.map((look, i) => {
      const u = {
        uModel: { value: new THREE.Matrix4() }, uPrevModel: { value: new THREE.Matrix4() }, uText: { value: null },
        uColA: { value: new THREE.Vector3() }, uColB: { value: new THREE.Vector3() }, uColC: { value: new THREE.Vector3() }, uBrake: { value: 0 }, uLampOn: { value: 0 },
        uGhost: { value: 0 }, uSoul: { value: i === GHOST ? 1 : 0 }, uKind: { value: i === GHOST ? 0 : i }, uForm: { value: 0 }, uDirt: { value: 0.1 }, uDirtCol: this.dirt,
        uArt: { value: 0 }, uBadge: { value: 0 },
      };
      const rig = model.rig ? new model.rig(kind) : null;
      if (rig) Object.assign(u, { uBone: { value: rig.bones }, uBlind: { value: 0 }, uHide: { value: model.hide.map((h) => new THREE.Vector4(...h)) } });
      const mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: BODY_VS, fragmentShader, defines: { ...defines, ...bones }, uniforms: { ...G, ...own, ...u } });
      const mesh = new THREE.Mesh(undefined, mat);
      mesh.frustumCulled = false;
      this.group.add(mesh);
      const twin = new THREE.Mesh(undefined, mat);
      twin.frustumCulled = false;
      this.back.add(twin);
      const dm = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { uModel: u.uModel, ...(rig ? { uBone: u.uBone } : {}) }, defines: bones, fragmentShader: DEPTH_FS, vertexShader: BODY_DEPTH_VS,
      });
      const cast = new THREE.Mesh(undefined, dm);
      cast.frustumCulled = false;
      this.shade.add(cast);
      const car = {
        u, mesh, twin, cast, mat, dm, look, rig, text: null, rim: null,
        wheels: Array.from({ length: pairs }, () => ({ m: new THREE.Matrix4(), p: new THREE.Matrix4() })), first: true,
      };
      this.dye(car, i);
      this.fit(car, i);
      return car;
    });
    this.sweep();
    const count = looks.length * pairs;
    const wheels = (base) => {
      const geo = new THREE.InstancedBufferGeometry();
      geo.index = base.index;
      for (const [k, a] of Object.entries(base.attributes)) geo.setAttribute(k, a);
      for (const [k, n] of [['iM', 16], ['iPrev', 16], ['iC', 4]]) geo.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(count * n), n).setUsage(THREE.DynamicDrawUsage));
      geo.instanceCount = count;
      return geo;
    };
    const wheel = (geo, material, parent) => {
      const m = new THREE.Mesh(geo, material);
      m.frustumCulled = false;
      parent.add(m);
      return m;
    };
    const twinOf = (geo) => {
      const g = new THREE.InstancedBufferGeometry();
      g.index = geo.index;
      for (const [k, a] of Object.entries(geo.attributes)) g.setAttribute(k, a);
      g.instanceCount = count;
      return g;
    };
    // roda inteira para quem está perto. a simples guarda todas, com as de longe na frente da fila
    const [whole, slim] = wheelsOf(type);
    this.whole = wheels(whole);
    this.slim = wheels(slim);
    this.wheelDirt = { value: 0.2 };
    const wmat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: WHEEL_VS, fragmentShader: wheelFS(model.wheel), defines, uniforms: { ...G, uDirt: this.wheelDirt, uDirtCol: this.dirt }, side: THREE.DoubleSide,
    });
    this.wheels = wheel(this.whole, wmat, this.group);
    this.wheelsFar = wheel(this.slim, wmat, this.group);
    this.wheelTwin = wheel(twinOf(this.slim), wmat, this.back);
    const wdm = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, fragmentShader: DEPTH_FS, vertexShader: WHEEL_DEPTH_VS });
    this.wheelCast = wheel(twinOf(this.slim), wdm, this.shade);
    // o sol passa entre os raios da moto: a sombra leva só o pneu e o aro
    if (model.wheel.airy) this.wheelCast.geometry.setDrawRange(0, slim.userData.solid);
    this.show(true);
    this.tmp = { v: new THREE.Vector3(), e: new THREE.Euler(0, 0, 0, 'YXZ'), q: new THREE.Quaternion(), p: new THREE.Vector3(), one: new THREE.Vector3(1, 1, 1), m: new THREE.Matrix4(), m2: new THREE.Matrix4() };
  }

  /** esconde todos enquanto os shaders deles ainda estão sendo preparados. */
  show(on) {
    for (const g of [this.group, this.shade, this.back]) g.visible = on;
    if (on) this.view.own.uFoot.value.set(...this.cars[0].foot);
  }

  /** põe no carro `i` as malhas e as medidas do modelo dele. */
  fit(c, i) {
    const { type, model, kind } = this;
    const { spec, model: id } = montar(type, c.look.model);
    const line = model.lines?.[id];
    const kit = (c.look.kit ?? []).join('+');
    c.id = `${id}/${kit}`;
    // só o jogador é visto de perto. o fantasma, nunca
    c.fine = i === 0 ? shape(type, id, this.level, kit) : null;
    c.coarse = shape(type, id, RACE, kit);
    c.light = shape(type, id, LIGHT, kit);
    c.mesh.geometry = c.fine ?? c.coarse;
    c.twin.geometry = c.light;
    c.cast.geometry = c.light;
    c.u.uForm.value = line?.form ?? 0;
    c.lamp = line?.lamp ?? model.lamp;
    c.tail = line?.tail ?? model.tail;
    c.foot = line?.foot ?? model.foot;
    c.style = c.look.style ?? line?.rim ?? 0;
    c.tyre = spec.wheel;
    c.size = spec.wheel / kind.spec.wheel;
    // o rival anda com a física do modelo de fábrica: as rodas dele vão para onde ficam as deste desenho
    const rival = i > 0 && i < GHOST;
    c.shift = rival ? [spec.half - kind.spec.half, spec.front - kind.spec.front, kind.spec.rear - spec.rear] : [0, 0, 0];
  }

  /** troca o modelo ou as peças de carroceria do carro `i`. só as malhas mudam: os shaders são os mesmos, então não engasga. */
  refit(i, look) {
    const c = this.cars[i];
    c.look = look;
    c.style = look.style ?? this.model.lines?.[look.model]?.rim ?? 0;
    if (c.id === `${look.model}/${(look.kit ?? []).join('+')}`) return;
    this.fit(c, i);
    c.first = true;
    if (i === 0) this.view.own.uFoot.value.set(...c.foot);
    this.sweep();
  }

  /** joga fora as malhas de modelos que só foram olhados na garagem. */
  sweep() {
    const used = new Set(this.cars.flatMap((c) => [c.fine, c.coarse, c.light]));
    for (const [key, geo] of SHAPES) {
      if (SHAPES.size <= KEEP) break;
      if (used.has(geo)) continue;
      SHAPES.delete(key);
      geo.dispose();
    }
  }

  /** cores, desenho, adesivo, textos, rodas e a luz embaixo do carro `i`. */
  dye(c, i) {
    const { u, look } = c;
    const { name, num, badge = 'nenhum' } = look;
    u.uColA.value.copy(col(look.a));
    u.uColB.value.copy(col(look.b));
    u.uColC.value.copy(col(look.c));
    u.uArt.value = look.art ?? 0;
    u.uBadge.value = badge === 'nenhum' ? 0 : 1;
    c.rim = col(look.rim);
    const words = `${name}|${num}|${badge}`;
    if (c.words !== words) {
      c.words = words;
      c.text?.dispose();
      c.text = textAtlas(name, num, badge);
      u.uText.value = c.text;
    }
    if (i === 0) {
      const n = look.glow ? col(look.glow) : null;
      this.view.own.uNeon.value.set(n?.x ?? 0, n?.y ?? 0, n?.z ?? 0, n ? 1.6 / (this.view.light?.preset.exposure ?? 1) : 0);
    }
  }

  /** troca a aparência no menu, e o modelo quando for outro. */
  repaint(i, look) {
    this.refit(i, look);
    this.dye(this.cars[i], i);
  }

  /** ponto do mundo preso ao veículo `i`, na pose `c`: [direita, altura, frente] em metros. */
  point(c, [r, h, f], i = 0) {
    const { e, q } = this.tmp;
    e.set(c.pitch, c.yaw, c.roll + (this.cars[i].rig?.sway ?? 0));
    const p = new THREE.Vector3(-r, h, f).applyQuaternion(q.setFromEuler(e));
    return p.set(p.x + c.x, p.y + c.y, p.z + c.z);
  }

  /** põe na fila `slot` a roda que está em tmp.m, com a posição de antes em tmp.m2. */
  queue(geo, slot, rim, spin) {
    const { iM, iPrev, iC } = geo.attributes;
    iM.array.set(this.tmp.m.elements, slot * 16);
    iPrev.array.set(this.tmp.m2.elements, slot * 16);
    const o = slot * 4;
    iC.array[o] = rim.x;
    iC.array[o + 1] = rim.y;
    iC.array[o + 2] = rim.z;
    iC.array[o + 3] = spin;
  }

  /**
   * copia a física para o desenho. quem não tem pose (no treino, os rivais) some. `ghost` = transparência do jogador logo
   * depois de voltar para a pista, `inside` = a câmera está no capacete dele, `close` = a cena é para olhar o veículo de perto.
   */
  update(poses, dt, { lamps = 1, ghost = 0, inside = false, close: showy = false } = {}) {
    const eye = this.view.camera.position;
    const { whole, slim } = this;
    const { v, e, q, p, one, m, m2 } = this.tmp;
    const { G, light } = this.view;
    const { model } = this;
    const [close, clear] = model.near ?? [2.6, 4.6];
    if (model.hide) this.cars[0].u.uBlind.value = inside ? 1 : 0;
    let nearby = 0;
    let away = 0;
    const pairs = this.cars[0].wheels.length;
    // o fantasma não faz sombra nem reflexo: as rodas dele ficam fora da fila que serve aos dois
    const total = pairs * poses.reduce((n, c, i) => n + (c && i < GHOST ? 1 : 0), 0);
    this.cars.forEach((k, i) => {
      const c = poses[i];
      const phantom = i === GHOST;
      k.mesh.visible = !!c;
      k.twin.visible = !!c && !phantom;
      k.cast.visible = !!c && !phantom;
      if (!c) {
        k.first = true;
        if (!phantom) for (const n of ['uHeadP', 'uTail']) G[n].value[i].set(0, 0, 0, 0);
        return;
      }
      const u = k.u;
      const far = Math.hypot(c.x - eye.x, c.y - eye.y, c.z - eye.z);
      const simple = far > AFAR;
      k.mesh.geometry = simple ? k.light : i === 0 && (showy || far < 5) ? k.fine : k.coarse;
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
      // o fantasma some de vez quando está em cima de você
      const me = poses[0];
      const see = i === 0 ? ghost : phantom ? 1 - (1 - FAINT) * smooth(3, 8, Math.hypot(c.x - me.x, c.z - me.z)) : near;
      u.uGhost.value = see;
      if (see > 0.98) k.mesh.visible = false;
      u.uDirt.value = c.dirt;
      const M = u.uModel.value;
      k.rig?.update(c, M, dt, k.first);
      if (!phantom) {
        v.set(0, 0, 1).transformDirection(M);
        G.uHeadD.value[i].set(v.x, v.y - 0.035, v.z, 0);
        v.fromArray(k.lamp).applyMatrix4(M);
        // farol de rival longe mal clareia o que se vê daqui: apaga aos poucos e sai da conta
        G.uHeadP.value[i].set(v.x, v.y, v.z, i ? lamps * (1 - smooth(95, 140, far)) : lamps);
        v.fromArray(k.tail).applyMatrix4(M);
        G.uTail.value[i].set(v.x, v.y, v.z, far > 70 ? 0 : (0.3 + u.uBrake.value * 0.95) * lamps * (light?.preset.night ? 1 : 0));
      }
      const [side, front, rear] = k.shift;
      for (let w = 0; w < pairs; w++) {
        const s = c.wheels[w];
        const W = k.wheels[w];
        W.p.copy(W.m);
        if (k.rig) {
          // moto: a roda anda presa no garfo ou na balança e deita junto com o quadro
          m.multiplyMatrices(M, k.rig.hubs[w]).multiply(m2.makeRotationX(s.angle));
        } else {
          const left = w % 2 === 0;
          // posição no chassi, altura vinda da suspensão
          if (c.solid) m.makeRotationFromQuaternion(q).multiply(m2.makeRotationY(w < 2 ? c.steer : 0));
          else m.makeRotationFromEuler(e.set(0, c.yaw + (w < 2 ? c.steer : 0), c.roll * 0.6));
          m2.makeRotationX(s.angle);
          m.multiply(m2);
          m.multiply(m2.makeScale(left ? 1 : -1, k.size, left ? k.size : -k.size));
          // da roda da física para a roda deste modelo, no plano do chassi
          v.set(left ? side : -side, c.solid ? k.tyre : 0, w < 2 ? front : rear).applyQuaternion(q);
          m.setPosition(s.x + v.x, s.y + v.y + (c.solid ? 0 : k.tyre), s.z + v.z);
        }
        W.m.copy(m);
        if (k.first) W.p.copy(m);
        // giro muito rápido viraria serrilhado no desfoque: usa só o deslocamento
        m2.copy(m).setPosition(W.p.elements[12], W.p.elements[13], W.p.elements[14]);
        // o canto da matriz leva o desenho do aro (inteiro, com 8 a mais no fantasma) e a transparência (fração)
        m2.elements[15] = 1 + (phantom ? 8 : k.style) + Math.min(see, 1) * 0.99;
        if (phantom) {
          if (k.mesh.visible) this.queue(whole, nearby++, k.rim, s.spin);
        } else if (simple) this.queue(slim, away++, k.rim, s.spin);
        else {
          this.queue(whole, nearby++, k.rim, s.spin);
          this.queue(slim, total - nearby, k.rim, s.spin);
        }
      }
      k.first = false;
    });
    this.wheelTwin.geometry.instanceCount = total;
    this.wheelCast.geometry.instanceCount = total;
    this.wheelDirt.value = lerp(0.2, 1, clamp(poses[0].dirt, 0, 1));
    for (const g of [whole, slim]) for (const k of ['iM', 'iPrev', 'iC']) g.attributes[k].needsUpdate = true;
    whole.instanceCount = nearby;
    slim.instanceCount = away;
    this.wheels.visible = nearby > 0;
    this.wheelsFar.visible = away > 0;
  }

  dispose() {
    for (const g of [this.group, this.shade, this.back]) g.removeFromParent();
    const wheels = [this.wheels, this.wheelsFar, this.wheelTwin, this.wheelCast];
    for (const c of this.cars) c.text.dispose();
    for (const w of wheels) w.geometry.dispose();
    retire(this.view.renderer, new Set([...this.cars.flatMap((c) => [c.mat, c.dm]), ...wheels.map((w) => w.material)]));
    for (const k of ['uHeadP', 'uHeadD', 'uTail']) this.view.G[k].value.forEach((v) => v.set(0, 0, 0, 0));
  }
}
