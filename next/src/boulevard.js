// What if: Jeanne-d'Arc Boulevard and Orléans Boulevard as a Dutch main street. One lane for cars each way with a planted strip
// down the middle, a red bike lane on each side (the same width everywhere, one way on each side) behind a raised island that only
// stops where a street joins on that side, buses that pull out of the flow into a pocket with the bike lane led round behind the
// platform, and a compact roundabout where a boulevard meets a collector or another main road: an island in the middle with a
// brick apron for lorries, one lane round it, a bike ring of its own outside a planted verge, and on every arm a slightly raised
// zebra crossing with a refuge in the middle. Cars are led round the island (traffic.js asks S.round), buses into the pocket
// (S.pocket), and the traffic lights at those corners stop counting. All of it is invented: a picture of what such a road could
// look like, after the Dutch design manuals' compact roundabout with a separate bike ring, and not a plan of the City's. It has
// one switch (Streets page, "Boulevards") and goes with the master switch; the map below stays as it is.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { land } from './land.js';
import { cellsOf } from './calm.js';
import { plow } from './plow.js';

const BOULEVARD = /Jeanne-d'Arc Boulevard|Orléans Boulevard/, COLLECTORS = new Set(['Voyageur Drive', 'Vineyard Drive', 'Fortune Drive']);
const BIKE = 2.2, ISLE = .6 /* where there is room: build() takes .35 on a narrow piece */, STEP = 4, RED = 0x7f352c, KERB = 0xb9b6ad, GRASS = 0x3a6e36, TAR = 0x3c3d40, PALE = 0xcfccc2, WHITE = 0xf1efe6;
/* The roundabout, metres from its middle: island, apron, lane for cars, verge, bike ring; where cars drive; how far its works reach along an arm. */
const R0 = 3.2, R1 = 4.8, R2 = 9, R3 = 11.3, R4 = 13.5, RC = 6.9, REACH = 25, ZEBRA = 16.6;
const smooth = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);

export class Diet {
  constructor(S, game) {
    this.s = S; this.game = game; this.on = false; this.was = new Map(); this.sped = new Map(); this.sig = new Map(); this.edges = []; this.is = new Uint8Array(S.n); const nm = e => S.names[S.name[e] - 1] || '';
    for (let e = 0; e < S.n; e++) if (S.rank[e] >= 1 && S.rank[e] <= 3 && BOULEVARD.test(nm(e))) { this.edges.push(e); this.is[e] = 1; }
    /* the corners: a roundabout where a collector, a main road or the other boulevard comes in; elsewhere the island only opens on the side of the street that joins */
    const nodes = new Map(), end = (e, v) => S.at(e, S.a[e] === v ? Math.min(6, S.len[e]) : Math.max(0, S.len[e] - 6)), pos = v => { const e = S.adj[v][0]; return S.at(e, S.a[e] === v ? 0 : S.len[e]); };
    for (const e of this.edges) for (const v of [S.a[e], S.b[e]]) if (!nodes.has(v)) { const p = pos(v), side = [], names = new Set(); let big = false, bad = false;
      for (const f of S.adj[v]) { if (S.up[f] || S.rank[f] === 0) bad = true; if (this.is[f]) { names.add(/Orl/.test(nm(f)) ? 1 : 2); continue; } if (S.rank[f] > 6) continue; side.push(f); if (nm(f) && (S.rank[f] <= 4 || COLLECTORS.has(nm(f)))) big = true; /* a slip road has no name and gets none */ }
      nodes.set(v, { v, x: p.x, z: p.z, side, both: names.size > 1, round: !bad && (big || names.size > 1) }); }
    this.nodes = nodes; this.rounds = [];
    for (const n of nodes.values()) if (n.round) { let r = this.rounds.find(r => Math.hypot(r.x - n.x, r.z - n.z) < 38); if (!r) this.rounds.push(r = { x: 0, z: 0, nodes: [] }); r.nodes.push(n); r.x = r.nodes.reduce((a, q) => a + q.x, 0) / r.nodes.length; r.z = r.nodes.reduce((a, q) => a + q.z, 0) / r.nodes.length; }
    { /* not one after another: where two would be closer than 130 m the larger corner keeps its roundabout */ const all = this.rounds.map(r => ({ r, k: r.nodes.length * 10 + (r.nodes.some(n => n.both) ? 100 : 0) })).sort((a, b) => b.k - a.k); this.rounds = []; for (const { r } of all) if (!this.rounds.some(q => Math.hypot(q.x - r.x, q.z - r.z) < 130)) this.rounds.push(r); }
    for (const r of this.rounds) { const inside = new Set(r.nodes.map(n => n.v)); r.arms = []; for (const n of r.nodes) for (const e of S.adj[n.v]) { if (S.rank[e] > 6 || inside.has(S.a[e]) && inside.has(S.b[e])) continue; const from = S.a[e] === n.v, L = S.len[e]; let s = 0; const o = {}; for (; s < L - .5; s += 1) { S.at(e, from ? s : L - s, o); if (Math.hypot(o.x - r.x, o.z - r.z) >= ZEBRA) break; } S.at(e, from ? s : L - s, o); const d = from ? 1 : -1; r.arms.push({ e, x: o.x, z: o.z, ux: o.dx * d, uz: o.dz * d, w: S.w[e], one: S.one[e], out: !!S.one[e] && from, b: this.is[e] }); }
      /* the two halves of a divided street are one arm */ const A = []; for (const m of r.arms) { const t = A.find(q => q.ux * m.ux + q.uz * m.uz > .85 && Math.hypot(q.x - m.x, q.z - m.z) < 26); if (!t) { A.push(m); continue; } const gap = Math.abs((m.x - t.x) * -t.uz + (m.z - t.z) * t.ux), ux = t.ux + m.ux, uz = t.uz + m.uz, l = Math.hypot(ux, uz) || 1; Object.assign(t, { x: (t.x + m.x) / 2, z: (t.z + m.z) / 2, ux: ux / l, uz: uz / l, w: gap + (t.w + m.w) / 2, one: 0, out: false, b: t.b || m.b }); } r.arms = A; }
    /* a minor street that joins: which side of the boulevard piece it is on, at each of its ends */
    this.open = new Map(); for (const e of this.edges) { const o = [0, 0, 0, 0] /* at a: left, right; at b: left, right */; [S.a[e], S.b[e]].forEach((v, k) => { const n = nodes.get(v), h = S.at(e, k ? S.len[e] : 0, {}); for (const f of n.side) { const q = end(f, v), t = (q.x - n.x) * -h.dz + (q.z - n.z) * h.dx; o[k * 2 + (t > 0 ? 1 : 0)] = 1; } }); this.open.set(e, o); }
  }
  near(x, z, d = REACH) { for (const r of this.rounds) if (Math.hypot(r.x - x, r.z - z) < d) return r; return null; }
  /** Is this spot on the roadway of a boulevard? */
  onRoad(x, z) { const S = this.s; for (const i of S.grid.near(x, z, 14)) { const g = S.segs[i]; if (!this.is[g[0]]) continue; const dx = g[3] - g[1], dz = g[4] - g[2], L = dx * dx + dz * dz || 1e-6, t = Math.max(0, Math.min(1, ((x - g[1]) * dx + (z - g[2]) * dz) / L)); if (Math.hypot(x - g[1] - dx * t, z - g[2] - dz * t) < S.w[g[0]] / 2 - .5) return true; } return false; }
  /** Fewer crossings over the boulevards: those at a roundabout give way to its own, and of the others one stays every 220 m or so. */
  thin(list) { if (!this.on) return list; const kept = []; return list.filter(c => { if (this.near(c.x, c.z, 34)) return false; if (!this.onRoad(c.x, c.z)) return true; if (this.near(c.x, c.z, 130) || kept.some(k => Math.hypot(k.x - c.x, k.z - c.z) < 220)) return false; kept.push(c); return true; }); }
  /** Narrows the boulevards, or gives them their lanes back. Cars take the lanes as they find them. */
  set(on) {
    const S = this.s; if (!!on === this.on) return; this.on = !!on; const full = BIKE + ISLE, fit = room => room >= full ? Math.round(full * 10) : room >= 1.8 ? Math.round(room * 10) : 0; /* the lane and its island, or what a narrow piece has room for, so that the lane does not stop */
    for (const e of this.edges) { const i = e * 4, B = S.bike;
      if (!on) { const w = this.was.get(e); if (w) { S.lanes[e] = w[0]; B[i] = w[1]; B[i + 1] = w[2]; B[i + 2] = w[3]; B[i + 3] = w[4]; } continue; }
      if (!this.was.has(e)) this.was.set(e, [S.lanes[e], B[i], B[i + 1], B[i + 2], B[i + 3]]); const W = S.w[e];
      if (S.one[e]) { const l = fit(W - 3.2); if (!l) continue; S.lanes[e] = 1; B[i] = 0; B[i + 1] = l; B[i + 2] = 0; B[i + 3] = 1; }
      else { const l = fit((W - 6) / 2); if (!l) continue; S.lanes[e] = 2; B[i] = B[i + 1] = l; B[i + 2] = 2; B[i + 3] = 1; } }
    /* no lights where there is a roundabout now */
    if (on) { const o = {}; for (const [e, L] of S.sig) { const keep = L.filter(q => { S.at(e, q.s, o); return !this.near(o.x, o.z, 45); }); if (keep.length !== L.length) { this.sig.set(e, L); S.sig.set(e, keep); } } } else { for (const [e, L] of this.sig) S.sig.set(e, L); this.sig.clear(); }
    /* cars go round the island: o is where a car would be and which way it heads; it is moved to its right, out of the circle */
    S.round = on && this.rounds.length ? o => { for (const r of this.rounds) { const px = o.x - r.x, pz = o.z - r.z; if (px * px + pz * pz > 900) continue; const al = px * o.dx + pz * o.dz, side = px * -o.dz + pz * o.dx; if (Math.abs(al) >= 22 || side < -5) return; const t = 1 - (al / 22) * (al / 22), need = RC * t * t; if (side < need) { const k = need - side; o.x -= o.dz * k; o.z += o.dx * k; if (o.off !== undefined) o.off -= k; } return; } } : null;
    /* 40 km/h on the narrowed boulevards; the island of a roundabout is solid for whoever rides or walks; its old lights stay dark (props.js asks S.dark) */
    for (const e of this.edges) { if (on) { if (!this.sped.has(e)) this.sped.set(e, S.speed[e]); S.speed[e] = Math.min(S.speed[e] || 40, 40); } else if (this.sped.has(e)) S.speed[e] = this.sped.get(e); }
    if (!S.roundSolid) { S.roundSolid = 1; const prev = S.resolve, r0 = prev.bind(S), f = (p, r) => { const h = r0(p, r); if (!this.on || p.up) return h; for (const c of this.rounds) { const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), need = R0 + r; if (d < need && d > 1e-4) { p.x += dx / d * (need - d); p.z += dz / d * (need - d); return { hit: Math.max(h ? h.hit : 0, need - d), nx: dx / d, nz: dz / d }; } } return h; }; f.woonerf = prev.woonerf; S.resolve = f; }
    S.dark = on ? (x, z) => !!this.near(x, z, 45) : null;
    S.pocket = on ? e => this.bays?.has(e) ? 2.5 : 0 : null;
  }
  /** The bus stops on the boulevards, each with the piece of street it is on, how far along, and which side. */
  stops() {
    const S = this.s, out = [], D = this.game?.traffic?.buses?.data?.stops || [], o = {}; this.bays = new Set();
    for (const st of D) { const x = st[2], z = st[3]; let b = -1, bd = 16, bs = 0; for (const i of S.grid.near(x, z, 16)) { const e = S.segs[i][0]; if (!this.is[e] || S.up[e]) continue; const s = S.along(e, x, z); S.at(e, s, o); const d = Math.hypot(o.x - x, o.z - z); if (d < bd) { bd = d; b = e; bs = s; } }
      if (b < 0 || this.near(x, z, 62)) continue; S.at(b, bs, o); const sg = S.one[b] ? 1 : ((x - o.x) * -o.dz + (z - o.z) * o.dx > 0 ? 1 : -1); if (!S.bike[b * 4 + (sg > 0 ? 1 : 0)] || out.some(q => q.e === b && q.sg === sg && Math.abs(q.s - bs) < 70)) continue; out.push({ e: b, s: bs, sg }); this.bays.add(b); }
    return out;
  }
  /** Everything that is built: islands, lanes, the strip in the middle, bus pockets and roundabouts. Call it while the boulevards are narrowed. */
  build() {
    const S = this.s, G = new THREE.Group(); G.name = 'diet'; const C = cellsOf(), o = {}, q = {}; let m = 0;
    const col = (g, hex) => { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; };
    /* a slab with four corners on the ground (given round its edge), lifted, and thick if it stands up from the road */
    const slab = (P, lift, hex, thick = 0) => { let ar = 0; for (let i = 0; i < 4; i++) ar += P[i][0] * P[(i + 1) % 4][1] - P[(i + 1) % 4][0] * P[i][1]; if (ar < 0) P = [P[3], P[2], P[1], P[0]]; /* always the same way round, so that every top faces the sky and takes the light alike */ const v = P.map(([x, z]) => [x, land(x, z) + lift + thick, z]), a = []; const tri = (p, q2, r) => a.push(...p, ...q2, ...r); tri(v[0], v[2], v[1]); tri(v[0], v[3], v[2]); if (thick) for (let i = 0; i < 4; i++) { const p = v[i], n = v[(i + 1) % 4], pb = [p[0], p[1] - thick, p[2]], nb = [n[0], n[1] - thick, n[2]]; tri(p, n, nb); tri(p, nb, pb); } /* each face once: the material shows both sides */
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); g.computeVertexNormals(); const n = g.attributes.normal; for (let i = 0; i < 6 && i < n.count; i++) n.setXYZ(i, 0, 1, 0); C.at(P[0][0], P[0][1]).a.push(col(g, hex)); };
    const piece = (c0, c1, lift, hex, thick) => slab([[o.x - o.dz * c0, o.z + o.dx * c0], [o.x - o.dz * c1, o.z + o.dx * c1], [q.x - q.dz * c1, q.z + q.dx * c1], [q.x - q.dz * c0, q.z + q.dx * c0]], lift, hex, thick);
    const solid = (g, x, z, hex) => C.at(x, z).a.push(col(g, hex));
    const planter = (x, z, yaw) => { const y = land(x, z); solid(new THREE.BoxGeometry(1.9, .46, .5).rotateY(yaw).translate(x, y + .4, z), x, z, 0x5d6166); solid(new THREE.BoxGeometry(1.78, .06, .38).rotateY(yaw).translate(x, y + .62, z), x, z, 0x3a2c22); for (const d of [-.55, 0, .55]) solid(new THREE.IcosahedronGeometry(.3, 0).translate(d, 0, 0).rotateY(yaw).translate(x, y + .82, z), x, z, d ? 0x3f8a3c : 0x58a646); };
    const post = (x, z) => { const y = land(x, z); solid(new THREE.CylinderGeometry(.05, .06, .85, 6).translate(x, y + .59, z), x, z, 0xf2f2ee); solid(new THREE.CylinderGeometry(.055, .055, .12, 6).translate(x, y + .8, z), x, z, 0xd9482b); };
    const stops = this.stops(), bay = (e, sg, s) => { for (const b of stops) if (b.e === e && b.sg === sg) { const d = Math.abs(s - b.s); if (d < 27) return d; } return -1; };
    /* where one piece of boulevard runs on into the next and the two are not equally wide, the lane and its island lead over from one to the other along 18 m, instead of stepping sideways at the join */
    const piece2 = (c0, c1, d0, d1, lift, hex, thick) => slab([[o.x - o.dz * c0, o.z + o.dx * c0], [o.x - o.dz * c1, o.z + o.dx * c1], [q.x - q.dz * d1, q.z + q.dx * d1], [q.x - q.dz * d0, q.z + q.dx * d0]], lift, hex, thick);
    const joint = (e, k) => { const v = k ? S.b[e] : S.a[e], h = S.at(e, k ? S.len[e] : 0, {}), [a, b] = S.span(e), w = S.w[e] / 2, res = [null, null]; /* for each side: where the lane of the next piece lies at the join, measured across this piece (whichever lane of whichever piece ends nearest, so also where the boulevard splits in two) */
      [[a, -w], [b, w]].forEach(([edge, out], sd) => { if (Math.abs(out - edge) < 1.5) return; const px = h.x - h.dz * out, pz = h.z + h.dx * out; let bd = 7; for (const f of S.adj[v]) { if (f === e || !this.is[f] || S.up[f]) continue; const g = S.at(f, S.a[f] === v ? 0 : S.len[f], {}), [fa, fb] = S.span(f), fw = S.w[f] / 2; for (const [fe, fo] of [[fa, -fw], [fb, fw]]) { if (Math.abs(fo - fe) < 1.5) continue; const x = g.x - g.dz * fo, z = g.z + g.dx * fo, d = Math.hypot(x - px, z - pz); if (d >= bd) continue; bd = d; const ix = g.x - g.dz * fe, iz = g.z + g.dx * fe; res[sd] = [edge + (ix - (h.x - h.dz * edge)) * -h.dz + (iz - (h.z + h.dx * edge)) * h.dx, out + (x - px) * -h.dz + (z - pz) * h.dx]; } } }); return res; };
    for (const e of this.edges) {
      if (S.up[e]) continue; const [a, b] = S.span(e), w = S.w[e] / 2, L = S.len[e], open = this.open.get(e), n = Math.max(1, Math.round(L / STEP)), t = L / n, JA = joint(e, 0), JB = joint(e, 1), TT = Math.min(18, L / 2), lead = (own, ja, jb, s) => own + (ja == null ? 0 : (ja - own) * .5 * smooth(1 - s / TT)) + (jb == null ? 0 : (jb - own) * .5 * smooth(1 - (L - s) / TT));
      for (let k = 0; k < n; k++) { const s = k * t; S.at(e, s, o); S.at(e, s + t, q); const mx = (o.x + q.x) / 2, mz = (o.z + q.z) / 2, yaw = -Math.atan2(q.z - o.z, q.x - o.x), R = this.near(mx, mz), far = R ? Math.hypot(R.x - mx, R.z - mz) : 99; if (far < R4 - 1) continue; /* at a roundabout the lane runs on to the bike ring, over the side of the zebra's table; the island stops before the zebra */
        for (const [edge, out, sd] of [[a, -w, 0], [b, w, 1]]) { if (Math.abs(out - edge) < 1.5) continue; const sg = Math.sign(out), ISLE = Math.abs(out - edge) >= 2.6 ? .6 : .35, ja = JA[sd], jb = JB[sd], e0 = lead(edge, ja && ja[0], jb && jb[0], s), e1 = lead(edge, ja && ja[0], jb && jb[0], s + t), o0 = lead(out, ja && ja[1], jb && jb[1], s), o1 = lead(out, ja && ja[1], jb && jb[1], s + t), gap = open[sd] && s < 9 || open[2 + sd] && s + t > L - 9, d = bay(e, sg, s + t / 2), c = (e0 + e1) / 2 + sg * ISLE / 2, x = mx - (q.z - o.z) / t * c, z = mz + (q.x - o.x) / t * c;
          if (d < 0 || R) { piece2(e0 + sg * ISLE, o0 - sg * .12, e1 + sg * ISLE, o1 - sg * .12, R ? .15 : .03, RED); m += t; if (!gap && far > ZEBRA + 3.5) { piece2(e0 + sg * .02, e0 + sg * ISLE, e1 + sg * .02, e1 + sg * ISLE, 0, KERB, .16); if (k % 6 === 2) planter(x, z, yaw); else if (k % 2) post(x, z); } }
          else { /* a bus pocket: the bus stands where the island and the lane were, and the lane goes round behind the platform */ const f = smooth((27 - d) / 9), g0 = smooth((27 - (d + t / 2)) / 9), g1 = smooth((27 - Math.max(0, d - t / 2)) / 9), before = s + t / 2 < stops.find(v => v.e === e && v.sg === sg && Math.abs(s + t / 2 - v.s) < 27).s, fa = before ? g0 : g1, fb = before ? g1 : g0, D = 4.3;
            const A = [o.x - o.dz * (out - sg * (BIKE + .1) + sg * D * fa), o.z + o.dx * (out - sg * (BIKE + .1) + sg * D * fa)], B2 = [o.x - o.dz * (out - sg * .12 + sg * D * fa), o.z + o.dx * (out - sg * .12 + sg * D * fa)], Cc = [q.x - q.dz * (out - sg * .12 + sg * D * fb), q.z + q.dx * (out - sg * .12 + sg * D * fb)], Dd = [q.x - q.dz * (out - sg * (BIKE + .1) + sg * D * fb), q.z + q.dx * (out - sg * (BIKE + .1) + sg * D * fb)]; slab([A, B2, Cc, Dd], .05, RED); m += t;
            if (f > .98) { piece(edge + sg * .05, edge + sg * .17, .035, WHITE); piece(out + sg * .1, out + sg * 1.9, 0, PALE, .17); if (d < t / 2 + .01) { const px = mx - (q.z - o.z) / t * (out + sg * 1.45), pz = mz + (q.x - o.x) / t * (out + sg * 1.45), y = land(px, pz) + .17; solid(new THREE.BoxGeometry(3.6, .08, 1.3).rotateY(yaw).translate(px, y + 2.3, pz), px, pz, 0x3a4044); solid(new THREE.BoxGeometry(3.6, 2.2, .05).translate(0, 0, sg > 0 ? .6 : -.6).rotateY(yaw).translate(px, y + 1.15, pz), px, pz, 0x9fc3cf); for (const i of [-1.7, 1.7]) solid(new THREE.BoxGeometry(.07, 2.3, .07).translate(i, 0, 0).rotateY(yaw).translate(px, y + 1.15, pz), px, pz, 0x3a4044); solid(new THREE.BoxGeometry(2.2, .08, .4).translate(0, 0, sg > 0 ? .3 : -.3).rotateY(yaw).translate(px, y + .48, pz), px, pz, 0x7a5a3a); } }
            else if (!gap && f < .5) piece(edge + sg * .02, edge + sg * ISLE, 0, KERB, .16); } }
        /* the strip down the middle of a street with cars both ways */ if (!R && !S.one[e] && b - a > 8.2 && !((open[0] || open[1]) && s < 11) && !((open[2] || open[3]) && s + t > L - 11)) { const h = Math.min(1.1, (b - a - 6.6) / 2), c = (a + b) / 2; piece(c - h, c + h, 0, KERB, .14); piece(c - h + .18, c + h - .18, .15, GRASS); } }
    }
    for (const r of this.rounds) this.roundabout(r, slab, solid);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .88, flatShading: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide }); plow.add(mat, true);
    for (const K of C.m.values()) if (K.a.length) { const k = new THREE.Mesh(mergeGeometries(K.a), mat); k.castShadow = k.receiveShadow = true; G.add(k); }
    this.metres = Math.round(m); return G;
  }
  /** One roundabout. Angles run from east (x) towards south (z). */
  roundabout(r, slab, solid) {
    const at = (rad, a) => [r.x + Math.cos(a) * rad, r.z + Math.sin(a) * rad], N = 56, da = Math.PI * 2 / N, arms = r.arms.map(m => ({ ...m, a: Math.atan2(m.z - r.z, m.x - r.x) })), off = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
    const ring = (r0, r1, lift, hex, thick, skip) => { for (let i = 0; i < N; i++) { const a = i * da, b = a + da; if (skip && skip((a + b) / 2)) continue; slab([at(r0, a), at(r1, a), at(r1, b), at(r0, b)], lift, hex, thick); } };
    const gapAt = rad => a => arms.some(m => off(a, m.a) < Math.asin(Math.min(1, (Math.min(m.w / 2, m.one ? 2.6 : 5.2) + .7) / rad))); /* the verge only opens for the lanes that are left, so a wide corner is narrowed */
    ring(R1, R4 + .5, .02, TAR, 0); ring(R3, R4, .045, RED, 0); ring(R2, R3 - .25, 0, GRASS, .16, gapAt(R2 + 1)); ring(R2 - .12, R2, .03, WHITE, 0, gapAt(R2)); ring(R0, R1, 0, 0x9a5a48, .07); ring(0, R0, 0, KERB, .3); ring(0, R0 - .25, .31, GRASS, 0);
    const y = land(r.x, r.z); solid(new THREE.CylinderGeometry(.16, .2, 2.6, 7).translate(r.x, y + 1.6, r.z), r.x, r.z, 0x5a4634); solid(new THREE.IcosahedronGeometry(1.9, 1).translate(r.x, y + 3.9, r.z), r.x, r.z, 0x3f8a3c); for (let i = 0; i < 5; i++) { const [x, z] = at(1.9, i * 1.257); solid(new THREE.IcosahedronGeometry(.5, 0).translate(x, y + .62, z), x, z, i % 2 ? 0x58a646 : 0x3f8a3c); }
    for (const m of arms) { const nx = -m.uz, nz = m.ux, P = (al, t) => [m.x + m.ux * al + nx * t, m.z + m.uz * al + nz * t], h = m.w / 2;
      /* the zebra on a low table, kerb to kerb */ slab([P(-1.9, -h), P(-1.9, h), P(1.9, h), P(1.9, -h)], .02, 0x55575a, .09); for (let t = -h + .35; t < h - .5; t += 1) slab([P(-1.5, t), P(-1.5, t + .5), P(1.5, t + .5), P(1.5, t)], .14, WHITE);
      if (!m.one && m.w >= 8) { const s = m.b ? .8 : .55; /* the refuge: an island before and after, level paving between for those who wait */ slab([P(2.3, -s), P(2.3, s), P(8.5, s * .3), P(8.5, -s * .3)], 0, KERB, .16); slab([P(2.6, -s + .2), P(2.6, s - .2), P(7, s * .3), P(7, -s * .3)], .165, GRASS); slab([P(-5.6, -s), P(-5.6, s), P(-3.2, s), P(-3.2, -s)], 0, KERB, .16); slab([P(-1.9, -s), P(-1.9, s), P(2.3, s), P(2.3, -s)], .16, PALE); slab([P(-3.2, -s), P(-3.2, s), P(-1.9, s), P(-1.9, -s)], .05, PALE); const [px, pz] = P(2.9, 0), py = land(px, pz); solid(new THREE.CylinderGeometry(.06, .07, 1.1, 6).translate(px, py + .7, pz), px, pz, 0xf2c230); }
      /* teeth: who comes in gives way, before the zebra and again before the bike ring */ if (!m.out) for (const al of [2.6, -2.3]) for (let t = m.one ? -h + .5 : -h + .5; t < (m.one ? h - .5 : -1); t += .9) slab([P(al, t), P(al, t + .6), P(al + .6, t + .3), P(al + .6, t + .3)], .04, WHITE); }
  }
}
