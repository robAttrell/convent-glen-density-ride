// The schools of the neighbourhood, built with it in the 1970s and 1980s: one tall storey with a flat roof, split-face concrete block in grey below,
// a wide band of dark brown ribbed metal above, small windows in ones and twos, and brown steel doors. Drawn from what Street View shows of the school on
// Voyageur Drive (looked at on 1 January 2027; no picture of Google's is kept or shown). Which buildings are schools: the map says so (their places are listed here).
import { bar } from '../ottawa.js';
export const meta = { id: 'school', name: 'Suburban school' };
const AT = [[11054, -5744, 70], [11437, -5721, 65], [12027, -6195, 60], [12540, -6411, 40], [12562, -6375, 14], [12597, -6472, 95], [12915, -6791, 20], [13304, -5914, 42]];
export function fits(p) { return p.H < 11 && AT.some(q => Math.hypot(p.x - q[0], p.z - q[1]) < q[2]) ? 3 : 0; }
export function layout(f, h) {
  const p = f.plot, n = f.W < 2.4 ? 0 : Math.max(1, Math.round(f.W / 4.2)), T = f.H, top = Math.min(2.55, T - 1.1), solids = [], blanks = [];
  for (let i = 0; i < n; i++) if (h.hash(p.seed + i * 7, 3) < .45) blanks.push(i);
  solids.push(bar(0, f.W, top, T - .1, .07, 0x3d2c25, 7)); /* the band of brown metal */ solids.push(bar(0, f.W, T - .1, T + .05, .1, 0x2c2320, 7));
  if (f.main && f.W > 8) { const x = f.W * (.3 + .4 * h.hash(p.seed, 11)); solids.push(bar(x - 1.5, x + 1.5, 0, top + .5, .35, 0xa9a59c, 5), bar(x - .55, x + .55, .05, 2.15, .4, 0x4a2f24, 7), bar(x - 1.7, x + 1.7, top + .5, top + .62, .9, 0x3d2c25, 7)); /* the way in: a block porch, a brown door, a flat canopy */ }
  return { wall: 'concrete', color: 0xaaa69d, trim: 0x3d2c25, frame: 0x6b5a4c, dirt: h.range(p, 'dirt', .15, .4), cornice: null, floors: [{ h: T, n, blanks, head: 'none', win: { w: 1.25, h: 1.15, sill: 1.05, cols: 2, rows: 1, fw: .06, depth: .12 } }], solids };
}
export function dress() { }
