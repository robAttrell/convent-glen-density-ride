#!/usr/bin/env python3
"""What if: a share of the detached houses makes way for low-rise apartment buildings, some with shops on the ground floor.

usage: python3 next/tools/infill.py <share 0-100> <shops 0-100> <ottawa.json in> <ottawa.json out> [summary.json]

Nothing of this is mapped: every building it adds is INVENTED, a model of what could be built. It reads the city as
next/tools/gather.mjs wrote it and writes it again with houses taken out and apartment buildings put in their place;
next/tools/build_map.py and what follows it then build a map of their own (next/tools/density.sh).

Assumed, all of it:
  - which houses go first: those near an O-Train station and those on a main street, the rest by lot (a fixed draw per house,
    so a larger share always contains the smaller one);
  - houses side by side on one street that both go are replaced together, up to three, by one longer building;
  - the building stands where the houses stood, keeps their distance from the street, is 1.5 m wider on each side and
    deep enough for about 300 m2 of floor, as far as nothing else stands in the way;
  - three storeys, four where two or more lots are joined near a station or on a main street;
  - shops on the ground floor on main streets, and in the given share of the other buildings. The building's 'hide' is then
    100 + the share from which the ride shows them: its menu can ask for fewer shops than were built, not for more;
  - a home takes 75 m2 of 80 % of the floor area above the shops.
"""
import json, math, sys, hashlib
from shapely.geometry import Polygon, LineString, Point
from shapely.strtree import STRtree
from shapely.ops import unary_union

SHARE, SHOPS, SRC, DST = float(sys.argv[1]), float(sys.argv[2]), sys.argv[3], sys.argv[4]
HOUSE = {'detached', 'house', 'semidetached_house', 'bungalow'}
STATIONS = [('Convent Glen', 12477.5, -5749.2), ("Jeanne d'Arc", 11533.1, -5242.5), ("Place d'Orléans", 13695.8, -6403.8)]   # the O-Train's line 1 east, from the City's layer of stations
MAIN = {'secondary', 'tertiary', 'primary'}; STREET = MAIN | {'residential', 'unclassified'}
BRICK = [0x8a4a3a, 0x9a5a44, 0xb08a60, 0x6e4a3c, 0xa39484, 0x7c463a, 0xc2a57c, 0x5f4a42]
KINDS = ['cafe', 'bakery', 'grocery', 'pharmacy', 'hair', 'books', 'boutique', 'restaurant', 'other', 'cafe', 'restaurant', 'grocery']
STOREY, GROUND_SHOP, PARAPET, HOME = 3.1, 4.2, .6, 75

def draw(s, salt=''):
    return int.from_bytes(hashlib.sha256((salt + s).encode()).digest()[:6], 'big') / 2 ** 48

d = json.load(open(SRC)); B = d['buildings']
ride = Polygon(d['area'])
foot = lambda b: unary_union([Polygon(p['r']).buffer(0) for p in b['parts']]) if len(b['parts']) > 1 else Polygon(b['parts'][0]['r']).buffer(0)
F = [foot(b) for b in B]

# ---------- the streets a house can stand on
ways = [w for w in d['ways'] if len(w['p']) > 1]
streets = [w for w in ways if w['kind'] in STREET and not w['bridge'] and not w['tunnel']]
sline = [LineString(w['p']) for w in streets]; stree = STRtree(sline)

def front(g):
    """The street a footprint stands on: (way, unit vector along it, unit vector from the street to the house, distance)."""
    c = g.centroid; i = int(stree.nearest(c)); l = sline[i]; s = l.project(c); a = l.interpolate(max(0, s - 1)); b = l.interpolate(min(l.length, s + 1)); q = l.interpolate(s)
    tx, tz = b.x - a.x, b.y - a.y; n = math.hypot(tx, tz) or 1; tx /= n; tz /= n; nx, nz = -tz, tx
    if (c.x - q.x) * nx + (c.y - q.y) * nz < 0: nx, nz = -nx, -nz
    return streets[i], (tx, tz), (nx, nz), g.distance(l)

houses = []
for i, b in enumerate(B):
    g = F[i]
    if b['kind'] not in HOUSE or b['hide'] or b['shops'] or not 50 < g.area < 450 or not ride.contains(g.centroid): continue
    w, t, n, dist = front(g)
    if dist > 45: continue
    c = g.centroid; ds = min(math.hypot(c.x - x, c.y - z) for _, x, z in STATIONS); main = w['kind'] in MAIN
    near = max(math.exp(-ds / 450), .7 if main else 0)
    houses.append(dict(i=i, g=g, w=w, t=t, n=n, main=main, ds=ds, key=draw(b['id']) - .55 * near))
houses.sort(key=lambda h: h['key'])
for k, h in enumerate(houses): h['at'] = 100 * (k + .5) / len(houses)      # the share at which this house goes
going = [h for h in houses if h['at'] <= SHARE]

# ---------- neighbours on one street go together
of = {h['i']: h for h in going}; root = {h['i']: h['i'] for h in going}
def find(a):
    while root[a] != a: root[a] = root[root[a]]; a = root[a]
    return a
if going:
    gt = STRtree([h['g'] for h in going])
    for k, h in enumerate(going):
        for j in gt.query(h['g'].buffer(7)):
            o = going[int(j)]
            if o['i'] <= h['i'] or o['g'].distance(h['g']) > 7: continue
            same = (h['w']['name'] and h['w']['name'] == o['w']['name']) or h['w']['id'] == o['w']['id']
            dx, dz = o['g'].centroid.x - h['g'].centroid.x, o['g'].centroid.y - h['g'].centroid.y
            if same and abs(h['t'][0] * o['t'][0] + h['t'][1] * o['t'][1]) > .9 and abs(dx * h['n'][0] + dz * h['n'][1]) < 8 and h['n'][0] * o['n'][0] + h['n'][1] * o['n'][1] > .8: root[find(o['i'])] = find(h['i'])
groups = {}
for h in going: groups.setdefault(find(h['i']), []).append(h)
runs = []
for G in groups.values():
    t = G[0]['t']; G.sort(key=lambda h: h['g'].centroid.x * t[0] + h['g'].centroid.y * t[1]); run = []
    for h in G:
        if run and (len(run) == 3 or h['g'].distance(run[-1]['g']) > 7): runs.append(run); run = []
        run.append(h)
    if run: runs.append(run)
runs.sort(key=lambda r: min(h['at'] for h in r))

# ---------- what a new building must keep clear of
gone = {h['i'] for h in going}
block = [F[i].buffer(2) for i in range(len(B)) if i not in gone and not F[i].is_empty]
for w in ways:
    if w['bridge'] or w['tunnel']: continue
    block.append(LineString(w['p']).buffer((float(w['w']) or 2) / 2 + (1.5 if w['kind'] in STREET or w['kind'] == 'motorway' else .5), cap_style=2))
for r in d['sidewalks']:
    if len(r[0]) > 2: block.append(Polygon(r[0], r[1:]).buffer(0))
for k in ('water', 'lots'):
    for q in d[k]: block.append(Polygon(q['ring']).buffer(0))
for p in d['parks']: block.append(Polygon(p['ring'], p.get('holes') or []).buffer(0))
for r in d['rails']: block.append(LineString(r['p']).buffer(8))
block = [g for g in block if not g.is_empty]; btree = STRtree(block); houses_only = STRtree([F[i].buffer(.5) for i in range(len(B)) if i not in gone and not F[i].is_empty])
placed = []
def free(g, tree=None, all_=True):
    if not ride.contains(g): return False
    t = tree or btree
    if any(t.geometries[int(j)].intersects(g) for j in t.query(g)): return False
    return not any(p.distance(g) < 3 for p in placed)

raw = STRtree([F[i] for i in range(len(B)) if i not in gone and not F[i].is_empty])
def tight(g):
    """Room for a building that stands wall to wall with its neighbours, as the houses before it did."""
    q = g.buffer(-.3)
    return ride.contains(g) and not any(raw.geometries[int(j)].intersects(q) for j in raw.query(q)) and not any(p.intersects(q) for p in placed)
def axes(h):
    """Along the street and away from it, turned to the walls of the house itself: streets bend, houses do not."""
    t, n = h['t'], h['n']; c = list(h['g'].minimum_rotated_rectangle.exterior.coords); best = t; bd = 0
    for k in range(2):
        ex, ez = c[k + 1][0] - c[k][0], c[k + 1][1] - c[k][1]; l = math.hypot(ex, ez)
        if l < .1: continue
        ex /= l; ez /= l; dot = ex * t[0] + ez * t[1]
        if abs(dot) > bd: bd = abs(dot); best = (ex, ez) if dot > 0 else (-ex, -ez)
    t = best; m = (-t[1], t[0])
    if m[0] * n[0] + m[1] * n[1] < 0: m = (t[1], -t[0])
    return t, m

def site(run):
    """Where the building for these houses can stand: [(outline, the houses it replaces)]."""
    O = run[0]['g'].centroid; t, n = axes(run[0]); loc = lambda x, z: ((x - O.x) * t[0] + (z - O.y) * t[1], (x - O.x) * n[0] + (z - O.y) * n[1])
    pts = [loc(x, z) for h in run for x, z in h['g'].convex_hull.exterior.coords]; u0, u1 = min(p[0] for p in pts), max(p[0] for p in pts); v0, v1 = min(p[1] for p in pts), max(p[1] for p in pts)
    rect = lambda a, b, c, e: Polygon([(O.x + u * t[0] + v * n[0], O.y + u * t[1] + v * n[1]) for u, v in ((a, c), (b, c), (b, e), (a, e))])
    for e in (1.5, .75, 0):
        want = min(24, max(v1 - v0, 15, 310 / (u1 - u0 + 2 * e)))
        for depth in (want, want * .9, want * .8, max(v1 - v0, 12)):
            g = rect(u0 - e, u1 + e, v0, v0 + depth)
            if free(g): return [(g, run)]
    for depth in (max(v1 - v0, 15), v1 - v0):
        g = rect(u0, u1, v0, v0 + depth)
        if tight(g): return [(g, run)]
    if len(run) > 1: return [q for h in run for q in site([h])]
    g = rect(u0, u1, v0, v1)                                   # as a last resort the house's own outline, squared
    q = run[0]['g'].convex_hull
    return [(q, run)] if ride.contains(q) and q.area > 60 else []

new, out, kept, shop_n, homes_new, homes_old = [], set(), 0, 0, 0, 0
for run0 in runs:
  got = site(run0); kept += len(run0) - sum(len(r) for _, r in got)
  for best, run in got:
    t = axes(run[0])[0]; c = list(best.exterior.coords)[:-1]; O = run[0]['g'].centroid; n = run[0]['n']
    k0 = min(range(len(c)), key=lambda k: ((c[k][0] + c[(k + 1) % len(c)][0]) / 2 - O.x) * n[0] + ((c[k][1] + c[(k + 1) % len(c)][1]) / 2 - O.y) * n[1] - .02 * math.hypot(c[(k + 1) % len(c)][0] - c[k][0], c[(k + 1) % len(c)][1] - c[k][1])); c = c[k0:] + c[:k0]   # the side on the street first
    placed.append(best); main = any(h['main'] for h in run); close = min(h['ds'] for h in run) < 600; first = B[run[0]['i']]
    levels = 4 if len(run) > 1 and (main or close) else 3; st = 1 if main else 1 + int(draw(first['id'], 'shop') * 100); shop = st <= SHOPS      # st: the ride shows these shops when its menu asks for at least this share (src/density.js)
    H = round((GROUND_SHOP + (levels - 1) * STOREY if shop else levels * STOREY) + PARAPET, 2)
    ring = [[round(x, 2), round(z, 2)] for x, z in c]; shops = []
    if shop:
        a, b = ring[0], ring[1]; L = math.hypot(b[0] - a[0], b[1] - a[1]); k = max(1, round(L / 8))
        for j in range(k):
            f = (j + .5) / k; shops.append([round(a[0] + (b[0] - a[0]) * f, 2), round(a[1] + (b[1] - a[1]) * f, 2), KINDS[int(draw(first['id'], 'kind%d' % j) * len(KINDS))], '', ''])
        shop_n += k
    r = Polygon(ring); r1 = Polygon(first['parts'][0]['r'])
    if (r.exterior.is_ccw) != (r1.exterior.is_ccw): ring = [ring[0]] + ring[:0:-1]
    new.append({'id': 'infill-' + first['id'], 'lv': 0, 'name': '', 'kind': 'apartments', 'seed': int(draw(first['id'], 'seed') * 65535), 'base': min(B[h['i']]['base'] for h in run), 'h': H, 'levels': levels, 'hide': 100 + st if shop else 0, 'known': 0, 'style': 1,
                'colour': BRICK[int(draw(first['id'], 'brick') * len(BRICK))], 'glass': None, 'roof': None, 'shopStreet': '', 'lobby': 0, 'rail': '', 'material': '', 'shops': shops,
                'parts': [{'r': ring, 'h': [], 'y': 0, 'p': [[H, 0, 0]], 'm': 0, 'n': 0, 'g': 0, 'w': None}]})
    out |= {h['i'] for h in run}; homes_old += len(run); homes_new += max(len(run) + 1, int(best.area * (levels - (1 if shop else 0)) * .8 / HOME))

d['buildings'] = [b for i, b in enumerate(B) if i not in out] + new
if placed:
    pt = STRtree(placed); d['trees'] = [q for q in d['trees'] if not any(placed[int(j)].distance(Point(q[0], q[1])) < 1.5 for j in pt.query(Point(q[0], q[1]).buffer(1.5)))]
json.dump(d, open(DST, 'w'), separators=(',', ':'))
S = dict(share=SHARE, shops=SHOPS, houses=len(houses), replaced=len(out), buildings=len(new), homesBefore=len(houses), homesAfter=len(houses) - homes_old + homes_new, shopUnits=shop_n, keptForLackOfRoom=kept)
print(json.dumps(S))
if len(sys.argv) > 5: json.dump(S, open(sys.argv[5], 'w'))
