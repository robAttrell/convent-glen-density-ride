// The O-Train stations of the east extension: low pavilions of charcoal metal panels and a great deal of glass under a wide flat roof that reaches well past the walls,
// with the red sign of the line by the door. Drawn from what Street View shows of Jeanne d'Arc station from the boulevard (looked at on 1 January 2027; no picture of
// Google's is kept or shown). The real stations differ from one another; this is one look for all of them.
import { bar } from '../ottawa.js';
export const meta = { id: 'station', name: 'O-Train station' };
const AT = [[11515, -5233, 40], [11576, -5269, 34], [12491, -5760, 50], [13673, -6396, 48]];
export function fits(p) { return AT.some(q => Math.hypot(p.x - q[0], p.z - q[1]) < q[2]) ? 3 : 0; }
export function layout(f, h) {
  const p = f.plot, n = f.W < 2.4 ? 0 : Math.max(1, Math.round(f.W / 3.2)), T = f.H, solids = [];
  solids.push(bar(0, f.W, T - .32, T, 1.7, 0x3b3f43, 7)); /* the roof reaches out over the walk */ solids.push(bar(0, f.W, 0, .35, .05, 0x8c8f90, 5));
  if (f.main && f.W > 6) { const x = Math.min(f.W - 1, 1.2); solids.push(bar(x - .45, x + .45, T - 1.55, T - .65, .16, 0xd3222b, 7), { ...bar(x - .22, x + .22, T - 1.32, T - .88, .18, 0xffffff, 7, .14), hit: false }); /* the red sign with its white ring */ }
  return { wall: 'metal', color: 0x4b5055, trim: 0x3b3f43, frame: 0x24282b, dirt: h.range(p, 'dirt', .05, .2), cornice: null, floors: [{ h: T, n, blanks: [], head: 'none', win: { w: 2.7, h: Math.max(1.2, T - 1.5), sill: .45, cols: 2, rows: 1, fw: .05, depth: .1 } }], solids };
}
export function dress() { }
