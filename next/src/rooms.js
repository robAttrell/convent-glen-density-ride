// The insides of shops and community places. None of this is real: the map knows where a place is and what it is, never what it
// looks like inside. Every place of one sort gets the same sort of room (a café, a shop, a waiting room, a hall set up for an event,
// a library, a counter, a gym, a classroom), drawn from plain boxes and lit evenly. The room is built when one walks in, far under
// the ground so that the street above does not show, and thrown away on the way out.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hash } from './data.js';
import { tr } from './lang.js';

/** Which room a kind of place gets. Places that are out of doors (parks, stops, stations) have none. */
const ROOM = { grocery: 'shop', greengrocer: 'shop', butcher: 'shop', supermarket: 'shop', convenience: 'shop', alcohol: 'shop', deli: 'shop', cafe: 'cafe', restaurant: 'cafe', fast_food: 'cafe', pub: 'cafe', bakery: 'cafe', ice_cream: 'cafe',
  clinic: 'clinic', dentist: 'clinic', physio: 'clinic', optician: 'clinic', vet: 'clinic', pharmacy: 'clinic', doctors: 'clinic',
  hall: 'hall', centre: 'hall', worship: 'hall', community_centre: 'hall', library: 'library', books: 'library',
  gym: 'gym', school: 'class', daycare: 'class', bank: 'counter', post_office: 'counter', hair: 'salon', barber: 'salon', laundry: 'laundry', cowork: 'class' };
const OUT = new Set(['park', 'playground', 'pitch', 'bus', 'station', 'garden', 'dog_park']);
export const roomOf = p => OUT.has(p.kind) || p.cat === 1 || p.cat === 5 ? null : ROOM[p.kind] || (p.cat === 0 ? 'hall' : p.cat === 4 ? 'clinic' : p.cat === 2 ? 'cafe' : 'shop');
const SIZE = { cafe: [10, 8, 3.2], shop: [13, 11, 3.4], clinic: [10, 8, 3], hall: [14, 19, 4.6], library: [13, 11, 3.4], gym: [13, 12, 4], class: [10, 9, 3], counter: [9, 7.5, 3.2], salon: [9, 7, 3], laundry: [9, 7, 3] };
const LIGHT = new THREE.Vector3(.35, .85, .4).normalize(), C = new THREE.Color();

/** Gathers boxes and rounds, each painted one colour and shaded by which way its faces look, since no lamp lights them. */
class Kit {
  constructor() { this.g = []; this.solid = []; }
  add(geo, col, lit = 0) { const g = geo.index ? geo.toNonIndexed() : geo, n = g.attributes.normal, a = new Float32Array(n.count * 3); C.set(col); for (let i = 0; i < n.count; i++) { const s = lit ? 1 : .62 + .38 * Math.max(0, n.getX(i) * LIGHT.x + n.getY(i) * LIGHT.y + n.getZ(i) * LIGHT.z) + (n.getY(i) < -.5 ? -.12 : 0); a[i * 3] = C.r * s; a[i * 3 + 1] = C.g * s; a[i * 3 + 2] = C.b * s; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); this.g.push(g); }
  /** A box by its size and the middle of its foot. block: one cannot walk through it. */
  box(w, h, d, col, x, y, z, block = false, lit = 0) { this.add(new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z), col, lit); if (block) this.solid.push([x - w / 2, z - d / 2, x + w / 2, z + d / 2]); }
  cyl(r, h, col, x, y, z, block = false, r2 = r) { this.add(new THREE.CylinderGeometry(r2, r, h, 14).translate(x, y + h / 2, z), col); if (block) this.solid.push([x - r, z - r, x + r, z + r]); }
  ball(r, col, x, y, z) { this.add(new THREE.SphereGeometry(r, 12, 8).translate(x, y, z), col); }
  /** A chair that faces compass bearing a (0: towards -z), its back behind it. */
  chair(x, z, a, col = 0x6b4a2f, h = .45) { const put = (g, c) => this.add(g.rotateY(-a).translate(x, 0, z), c); put(new THREE.BoxGeometry(.42, .05, .42).translate(0, h - .025, 0), col); for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) put(new THREE.BoxGeometry(.04, h - .05, .04).translate(i * .18, (h - .05) / 2, j * .18), 0x3a3a3a); put(new THREE.BoxGeometry(.42, .42, .05).translate(0, h + .24, .2), col); }
  table(x, z, r = .45, col = 0xb98a55) { this.cyl(r, .04, col, x, .72, z); this.cyl(.05, .72, 0x444444, x, 0, z, false); this.cyl(.22, .03, 0x444444, x, 0, z); this.solid.push([x - r * .7, z - r * .7, x + r * .7, z + r * .7]); }
  desk(w, d, x, z, col = 0xb98a55, h = .74) { this.box(w, .05, d, col, x, h - .05, z, true); for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) this.box(.05, h - .05, .05, 0x555555, x + i * (w / 2 - .06), 0, z + j * (d / 2 - .06)); }
  plant(x, z) { this.cyl(.2, .4, 0x8a5a3c, x, 0, z, true, .26); this.ball(.42, 0x3f7d3a, x, .85, z); this.ball(.3, 0x4f9547, x + .15, 1.2, z - .05); }
  /** Shelving with goods: a unit w long (along x unless turned), with rows of coloured packets on both faces. */
  shelves(x, z, len, turned, seed, h = 1.8, cols = GOODS, both = true) { const w = turned ? .5 : len, d = turned ? len : .5; this.box(w, h, d, 0xd9d4c8, x, 0, z, true); const n = Math.max(2, Math.round(len / .42)); for (let lv = 0; lv < 4; lv++) for (let i = 0; i < n; i++) for (const f of both ? [-1, 1] : [1]) { const col = cols[Math.floor(hash(seed + lv * 31 + i * 7 + f, 5) * cols.length)], t = (i + .5) / n * len - len / 2, ph = .22 + hash(seed + i, lv + 9) * .12, y = .12 + lv * (h - .2) / 4; turned ? this.box(.08, ph, len / n * .86, col, x + f * .27, y, z + t) : this.box(len / n * .86, ph, .08, col, x + t, y, z + f * .27); } }
  mesh() { const m = new THREE.Mesh(mergeGeometries(this.g), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })); m.frustumCulled = false; return m; }
}
const GOODS = [0xc0392b, 0xe08a1e, 0xe8c547, 0x4f9547, 0x2f7fa8, 0x7a4fa0, 0xf2efe6, 0x6b4a2f, 0xd96b8a], BOOKS = [0x7a2e2e, 0x2e4a7a, 0x2f6b4a, 0x8a6a2e, 0x5a3a6b, 0xb9b09a, 0x333a44], BRIGHT = [0xe2574c, 0xf2b134, 0x4aa3df, 0x58b368, 0xa56cc1];

/** Words on a wall. */
function board(lines, w, h, bg = '#1f3b4d', fg = '#fff') { const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round(1024 * h / w); const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; lines.forEach(([t, px, wt = 700, al = 1], i) => { g.globalAlpha = al; let s = px; do { g.font = `${wt} ${s}px "Archivo Narrow", "Arial Narrow", Arial, sans-serif`; s -= 4; } while (g.measureText(t).width > c.width - 80 && s > 20); g.fillText(t, c.width / 2, c.height * (i + 1) / (lines.length + 1)); }); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, fog: false })); m.frustumCulled = false; return m; }
/** A window: nothing of the street is behind it, so it is a pane of daylight. */
function pane(w, h) { const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d'), k = g.createLinearGradient(0, 0, 0, 128); k.addColorStop(0, '#bfe0f7'); k.addColorStop(.55, '#e9f3f9'); k.addColorStop(.56, '#b9c7a8'); k.addColorStop(1, '#9aa58c'); g.fillStyle = k; g.fillRect(0, 0, 64, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, fog: false })); m.frustumCulled = false; return m; }

const FILL = {
  cafe(K, W, D, H, s) { // a counter with a display case at the back, tables, a bench by the window
    K.box(5, 1.05, .7, 0x6b4a2f, -1.2, 0, -D / 2 + 1.6, true); K.box(5.1, .05, .8, 0xe9e4d8, -1.2, 1.05, -D / 2 + 1.6); K.box(1.6, .45, .55, 0xcfe6ee, -2.6, 1.1, -D / 2 + 1.6); K.box(.4, .32, .35, 0x2b2b2b, .6, 1.1, -D / 2 + 1.6); K.shelves(-1.2, -D / 2 + .35, 5, false, s, 2, GOODS, false); K.box(3, .9, .06, 0x23302b, 2.9, 1.5, -D / 2 + .08);
    for (const [x, z, n] of [[-3, .2, 2], [-.6, .6, 4], [2, .1, 3], [3.4, 2.2, 2], [-2.6, 2.4, 3]]) { K.table(x, z); for (let i = 0; i < n; i++) { const a = i / n * 6.283 + hash(s + x, i) * .5; K.chair(x + Math.sin(a) * .78, z - Math.cos(a) * .78, a + Math.PI, 0x8a5a3c); } }
    K.box(.5, .45, 3.2, 0x7a3b2e, W / 2 - .3, 0, .4, true); K.plant(-W / 2 + .5, D / 2 - .6); K.plant(W / 2 - .5, -D / 2 + 2.6);
  },
  shop(K, W, D, H, s, p) { // aisles of shelving, a till by the door
    const fresh = ['grocery', 'greengrocer', 'supermarket', 'butcher', 'convenience'].includes(p.kind), cols = p.kind === 'hardware' ? [0x555b61, 0xc0392b, 0xe8c547, 0x2f7fa8, 0x8a8f94, 0x3a3a3a] : p.kind === 'clothes' || p.kind === 'thrift' || p.kind === 'shoes' ? [0x2e4a7a, 0xb9b09a, 0x333a44, 0x9a3b4a, 0xe9e4d8, 0x5d7a4a] : GOODS;
    for (const x of [-4, -1.5, 1, 3.5]) K.shelves(x, -1, 6, true, s + x * 13, 1.8, cols); K.shelves(0, -D / 2 + .3, W - 1.5, false, s + 3, 2.1, cols, false); K.shelves(-W / 2 + .3, -1, 6, true, s + 5, 2.1, cols, false);
    if (fresh) for (let i = 0; i < 4; i++) { const x = W / 2 - 1; const z = -3.6 + i * 1.5; K.box(1.1, .7, 1.1, 0x9a7b4f, x, 0, z, true); for (let k = 0; k < 9; k++) K.ball(.14, [0xd0452e, 0xe8a03a, 0x6fae3d, 0xe8d24a][i], x - .32 + (k % 3) * .32, .8, z - .32 + Math.floor(k / 3) * .32); }
    K.box(2.6, .95, .7, 0x4a5a66, 3.6, 0, D / 2 - 2, true); K.box(.42, .34, .36, 0x222222, 3.2, .95, D / 2 - 2); K.box(.9, .02, .5, 0x1e1e1e, 4.2, .95, D / 2 - 2); for (let i = 0; i < 3; i++) K.box(.5, .4, .34, 0xc0392b, -W / 2 + 1.2 + i * .56, 0, D / 2 - .9);
  },
  clinic(K, W, D, H, s, p) { // a desk, chairs to wait on, doors to the rooms behind
    K.box(3.4, 1.05, .7, 0xe9e4d8, 2, 0, -D / 2 + 2.2, true); K.box(3.5, .05, .8, 0x4f8fa8, 2, 1.05, -D / 2 + 2.2); K.box(.5, .36, .08, 0x222222, 2.4, 1.1, -D / 2 + 2.3);
    for (let i = 0; i < 5; i++) K.chair(-W / 2 + .5, -2.4 + i * .75, -Math.PI / 2, 0x4f8fa8); for (let i = 0; i < 4; i++) K.chair(-2.4 + i * .75, D / 2 - .5, 0, 0x4f8fa8); K.box(1, .42, .6, 0xb98a55, -2.4, 0, .2, true); for (let i = 0; i < 3; i++) K.box(.22, .02, .3, BRIGHT[i], -2.7 + i * .3, .42, .2);
    for (const x of [-3, -.6]) { K.box(.95, 2.1, .06, 0xcdb89a, x, 0, -D / 2 + .05); K.box(.08, .04, .08, 0x777777, x + .35, 1, -D / 2 + .1); } K.plant(W / 2 - .5, D / 2 - .6);
    if (p.kind === 'pharmacy') { K.shelves(W / 2 - .3, .8, 4, true, s, 2, [0xf2efe6, 0x4f9547, 0x2f7fa8, 0xe2574c], false); K.box(.9, .26, .04, 0x2e9e5b, 2, 2.2, -D / 2 + .06, false, 1); K.box(.26, .9, .04, 0x2e9e5b, 2, 1.88, -D / 2 + .06, false, 1); }
  },
  hall(K, W, D, H, s, p) { // set up for an evening: a stage, rows of chairs, round tables at the back, coffee by the wall
    K.box(W - 3, .6, 3.4, 0x7a5a3a, 0, 0, -D / 2 + 1.9, true); K.box(W - 3, 2.9, .1, 0x7a2e3a, 0, .6, -D / 2 + .2); K.box(.5, 1.1, .4, 0x4a3524, -2.4, .6, -D / 2 + 2.6); K.box(.6, .04, .5, 0x4a3524, -2.4, 1.7, -D / 2 + 2.6); for (const x of [2, 3]) { K.cyl(.03, 1.3, 0x333333, x, .6, -D / 2 + 2.2); K.box(.28, .45, .25, 0x222222, x, 1.9, -D / 2 + 2.2); }
    const pew = p.kind === 'worship'; for (let r = 0; r < (pew ? 7 : 5); r++) { const z = -D / 2 + 5.6 + r * (pew ? 1.25 : 1.05); if (pew) for (const x of [-3.2, 3.2]) { K.box(4.6, .45, .45, 0x7a5a3a, x, 0, z, true); K.box(4.6, .5, .08, 0x7a5a3a, x, .45, z + .2); } else for (let i = 0; i < 10; i++) { const x = (i - 4.5) * .62 + (i > 4 ? .7 : -.7); K.chair(x, z, 0, 0x2f5d8a); } }
    if (!pew) { for (const [x, z] of [[-4, 4.6], [0, 5.4], [4, 4.6], [-2, 7.4], [2.4, 7.6]]) { K.table(x, z, .85, 0xf2efe6); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; K.chair(x + Math.sin(a) * 1.25, z - Math.cos(a) * 1.25, a + Math.PI, 0x2f5d8a); } K.cyl(.07, .22, BRIGHT[Math.floor(hash(s + x, 3) * 5)], x, .76, z); }
      K.box(.8, .76, 3.2, 0xf2efe6, W / 2 - .7, 0, 1.5, true); for (let i = 0; i < 2; i++) K.cyl(.16, .45, 0xb8bcc0, W / 2 - .7, .76, .6 + i * .6); for (let i = 0; i < 8; i++) K.cyl(.045, .09, 0xffffff, W / 2 - .85 + (i % 2) * .22, .76, 1.9 + Math.floor(i / 2) * .2); K.box(.06, 1.2, 2.4, 0xb98a55, -W / 2 + .06, 1.1, 2); for (let i = 0; i < 9; i++) K.box(.02, .28, .21, [0xffffff, 0xf7e27a, 0xbfe0f7, 0xf7c1c1][i % 4], -W / 2 + .1, 1.25 + Math.floor(i / 3) * .36, 1.2 + (i % 3) * .7, false, 1);
      for (let i = 0; i < 22; i++) { const t = i / 21, x = (t - .5) * (W - .6), y = H - .35 - Math.sin(t * Math.PI) * .5; const g = new THREE.ConeGeometry(.16, .3, 3).rotateX(Math.PI).translate(x, y, -D / 2 + 5); K.add(g, BRIGHT[i % 5], 1); } }
  },
  library(K, W, D, H, s) { // stacks, tables to read at, a corner for children
    K.shelves(0, -D / 2 + .3, W - 1, false, s, 2.2, BOOKS, false); K.shelves(-W / 2 + .3, -.5, 7, true, s + 2, 2.2, BOOKS, false); for (const x of [-3.2, -1, 1.2]) K.shelves(x, -1.6, 5, true, s + x * 9, 1.9, BOOKS);
    for (const z of [-2.8, .2]) { K.desk(1.8, .9, 4.2, z); for (const k of [-1, 1]) { K.chair(3.8, z + k * .8, k > 0 ? 0 : Math.PI, 0x4a6b5a); K.chair(4.7, z + k * .8, k > 0 ? 0 : Math.PI, 0x4a6b5a); } }
    K.box(2.4, 1, .7, 0x6b4a2f, 2.6, 0, D / 2 - 2.6, true); K.box(.5, .34, .06, 0x222222, 2.9, 1, D / 2 - 2.6); K.cyl(1.5, .02, 0xe2574c, -3.4, 0, D / 2 - 2.4); K.cyl(1, .02, 0xf2b134, -3.4, .01, D / 2 - 2.4); for (let i = 0; i < 3; i++) K.box(.45, .32, .45, BRIGHT[i + 1], -4.3 + i * .9, 0, D / 2 - 1.5 - (i % 2) * 1.2); K.plant(W / 2 - .5, D / 2 - .6);
  },
  gym(K, W, D, H, s) {
    for (let i = 0; i < 4; i++) { const x = -4.5 + i * 1.5, z = -D / 2 + 2; K.box(.8, .22, 1.9, 0x2b2b2b, x, 0, z, true); K.box(.06, 1.2, .06, 0x555555, x - .32, .2, z - .8); K.box(.06, 1.2, .06, 0x555555, x + .32, .2, z - .8); K.box(.74, .3, .08, 0x1e1e1e, x, 1.3, z - .82); }
    for (let i = 0; i < 3; i++) { const x = 2.4 + i * 1.3, z = -D / 2 + 1.8; K.box(.55, .5, 1.1, 0x3a3a3a, x, 0, z, true); K.cyl(.3, .08, 0x555b61, x, .35, z + .4); K.box(.05, .9, .05, 0x777777, x, .5, z - .4); K.box(.45, .04, .05, 0x777777, x, 1.4, z - .4); }
    for (let i = 0; i < 6; i++) K.box(.9, .03, 1.9, [0x4aa3df, 0x58b368, 0xa56cc1][i % 3], -4.4 + (i % 3) * 1.2, 0, 1.4 + Math.floor(i / 3) * 2.2); K.box(2.6, .9, .5, 0x333333, 3.6, 0, 3.4, true); for (let i = 0; i < 6; i++) { K.cyl(.11, .22, 0x1e1e1e, 2.6 + i * .4, .9, 3.3); K.cyl(.11, .22, 0x1e1e1e, 2.6 + i * .4, .9, 3.55); }
    K.box(1.6, .45, .4, 0x7a5a3a, .8, 0, 2.2, true); K.box(W - 2, 2, .04, 0xcfe0e8, 0, .5, -D / 2 + .06, false, 1); for (let i = 0; i < 4; i++) K.ball(.28, BRIGHT[i], -1 + i * .6, .28, 4.6);
  },
  class(K, W, D, H, s, p) {
    const small = p.kind !== 'cowork', h = small ? .52 : .74; for (const [x, z] of [[-2.6, -1.4], [0, -1.4], [2.6, -1.4], [-2.6, 1], [0, 1], [2.6, 1]]) { K.desk(1.3, .8, x, z, small ? BRIGHT[Math.floor(hash(s + x, z + 9) * 5)] : 0xb98a55, h); for (const k of [-1, 1]) K.chair(x + k * .32, z + .62, 0, small ? 0xf2b134 : 0x3a3a3a, small ? .32 : .45); }
    K.box(4.4, 1.3, .05, small ? 0x2f4a3a : 0xf2efe6, 0, 1, -D / 2 + .06, false, 1); K.shelves(-W / 2 + .3, 0, 5, true, s, 1.1, BRIGHT, false); if (small) { K.cyl(1.4, .02, 0x4aa3df, 3, 0, 3); for (let i = 0; i < 5; i++) K.box(.3, .3, .3, BRIGHT[i], 2.2 + (i % 3) * .5, 0, 2.6 + Math.floor(i / 3) * .5); } K.plant(W / 2 - .5, -D / 2 + .6);
  },
  counter(K, W, D, H, s) { // a long counter with wickets, a rope to queue along
    K.box(W - 1.2, 1.1, .7, 0x3d4f5e, 0, 0, -D / 2 + 2, true); K.box(W - 1.1, .05, .8, 0xe9e4d8, 0, 1.1, -D / 2 + 2); for (let i = 0; i < 3; i++) { const x = -2.5 + i * 2.5; K.box(1.7, .9, .04, 0xcfe6ee, x, 1.15, -D / 2 + 2.1, false, 1); K.box(.06, .95, .1, 0x555555, x - .9, 1.15, -D / 2 + 2.1); K.box(.4, .3, .3, 0x222222, x, 1.15, -D / 2 + 1.75); }
    for (let i = 0; i < 4; i++) K.cyl(.035, .95, 0xb8963a, -1.5 + (i % 2) * 3, 0, -.4 + Math.floor(i / 2) * 1.8, true); for (const z of [-.4, 1.4]) K.box(3, .04, .03, 0x7a2e3a, 0, .86, z); K.desk(1.4, .5, -W / 2 + 1, 1.6, 0xb98a55, 1); K.shelves(W / 2 - .3, .8, 3, true, s, 1.6, [0xf2efe6, 0xb9b09a, 0x8a6a2e], false);
  },
  salon(K, W, D, H, s) { // mirrors and chairs along one wall, a bench to wait on
    for (let i = 0; i < 4; i++) { const z = -2.3 + i * 1.5, x = -W / 2 + .1; K.box(.05, 1.3, 1, 0xdde9ee, x, .9, z, false, 1); K.box(.4, .05, 1.1, 0xe9e4d8, x + .2, .85, z); K.cyl(.28, .1, 0x555555, x + 1.2, 0, z, true); K.cyl(.05, .4, 0x777777, x + 1.2, .1, z); K.box(.55, .12, .55, 0x7a2e3a, x + 1.2, .5, z); K.box(.1, .6, .55, 0x7a2e3a, x + 1.5, .6, z); }
    K.box(1.8, 1.05, .6, 0x3a3a3a, 2.6, 0, D / 2 - 2.2, true); K.box(.5, .45, 2.6, 0x7a5a3a, W / 2 - .3, 0, -1.2, true); K.shelves(1.5, -D / 2 + .3, 3.5, false, s, 1.8, [0xf2efe6, 0xd96b8a, 0x2f7fa8, 0x333a44], false); K.plant(W / 2 - .5, D / 2 - .6);
  },
  laundry(K, W, D, H) {
    for (let i = 0; i < 7; i++) { const x = -W / 2 + .9 + i * .95, z = -D / 2 + .45; K.box(.85, 1.9, .8, 0xe9ecee, x, 0, z, true); for (const y of [.5, 1.4]) { const g = new THREE.CylinderGeometry(.27, .27, .04, 18).rotateX(Math.PI / 2).translate(x, y, z + .41); K.add(g, 0x2a3a4a, 1); } }
    K.desk(3, 1, 0, .8, 0xe9e4d8, .9); for (let i = 0; i < 3; i++) K.box(.55, .35, .4, BRIGHT[i + 1], -1 + i, .9, .8); for (let i = 0; i < 4; i++) K.chair(W / 2 - .45, -1 + i * .7, Math.PI / 2, 0x4f8fa8);
  },
};
const LOOKS = { cafe: [0x9a7a5a, 0xf3ead8], shop: [0xcfd2d0, 0xf4f4f0], clinic: [0xc9d6d8, 0xf2f6f6], hall: [0xb08d5e, 0xf1ead9], library: [0x7d8a6a, 0xf1ecdf], gym: [0x4a5058, 0xe6eaee], class: [0xc7b58f, 0xf7f1dd], counter: [0xb9b3a6, 0xeef0ee], salon: [0xa89a8c, 0xf4ece6], laundry: [0xb7c3c9, 0xf1f6f8] };

/** Builds the room of a place. Returns { group, y, w, d, start: [x, z], keep(p), dispose() }; x and z are counted from the middle of the floor, the door is in the middle of the wall at +z. */
export function build(p, title, sub, at, y) {
  const type = roomOf(p), [W, D, H] = SIZE[type], [floor, wall] = LOOKS[type], K = new Kit(), s = (p.i ?? 0) * 17 + 3, G = new THREE.Group(); G.position.set(at[0], y, at[1]);
  K.box(W, .2, D, floor, 0, -.2, 0); K.box(W, .2, D, 0xfafafa, 0, H, 0); K.box(W, H, .2, wall, 0, 0, -D / 2 - .1); K.box(W, H, .2, wall, 0, 0, D / 2 + .1); K.box(.2, H, D, wall, -W / 2 - .1, 0, 0); K.box(.2, H, D, wall, W / 2 + .1, 0, 0);
  for (const z of [-D / 2 + .03, D / 2 - .03]) K.box(W, .12, .04, 0x8a8478, 0, 0, z); for (const x of [-W / 2 + .03, W / 2 - .03]) K.box(.04, .12, D, 0x8a8478, x, 0, 0);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j += 2) K.box(1.2, .04, .5, 0xffffff, i * W / 3.2, H - .05, j * D / 4, false, 1); // lamps in the ceiling
  K.box(1.1, 2.15, .06, 0x5a4634, 0, 0, D / 2 - .03); K.box(.08, .04, .08, 0xb8963a, .4, 1.02, D / 2 - .08); K.box(.9, .22, .04, 0x2e9e5b, 0, 2.25, D / 2 - .04, false, 1); // the door out, and its green sign
  FILL[type](K, W, D, H, s, p); G.add(K.mesh());
  const ww = Math.min(2.6, W / 2 - 1.6); for (const k of [-1, 1]) { const w = pane(ww, 1.5); w.position.set(k * (.9 + ww / 2 + .4), 1.65, D / 2 - .01); w.rotation.y = Math.PI; G.add(w); }
  const sign = board([[title, 120], [sub, 62, 500, .9], [tr('An invented interior', 'Un intérieur inventé'), 40, 400, .7]], Math.min(W - 3, 5.2), 1.25); if (type === 'hall') { sign.position.set(W / 2 - .01, 2.6, -3); sign.rotation.y = -Math.PI / 2; } else if (type === 'salon' || type === 'counter' || type === 'gym' || type === 'class') { sign.position.set(W / 2 - .01, 2.1, 0); sign.rotation.y = -Math.PI / 2; } else { sign.position.set(-W / 2 + .01, 2.3, 1.6); sign.rotation.y = Math.PI / 2; sign.scale.setScalar(.7); } G.add(sign);
  const solid = K.solid, R = .32;
  return { group: G, type, y, w: W, d: D, start: [at[0], at[1] + D / 2 - 1.3],
    keep(q) { let x = q.x - at[0], z = q.z - at[1]; for (let n = 0; n < 2; n++) { x = Math.max(-W / 2 + R, Math.min(W / 2 - R, x)); z = Math.max(-D / 2 + R, Math.min(D / 2 - R, z)); for (const [a, b, c, d] of solid) { if (x <= a - R || x >= c + R || z <= b - R || z >= d + R) continue; const l = x - (a - R), r = c + R - x, u = z - (b - R), dn = d + R - z, m = Math.min(l, r, u, dn); if (m === l) x = a - R; else if (m === r) x = c + R; else if (m === u) z = b - R; else z = d + R; } } q.x = x + at[0]; q.z = z + at[1]; },
    dispose() { G.traverse(o => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); }); G.removeFromParent(); } };
}
