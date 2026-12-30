// The address book, the wayfinding and the street features of the what-if. None of this is in the ride it grew from.
// What stands where comes from next/tools/places.py (places.txt beside each map). What is real: the names and places of shops, parks, churches and
// stops (OpenStreetMap, ODbL). What is invented, and said so wherever it is named: the halls and the shops of the what-if, and every street feature
// drawn here (signs, fingerposts, bike stands, path lamps, raised crossings, wide paths). They show what such streets could look like, not a plan.
// The wide paths are painted over the ground as it is. The raised crossings stand above the road and the bike rides over them (land.js: hump).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { land, hump } from './land.js';
import { hash } from './data.js';
import { mix } from './mix.js';
import { mapFetch, shopShare } from './density.js';
import { tr, lang, metres } from './lang.js';
import { TIMES } from './sky.js';

export const CATS = [['Community', 'Vie communautaire', '#a8452a'], ['Parks and play', 'Parcs et jeux', '#2c7a4b'], ['Food and drink', 'Manger et boire', '#b06a12'], ['Shops and services', 'Commerces et services', '#1f5a9c'], ['Health', 'Santé', '#b0214f'], ['Transit', 'Transport en commun', '#4a5361']];
const KINDS = { hall: ['Community hall, café and square', 'Salle communautaire, café et place'], worship: ['Place of worship', 'Lieu de culte'], centre: ['Community centre', 'Centre communautaire'], fire: ['Fire station', 'Caserne de pompiers'], school: ['School', 'École'], park: ['Park', 'Parc'], playground: ['Playground', 'Terrain de jeux'], pitch: ['Sports field', 'Terrain de sport'], station: ['O-Train station', 'Station de l’O-Train'], bus: ['Bus stop', 'Arrêt d’autobus'], parkride: ['Park and ride', 'Parc-o-bus'],
  cafe: ['Café', 'Café'], restaurant: ['Restaurant', 'Restaurant'], fast_food: ['Quick meals', 'Restauration rapide'], bakery: ['Bakery', 'Boulangerie'], grocery: ['Grocery', 'Épicerie'], supermarket: ['Supermarket', 'Supermarché'], convenience: ['Corner store', 'Dépanneur'], alcohol: ['Beer, wine and spirits', 'Bière, vin et spiritueux'], chocolate: ['Chocolate shop', 'Chocolaterie'], pharmacy: ['Pharmacy', 'Pharmacie'], hair: ['Hairdresser', 'Salon de coiffure'], hairdresser: ['Hairdresser', 'Salon de coiffure'], beauty: ['Beauty salon', 'Salon de beauté'],
  books: ['Bookshop', 'Librairie'], boutique: ['Boutique', 'Boutique'], clothes: ['Clothes', 'Vêtements'], shoes: ['Shoes', 'Chaussures'], bank: ['Bank', 'Banque'], optician: ['Optician', 'Opticien'], clinic: ['Clinic', 'Clinique'], shop: ['Shop', 'Commerce'], other: ['Shop', 'Commerce'], mall: ['Shopping centre', 'Centre commercial'] };
const kind = k => KINDS[k] ? tr(...KINDS[k]) : (k[0].toUpperCase() + k.slice(1)).replaceAll('_', ' ');
/** What a place is called: its own name, or what it is. */
export const title = p => p.name || kind(p.kind);
const FONT = '"Archivo Narrow", "Arial Narrow", Arial, sans-serif', WALK = 80, RIDE = 250; // metres a minute on foot and on the bike
const mins = (d, v) => Math.max(1, Math.round(d / v)) + ' min';
const el = (t, c, p, s) => { const e = document.createElement(t); if (c) e.className = c; if (s !== undefined) e.textContent = s; p?.append(e); return e; };
const fit = (g, s, w, z, wt = 700) => { for (; z > 9; z -= 1) { g.font = `${wt} ${z}px ${FONT}`; if (g.measureText(s).width <= w) break; } return z; };
// the raised crossings: metres above the road, half the length of the table, and where the ramps end
const RISE = .13, A0 = 1.7, A1 = 3.1, hash2 = (a, b) => hash(a * 31 + 7, b * 17 + 3);
/** Speckles a picture with lighter and darker grains, so that asphalt and concrete are not flat colour. */
function grain(g, w, h, n, a) { for (let i = 0; i < n; i++) { const k = hash(i, 91); g.fillStyle = k < .5 ? `rgba(0,0,0,${a * (.4 + k)})` : `rgba(255,255,255,${a * k})`; g.fillRect(hash(i, 3) * w, hash(i, 5) * h, 1 + hash(i, 7) * 2, 1 + hash(i, 11) * 2); } }
export const FEATURES = [
  ['signs', 'Clear signs for shops and community places', 'Enseignes claires pour commerces et lieux communautaires', 'A coloured sign by the street at each shop, park, hall and station near you, readable from the saddle.', 'Une enseigne colorée au bord de la rue devant chaque commerce, parc, salle et station près de vous, lisible depuis la selle.'],
  ['posts', 'Wayfinding fingerposts', 'Poteaux indicateurs', 'Posts at halls, parks, schools and stations that point to the nearest community places, with the distance and the minutes on foot.', 'Des poteaux aux salles, parcs, écoles et stations qui pointent vers les lieux communautaires les plus proches, avec la distance et les minutes à pied.'],
  ['nearby', 'Nearby places on screen', 'Lieux proches à l’écran', 'A short list of the nearest community places with an arrow and the distance while you ride.', 'Une courte liste des lieux communautaires les plus proches, avec une flèche et la distance, pendant la balade.'],
  ['wide', 'Wide sidewalks and multi-use paths', 'Trottoirs larges et sentiers polyvalents', 'Sidewalks become 3 m wide. Pathways become asphalt paths at least 4 m wide with a yellow centre line.', 'Les trottoirs passent à 3 m de large. Les sentiers deviennent des sentiers asphaltés d’au moins 4 m, avec une ligne médiane jaune.'],
  ['lamps', 'Lit pathways at night', 'Sentiers éclairés la nuit', 'A lamp every 30 m in the grass beside the pathways that have none, reaching over the path. Choose Night as the time of day to see them shine.', 'Un lampadaire tous les 30 m dans l’herbe au bord des sentiers qui n’en ont pas, penché au-dessus du sentier. Choisissez Nuit comme heure pour les voir briller.'],
  ['raised', 'Raised and continuous crosswalks', 'Passages surélevés et continus', 'Each marked crossing becomes a paved table 13 cm above the road, with ramps like a speed hump. You feel it on the bike.', 'Chaque passage marqué devient un plateau pavé à 13 cm au-dessus de la chaussée, avec des rampes comme un dos d’âne. On le sent à vélo.'],
  ['racks', 'Bike parking', 'Stationnement pour vélos', 'A group of bike stands at every shop front, park, school, hall and station.', 'Un groupe de supports à vélos devant chaque commerce, parc, école, salle et station.']];

export class Amenity {
  constructor(o) { Object.assign(this, o); const s = this.ui.saved; this.S = s.urban = { signs: 1, posts: 1, nearby: 1, wide: 1, lamps: 1, raised: 1, racks: 1, ...(s.urban || {}) }; this.root = new THREE.Group(); this.root.name = 'amenity'; this.scene.add(this.root); this.parts = {}; this.places = []; this.t = 9; this.target = null; this.lang = lang.id; }

  async load() {
    let D; try { D = await (await mapFetch('places.txt')).json(); } catch { D = { places: [], paths: [], lamps: [], racks: [] }; } this.D = D;
    this.places = D.places.map(([x, z, cat, kind, name, street, inv, share, sx, sz, a], i) => ({ i, x, z, cat, kind, name, street, inv, share, sx, sz, a })).filter(p => !p.share || p.share <= shopShare);
    this.key = this.places.filter(p => p.cat === 0 || (p.cat === 1 && p.name) || p.kind === 'station'); // what the fingerposts and the list on screen point to
    this.hud(); this.labels(); for (const [k] of FEATURES) this.apply(k); return this;
  }

  /** Whether a point lies on a widened pathway (the asphalt ribbons of make_wide). */
  onPath(x, z) { if (!this.pg) { this.pg = new Map(); for (const [s, w, ...q] of this.D.paths) if (!s) for (let i = 0; i + 3 < q.length; i += 2) { const g = [q[i], q[i + 1], q[i + 2], q[i + 3], Math.max(4, w + 1) / 2 + .3]; for (let a = Math.floor((Math.min(g[0], g[2]) - 4) / 24); a <= Math.floor((Math.max(g[0], g[2]) + 4) / 24); a++) for (let b = Math.floor((Math.min(g[1], g[3]) - 4) / 24); b <= Math.floor((Math.max(g[1], g[3]) + 4) / 24); b++) { const k = a * 9973 + b; if (!this.pg.has(k)) this.pg.set(k, []); this.pg.get(k).push(g); } } }
    for (const [ax, az, bx, bz, h] of this.pg.get(Math.floor(x / 24) * 9973 + Math.floor(z / 24)) || []) { const dx = bx - ax, dz = bz - az, f = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(x - ax - dx * f, z - az - dz * f) < h) return true; } return false; }
  /** Turns one street feature on or off. Each is built the first time it is wanted. */
  set(k, v) { this.S[k] = v ? 1 : 0; this.ui.save(); this.apply(k); }
  apply(k) { const on = !!this.S[k]; if (k === 'wide') mix.wide = on ? 1 : 0; if (k === 'nearby') { this.nearEl.classList.toggle('off', !on); return; } if (on && !this.parts[k]) { try { this.parts[k] = this['make_' + k](); this.root.add(this.parts[k]); } catch (e) { console.warn('amenity', k, e); } } if (this.parts[k]) this.parts[k].visible = on; this.t = 9; }

  // ---------- signs: the nearest places get a framed board on two posts by the street, with a picture of what they are
  make_signs() {
    const G = new THREE.Group(), steel = new THREE.MeshStandardMaterial({ color: 0x2c3035, roughness: .55, metalness: .5 }), stone = new THREE.MeshStandardMaterial({ color: 0xb9b5aa, roughness: .95 });
    const frame = mergeGeometries([new THREE.BoxGeometry(2.12, .74, .07).translate(0, 2.5, 0), ...[-1, 1].flatMap(k => [new THREE.CylinderGeometry(.04, .04, 2.95, 10).translate(k * .98, 1.475, 0), new THREE.SphereGeometry(.055, 10, 6).translate(k * .98, 2.97, 0), new THREE.CylinderGeometry(.075, .075, .1, 10).translate(k * .98, .05, 0)])]), foot = new THREE.BoxGeometry(2.4, .08, .42).translate(0, .0, 0), board = new THREE.PlaneGeometry(2, .62); this.pool = [];
    for (let i = 0; i < 26; i++) { const c = document.createElement('canvas'); c.width = 640; c.height = 198; const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; const face = new THREE.MeshStandardMaterial({ map, roughness: .5 }), g = new THREE.Group(), f = new THREE.Mesh(frame, steel), a = new THREE.Mesh(board, face), b = new THREE.Mesh(board, face); a.position.set(0, 2.5, .037); b.position.set(0, 2.5, -.037); b.rotation.y = Math.PI; f.castShadow = true; const ft = new THREE.Mesh(foot, stone); ft.receiveShadow = true; g.add(f, a, b, ft); g.visible = false; G.add(g); this.pool.push({ g, c, map, p: null }); }
    return G;
  }
  /** A small white picture for each category, drawn in a box of side s with its middle at x, y. */
  glyph(g, cat, x, y, s) {
    const u = s / 20; g.save(); g.translate(x, y); g.fillStyle = g.strokeStyle = '#fff'; g.lineWidth = 2.2 * u; g.lineJoin = g.lineCap = 'round'; g.beginPath();
    if (cat === 0) { g.moveTo(-9 * u, 0); g.lineTo(0, -9 * u); g.lineTo(9 * u, 0); g.closePath(); g.fill(); g.fillRect(-6.5 * u, 0, 13 * u, 8 * u); g.fillStyle = CATS[0][2]; g.fillRect(-1.8 * u, 2.5 * u, 3.6 * u, 5.5 * u); }
    else if (cat === 1) { g.arc(0, -3 * u, 6.5 * u, 0, 7); g.fill(); g.fillRect(-1.3 * u, 2 * u, 2.6 * u, 7 * u); }
    else if (cat === 2) { g.fillRect(-6 * u, -4 * u, 10 * u, 9 * u); g.fillRect(-7.5 * u, 6.5 * u, 13 * u, 1.8 * u); g.beginPath(); g.arc(5 * u, 0, 3 * u, -1.4, 1.4); g.stroke(); }
    else if (cat === 3) { g.fillRect(-7 * u, -2 * u, 14 * u, 10 * u); g.beginPath(); g.arc(0, -2 * u, 3.6 * u, Math.PI, 0); g.stroke(); }
    else if (cat === 4) { g.fillRect(-2.6 * u, -8 * u, 5.2 * u, 16 * u); g.fillRect(-8 * u, -2.6 * u, 16 * u, 5.2 * u); }
    else { g.fillRect(-8 * u, -7 * u, 16 * u, 12 * u); g.fillStyle = CATS[5][2]; g.fillRect(-6 * u, -5 * u, 12 * u, 5 * u); g.fillStyle = '#fff'; g.beginPath(); g.arc(-4.5 * u, 6.5 * u, 2 * u, 0, 7); g.arc(4.5 * u, 6.5 * u, 2 * u, 0, 7); g.fill(); }
    g.restore();
  }
  draw(o, p) {
    const g = o.c.getContext('2d'), W = o.c.width, H = o.c.height, col = CATS[p.cat][2], r = 20; g.fillStyle = '#f6f3ea'; g.fillRect(0, 0, W, H); g.fillStyle = col; g.beginPath(); g.roundRect(8, 8, W - 16, H - 16, r); g.fill(); g.fillStyle = 'rgba(0,0,0,.18)'; g.beginPath(); g.roundRect(8, 8, 150, H - 16, [r, 0, 0, r]); g.fill(); this.glyph(g, p.cat, 83, H / 2, 86);
    g.fillStyle = '#fff'; g.textAlign = 'left'; g.textBaseline = 'middle'; const t = title(p), sub = p.name ? kind(p.kind) : tr(CATS[p.cat][0], CATS[p.cat][1]); fit(g, t, W - 200, 70); g.fillText(t, 178, 78); fit(g, sub, W - 200, 38, 500); g.globalAlpha = .9; g.fillText(sub, 178, 142); g.globalAlpha = 1; o.map.needsUpdate = true;
  }
  place() {
    const P = this.bike.pos, near = this.places.filter(p => p.kind !== 'bus').map(p => [(p.sx - P.x) ** 2 + (p.sz - P.z) ** 2, p]).filter(q => q[0] < 320 * 320).sort((a, b) => a[0] - b[0]).slice(0, this.pool.length).map(q => q[1]), want = new Set(near);
    for (const o of this.pool) if (o.p && !want.has(o.p)) { o.p = null; o.g.visible = false; } const has = new Set(this.pool.map(o => o.p)); for (const p of near) { if (has.has(p)) continue; const o = this.pool.find(o => !o.p); if (!o) break; o.p = p; this.draw(o, p); o.g.position.set(p.sx, land(p.sx, p.sz) + .1, p.sz); o.g.rotation.y = p.a; o.g.visible = true; }
  }

  // ---------- fingerposts: at each community place, blades that point to the nearest others
  make_posts() {
    const at = this.key.filter(p => p.cat === 0 || p.kind === 'station' || p.kind === 'park').slice(0, 56), W = 256, H = 44, COLS = 8, cells = []; const blades = [], poles = [], BL = 1.5, BH = .26;
    const nearest = (p, f) => this.places.filter(q => q !== p && f(q) && title(q) !== title(p)).map(q => [Math.hypot(q.x - p.x, q.z - p.z), q]).sort((a, b) => a[0] - b[0])[0];
    for (const p of at) { const to = [nearest(p, q => q.cat === 0), nearest(p, q => q.cat === 1 && q.name), nearest(p, q => q.kind === 'station'), nearest(p, q => q.cat === 2), nearest(p, q => q.cat === 4 || q.kind === 'supermarket')].filter(q => q && q[0] > 40 && q[0] < 2500), x = p.sx - Math.sin(p.a) * 3.2, z = p.sz - Math.cos(p.a) * 3.2, y = land(x, z) + .1; if (!to.length) continue;
      poles.push(new THREE.CylinderGeometry(.05, .06, 3.4, 12).translate(x, y + 1.7, z), new THREE.SphereGeometry(.1, 12, 8).translate(x, y + 3.46, z), new THREE.CylinderGeometry(.075, .075, .06, 12).translate(x, y + 3.36, z), new THREE.CylinderGeometry(.11, .14, .22, 12).translate(x, y + .11, z), new THREE.CylinderGeometry(.075, .075, .05, 12).translate(x, y + 3.12 - to.length * (BH + .03) + .1, z));
      to.forEach(([d, q], k) => { const b = new THREE.BoxGeometry(BL, BH, .035), uv = b.attributes.uv, pos = b.attributes.position, i = cells.length; cells.push([q, d * 1.25, 1], [q, d * 1.25, 0]);
        for (let v = 0; v < uv.count; v++) { const back = v >= 20, face = v >= 16, c = i + (back ? 1 : 0); uv.setXY(v, (c % COLS + (face ? uv.getX(v) : .5)) * W / (W * COLS), 1 - (Math.floor(c / COLS) + 1 - (face ? uv.getY(v) : .5)) * H / 4096); }
        b.translate(BL / 2 + .07, 3.12 - k * (BH + .03), 0); b.rotateY(Math.atan2(-(q.z - z), q.x - x)); b.translate(x, y, z); blades.push(b); }); }
    const G = new THREE.Group(); if (!blades.length) return G; const c = document.createElement('canvas'); c.width = W * COLS; c.height = 4096; const g = c.getContext('2d'); g.textBaseline = 'middle';
    cells.slice(0, COLS * Math.floor(4096 / H)).forEach(([q, d, front], i) => { const x = i % COLS * W, y = Math.floor(i / COLS) * H, far = `${metres(d)} · ${mins(d, WALK)}`; g.fillStyle = '#f6f3ea'; g.fillRect(x, y, W, H); g.fillStyle = CATS[q.cat][2]; g.fillRect(x + 2, y + 2, W - 4, H - 4); g.fillStyle = '#fff'; g.beginPath(); if (front) { g.moveTo(x + W - 5, y + H / 2); g.lineTo(x + W - 21, y + 7); g.lineTo(x + W - 21, y + H - 7); } else { g.moveTo(x + 5, y + H / 2); g.lineTo(x + 21, y + 7); g.lineTo(x + 21, y + H - 7); } g.fill();
      const x0 = x + (front ? 9 : 27); g.textAlign = 'left'; fit(g, title(q), W - 38, 21); g.fillText(title(q), x0, y + 15); g.font = `500 15px ${FONT}`; g.fillText(far, x0, y + 33); });
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; const add = (L, m) => { const q = new THREE.Mesh(mergeGeometries(L), m); q.castShadow = true; q.matrixAutoUpdate = false; G.add(q); };
    add(blades, new THREE.MeshStandardMaterial({ map, roughness: .5 })); add(poles, new THREE.MeshStandardMaterial({ color: 0x23272b, roughness: .5, metalness: .55 })); return G;
  }

  // ---------- bike stands: three steel hoops with foot plates on a concrete pad
  make_racks() {
    const R = this.D.racks, n = R.length / 3, hoop = mergeGeometries([new THREE.TorusGeometry(.36, .03, 8, 20, Math.PI).translate(0, .5, 0), ...[-.36, .36].flatMap(x => [new THREE.CylinderGeometry(.03, .03, .5, 8).translate(x, .25, 0), new THREE.CylinderGeometry(.075, .075, .014, 10).translate(x, .007, 0)])]), m = new THREE.InstancedMesh(hoop, new THREE.MeshStandardMaterial({ color: 0xa3a9ad, roughness: .3, metalness: .85 }), n * 3), pad = new THREE.InstancedMesh(new THREE.BoxGeometry(1.1, .05, 2.7).translate(0, -.02, 0), new THREE.MeshStandardMaterial({ color: 0xbfbbb0, roughness: .95 }), n), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < n; i++) { const x = R[i * 3], z = R[i * 3 + 1], a = R[i * 3 + 2], y = land(x, z) + .1; Q.setFromAxisAngle(UP, a); M.compose(V.set(x, y, z), Q, ONE); pad.setMatrixAt(i, M); Q.setFromAxisAngle(UP, a + Math.PI / 2); for (let k = 0; k < 3; k++) { const px = x + Math.sin(a) * (k - 1) * .8, pz = z + Math.cos(a) * (k - 1) * .8; M.compose(V.set(px, y + .005, pz), Q, ONE); m.setMatrixAt(i * 3 + k, M); } }
    m.castShadow = true; m.frustumCulled = false; pad.receiveShadow = true; pad.frustumCulled = false; const G = new THREE.Group(); G.add(pad, m); return G;
  }

  // ---------- lamps along the pathways: they stand in the grass beside the path, reach over it, and shine when the time of day is dark
  make_lamps() {
    const L = this.D.lamps, n = L.length / 2, G = new THREE.Group(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0), segs = []; for (const [s, w, ...q] of this.D.paths) if (!s) for (let i = 0; i + 3 < q.length; i += 2) segs.push([q[i], q[i + 1], q[i + 2], q[i + 3], Math.max(4, w + 1)]);
    // the post is a column with a collar, an arm towards the path (local +x) and a shaded head; the lens under it is what glows
    const arm = new THREE.TorusGeometry(.55, .028, 6, 10, Math.PI / 2).rotateZ(Math.PI / 2).translate(.55, 3.75, 0), post = mergeGeometries([new THREE.CylinderGeometry(.05, .075, 3.75, 10).translate(0, 1.875, 0), new THREE.CylinderGeometry(.11, .13, .3, 10).translate(0, .15, 0), arm, new THREE.CylinderGeometry(.028, .028, .5, 6).rotateZ(Math.PI / 2).translate(.8, 4.3, 0), new THREE.CylinderGeometry(.13, .24, .12, 12).translate(1.05, 4.27, 0), new THREE.CylinderGeometry(.05, .13, .06, 12).translate(1.05, 4.36, 0)]), c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#fff'); r.addColorStop(.45, '#777'); r.addColorStop(1, '#000'); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    const a = new THREE.InstancedMesh(post, new THREE.MeshStandardMaterial({ color: 0x1f2326, roughness: .5, metalness: .6 }), n), b = new THREE.InstancedMesh(new THREE.CylinderGeometry(.2, .2, .03, 14).translate(1.05, 4.2, 0), this.globe = new THREE.MeshStandardMaterial({ color: 0xf4efe2, emissive: 0xffd9a0, emissiveIntensity: 0, roughness: .4 }), n), pool = new THREE.InstancedMesh(new THREE.CircleGeometry(7.5, 20).rotateX(-Math.PI / 2), this.glow = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: 0xffc98a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), n);
    for (let i = 0; i < n; i++) { const x = L[i * 2], z = L[i * 2 + 1]; let best = 1e9, nx = 1, nz = 0, W = 4; for (const [ax, az, bx, bz, w] of segs) { if (Math.abs(ax - x) > 60 || Math.abs(az - z) > 60) continue; const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1, f = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)), d = Math.hypot(x - ax - dx * f, z - az - dz * f); if (d < best) { best = d; const l = Math.sqrt(l2); nx = -dz / l; nz = dx / l; W = w; } }
      const side = i % 2 ? 1 : -1, off = W / 2 + .75, px = x + nx * side * off, pz = z + nz * side * off; Q.setFromAxisAngle(UP, Math.atan2(nz * side, -nx * side)); M.compose(V.set(px, land(px, pz), pz), Q, ONE); a.setMatrixAt(i, M); b.setMatrixAt(i, M); M.makeTranslation(x + nx * side * (off - 1.6), land(x, z) + .14, z + nz * side * (off - 1.6)); pool.setMatrixAt(i, M); }
    a.castShadow = true; for (const m of [a, b, pool]) { m.frustumCulled = false; G.add(m); } pool.renderOrder = 3; this.pools = pool; this.dark = -1; return G;
  }
  night() { const n = TIMES[this.ui.saved.time]?.night ?? 0; if (n === this.dark || !this.glow) return; this.dark = n; this.globe.emissiveIntensity = n > .05 ? 1 + n * 5 : 0; this.glow.opacity = .34 * n; this.pools.visible = n > .05; }

  // ---------- raised crossings: a table above the road over each marked crossing, with ramps like a speed hump; the bike rides up and over
  make_raised() {
    const tops = [], ramps = [], skirts = [], H = RISE, tex = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); f(g); const m = new THREE.CanvasTexture(c); m.wrapS = m.wrapT = THREE.RepeatWrapping; m.colorSpace = THREE.SRGBColorSpace; m.anisotropy = 8; return m; };
    // the table: red pavers with white bars across it (one bar and one gap every 1.2 m) and a pale band at each end
    const top = tex(256, 256, g => { g.fillStyle = '#7d4a3a'; g.fillRect(0, 0, 256, 256); for (let j = 0; j < 16; j++) for (let i = -1; i < 9; i++) { const k = hash2(i, j); g.fillStyle = `rgb(${150 + k * 26 | 0},${84 + k * 18 | 0},${64 + k * 14 | 0})`; g.fillRect(i * 32 + (j % 2) * 16 + 1, j * 16 + 1, 30, 14); } g.fillStyle = '#f1efe6'; g.fillRect(0, 0, 256, 128); grain(g, 256, 256, 900, .07); g.fillStyle = '#d8d4c8'; g.fillRect(0, 0, 10, 256); g.fillRect(246, 0, 10, 256); });
    // the ramps: asphalt with a white triangle pointing up the slope every metre
    const ramp = tex(128, 128, g => { g.fillStyle = '#4a4c50'; g.fillRect(0, 0, 128, 128); grain(g, 128, 128, 700, .1); g.fillStyle = '#f1efe6'; g.beginPath(); g.moveTo(14, 24); g.lineTo(112, 64); g.lineTo(14, 104); g.closePath(); g.fill(); });
    const quad = (L, x, z, cs, sn, u0, u1, w, h0, h1, flip) => { const P = [], U = []; for (const [u, v, h, a] of [[u0, -w / 2, h0, 0], [u1, -w / 2, h1, 1], [u1, w / 2, h1, 1], [u0, w / 2, h0, 0]]) { const px = x + cs * u - sn * v, pz = z + sn * u + cs * v; P.push(px, land(px, pz) + h + .02, pz); U.push(flip ? 1 - a : a, v / 1.2); } const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); q.setIndex([0, 2, 1, 0, 3, 2]); q.computeVertexNormals(); L.push(q); };
    const wall = (x, z, cs, sn, v) => { const P = [], pts = [[-A1, 0], [-A0, H], [A0, H], [A1, 0]]; for (const [u, h] of pts) { const px = x + cs * u - sn * v, pz = z + sn * u + cs * v, y = land(px, pz); P.push(px, y + h + .02, pz, px, y - .05, pz); } const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(16), 2)); q.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4, 4, 3, 5, 4, 5, 6, 6, 5, 7]); q.computeVertexNormals(); skirts.push(q); };
    this.humps = new Map(); const cell = (x, z) => Math.floor(x / 16) * 9973 + Math.floor(z / 16);
    for (const k of this.cross || []) { const cs = Math.cos(k.a), sn = Math.sin(k.a), w = Math.max(4, k.w + .3); quad(tops, k.x, k.z, cs, sn, -A0, A0, w, H, H); quad(ramps, k.x, k.z, cs, sn, -A1, -A0, w, 0, H); quad(ramps, k.x, k.z, cs, sn, A0, A1, w, H, 0, 1); wall(k.x, k.z, cs, sn, -w / 2); wall(k.x, k.z, cs, sn, w / 2);
      const o = [k.x, k.z, cs, sn, w / 2], seen = new Set(); for (const [a, b] of [[0, 0], [-8, -8], [8, -8], [-8, 8], [8, 8], [0, 8], [0, -8], [8, 0], [-8, 0]]) { const c = cell(k.x + a, k.z + b); if (seen.has(c)) continue; seen.add(c); if (!this.humps.has(c)) this.humps.set(c, []); this.humps.get(c).push(o); } }
    hump.at = (x, z) => { if (!this.S.raised) return 0; const L = this.humps.get(cell(x, z)); if (!L) return 0; let h = 0; for (const [ox, oz, cs, sn, hw] of L) { const dx = x - ox, dz = z - oz, v = Math.abs(-dx * sn + dz * cs); if (v > hw) continue; const u = Math.abs(dx * cs + dz * sn); if (u < A1) h = Math.max(h, u < A0 ? H : H * (A1 - u) / (A1 - A0)); } return h; };
    const G = new THREE.Group(), add = (L, m) => { if (!L.length) return; const q = new THREE.Mesh(mergeGeometries(L), m); q.receiveShadow = true; q.frustumCulled = false; G.add(q); }, off = { polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 };
    add(tops, new THREE.MeshStandardMaterial({ map: top, roughness: .9, ...off })); add(ramps, new THREE.MeshStandardMaterial({ map: ramp, roughness: .95, ...off })); add(skirts, new THREE.MeshStandardMaterial({ color: 0x8f8c84, roughness: .95, side: THREE.DoubleSide })); return G;
  }

  // ---------- wide sidewalks and multi-use paths: ribbons laid over the ground along the ways. A path is plain asphalt with a yellow line down the middle
  make_wide() {
    const G = new THREE.Group(), tex = (base, f) => { const c = document.createElement('canvas'); c.width = 256; c.height = 256; const g = c.getContext('2d'); g.fillStyle = base; g.fillRect(0, 0, 256, 256); f(g); const m = new THREE.CanvasTexture(c); m.wrapS = m.wrapT = THREE.RepeatWrapping; m.colorSpace = THREE.SRGBColorSpace; m.anisotropy = 8; return m; };
    const mats = [new THREE.MeshStandardMaterial({ map: tex('#3f4245', g => { grain(g, 256, 256, 5200, .09); g.fillStyle = '#35383b'; g.fillRect(0, 0, 5, 256); g.fillRect(251, 0, 5, 256); g.fillStyle = '#e2b62c'; g.fillRect(124, 0, 8, 256); }), roughness: .95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), new THREE.MeshStandardMaterial({ map: tex('#c2beb3', g => { grain(g, 256, 256, 3600, .05); g.fillStyle = '#a19d92'; g.fillRect(0, 0, 256, 3); g.fillRect(0, 128, 256, 3); g.fillStyle = '#b3afa4'; g.fillRect(0, 0, 4, 256); g.fillRect(252, 0, 4, 256); }), roughness: .95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })];
    for (const sort of [0, 1]) { const P = [], U = [], I = []; for (const [s, w, ...q] of this.D.paths) { if (s !== sort) continue; const W = sort ? 3 : Math.max(4, w + 1), lift = sort ? .16 : .175; let len = 0, first = true;
        for (let i = 0; i + 3 < q.length; i += 2) { const ax = q[i], az = q[i + 1], bx = q[i + 2], bz = q[i + 3], L = Math.hypot(bx - ax, bz - az); if (L < .05) continue; const nx = -(bz - az) / L * W / 2, nz = (bx - ax) / L * W / 2, n = Math.max(1, Math.ceil(L / 4));
          for (let k = first ? 0 : 1; k <= n; k++) { const f = k / n, x = ax + (bx - ax) * f, z = az + (bz - az) * f, v = (len + L * f) / 6, o = P.length / 3; P.push(x + nx, Math.max(land(x + nx, z + nz), land(x, z)) + lift, z + nz, x - nx, Math.max(land(x - nx, z - nz), land(x, z)) + lift, z - nz); U.push(0, v, 1, v); if (!(first && k === 0)) I.push(o - 2, o, o - 1, o - 1, o, o + 1); }
          first = false; len += L; } }
      if (!I.length) continue; const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); b.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); b.setIndex(I); b.computeVertexNormals(); const m = new THREE.Mesh(b, mats[sort]); m.receiveShadow = true; m.frustumCulled = false; m.material.side = THREE.DoubleSide; G.add(m); }
    return G;
  }

  // ---------- on screen: where one is being led, and what is near
  hud() {
    const r = this.ui.goalEl.parentNode, box = this.box = el('div', 'wayf off', r), chip = this.chip = el('div', 'chip off', box); chip.innerHTML = '<svg viewBox="-12 -12 24 24" aria-hidden="true"><path d="M0-10 8 8 0 4-8 8Z"/></svg><div><b></b><span></span></div>'; const x = el('button', '', chip, '×'); x.onclick = () => this.guide(null); this.stopEl = x;
    this.nearEl = el('ul', 'near', box); this.rows = [0, 1, 2].map(() => { const li = el('li', '', this.nearEl), b = el('button', '', li); b.innerHTML = '<svg viewBox="-12 -12 24 24" aria-hidden="true"><path d="M0-10 8 8 0 4-8 8Z"/></svg><b></b><span></span>'; b.onclick = () => b.p && this.guide(b.p); return b; }); this.nearEl.classList.toggle('off', !this.S.nearby);
    const line = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0x1d7fe0, transparent: true, opacity: .8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, side: THREE.DoubleSide })); line.frustumCulled = false; line.visible = false; line.renderOrder = 4; this.line = line; this.root.add(line);
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(.5, .5, 60, 12, 1, true).translate(0, 30, 0), new THREE.MeshBasicMaterial({ color: 0x3aa0ff, transparent: true, opacity: .35, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); pin.visible = false; this.pin = pin; this.root.add(pin);
  }
  /** The names of the community places on the map from above: a press rides there. */
  labels() { const ui = this.ui; if (!ui.mapEl) return; for (const p of this.key) { if (p.cat !== 0 && p.kind !== 'station') continue; const e = el('button', 'amen', ui.mapEl, title(p)); e.style.borderColor = e.style.color = CATS[p.cat][2]; e.onclick = () => this.A.land(p.sx, p.sz); ui.labels.push({ e, x: p.x, z: p.z, cls: '', amen: p }); } }

  /** Leads to a place (or stops leading, with null): an arrow that follows the streets, the distance, a blue line on the ground. */
  guide(p) {
    this.target = p; this.route = null; this.line.visible = this.pin.visible = false; this.chip.classList.toggle('off', !p); if (!p) return; this.chip.querySelector('b').textContent = title(p); this.chip.style.setProperty('--c', CATS[p.cat][2]); this.stopEl.setAttribute('aria-label', tr('Stop the directions', 'Arrêter le guidage'));
    this.pin.position.set(p.sx, land(p.sx, p.sz), p.sz); this.pin.visible = true; this.reroute(); this.t = 9;
  }
  reroute() {
    const P = this.bike.pos, p = this.target; let r = null; try { r = this.game.path(P.x, P.z, p.sx, p.sz); } catch {} const pts = r?.pts?.length > 1 ? [[P.x, P.z], ...r.pts, [p.sx, p.sz]] : [[P.x, P.z], [p.sx, p.sz]], cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); this.route = { pts, cum };
    const V = [], I = []; for (let i = 0; i < pts.length; i++) { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L * .3, nz = (b[0] - a[0]) / L * .3, [x, z] = pts[i], y = land(x, z) + .22; V.push(x + nx, y, z + nz, x - nx, y, z - nz); if (i) { const o = i * 2; I.push(o - 2, o, o - 1, o - 1, o, o + 1); } }
    const g = this.line.geometry; g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setIndex(I); this.line.visible = true;
  }
  /** -> [metres left along the route, the point some 30 m ahead on it, how far one has strayed] */
  along() { const { pts, cum } = this.route, P = this.bike.pos; let best = 1e9, at = 0, s = 0; for (let i = 1; i < pts.length; i++) { const [ax, az] = pts[i - 1], dx = pts[i][0] - ax, dz = pts[i][1] - az, f = Math.min(1, Math.max(0, ((P.x - ax) * dx + (P.z - az) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(P.x - ax - dx * f, P.z - az - dz * f); if (d < best) { best = d; at = i; s = cum[i - 1] + (cum[i] - cum[i - 1]) * f; } }
    const want = s + 30; let i = at; while (i < pts.length - 1 && cum[i] < want) i++; const f = cum[i] > cum[i - 1] ? Math.min(1, Math.max(0, (want - cum[i - 1]) / (cum[i] - cum[i - 1]))) : 1; return [cum[cum.length - 1] - s + best, [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f], best]; }

  update(dt, mode) {
    const riding = mode === 'ride'; this.box.classList.toggle('off', !riding); if (lang.id !== this.lang) { this.lang = lang.id; this.words(); } this.t += dt; if (this.t < .4) return; this.t = 0; this.night(); if (this.S.signs && this.pool) this.place(); if (!riding) return;
    const P = this.bike.pos, yaw = this.bike.camYaw, turn = (x, z) => `rotate(${(Math.atan2(x - P.x, -(z - P.z)) - yaw).toFixed(2)}rad)`, p = this.target;
    if (p) { const far = Math.hypot(p.sx - P.x, p.sz - P.z); if (far < 14) { this.ui.toast(tr('You have arrived', 'Vous êtes arrivé'), title(p), '', 5000); this.guide(null); } else { let [left, next, off] = this.along(); if (off > 45 && (this.far = (this.far || 0) + 1) > 6) { this.far = 0; this.reroute(); [left, next] = this.along(); } left = Math.max(left, far); this.chip.querySelector('svg').style.transform = turn(...(far < 45 ? [p.sx, p.sz] : next)); this.chip.querySelector('span').textContent = `${metres(left)} · ${mins(left, RIDE)} ${tr('by bike', 'à vélo')}`; } }
    if (this.S.nearby) { const L = this.key.filter(q => q !== p).map(q => [Math.hypot(q.sx - P.x, q.sz - P.z), q]).sort((a, b) => a[0] - b[0]); this.rows.forEach((b, i) => { const q = L[i]; b.parentNode.style.display = q ? '' : 'none'; if (!q) return; b.p = q[1]; b.style.setProperty('--c', CATS[q[1].cat][2]); b.querySelector('svg').style.transform = turn(q[1].sx, q[1].sz); b.querySelector('b').textContent = title(q[1]); b.querySelector('span').textContent = metres(q[0]); }); }
  }
  /** After the language changed: everything that is written. */
  words() { for (const o of this.pool || []) if (o.p) this.draw(o, o.p); if (this.parts.posts) { this.root.remove(this.parts.posts); this.parts.posts.traverse(q => { q.geometry?.dispose(); q.material?.map?.dispose(); }); delete this.parts.posts; this.apply('posts'); } for (const l of this.ui.labels) if (l.amen) { l.e.textContent = title(l.amen); l.w = 0; } if (this.target) this.chip.querySelector('b').textContent = title(this.target); }

  // ---------- the menu: the address book
  book(q) {
    const P = this.bike.pos, all = this.places.map(p => ({ p, d: Math.hypot(p.sx - P.x, p.sz - P.z), s: (title(p) + ' ' + kind(p.kind) + ' ' + p.street + ' ' + tr(CATS[p.cat][0], CATS[p.cat][1])).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '') })).sort((a, b) => a.d - b.d); let cat = this.cat ?? -1, word = this.word || '';
    el('p', 'lede', q, tr('Every service and community place on this map, nearest first. Choose a category or search by name, kind or street. “Guide me” shows the way while you ride.', 'Tous les services et lieux communautaires de cette carte, du plus proche au plus loin. Choisissez une catégorie ou cherchez par nom, type ou rue. « Guidez-moi » montre le chemin pendant la balade.'));
    const find = el('input', 'find', q); find.type = 'search'; find.placeholder = tr('Search: café, park, Voyageur…', 'Chercher : café, parc, Voyageur…'); find.setAttribute('aria-label', tr('Search the address book', 'Chercher dans le répertoire')); find.value = word; const chips = el('div', 'row cats', q), list = el('div', 'book', q);
    const row = (o, to) => { const { p, d } = o, li = el('div', 'entry', to), dot = el('i', '', li); dot.style.background = CATS[p.cat][2]; const t = el('div', '', li); el('b', '', t, title(p)); if (p.inv) el('em', '', t, tr('invented', 'inventé')); el('span', '', t, [p.name ? kind(p.kind) : '', p.street, `${metres(d)} · ${mins(d * 1.25, RIDE)} ${tr('by bike', 'à vélo')}`].filter(Boolean).join(' · '));
      el('button', '', li, tr('Guide me', 'Guidez-moi')).onclick = () => { this.A.resume(); this.guide(p); }; el('button', 'go', li, tr('Go there', 'Y aller')).onclick = () => this.A.go(p.sx, p.sz); };
    const show = () => { this.cat = cat; this.word = word; list.innerHTML = ''; for (const [k, b] of tabs) b.setAttribute('aria-pressed', k === cat); const w = word.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim(), hit = all.filter(o => (cat < 0 || o.p.cat === cat) && (!w || w.split(/\s+/).every(x => o.s.includes(x))));
      if (!hit.length) { el('p', '', list, tr('Nothing here by that name.', 'Rien ici sous ce nom.')); return; }
      if (cat < 0 && !w) { CATS.forEach(([en, fr, col], c) => { const L = hit.filter(o => o.p.cat === c); if (!L.length) return; const h = el('h3', '', list, `${tr(en, fr)} (${L.length})`); h.style.color = col; for (const o of L.slice(0, 4)) row(o, list); if (L.length > 4) el('button', 'more', list, tr(`All ${L.length} in ${en.toLowerCase()}`, `Les ${L.length} de la catégorie`)).onclick = () => { cat = c; show(); }; }); return; }
      for (const o of hit.slice(0, 80)) row(o, list); if (hit.length > 80) el('p', '', list, tr(`${hit.length - 80} more: search to narrow the list.`, `${hit.length - 80} de plus : cherchez pour raccourcir la liste.`)); };
    const tabs = [[-1, tr('All', 'Tout'), all.length], ...CATS.map(([en, fr], c) => [c, tr(en, fr), all.filter(o => o.p.cat === c).length])].filter(t => t[2]).map(([k, t, n]) => { const b = el('button', '', chips, `${t} ${n}`); b.onclick = () => { cat = k; show(); }; return [k, b]; }); find.oninput = () => { word = find.value; show(); }; show();
    el('p', 'src', q, tr('Names and places of real shops, parks, churches and stops: © OpenStreetMap contributors (ODbL). The schools carry no name in this data. Entries marked “invented” belong to the what-if and exist nowhere.', 'Noms et emplacements des vrais commerces, parcs, églises et arrêts : © les contributeurs d’OpenStreetMap (ODbL). Les écoles n’ont pas de nom dans ces données. Les entrées marquées « inventé » appartiennent au scénario et n’existent nulle part.'));
  }
  /** The menu: the street features, each with its switch. */
  streets(q) {
    el('p', 'lede', q, tr('Switch the features of a walkable, bikeable street on and off and ride through the difference. All of them are invented for this model: none is a plan of the City.', 'Activez ou désactivez les aménagements d’une rue faite pour marcher et rouler, et parcourez la différence. Tous sont inventés pour ce modèle : aucun n’est un projet de la Ville.'));
    for (const [k, en, fr, den, dfr] of FEATURES) { const d = el('div', 'row feat', q), t = el('span', '', d); el('b', '', t, tr(en, fr)); el('small', '', t, tr(den, dfr)); for (const [v, s] of [[1, tr('On', 'Oui')], [0, tr('Off', 'Non')]]) { const b = el('button', '', d, s); b.setAttribute('aria-pressed', !!this.S[k] === !!v); b.onclick = () => { this.set(k, v); this.ui.open(); }; } }
    const d = el('div', 'row feat', q), t = el('span', '', d); el('b', '', t, tr('See it at night', 'Voir de nuit')); el('small', '', t, tr('The path lamps only shine when it is dark.', 'Les lampadaires des sentiers ne brillent que dans le noir.')); const night = this.ui.saved.time === 'night'; el('button', '', d, night ? tr('Back to midday', 'Retour à midi') : tr('Switch to night', 'Passer à la nuit')).onclick = () => { this.ui.saved.time = night ? 'noon' : 'night'; this.A.weather(); this.ui.save(); this.ui.open(); };
    { const a = el('div', 'row', q); el('button', '', a, tr('All on', 'Tout activer')).onclick = () => { for (const [k] of FEATURES) this.set(k, 1); this.ui.open(); }; el('button', '', a, tr('All off: the streets as they are', 'Tout désactiver : les rues telles qu’elles sont')).onclick = () => { for (const [k] of FEATURES) this.set(k, 0); this.ui.open(); }; }
  }
}
