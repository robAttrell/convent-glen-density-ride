// The houses of Convent Glen North, built from about 1975 to 1990: two storeys or a split level, brick below and level siding above (or all of one),
// wide windows without arches, a garage at one end of the front, shingles on a low roof. The townhouses stand in rows of one make. Drawn from what Street View shows on Voyageur Drive,
// Vineyard Drive, Fortune Drive and Avignon Court (looked at in December 2026; no picture of Google's is kept or shown). Which house gets which
// colours is drawn by lot: the kinds and their shares are a likeness of the neighbourhood, not a survey of each address.
import { bar } from '../ottawa.js';
export const meta = { id: 'suburb_house', name: 'Suburban house', chimneys: false };
const RED = [0x8a4b3a, 0x94553f, 0x7c4a3d, 0x9b6048], PALE = [0xb39370, 0xc0a37e, 0x8c6f5c, 0x77594a, 0xa68a72], SIDING = [0xece9df, 0xe2dccb, 0xd3c7a8, 0xc4b89c, 0xb8b5aa, 0xa7aeac, 0x93a096, 0xa3b3bf, 0xd9cfb8, 0xf1efe8, 0x818e88, 0xcbb9a0],
  FRAME = [0xf2f0ea, 0xf2f0ea, 0xf2f0ea, 0xe6dfcf, 0x4a3b31, 0x2f3437], DOOR = [0x6e2a22, 0x23364a, 0x1f3a2c, 0x3a2a22, 0xe9e6dd, 0x15171a, 0x7a5a36], GARAGE = [0xf1efe9, 0xf1efe9, 0xe4decd, 0xd2c8b1, 0x6d5c4c, 0xb7b9b5];
const ROW = [0xd9cfb8, 0xc4b89c, 0xb8b5aa, 0x93a096, 0xa7aeac, 0xe2dccb, 0x818e88, 0xcbb9a0, 0xa3b3bf], key = s => { let k = 7; for (const c of String(s ?? '')) k = (k * 31 + c.charCodeAt(0)) & 0xffff; return k; };
export function fits(p) { return p.use === 'house' && p.H < 13.5 && (p.what === 1 || p.what === 7 || p.area < 300 && p.what !== 5 && !(p.what === 2 && p.H > 9.5)) ? 1.1 : 0; }
function plan(f, h) {
  const p = f.plot, street = f.k === 2 && f.e >= 0, right = !!(p.seed & 1), gw = !f.main || f.W < 5 || f.H < 2.6 ? 0 : f.W < 7.4 ? 2.5 : f.W > 11.5 && (p.seed >> 1 & 1) ? 4.9 : 2.6 /* the same lot as next/tools/suburb.py draws for the driveway */, n = f.W < 2.4 ? 0 : f.main ? Math.max(gw ? 2 : 1, Math.round(f.W / 3.7)) : street ? Math.max(1, Math.round(f.W / 4.4)) : Math.floor(f.W / 5.2), B = f.W / Math.max(1, n);
  const taken = gw ? Math.min(n - 1, Math.max(1, Math.round((gw + .7) / B))) : 0, bays = Array.from({ length: taken }, (_, i) => right ? n - 1 - i : i), door = !f.main || !n ? -1 : gw ? (right ? n - 1 - taken : taken) : right ? n - 1 : 0;
  return { p, n, B, right, gw: taken ? gw : 0, bays: taken ? bays : [], door, street };
}
export function layout(f, h) {
  const { p, n, B, right, gw, bays, door, street } = plan(f, h), hs = h.storeys(f.H - .3), row = p.what === 7, of = row ? { seed: key(p.street) } : p /* a row of townhouses was built at once: one brick and one kind of front for its street, the siding in three shades */, scheme = row ? h.pick(of, 'scheme', ['two', 'two', 'siding']) : h.pick(p, 'scheme', ['two', 'two', 'two', 'two', 'brick', 'brick', 'siding', 'siding']), red = h.chance(of, 'red', .55), brick = h.pick(of, 'brick', red ? RED : PALE), side = row ? ROW[(key(p.street) + p.seed % 3) % ROW.length] : h.pick(p, 'siding', SIDING), bw = red ? 'red' : 'stock';
  const low = scheme === 'siding' ? ['siding', side] : [bw, brick], up = scheme === 'brick' ? [bw, brick] : ['siding', side], sill = .22;
  const floors = hs.map((H, i) => { const g = !i, [wall, color] = g ? low : up, wide = g && f.main; return { h: H, n, wall, color, head: 'none', headH: .1, win: { cols: wide ? 3 : 2, rows: 1, meet: 0, fw: .06, depth: .1, arch: 0, w: Math.max(.6, Math.min(wide ? 2.1 : f.main ? 1.5 : 1, B - .9)), h: Math.min(wide ? 1.4 : 1.15, H - 1.2), sill: g ? Math.max(.8, sill + .5) : .95 } }; }), g = floors[0], solids = [];
  if (door >= 0) { g.doors = [door]; g.door = { w: .95, h: Math.min(2.1, hs[0] - sill - .2), fan: 0, sill, color: h.pick(p, 'door', DOOR), kind: h.chance(p, 'glazed', .35) ? 'glazed' : 'panel', depth: .14 }; }
  if (gw) { g.blanks = bays; const c = h.pick(p, 'garage', GARAGE), a = right ? f.W - gw - .35 : .35, b = a + gw, top = Math.min(2.15, hs[0] - .35), dark = 0x3b3d40; // the garage: a door that rolls up, in panels
    solids.push(bar(a - .1, b + .1, 0, top + .1, .03, 0xf0eee8, 10), bar(a, b, .02, top, .06, c, 10)); for (let k = 1; k < 4; k++) solids.push(bar(a + .03, b - .03, top * k / 4 - .012, top * k / 4 + .012, .066, dark, 10, .05)); if (gw > 4) solids.push(bar((a + b) / 2 - .012, (a + b) / 2 + .012, .02, top, .066, dark, 10, .05)); }
  else if (!f.main && n) { const b = []; for (let i = 0; i < Math.min(n, 12); i++) if (h.hash(p.seed + i, 31) < (street ? .15 : .4)) b.push(i); for (const q of floors) q.blanks = b; }
  if (door >= 0 && h.chance(p, 'hood', .6)) { const x = (door + .5) * B, top = Math.min(hs[0] - .1, 2.55); solids.push(bar(x - .85, x + .85, top, top + .12, .75, 0xeeece6, 10), bar(x - .78, x - .68, sill, top, .7, 0xeeece6, 10, .6), bar(x + .68, x + .78, sill, top, .7, 0xeeece6, 10, .6), { ...bar(x - .8, x + .8, 0, sill, .75, 0x9a978f, 5), hit: false }); } // a small roof over the door on two posts, and its step
  return { wall: up[0], color: up[1], trim: 0xe9e6dd, frame: h.pick(p, 'frame', FRAME), dirt: h.range(p, 'dirt', .08, .3), cornice: null, floors, solids };
}
export function dress(f, h) {
  const { p } = plan(f, h); f.each(o => { f.put('sill', o.x, o.y, { o: { w: o.w + .16 } }); });
  if (f.main) for (const o of f.open(0)) if (o.door) { f.put('steps', o.x, .12, { o: { w: o.w + .4 } }); if (h.chance(p, 'lamp', .7)) f.put('lantern', o.x + .7, 2.05, {}); }
  if (p.roof !== 'parapet') f.band('gutter', f.H - .16, { far: true, slot: 'metal', color: 0xeceae4 });
}
