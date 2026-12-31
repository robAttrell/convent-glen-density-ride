// What if: calmer streets, each with its own switch on the menu's Streets page (next/src/amenity.js).
// Where they go comes from next/tools/calm.py (calm.txt beside each map): crosswalks at every corner, a sidewalk along every street
// side that has none, and more trees. The boulevards are narrowed here: Jeanne-d'Arc Boulevard and Orléans Boulevard keep one lane
// for cars each way, and what the other lanes leave becomes a bike lane on each side behind a raised island with planters and posts.
// All of it is invented, a picture of what such streets could look like, not a plan of the City's. The map below stays as it is.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { land } from './land.js';
import { mapFetch } from './density.js';

export const calm = { cross: [], walks: [], trees: [] };
export async function loadCalm() { try { const d = await (await mapFetch('calm.txt')).json(); calm.cross = d.cross || []; calm.walks = d.walks || []; calm.trees = d.trees || []; } catch { /* then the streets are as they are */ } }

/* How many of the extra trees stand: 0, a half, or all. They are planted once, so a change loads the ride afresh. */
const KEY = 'pedal-ottawa-trees'; export const TREES = [0, .5, 1]; let kept = 1; try { const v = JSON.parse(localStorage.getItem(KEY)); if (TREES.includes(v)) kept = v; } catch { /* all of them */ }
export const trees = { share: kept, loaded: kept, keep() { try { localStorage.setItem(KEY, JSON.stringify(this.share)); } catch { /* until the page closes */ } } };
const lot = i => { const v = Math.sin(i * 127.1 + 31.7) * 43758.5453; return v - Math.floor(v); };
/** The extra trees of this load, as next/src/treelist.js gives the mapped ones. */
export function extraTrees() { const T = calm.trees, out = []; for (let i = 0, k = 0; i + 5 < T.length; i += 6, k++) if (lot(k) < trees.loaded) out.push({ x: T[i], z: T[i + 1], tall: T[i + 2], crown: T[i + 3], shape: T[i + 4], year: T[i + 5] }); return out; }

const CELL = 256, cellsOf = () => { const m = new Map(); return { m, at(x, z) { const k = Math.floor(x / CELL) * 9973 + Math.floor(z / CELL); let c = m.get(k); if (!c) m.set(k, c = { P: [], I: [], a: [], b: [], c: [], d: [] }); return c; } }; };
const flat = (c, mat, G) => { if (!c.I.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(c.P, 3)); g.setIndex(c.I); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; G.add(m); };

/** The added sidewalks: concrete laid over the grass beside the kerb. */
export function sidewalks() {
  const G = new THREE.Group(); G.name = 'sidewalks'; const C = cellsOf();
  for (const [ring, ...holes] of calm.walks) { const v = r => { const o = []; for (let i = 0; i + 1 < r.length; i += 2) o.push(new THREE.Vector2(r[i], r[i + 1])); return o; }, out = v(ring), H = holes.map(v); if (out.length < 3) continue; let tri; try { tri = THREE.ShapeUtils.triangulateShape(out, H); } catch { continue; }
    const all = out.concat(...H), c = C.at(all[0].x, all[0].y), o = c.P.length / 3; for (const p of all) c.P.push(p.x, land(p.x, p.y) + .045, p.y); for (const t of tri) c.I.push(o + t[0], o + t[2], o + t[1]); }
  const mat = new THREE.MeshStandardMaterial({ color: 0xc9c6bc, roughness: .95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide }); for (const c of C.m.values()) flat(c, mat, G); return G;
}

const BOULEVARD = /Jeanne-d'Arc Boulevard|Orléans Boulevard/, LANE = 1.2, END = 13, STEP = 4; /* metres: the least a bike lane is wide to get an island, how far the island stays from a corner, a piece of it */
/** The boulevards with one lane for cars each way and a protected bike lane on each side. */
export class Diet {
  constructor(S) { this.s = S; this.on = false; this.was = new Map(); this.edges = []; for (let e = 0; e < S.n; e++) if (S.rank[e] >= 1 && S.rank[e] <= 3 && BOULEVARD.test(S.names[S.name[e] - 1] || '')) this.edges.push(e); }
  /** Narrows the boulevards, or gives them their lanes back. Cars take the lanes as they find them. */
  set(on) {
    const S = this.s; if (!!on === this.on) return; this.on = !!on;
    for (const e of this.edges) { const i = e * 4, B = S.bike;
      if (!on) { const w = this.was.get(e); if (w) { S.lanes[e] = w[0]; B[i] = w[1]; B[i + 1] = w[2]; B[i + 2] = w[3]; B[i + 3] = w[4]; } continue; }
      if (!this.was.has(e)) this.was.set(e, [S.lanes[e], B[i], B[i + 1], B[i + 2], B[i + 3]]); const W = S.w[e];
      if (S.one[e]) { const room = W - 3.6; if (room < 1.5) continue; S.lanes[e] = 1; B[i] = 0; B[i + 1] = Math.round(Math.min(3.6, room) * 10); B[i + 2] = 0; B[i + 3] = 1; }
      else { const room = (W - 6.8) / 2; if (room < 1.5) continue; S.lanes[e] = 2; B[i] = B[i + 1] = Math.round(Math.min(3.6, room) * 10); B[i + 2] = 2; B[i + 3] = 1; } }
  }
  /** The islands, their planters and posts, and the green lanes. Call it while the boulevards are narrowed. */
  build() {
    const S = this.s, G = new THREE.Group(); G.name = 'diet'; const C = cellsOf(), o = {}, q = {}; let m = 0;
    const col = (g, hex) => { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; };
    for (let e = 0; e < S.n; e++) {
      if (S.up[e] || S.len[e] < 2 * END + 8 || S.rank[e] > 4) continue; const [a, b] = S.span(e), w = S.w[e] / 2;
      for (const [edge, out] of [[a, -w], [b, w]]) { if (Math.abs(out - edge) < LANE) continue; const sg = Math.sign(out), c = edge + sg * .32; m += S.len[e] - 2 * END;
        for (let s = END, k = 0; s < S.len[e] - END - .5; s += STEP, k++) { const t = Math.min(STEP, S.len[e] - END - s); S.at(e, s, o); S.at(e, s + t, q); const x0 = o.x - o.dz * c, z0 = o.z + o.dx * c, x1 = q.x - q.dz * c, z1 = q.z + q.dx * c, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, L = Math.hypot(x1 - x0, z1 - z0), K = C.at(mx, mz), y = land(mx, mz), yaw = -Math.atan2(z1 - z0, x1 - x0);
          K.a.push(col(new THREE.BoxGeometry(L + .02, .17, .6).rotateY(yaw).translate(mx, y + .085, mz), 0xb9b6ad));
          if (k % 3 === 1 && t > 3) { K.a.push(col(new THREE.BoxGeometry(1.9, .46, .5).rotateY(yaw).translate(mx, y + .4, mz), 0x5d6166), col(new THREE.BoxGeometry(1.78, .06, .38).rotateY(yaw).translate(mx, y + .62, mz), 0x3a2c22)); for (const d of [-.55, 0, .55]) K.a.push(col(new THREE.IcosahedronGeometry(.3, 0).translate(d, 0, 0).rotateY(yaw).translate(mx, y + .82, mz), d ? 0x3f8a3c : 0x58a646)); }
          else K.a.push(col(new THREE.CylinderGeometry(.05, .06, .85, 6).translate(mx, y + .59, mz), 0xf2f2ee), col(new THREE.CylinderGeometry(.055, .055, .12, 6).translate(mx, y + .8, mz), 0xd9482b));
          /* the lane: green from the island to the kerb of the street */ const i0 = K.P.length / 3, c0 = edge + sg * .66, c1 = out - sg * .15; for (const [p, cc] of [[o, c0], [o, c1], [q, c0], [q, c1]]) { const x = p.x - p.dz * cc, z = p.z + p.dx * cc; K.P.push(x, land(x, z) + .03, z); } K.I.push(i0, i0 + 1, i0 + 2, i0 + 2, i0 + 1, i0 + 3); } }
    }
    const solid = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85, flatShading: true }), green = new THREE.MeshStandardMaterial({ color: 0x3f8f5a, roughness: .95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide });
    for (const K of C.m.values()) { if (K.a.length) { const k = new THREE.Mesh(mergeGeometries(K.a), solid); k.castShadow = k.receiveShadow = true; G.add(k); } flat(K, green, G); }
    this.metres = Math.round(m); return G;
  }
}
