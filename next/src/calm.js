// What if: calmer streets, each with its own switch on the menu's Streets page (next/src/amenity.js).
// Where they go comes from next/tools/calm.py (calm.txt beside each map): crosswalks at every corner, a sidewalk along every street
// side that has none, and more trees. The boulevards are narrowed in next/src/boulevard.js.
// All of it is invented, a picture of what such streets could look like, not a plan of the City's. The map below stays as it is.
import { gentle } from './gentle.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { land } from './land.js';
import { mapFetch } from './density.js';
import { plow } from './plow.js';
import { clear } from './clear.js';

export const calm = { cross: [], walks: [], trees: [] };
export async function loadCalm() { try { const d = await (await mapFetch('calm.txt')).json(); calm.cross = d.cross || []; calm.walks = d.walks || []; calm.trees = d.trees || []; } catch { /* then the streets are as they are */ } try { clear.load((await (await mapFetch('places.txt')).json()).paths); } catch { /* then nothing is moved aside */ } }

/* How many of the extra trees stand: 0, a half, or all. They are planted once, so a change loads the ride afresh. */
const KEY = 'pedal-ottawa-trees'; export const TREES = [0, .5, 1]; let kept = gentle ? .5 : 1; /* half of them on a phone unless its rider chose otherwise: trees are the largest share of what is drawn */ try { const v = JSON.parse(localStorage.getItem(KEY)); if (TREES.includes(v)) kept = v; } catch { /* the usual number */ }
export const trees = { share: kept, loaded: kept, keep() { try { localStorage.setItem(KEY, JSON.stringify(this.share)); } catch { /* until the page closes */ } } };
const lot = i => { const v = Math.sin(i * 127.1 + 31.7) * 43758.5453; return v - Math.floor(v); };
/** The extra trees of this load, as next/src/treelist.js gives the mapped ones. */
export function extraTrees() { const T = calm.trees, out = []; for (let i = 0, k = 0; i + 5 < T.length; i += 6, k++) if (lot(k) < trees.loaded) out.push({ x: T[i], z: T[i + 1], tall: T[i + 2], crown: T[i + 3], shape: T[i + 4], year: T[i + 5] }); return out; }

const CELL = 256; export const cellsOf = () => { const m = new Map(); return { m, at(x, z) { const k = Math.floor(x / CELL) * 9973 + Math.floor(z / CELL); let c = m.get(k); if (!c) m.set(k, c = { P: [], I: [], a: [], b: [], c: [], d: [] }); return c; } }; };
const flat = (c, mat, G) => { if (!c.I.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(c.P, 3)); g.setIndex(c.I); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; G.add(m); };

/** The added sidewalks: concrete laid over the grass beside the kerb. */
export function sidewalks() {
  const G = new THREE.Group(); G.name = 'sidewalks'; const C = cellsOf();
  for (const [ring, ...holes] of calm.walks) { const v = r => { const o = []; for (let i = 0; i + 1 < r.length; i += 2) o.push(new THREE.Vector2(r[i], r[i + 1])); return o; }, out = v(ring), H = holes.map(v); if (out.length < 3) continue; let tri; try { tri = THREE.ShapeUtils.triangulateShape(out, H); } catch { continue; }
    const all = out.concat(...H), c = C.at(all[0].x, all[0].y), o = c.P.length / 3; for (const p of all) c.P.push(p.x, land(p.x, p.y) + .045, p.y); for (const t of tri) c.I.push(o + t[0], o + t[2], o + t[1]); }
  const mat = new THREE.MeshStandardMaterial({ color: 0xc9c6bc, roughness: .95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide }); plow.add(mat); for (const c of C.m.values()) flat(c, mat, G); return G;
}
