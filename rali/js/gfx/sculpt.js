/**
 * escultor: transforma uma fórmula de distância em malha (surface nets).
 * é assim que a lataria ganha quinas arredondadas que pegam luz, sem nenhum arquivo 3d.
 */
export const smin = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
export const smax = (a, b, k) => -smin(-a, -b, k);

/** distância a um polígono fechado no plano. */
export function polygon(pts) {
  const n = pts.length;
  return (x, y) => {
    let d = Infinity;
    let s = 1;
    for (let i = 0, j = n - 1; i < n; j = i, i++) {
      const ex = pts[j][0] - pts[i][0];
      const ey = pts[j][1] - pts[i][1];
      const wx = x - pts[i][0];
      const wy = y - pts[i][1];
      const t = Math.min(1, Math.max(0, (wx * ex + wy * ey) / (ex * ex + ey * ey)));
      const bx = wx - ex * t;
      const by = wy - ey * t;
      d = Math.min(d, bx * bx + by * by);
      const c1 = y >= pts[i][1];
      const c2 = y < pts[j][1];
      const c3 = ex * wy > ey * wx;
      if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
    }
    return s * Math.sqrt(d);
  };
}

export const box = (x, y, z, cx, cy, cz, hx, hy, hz, r) => {
  const a = Math.abs(x - cx) - hx + r;
  const b = Math.abs(y - cy) - hy + r;
  const c = Math.abs(z - cz) - hz + r;
  return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(c, 0)) + Math.min(Math.max(a, b, c), 0) - r;
};

/** malha simétrica em x. devolve posições, normais, oclusão e índices. */
export function sculpt(sdf, { x1, y0, y1, z0, z1, cell }) {
  const hx = Math.ceil(x1 / cell);
  const nx = hx * 2;
  const ny = Math.ceil((y1 - y0) / cell);
  const nz = Math.ceil((z1 - z0) / cell);
  const sx = nx + 1;
  const sy = ny + 1;
  const val = new Float32Array(sx * sy * (nz + 1));
  const at = (i, j, k) => i + sx * (j + sy * k);
  const px = (i) => (i - hx) * cell;
  const py = (j) => y0 + j * cell;
  const pz = (k) => z0 + k * cell;
  // blocos longe da superfície são pulados
  const B = 5;
  for (let k0 = 0; k0 <= nz; k0 += B) {
    for (let j0 = 0; j0 <= ny; j0 += B) {
      for (let i0 = hx; i0 <= nx; i0 += B) {
        const m = (B - 1) / 2;
        const c = sdf(px(i0 + m), py(j0 + m), pz(k0 + m));
        const far = Math.abs(c) > cell * (B * 0.87 + 1.5);
        for (let k = k0; k < Math.min(k0 + B, nz + 1); k++) {
          for (let j = j0; j < Math.min(j0 + B, ny + 1); j++) {
            for (let i = i0; i < Math.min(i0 + B, nx + 1); i++) {
              const v = far ? c : sdf(px(i), py(j), pz(k));
              val[at(i, j, k)] = v;
              val[at(nx - i, j, k)] = v;
            }
          }
        }
      }
    }
  }
  const vid = new Int32Array(nx * ny * nz).fill(-1);
  const cellAt = (i, j, k) => i + nx * (j + ny * k);
  const pos = [];
  const corner = new Float32Array(8);
  for (let k = 0; k < nz; k++) {
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        let mask = 0;
        for (let c = 0; c < 8; c++) {
          const v = val[at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))];
          corner[c] = v;
          if (v < 0) mask |= 1 << c;
        }
        if (mask === 0 || mask === 255) continue;
        let x = 0;
        let y = 0;
        let z = 0;
        let n = 0;
        for (let a = 0; a < 8; a++) {
          for (const bit of [1, 2, 4]) {
            const b = a | bit;
            if (b === a || (corner[a] < 0) === (corner[b] < 0)) continue;
            const t = corner[a] / (corner[a] - corner[b]);
            x += (a & 1) + (bit === 1 ? t : 0);
            y += ((a >> 1) & 1) + (bit === 2 ? t : 0);
            z += (a >> 2) + (bit === 4 ? t : 0);
            n++;
          }
        }
        vid[cellAt(i, j, k)] = pos.length / 3;
        pos.push(px(i + x / n), py(j + y / n), pz(k + z / n));
      }
    }
  }
  const idx = [];
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) idx.push(a, c, b, a, d, c);
    else idx.push(a, b, c, a, c, d);
  };
  for (let k = 0; k <= nz; k++) {
    for (let j = 0; j <= ny; j++) {
      for (let i = 0; i <= nx; i++) {
        const v = val[at(i, j, k)] < 0;
        if (i < nx && j > 0 && k > 0 && j < ny && k < nz && v !== val[at(i + 1, j, k)] < 0) {
          quad(vid[cellAt(i, j - 1, k - 1)], vid[cellAt(i, j, k - 1)], vid[cellAt(i, j, k)], vid[cellAt(i, j - 1, k)], !v);
        }
        if (j < ny && i > 0 && k > 0 && i < nx && k < nz && v !== val[at(i, j + 1, k)] < 0) {
          quad(vid[cellAt(i - 1, j, k - 1)], vid[cellAt(i - 1, j, k)], vid[cellAt(i, j, k)], vid[cellAt(i, j, k - 1)], !v);
        }
        if (k < nz && i > 0 && j > 0 && i < nx && j < ny && v !== val[at(i, j, k + 1)] < 0) {
          quad(vid[cellAt(i - 1, j - 1, k)], vid[cellAt(i, j - 1, k)], vid[cellAt(i, j, k)], vid[cellAt(i - 1, j, k)], !v);
        }
      }
    }
  }
  const n = pos.length / 3;
  const nor = new Float32Array(n * 3);
  const ao = new Float32Array(n);
  const f = (x, y, z) => sdf(Math.abs(x), y, z);
  const e = 0.006;
  const g = [0, 0, 0];
  const grad = (x, y, z) => {
    g[0] = f(x + e, y, z) - f(x - e, y, z);
    g[1] = f(x, y + e, z) - f(x, y - e, z);
    g[2] = f(x, y, z + e) - f(x, y, z - e);
    const l = Math.hypot(g[0], g[1], g[2]) || 1;
    g[0] /= l;
    g[1] /= l;
    g[2] /= l;
  };
  for (let v = 0; v < n; v++) {
    let x = pos[v * 3];
    let y = pos[v * 3 + 1];
    let z = pos[v * 3 + 2];
    for (let s = 0; s < 3; s++) {
      const d = f(x, y, z);
      if (Math.abs(d) < 0.0008) break;
      grad(x, y, z);
      const m = Math.max(-cell * 0.5, Math.min(cell * 0.5, d));
      x -= g[0] * m;
      y -= g[1] * m;
      z -= g[2] * m;
    }
    grad(x, y, z);
    pos[v * 3] = x;
    pos[v * 3 + 1] = y;
    pos[v * 3 + 2] = z;
    nor[v * 3] = g[0];
    nor[v * 3 + 1] = g[1];
    nor[v * 3 + 2] = g[2];
    const ux = g[0];
    const uy = g[1];
    const uz = g[2];
    let o = 0;
    for (const [h, w] of [[0.03, 5], [0.08, 2.4], [0.18, 1.1]]) o += Math.max(0, h - f(x + ux * h, y + uy * h, z + uz * h)) * w;
    ao[v] = Math.max(0.15, 1 - o);
  }
  return { pos: new Float32Array(pos), nor, ao, idx };
}
