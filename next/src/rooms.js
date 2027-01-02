// The insides of shops and community places. None of this is real: the map knows where a place is and what it is, never what it
// looks like inside. Every place of one sort gets the same sort of room (a café, a shop, a waiting room, a hall set up for an event,
// a library, a counter, a gym, a classroom; and the larger ones: a rink, a pool, a gymnasium, a cinema or theatre, a climbing gym, a bowling alley), drawn from plain boxes and lit evenly. The room is built when one walks in, far under
// the ground so that the street above does not show, and thrown away on the way out.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hash } from './data.js';
import { tr } from './lang.js';

/** Which room a kind of place gets. Places that are out of doors (parks, stops, stations) have none. */
const ROOM = { grocery: 'shop', greengrocer: 'shop', butcher: 'shop', supermarket: 'shop', convenience: 'shop', alcohol: 'shop', deli: 'shop', cafe: 'cafe', restaurant: 'cafe', fast_food: 'cafe', pub: 'cafe', bakery: 'cafe', ice_cream: 'cafe',
  clinic: 'clinic', dentist: 'clinic', physio: 'clinic', optician: 'clinic', vet: 'clinic', pharmacy: 'clinic', doctors: 'clinic',
  hall: 'hall', centre: 'hall', worship: 'hall', community_centre: 'hall', library: 'library', books: 'library',
  gym: 'gym', school: 'class', daycare: 'class', bank: 'counter', post_office: 'counter', hair: 'salon', barber: 'salon', laundry: 'laundry', cowork: 'class',
  /* the larger places of the what-if (next/tools/infill.py) */ rink: 'rink', pool: 'pool', sports_hall: 'court', cinema: 'cinema', theatre: 'cinema', climbing: 'climb', bowling: 'bowl' };
const OUT = new Set(['park', 'playground', 'pitch', 'basketball', 'pickleball', 'bus', 'station', 'garden', 'dog_park']);
export const roomOf = p => OUT.has(p.kind) || p.cat === 1 || p.cat === 5 ? null : ROOM[p.kind] || (p.cat === 0 ? 'hall' : p.cat === 4 ? 'clinic' : p.cat === 2 ? 'cafe' : 'shop');
const SIZE = { cafe: [10, 8, 3.2], shop: [13, 11, 3.4], clinic: [10, 8, 3], hall: [14, 19, 4.6], library: [13, 11, 3.4], gym: [13, 12, 4], class: [10, 9, 3], counter: [9, 7.5, 3.2], salon: [9, 7, 3], laundry: [9, 7, 3], rink: [24, 32, 6.5], pool: [20, 30, 5.5], court: [20, 30, 7], cinema: [14, 18, 5.5], climb: [14, 12, 8], bowl: [16, 24, 3.6] };
const LIGHT = new THREE.Vector3(.35, .85, .4).normalize(), C = new THREE.Color();

/** Gathers boxes and rounds, each painted one colour and shaded by which way its faces look, since no lamp lights them. */
class Kit {
  constructor() { this.g = []; this.solid = []; this.seats = []; this.who = []; }
  /** Somebody stands here, facing compass bearing yaw. up: on a stage or a treadmill. seat: sits, this high. */
  person(x, z, yaw, role = 'guest', up = 0, seat = 0) { this.who.push({ x, z, yaw, role, up, seat }); }
  add(geo, col, lit = 0) { const g = geo.index ? geo.toNonIndexed() : geo, n = g.attributes.normal, P = g.attributes.position, a = new Float32Array(n.count * 3); C.set(col); for (let i = 0; i < n.count; i++) { const s = lit ? 1 : (.62 + .38 * Math.max(0, n.getX(i) * LIGHT.x + n.getY(i) * LIGHT.y + n.getZ(i) * LIGHT.z) + (n.getY(i) < -.5 ? -.12 : 0)) * (.8 + .2 * Math.min(1, Math.max(0, P.getY(i)) / .7)) /* darker towards the floor, as things are in a room */; a[i * 3] = C.r * s; a[i * 3 + 1] = C.g * s; a[i * 3 + 2] = C.b * s; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); this.g.push(g); }
  /** A box by its size and the middle of its foot. block: one cannot walk through it. */
  box(w, h, d, col, x, y, z, block = false, lit = 0) { this.add(new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z), col, lit); if (block) this.solid.push([x - w / 2, z - d / 2, x + w / 2, z + d / 2]); }
  cyl(r, h, col, x, y, z, block = false, r2 = r) { this.add(new THREE.CylinderGeometry(r2, r, h, 14).translate(x, y + h / 2, z), col); if (block) this.solid.push([x - r, z - r, x + r, z + r]); }
  ball(r, col, x, y, z) { this.add(new THREE.SphereGeometry(r, 12, 8).translate(x, y, z), col); }
  /** A chair that faces compass bearing a (0: towards -z), its back behind it. */
  chair(x, z, a, col = 0x6b4a2f, h = .45) { const put = (g, c) => this.add(g.rotateY(-a).translate(x, 0, z), c); put(new THREE.BoxGeometry(.42, .05, .42).translate(0, h - .025, 0), col); for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) put(new THREE.BoxGeometry(.04, h - .05, .04).translate(i * .18, (h - .05) / 2, j * .18), 0x3a3a3a); put(new THREE.BoxGeometry(.42, .42, .05).translate(0, h + .24, .2), col); this.seats.push({ x, z, yaw: a, role: 'guest', up: 0, seat: h }); }
  table(x, z, r = .45, col = 0xb98a55) { this.cyl(r, .04, col, x, .72, z); this.cyl(.05, .72, 0x444444, x, 0, z, false); this.cyl(.22, .03, 0x444444, x, 0, z); this.solid.push([x - r * .7, z - r * .7, x + r * .7, z + r * .7]); }
  desk(w, d, x, z, col = 0xb98a55, h = .74) { this.box(w, .05, d, col, x, h - .05, z, true); for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) this.box(.05, h - .05, .05, 0x555555, x + i * (w / 2 - .06), 0, z + j * (d / 2 - .06)); }
  plant(x, z) { this.cyl(.2, .4, 0x8a5a3c, x, 0, z, true, .26); this.ball(.42, 0x3f7d3a, x, .85, z); this.ball(.3, 0x4f9547, x + .15, 1.2, z - .05); }
  /** Shelving with goods: a unit w long (along x unless turned), with rows of coloured packets on both faces. */
  shelves(x, z, len, turned, seed, h = 1.8, cols = GOODS, both = true) { const w = turned ? .5 : len, d = turned ? len : .5; this.box(w, h, d, 0xd9d4c8, x, 0, z, true); const n = Math.max(2, Math.round(len / .42)); for (let lv = 0; lv < 4; lv++) for (const f of both ? [-1, 1] : [1]) { const y = .08 + lv * (h - .2) / 4; turned ? this.box(.03, .035, len, 0xf7f5ee, x + f * .3, y, z) : this.box(len, .035, .03, 0xf7f5ee, x, y, z + f * .3); } /* the edge of each shelf, where the prices are */ for (let lv = 0; lv < 4; lv++) for (let i = 0; i < n; i++) for (const f of both ? [-1, 1] : [1]) { const col = cols[Math.floor(hash(seed + lv * 31 + i * 7 + f, 5) * cols.length)], t = (i + .5) / n * len - len / 2, ph = .22 + hash(seed + i, lv + 9) * .12, y = .12 + lv * (h - .2) / 4; turned ? this.box(.08, ph, len / n * .86, col, x + f * .27, y, z + t) : this.box(len / n * .86, ph, .08, col, x + t, y, z + f * .27); } }
  mesh() { const m = new THREE.Mesh(mergeGeometries(this.g), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })); m.frustumCulled = false; return m; }
}
const GOODS = [0xc0392b, 0xe08a1e, 0xe8c547, 0x4f9547, 0x2f7fa8, 0x7a4fa0, 0xf2efe6, 0x6b4a2f, 0xd96b8a], BOOKS = [0x7a2e2e, 0x2e4a7a, 0x2f6b4a, 0x8a6a2e, 0x5a3a6b, 0xb9b09a, 0x333a44], BRIGHT = [0xe2574c, 0xf2b134, 0x4aa3df, 0x58b368, 0xa56cc1];

/** Words on a wall. */
function board(lines, w, h, bg = '#1f3b4d', fg = '#fff') { const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round(1024 * h / w); const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; lines.forEach(([t, px, wt = 700, al = 1], i) => { g.globalAlpha = al; let s = px; do { g.font = `${wt} ${s}px "Archivo Narrow", "Arial Narrow", Arial, sans-serif`; s -= 4; } while (g.measureText(t).width > c.width - 80 && s > 20); g.fillText(t, c.width / 2, c.height * (i + 1) / (lines.length + 1)); }); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, fog: false })); m.frustumCulled = false; return m; }
/** A window: nothing of the street is behind it, so it is a pane of daylight. */
function pane(w, h) { const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d'), k = g.createLinearGradient(0, 0, 0, 128); k.addColorStop(0, '#bfe0f7'); k.addColorStop(.55, '#e9f3f9'); k.addColorStop(.56, '#b9c7a8'); k.addColorStop(1, '#9aa58c'); g.fillStyle = k; g.fillRect(0, 0, 64, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, fog: false })); m.frustumCulled = false; return m; }

/** A flat surface w by h metres, painted by draw(g, q) on a canvas of q pixels to the metre. */
function skin(w, h, draw) { const q = Math.min(96, 1536 / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.round(w * q); c.height = Math.round(h * q); const g = c.getContext('2d'); draw(g, q, c.width, c.height); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, fog: false })); m.frustumCulled = false; return m; }
const css = (c, f = 1) => `rgb(${Math.min(255, Math.round((c >> 16) * f))},${Math.min(255, Math.round((c >> 8 & 255) * f))},${Math.min(255, Math.round((c & 255) * f))})`;
/** Shade where two surfaces meet: a band along each edge of a canvas. */
function edges(g, w, h, d, a, sides = 'lrtb') { for (const k of sides) { const v = k === 't' || k === 'b', far = k === 'r' ? w : k === 'b' ? h : 0, s = k === 'r' || k === 'b' ? -1 : 1, G = v ? g.createLinearGradient(0, far, 0, far + s * d) : g.createLinearGradient(far, 0, far + s * d, 0); G.addColorStop(0, `rgba(0,0,0,${a})`); G.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = G; v ? g.fillRect(0, Math.min(far, far + s * d), w, d) : g.fillRect(Math.min(far, far + s * d), 0, d, h); } }
const FLOOR = { cafe: 'wood', hall: 'wood', salon: 'wood', gym: 'rubber', library: 'carpet', counter: 'carpet', class: 'tile', shop: 'tile', clinic: 'tile', laundry: 'tile', rink: 'rubber', pool: 'tile', court: 'wood', cinema: 'carpet', climb: 'rubber', bowl: 'carpet' };
/** The floor: boards, tiles, carpet or rubber, the shade under the furniture and by the walls, and daylight from the two windows by the door. */
function floorOf(type, W, D, col, solid, seats, ww) {
  const m = skin(W, D, (g, q, w, h) => { const kind = FLOOR[type], r = Math.random; g.fillStyle = css(col); g.fillRect(0, 0, w, h);
    if (kind === 'wood') for (let y = 0; y < D; y += .13) { let x = -r() * 1.5; while (x < W) { const l = 1.1 + r() * 1.3; g.fillStyle = css(col, .9 + r() * .2); g.fillRect(x * q, y * q, l * q - 1, .13 * q - 1); x += l; } }
    else if (kind === 'tile') { const t = type === 'shop' ? .6 : .5; g.fillStyle = css(col, .8); g.fillRect(0, 0, w, h); for (let y = 0; y < D; y += t) for (let x = 0; x < W; x += t) { g.fillStyle = css(col, (type === 'laundry' && (Math.round(x / t) + Math.round(y / t)) % 2 ? .86 : .97) + r() * .06); g.fillRect(x * q + 1, y * q + 1, t * q - 2, t * q - 2); } }
    else { for (let i = 0; i < 9000; i++) { g.fillStyle = kind === 'rubber' && r() < .12 ? ['#7d8fa6', '#a39a7d', '#8aa38d'][i % 3] : css(col, .82 + r() * .36); g.fillRect(r() * w, r() * h, 2, 2); } if (kind === 'carpet') { g.strokeStyle = 'rgba(0,0,0,.07)'; g.lineWidth = 1; for (let x = .5; x < W; x += .5) { g.beginPath(); g.moveTo(x * q, 0); g.lineTo(x * q, h); g.stroke(); } for (let y = .5; y < D; y += .5) { g.beginPath(); g.moveTo(0, y * q); g.lineTo(w, y * q); g.stroke(); } } }
    for (const k of [-1, 1]) { const a = (W / 2 + k * 1.3) * q, b = (W / 2 + k * (1.3 + ww)) * q, far = h - 2.6 * q, sk = -.9 * q, G = g.createLinearGradient(0, h, 0, far); G.addColorStop(0, 'rgba(255,246,220,.34)'); G.addColorStop(1, 'rgba(255,246,220,0)'); g.fillStyle = G; g.beginPath(); g.moveTo(a, h); g.lineTo(b, h); g.lineTo(b + sk, far); g.lineTo(a + sk, far); g.closePath(); g.fill(); } /* daylight on the floor */
    g.save(); g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = .28 * q; g.fillStyle = 'rgba(0,0,0,.2)'; for (const [a, b, c, d] of solid) g.fillRect((a + W / 2) * q, (b + D / 2) * q, (c - a) * q, (d - b) * q); for (const c of seats) { g.beginPath(); g.arc((c.x + W / 2) * q, (c.z + D / 2) * q, .24 * q, 0, 6.3); g.fill(); } g.restore();
    edges(g, w, h, .7 * q, .3); });
  m.rotation.x = -Math.PI / 2; m.position.y = .004; return m;
}
const WAINSCOT = { cafe: [1, 0x7a5a3c, 'boards'], hall: [1.1, 0x8a6a44, 'boards'], gym: [1.2, 0x59606a], laundry: [1.4, 0xdfe9ec, 'tiles'], class: [.9, 0xe2d39c], salon: [1, 0xc9b3a6], clinic: [.95, 0xd3e2e4] }, STRIPE = { shop: [0x2e9e5b, 0xc0392b, 0x1f5a9c, 0xe08a1e], counter: [0x2f4a7a], clinic: [0x4f8fa8], library: [0x7d8a6a] };
/** A wall: paint, the lower part boarded, tiled or in a second colour where that sort of room has it, a band of colour high up, and shade in the corners. */
function wallOf(type, w, H, col, seed) {
  return skin(w, H, (g, q, cw, ch) => { g.fillStyle = css(col); g.fillRect(0, 0, cw, ch); for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(${Math.random() < .5 ? '0,0,0' : '255,255,255'},.035)`; g.fillRect(Math.random() * cw, Math.random() * ch, 3, 3); }
    const st = STRIPE[type]; if (st) { g.fillStyle = css(st[seed % st.length]); g.fillRect(0, ch - 2.62 * q, cw, .2 * q); }
    const wa = WAINSCOT[type]; if (wa) { const [t, c, how] = wa, y = ch - t * q; g.fillStyle = css(c); g.fillRect(0, y, cw, t * q); if (how === 'boards') { for (let x = 0; x < w; x += .12) { g.fillStyle = css(c, .92 + Math.random() * .16); g.fillRect(x * q, y, .12 * q - 1, t * q); } } else if (how === 'tiles') { g.strokeStyle = 'rgba(90,110,120,.35)'; g.lineWidth = 1; for (let x = 0; x < w; x += .2) { g.beginPath(); g.moveTo(x * q, y); g.lineTo(x * q, ch); g.stroke(); } for (let k = 0; k < t; k += .2) { g.beginPath(); g.moveTo(0, ch - k * q); g.lineTo(cw, ch - k * q); g.stroke(); } } g.fillStyle = css(c, .72); g.fillRect(0, y - .05 * q, cw, .06 * q); }
    edges(g, cw, ch, .55 * q, .2, 'lr'); edges(g, cw, ch, .5 * q, .16, 't'); edges(g, cw, ch, .45 * q, .22, 'b'); });
}
/** The ceiling: panels in a grid where there would be one, and the glow around each lamp. */
function ceilingOf(type, W, D) {
  const m = skin(W, D, (g, q, w, h) => { g.fillStyle = '#eceae3'; g.fillRect(0, 0, w, h); if (!['cafe', 'hall', 'salon'].includes(type)) { g.strokeStyle = 'rgba(120,120,115,.5)'; g.lineWidth = 2; for (let x = (W / 2) % .6; x < W; x += .6) { g.beginPath(); g.moveTo(x * q, 0); g.lineTo(x * q, h); g.stroke(); } for (let y = (D / 2) % .6; y < D; y += .6) { g.beginPath(); g.moveTo(0, y * q); g.lineTo(w, y * q); g.stroke(); } }
    for (let i = -1; i <= 1; i++) for (const j of [-1, 1]) { const x = (W / 2 + i * W / 3.2) * q, y = (D / 2 + j * D / 4) * q, G = g.createRadialGradient(x, y, 0, x, y, 1.5 * q); G.addColorStop(0, 'rgba(255,255,250,.85)'); G.addColorStop(1, 'rgba(255,255,250,0)'); g.fillStyle = G; g.fillRect(x - 1.5 * q, y - 1.5 * q, 3 * q, 3 * q); } edges(g, w, h, .6 * q, .16); });
  m.rotation.x = Math.PI / 2; return m;
}
/** Words that a room of this sort has on its walls. Like the rooms, they are invented. */
const poster = (G, lines, w, h, x, y, z, turn, bg, fg) => { const m = board(lines, w, h, bg, fg); m.position.set(x, y, z); m.rotation.y = turn; G.add(m); };
const WORDS = {
  shop(G, W, D, H) { [-2.75, -.25, 2.25].forEach((x, i) => poster(G, [[tr('Aisle', 'Allée') + ' ' + (i + 1), 300]], 1.06, .3, x, H - .84, -.975, 0, '#1f5a9c')); },
  clinic(G, W, D) { [[tr('Wash your', 'Lavez-vous'), tr('hands', 'les mains'), '#bfe0f7'], [tr('Flu shots', 'Vaccin contre'), tr('here', 'la grippe ici'), '#f7e27a'], [tr('Thank you for', 'Merci de'), tr('your patience', 'votre patience'), '#c8e6c9']].forEach(([a, b, c], i) => poster(G, [[a, 170], [b, 170]], .56, .78, W / 2 - .055, 1.65, -.8 + i * .9, -Math.PI / 2, c, '#1d2b33')); },
  hall(G, W, D, H, p) { if (p.kind !== 'worship') poster(G, [[tr('Community night', 'Soirée communautaire'), 170], [tr('Everyone welcome', 'Bienvenue à tous'), 90, 500]], 6, 1, 0, H - .75, -D / 2 + .27, 0, '#f2e9d0', '#7a2e3a'); },
  library(G, W, D) { poster(G, [[tr('New arrivals', 'Nouveautés'), 150], [tr('Story time: Saturday 10:30', 'Heure du conte : samedi 10 h 30'), 80, 500], [tr('Quiet study at the back', 'Étude silencieuse au fond'), 80, 500]], 2.6, 1.2, W / 2 - .012, 2.1, -1.4, -Math.PI / 2, '#2f6b4a'); },
  gym(G, W, D) { poster(G, [[tr('Classes this week', 'Cours cette semaine'), 130], [tr('Yoga · Monday 18:00', 'Yoga · lundi 18 h'), 84, 500], [tr('Spinning · Wednesday 19:00', 'Vélo · mercredi 19 h'), 84, 500], [tr('Seniors’ fitness · Friday 10:00', 'Aînés en forme · vendredi 10 h'), 84, 500]], 3, 1.5, -W / 2 + .012, 2.2, 1.5, Math.PI / 2, '#23282e'); },
  class(G, W, D, H, p) { const small = p.kind !== 'cowork'; poster(G, small ? [['A  B  C  D  E      1  2  3  4  5', 110], [tr('Today is Monday', 'Aujourd’hui, c’est lundi'), 90, 500], [tr('Snack · Story · Outside play', 'Collation · Histoire · Jeu dehors'), 80, 500]] : [[tr('This week', 'Cette semaine'), 110], [tr('Stand-up 9:30 · Lunch and learn Thursday', 'Mêlée 9 h 30 · Dîner-causerie jeudi'), 76, 500], [tr('Please book the meeting room', 'Réservez la salle de réunion'), 76, 500]], 4.3, 1.2, 0, 1.65, -D / 2 + .092, 0, small ? '#2f4a3a' : '#f2efe6', small ? '#f4f1e4' : '#22303a'); },
  counter(G, W, D) { poster(G, [[tr('Next, please', 'Au suivant'), 170]], 3, .5, 0, 2.6, -D / 2 + .012, 0, '#2f4a7a'); },
  salon(G, W, D) { poster(G, [[tr('Prices', 'Tarifs'), 130], [tr('Cut 28 · Colour 65', 'Coupe 28 · Couleur 65'), 90, 500], [tr('Children 18 · Beard 12', 'Enfants 18 · Barbe 12'), 90, 500]], 2, 1.1, -2.6, 2.05, -D / 2 + .012, 0, '#3a2f33', '#f4ece6'); },
  laundry(G, W, D) { poster(G, [[tr('Wash 4.50', 'Lavage 4,50'), 140], [tr('Dry 0.25 for 5 minutes', 'Séchage 0,25 pour 5 minutes'), 84, 500], [tr('Open 7 to 22', 'Ouvert de 7 h à 22 h'), 84, 500]], 2.4, 1.1, W / 2 - .012, 2.1, .2, -Math.PI / 2, '#1f5a9c'); },
  rink(G, W, D) { poster(G, [[tr('Public skating', 'Patinage libre'), 130], [tr('Saturday and Sunday 13:00', 'Samedi et dimanche 13 h'), 84, 500], [tr('Learn to skate · Tuesday 17:30', 'Initiation au patin · mardi 17 h 30'), 84, 500], [tr('Shinny · Thursday 20:00', 'Hockey libre · jeudi 20 h'), 84, 500]], 4, 2, 0, 3.6, -D / 2 + .012, 0, '#1f3b4d'); },
  pool(G, W, D) { poster(G, [[tr('Lane swim · 6:30 and 12:00', 'Longueurs · 6 h 30 et 12 h'), 100, 500], [tr('Family swim · Saturday 14:00', 'Bain familial · samedi 14 h'), 100, 500], [tr('Please shower before swimming', 'Douche obligatoire avant la baignade'), 80, 500]], 5, 1.6, -1.5, 3.4, -D / 2 + .012, 0, '#1f5a9c'); },
  court(G, W, D) { poster(G, [[tr('HOME 42      VISITORS 38', 'LOCAUX 42      VISITEURS 38'), 150], [tr('Period 3 · 04:12', 'Période 3 · 04:12'), 100, 500]], 5, 1.4, 0, 5.2, -D / 2 + .012, 0, '#141414', '#ff5a3c'); },
  cinema(G, W, D, H, p) { poster(G, p.kind === 'theatre' ? [[tr('This season', 'Cette saison'), 130], [tr('The Long Portage · a comedy', 'Le long portage · comédie'), 84, 500], [tr('Improv night · Fridays', 'Soirée d’impro · les vendredis'), 84, 500]] : [[tr('Now showing', 'À l’affiche'), 130], [tr('The Last Canoe · 19:00', 'Le dernier canot · 19 h'), 84, 500], [tr('Herons at Dawn · 21:15', 'Hérons à l’aube · 21 h 15'), 84, 500], [tr('Family matinee · Saturday 10:30', 'Matinée familiale · samedi 10 h 30'), 84, 500]], 2.6, 1.5, W / 2 - .012, 2.2, D / 2 - 3.2, -Math.PI / 2, '#141414', '#f4d35e'); },
  climb(G, W, D) { poster(G, [[tr('Check your knot', 'Vérifiez votre nœud'), 130], [tr('Check your partner', 'Vérifiez votre partenaire'), 110, 500], [tr('First visit? Ask at the desk', 'Première visite? Demandez au comptoir'), 80, 500]], 3, 1.3, W / 2 - .012, 2.2, 1.5, -Math.PI / 2, '#2b2b2b', '#f2b134'); },
  bowl(G, W, D) { poster(G, [[tr('Glow bowling · Friday 20:00', 'Quilles fluo · vendredi 20 h'), 110], [tr('Leagues · Tuesday and Wednesday', 'Ligues · mardi et mercredi'), 84, 500], [tr('Shoes at the counter', 'Souliers au comptoir'), 84, 500]], 3.4, 1.1, W / 2 - .012, 2.1, D / 2 - 6, -Math.PI / 2, '#3a2f5a', '#f4ece6'); },
};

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
  rink(K, W, D, H, s) { /* a sheet of ice inside white boards, a players' bench, stands, the ice resurfacer, skates to rent by the door */
    const w = W - 6, d = D - 8, z0 = -1; K.box(w, .03, d, 0xeef6fb, 0, 0, z0, false, 1); K.box(w, .004, .3, 0xd0342c, 0, .03, z0, false, 1); for (const k of [-1, 1]) { K.box(w, .004, .3, 0x2f6fd0, 0, .03, z0 + k * 4.5, false, 1); K.box(w, .004, .06, 0xd0342c, 0, .03, z0 + k * (d / 2 - 2.6), false, 1); K.cyl(.9, .004, 0xd0342c, k * 4.5, .03, z0 + k * 8); K.cyl(.82, .005, 0xeef6fb, k * 4.5, .03, z0 + k * 8); }
    K.cyl(1.5, .004, 0x2f6fd0, 0, .031, z0); K.cyl(1.42, .005, 0xeef6fb, 0, .031, z0);
    for (const k of [-1, 1]) { K.box(.16, 1.1, d, 0xf7f7f4, k * (w / 2 + .08), 0, z0, true); K.box(.18, .18, d, 0xe8c547, k * (w / 2 + .08), 0, z0); K.box(w, 1.1, .16, 0xf7f7f4, 0, 0, z0 - d / 2 - .08, true); }
    for (const k of [-1, 1]) K.box(w / 2 - 1.1, 1.1, .16, 0xf7f7f4, k * (w / 4 + .55), 0, z0 + d / 2 + .08, true); K.box(w, .18, .16, 0xe8c547, 0, 0, z0 - d / 2 - .08);
    for (const k of [-1, 1]) { const z = z0 + k * (d / 2 - 2.6); K.box(1.83, .05, .05, 0xd0342c, 0, 1.2, z); for (const e of [-1, 1]) K.box(.05, 1.2, .05, 0xd0342c, e * .9, 0, z); K.box(1.83, 1.1, .03, 0xf2f2f2, 0, 0, z + k * .7); }
    K.box(.45, .45, 7, 0x7a5a3a, -W / 2 + 1.3, 0, z0 - 4, true); K.box(.45, .45, 7, 0x7a5a3a, -W / 2 + 1.3, 0, z0 + 5, true);
    for (let i = 0; i < 3; i++) K.box(.75, .42 * (3 - i), d - 4, i % 2 ? 0x8a8f94 : 0x9aa0a6, W / 2 - .4 - i * .75, 0, z0, true);
    K.box(3, 1.5, 1.6, 0x2f5d8a, -W / 2 + 5, 0, -D / 2 + 1.2, true); K.box(1, .7, 1.2, 0xe9ecee, -W / 2 + 5.6, 1.5, -D / 2 + 1.2); for (const e of [-1, 1]) K.cyl(.32, .3, 0x1e1e1e, -W / 2 + 5 + e, 0, -D / 2 + 2.05);
    K.box(3.4, 1.05, .7, 0x3d4f5e, W / 2 - 4.5, 0, D / 2 - 2.4, true); K.shelves(W / 2 - .3, D / 2 - 2.6, 3.4, true, s, 1.9, [0x1e1e1e, 0xf2efe6, 0x8a8f94, 0x2f5d8a], false);
  },
  pool(K, W, D, H, s) { /* a 25 m pool of five lanes, starting blocks, a lifeguard's chair, a warm pool for the little ones, benches on the deck */
    const x0 = -2.5, z0 = -1.5, w = 11, d = 25; K.box(w + .6, .05, d + .6, 0xf2efe6, x0, 0, z0); K.box(w, .06, d, 0x2f9fd0, x0, 0, z0, true, 1);
    for (let i = 1; i < 5; i++) for (let j = 0; j < 25; j++) K.box(.09, .05, .96, j % 2 ? 0xd0342c : 0xf7f7f4, x0 - w / 2 + i * w / 5, .05, z0 - d / 2 + j + .5, false, 1);
    for (let i = 0; i < 5; i++) { const x = x0 - w / 2 + (i + .5) * w / 5; K.box(.55, .5, .6, 0xe9ecee, x, 0, z0 + d / 2 + .75, true); K.box(.5, .04, .55, 0x2f5d8a, x, .5, z0 + d / 2 + .75); K.box(.2, .004, d - 2, 0x1a5f8a, x, .061, z0, false, 1); }
    { const x = x0 + w / 2 + 1.5, z = z0 - 3; for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) K.box(.06, 1.7, .06, 0xf7f7f4, x + i * .3, 0, z + j * .3); K.box(.7, .06, .7, 0xf7f7f4, x, 1.7, z); K.box(.7, .6, .06, 0xd0342c, x + .0, 1.76, z); K.solid.push([x - .4, z - .4, x + .4, z + .4]); K.cyl(.3, .08, 0xe8702a, x + .6, .9, z + .2); }
    K.cyl(2.3, .5, 0xd9e6ea, W / 2 - 3, 0, -D / 2 + 3.5, true); K.cyl(2, .51, 0x4fb8e0, W / 2 - 3, 0, -D / 2 + 3.5); for (let i = 0; i < 4; i++) K.ball(.16, BRIGHT[i], W / 2 - 3.8 + i * .5, .6, -D / 2 + 3.2 + (i % 2) * .7);
    for (let i = 0; i < 3; i++) K.box(.5, .45, 2.4, 0x7a9aa8, W / 2 - .4, 0, 1 + i * 3.4, true); for (let i = 0; i < 6; i++) K.box(.5, .06, .9, BRIGHT[i % 5], W / 2 - 1.3 - Math.floor(i / 3) * .7, .0, 9.5 - (i % 3) * 1.2);
    for (const x of [-W / 2 + 2.5, -W / 2 + 5.5]) { K.box(1, 2.1, .06, 0x2f5d8a, x, 0, -D / 2 + .05); } K.box(3, .05, .45, 0xf7f7f4, x0, .9, z0 - d / 2 - 1.6); K.box(.4, .9, .4, 0xe9ecee, x0, 0, z0 - d / 2 - 1.2, true); K.shelves(-W / 2 + .3, D / 2 - 3.5, 3, true, s, 1.6, [0xf2efe6, 0x4aa3df, 0xf2b134], false);
  },
  court(K, W, D, H, s) { /* a full basketball court with its lines and two hoops, stands along one side, balls on a rack */
    const w = 15, d = 26, z0 = -1, L = 0xf7f7f4; for (const k of [-1, 1]) { K.box(.06, .004, d, L, k * w / 2, .005, z0, false, 1); K.box(w, .004, .06, L, 0, .005, z0 + k * d / 2, false, 1); K.box(4.9, .004, 5.8, 0x2f5d8a, 0, .004, z0 + k * (d / 2 - 2.9), false, 1); K.cyl(1.8, .004, 0x2f5d8a, 0, .0035, z0 + k * (d / 2 - 5.8)); }
    K.box(w, .004, .06, L, 0, .005, z0, false, 1); K.cyl(1.8, .004, 0xd0342c, 0, .004, z0);
    for (const k of [-1, 1]) { const z = z0 + k * (d / 2 + .6); K.box(.12, H - 3.5, .12, 0x3a3a3a, 0, 3.5, z - k * 1.1); /* the hoops hang from the ceiling, so the floor stays clear */ K.box(1.8, 1.05, .05, 0xf7f7f4, 0, 2.75, z - k * 1.2, false, 1); K.box(.6, .45, .06, 0xd0342c, 0, 2.95, z - k * 1.22); K.add(new THREE.TorusGeometry(.23, .02, 6, 16).rotateX(Math.PI / 2).translate(0, 3.05, z - k * 1.5), 0xe8702a, 1); }
    for (let i = 0; i < 3; i++) K.box(.75, .42 * (3 - i), d - 6, i % 2 ? 0x8a6a44 : 0x9a7a52, W / 2 - .4 - i * .75, 0, z0, true);
    K.box(1.6, .9, .5, 0x555b61, -W / 2 + .5, 0, 4, true); for (let i = 0; i < 5; i++) K.ball(.12, 0xe8702a, -W / 2 + .5, 1.02, 3.4 + i * .3); K.box(.45, .45, 5, 0x7a5a3a, -W / 2 + .4, 0, -4, true); K.box(.3, 2, 2, 0x2f5d8a, -W / 2 + .2, .0, -D / 2 + 1.4);
  },
  cinema(K, W, D, H, s, p) { /* rows of seats before a screen (a cinema) or a stage with its curtain (a theatre); tickets and popcorn by the door */
    const stage = p.kind === 'theatre'; if (stage) { K.box(W - 2, .9, 3.6, 0x7a5a3a, 0, 0, -D / 2 + 1.9, true); K.box(W - 2, H - 1.2, .1, 0x23282e, 0, .9, -D / 2 + .15); for (const k of [-1, 1]) K.box(1.6, H - 1.2, .25, 0x8a1f2b, k * (W / 2 - 1.9), .9, -D / 2 + 3.3); K.box(W - 2, .7, .3, 0x8a1f2b, 0, H - .9, -D / 2 + 3.4); K.box(1.4, 1.1, .7, 0xb98a55, 1.5, .9, -D / 2 + 1.6); K.box(.5, 1.5, .5, 0x4f9547, -3, .9, -D / 2 + 1.2); }
    else { K.box(W - 2.4, 4, .06, 0xf7f7f2, 0, 1, -D / 2 + .1, false, 1); K.box(W - 2, 4.3, .04, 0x141414, 0, .85, -D / 2 + .06); for (const k of [-1, 1]) K.box(.5, 1.2, .4, 0x1e1e1e, k * (W / 2 - .6), 2.2, -D / 2 + .4); }
    for (let r = 0; r < 8; r++) for (let i = 0; i < 12; i++) { if (i === 3 || i === 8) continue; K.chair((i - 5.5) * .85, -D / 2 + (stage ? 6.2 : 4.6) + r * 1.1, 0, r % 2 ? 0x8a1f2b : 0x9a2a34, .42); }
    K.box(3, 1.05, .7, 0x2b2b2b, W / 2 - 2.4, 0, D / 2 - 1.7, true); K.box(.7, .8, .6, 0xf2c438, W / 2 - 1.6, 1.05, D / 2 - 1.7, false, 1); K.box(.74, .12, .64, 0xc0392b, W / 2 - 1.6, 1.85, D / 2 - 1.7); for (let i = 0; i < 4; i++) K.cyl(.07, .2, i % 2 ? 0xd0342c : 0xf7f7f4, W / 2 - 3.4 + i * .3, 1.05, D / 2 - 1.75, false, .1);
    K.cyl(.035, .95, 0xb8963a, -W / 2 + 2.2, 0, D / 2 - 2.6, true); K.cyl(.035, .95, 0xb8963a, -W / 2 + .6, 0, D / 2 - 2.6, true); K.box(1.6, .04, .03, 0x7a2e3a, -W / 2 + 1.4, .86, D / 2 - 2.6);
  },
  climb(K, W, D, H, s) { /* walls of holds to the ceiling, a boulder in the middle, mats, ropes, a desk and shoes to rent */
    const face = (x, y, z, w, h, turn, seed, n) => { for (let i = 0; i < n; i++) { const a = (hash(seed + i, 1) - .5) * w, b = .4 + hash(seed + i, 2) * (h - .6), c = BRIGHT[Math.floor(hash(seed + i, 3) * 5)]; K.ball(.07 + hash(seed + i, 4) * .06, c, x + (turn ? 0 : a), y + b, z + (turn ? a : 0)); } };
    K.box(W - .6, H - .3, .5, 0xcdbf9f, 0, 0, -D / 2 + .25, true); K.box(4, 3, 1.2, 0xbfae8a, -2, H - 3.3, -D / 2 + 1.1); face(0, 0, -D / 2 + .52, W - 1, H - .6, 0, s, 150); face(-2, H - 3.3, -D / 2 + 1.72, 3.8, 2.9, 0, s + 400, 30);
    K.box(.5, H - .3, D - 5.5, 0xd6c9aa, -W / 2 + .25, 0, -1.8, true); face(-W / 2 + .52, 0, -1.8, D - 6, H - .6, 1, s + 900, 90);
    K.box(3.2, 3.6, 2.4, 0x9aa0a6, 2.6, 0, .6, true); face(2.6, 0, 1.82, 3, 3.5, 0, s + 1300, 34); face(.98, 0, .6, 2.2, 3.5, 1, s + 1500, 26); K.box(5, .3, 4.4, 0x2f5d8a, 2.6, 0, .6); K.box(W - 1.2, .3, 2.2, 0x2f5d8a, .2, 0, -D / 2 + 1.7);
    for (let i = 0; i < 5; i++) { const x = -4.5 + i * 2.3; K.box(.03, H - 1.2, .03, [0xe2574c, 0x58b368, 0x4aa3df][i % 3], x, 1, -D / 2 + .75); K.box(.03, H - 1.2, .03, 0xf2efe6, x + .18, 1, -D / 2 + .95); }
    K.box(2.6, 1.05, .7, 0x3d4f5e, W / 2 - 2.2, 0, D / 2 - 2.2, true); K.shelves(W / 2 - .3, D / 2 - 4.6, 2.6, true, s, 1.7, [0x1e1e1e, 0xe2574c, 0xf2b134, 0x4aa3df], false); for (let i = 0; i < 3; i++) K.cyl(.16, .28, 0xf2efe6, -W / 2 + 1.4 + i * .5, 0, D / 2 - .8); K.box(.45, .45, 2.4, 0x7a5a3a, -W / 2 + 1.6, 0, D / 2 - 2.6, true);
  },
  bowl(K, W, D, H, s) { /* six lanes with their pins, ball returns, seats to wait on, shoes at the counter */
    const n = 6, p = 1.9, x1 = -W / 2 + 1.5, zf = -D / 2 + 1, len = 15, zc = zf + len / 2;
    for (let i = 0; i < n; i++) { const x = x1 + i * p; K.box(1.06, .03, len, 0xdcb878, x, 0, zc, false, 1); for (const k of [-1, 1]) K.box(.22, .02, len, 0x3a3a3a, x + k * .64, 0, zc); for (let j = 0; j < 7; j++) K.box(.03, .004, .12, 0x5a3a2a, x - .45 + j * .15, .03, zf + len - 4.5 + Math.abs(j - 3) * .25, false, 1);
      let q = 0; for (let r = 0; r < 4; r++) for (let c = 0; c <= r; c++) { if (hash(s + i * 7, q++) < .25) continue; K.cyl(.055, .38, 0xf7f7f4, x + (c - r / 2) * .3, .03, zf + 1.1 - r * .26, false, .03); } K.box(1.5, .5, .06, 0x141414, x, 2.2, zf + .4, false, 1); K.box(.5, .2, .04, [0xe2574c, 0xf2b134, 0x4aa3df][i % 3], x, 2.35, zf + .44, false, 1); }
    K.box(n * p, 1.1, .3, 0x23282e, x1 + (n - 1) * p / 2, 1.05, zf + .2); K.solid.push([x1 - .9, zf - 1, x1 + (n - 1) * p + .9, zf + len]);
    for (let i = 0; i < n; i += 2) { const x = x1 + i * p + p / 2, z = zf + len + 1.4; K.box(.5, .55, 1.8, 0x555b61, x, 0, z, true); for (let j = 0; j < 4; j++) K.ball(.11, BRIGHT[(i + j) % 5], x, .66, z - .6 + j * .4); K.table(x, z + 2.6, .5, 0xe9dfc8); for (let j = 0; j < 4; j++) { const a = j / 4 * 6.283 + .8; K.chair(x + Math.sin(a) * .85, z + 2.6 - Math.cos(a) * .85, a + Math.PI, 0xd0342c); } }
    K.box(.7, 1.05, 3.4, 0x3a2f5a, W / 2 - 1.9, 0, D / 2 - 4, true); K.shelves(W / 2 - .3, D / 2 - 4, 4.6, true, s, 1.9, [0xd0342c, 0x2f5d8a, 0xf2efe6, 0x1e1e1e], false); K.plant(-W / 2 + .6, D / 2 - .7);
  },
};

/** What makes a room look used: the people in it (staff where they work, others where they would stand; some of the chairs are taken too), and the small things. */
const MORE = {
  cafe(K, W, D, H, s, p, G) {
    K.person(-1.6, -D / 2 + .95, Math.PI, 'staff'); K.person(.3, -D / 2 + .95, Math.PI, 'staff'); K.person(-1.2, -D / 2 + 2.6, 0); K.person(-.9, -D / 2 + 3.5, .2);
    K.box(.6, .5, .45, 0xb8bcc0, .2, 1.1, -D / 2 + 1.5); K.cyl(.05, .1, 0x222222, .05, 1.1, -D / 2 + 1.85); K.cyl(.05, .1, 0x222222, .35, 1.1, -D / 2 + 1.85); for (let i = 0; i < 6; i++) { K.box(.16, .07, .13, [0xc98a3c, 0xe2c08a, 0x7a4a2a][i % 3], -3.15 + i * .22, 1.13, -D / 2 + 1.55); K.cyl(.07, .06, [0xe8c9a0, 0xd96b8a, 0xf2efe6][i % 3], -3.15 + i * .22, 1.3, -D / 2 + 1.7); } K.box(1.5, .02, .5, 0xffffff, -2.6, 1.28, -D / 2 + 1.6);
    for (const [x, z] of [[-3, .2], [-.6, .6], [2, .1], [3.4, 2.2], [-2.6, 2.4]]) { K.cyl(.045, .08, 0xffffff, x + .14, .76, z + .08); K.cyl(.11, .012, 0xf2efe6, x - .12, .76, z - .1); K.cyl(.04, .07, 0xffffff, x - .2, .76, z + .16); K.box(.012, .9, .012, 0x222222, x, H - .9, z); K.cyl(.2, .22, 0x2b2b2b, x, H - 1.1, z, false, .06); }
    for (let i = 0; i < 3; i++) K.box(.04, .55, .75, BRIGHT[(i + s) % 5], -W / 2 + .03, 1.35, -1.6 + i * 1.3, false, 1); K.box(.5, .9, .35, 0x3a3a3a, W / 2 - .4, 0, -D / 2 + 1.2, true); for (let i = 0; i < 4; i++) K.cyl(.05, .12, 0xffffff, W / 2 - .52 + (i % 2) * .22, .9, -D / 2 + 1.1 + Math.floor(i / 2) * .2);
    const m = board([[tr('Today', 'Aujourd’hui'), 110], [tr('Coffee · Tea · Latte', 'Café · Thé · Latté'), 78, 500], [tr('Soup · Sandwich · Muffin', 'Soupe · Sandwich · Muffin'), 78, 500]], 2.9, .85, '#23302b', '#f4efe0'); m.position.set(2.9, 1.95, -D / 2 + .12); G.add(m);
  },
  shop(K, W, D, H, s) {
    K.person(3.6, D / 2 - 1.25, 0, 'staff'); K.person(3.5, D / 2 - 2.85, Math.PI); K.person(-2.75, -2, -Math.PI / 2); K.person(2.25, -.2, Math.PI / 2); K.person(-.25, -3, Math.PI / 2); K.person(-2.6, 1.2, .4);
    for (const x of [-2.75, -.25, 2.25]) { K.box(1.1, .32, .04, 0x1f5a9c, x, H - 1, -1, false, 1); K.box(.012, .7, .012, 0x777777, x - .4, H - .7, -1); K.box(.012, .7, .012, 0x777777, x + .4, H - .7, -1); }
    K.box(.55, .5, .85, 0x9aa0a6, 2.25, .32, 1.1, true); K.box(.55, .04, .04, 0x555555, 2.25, .95, 1.55); for (const i of [-1, 1]) for (const j of [-1, 1]) K.cyl(.05, .3, 0x333333, 2.25 + i * .22, 0, 1.1 + j * .35); for (let i = 0; i < 4; i++) K.box(.2, .2, .2, GOODS[(i * 3 + s) % GOODS.length], 2.1 + (i % 2) * .26, .82, .9 + Math.floor(i / 2) * .3);
    K.box(3.4, .45, .04, 0x2e9e5b, 0, 2.55, -D / 2 + .06, false, 1); K.box(.4, .28, .3, GOODS[1], 3.9, .95, D / 2 - 2); K.box(.25, .32, .2, 0xf2efe6, 4.4, .97, D / 2 - 2.1); for (let i = 0; i < 5; i++) K.box(.12, .1, .12, GOODS[(i + 2) % GOODS.length], 2.7 + i * .15, .95, D / 2 - 2.25);
  },
  clinic(K, W, D) {
    K.person(2, -D / 2 + 1.45, Math.PI, 'staff'); K.person(1.7, -D / 2 + 3.1, 0); K.person(-1, -.6, 2.2);
    K.cyl(.16, .95, 0xe9eef0, -W / 2 + .4, 0, -D / 2 + .5, true); K.cyl(.14, .36, 0x9fd0ea, -W / 2 + .4, .95, -D / 2 + .5); for (let i = 0; i < 3; i++) K.box(.04, .8, .58, [0xbfe0f7, 0xf7e27a, 0xc8e6c9][i], W / 2 - .03, 1.25, -.8 + i * .9, false, 1); K.box(.9, .02, .6, 0xf2efe6, 1.2, 1.1, -D / 2 + 2.2); K.cyl(.04, .14, 0x2f7fa8, 3.3, 1.1, -D / 2 + 2.2);
    for (let i = 0; i < 5; i++) K.box(.22, .22, .22, BRIGHT[i], 3.2 + (i % 3) * .3, Math.floor(i / 3) * .22, 2.4 + (i % 2) * .3); K.cyl(.9, .02, 0xf2b134, 3.5, 0, 2.6);
  },
  hall(K, W, D, H, s, p) {
    K.person(-2.4, -D / 2 + 2.05, Math.PI, 'speaker', .6); if (p.kind === 'worship') return; K.person(W / 2 - 1.55, 1.2, Math.PI / 2, 'staff'); K.person(W / 2 - 1.6, 2.3, Math.PI / 2); K.person(-5.2, 6.1, Math.PI / 2); K.person(-4.2, 6.2, -Math.PI / 2); K.person(5.4, 7.6, -.6); K.person(.5, 8.4, 0);
    K.box(1.5, 1.1, .6, 0x1e1e1e, 4.3, .6, -D / 2 + 1.1); K.box(1.3, .05, .3, 0xf2efe6, 4.3, 1.5, -D / 2 + 1.4); K.cyl(.03, 1.7, 0x555555, -W / 2 + .5, 0, D / 2 - .6, true); for (let i = 0; i < 5; i++) K.box(.3, .7, .12, [0x2e4a7a, 0x7a2e3a, 0x333a44, 0x5d7a4a, 0xb9b09a][i], -W / 2 + .5 + Math.sin(i * 1.3) * .2, .95, D / 2 - .6 + Math.cos(i * 1.3) * .2);
    for (let i = 0; i < 6; i++) K.box(.24, .16, .24, 0xf2efe6, W / 2 - .8, .76, 2.5 + (i % 3) * .28); K.box(.7, .5, .5, 0x4f8fa8, W / 2 - .7, 0, 4.2, true); K.box(1.6, .9, .5, 0x8a5a3c, -W / 2 + .4, 0, 5.5, true);
  },
  library(K, W, D) {
    K.person(2.6, D / 2 - 3.4, Math.PI, 'staff'); K.person(2.3, D / 2 - 1.8, 0); K.person(-2.1, -1.8, -Math.PI / 2); K.person(.1, -2.6, Math.PI / 2); K.person(-3.5, D / 2 - 3.4, 2.6);
    K.box(.5, .8, .9, 0x8a8f94, .3, 0, 2, true); for (let i = 0; i < 6; i++) K.box(.06, .26, .18, BOOKS[i % BOOKS.length], .18 + (i % 3) * .1, .8, 1.75 + Math.floor(i / 3) * .4); for (const z of [-2.8, .2]) { K.box(.42, .3, .04, 0x222222, 3.9, .74, z); K.box(.3, .02, .2, 0x8a8f94, 3.9, .74, z + .25); for (let i = 0; i < 3; i++) K.box(.2, .04, .28, BOOKS[(i + 2) % BOOKS.length], 4.6, .74 + i * .04, z); }
    K.ball(.2, 0x2f7fa8, 3.5, 1.25, D / 2 - 2.6); K.cyl(.03, .1, 0x8a6a2e, 3.5, 1, D / 2 - 2.6); for (let i = 0; i < 4; i++) K.box(.25, .05, .3, BRIGHT[i], -3.8 + i * .3, .02, D / 2 - 2.4 + (i % 2) * .3);
  },
  gym(K, W, D) {
    K.person(-4.5, -D / 2 + 2.1, 0, 'guest', .22); K.person(-1.5, -D / 2 + 2.1, 0, 'guest', .22); K.person(-4.4, 1.4, Math.PI / 2); K.person(-2, 3.6, -.4); K.person(3.2, 2.6, .3); K.desk(1.6, .6, -4.4, D / 2 - 1.4, 0x3d4f5e, 1); K.person(-4.4, D / 2 - .7, 0, 'staff');
    for (let i = 0; i < 7; i++) K.box(.45, 1.9, .45, [0x2f5d8a, 0x3d4f5e][i % 2], W / 2 - .3, 0, -1.4 + i * .47, true); K.cyl(.18, .9, 0xb8bcc0, W / 2 - .5, 0, 3.2, true); for (let i = 0; i < 3; i++) K.box(.5, .1, .3, 0xf2efe6, -3.9 + i * .18, 1 + i * .1, D / 2 - 1.5); K.box(.34, .34, .03, 0xffffff, 0, 3, -D / 2 + .09, false, 1);
  },
  class(K, W, D, H, s, p) {
    K.person(1.6, -D / 2 + 1, Math.PI, 'staff'); const small = p.kind !== 'cowork'; if (small) K.person(3.2, 2.2, -1); for (const [x, z] of [[-2.6, -1.4], [0, -1.4], [2.6, -1.4], [-2.6, 1], [0, 1], [2.6, 1]]) { K.box(.26, .34, .16, BRIGHT[Math.floor(hash(s + x, z + 3) * 5)], x + .8, 0, z + .5); K.box(.3, .02, .22, 0xffffff, x - .2, small ? .525 : .745, z - .1); K.cyl(.035, .1, BRIGHT[Math.floor(hash(s + z, x + 5) * 5)], x + .4, small ? .52 : .74, z - .2); }
    for (let i = 0; i < 10; i++) K.box(.04, .3, .3, BRIGHT[i % 5], W / 2 - .03, 2.2, -3.2 + i * .68, false, 1);
  },
  counter(K, W, D) {
    for (const i of [0, 1]) K.person(-2.5 + i * 2.5, -D / 2 + 1.2, Math.PI, 'staff'); K.person(0, -D / 2 + 2.95, 0); K.person(.05, .25, 0); K.person(-.1, 1.25, .15); K.person(-2.5, -D / 2 + 2.95, 0); K.person(-W / 2 + 1, 2.25, 0);
    for (let i = 0; i < 3; i++) K.box(.04, .8, .58, [0xbfe0f7, 0xf7e27a, 0xf7c1c1][i], -W / 2 + .03, 1.4, -2 + i * .9, false, 1); for (let i = 0; i < 4; i++) K.box(.16, .02, .22, 0xffffff, -W / 2 + .6 + i * .22, 1, 1.6); K.cyl(.02, .14, 0x2f7fa8, -W / 2 + 1.5, 1, 1.5); K.box(.34, .34, .03, 0xffffff, 2.5, 2.5, -D / 2 + .05, false, 1);
  },
  salon(K, W, D) {
    for (const i of [0, 2]) { const z = -2.3 + i * 1.5; K.person(-W / 2 + 1.3, z, -Math.PI / 2, 'guest', 0, .56); K.person(-W / 2 + 2, z + .1, -Math.PI / 2, 'staff'); } K.person(2.6, D / 2 - 2.9, Math.PI, 'staff'); for (const z of [-1.9, -.8]) K.person(W / 2 - .5, z, -Math.PI / 2, 'guest', 0, .45);
    for (let i = 0; i < 4; i++) { const z = -2.3 + i * 1.5; for (let k = 0; k < 3; k++) K.cyl(.035, .14, [0xd96b8a, 0xf2efe6, 0x2f7fa8][k], -W / 2 + .22, .9, z - .3 + k * .15); } K.box(.3, .25, .3, 0xf2efe6, 2.2, 1.05, D / 2 - 2.2); for (let i = 0; i < 3; i++) K.box(.2, .02, .28, BRIGHT[i], W / 2 - .35, .46, .2 + i * .01 - i * .3);
  },
  laundry(K, W, D) {
    K.person(0, 1.75, 0); K.person(-1.7, -D / 2 + 1.5, 0); K.person(2.2, -D / 2 + 1.6, .3);
    for (let i = 0; i < 3; i++) { const x = -3 + i * 1.6; K.box(.55, .34, .42, 0xdfe5e8, x, 0, -D / 2 + 1.3, true); K.ball(.2, BRIGHT[i], x - .08, .4, -D / 2 + 1.3); K.ball(.17, BRIGHT[i + 2], x + .12, .42, -D / 2 + 1.25); } K.box(.8, 1.8, .6, 0x2f5d8a, W / 2 - .5, 0, 2.8, true); K.box(.04, .9, .4, 0xbfe0f7, W / 2 - .92, .7, 2.8, false, 1); for (let i = 0; i < 4; i++) K.box(.35, .04, .3, [0xffffff, 0xbfe0f7, 0xf7c1c1, 0xf7e27a][i], -.9 + i * .1, .9 + i * .04, .7);
  },
  rink(K, W, D) {
    const z0 = -1; for (const [x, z, a] of [[-5, -8, .4], [2, -10, 1.6], [6, -3, 2.9], [-3, -2, -1], [4.5, 4, 3.6], [-6, 5, .2], [0, 8, 1.2], [-1.5, -5.5, 2.2], [7, -9, -.5]]) K.person(x, z0 + z, a); K.person(1.2, z0 + 2.5, 0, 'staff');
    for (const z of [-7, -3.5, 1, 4.5, 8]) K.person(W / 2 - .4, z0 + z, -Math.PI / 2, 'guest', 1.26, .45); for (const z of [-5, 2.5]) K.person(W / 2 - 1.15, z0 + z, -Math.PI / 2, 'guest', .84, .45); K.person(W / 2 - 4.5, D / 2 - 1.8, Math.PI, 'staff'); K.person(W / 2 - 5, D / 2 - 3.3, 0);
    K.person(-W / 2 + 1.3, z0 - 5, Math.PI / 2, 'guest', 0, .45); K.person(-W / 2 + 1.3, z0 - 3, Math.PI / 2, 'guest', 0, .45);
  },
  pool(K, W, D) {
    const x0 = -2.5, z0 = -1.5; for (const [i, z, a] of [[0, -6, 0], [1, 3, Math.PI], [2, -9, 0], [2, 7, Math.PI], [3, -1, 0], [4, 9.5, Math.PI], [4, -7, 0]]) K.person(x0 - 5.5 + (i + .5) * 2.2, z0 + z, a, 'guest', -1.28);
    K.person(x0 + 7, z0 - 3, -Math.PI / 2, 'staff', 1.3, .45); K.person(W / 2 - 3.6, -D / 2 + 3.2, 1, 'guest', -.75); K.person(W / 2 - 2.6, -D / 2 + 4, -2, 'guest', -.75); K.person(W / 2 - .4, 1.4, -Math.PI / 2, 'guest', 0, .45); K.person(W / 2 - .4, 8.2, -Math.PI / 2, 'guest', 0, .45);
    K.person(x0 - 1, z0 + 14.4, 0); K.person(x0 + 3.4, z0 + 14.6, 0); K.person(-W / 2 + 1.2, -4, Math.PI / 2, 'staff'); K.person(W / 2 - 2.4, 6, .6);
  },
  court(K, W, D) {
    const z0 = -1; for (const [x, z, a] of [[-2, -9, 0], [1.5, -8, -.4], [3.5, -6, -.9], [-4, -6.5, .8], [0, -5, 0], [2.5, -10.5, 2.6], [-1, -10.8, 3], [-3.5, -9.5, 2], [5, -3, -.6], [-5.5, -2, .3]]) K.person(x, z0 + z, a); K.person(-6.8, z0 - 1, Math.PI / 2, 'staff'); K.ball(.12, 0xe8702a, .3, 2.6, z0 - 9.6);
    for (const z of [-8, -5, -1.5, 2, 5.5, 8]) K.person(W / 2 - .4, z0 + z, -Math.PI / 2, 'guest', 1.26, .45); for (const z of [-6.5, .5, 4]) K.person(W / 2 - 1.15, z0 + z, -Math.PI / 2, 'guest', .84, .45); K.person(-W / 2 + .4, -5, Math.PI / 2, 'guest', 0, .45); K.person(-W / 2 + .4, -3, Math.PI / 2, 'guest', 0, .45);
  },
  cinema(K, W, D, H, s, p) {
    K.person(W / 2 - 2.4, D / 2 - 1.1, Math.PI, 'staff'); K.person(W / 2 - 2.6, D / 2 - 2.7, 0); K.person(-W / 2 + 1.4, D / 2 - 1.9, 0, 'staff');
    if (p.kind === 'theatre') { K.person(-1, -D / 2 + 2.4, Math.PI, 'speaker', .9); K.person(.6, -D / 2 + 2, 2.6, 'speaker', .9); K.person(2.4, -D / 2 + 2.6, -2.4, 'speaker', .9); }
  },
  climb(K, W, D, H) {
    for (const [x, up] of [[-4.5, 2.2], [-2.2, 4.6], [.1, 1.4], [2.4, 3.4], [4.7, 5.6]]) { K.person(x + .1, -D / 2 + .85, 0, 'guest', up); K.person(x + .4, -D / 2 + 3.2, 0); } K.person(2.2, 2.05, 0, 'guest', 1.1); K.person(3.6, 2.6, .3); K.person(W / 2 - 2.2, D / 2 - 1.6, Math.PI, 'staff'); K.person(-W / 2 + 1.6, D / 2 - 2.2, Math.PI / 2, 'guest', 0, .45);
  },
  bowl(K, W, D) {
    const x1 = -W / 2 + 1.5, z = -D / 2 + 16.6; for (const i of [0, 1, 3, 4]) K.person(x1 + i * 1.9, z + (i % 2) * .5, 0); K.person(x1 + 2.4, z + 1.6, .5); K.person(W / 2 - 1.2, D / 2 - 4, -Math.PI / 2, 'staff'); K.person(W / 2 - 2.8, D / 2 - 3.6, Math.PI / 2);
  },
};
const TAKEN = { cafe: .5, hall: .5, clinic: .5, library: .6, class: .5, laundry: .5, cinema: .3, bowl: .5 };
const LOOKS = { cafe: [0x9a7a5a, 0xf3ead8], shop: [0xcfd2d0, 0xf4f4f0], clinic: [0xc9d6d8, 0xf2f6f6], hall: [0xb08d5e, 0xf1ead9], library: [0x7d8a6a, 0xf1ecdf], gym: [0x4a5058, 0xe6eaee], class: [0xc7b58f, 0xf7f1dd], counter: [0xb9b3a6, 0xeef0ee], salon: [0xa89a8c, 0xf4ece6], laundry: [0xb7c3c9, 0xf1f6f8], rink: [0x5a6068, 0xe8eef2], pool: [0xd9e6ea, 0xeaf3f5], court: [0xc99a5a, 0xe9e6dc], cinema: [0x6a2e3a, 0x3a3440], climb: [0x4a5058, 0xe6e2d8], bowl: [0x3a4a6b, 0xe9dfc8] };

/** Builds the room of a place. Returns { group, y, w, d, start: [x, z], keep(p), dispose() }; x and z are counted from the middle of the floor, the door is in the middle of the wall at +z. */
export function build(p, title, sub, at, y) {
  const type = roomOf(p), [W, D, H] = SIZE[type], [floor, wall] = LOOKS[type], K = new Kit(), s = (p.i ?? 0) * 17 + 3, G = new THREE.Group(); G.position.set(at[0], y, at[1]);
  K.box(W, .2, D, floor, 0, -.2, 0); K.box(W, .2, D, 0xfafafa, 0, H, 0); K.box(W, H, .2, wall, 0, 0, -D / 2 - .1); K.box(W, H, .2, wall, 0, 0, D / 2 + .1); K.box(.2, H, D, wall, -W / 2 - .1, 0, 0); K.box(.2, H, D, wall, W / 2 + .1, 0, 0);
  for (const z of [-D / 2 + .03, D / 2 - .03]) K.box(W, .12, .04, 0x8a8478, 0, 0, z); for (const x of [-W / 2 + .03, W / 2 - .03]) K.box(.04, .12, D, 0x8a8478, x, 0, 0);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j += 2) K.box(1.2, .04, .5, 0xffffff, i * W / 3.2, H - .05, j * D / 4, false, 1); // lamps in the ceiling
  K.box(1.1, 2.15, .06, 0x5a4634, 0, 0, D / 2 - .03); K.box(.08, .04, .08, 0xb8963a, .4, 1.02, D / 2 - .08); K.box(.9, .22, .04, 0x2e9e5b, 0, 2.25, D / 2 - .04, false, 1); // the door out, and its green sign
  FILL[type](K, W, D, H, s, p); const chairs = K.seats.filter((c, i) => hash(s + i * 13, 77) < (TAKEN[type] || 0)); MORE[type]?.(K, W, D, H, s, p, G);
  K.box(1.4, .015, .8, 0x4a4a48, 0, 0, D / 2 - .6); K.cyl(.16, .5, 0x555b61, 1.2, 0, D / 2 - .35, true); K.cyl(.07, .42, 0xc0392b, -1, .3, D / 2 - .12); K.box(.34, .34, .03, 0xffffff, -W / 2 + 1.2, H - .75, -D / 2 + .05, false, 1); K.box(.02, .13, .035, 0x222222, -W / 2 + 1.2, H - .59, -D / 2 + .06); K.box(.1, .02, .035, 0x222222, -W / 2 + 1.25, H - .59, -D / 2 + .06); // a mat, a bin, an extinguisher, a clock
  { const ww = Math.min(2.6, W / 2 - 1.6), fr = 0x33373a, wh = Math.min(2, H - 1.05); for (const k of [-1, 1]) { const x = k * (.9 + ww / 2 + .4); K.box(ww + .12, .07, .1, fr, x, .45, D / 2 - .05); K.box(ww + .12, .07, .1, fr, x, .5 + wh, D / 2 - .05); K.box(ww + .3, .04, .22, 0xe6e2d8, x, .41, D / 2 - .11); for (const e of [-1, 0, 1]) K.box(.06, wh, .1, fr, x + e * ww / 2, .5, D / 2 - .05); } K.box(.5, .035, .035, 0xb8bcc0, 0, 1.05, D / 2 - .11); for (const e of [-1, 1]) K.box(.05, 2.15, .08, fr, e * .57, 0, D / 2 - .04); }
  const who = [...K.who, ...chairs].slice(0, 26).map(c => ({ ...c, x: c.x + at[0], z: c.z + at[1] })); G.add(K.mesh());
  const ww = Math.min(2.6, W / 2 - 1.6), fr = 0x33373a, wh = Math.min(2, H - 1.05); for (const k of [-1, 1]) { const x = k * (.9 + ww / 2 + .4), w = pane(ww, wh); w.position.set(x, .5 + wh / 2, D / 2 - .012); w.rotation.y = Math.PI; G.add(w); } /* a shop front: two wide windows in dark frames and a glazed door */
  const dp = pane(.82, 1.72); dp.position.set(0, 1.12, D / 2 - .065); dp.rotation.y = Math.PI; G.add(dp);
  G.add(floorOf(type, W, D, floor, K.solid, K.seats, ww)); const cl = ceilingOf(type, W, D); cl.position.y = H - .004; G.add(cl);
  for (const [w, x, z, turn] of [[W, 0, -D / 2 + .004, 0], [W, 0, D / 2 - .004, Math.PI], [D, -W / 2 + .004, 0, Math.PI / 2], [D, W / 2 - .004, 0, -Math.PI / 2]]) { const m = wallOf(type, w, H, wall, s); m.position.set(x, H / 2, z); m.rotation.y = turn; G.add(m); }
  WORDS[type]?.(G, W, D, H, p);
  const sign = board([[title, 120], [sub, 62, 500, .9], [tr('An invented interior', 'Un intérieur inventé'), 40, 400, .7]], Math.min(W - 3, 5.2), 1.25); if (type === 'hall') { sign.position.set(W / 2 - .01, 2.6, -3); sign.rotation.y = -Math.PI / 2; } else if (type === 'salon' || type === 'counter' || type === 'gym' || type === 'class') { sign.position.set(W / 2 - .01, 2.1, 0); sign.rotation.y = -Math.PI / 2; } else { sign.position.set(-W / 2 + .01, 2.3, 1.6); sign.rotation.y = Math.PI / 2; sign.scale.setScalar(.7); } G.add(sign);
  const solid = K.solid, R = .32;
  return { group: G, type, y, w: W, d: D, who, start: [at[0], at[1] + D / 2 - 1.3],
    keep(q) { let x = q.x - at[0], z = q.z - at[1]; for (let n = 0; n < 2; n++) { x = Math.max(-W / 2 + R, Math.min(W / 2 - R, x)); z = Math.max(-D / 2 + R, Math.min(D / 2 - R, z)); for (const [a, b, c, d] of solid) { if (x <= a - R || x >= c + R || z <= b - R || z >= d + R) continue; const l = x - (a - R), r = c + R - x, u = z - (b - R), dn = d + R - z, m = Math.min(l, r, u, dn); if (m === l) x = a - R; else if (m === r) x = c + R; else if (m === u) z = b - R; else z = d + R; } } q.x = x + at[0]; q.z = z + at[1]; },
    dispose() { G.traverse(o => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); }); G.removeFromParent(); } };
}
