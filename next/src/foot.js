// Off the bike: walking, asking people where they are going, and going into places.
// What is real here: where the places are and what they are (the address book), and how far apart they are. Everything else is
// invented and says so on screen: nobody knows where the people of Convent Glen walk, so each passer-by is given a home near by and a
// trip between it and a place of the address book: the nearest of its kind to that home (15 in 100 prefer the second nearest), never
// longer than a 15 minute walk (1,200 m at 80 m a minute, streets taken to be a quarter
// longer than the straight line, as in the village test of src/amenity.js). The rooms are in src/rooms.js.
import { clamp, damp, hash, angleTo } from './data.js';
import { land, level } from './land.js';
import { levelAt } from './deck.js';
import { streetAt } from './kit.js';
import { LOOK } from './light/finish.js';
import { tr, metres } from './lang.js';
import { title, kindName, CATS } from './amenity.js';
import { roomOf, build } from './rooms.js';

const PREFER = .15, WALK = 80, LONGEST = 1200, BEND = 1.25, REACH = LONGEST / BEND, DEEP = -66, TALK = 1.52 /* 5 feet */, ENTER = 4.57 /* 15 feet */; // the room lies far under the street
const mins = m => Math.max(1, Math.round(m / WALK));
const el = (t, c, p, h) => { const e = document.createElement(t); if (c) e.className = c; if (h !== undefined) e.innerHTML = h; p?.append(e); return e; };
const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);

export class Foot {
  constructor(o) {
    Object.assign(this, o); const B = this.B = this.bike; B.foot = this; this.v = 0; this.ph = 0; this.room = null; this.park = null; this.busy = false;
    this.veil = el('div', '', document.body); this.veil.style.cssText = 'position:fixed;inset:0;background:#111;opacity:0;pointer-events:none;transition:opacity .22s;z-index:4';
    this.box = el('div', 'talk off', document.getElementById('ui')); this.box.setAttribute('role', 'status');
  }
  get on() { return !!this.B.afoot; }
  get people() { return this.traffic.people; }
  /** The passer-by one faces, close enough to speak to. */
  facing() { const B = this.B, p = B.pos, a = B.camYaw + B.look, fx = Math.sin(a), fz = -Math.cos(a); let best = null, bd = TALK; for (const q of this.people.p || []) { if (q.gone || q.ice || !q.indoors !== !this.room) continue; const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz); if (d < bd && (d < .35 || (dx * fx + dz * fz) / d > .7)) { bd = d; best = q; } /* within 5 feet and in front (Rob, 1 January 2027) */ } return best; }
  /** The place one stands in front of: the outline of its building (places.txt) is met within 15 feet straight ahead (Rob, 1 January 2027). */
door() { const B = this.B, p = B.pos, a = B.camYaw + B.look, fx = Math.sin(a), fz = -Math.cos(a);
    /* how far straight ahead the outline r is met, or Infinity */ const ahead = r => { let m = Infinity; for (let i = 0, n = r.length; i < n; i += 2) { const ax = r[i] - p.x, az = r[i + 1] - p.z, dx = r[(i + 2) % n] - r[i], dz = r[(i + 3) % n] - r[i + 1], den = fx * dz - fz * dx; if (Math.abs(den) < 1e-9) continue; const t = (ax * dz - az * dx) / den, u = (ax * fz - az * fx) / den; if (t >= 0 && u >= 0 && u <= 1 && t < m) m = t; } return m; };
    let best = null, bt = ENTER, bd = 1e9; for (const q of this.amen()?.places || []) { if (!roomOf(q)) continue; const dc = Math.hypot(q.x - p.x, q.z - p.z); let t; if (q.ring?.length > 5) { if (dc > 170) continue; t = ahead(q.ring); } else t = dc < ENTER && ((q.x - p.x) * fx + (q.z - p.z) * fz) / (dc || 1) > .7 ? dc : Infinity; /* a place added by hand has no outline: one faces the place itself */ if (t > ENTER) continue; const hx = p.x + fx * t, hz = p.z + fz * t, d = Math.min(Math.hypot(q.x - hx, q.z - hz), Math.hypot(q.sx - hx, q.sz - hz)); if (t < bt - .3 || Math.abs(t - bt) <= .3 && d < bd) { bt = Math.min(bt, t); bd = d; best = q; } /* several places in one building: the one nearest to the spot of wall one looks at */ } return best; }
  /** What E (or a tap on the line at the foot of the screen) would do now: { text, go } or null. */
  offer() {
    const B = this.B; if (this.busy || B.skates) return null;
    if (this.room) { const w = this.facing(); return w ? { text: tr('Ask this person', 'Parler à cette personne'), go: () => this.ask(w) } : { text: tr('Go back outside', 'Ressortir'), go: () => this.leave() }; }
    if (!this.on) return Math.abs(B.v) < 1.2 && !(B.air > 0) ? { text: tr('Get off the bike', 'Descendre du vélo'), go: () => this.start() } : null;
    const who = this.facing(); if (who) return { text: tr('Ask where they are going', 'Demander où va cette personne'), go: () => this.ask(who) };
    const d = this.door(); if (d) return { text: tr(`Go into ${title(d)}`, `Entrer : ${title(d)}`), go: () => this.enter(d) };
    const far = Math.hypot(B.pos.x - this.park.x, B.pos.z - this.park.z) > 3.5; return { text: far ? tr('Bring the bike here and get on', 'Faire venir le vélo et monter') : tr('Get on the bike', 'Remonter sur le vélo'), go: () => this.end(!far) };
  }
  act() { this.offer()?.go(); }

  // ---------- on and off the bike
  start() {
    const B = this.B, p = B.pos; if (this.on) return; B.v = 0; B.steer = B.lean = 0; B.pose(.016); this.park = { x: p.x, z: p.z, yaw: B.yaw, up: p.up || 0 }; B.rider(false); B.afoot = true; this.v = 0;
    const q = { x: p.x + Math.cos(B.yaw) * .9, z: p.z + Math.sin(B.yaw) * .9, up: p.up }; level(p.up); if (!B.s.resolve(q, .3)) { p.x = q.x; p.z = q.z; } level(0); // a step to the right, towards the kerb
    this.ui.toast(tr('On foot', 'À pied'), this.touchy() ? tr('Hold to walk, slide to turn. Walk up to a person or a shop sign.', 'Touchez pour marcher, glissez pour tourner. Approchez une personne ou une enseigne.') : tr('W to walk, A D to turn, S to step back, drag to look. Walk up to a person or a shop sign.', 'W pour marcher, A D pour tourner, S pour reculer, glissez pour regarder. Approchez une personne ou une enseigne.'), '', 8000);
  }
  /** Back on the bike: where it was left (near), or it is brought to where one stands. quiet: called by Bike.place, which then sets the place itself. */
  end(near, quiet) {
    const B = this.B; if (!this.on) return; if (this.room) this.out(); this.hush(); B.afoot = false; B.rider(true); B.v = 0; if (quiet) return;
    if (near) B.place(this.park.x, this.park.z, this.park.yaw, this.park.up); else B.place(B.pos.x, B.pos.z, B.yaw, B.pos.up || 0); B.pose(.016);
  }
  touchy() { return document.getElementById('ui').classList.contains('touch'); }

  /** One step of walking: called by Bike.update while on foot. */
  update(dt, I) {
    const B = this.B, p = B.pos; B.yaw += I.steer * 2.1 * dt; const want = this.busy ? 0 : ((I.go ? 1 : 0) - (I.brake ? .6 : 0)) * (I.sprint ? 3.1 : 1.45); this.v = damp(this.v, want, 9, dt); B.v = this.v; B.effort = B.stand = 0;
    const x0 = p.x, z0 = p.z; p.x += Math.sin(B.yaw) * this.v * dt; p.z -= Math.cos(B.yaw) * this.v * dt;
    if (this.room) { this.room.keep(p); B.y = 0; } else { level(p.up); B.s.resolve(p, .32); B.s.bumpPosts(p, .25); p.up = levelAt(p.x, p.z, p.up); B.y = damp(B.y, B.s.height(p.x, p.z, p.up), 14, dt); level(0); streetAt(dt, p.x, p.z, B.s); }
    const m = Math.hypot(p.x - x0, p.z - z0); this.ph += m * 2.1; B.dist += m;
    if (this.who) { const w = this.who; if (w.gone || Math.hypot(w.x - p.x, w.z - p.z) > 6) this.hush(); /* it stays until it is closed, or one walks away */ else { w.heed = this.people.t - 1; w.stop = this.people.t + 1; } }
  }
  camera(cam, dt, I) {
    const B = this.B, p = B.pos; B.camYaw += angleTo(B.camYaw, B.yaw) * (1 - Math.exp(-dt * 12)); if (!I.looking) { B.look = damp(B.look, I.back ? 2.75 : 0, I.back ? 9 : 2.2, dt); B.camPitch = damp(B.camPitch, 0, 1.6, dt); }
    LOOK.near = 1; const bob = Math.sin(this.ph * 2) * .022 * clamp(Math.abs(this.v), 0, 1), y = this.room ? this.room.y : land(p.x, p.z, p.up) + B.y; cam.position.set(p.x, y + 1.62 + bob, p.z); cam.rotation.set(B.camPitch - .04, -B.camYaw - B.look, 0, 'YXZ'); const f = cam.aspect < .8 ? 76 : 66; if (cam.fov !== f) cam.fov = f; cam.updateProjectionMatrix();
  }

  // ---------- going in and out
  cut(f) { if (this.busy) return; this.busy = true; this.veil.style.opacity = 1; setTimeout(() => { try { f(); } finally { this.veil.style.opacity = 0; setTimeout(() => { this.busy = false; }, 240); } }, 240); }
  enter(d) {
    this.hush(); this.cut(() => { const B = this.B, p = B.pos; this.outside = { x: p.x, z: p.z, yaw: B.yaw, up: p.up || 0, y: B.y }; const sub = d.name ? kindName(d.kind) : tr(CATS[d.cat][0], CATS[d.cat][1]); const R = this.room = build(d, title(d), sub, [p.x, p.z - 30], DEEP); this.scene.add(R.group); this.guests = R.who.map(w => { const g = this.people.indoors?.(w.x, w.z, w.yaw, DEEP + w.up, w.seat); if (g) { g.role = w.role; g.place = d; } return g; }).filter(Boolean); p.x = R.start[0]; p.z = R.start[1]; p.up = 0; B.yaw = B.camYaw = 0; B.look = B.camPitch = 0; this.v = 0;
      this.ui.toast(title(d), tr('An invented interior: the map knows what this place is, not what it looks like inside.', 'Un intérieur inventé : la carte sait ce qu’est ce lieu, pas à quoi il ressemble à l’intérieur.'), '', 7000); });
  }
  out() { const B = this.B, o = this.outside; if (!this.room) return; for (const g of this.guests || []) g.gone = 1; this.guests = []; this.room.dispose(); this.room = null; B.pos.x = o.x; B.pos.z = o.z; B.pos.up = o.up; B.yaw = B.camYaw = o.yaw + Math.PI; B.look = B.camPitch = 0; B.y = o.y; this.v = 0; }
  leave() { this.cut(() => this.out()); }

  // ---------- asking people
  /** The trip of a passer-by: made up once from who they are and where they walk, and the same every time one asks. */
  trip(q) {
    if (q.trip) return q.trip; const P = (this.amen()?.places || []).filter(o => o.kind !== 'bus'), fx = Math.sin(q.yaw), fz = -Math.cos(q.yaw), n = q.n || 1, wait = q.spot?.how === 'bus';
    const kinds = new Map(); for (const o of P) { let L = kinds.get(o.kind); if (!L) kinds.set(o.kind, L = []); L.push(o); }
    const h = 70 + hash(n, 44) * 330, lat = (hash(n, 46) - .5) * 120, pick = (L, k) => L.length ? L[Math.floor(hash(n, k) * L.length)] : null;
    /** Where this person would go from a home at (hx, hz): for every kind of place the one nearest to that home, and now and then (PREFER) the second nearest, which they like better. side: 1 for places ahead of them, -1 for places behind. */
    const errands = (hx, hz, side) => { const out = []; let i = 0; for (const [, L] of kinds) { i++; const S = L.map(o => [Math.hypot(o.x - hx, o.z - hz), o]).sort((a, b) => a[0] - b[0]), second = S.length > 1 && hash(n, 70 + i) < PREFER, o = S[second ? 1 : 0][1], dx = o.x - q.x, dz = o.z - q.z, d = Math.hypot(dx, dz); if (d > 25 && d < 700 && (dx * fx + dz * fz) / d * side > .1 && d + h <= REACH) out.push({ o, d, best: !second }); } return out; };
    const out = errands(q.x - fx * h + fz * lat, q.z - fz * h - fx * lat, 1), back = errands(q.x + fx * h + fz * lat, q.z + fz * h - fx * lat, -1), home = { home: 1, d: h };
    let to = null, from = null;
    if (wait) { to = { bus: 1, d: 0 }; from = home; }
    else if (back.length && (hash(n, 40) < .3 || !out.length)) { from = pick(back, 42); to = home; } // on the way home
    else if (out.length) { to = pick(out, 43); from = home; }
    if (!to) return q.trip = { stroll: Math.round((400 + hash(n, 45) * 700) / 10) * 10 }; const go = to.d * BEND, done = from.d * BEND; return q.trip = { to, from, go, done, all: Math.min(LONGEST, go + done) };
  }
  ask(q) {
    const T = q.indoors ? {} : this.trip(q), name = c => c.home ? tr('Home', 'La maison') : c.bus ? tr('The bus stop, right here', 'L’arrêt d’autobus, ici même') : `${esc(title(c.o))}${c.o.name ? ` <i>(${esc(kindName(c.o.kind))})</i>` : ''}${c.o.street ? tr(`, on ${esc(c.o.street)}`, `, ${esc(c.o.street)}`) : ''}`, far = m => `${metres(m)}, ${tr('about', 'environ')} ${mins(m)} min ${tr('on foot', 'à pied')}`, why = c => c.o ? `<br><span class="why">${c.best ? tr(`The nearest ${esc(kindName(c.o.kind)).toLowerCase()} to their home`, `Le plus près de chez cette personne (${esc(kindName(c.o.kind)).toLowerCase()})`) : tr(`Not the nearest ${esc(kindName(c.o.kind)).toLowerCase()} to their home: they like this one better`, `Pas le plus près de chez cette personne (${esc(kindName(c.o.kind)).toLowerCase()}) : c’est son préféré`)}</span>` : '';
    let h = `<b>${q.indoors ? tr('You asked someone here', 'Vous avez demandé à quelqu’un ici') : tr('You asked a passer-by', 'Vous avez demandé à une personne')}</b>`;
    if (q.indoors) { const m = Math.round((90 + hash(q.n || 1, 61) * (LONGEST - 110)) / 10) * 10, w = esc(title(q.place)), say = q.role === 'staff' ? tr(`“I work here at ${w}.”`, `« Je travaille ici : ${w}. »`) : q.role === 'speaker' ? tr('“I’m speaking here tonight.”', '« Je prends la parole ici ce soir. »') : tr(`“I came to ${w}.”`, `« Je suis venu ici : ${w}. »`);
      const near = hash(q.n || 1, 62) >= PREFER ? tr(' “It’s the closest one to my home.”', ' « C’est le plus près de chez moi. »') : tr(' “There is one closer to my home, but I like this one better.”', ' « Il y en a un plus près de chez moi, mais je préfère celui-ci. »'); h += `<p>${say}${q.role === 'guest' ? near : ''}</p><dl><dt>${tr('Came from', 'Vient de')}</dt><dd>${tr('Home', 'La maison')}<br><span>${far(m)}</span></dd><dt>${tr('Going back', 'Retour')}</dt><dd><span>${tr('the same way', 'par le même chemin')}: ${far(m)}</span></dd></dl>`; }
    else if (T.stroll) h += `<p>${tr(`“Just out for a walk around the block: ${far(T.stroll)}. Nothing I need is close enough to walk to from here.”`, `« Je fais juste le tour du pâté de maisons : ${far(T.stroll)}. Rien de ce qu’il me faut n’est assez près pour y aller à pied. »`)}</p>`;
    else { const sit = q.mode === 'sit' ? tr('“Just resting a minute.” ', '« Je me repose une minute. » ') : T.to.bus ? tr('“I’m waiting for the bus.” ', '« J’attends l’autobus. » ') : '';
      h += `<p>${sit}</p><dl><dt>${tr('Going to', 'Va à')}</dt><dd>${name(T.to)}${T.to.bus ? '' : `<br><span>${far(T.go)} ${tr('from here', 'd’ici')}</span>`}${why(T.to)}</dd><dt>${tr('Coming from', 'Vient de')}</dt><dd>${name(T.from)}<br><span>${metres(T.done)} ${tr('back', 'derrière')}</span>${why(T.from)}</dd><dt>${tr('Whole trip', 'Trajet entier')}</dt><dd><span>${far(T.all)}</span></dd></dl>`; }
    h += `<em>${tr('Invented: the places and distances are from the map, the trip is made up. People go to the nearest place of its kind, and every trip is a walk of 15 minutes or less.', 'Inventé : les lieux et les distances viennent de la carte, le trajet est imaginé. Les gens vont au lieu le plus près de chaque type, et chaque trajet est une marche de 15 minutes ou moins.')}</em>`;
    if (this.who && this.who !== q) this.release(); this.who = q; if (q.sp0 === undefined && q.mode !== 'cross' && !q.indoors) { q.sp0 = q.sp; q.sp = 0; } this.box.innerHTML = h; this.box.classList.remove('off'); const x = el('button', 'x', this.box, tr('Close', 'Fermer') + ' ✕'); x.onclick = e => { e.stopPropagation(); this.hush(); };
    if (!q.indoors && !T.stroll && !T.to.home && !T.to.bus && this.amen()) { const b = el('button', '', this.box, tr('Guide me there', 'Guidez-moi')); b.onclick = e => { e.stopPropagation(); this.amen().guide(T.to.o); this.hush(); }; }
  }
  release() { const w = this.who; if (w && w.sp0 !== undefined) { w.sp = w.sp0; delete w.sp0; } this.who = null; }
  hush() { this.release(); this.box.classList.add('off'); }
}
