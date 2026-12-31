// What if: the boulevards with one lane for cars each way and a bike lane behind a kerb on each side.
// The lanes themselves are in the map (next/tools/calm.py narrows Jeanne-d'Arc Boulevard and Orléans Boulevard to one lane each way
// and gives the rest to bikes). Drawn here: the kerb between the cars and each bike lane, with a post every 10 m, and a green
// surface on the lane. All of it is invented, a picture of what such a street could look like, not a plan.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { land } from './land.js';

const WIDE = 2.4, END = 13, STEP = 4, CELL = 256; /* metres: the least a lane is wide to get a kerb, how far the kerb stays from a corner, a piece of it, a group of pieces */

export function calmKerbs(S) {
  const G = new THREE.Group(); G.name = 'calm'; const cells = new Map(), into = (x, z) => { const k = Math.floor(x / CELL) * 9973 + Math.floor(z / CELL); let c = cells.get(k); if (!c) cells.set(k, c = { kerb: [], post: [], P: [], I: [] }); return c; }, o = {}, q = {};
  let m = 0;
  for (let e = 0; e < S.n; e++) {
    if (S.up[e] || S.len[e] < 2 * END + 8) continue; const [a, b] = S.span(e), w = S.w[e] / 2;
    for (const [edge, out] of [[a, -w], [b, w]]) { if (Math.abs(out - edge) < WIDE) continue; const sg = Math.sign(out), c = edge + sg * .28; m += S.len[e] - 2 * END;
      for (let s = END, k = 0; s < S.len[e] - END - .5; s += STEP, k++) { const t = Math.min(STEP, S.len[e] - END - s); S.at(e, s, o); S.at(e, s + t, q); const x0 = o.x - o.dz * c, z0 = o.z + o.dx * c, x1 = q.x - q.dz * c, z1 = q.z + q.dx * c, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, L = Math.hypot(x1 - x0, z1 - z0), C = into(mx, mz), y = land(mx, mz);
        C.kerb.push(new THREE.BoxGeometry(L + .02, .15, .42).rotateY(-Math.atan2(z1 - z0, x1 - x0)).translate(mx, y + .075, mz)); if (k % 3 === 1) C.post.push(new THREE.CylinderGeometry(.045, .055, .8, 6).translate(mx, y + .55, mz));
        /* the lane: green from the kerb to the edge of the street */ const i0 = C.P.length / 3, c0 = edge + sg * .5, c1 = out - sg * .15; for (const [p, cc] of [[o, c0], [o, c1], [q, c0], [q, c1]]) { const x = p.x - p.dz * cc, z = p.z + p.dx * cc; C.P.push(x, land(x, z) + .03, z); } C.I.push(i0, i0 + 1, i0 + 2, i0 + 2, i0 + 1, i0 + 3); } }
  }
  const stone = new THREE.MeshStandardMaterial({ color: 0xb9b6ad, roughness: .9 }), post = new THREE.MeshStandardMaterial({ color: 0xf2f2ee, roughness: .6 }), green = new THREE.MeshStandardMaterial({ color: 0x3f8f5a, roughness: .95, transparent: true, opacity: .55, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide, depthWrite: false });
  for (const C of cells.values()) { if (C.kerb.length) { const k = new THREE.Mesh(mergeGeometries(C.kerb), stone); k.castShadow = k.receiveShadow = true; G.add(k); } if (C.post.length) G.add(new THREE.Mesh(mergeGeometries(C.post), post)); if (C.I.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(C.P, 3)); g.setIndex(C.I); g.computeVertexNormals(); const l = new THREE.Mesh(g, green); l.receiveShadow = true; G.add(l); } }
  G.userData.metres = Math.round(m); return G;
}
