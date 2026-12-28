/** maestro do desenho: junta sombras, espelho, cena e pós-processamento, e regula a qualidade sozinho. */
import * as THREE from '../../vendor/three-0.187.0.min.js';
import { Quad, fsMat, makeNoise } from './textures.js';
import { SKY_BG_FS, SKY_BG_VS, Sky } from './sky.js';
import { Post } from './post.js';
import { Trails } from './trails.js';
import { clamp, damp } from '../util.js';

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
    uEye: v3(), uWind: v4(), uFlat: { value: 3 },
  };
}

class Cascade {
  constructor(w, h) {
    this.rt = new THREE.WebGLRenderTarget(w, h, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true });
    const d = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    d.minFilter = THREE.LinearFilter;
    d.magFilter = THREE.LinearFilter;
    d.compareFunction = THREE.LessEqualCompare;
    this.rt.depthTexture = d;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.cam.matrixAutoUpdate = false;
  }

  /** enquadra a área em volta de `c` vista do sol. */
  aim(c, sun, X, Y, wide, tall, depth, M, S) {
    const { cam, rt } = this;
    const tx = wide / rt.width;
    const ty = tall / rt.height;
    const a = Math.round(c.dot(X) / tx) * tx;
    const b = Math.round(c.dot(Y) / ty) * ty;
    const k = c.dot(sun);
    cam.left = -wide / 2;
    cam.right = wide / 2;
    cam.top = tall / 2;
    cam.bottom = -tall / 2;
    cam.near = 0;
    cam.far = depth;
    cam.updateProjectionMatrix();
    const p = new THREE.Vector3().addScaledVector(X, a).addScaledVector(Y, b).addScaledVector(sun, k + depth * 0.5);
    cam.matrix.makeBasis(X, Y, sun).setPosition(p);
    cam.matrixWorld.copy(cam.matrix);
    cam.matrixWorldInverse.copy(cam.matrix).invert();
    M.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    M.multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    S.set(1 / wide, 1 / tall, depth, Math.max(tx, ty));
    this.center = c.clone();
  }
}

export class View {
  constructor(canvas, quality = 'media') {
    this.canvas = canvas;
    this.q = QUALITY[quality];
    this.level = quality;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, depth: false, powerPreference: 'high-performance' });
    renderer.autoClear = false;
    renderer.info.autoReset = false;
    this.renderer = renderer;
    this.aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    this.quad = new Quad();
    this.G = sharedUniforms();
    this.noise = makeNoise(renderer, this.quad);
    this.G.uNoise.value = this.noise.texture;
    this.sky = new Sky(renderer, this.quad, this.q.dome);
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.25, 9000);
    this.post = new Post(renderer, this.quad, this.G, this.q);
    this.trails = new Trails(renderer);
    this.main = new THREE.Scene();
    this.casters = new THREE.Scene();
    this.mirrored = new THREE.Scene();
    for (const s of [this.main, this.casters, this.mirrored]) s.matrixWorldAutoUpdate = true;
    this.c1 = new Cascade(1024, 1024);
    renderer.initRenderTarget(this.c1.rt);
    this.G.uShadow1.value = this.c1.rt.depthTexture;
    this.G.uShadowD1.value = this.c1.rt.texture;
    this.mirrorRt = null;
    this.mirrorCam = new THREE.PerspectiveCamera();
    this.mirrorCam.matrixAutoUpdate = false;
    this.own = {
      uMirror: { value: null }, uMirrorM: { value: new THREE.Matrix4() }, uMirrorP: v4(), uTrail: { value: this.trails.rt.texture },
      uTrailC: { value: this.trails.info }, uCarA: list4(4), uFoot: v4(), uWet: { value: 0 },
    };
    this.invVP = new THREE.Matrix4();
    this.vp = new THREE.Matrix4();
    this.skyFx = v4();
    this.flash = { value: 0 };
    const bg = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: SKY_BG_VS, fragmentShader: SKY_BG_FS, depthWrite: false, depthFunc: THREE.LessEqualDepth,
      uniforms: { ...this.G, uInvVP: { value: this.invVP }, uSkyFx: this.skyFx, uFlash: this.flash },
    });
    const bgGeo = new THREE.BufferGeometry();
    bgGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 1, 3, -1, 1, -1, 3, 1]), 3));
    this.back = new THREE.Mesh(bgGeo, bg);
    this.back.frustumCulled = false;
    this.back.renderOrder = 50;
    this.main.add(this.back);
    this.mirrorInv = new THREE.Matrix4();
    const bg2 = bg.clone();
    bg2.uniforms = { ...bg.uniforms, uInvVP: { value: this.mirrorInv } };
    this.back2 = new THREE.Mesh(bgGeo, bg2);
    this.back2.frustumCulled = false;
    this.back2.renderOrder = 50;
    this.mirrored.add(this.back2);
    this.scale = Math.min(1, this.q.max);
    this.frame = 0;
    this.slow = 0;
    this.fast = 0;
    this.avg = 16;
    /** milissegundos de corrida lisa antes de arriscar uma imagem mais nítida. dobra a cada tentativa que não deu certo. */
    this.patience = 5000;
    this.climbed = false;
    this.first = true;
    this.fxOn = new Array(12).fill(1);
  }

  /** prepara luz, céu e névoa de um percurso. */
  setLight(name, albedo, seed, baseY) {
    const L = this.sky.build(name, albedo, seed);
    const { G, q } = this;
    this.light = L;
    const p = L.preset;
    G.uSunDir.value.copy(L.sun);
    G.uSunCol.value.copy(L.sunCol);
    L.sh.forEach((v, i) => G.uSH.value[i].copy(v));
    G.uBounce.value.copy(L.bounce);
    G.uSky.value = L.dome;
    G.uFog.value.set(p.fog[0], p.fog[1], baseY, p.fog[2]);
    G.uFog2.value.set(p.fog[3], p.fog[4], 0, 0);
    G.uHeadOn.value = p.head;
    // sem o céu hdri a luz é chapada: este fator desfaz a exposição, para o "antes" ter a mesma claridade em qualquer percurso
    G.uFlat.value = 1 / (0.34 * p.exposure);
    const wl = 0.7;
    G.uWind.value.set(Math.cos(wl), Math.sin(wl), p.wind, 0);
    this.skyFx.value.set(p.disc, p.moon ?? 0, p.stars ?? 0, p.aurora ?? 0);
    this.own.uWet.value = p.rain ? 1 : name === 'limpo' ? 0.35 : name === 'neblina' ? 0.2 : 0;
    const Y = new THREE.Vector3(0, 1, 0);
    this.X = new THREE.Vector3().crossVectors(Y, L.sun).normalize();
    this.Y = new THREE.Vector3().crossVectors(L.sun, this.X).normalize();
    G.uLightX.value.copy(this.X);
    G.uLightY.value.copy(this.Y);
    const low = L.sun.y < 0.42;
    this.c0?.rt.dispose();
    this.c0 = new Cascade(q.shadow, low ? q.shadow / 2 : Math.round(q.shadow * 0.75));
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
    this.c1.stamp = -99;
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
      this.mirrorRt = new THREE.WebGLRenderTarget(mw, mh, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
      this.own.uMirror.value = this.mirrorRt.texture;
    }
  }

  /** mede o tempo real entre quadros e troca resolução por fluidez quando precisa. */
  adapt(ms) {
    if (!(ms > 2 && ms < 400)) return;
    this.avg = damp(this.avg, ms, 1.4, ms / 1000);
    if (this.locked) return;
    const goal = this.half ? 33.4 : 16.7;
    if (this.avg > goal * 1.28) this.slow += ms;
    else this.slow = Math.max(0, this.slow - ms * 0.5);
    if (this.avg < goal * 1.055) this.fast += ms;
    else this.fast = 0;
    if (this.slow > 700) {
      this.slow = 0;
      this.fast = 0;
      if (this.climbed) this.patience = Math.min(60000, Math.max(5000, this.patience) * 2);
      this.climbed = false;
      const next = Math.max(this.q.min / this.q.max, this.scale * (this.avg > goal * 1.9 ? 0.78 : 0.88));
      if (next < this.scale - 0.01) {
        this.scale = next;
        this.apply();
      } else if (!this.half && Math.abs(this.avg - 33.4) < 2.6) {
        // nem a menor imagem passou de 30 quadros: é o aparelho economizando bateria. aceita os 30 e devolve a nitidez
        this.half = true;
        this.patience = 900;
      } else {
        this.shed();
      }
    } else if (this.fast > this.patience && this.scale < 1) {
      this.fast = 0;
      this.climbed = true;
      this.scale = Math.min(1, this.scale * (this.half ? 1.16 : 1.08));
      this.apply();
    }
  }

  /** já está na menor resolução: desliga primeiro o que menos faz falta. */
  shed() {
    const f = this.post.fx;
    if (f.vol) f.vol = false;
    else if (f.ao) f.ao = false;
    else if (f.blur) f.blur = false;
    else this.spent = true;
  }

  shadows(focus, ahead) {
    const { renderer, G, light } = this;
    const el = light.sun.y;
    const c = focus.clone().addScaledVector(ahead, 17);
    const wide0 = 62;
    const tall0 = Math.min(62, wide0 * el + 17);
    G.uPass.value = 0;
    renderer.setClearColor(0xffffff, 1);
    this.c0.aim(c, light.sun, this.X, this.Y, wide0, tall0, 420, G.uShadowM0.value, G.uShadowS0.value);
    this.caster?.('near', c, wide0 * 0.5, tall0 * 0.5);
    renderer.setRenderTarget(this.c0.rt);
    renderer.clear();
    renderer.render(this.casters, this.c0.cam);
    const c2 = focus.clone().addScaledVector(ahead, 105);
    if (this.frame - this.c1.stamp >= 4 || !this.c1.center || this.c1.center.distanceTo(c2) > 14) {
      this.c1.stamp = this.frame;
      const wide1 = 290;
      const tall1 = Math.min(290, wide1 * el + 48);
      this.c1.aim(c2, light.sun, this.X, this.Y, wide1, tall1, 900, G.uShadowM1.value, G.uShadowS1.value);
      this.caster?.('far', c2, wide1 * 0.5, tall1 * 0.5);
      renderer.setRenderTarget(this.c1.rt);
      renderer.clear();
      renderer.render(this.casters, this.c1.cam);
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
    G.uPass.value = 0;
  }

  /**
   * desenha um quadro. `s` = { cars, focus, ahead, mirror, dt, time }
   * `mirror` = altura do espelho mais próximo ou null.
   */
  render(s) {
    const { renderer, camera, G, post } = this;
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
    s.cars.forEach((c, i) => {
      // moto deitada: o peso dela, e a sombra embaixo, vão para o lado de dentro da curva
      const over = c.spec?.lean ? Math.sin(c.roll) * 0.42 : 0;
      this.own.uCarA.value[i]?.set(c.x - Math.cos(c.yaw) * over, c.y, c.z + Math.sin(c.yaw) * over, c.yaw);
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
    post.blur.uniforms.uBlur.value.set(0.95 * shutter * this.fxOn[10], 0.055, 0, 0);
    post.grade.uniforms.uLens.value.z = s.time % 97;
    post.finish(s.screen ?? null);
    G.uPrevVP.value.copy(this.vp);
  }
}

export { fsMat };
