// Keeping the pathways and the middle of the sidewalks free: what stands within a widened pathway is moved to the grass beside it,
// and what stands in the middle of a sidewalk is moved to its side. The pathways and sidewalks are those of places.txt (next/tools/places.py).
const CELL = 24, key = (a, b) => a * 9973 + b;
export const clear = {
  g: new Map(), n: 0,
  /** paths: [sort (0 pathway, 1 sidewalk), width, x, z, x, z ...] each */
  load(paths) { this.g = new Map(); this.n = 0; for (const [s, w, ...q] of paths || []) { const half = s ? 1.5 : Math.max(4, w + 1) / 2; for (let i = 0; i + 3 < q.length; i += 2) { const g = [q[i], q[i + 1], q[i + 2], q[i + 3], half, s]; this.n++; for (let a = Math.floor((Math.min(g[0], g[2]) - 4) / CELL); a <= Math.floor((Math.max(g[0], g[2]) + 4) / CELL); a++) for (let b = Math.floor((Math.min(g[1], g[3]) - 4) / CELL); b <= Math.floor((Math.max(g[1], g[3]) + 4) / CELL); b++) { const k = key(a, b); if (!this.g.has(k)) this.g.set(k, []); this.g.get(k).push(g); } } } },
  /** The nearest piece of pathway (sort 0) or sidewalk (1) that the point lies on, with the distance from its middle line and the side: [piece, distance, nx, nz] or null. r: how much room the thing itself takes. */
  on(x, z, r = .3, sort = -1) { const L = this.g.get(key(Math.floor(x / CELL), Math.floor(z / CELL))); if (!L) return null; let best = null; for (const g of L) { if (sort >= 0 && g[5] !== sort) continue; const dx = g[2] - g[0], dz = g[3] - g[1], l2 = dx * dx + dz * dz || 1e-6, f = Math.max(0, Math.min(1, ((x - g[0]) * dx + (z - g[1]) * dz) / l2)), ox = x - g[0] - dx * f, oz = z - g[1] - dz * f, d = Math.hypot(ox, oz), lim = g[5] ? .9 : g[4] + r; if (d < lim && (!best || d < best[1])) { const l = Math.sqrt(l2); let nx = -dz / l, nz = dx / l; if (ox * nx + oz * nz < 0) { nx = -nx; nz = -nz; } best = [g, d, nx, nz]; } } return best; },
  /** Moves o (with x and z) off the pathways and out of the middle of the sidewalks. True if it moved. */
  aside(o, r = .3) { let moved = false; for (let k = 0; k < 3; k++) { const h = this.on(o.x, o.z, r); if (!h) break; const [g, d, nx, nz] = h, to = g[5] ? 1.15 : g[4] + r + .45; o.x += nx * (to - d); o.z += nz * (to - d); moved = true; } return moved; },
};
