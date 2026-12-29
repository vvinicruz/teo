/** maestro do desenho: junta sombras, espelho, cena e pós-processamento, e regula a qualidade sozinho. */
import * as THREE from '../../vendor/three-0.187.0.min.js';
import { PACK } from './glsl.js';
import { Quad, fsMat, makeNoise } from './textures.js';
import { SKY_BG_FS, SKY_BG_VS, Sky } from './sky.js';
import { Post, lean } from './post.js';
import { Trails } from './trails.js';
import { Regulador } from '../ritmo.js';
import { clamp } from '../util.js';

/** níveis de qualidade. o jogo começa num deles e ajusta a resolução conforme o aparelho aguenta. */
export const QUALITY = {
  leve: { tex: 512, dome: 1024, shadow: 1024, blockers: 4, taps: 6, ao: 7, vol: 10, blur: 6, max: 1.0, min: 0.5, mirror: 0.35, trees: 0.7 },
  media: { tex: 1024, dome: 2048, shadow: 2048, blockers: 6, taps: 9, ao: 10, vol: 14, blur: 8, max: 1.5, min: 0.62, mirror: 0.5, trees: 1 },
  alta: { tex: 1024, dome: 2048, shadow: 2048, blockers: 8, taps: 14, ao: 14, vol: 20, blur: 12, max: 2.0, min: 0.8, mirror: 0.6, trees: 1.25 },
};

const v3 = () => ({ value: new THREE.Vector3() });
const v4 = (a = 0, b = 0, c = 0, d = 0) => ({ value: new THREE.Vector4(a, b, c, d) });
const list4 = (n) => ({ value: Array.from({ length: n }, () => new THREE.Vector4(0, 0, 0, 0)) });

export function sharedUniforms() {
  return {
    uSunDir: v3(), uSunCol: v3(), uSH: { value: Array.from({ length: 9 }, () => new THREE.Vector3()) }, uBounce: v3(),
    uTreeline: { value: 1 }, uTime: { value: 0 }, uPass: { value: 0 }, uFog: v4(), uFog2: v4(),
    uFxA: { value: new Array(12).fill(1) }, uFxB: { value: new Array(12).fill(1) }, uWave: v4(0, 0, 0, -1),
    uShadow0: { value: null }, uShadow1: { value: null }, uShadowD0: { value: null }, uShadowD1: { value: null },
    uShadowM0: { value: new THREE.Matrix4() }, uShadowM1: { value: new THREE.Matrix4() }, uShadowS0: v4(), uShadowS1: v4(),
    uSoft: { value: 0.012 }, uLightX: v3(), uLightY: v3(), uNoise: { value: null }, uSky: { value: null },
    uHeadP: list4(4), uHeadD: list4(4), uTail: list4(4), uHeadOn: { value: 1 }, uPrevVP: { value: new THREE.Matrix4() },
    uEye: v3(), uWind: v4(), uFlat: { value: 3 }, uCity: v4(),
  };
}

/** passa o pedaço do mapa parado que está em volta do jogador para o mapa deste quadro, texel por texel. */
const ROLL_FS = `precision highp float; precision highp int;
uniform highp sampler2D uMap;
uniform ivec4 uAt;  // canto da janela dentro da textura, que dá a volta, e o tamanho dela
uniform vec2 uDeep; // do alcance do percurso inteiro para o da janela
out vec4 o;
${PACK}
void main() {
  ivec2 t = ivec2(gl_FragCoord.xy) + uAt.xy;
  t -= uAt.zw * ivec2(greaterThanEqual(t, uAt.zw));
  vec3 e = texelFetch(uMap, t, 0).rgb;
  float d = 1.0;
  if (e.x < 1.0) d = clamp((e.x + e.y / 255.0 + e.z / 65025.0) * uDeep.x + uDeep.y, 0.0, 1.0);
  gl_FragDepth = d;
  o = pack2(d);
}`;
const turn = (i, n) => ((i % n) + n) % n;

/**
 * mapa de sombra em duas camadas. árvore, pedra e chão não andam: a sombra deles fica em `still`, um mapa um pouco
 * maior que a janela e que dá a volta, e só a faixa nova é desenhada quando a corrida avança. a cada quadro `rt`
 * recebe uma cópia da janela, e quem se mexe entra por cima.
 */
class Cascade {
  constructor(w, h, room) {
    this.w = w;
    this.h = h;
    this.W = w + room;
    this.H = h + room;
    this.room = room;
    this.rt = new THREE.WebGLRenderTarget(w, h, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true });
    const d = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    d.minFilter = THREE.LinearFilter;
    d.magFilter = THREE.LinearFilter;
    d.compareFunction = THREE.LessEqualCompare;
    this.rt.depthTexture = d;
    this.still = new THREE.WebGLRenderTarget(this.W, this.H, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true });
    this.still.scissorTest = true;
    const cam = () => {
      const c = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      c.matrixAutoUpdate = false;
      return c;
    };
    this.cam = cam();
    this.lens = cam();
    this.center = new THREE.Vector3();
    this.forget();
  }

  /** esquece o mapa parado: mudou de percurso. */
  forget() {
    this.at = null;
    this.stamp = -99;
    this.queue = [];
  }

  /** câmera do sol: centro em (a, b) metros, `top` = altura no eixo do sol. */
  point(cam, { X, Y, light }, a, b, top, wide, tall, depth) {
    cam.left = -wide / 2;
    cam.right = wide / 2;
    cam.top = tall / 2;
    cam.bottom = -tall / 2;
    cam.near = 0;
    cam.far = depth;
    cam.updateProjectionMatrix();
    P0.set(0, 0, 0).addScaledVector(X, a).addScaledVector(Y, b).addScaledVector(light.sun, top);
    cam.matrix.makeBasis(X, Y, light.sun).setPosition(P0);
    cam.matrixWorld.copy(cam.matrix);
    cam.matrixWorldInverse.copy(cam.matrix).invert();
  }

  /** enquadra a janela em volta de `c`, presa à grade de texels para a sombra não tremer. */
  aim(view, c, wide, tall, depth, M, S) {
    const { cam, w, h } = this;
    const tx = wide / w;
    const ty = tall / h;
    const a = Math.round(c.dot(view.X) / tx);
    const b = Math.round(c.dot(view.Y) / ty);
    this.tx = tx;
    this.ty = ty;
    this.ia = a - w / 2;
    this.ib = b - h / 2;
    this.top = c.dot(view.light.sun) + depth * 0.5;
    this.depth = depth;
    this.point(cam, view, a * tx, b * ty, this.top, wide, tall, depth);
    M.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    M.multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    S.set(1 / wide, 1 / tall, depth, Math.max(tx, ty));
    this.center.copy(c);
  }

  /** pedaço em metros vistos do sol, para escolher quem cai dentro dele. */
  area(a0, a1, b0, b1) {
    const { tx, ty } = this;
    return { a0: a0 * tx, a1: a1 * tx, b0: b0 * ty, b1: b1 * ty };
  }

  /** desenha no mapa parado os texels [a0, a1) x [b0, b1). como ele dá a volta, o pedaço pode virar quatro. */
  paint(view, a0, a1, b0, b1) {
    const { W, H, still, lens, tx, ty } = this;
    const { renderer, deep } = view;
    for (let a = a0; a < a1;) {
      const x = turn(a, W);
      const na = Math.min(a1, a + W - x);
      for (let b = b0; b < b1;) {
        const y = turn(b, H);
        const nb = Math.min(b1, b + H - y);
        this.point(lens, view, ((a + na) / 2) * tx, ((b + nb) / 2) * ty, deep.top, (na - a) * tx, (nb - b) * ty, deep.range);
        view.caster?.(this.area(a, na, b, nb));
        still.viewport.set(x, y, na - a, nb - b);
        still.scissor.copy(still.viewport);
        renderer.setRenderTarget(still);
        renderer.clear();
        renderer.render(view.still, lens);
        b = nb;
      }
      a = na;
    }
  }

  /** leva o mapa parado até onde a janela está. a folga maior fica na frente, para onde a corrida vai. */
  cover(view) {
    const { ia, ib, w, h, W, H, room } = this;
    const [a0, b0] = this.at ?? [0, 0];
    if (!this.at || ia + w <= a0 || ia >= a0 + W || ib + h <= b0 || ib >= b0 + H) {
      const a = ia - (room >> 1);
      const b = ib - (room >> 1);
      this.at = [a, b];
      this.queue.length = 0;
      this.paint(view, a, a + W, b, b + H);
      return;
    }
    const back = room >> 2;
    const a = ia < a0 ? ia - room + back : ia + w > a0 + W ? ia - back : a0;
    const b = ib < b0 ? ib - room + back : ib + h > b0 + H ? ib - back : b0;
    this.at = [a, b];
    if (a > a0) this.paint(view, a0 + W, a + W, b, b + H);
    else if (a < a0) this.paint(view, a, a0, b, b + H);
    const l = Math.max(a, a0);
    const r = Math.min(a, a0) + W;
    if (b > b0) this.paint(view, l, r, b0 + H, b + H);
    else if (b < b0) this.paint(view, l, r, b, b0);
    // alguma coisa parada saiu do lugar: refaz só o canto dela
    for (const q of this.queue) {
      const p = [Math.max(a, Math.floor(q.a0 / this.tx)), Math.min(a + W, Math.ceil(q.a1 / this.tx)), Math.max(b, Math.floor(q.b0 / this.ty)), Math.min(b + H, Math.ceil(q.b1 / this.ty))];
      if (p[0] < p[1] && p[2] < p[3]) this.paint(view, ...p);
    }
    this.queue.length = 0;
  }

  draw(view) {
    this.cover(view);
    const { renderer, quad, roll, deep } = view;
    const { W, H, w, h, ia, ib, rt } = this;
    const u = roll.uniforms;
    u.uMap.value = this.still.texture;
    u.uAt.value.set(turn(ia, W), turn(ib, H), W, H);
    u.uDeep.value.set(deep.range / this.depth, (this.top - deep.top) / this.depth);
    renderer.setRenderTarget(rt);
    renderer.clear();
    quad.draw(renderer, roll, rt);
    view.mover?.(this.area(ia, ia + w, ib, ib + h));
    renderer.render(view.casters, this.cam);
  }

  dispose() {
    this.rt.depthTexture.dispose();
    this.rt.dispose();
    this.still.dispose();
  }
}

const P0 = new THREE.Vector3();
const P1 = new THREE.Vector3();

export class View {
  /** `gl` = o webgl já aberto por `abrir`. antes de usar, chame `prepare`. */
  constructor(canvas, gl, quality = 'media', sharp = 1) {
    this.canvas = canvas;
    this.q = QUALITY[quality];
    this.level = quality;
    const renderer = new THREE.WebGLRenderer({ canvas, context: gl });
    renderer.setClearColor(0, 1);
    renderer.autoClear = false;
    renderer.info.autoReset = false;
    this.renderer = renderer;
    this.aniso = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    this.quad = new Quad();
    this.G = sharedUniforms();
    this.sky = new Sky(renderer, this.quad, this.q.dome);
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.25, 9000);
    this.trails = new Trails(renderer);
    this.main = new THREE.Scene();
    /** o que faz sombra: `still` fica parado, `casters` se mexe. */
    this.still = new THREE.Scene();
    this.casters = new THREE.Scene();
    this.mirrored = new THREE.Scene();
    this.roll = fsMat(ROLL_FS, { uMap: { value: null }, uAt: { value: new THREE.Vector4() }, uDeep: { value: new THREE.Vector2() } }, { depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth });
    this.deep = { top: 3000, range: 6000 };
    this.c1 = new Cascade(1024, 1024, 128);
    renderer.initRenderTarget(this.c1.rt);
    this.G.uShadow1.value = this.c1.rt.depthTexture;
    this.G.uShadowD1.value = this.c1.rt.texture;
    this.mirrorRt = null;
    this.mirrorCam = new THREE.PerspectiveCamera();
    this.mirrorCam.matrixAutoUpdate = false;
    this.own = {
      uMirror: { value: null }, uMirrorM: { value: new THREE.Matrix4() }, uMirrorP: v4(), uTrail: { value: this.trails.rt.texture },
      uTrailC: { value: this.trails.info }, uCarA: list4(4), uFoot: v4(), uNeon: v4(), uWet: { value: 0 },
    };
    this.invVP = new THREE.Matrix4();
    this.vp = new THREE.Matrix4();
    this.skyFx = v4();
    this.flash = { value: 0 };
    const sky = (inverse) => new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: SKY_BG_VS, fragmentShader: SKY_BG_FS, depthWrite: false, depthFunc: THREE.LessEqualDepth,
      uniforms: { ...this.G, uInvVP: { value: inverse }, uSkyFx: this.skyFx, uFlash: this.flash },
    });
    const bgGeo = new THREE.BufferGeometry();
    bgGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 1, 3, -1, 1, -1, 3, 1]), 3));
    this.back = new THREE.Mesh(bgGeo, sky(this.invVP));
    this.back.frustumCulled = false;
    this.back.renderOrder = 50;
    this.main.add(this.back);
    this.mirrorInv = new THREE.Matrix4();
    this.back2 = new THREE.Mesh(bgGeo, sky(this.mirrorInv));
    this.back2.frustumCulled = false;
    this.back2.renderOrder = 50;
    this.mirrored.add(this.back2);
    this.reg = new Regulador(this.q.min / this.q.max, sharp);
    this.frame = 0;
    this.first = true;
    this.fxOn = new Array(12).fill(1);
  }

  /** o que a placa precisa responder antes de a visão servir para alguma coisa. */
  async prepare(vez) {
    const { renderer, quad, G, q } = this;
    this.noise = await makeNoise(vez, quad);
    G.uNoise.value = this.noise.texture;
    this.post = new Post(renderer, quad, G, q, await lean(vez, quad));
  }

  /** monta e estreia, um por vez, todos os programas de um quadro. `tell` recebe a fração pronta. */
  async warm(vez, tell) {
    const { post, quad, trails, c0 } = this;
    const scenes = [[this.main, this.camera, post.main], [this.mirrored, this.camera, this.mirrorRt], [this.still, c0.lens, c0.still], [this.casters, c0.cam, c0.rt]];
    if (this.overlay) scenes.push([this.overlay, this.camera, post.hdr]);
    let done = 0;
    const step = (f) => tell((done + f) / (scenes.length * 2 + 1));
    for (const [scene, camera, target] of scenes) {
      await vez.montar(scene, camera, { target, tell: step });
      done++;
      await vez.estrear(scene, camera, target, step);
      done++;
    }
    // a cópia da sombra e as marcas de pneu só trabalham quando o carro anda: prontas aqui, não engasgam a largada
    for (const [material, target] of [...post.steps, [this.roll, c0.rt]]) await vez.montar(quad.with(material), quad.cam, { target });
    for (const b of [trails.ink, trails.wipe]) await vez.montar(b.s, trails.cam, { target: trails.rt });
  }

  /** prepara luz, céu e névoa de um percurso. */
  async setLight(vez, name, albedo, seed, baseY) {
    const L = await this.sky.build(vez, name, albedo, seed);
    const { G, q } = this;
    this.light = L;
    const p = L.preset;
    G.uSunDir.value.copy(L.sun);
    G.uSunCol.value.copy(L.sunCol);
    L.sh.forEach((v, i) => G.uSH.value[i].copy(v));
    G.uBounce.value.copy(L.bounce);
    G.uSky.value = L.dome;
    G.uFog.value.set(p.fog[0], p.fog[1], baseY, p.fog[2]);
    // névoa que fecha de vez tem a cor exata do céu atrás dela: o que ela apagou some sem deixar recorte
    G.uFog2.value.set(p.fog[3], p.fog[4], p.gale ? 1 : 0.2, 0);
    G.uHeadOn.value = p.head;
    // sem o céu hdri a luz é chapada: este fator desfaz a exposição, para o "antes" ter a mesma claridade em qualquer percurso
    G.uFlat.value = 1 / (0.34 * p.exposure);
    const wl = 0.7;
    G.uWind.value.set(Math.cos(wl), Math.sin(wl), p.wind, 0);
    this.skyFx.value.set(p.disc, p.moon ?? 0, p.stars ?? 0, p.aurora ?? 0);
    this.own.uWet.value = p.wet ?? 0;
    this.camera.far = L.sight;
    this.camera.updateProjectionMatrix();
    const Y = new THREE.Vector3(0, 1, 0);
    this.X = new THREE.Vector3().crossVectors(Y, L.sun).normalize();
    this.Y = new THREE.Vector3().crossVectors(L.sun, this.X).normalize();
    G.uLightX.value.copy(this.X);
    G.uLightY.value.copy(this.Y);
    const low = L.sun.y < 0.42;
    this.c0?.dispose();
    this.c0 = new Cascade(q.shadow, low ? q.shadow / 2 : Math.round(q.shadow * 0.75), q.shadow / 8);
    // com a técnica das sombras desligada o mapa nunca é desenhado, mas o shader ainda precisa dele no lugar
    this.renderer.initRenderTarget(this.c0.rt);
    G.uShadow0.value = this.c0.rt.depthTexture;
    G.uShadowD0.value = this.c0.rt.texture;
    const g = this.post.grade.uniforms;
    g.uShade.value.fromArray(p.grade.shadow);
    g.uLight.value.fromArray(p.grade.light);
    g.uGrade.value.set(p.exposure, p.grade.sat, p.grade.contrast, p.night ? 0.42 : 0.26);
    g.uLens.value.set(p.night ? 0.42 : 0.3, p.night ? 0.05 : 0.032, 0, p.rain ? 1 : 0);
    this.post.vol.uniforms.uVol.value.set(p.shafts, p.head * (p.night ? 1 : 0.35), 120, (0.05 + 0.05 * p.head) / p.exposure);
    this.trails.clear();
    this.first = true;
    this.c1.forget();
  }

  resize(cssW, cssH, dpr) {
    this.css = [cssW, cssH];
    const k = Math.min(dpr, 2);
    const w = Math.max(2, Math.round(cssW * k));
    const h = Math.max(2, Math.round(cssH * k));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.renderer.setPixelRatio(1);
      this.renderer.setSize(w, h, false);
    }
    this.dpr = k;
    this.camera.aspect = w / h;
    this.apply();
  }

  apply() {
    const [w, h] = this.css;
    const s = Math.min(this.scale * this.q.max, this.dpr);
    const iw = Math.max(8, Math.round((w * s) / 8) * 8);
    const ih = Math.max(8, Math.round((h * s) / 8) * 8);
    this.post.resize(iw, ih);
    const mw = Math.max(8, Math.round(iw * this.q.mirror));
    const mh = Math.max(8, Math.round(ih * this.q.mirror));
    if (!this.mirrorRt || this.mirrorRt.width !== mw || this.mirrorRt.height !== mh) {
      this.mirrorRt?.dispose();
      this.mirrorRt = new THREE.WebGLRenderTarget(mw, mh, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...this.post.kind });
      this.own.uMirror.value = this.mirrorRt.texture;
    }
  }

  /** tamanho da imagem em relação ao maior desta qualidade. quem decide é o regulador. */
  get scale() {
    return this.reg.scale;
  }

  set scale(k) {
    this.reg.scale = k;
  }

  /** um quadro levou `ms`; `beat` = quanto deveria levar nesta tela. troca nitidez por fluidez quando precisa. */
  adapt(ms, beat) {
    if (this.locked) return;
    const what = this.reg.frame(ms, beat);
    if (what === 'corta') this.shed();
    else if (what) this.apply();
    if (what === 'metade') this.capped = true;
  }

  /**
   * de vez em quando cronometra um quadro inteiro na placa de vídeo, sem parar para esperar por ela:
   * deixa uma marca no fim da fila e pergunta de tempos em tempos se já passou.
   */
  probe(from) {
    if (this.locked || this.sync || this.frame % 30) return;
    const gl = this.renderer.getContext();
    this.sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!this.sync) return;
    gl.flush();
    const { port1, port2 } = (this.bell ??= new MessageChannel());
    port1.onmessage = () => {
      const gone = performance.now() - from;
      const done = gl.getSyncParameter(this.sync, gl.SYNC_STATUS) === gl.SIGNALED;
      if (!done && gone < 90 && !gl.isContextLost()) {
        port2.postMessage(0);
        return;
      }
      gl.deleteSync(this.sync);
      this.sync = null;
      if (done) this.reg.gpu(gone);
    };
    port2.postMessage(0);
  }

  /** a profundidade deste desenho não serve para mais nada: o celular não precisa guardar. */
  drop() {
    const gl = this.renderer.getContext();
    gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.DEPTH_ATTACHMENT]);
  }

  /** já está na menor resolução: desliga primeiro o que menos faz falta. */
  shed() {
    const f = this.post.fx;
    if (f.vol) f.vol = false;
    else if (f.ao) f.ao = false;
    else if (f.blur) f.blur = false;
    else this.spent = true;
  }

  /** alcance do percurso no eixo do sol. `box` = caixa em volta de todo o chão que faz sombra. */
  span(box) {
    const { sun } = this.light;
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < 8; i++) {
      const k = P0.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).dot(sun);
      lo = Math.min(lo, k);
      hi = Math.max(hi, k);
    }
    // folga para a árvore mais alta em cima do ponto mais alto
    this.deep = { top: hi + 40, range: hi - lo + 60 };
    this.c0.forget();
    this.c1.forget();
  }

  /** um objeto de raio `r` e altura `h` faz sombra dentro do pedaço `q` do mapa do sol? */
  falls(q, x, y, z, r, h = 0) {
    const { X, Y } = this;
    const a = x * X.x + z * X.z;
    if (a + r < q.a0 || a - r > q.a1) return false;
    const b = x * Y.x + y * Y.y + z * Y.z;
    return b + r + h * Y.y > q.b0 && b - r < q.b1;
  }

  /** algo parado mudou ali: a sombra daquele canto é refeita no próximo quadro. */
  redo(x, y, z, r, h) {
    const { X, Y } = this;
    const a = x * X.x + z * X.z;
    const b = x * Y.x + y * Y.y + z * Y.z;
    for (const c of [this.c0, this.c1]) c.queue.push({ a0: a - r, a1: a + r, b0: b - r, b1: b + r + h * Y.y });
  }

  shadows(focus, ahead) {
    const { c0, c1, G, light } = this;
    const el = light.sun.y;
    G.uPass.value = 0;
    this.renderer.setClearColor(0xffffff, 1);
    c0.aim(this, P1.copy(focus).addScaledVector(ahead, 17), 62, Math.min(62, 62 * el + 17), 420, G.uShadowM0.value, G.uShadowS0.value);
    c0.draw(this);
    // o mapa de longe tem texel de um palmo: de quatro em quatro quadros basta
    P1.copy(focus).addScaledVector(ahead, 105);
    if (this.frame - c1.stamp >= 4 || c1.center.distanceTo(P1) > 14) {
      c1.stamp = this.frame;
      c1.aim(this, P1, 290, Math.min(290, 290 * el + 48), 900, G.uShadowM1.value, G.uShadowS1.value);
      c1.draw(this);
    }
  }

  reflect(level) {
    const { camera, mirrorCam, renderer, G } = this;
    const eye = camera.position;
    const above = eye.y - level;
    if (above < 0.05) return;
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    fwd.y *= -1;
    up.y *= -1;
    const right = new THREE.Vector3().crossVectors(fwd, up).normalize();
    const pos = new THREE.Vector3(eye.x, level - above, eye.z);
    // câmera de verdade embaixo do espelho, olhando para cima; a imagem é lida pela projeção dela
    const m = mirrorCam.matrixWorld.makeBasis(right, up, fwd.clone().negate()).setPosition(pos);
    mirrorCam.matrix.copy(m);
    mirrorCam.matrixWorldInverse.copy(m).invert();
    mirrorCam.fov = camera.fov;
    mirrorCam.aspect = camera.aspect;
    mirrorCam.near = camera.near;
    mirrorCam.far = camera.far;
    mirrorCam.updateProjectionMatrix();
    // corta tudo que está abaixo do nível do espelho
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(level - 0.03)).applyMatrix4(mirrorCam.matrixWorldInverse);
    const cp = new THREE.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const P = mirrorCam.projectionMatrix;
    this.mirrorInv.copy(P).multiply(mirrorCam.matrixWorldInverse).invert();
    const q = new THREE.Vector4(
      (Math.sign(cp.x) + P.elements[8]) / P.elements[0], (Math.sign(cp.y) + P.elements[9]) / P.elements[5], -1, (1 + P.elements[10]) / P.elements[14],
    );
    cp.multiplyScalar(2 / cp.dot(q));
    P.elements[2] = cp.x;
    P.elements[6] = cp.y;
    P.elements[10] = cp.z + 1;
    P.elements[14] = cp.w;
    mirrorCam.projectionMatrixInverse.copy(P).invert();
    const M = this.own.uMirrorM.value;
    M.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    M.multiply(P).multiply(mirrorCam.matrixWorldInverse);
    G.uPass.value = 1;
    renderer.setRenderTarget(this.mirrorRt);
    renderer.setClearColor(0x000000, 1);
    renderer.clear();
    renderer.render(this.mirrored, mirrorCam);
    this.drop();
    G.uPass.value = 0;
  }

  /**
   * desenha um quadro. `s` = { cars, focus, ahead, mirror, dt, time }
   * `mirror` = altura do espelho mais próximo ou null.
   */
  render(s) {
    const { renderer, camera, G, post } = this;
    const from = performance.now();
    renderer.info.reset();
    this.frame++;
    G.uTime.value = s.time;
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
    G.uEye.value.copy(camera.position);
    this.vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.invVP.copy(this.vp).invert();
    if (this.first) {
      G.uPrevVP.value.copy(this.vp);
      this.first = false;
    }
    this.own.uCarA.value.forEach((v, i) => {
      const c = s.cars[i];
      // no treino não há rivais: a sombra deles vai para longe da pista
      if (!c) {
        v.set(1e5, -1e5, 1e5, 0);
        return;
      }
      // moto deitada: o peso dela, e a sombra embaixo, vão para o lado de dentro da curva
      const over = c.spec?.lean ? Math.sin(c.roll) * 0.42 : 0;
      v.set(c.x - Math.cos(c.yaw) * over, c.y, c.z + Math.sin(c.yaw) * over, c.yaw);
    });
    this.trails.update(s.cars, s.focus.x + s.ahead.x * 11, s.focus.z + s.ahead.z * 11);
    if (G.uFxA.value[5] + G.uFxB.value[5] > 0) this.shadows(s.focus, s.ahead);
    const mirror = s.mirror !== null && s.mirror !== undefined && this.fxOn[6] > 0;
    this.own.uMirrorP.value.set(mirror ? s.mirror : 0, mirror ? 1 : 0, 0, 0);
    if (mirror) {
      this.beforeMirror?.();
      this.reflect(s.mirror);
      this.afterMirror?.();
    }
    renderer.setRenderTarget(post.main);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(this.main, camera);
    post.on.ao = this.fxOn[3] > 0;
    post.on.vol = this.fxOn[9] > 0;
    post.on.blur = this.fxOn[10] > 0;
    const hdr = post.light(camera, this.invVP);
    if (this.overlay) {
      renderer.setRenderTarget(hdr);
      renderer.render(this.overlay, camera);
    }
    const shutter = clamp((1 / 60) / Math.max(s.dt, 1 / 240), 0.2, 2);
    post.grade.uniforms.uBlur.value.set(0.95 * shutter * this.fxOn[10], 0.055, post.h / 3.5, 0);
    post.grade.uniforms.uLens.value.z = s.time % 97;
    post.finish(s.screen ?? null);
    G.uPrevVP.value.copy(this.vp);
    this.probe(from);
  }
}

export { fsMat };
