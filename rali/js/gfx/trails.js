/** marcas de pneu frescas (técnica 2 do vídeo): cada roda desenha numa textura que acompanha a corrida. */
import * as THREE from '../../vendor/three-0.187.0.min.js';

const SPAN = 51.2;
const MAX = 16 * 6;

const VS = /* glsl */ `
in vec2 aUv;
in float aForce;
out vec2 vT;
out float vF;
void main() { vT = aUv; vF = aForce; gl_Position = vec4(position.xy * 2.0 - 1.0, 0.0, 1.0); }
`;
const FS = /* glsl */ `
precision highp float;
in vec2 vT; in float vF; out vec4 o;
void main() {
  float x = abs(vT.x);
  float zig = fract(vT.y * 9.0 + x * 1.5);
  float tread = smoothstep(0.1, 0.3, zig) * (1.0 - smoothstep(0.6, 0.8, zig));
  float inside = 1.0 - smoothstep(0.50, 0.62, x);
  float rim = exp(-pow((x - 0.78) / 0.12, 2.0));
  o = vec4(inside, inside * tread, rim, 1.0) * vF;
}
`;
/** cantos do pedaço que está sendo desenhado: reaproveitados, porque são dezenas por quadro. */
const U = [0, 0, 0, 0];
const V = [0, 0, 0, 0];
const FAN = [0, 1, 2, 0, 2, 3];

const WIPE_FS = 'precision highp float;\nin vec2 vT; in float vF; out vec4 o;\nvoid main() { o = vec4(0.0); }';

export class Trails {
  constructor(renderer, size = 1024) {
    this.renderer = renderer;
    this.rt = new THREE.WebGLRenderTarget(size, size, {
      depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    });
    this.info = new THREE.Vector4(0, 0, 1 / SPAN, SPAN / 2 - 1);
    this.cam = new THREE.Camera();
    const make = (count, mat) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 6 * 3), 3).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('aUv', new THREE.BufferAttribute(new Float32Array(count * 6 * 2), 2).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('aForce', new THREE.BufferAttribute(new Float32Array(count * 6), 1).setUsage(THREE.DynamicDrawUsage));
      const m = new THREE.Mesh(g, mat);
      m.frustumCulled = false;
      const s = new THREE.Scene();
      s.add(m);
      return { g, s, n: 0, pos: g.getAttribute('position').array, uv: g.getAttribute('aUv').array, force: g.getAttribute('aForce').array };
    };
    const mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: FS, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true,
    });
    const wipe = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: WIPE_FS, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.NoBlending,
    });
    this.ink = make(MAX * 4, mat);
    this.wipe = make(24, wipe);
    this.last = new Map();
    this.cx = null;
  }

  clear() {
    this.renderer.setRenderTarget(this.rt);
    this.renderer.setClearColor(0, 0);
    this.renderer.clear(true, false, false);
    this.last.clear();
    this.cx = null;
  }

  quad(b, ax, az, bx, bz, half, t0, t1, f0, f1) {
    // cantos em uv; repete deslocado quando cruza a borda da textura
    let dx = bx - ax;
    let dz = bz - az;
    const l = Math.hypot(dx, dz) || 1;
    dx /= l;
    dz /= l;
    U[0] = (ax - dz * half) / SPAN;
    U[1] = (ax + dz * half) / SPAN;
    U[2] = (bx + dz * half) / SPAN;
    U[3] = (bx - dz * half) / SPAN;
    V[0] = (az + dx * half) / SPAN;
    V[1] = (az - dx * half) / SPAN;
    V[2] = (bz - dx * half) / SPAN;
    V[3] = (bz + dx * half) / SPAN;
    this.tile(b, 1, t0, t1, f0, f1);
  }

  /** o quadrilátero de U e V, repetido em cada ladrilho da textura que ele toca. `wide` = 0 para apagar. */
  tile(b, wide, t0, t1, f0, f1) {
    const u1 = Math.floor(Math.max(U[0], U[1], U[2], U[3]));
    const v1 = Math.floor(Math.max(V[0], V[1], V[2], V[3]));
    const v0 = Math.floor(Math.min(V[0], V[1], V[2], V[3]));
    const { pos, uv, force } = b;
    for (let u = Math.floor(Math.min(U[0], U[1], U[2], U[3])); u <= u1; u++) {
      for (let v = v0; v <= v1; v++) {
        if ((b.n + 1) * 6 > force.length) return;
        let i = b.n * 6;
        for (let q = 0; q < 6; q++, i++) {
          const k = FAN[q];
          pos[i * 3] = U[k] - u;
          pos[i * 3 + 1] = V[k] - v;
          uv[i * 2] = k === 0 || k === 3 ? -wide : wide;
          uv[i * 2 + 1] = k < 2 ? t0 : t1;
          force[i] = k < 2 ? f0 : f1;
        }
        b.n++;
      }
    }
  }

  /** apaga uma faixa que acabou de entrar na área gravada. */
  strip(x0, z0, x1, z1) {
    U[0] = U[3] = x0 / SPAN;
    U[1] = U[2] = x1 / SPAN;
    V[0] = V[1] = z0 / SPAN;
    V[2] = V[3] = z1 / SPAN;
    this.tile(this.wipe, 0, 0, 0, 0, 0);
  }

  flush(b) {
    if (!b.n) return;
    b.g.setDrawRange(0, b.n * 6);
    for (const k of ['position', 'aUv', 'aForce']) {
      const a = b.g.getAttribute(k);
      a.clearUpdateRanges();
      a.addUpdateRange(0, b.n * 6 * a.itemSize);
      a.needsUpdate = true;
    }
    this.renderer.render(b.s, this.cam);
    b.n = 0;
  }

  /** `cars` = carros da corrida; `cx, cz` = centro da área gravada. */
  update(cars, cx, cz) {
    const step = 1.6;
    cx = Math.round(cx / step) * step;
    cz = Math.round(cz / step) * step;
    this.renderer.setRenderTarget(this.rt);
    if (this.cx === null || Math.abs(cx - this.cx) > SPAN * 0.6 || Math.abs(cz - this.cz) > SPAN * 0.6) {
      this.clear();
      this.renderer.setRenderTarget(this.rt);
      this.cx = cx;
      this.cz = cz;
    }
    // apaga a faixa nova que entrou na área
    const H = SPAN / 2;
    if (cx > this.cx) this.strip(this.cx + H, cz - H, cx + H, cz + H);
    if (cx < this.cx) this.strip(cx - H, cz - H, this.cx - H, cz + H);
    if (cz > this.cz) this.strip(cx - H, this.cz + H, cx + H, cz + H);
    if (cz < this.cz) this.strip(cx - H, cz - H, cx + H, this.cz - H);
    this.cx = cx;
    this.cz = cz;
    this.info.x = cx;
    this.info.y = cz;
    this.flush(this.wipe);

    for (const car of cars) {
      const { tread, press } = car.kind;
      for (let i = 0; i < car.wheels.length; i++) {
        const w = car.wheels[i];
        const key = car.id * 4 + i;
        const p = this.last.get(key);
        const on = w.load > press;
        const inside = Math.abs(w.x - cx) < H - 1.5 && Math.abs(w.z - cz) < H - 1.5;
        if (!on || !inside) {
          this.last.delete(key);
          continue;
        }
        if (!p) {
          this.last.set(key, { x: w.x, z: w.z, t: 0, f: 0 });
          continue;
        }
        const l = Math.hypot(w.x - p.x, w.z - p.z);
        if (l < 0.1) continue;
        if (l > 6) {
          p.x = w.x;
          p.z = w.z;
          continue;
        }
        const f = Math.min(1, 0.72 + w.slide * 0.05);
        // pneu de lado deixa marca mais larga
        const half = tread * (1 + Math.min(0.71, w.slide * 0.08));
        const over = 0.05 / l;
        this.quad(this.ink, p.x - (w.x - p.x) * over, p.z - (w.z - p.z) * over, w.x, w.z, half, p.t, p.t + l, p.f || f, f);
        p.x = w.x;
        p.z = w.z;
        p.t += l;
        p.f = f;
      }
    }
    this.flush(this.ink);
  }
}
