// What if: a share of the detached houses has made way for low-rise apartment buildings, some with shops on the ground floor.
// NOTHING of this is mapped: the buildings are invented by next/tools/infill.py, which says what it assumes, and each share is
// a map of its own (next/tools/density.sh writes data/d<share>/). 0 is the neighbourhood as it is.
// ?density=30&shops=15 in the address, or the menu, which keeps the choice in the browser and loads the ride afresh.
const KEY = 'pedal-ottawa-density', page = typeof location !== 'undefined', kept = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const asked = n => page ? new RegExp(`[?&]${n}[=:](\\d+)`).exec(location.search)?.[1] : undefined, k0 = page ? kept() : {}, V = 2, k = k0.v === V ? k0 : {}; /* a choice kept before the ride began at 20 % is let go once */
/** The share of the houses that is replaced, in steps of ten, and the share of the new buildings whose shops are open (0, 15 or 50; those on main streets count from 1). */
export const density = Math.max(0, Math.min(100, Math.round(+(asked('density') ?? k.density ?? 20) / 10) * 10)) || 0, shopShare = Math.max(0, Math.min(50, +(asked('shops') ?? k.shops ?? 50))) || 0;
/** Where a file of the map lies: map.z, far.z and the blocks differ with the share, everything else is the same. */
export const mapFile = f => `./data/${density ? `d${density}/` : ''}${f}`;
/** A published copy keeps the files of one share in one: data/d<share>.z (next/tools/bundle-density.mjs), a table of { name: [from, length] } and then the files. Where there is none, each file is fetched by itself. */
let bundle; const whole = () => bundle ??= !density ? Promise.resolve(null) : fetch(`./data/d${density}.z`).then(async r => { if (!r.ok) return null; const b = await r.arrayBuffer(); if (new TextDecoder().decode(new Uint8Array(b, 0, 4)) !== 'DNS1') return null; const n = new DataView(b).getUint32(4, true); return { b, at: 8 + n, files: JSON.parse(new TextDecoder().decode(new Uint8Array(b, 8, n))) }; }).catch(() => null);
/** Fetches a file of the map: a Response, as fetch gives it. */
export async function mapFetch(f, o) { const p = await whole(), q = p?.files[f]; return q ? new Response(new Uint8Array(p.b, p.at + q[0], q[1]), { headers: { 'content-length': String(q[1]) } }) : fetch(mapFile(f), o); }
/** The shops of one block without those the menu did not ask for. A new building says in 'hide' from which share its shops open: 100 + share. */
export function openShops(b) {
  const hide = b.get('hide'), all = b.get('shops'); let n = 0; for (let i = 0; i < all.length; i += 5) if (hide[all[i + 3]] >= 100 && hide[all[i + 3]] - 100 > shopShare) n++; if (!n) return b;
  const s = new all.constructor(all.length - n * 5); let k = 0; for (let i = 0; i < all.length; i += 5) if (!(hide[all[i + 3]] >= 100 && hide[all[i + 3]] - 100 > shopShare)) { s.set(all.subarray(i, i + 5), k); k += 5; }
  return { ...b, get: name => name === 'shops' ? s : b.get(name) };
}
/** What each share comes to (data/density.json, from next/tools/density.sh): [{ share, replaced, buildings, homesBefore, homesAfter, shopUnits }]. */
// A page can offer fewer shares than were built, where its host has no room for all the maps: <meta name="density-levels" content="10,20,30"> in index.html.
const only = page && typeof document !== 'undefined' ? document.querySelector('meta[name="density-levels"]')?.content.split(',').map(Number) : null;
let list; export const levels = () => list ??= fetch('./data/density.json').then(r => r.ok ? r.json() : []).then(l => only ? l.filter(o => only.includes(o.share)) : l).catch(() => []);
/** Keeps the choice and loads the ride again at the same place. Where the address already says the share, the address is changed; otherwise the browser keeps it, because not every host lets a page change its own address. */
export function choose(d, s, at) {
  const where = at ? at.map(v => Math.round(v)) : null; let stored = false; try { localStorage.setItem(KEY, JSON.stringify({ density: d, shops: s, at: where, v: V })); stored = true; } catch { /* then the address alone says it */ }
  if (stored && asked('density') === undefined && asked('shops') === undefined) return location.reload();
  const u = new URL(location.href); u.searchParams.set('density', d); u.searchParams.set('shops', s); if (where) u.searchParams.set('at', where.join(',')); location.href = u.href;
}
/** Where the rider was when the share was last changed: [x, z, compass], once. */
export const resumeAt = (() => { if (!page || !Array.isArray(k.at) || k.at.length !== 3 || !k.at.every(Number.isFinite)) return null; try { localStorage.setItem(KEY, JSON.stringify({ density: k.density, shops: k.shops, v: V })); } catch { /* it stays for another time */ } return k.at; })();
