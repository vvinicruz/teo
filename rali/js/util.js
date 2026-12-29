/** matemática e ruído usados em todo o jogo (sem gráficos, dá pra testar no node). */

export const TAU = Math.PI * 2;
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** aproximação exponencial que não depende da taxa de quadros. */
export const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
export const wrapAngle = (a) => {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
};

/** gerador de números com semente: o mesmo percurso sai igual em todo aparelho. */
export function rng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.range = (lo, hi) => lo + (hi - lo) * next();
  next.pick = (list) => list[Math.floor(next() * list.length)];
  return next;
}

const PERM = (() => {
  const r = rng(1853);
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [p[i], p[j]] = [p[j], p[i]];
  }
  return Uint8Array.from([...p, ...p]);
})();
const GX = new Float32Array(256);
const GZ = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  GX[i] = Math.cos((i / 256) * TAU);
  GZ[i] = Math.sin((i / 256) * TAU);
}

/** ruído de gradiente 2d, resultado perto de -1 a 1. */
export function noise2(x, z) {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const fx = x - xi;
  const fz = z - zi;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const v = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  const X = xi & 255;
  const Z = zi & 255;
  const a = PERM[PERM[X] + Z];
  const b = PERM[PERM[X + 1] + Z];
  const c = PERM[PERM[X] + Z + 1];
  const d = PERM[PERM[X + 1] + Z + 1];
  const n00 = GX[a] * fx + GZ[a] * fz;
  const n10 = GX[b] * (fx - 1) + GZ[b] * fz;
  const n01 = GX[c] * fx + GZ[c] * (fz - 1);
  const n11 = GX[d] * (fx - 1) + GZ[d] * (fz - 1);
  return (n00 + (n10 - n00) * u + (n01 + (n11 - n01) * u - (n00 + (n10 - n00) * u)) * v) * 1.5;
}

export function fbm2(x, z, octaves = 4) {
  let sum = 0;
  let amp = 0.5;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise2(x, z);
    x = x * 2.03 + 17.1;
    z = z * 2.03 - 9.7;
    amp *= 0.5;
  }
  return sum;
}

/** cristas de montanha: ruído dobrado, resultado de 0 a 1. */
export function ridge2(x, z, octaves = 4) {
  let sum = 0;
  let amp = 0.5;
  let prev = 1;
  for (let i = 0; i < octaves; i++) {
    let n = 1 - Math.abs(noise2(x, z));
    n *= n;
    sum += n * amp * prev;
    prev = n;
    x = x * 2.07 + 5.3;
    z = z * 2.07 + 11.9;
    amp *= 0.5;
  }
  return sum;
}

/** média com os vizinhos até `half` de distância. */
export function blur(src, half) {
  const n = src.length;
  const sum = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) sum[i + 1] = sum[i] + src[i];
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - half);
    const b = Math.min(n - 1, i + half);
    out[i] = (sum[b + 1] - sum[a]) / (b - a + 1);
  }
  return out;
}
