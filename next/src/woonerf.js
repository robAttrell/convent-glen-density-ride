// What if: every residential street a woonerf, the Dutch "living street" where walking and play come first and cars are guests.
// What is real: which streets are residential (OpenStreetMap's highway=residential and living_street; larger streets are left as
// they are) and how wide they are. Everything drawn here is invented, a picture of what such a street could look like, not a plan:
//   - the roadway is paved in brick from side to side;
//   - a planter stands out from the kerb every 24 m, on alternate sides, so that the way through bends (a chicane);
//   - a hump lies across the street halfway between every second pair of planters, and one at each way in from a larger street;
//   - a blue sign stands at each way in.
// Cars are held to 15 km/h on these streets and steer round the planters near the rider; the bike and people on foot bump into
// them. Nothing checks the planters against driveways or fire routes.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { land } from './land.js';
import { hash } from './data.js';
import { tr } from './lang.js';
import { plow } from './plow.js';

const GAP = 24, EDGE = 13, LONG = 3.6, HUMP = .08, RUN = 1.7, SLOW = 15, CELL = 256;
const cellOf = (x, z) => Math.floor(x / 24) * 9973 + Math.floor(z / 24);

/* Collector streets that OpenStreetMap tags as residential: they stay ordinary streets. Voyageur Drive is a collector in the City of Ottawa's road centrelines (maps.ottawa.ca, Streets layer, SUBCLASS); Vineyard Drive and Fortune Drive carry OC Transpo bus routes (13 stops each in the timetable), counted as collectors here by our own judgment. */
const COLLECTORS = new Set(['Voyageur Drive', 'Vineyard Drive', 'Fortune Drive']);
/** A line [x, z, ...] without its first a metres and its last b metres. */
function cut(p, a, b) {
  if (!a && !b) return p; let T = 0; for (let i = 0; i + 3 < p.length; i += 2) T += Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]); const lo = a, hi = T - b, out = []; if (hi - lo < 1) return [];
  let s = 0; for (let i = 0; i + 3 < p.length; i += 2) { const ax = p[i], az = p[i + 1], bx = p[i + 2], bz = p[i + 3], L = Math.hypot(bx - ax, bz - az); if (L > 0 && s + L > lo && s < hi) { const f0 = Math.max(0, (lo - s) / L), f1 = Math.min(1, (hi - s) / L); if (!out.length) out.push(ax + (bx - ax) * f0, az + (bz - az) * f0); out.push(ax + (bx - ax) * f1, az + (bz - az) * f1); } s += L; }
  return out;
}
export class Woonerf {
  constructor(S) {
    this.s = S; this.on = false; this.planters = []; this.humps = []; this.gates = []; this.byEdge = new Map(); this.grid = new Map(); this.hgrid = new Map(); this.was = new Map(); this.edges = [];
    const room0 = (e, s) => S.parking ? S.parking.room(e, s) : (([a, b]) => [-a, b])(S.span(e));
    for (let e = 0; e < S.n; e++) {
      if (S.rank[e] < 5 || S.rank[e] > 6 || S.up[e] || S.len[e] < 4 || S.w[e] < 3.8 || /* short pieces between two corners are paved too, so that the brick does not stop and start; only the longer ones get planters */ COLLECTORS.has(S.names[S.name[e] - 1])) continue; this.edges.push(e); const L = S.len[e], w = S.w[e], dep = Math.min(4.5, Math.max(1.3, w - 5.2)); /* what is left for driving is 5.2 m, or less on a narrow street */ let k = hash(e, 3) < .5 ? 0 : 1;
      const big = n => S.adj[n].some(q => S.rank[q] <= 4 || COLLECTORS.has(S.names[S.name[q] - 1])); if (big(S.a[e]) && L > 20) this.gate(e, 7, 1); if (big(S.b[e]) && L > 20) this.gate(e, L - 7, -1);
      for (let s = EDGE; s < L - EDGE + .01; s += GAP, k++) { const side = k % 2, o = S.at(e, s, {}), half = room0(e, s)[side]; if (half < w / 2 - .6) continue; /* a row of parked cars holds this kerb */
        const sg = side ? 1 : -1, c = sg * (half - dep / 2 - .05), x = o.x - o.dz * c, z = o.z + o.dx * c, P = { e, s, side, half, dep, x, z, dx: o.dx, dz: o.dz, tree: hash(e, k + 9) < .55 }; this.planters.push(P); let B = this.byEdge.get(e); if (!B) this.byEdge.set(e, B = []); B.push(P); const g = cellOf(x, z); for (const d of [0, 1, -1, 9973, -9973, 9974, -9974, 9972, -9972]) { let G = this.grid.get(g + d); if (!G) this.grid.set(g + d, G = []); G.push(P); }
        /* no humps between corners any more (Rob, 1 January 2027: too many raised crossings that are not at a corner); the planters do the slowing */ }
    }
  }
  hump(e, s) { const S = this.s, o = S.at(e, s, {}), H = [o.x, o.z, o.dx, o.dz, S.w[e] / 2]; this.humps.push(H); const g = cellOf(o.x, o.z); for (const d of [0, 1, -1, 9973, -9973, 9974, -9974, 9972, -9972]) { let G = this.hgrid.get(g + d); if (!G) this.hgrid.set(g + d, G = []); G.push(H); } }
  gate(e, s, dir) { const S = this.s, o = S.at(e, s, {}), w = S.w[e] / 2 + .9; this.hump(e, s); this.gates.push({ x: o.x - o.dz * w * dir, z: o.z + o.dx * w * dir, yaw: Math.atan2(o.dx * dir, -o.dz * dir) }); }
  /** How high the humps lift the road here. */
  rise(x, z) { if (!this.on) return 0; const L = this.hgrid.get(cellOf(x, z)); if (!L) return 0; let h = 0; for (const [ox, oz, dx, dz, hw] of L) { const rx = x - ox, rz = z - oz, v = Math.abs(-rx * dz + rz * dx); if (v > hw) continue; const u = Math.abs(rx * dx + rz * dz); if (u < RUN) h = Math.max(h, HUMP * .5 * (1 + Math.cos(Math.PI * u / RUN))); } return h; }
  /** Pushes whoever is at p (r wide) out of a planter. Returns what streets.resolve returns, or 0. */
  bump(p, r) { if (!this.on || p.up) return 0; const L = this.grid.get(cellOf(p.x, p.z)); if (!L) return 0; for (const P of L) { const rx = p.x - P.x, rz = p.z - P.z, u = rx * P.dx + rz * P.dz, v = -rx * P.dz + rz * P.dx, a = LONG / 2 + r, b = P.dep / 2 + r; if (Math.abs(u) >= a || Math.abs(v) >= b) continue; const du = a - Math.abs(u), dv = b - Math.abs(v); let nx, nz, hit; if (du < dv) { const k = Math.sign(u) || 1; nx = P.dx * k; nz = P.dz * k; hit = du; } else { const k = Math.sign(v) || 1; nx = -P.dz * k; nz = P.dx * k; hit = dv; } p.x += nx * hit; p.z += nz * hit; return { hit, nx, nz }; } return 0; }
  /** Sets the streets up for it, or back as they were: the speed cars keep, the room they have beside a planter, what is solid. */
  set(on) {
    const S = this.s; this.on = on; for (const e of this.edges) { if (!this.was.has(e)) this.was.set(e, S.speed[e]); S.speed[e] = on ? SLOW : this.was.get(e); }
    if (!S.resolve.woonerf) { const r0 = S.resolve.bind(S), f = (p, r) => r0(p, r) || this.bump(p, r); f.woonerf = 1; S.resolve = f; } this.park();
  }
  /** Cars keep clear of parked cars by asking how much room a street has (src/parking.js): beside a planter there is less. Asked again each second, since the parked cars arrive after the map. */
  park() { const K = this.s.parking; if (!K || K.room.woonerf) return; const r0 = K.room.bind(K), f = (e, s) => { const R = r0(e, s), B = this.on && this.byEdge.get(e); if (B) for (const P of B) { const d = Math.abs(s - P.s) - LONG / 2; if (d < 7) { const t = Math.max(0, d) / 7, k = 1 - t * t * (3 - 2 * t); R[P.side] = Math.min(R[P.side], P.half - (P.dep + .25) * k); } } return R; }; f.woonerf = 1; K.room = f; }

  /** Everything one sees of it. */
  build() {
    const G = new THREE.Group(), S = this.s, tex = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); f(g, w, h); const m = new THREE.CanvasTexture(c); m.wrapS = m.wrapT = THREE.RepeatWrapping; m.colorSpace = THREE.SRGBColorSpace; m.anisotropy = 8; return m; };
    // the brick roadway, herringbone
    const brick = tex(256, 256, g => { g.fillStyle = '#6d5648'; g.fillRect(0, 0, 256, 256); for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) { const k = hash(i * 31 + j, 7), across = (i + j) % 2; g.fillStyle = `rgb(${138 + k * 34 | 0},${92 + k * 22 | 0},${74 + k * 18 | 0})`; if (across) g.fillRect(i * 16 + 1, j * 16 + 1, 30, 14); else g.fillRect(i * 16 + 1, j * 16 + 1, 14, 30); } });
    const cells = new Map(), into = (x, z) => { const k = Math.floor(x / CELL) * 9973 + Math.floor(z / CELL); let c = cells.get(k); if (!c) cells.set(k, c = { P: [], U: [], I: [], solid: [], ramps: [] }); return c; };
    const back = n => { let m = 0; for (const q of S.adj[n]) if (S.rank[q] <= 4 || COLLECTORS.has(S.names[S.name[q] - 1])) m = Math.max(m, S.w[q] / 2); return m; }; /* the paving stops at the edge of a larger street */
    for (const e of this.edges) { const p = cut(S.pts.of(e), back(S.a[e]), back(S.b[e])), W = S.w[e] - .15; let len = 0; for (let i = 0; i + 3 < p.length; i += 2) { const ax = p[i], az = p[i + 1], bx = p[i + 2], bz = p[i + 3], L = Math.hypot(bx - ax, bz - az); if (L < .05) continue; const nx = -(bz - az) / L * W / 2, nz = (bx - ax) / L * W / 2, n = Math.max(1, Math.ceil(L / 4)), c = into(ax, az);
        for (let k = 0; k <= n; k++) { const f = k / n, x = ax + (bx - ax) * f, z = az + (bz - az) * f, v = (len + L * f) / 3.2, o = c.P.length / 3, h = this.riseAt(x, z); c.P.push(x + nx, land(x + nx, z + nz) + .035 + h, z + nz, x - nx, land(x - nx, z - nz) + .035 + h, z - nz); c.U.push(0, v, W / 3.2, v); if (k) c.I.push(o - 2, o, o - 1, o - 1, o, o + 1); } len += L; } }
    // planters: a steel box with earth in it, shrubs, and in every other one a small tree
    const col = (g, hex) => { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; };
    for (const [n, P] of this.planters.entries()) { const c = into(P.x, P.z), y = land(P.x, P.z), yaw = -Math.atan2(P.dz, P.dx), put = (g, hex) => c.solid.push(col(g.rotateY(yaw).translate(P.x, y, P.z), hex));
      put(new THREE.BoxGeometry(LONG, .62, P.dep).translate(0, .31, 0), 0x8a4b2d); put(new THREE.BoxGeometry(LONG - .16, .06, P.dep - .16).translate(0, .62, 0), 0x3b2f25); put(new THREE.BoxGeometry(LONG + .06, .05, P.dep + .06).translate(0, .6, 0), 0x6e3a22);
      for (let i = 0; i < 4; i++) { const r = .3 + hash(n, i) * .16; put(new THREE.IcosahedronGeometry(r, 0).scale(1.25, .8, 1.1).translate(-LONG / 2 + .5 + i * (LONG - 1) / 3, .7 + r * .5, (hash(n, i + 4) - .5) * (P.dep - .9)), [0x3f7d3a, 0x4f9547, 0x5e8a3a, 0x8fae4a][Math.floor(hash(n, i + 8) * 4)]); }
      if (hash(n, 20) < .35) for (let i = 0; i < 5; i++) put(new THREE.IcosahedronGeometry(.09, 0).translate(-LONG / 2 + .4 + hash(n, 30 + i) * (LONG - .8), 1.02 + hash(n, 40 + i) * .1, (hash(n, 50 + i) - .5) * (P.dep - .7)), [0xd9507a, 0xf2c14e, 0xffffff][i % 3]);
      if (P.tree) { put(new THREE.CylinderGeometry(.07, .1, 2.3, 7).translate(0, 1.75, 0), 0x5a4332); put(new THREE.IcosahedronGeometry(1.15, 1).scale(1, .9, 1).translate(0, 3.5, 0), 0x4c8a3e); put(new THREE.IcosahedronGeometry(.8, 0).translate(.5, 3.1, .3), 0x5e9a48); }
      for (const k of [-1, 1]) { put(new THREE.CylinderGeometry(.06, .06, .9, 8).translate(k * (LONG / 2 + .45), .45, (P.side ? -1 : 1) * (P.dep / 2 - .15)), 0x2c3035); put(new THREE.CylinderGeometry(.065, .065, .1, 8).translate(k * (LONG / 2 + .45), .72, (P.side ? -1 : 1) * (P.dep / 2 - .15)), 0xf1efe6); } }
    // the white triangles on the slopes of each hump
    for (const [x, z, dx, dz, hw] of this.humps) { const c = into(x, z); for (const k of [-1, 1]) for (let v = -hw + .7; v < hw - .5; v += 1.1) { const P = [[k * RUN * .92, v - .32], [k * RUN * .25, v], [k * RUN * .92, v + .32]].map(([u, q]) => { const px = x + dx * u - dz * q, pz = z + dz * u + dx * q; return [px, land(px, pz) + .05 + this.riseAt(px, pz), pz]; }); c.ramps.push(...P[0], ...P[1], ...P[2]); } }
    const paved = new THREE.MeshStandardMaterial({ map: brick, roughness: .92, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide }), solid = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85, flatShading: true }), white = new THREE.MeshStandardMaterial({ color: 0xf1efe6, roughness: .8, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide }); plow.add(paved); plow.add(white);
    for (const c of cells.values()) {
      if (c.I.length) { const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(c.P, 3)); b.setAttribute('uv', new THREE.Float32BufferAttribute(c.U, 2)); b.setIndex(c.I); b.computeVertexNormals(); const m = new THREE.Mesh(b, paved); m.receiveShadow = true; G.add(m); }
      if (c.solid.length) { const m = new THREE.Mesh(mergeGeometries(c.solid), solid); m.castShadow = m.receiveShadow = true; G.add(m); }
      if (c.ramps.length) { const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(c.ramps, 3)); b.computeVertexNormals(); G.add(new THREE.Mesh(b, white)); } }
    // the sign at each way in: blue, with a house, a child at play and a car, as on the Dutch sign
    const sign = tex(256, 320, (g, w, h) => { g.fillStyle = '#0b4ea2'; g.fillRect(0, 0, w, h); g.strokeStyle = '#fff'; g.lineWidth = 8; g.strokeRect(8, 8, w - 16, h - 16); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(150, 60); g.lineTo(196, 96); g.lineTo(196, 150); g.lineTo(104, 150); g.lineTo(104, 96); g.closePath(); g.fill(); g.beginPath(); g.arc(64, 96, 13, 0, 7); g.fill(); g.fillRect(55, 112, 18, 40); g.fillRect(40, 118, 48, 8); g.fillRect(52, 150, 9, 30); g.fillRect(67, 150, 9, 30); g.beginPath(); g.arc(104, 176, 9, 0, 7); g.fill(); g.fillRect(132, 168, 84, 22); g.fillRect(150, 152, 46, 18); g.fillStyle = '#0b4ea2'; g.beginPath(); g.arc(152, 192, 9, 0, 7); g.arc(198, 192, 9, 0, 7); g.fill(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '700 40px "Archivo Narrow", "Arial Narrow", Arial, sans-serif'; g.fillText('WOONERF', w / 2, 246); g.font = '700 34px "Archivo Narrow", "Arial Narrow", Arial, sans-serif'; g.fillText(`${SLOW} km/h`, w / 2, 290); });
    const face = new THREE.MeshStandardMaterial({ map: sign, roughness: .5, side: THREE.DoubleSide }), steel = new THREE.MeshStandardMaterial({ color: 0x8a8f94, roughness: .5, metalness: .5 }), posts = [], faces = [];
    for (const q of this.gates) { const y = land(q.x, q.z) + .12; posts.push(new THREE.CylinderGeometry(.04, .04, 2.9, 8).translate(q.x, y + 1.45, q.z)); faces.push(new THREE.PlaneGeometry(.72, .9).translate(0, 2.4, .045).rotateY(-q.yaw).translate(q.x, y, q.z)); }
    if (posts.length) { const a = new THREE.Mesh(mergeGeometries(posts), steel), b = new THREE.Mesh(mergeGeometries(faces), face); a.castShadow = true; G.add(a, b); }
    return G;
  }
  /** The height of the humps whether the woonerf is on or not: for drawing. */
  riseAt(x, z) { const o = this.on; this.on = true; const h = this.rise(x, z); this.on = o; return h; }
  get note() { return tr(`${this.edges.length} streets, ${this.planters.length} planters, ${this.humps.length} humps`, `${this.edges.length} rues, ${this.planters.length} bacs, ${this.humps.length} dos d’âne`); }
}
