/** ferramentas de modelar: caixa chanfrada, peça torneada, cano curvo, chapa de plástico e a junção de tudo numa malha só. */
import * as THREE from '../../vendor/three-0.187.0.min.js';
import { TAU, clamp, lerp } from '../util.js';
import { dobrar } from './dobra.js';

export class Parts {
  constructor() {
    this.pos = [];
    this.nor = [];
    this.uv = [];
    this.mat = [];
    this.idx = [];
    /** osso de cada vértice, só usado por quem se mexe: [osso, outro osso, peso do outro]. */
    this.rig = [];
    this.bone = [0, 0, 0];
    /** peças simples: caixa sem quina arredondada e tubo de poucos lados, para o que só aparece longe ou em sombra. */
    this.plain = false;
  }

  /** estas peças seguidas das de `q`, numa lista só. */
  with(q) {
    const out = new Parts();
    const n = this.pos.length / 3;
    for (const k of ['pos', 'nor', 'uv', 'mat', 'rig']) out[k] = this[k].concat(q[k]);
    out.idx = this.idx.concat(q.idx.map((i) => i + n));
    return out;
  }

  /** daqui em diante as peças ficam presas a este osso. */
  hold(a, b = a, w = 0) {
    this.bone = [a, b, w];
    return this;
  }

  v(p, n, u, v, m, ao = 1) {
    this.pos.push(...p);
    this.nor.push(...n);
    this.uv.push(u, v);
    this.mat.push(m, ao);
    this.rig.push(...this.bone);
    return this.pos.length / 3 - 1;
  }

  /** caixa com quinas arredondadas. `rx` = inclinação em torno de x. */
  bevel(c, h, b, m, { rx = 0, rz = 0, ao = 1 } = {}) {
    const cs = Math.cos(rx);
    const sn = Math.sin(rx);
    const cz = Math.cos(rz);
    const sz = Math.sin(rz);
    const turn = ([x, y, z]) => {
      const y1 = y * cs - z * sn;
      const z1 = y * sn + z * cs;
      return [x * cz - y1 * sz, x * sz + y1 * cz, z1];
    };
    for (let axis = 0; axis < 3; axis++) {
      for (const s of [-1, 1]) {
        const a = (axis + 1) % 3;
        const d = (axis + 2) % 3;
        if (this.plain) {
          const n = [0, 0, 0];
          n[axis] = s;
          const ids = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => {
            const v = [0, 0, 0];
            v[axis] = s * h[axis];
            v[a] = p * (h[a] - b * 0.3);
            v[d] = q * (h[d] - b * 0.3);
            const pos = turn(v);
            const u = axis === 2 ? (s * v[0]) / h[0] : axis === 1 ? v[0] / h[0] : v[2] / h[2];
            const w = axis === 2 ? v[1] / h[1] : axis === 1 ? v[2] / h[2] : v[1] / h[1];
            return this.v([pos[0] + c[0], pos[1] + c[1], pos[2] + c[2]], turn(n), u * 0.5 + 0.5, w * 0.5 + 0.5, m + (axis === 2 ? (s < 0 ? 0.25 : 0.5) : 0), ao);
          });
          if (s > 0) this.idx.push(ids[0], ids[1], ids[2], ids[0], ids[2], ids[3]);
          else this.idx.push(ids[0], ids[2], ids[1], ids[0], ids[3], ids[2]);
          continue;
        }
        const ga = [-h[a], -(h[a] - b), h[a] - b, h[a]];
        const gd = [-h[d], -(h[d] - b), h[d] - b, h[d]];
        const ids = [];
        for (const q of gd) {
          for (const p of ga) {
            const v = [0, 0, 0];
            v[axis] = s * h[axis];
            v[a] = p;
            v[d] = q;
            const k = v.map((t, i) => clamp(t, -(h[i] - b), h[i] - b));
            let n = [v[0] - k[0], v[1] - k[1], v[2] - k[2]];
            const l = Math.hypot(...n) || 1;
            n = n.map((t) => t / l);
            const pos = turn([k[0] + n[0] * b, k[1] + n[1] * b, k[2] + n[2] * b]);
            const u = axis === 2 ? (s * v[0]) / h[0] : axis === 1 ? v[0] / h[0] : v[2] / h[2];
            const w = axis === 2 ? v[1] / h[1] : axis === 1 ? v[2] / h[2] : v[1] / h[1];
            ids.push(this.v([pos[0] + c[0], pos[1] + c[1], pos[2] + c[2]], turn(n), u * 0.5 + 0.5, w * 0.5 + 0.5, m + (axis === 2 ? (s < 0 ? 0.25 : 0.5) : 0), ao));
          }
        }
        for (let j = 0; j < 3; j++) {
          for (let i = 0; i < 3; i++) {
            const o = j * 4 + i;
            if (s > 0) this.idx.push(ids[o], ids[o + 1], ids[o + 5], ids[o], ids[o + 5], ids[o + 4]);
            else this.idx.push(ids[o], ids[o + 5], ids[o + 1], ids[o], ids[o + 4], ids[o + 5]);
          }
        }
      }
    }
  }

  /** peça torneada em volta de um eixo z local que aponta para `dir` (frente ou trás). */
  lathe(c, prof, full, m, dir = 1, tilt = 0) {
    const n = prof.length;
    const sides = this.plain ? Math.min(full, 10) : full;
    const rows = [];
    for (let i = 0; i < n; i++) {
      const a = prof[Math.max(0, i - 1)];
      const b = prof[Math.min(n - 1, i + 1)];
      const nr = b[1] - a[1];
      const nz = -(b[0] - a[0]);
      const l = Math.hypot(nr, nz) || 1;
      const row = [];
      for (let k = 0; k <= sides; k++) {
        const t = (k / sides) * TAU;
        const x = Math.cos(t);
        const y = Math.sin(t);
        const zz = prof[i][1] * dir;
        const p = [prof[i][0] * x, prof[i][0] * y * Math.cos(tilt) + zz * Math.sin(tilt), zz * Math.cos(tilt)];
        row.push(this.v([c[0] + p[0], c[1] + p[1], c[2] + p[2]], [(x * nr) / l, (y * nr) / l, (nz / l) * dir], 0.5 + x * 0.5 * (prof[i][0] / prof[0][2] || 0), 0.5 + y * 0.5 * (prof[i][0] / prof[0][2] || 0), prof[i][3] ?? m));
      }
      rows.push(row);
    }
    for (let i = 0; i < n - 1; i++) {
      for (let k = 0; k < sides; k++) {
        const [a, b, d, e] = [rows[i][k], rows[i][k + 1], rows[i + 1][k], rows[i + 1][k + 1]];
        if (dir > 0) this.idx.push(a, b, d, b, e, d);
        else this.idx.push(a, d, b, b, d, e);
      }
    }
  }

  /** peça torneada em volta do eixo x: disco de freio, coroa, tampa do motor. `dir` = 1 aponta para a esquerda. */
  round(c, prof, full, m, dir = 1) {
    const n = prof.length;
    const sides = this.plain ? Math.min(full, 9) : full;
    const R = Math.max(...prof.map((q) => q[0]));
    const rows = prof.map((q, i) => {
      const a = prof[Math.max(0, i - 1)];
      const b = prof[Math.min(n - 1, i + 1)];
      const nr = b[1] - a[1];
      const nx = -(b[0] - a[0]);
      const l = Math.hypot(nr, nx) || 1;
      return Array.from({ length: sides + 1 }, (_, k) => {
        const t = (k / sides) * TAU;
        const y = Math.sin(t);
        const z = Math.cos(t);
        return this.v([c[0] + q[1] * dir, c[1] + q[0] * y, c[2] + q[0] * z], [(nx / l) * dir, (y * nr) / l, (z * nr) / l], 0.5 + (z * q[0]) / R / 2, 0.5 + (y * q[0]) / R / 2, q[2] ?? m);
      });
    });
    for (let i = 0; i < n - 1; i++) {
      for (let k = 0; k < sides; k++) {
        const [a, b, d, e] = [rows[i][k], rows[i][k + 1], rows[i + 1][k], rows[i + 1][k + 1]];
        if (dir > 0) this.idx.push(a, d, b, b, d, e);
        else this.idx.push(a, b, d, b, e, d);
      }
    }
  }

  tube(a, b, ra, rb, m, full = 8) {
    const sides = this.plain ? 4 : full;
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const l = Math.hypot(...d);
    const t = d.map((v) => v / l);
    const r = Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    let x = [r[1] * t[2] - r[2] * t[1], r[2] * t[0] - r[0] * t[2], r[0] * t[1] - r[1] * t[0]];
    const lx = Math.hypot(...x);
    x = x.map((v) => v / lx);
    const y = [t[1] * x[2] - t[2] * x[1], t[2] * x[0] - t[0] * x[2], t[0] * x[1] - t[1] * x[0]];
    const rows = [[a, ra], [b, rb]].map(([c, rad]) => Array.from({ length: sides + 1 }, (_, k) => {
      const q = (k / sides) * TAU;
      const n = [0, 1, 2].map((i) => x[i] * Math.cos(q) + y[i] * Math.sin(q));
      return this.v([0, 1, 2].map((i) => c[i] + n[i] * rad), n, k / sides, 0, m);
    }));
    for (let k = 0; k < sides; k++) this.idx.push(rows[0][k], rows[0][k + 1], rows[1][k], rows[0][k + 1], rows[1][k + 1], rows[1][k]);
  }

  /** farol redondo: caneca preta e lente canelada. `back` fecha o fundo dos que ficam soltos no ar. */
  lamp(x, y, z, r, tilt = 0.02, sides = 26, back = false) {
    if (this.plain) {
      this.lathe([x, y, z], [...(back ? [[0.0001, -0.125]] : []), [r * 0.6, -0.11, r], [r * 1.07, 0.01], [r * 0.955, 0.024]], sides, 1, 1, tilt);
      this.lathe([x, y, z], [[r * 0.965, 0.022, r], [0.0001, 0.05]], sides, 4, 1, tilt);
      return;
    }
    if (back) this.lathe([x, y, z], [[0.0001, -0.125], [r * 0.4, -0.12], [r * 0.6, -0.11]], sides, 1, 1, tilt);
    this.lathe([x, y, z], [[r * 0.6, -0.11, r], [r * 0.98, -0.07], [r * 1.06, 0.0], [r * 1.08, 0.028], [r * 1.0, 0.036], [r * 0.955, 0.024]], sides, 1, 1, tilt);
    this.lathe([x, y, z], [[r * 0.965, 0.022, r], [r * 0.8, 0.036], [r * 0.45, 0.048], [0.0001, 0.052]], sides, 4, 1, tilt);
  }

  /**
   * casca esticada entre seções. cada linha é uma volta fechada com a mesma quantidade de pontos.
   * ponto repetido vira quina viva. `zip` = tampa de chapa fina, em que os pontos se olham dois a dois.
   */
  loft(rows, m, { zip = false, caps = true, uv = null, ao = 1 } = {}) {
    const nr = rows.length;
    const nc = rows[0].length;
    const tri = [];
    const id = (i, j) => i * (nc + 1) + j;
    const first = this.pos.length / 3;
    const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const flat = [];
    for (let i = 0; i < nr; i++) {
      for (let j = 0; j <= nc; j++) {
        const c = j % nc;
        const along = sub(rows[Math.min(nr - 1, i + 1)][c], rows[Math.max(0, i - 1)][c]);
        let round = sub(rows[i][(c + 1) % nc], rows[i][(c + nc - 1) % nc]);
        if (Math.hypot(...round) < 1e-6) round = sub(rows[i][(c + 2) % nc], rows[i][c]);
        const n = cross(along, round);
        const l = Math.hypot(...n) || 1;
        flat.push([rows[i][c], n.map((v) => v / l), uv ? uv(i, c, rows[i][c]) : [j / nc, i / (nr - 1)]]);
      }
    }
    for (let i = 0; i < nr - 1; i++) {
      for (let j = 0; j < nc; j++) tri.push([id(i, j), id(i, j + 1), id(i + 1, j + 1)], [id(i, j), id(i + 1, j + 1), id(i + 1, j)]);
    }
    if (caps) {
      for (const [i, s] of [[0, -1], [nr - 1, 1]]) {
        const row = rows[i];
        const mid = [0, 1, 2].map((k) => row.reduce((t, p) => t + p[k], 0) / nc);
        const near = rows[i === 0 ? 1 : nr - 2];
        const out = sub(mid, [0, 1, 2].map((k) => near.reduce((t, p) => t + p[k], 0) / nc));
        const l = Math.hypot(...out) || 1;
        const n = out.map((v) => v / l);
        const base = flat.length;
        row.forEach((p) => flat.push([p, n, uv ? uv(i, 0, p) : [0.5, 0.5]]));
        const add = (a, b, c) => tri.push(s > 0 ? [a, b, c] : [a, c, b]);
        if (zip) {
          for (let j = 0; j < nc / 2 - 1; j++) {
            add(base + j, base + j + 1, base + nc - 2 - j);
            add(base + j, base + nc - 2 - j, base + nc - 1 - j);
          }
        } else {
          const c = flat.length;
          flat.push([mid, n, uv ? uv(i, 0, mid) : [0.5, 0.5]]);
          for (let j = 0; j < nc; j++) add(c, base + j, base + ((j + 1) % nc));
        }
      }
    }
    // o volume diz de que lado é o lado de fora
    let vol = 0;
    for (const [a, b, c] of tri) {
      const q = cross(flat[b][0], flat[c][0]);
      vol += flat[a][0][0] * q[0] + flat[a][0][1] * q[1] + flat[a][0][2] * q[2];
    }
    const out = vol >= 0 ? 1 : -1;
    const side = nr * (nc + 1);
    // a normal da lateral segue o mesmo sentido dos triângulos dela
    let agree = 0;
    for (const [a, b, c] of tri) {
      if (a >= side || b >= side || c >= side) continue;
      const f = cross(sub(flat[b][0], flat[a][0]), sub(flat[c][0], flat[a][0]));
      for (const k of [a, b, c]) agree += f[0] * flat[k][1][0] + f[1] * flat[k][1][1] + f[2] * flat[k][1][2];
    }
    const turn = (agree >= 0 ? 1 : -1) * out;
    flat.forEach(([p, n, t], k) => this.v(p, k < side ? n.map((v) => v * turn) : n, t[0], t[1], m, typeof ao === 'function' ? ao(p) : ao));
    for (const [a, b, c] of tri) this.idx.push(first + a, first + (out > 0 ? b : c), first + (out > 0 ? c : b));
  }

  /** cano que acompanha uma linha curva. `r` = raio, fixo ou por trecho (0 a 1). */
  path(pts, r, m, { sides = 8, seg = 6, flat = 1, caps = true } = {}) {
    const line = curve(pts, (pts.length - 1) * seg);
    const n = line.length;
    let up = null;
    const rows = line.map((p, i) => {
      const a = line[Math.max(0, i - 1)];
      const b = line[Math.min(n - 1, i + 1)];
      let t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const l = Math.hypot(...t) || 1;
      t = t.map((v) => v / l);
      let q = up ?? (Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]);
      const d = q[0] * t[0] + q[1] * t[1] + q[2] * t[2];
      q = q.map((v, k) => v - t[k] * d);
      const lq = Math.hypot(...q) || 1;
      up = q.map((v) => v / lq);
      const w = [up[1] * t[2] - up[2] * t[1], up[2] * t[0] - up[0] * t[2], up[0] * t[1] - up[1] * t[0]];
      const rad = typeof r === 'function' ? r(i / (n - 1)) : r;
      return Array.from({ length: sides }, (_, k) => {
        const g = (k / sides) * TAU;
        return [0, 1, 2].map((e) => p[e] + (up[e] * Math.cos(g) + w[e] * Math.sin(g) * flat) * rad);
      });
    });
    this.loft(rows, m, { caps });
  }

  /** chapa fina a partir de uma grade de pontos. `off(ponto, i, j)` = onde fica a face de trás em relação à da frente. */
  sheet(grid, off, m, { ao = 1, uv = null } = {}) {
    const rows = grid.map((row, i) => [...row, ...row.map((q, j) => {
      const o = off(q, i, j);
      return [q[0] + o[0], q[1] + o[1], q[2] + o[2]];
    }).reverse()]);
    this.loft(rows, m, { zip: true, ao, uv });
  }

  /**
   * chapa de plástico curva: `low` e `high` são as bordas de baixo e de cima em [z, y]; `x(s, t)` diz quanto ela
   * abre para o lado em cada ponto. `side` = 1 esquerda, -1 direita.
   */
  panel(side, low, high, x, m, { thick = 0.006, n = 14, k = 7, ao = 1 } = {}) {
    const a = curve(low.map(([z, y]) => [0, y, z]), n);
    const b = curve(high.map(([z, y]) => [0, y, z]), n);
    const rows = a.map((p, i) => {
      const q = b[i];
      const s = i / (a.length - 1);
      const out = [];
      for (let j = 0; j <= k; j++) {
        const t = j / k;
        out.push([side * x(s, t), lerp(p[1], q[1], t), lerp(p[2], q[2], t)]);
      }
      const back = out.map(([px, py, pz]) => [px - side * thick, py, pz]).reverse();
      return [...out, ...back];
    });
    this.loft(rows, m, { zip: true, ao, uv: (i, j, p) => [p[2], p[1]] });
  }
}

/** linha macia que passa por todos os pontos, com `n` trechos. */
export function curve(pts, n) {
  if (pts.length === 2) return Array.from({ length: n + 1 }, (_, i) => pts[0].map((v, k) => lerp(v, pts[1][k], i / n)));
  const last = pts.length - 1;
  const at = (i) => (i < 0 ? pts[0].map((v, k) => 2 * v - pts[1][k]) : i > last ? pts[last].map((v, k) => 2 * v - pts[last - 1][k]) : pts[i]);
  return Array.from({ length: n + 1 }, (_, q) => {
    const f = (q / n) * last;
    const i = Math.min(last - 1, Math.floor(f));
    const t = f - i;
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    return b.map((v, k) => 0.5 * (2 * v + (c[k] - a[k]) * t + (2 * a[k] - 5 * v + 4 * c[k] - d[k]) * t * t + (3 * v - a[k] - 3 * c[k] + d[k]) * t * t * t));
  });
}

/**
 * junta esculturas e peças numa malha só. cada escultura = { s, m, rig }: `m` é o material e `rig(x, y, z)` diz a
 * que osso o ponto pertence, quando o modelo se mexe. `bend` = dobra que leva a forma de fábrica para a de outro modelo;
 * `extra` = peças só desse modelo, que já vêm nas medidas dele e não dobram.
 */
export function join(list, p, { bones = false, bend = null, extra = null } = {}) {
  const base = joinPlain(list, p, extra, bones);
  const { position, normal } = base.attributes;
  // a pintura é feita nas medidas de fábrica
  base.setAttribute('aBase', position);
  if (bend) {
    const n = position.array.length - (extra?.pos.length ?? 0);
    const [P, N] = dobrar(bend, position.array.subarray(0, n), normal.array.subarray(0, n));
    const pos = position.array.slice();
    pos.set(P);
    normal.array.set(N);
    base.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  }
  return base;
}

function joinPlain(list, own, extra, bones) {
  const p = extra ? own.with(extra) : own;
  let nv = p.pos.length / 3;
  let ni = p.idx.length;
  for (const { s } of list) {
    nv += s.pos.length / 3;
    ni += s.idx.length;
  }
  const pos = new Float32Array(nv * 3);
  const nor = new Float32Array(nv * 3);
  const uv = new Float32Array(nv * 2);
  const mat = new Float32Array(nv * 2);
  const rig = bones ? new Float32Array(nv * 3) : null;
  const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let v = 0;
  let q = 0;
  for (const { s, m = 0, rig: of } of list) {
    const n = s.pos.length / 3;
    pos.set(s.pos, v * 3);
    nor.set(s.nor, v * 3);
    for (let i = 0; i < n; i++) {
      mat[(v + i) * 2] = m;
      mat[(v + i) * 2 + 1] = s.ao[i];
      if (rig) rig.set(of(s.pos[i * 3], s.pos[i * 3 + 1], s.pos[i * 3 + 2]), (v + i) * 3);
    }
    for (const i of s.idx) idx[q++] = i + v;
    v += n;
  }
  pos.set(p.pos, v * 3);
  nor.set(p.nor, v * 3);
  uv.set(p.uv, v * 2);
  mat.set(p.mat, v * 2);
  rig?.set(p.rig, v * 3);
  for (const i of p.idx) idx[q++] = i + v;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('aMat', new THREE.BufferAttribute(mat, 2));
  if (rig) g.setAttribute('aRig', new THREE.BufferAttribute(rig, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}
