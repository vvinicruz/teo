/** a mega rampa da chapada: tapume de madeira dos dois lados do morro, guarda-corpo, setas no chão, bandeiras e o portal na entrada. */
import { K, Kit, LIME, SNOW, arch, banner } from './kit.js';

const MADEIRA = [0.42, 0.26, 0.13];
const LARANJA = [0.86, 0.25, 0.01];
/** onde fica o tapume, em metros para fora da beira da pista. */
const FORA = 1.32;

export function rampa(track) {
  const k = new Kit();
  const { s0, lip } = track.mega;
  const p = {};
  const w = track.hw[Math.round(lip)];
  /** ponto `up` metros acima da rampa, no metro `s` e a `d` do meio. */
  const top = (s, d, up = 0) => {
    track.toWorld(s, d, p);
    return [p.x, track.y[Math.round(s)] + track.megaAt(s) + up, p.z];
  };
  const floor = (s, d) => {
    track.toWorld(s, d, p);
    return track.heightAt(p.x, p.z, s) - 0.35;
  };
  const from = s0 + 3;
  const to = lip + 5.4;
  const n = 20;
  for (const side of [-1, 1]) {
    const D = side * (w + FORA);
    for (let i = 0; i < n; i++) {
      const a = from + ((to - from) * i) / n;
      const b = from + ((to - from) * (i + 1)) / n;
      const [A, B] = [top(a, D, 0.04), top(b, D, 0.04)];
      const [ga, gb] = [Math.min(floor(a, D), A[1] - 0.1), Math.min(floor(b, D), B[1] - 0.1)];
      const high = Math.max(A[1] - ga, B[1] - gb);
      k.at(0, 0, 0, 0);
      k.quad([A[0], ga, A[2]], [B[0], gb, B[2]], B, A, MADEIRA, K.TABUA, { u1: 1.6, seed: Math.max(1, Math.round(high / 0.34)), both: true, ao: 0.9 });
      // beira de madeira em cima do barranco
      k.quad(top(a, side * (w + 0.3), 0.05), top(b, side * (w + 0.3), 0.05), top(b, side * (w + FORA + 0.08), 0.05), top(a, side * (w + FORA + 0.08), 0.05), MADEIRA, K.TABUA, { u1: 2, seed: 4, both: true });
      if (i % 2 === 0) k.tube([[A[0], ga, A[2]], [A[0], A[1] + 0.12, A[2]]], 0.09, 5, [0.3, 0.18, 0.09], K.LISO);
      if (b > lip + 0.5) continue;
      // guarda-corpo listrado, só na subida
      const [P, Q] = [top(a, side * (w + 0.5)), top(b, side * (w + 0.5))];
      k.tube([P, [P[0], P[1] + 1.04, P[2]]], 0.05, 5, [0.3, 0.18, 0.09], K.LISO);
      for (const [lo, hi] of [[0.42, 0.6], [0.82, 1.02]]) k.quad([P[0], P[1] + lo, P[2]], [Q[0], Q[1] + lo, Q[2]], [Q[0], Q[1] + hi, Q[2]], [P[0], P[1] + hi, P[2]], SNOW, K.FITA, { u1: 2, both: true });
    }
    const { th } = track.toWorld(lip, 0, {});
    [2, 9, 16, 24].forEach((back, i) => {
      const [x, y, z] = top(lip - back, side * (w + 0.95));
      banner(k, { x, y, z, rot: th + (side > 0 ? Math.PI : 0) }, [LARANJA, LIME, [0.03, 0.12, 0.55], [0.85, 0.5, 0.02]][i], i * 0.21);
    });
    // onde se cai: bandeiras dos dois lados, para mirar no ar
    for (let i = 0; i < 6; i++) {
      const s = Math.round(lip + 26 + i * 9);
      const d = side * (track.hw[s] + 1.9);
      track.toWorld(s, d, p);
      banner(k, { x: p.x, y: track.heightAt(p.x, p.z, s), z: p.z, rot: p.th + (side > 0 ? Math.PI : 0) }, i % 2 ? SNOW : LARANJA, i * 0.17);
    }
  }
  k.at(0, 0, 0, 0);
  // setas pintadas na subida e quadriculado na ponta
  const flat = (a, b, c, d, col, kind, opt) => k.quad(a, b, c, d, col, kind, { both: true, ...opt });
  for (let i = 0; i < 4; i++) {
    const s = s0 + 11 + i * 8.6;
    for (const side of [-1, 1]) flat(top(s, side * w * 0.72, 0.06), top(s + 4.4, 0, 0.06), top(s + 6.2, 0, 0.06), top(s + 1.8, side * w * 0.72, 0.06), i % 2 ? SNOW : LARANJA, K.LISO);
  }
  flat(top(lip - 1.5, -w, 0.06), top(lip - 1.5, w, 0.06), top(lip - 0.05, w, 0.06), top(lip - 0.05, -w, 0.06), SNOW, K.XADREZ, { seed: 14 });
  const foot = Math.round(s0 - 9);
  track.toWorld(foot, 0, p);
  arch(k, { x: p.x, y: track.heightAt(p.x, p.z, foot), z: p.z, th: p.th, w: track.hw[foot] + 1.1, kind: 'mega' });
  return k;
}
