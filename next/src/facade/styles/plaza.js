// The shops and services of a suburb built for the car, 1975 to 2000: one tall storey with a flat roof, walls of split-face concrete block or stucco in grey, beige or tan,
// a wide coloured band over the shop windows that carries the names, and nothing but a service door and a wall light on the other three sides. Drawn from what Street View
// shows behind the grocery on Jeanne-d'Arc Boulevard and at Place d'Orléans (looked at in December 2026; no picture of Google's is kept or shown). Colours are drawn by lot.
import { bar, shops, isShop, over } from '../ottawa.js';
export const meta = { id: 'plaza', name: 'Suburban plaza' };
const BLOCK = [0xb9b4a8, 0x9c9a94, 0xc7bca6, 0xa39b8d, 0xcfc8b6, 0x8e8c88], BAND = [0x7a2f2a, 0x2f4a5a, 0x3a5a44, 0x5a5550, 0xd8d2c2, 0x8a6a3a, 0x33373a, 0xe4dfd2];
/* Two that Street View shows plainly (looked at on 1 January 2027, described in words only): the grocery on Jeanne-d'Arc Boulevard is orange-brown brick under a sloping red metal band with glass below it,
   and the row of small shops beside it is beige brick under a deep band of blue ribbed metal. [x, z, within so many metres, brick, band] */
const SEEN = [[12318, -6565, 80, 0xa8643c, 0xc3262c], [12235, -6440, 120, 0xcbbd9e, 0x2463b6]];
const cell = (p, n) => { const v = Math.sin(Math.floor(p.x / 140) * 127.1 + Math.floor(p.z / 140) * 311.7) * 43758.5453; return Math.floor((v - Math.floor(v)) * n); }; /* one plaza, one colour: the shops of a row share their band */
export function fits(p) { return p.use === 'shop' && p.what === 3 && p.roof === 'parapet' && (p.area > 350 ? p.H < 12.5 : p.H < 7.5 && p.area > 40) ? 1.25 : 0; }
function plan(f, h) { const p = f.plot, n = f.W < 2 ? 0 : Math.max(1, Math.round(f.W / 6.5)); return { p, n, B: f.W / Math.max(1, n), shop: isShop(f) && f.main }; }
export function layout(f, h) {
  const { p, n, B, shop } = plan(f, h), seen = SEEN.find(q => Math.hypot(p.x - q[0], p.z - q[1]) < q[2]), c = seen ? seen[3] : BLOCK[cell(p, BLOCK.length)], band = seen ? seen[4] : BAND[(cell(p, 97) + 3) % BAND.length], hs = [f.H], solids = [], all = Array.from({ length: n }, (_, i) => i), T = f.H, stucco = h.chance(p, 'stucco', .35);
  const floors = [{ h: f.H, n, blanks: all, head: 'none', win: { w: 1, h: 1, sill: 1, cols: 1, rows: 1, fw: .05, depth: .1 } }];
  if (shop) { floors[0] = { h: f.H, shops: shops(f, h, f.H, { unit: 9, stall: .3, recess: .25, top: Math.min(3.6, f.H - 1.4), fascia: .9, paints: [0x24282b, 0x3a4044, 0x1c1e20, 0x4a4f52] }) }; const y = over(f.H, Math.min(3.6, f.H - 1.4)) + .9; if (T - y > .5) solids.push(bar(0, f.W, Math.min(y, T - 1.3), T - .12, seen ? .55 : .22, band, seen ? 7 : 2)); const k = Math.max(1, Math.round(f.W / 9)); for (let i = 0; i <= k; i++) { const x = Math.min(f.W - .28, Math.max(.28, i * f.W / k)); solids.push(bar(x - .28, x + .28, 0, T - .12, .3, c, 5)); } /* piers between the units */ solids.push(bar(0, f.W, Math.min(3.6, f.H - 1.4) + .05, Math.min(3.6, f.H - 1.4) + .17, 1.5, 0x4a4f52, 7, .1)); /* a flat canopy over the walk */ }
  else if (f.W > 3) { solids.push(bar(0, f.W, 0, .5, .04, 0x8a8a86, 5)); /* the concrete base */ const m = Math.max(1, Math.round(f.W / 14)); for (let i = 0; i < m; i++) { const x = f.W * (i + .5) / m + (h.hash(p.seed + i, 5) - .5) * 3; if (x < 1 || x > f.W - 1) continue; if (h.hash(p.seed + i, 9) < .6) solids.push(bar(x - .5, x + .5, .05, 2.15, .05, 0x5d6164, 7), bar(x - .58, x + .58, 2.15, 2.25, .07, 0x44484b, 7)); solids.push(bar(x - .16, x + .16, 2.75, 2.95, .2, 0x2e3133, 7), { ...bar(x - .12, x + .12, 2.72, 2.76, .18, 0xfff0d2, 7, .04), hit: false }); } /* a steel service door and a wall light */ }
  solids.push(bar(0, f.W, T - .12, T + .04, .08, 0x6a6e70, 7)); /* the metal cap of the parapet */
  return { wall: seen ? 'stock' : stucco ? 'stucco' : 'concrete', color: c, trim: band, frame: 0x2a2e31, dirt: h.range(p, 'dirt', .15, .45), cornice: null, floors, solids };
}
export function dress(f, h) { const { shop } = plan(f, h); if (shop) f.shopfront({ kind: 'plain', blinds: .05, signs: .25 }); }
