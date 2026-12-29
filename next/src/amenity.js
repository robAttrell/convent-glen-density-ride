// The address book, the wayfinding and the street features of the what-if. None of this is in the ride it grew from.
// What stands where comes from next/tools/places.py (places.txt beside each map). What is real: the names and places of shops, parks, churches and
// stops (OpenStreetMap, ODbL). What is invented, and said so wherever it is named: the halls and the shops of the what-if, and every street feature
// drawn here (signs, fingerposts, bike stands, path lamps, raised crossings, wide paths). They show what such streets could look like, not a plan.
// The raised crossings and the wide paths are painted over the ground as it is: the bike does not feel them.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { land } from './land.js';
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
export const FEATURES = [
  ['signs', 'Clear signs for shops and community places', 'Enseignes claires pour commerces et lieux communautaires', 'A coloured sign by the street at each shop, park, hall and station near you, readable from the saddle.', 'Une enseigne colorée au bord de la rue devant chaque commerce, parc, salle et station près de vous, lisible depuis la selle.'],
  ['posts', 'Wayfinding fingerposts', 'Poteaux indicateurs', 'Posts at halls, parks, schools and stations that point to the nearest community places, with the distance and the minutes on foot.', 'Des poteaux aux salles, parcs, écoles et stations qui pointent vers les lieux communautaires les plus proches, avec la distance et les minutes à pied.'],
  ['nearby', 'Nearby places on screen', 'Lieux proches à l’écran', 'A short list of the nearest community places with an arrow and the distance while you ride.', 'Une courte liste des lieux communautaires les plus proches, avec une flèche et la distance, pendant la balade.'],
  ['wide', 'Wide sidewalks and multi-use paths', 'Trottoirs larges et sentiers polyvalents', 'Sidewalks become 3 m wide and pathways at least 4 m, with a centre line. Painted over the ground as it is.', 'Les trottoirs passent à 3 m de large et les sentiers à 4 m au moins, avec une ligne médiane. Peints par-dessus le sol tel qu’il est.'],
  ['lamps', 'Lit pathways at night', 'Sentiers éclairés la nuit', 'A lamp every 30 m along the pathways that have none. Choose Night as the time of day to see them shine.', 'Un lampadaire tous les 30 m le long des sentiers qui n’en ont pas. Choisissez Nuit comme heure pour les voir briller.'],
  ['raised', 'Raised and continuous crosswalks', 'Passages surélevés et continus', 'Each marked crossing becomes a paved table at sidewalk height with ramps for the cars.', 'Chaque passage marqué devient un plateau pavé à la hauteur du trottoir, avec des rampes pour les voitures.'],
  ['racks', 'Bike parking', 'Stationnement pour vélos', 'A group of bike stands at every shop front, park, school, hall and station.', 'Un groupe de supports à vélos devant chaque commerce, parc, école, salle et station.']];

export class Amenity {
  constructor(o) { Object.assign(this, o); const s = this.ui.saved; this.S = s.urban = { signs: 1, posts: 1, nearby: 1, wide: 1, lamps: 1, raised: 1, racks: 1, ...(s.urban || {}) }; this.root = new THREE.Group(); this.root.name = 'amenity'; this.scene.add(this.root); this.parts = {}; this.places = []; this.t = 9; this.target = null; this.lang = lang.id; }

  async load() {
    let D; try { D = await (await mapFetch('places.txt')).json(); } catch { D = { places: [], paths: [], lamps: [], racks: [] }; } this.D = D;
    this.places = D.places.map(([x, z, cat, kind, name, street, inv, share, sx, sz, a], i) => ({ i, x, z, cat, kind, name, street, inv, share, sx, sz, a })).filter(p => !p.share || p.share <= shopShare);
    this.key = this.places.filter(p => p.cat === 0 || (p.cat === 1 && p.name) || p.kind === 'station'); // what the fingerposts and the list on screen point to
    this.hud(); this.labels(); for (const [k] of FEATURES) this.apply(k); return this;
  }

  /** Turns one street feature on or off. Each is built the first time it is wanted. */
  set(k, v) { this.S[k] = v ? 1 : 0; this.ui.save(); this.apply(k); }
  apply(k) { const on = !!this.S[k]; if (k === 'nearby') { this.nearEl.classList.toggle('off', !on); return; } if (on && !this.parts[k]) { try { this.parts[k] = this['make_' + k](); this.root.add(this.parts[k]); } catch (e) { console.warn('amenity', k, e); } } if (this.parts[k]) this.parts[k].visible = on; this.t = 9; }

  // ---------- signs: the nearest places get a board on a post by the street
  make_signs() {
    const G = new THREE.Group(), post = new THREE.CylinderGeometry(.035, .035, 2.5, 8).translate(0, 1.25, 0), board = new THREE.BoxGeometry(1.9, .56, .05).translate(0, 2.74, 0), steel = new THREE.MeshStandardMaterial({ color: 0x3a3f45, roughness: .6, metalness: .4 }); this.pool = [];
    for (let i = 0; i < 26; i++) { const c = document.createElement('canvas'); c.width = 380; c.height = 112; const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; const face = new THREE.MeshStandardMaterial({ map, roughness: .55 }), g = new THREE.Group(), b = new THREE.Mesh(board, [steel, steel, steel, steel, face, face]); b.castShadow = true; g.add(b, new THREE.Mesh(post, steel)); g.visible = false; G.add(g); this.pool.push({ g, c, map, p: null }); }
    return G;
  }
  draw(o, p) {
    const g = o.c.getContext('2d'), W = o.c.width, H = o.c.height; g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.fillStyle = CATS[p.cat][2]; g.fillRect(5, 5, W - 10, H - 10); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; const t = title(p), sub = p.name ? kind(p.kind) : tr(CATS[p.cat][0], CATS[p.cat][1]);
    fit(g, t, W - 30, 46); g.fillText(t, W / 2, 44); fit(g, sub, W - 30, 25, 500); g.fillText(sub, W / 2, 84); o.map.needsUpdate = true;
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
      poles.push(new THREE.CylinderGeometry(.045, .045, 3.3, 8).translate(x, y + 1.65, z));
      to.forEach(([d, q], k) => { const b = new THREE.BoxGeometry(BL, BH, .03), uv = b.attributes.uv, i = cells.length; cells.push([q, d * 1.25, 1], [q, d * 1.25, 0]);
        for (let v = 0; v < uv.count; v++) { const back = v >= 20, face = v >= 16, c = i + (back ? 1 : 0); uv.setXY(v, (c % COLS + (face ? uv.getX(v) : .5)) * W / (W * COLS), 1 - (Math.floor(c / COLS) + 1 - (face ? uv.getY(v) : .5)) * H / 4096); }
        b.translate(BL / 2 + .07, 3.12 - k * (BH + .03), 0); b.rotateY(Math.atan2(-(q.z - z), q.x - x)); b.translate(x, y, z); blades.push(b); }); }
    const G = new THREE.Group(); if (!blades.length) return G; const c = document.createElement('canvas'); c.width = W * COLS; c.height = 4096; const g = c.getContext('2d'); g.textBaseline = 'middle';
    cells.slice(0, COLS * Math.floor(4096 / H)).forEach(([q, d, front], i) => { const x = i % COLS * W, y = Math.floor(i / COLS) * H, far = `${metres(d)} · ${mins(d, WALK)}`; g.fillStyle = CATS[q.cat][2]; g.fillRect(x, y, W, H); g.fillStyle = '#fff'; g.beginPath(); if (front) { g.moveTo(x + W - 4, y + H / 2); g.lineTo(x + W - 20, y + 6); g.lineTo(x + W - 20, y + H - 6); } else { g.moveTo(x + 4, y + H / 2); g.lineTo(x + 20, y + 6); g.lineTo(x + 20, y + H - 6); } g.fill();
      const x0 = x + (front ? 8 : 26); g.textAlign = 'left'; fit(g, title(q), W - 36, 21); g.fillText(title(q), x0, y + 14); g.font = `500 15px ${FONT}`; g.fillText(far, x0, y + 33); });
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; const add = (L, m) => { const q = new THREE.Mesh(mergeGeometries(L), m); q.castShadow = true; q.matrixAutoUpdate = false; G.add(q); };
    add(blades, new THREE.MeshStandardMaterial({ map, roughness: .55 })); add(poles, new THREE.MeshStandardMaterial({ color: 0x2f3338, roughness: .6, metalness: .4 })); return G;
  }

  // ---------- bike stands: three hoops in a row
  make_racks() {
    const R = this.D.racks, n = R.length / 3, hoop = mergeGeometries([new THREE.TorusGeometry(.36, .028, 6, 12, Math.PI).translate(0, .46, 0), new THREE.CylinderGeometry(.028, .028, .46, 6).translate(-.36, .23, 0), new THREE.CylinderGeometry(.028, .028, .46, 6).translate(.36, .23, 0)]), m = new THREE.InstancedMesh(hoop, new THREE.MeshStandardMaterial({ color: 0x8d9499, roughness: .35, metalness: .8 }), n * 3), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < n; i++) { const x = R[i * 3], z = R[i * 3 + 1], a = R[i * 3 + 2]; Q.setFromAxisAngle(UP, a + Math.PI / 2); for (let k = 0; k < 3; k++) { const px = x + Math.sin(a) * (k - 1) * .8, pz = z + Math.cos(a) * (k - 1) * .8; M.compose(V.set(px, land(px, pz) + .1, pz), Q, ONE); m.setMatrixAt(i * 3 + k, M); } }
    m.castShadow = true; m.frustumCulled = false; const G = new THREE.Group(); G.add(m); return G;
  }

  // ---------- lamps along the pathways: they shine when the time of day is dark
  make_lamps() {
    const L = this.D.lamps, n = L.length / 2, G = new THREE.Group(), M = new THREE.Matrix4(), post = mergeGeometries([new THREE.CylinderGeometry(.045, .06, 3.9, 8).translate(0, 1.95, 0), new THREE.CylinderGeometry(.16, .05, .12, 10).translate(0, 3.92, 0)]), c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#fff'); r.addColorStop(.45, '#777'); r.addColorStop(1, '#000'); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    const a = new THREE.InstancedMesh(post, new THREE.MeshStandardMaterial({ color: 0x23272b, roughness: .6, metalness: .5 }), n), b = new THREE.InstancedMesh(new THREE.SphereGeometry(.17, 12, 8).translate(0, 4.12, 0), this.globe = new THREE.MeshStandardMaterial({ color: 0xf4efe2, emissive: 0xffd9a0, emissiveIntensity: 0, roughness: .4 }), n), pool = new THREE.InstancedMesh(new THREE.CircleGeometry(7.5, 20).rotateX(-Math.PI / 2), this.glow = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: 0xffc98a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), n);
    for (let i = 0; i < n; i++) { const x = L[i * 2], z = L[i * 2 + 1], y = land(x, z); M.makeTranslation(x, y, z); a.setMatrixAt(i, M); b.setMatrixAt(i, M); M.makeTranslation(x, y + .14, z); pool.setMatrixAt(i, M); }
    for (const m of [a, b, pool]) { m.frustumCulled = false; G.add(m); } pool.renderOrder = 3; this.pools = pool; this.dark = -1; return G;
  }
  night() { const n = TIMES[this.ui.saved.time]?.night ?? 0; if (n === this.dark || !this.glow) return; this.dark = n; this.globe.emissiveIntensity = n > .05 ? 1 + n * 5 : 0; this.glow.opacity = .34 * n; this.pools.visible = n > .05; }

  // ---------- raised crossings: a paved table at the height of the sidewalk over each marked crossing
  make_raised() {
    const tops = [], ramps = [], H = .11, c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#9a5a44'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#8a4e3b'; for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) g.fillRect((i % 2 * 8 + j * 16) % 64, i * 8, 15, 7); g.fillStyle = '#f2f0e8'; g.fillRect(0, 0, 64, 30);
    const map = new THREE.CanvasTexture(c); map.wrapS = map.wrapT = THREE.RepeatWrapping; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
    const quad = (L, x, z, cs, sn, u0, u1, w, h0, h1, uv) => { const P = [], U = []; for (const [u, v, h] of [[u0, -w / 2, h0], [u1, -w / 2, h1], [u1, w / 2, h1], [u0, w / 2, h0]]) { const px = x + cs * u - sn * v, pz = z + sn * u + cs * v; P.push(px, land(px, pz) + h + .025, pz); U.push(uv ? (u - u0) / (u1 - u0) : 0, uv ? v / 1.1 : 0); } const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); q.setIndex([0, 2, 1, 0, 3, 2]); q.computeVertexNormals(); L.push(q); };
    for (const k of this.cross || []) { const cs = Math.cos(k.a), sn = Math.sin(k.a), w = Math.max(4, k.w + .3); quad(tops, k.x, k.z, cs, sn, -1.7, 1.7, w, H, H, 1); quad(ramps, k.x, k.z, cs, sn, -2.9, -1.7, w, 0, H); quad(ramps, k.x, k.z, cs, sn, 1.7, 2.9, w, H, 0); }
    const G = new THREE.Group(), add = (L, m) => { if (!L.length) return; const q = new THREE.Mesh(mergeGeometries(L), m); q.receiveShadow = true; q.frustumCulled = false; G.add(q); }, off = { polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 };
    add(tops, new THREE.MeshStandardMaterial({ map, roughness: .9, ...off })); add(ramps, new THREE.MeshStandardMaterial({ color: 0x5d6064, roughness: .95, ...off })); return G;
  }

  // ---------- wide sidewalks and multi-use paths: ribbons laid over the ground along the ways
  make_wide() {
    const G = new THREE.Group(), tex = (base, f) => { const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d'); g.fillStyle = base; g.fillRect(0, 0, 64, 128); f(g); const m = new THREE.CanvasTexture(c); m.wrapS = m.wrapT = THREE.RepeatWrapping; m.colorSpace = THREE.SRGBColorSpace; m.anisotropy = 4; return m; };
    const mats = [new THREE.MeshStandardMaterial({ map: tex('#4b4e52', g => { g.fillStyle = '#e8c23a'; g.fillRect(30, 0, 4, 64); g.fillStyle = '#f2f0e8'; g.fillRect(1, 0, 2, 128); g.fillRect(61, 0, 2, 128); }), roughness: .95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), new THREE.MeshStandardMaterial({ map: tex('#bdb9ae', g => { g.fillStyle = '#9d998e'; g.fillRect(0, 0, 64, 2); g.fillRect(0, 64, 64, 2); }), roughness: .95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })];
    for (const sort of [0, 1]) { const P = [], U = [], I = []; for (const [s, w, ...q] of this.D.paths) { if (s !== sort) continue; const W = sort ? 3 : Math.max(4, w + 1), lift = sort ? .16 : .07; let len = 0, first = true;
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
