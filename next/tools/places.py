#!/usr/bin/env python3
"""The address book and the street features of the what-if: next/tools/places.py <ottawa.json> <out places.bin>

Reads one map (as gathered, or as rewritten by infill.py) and writes what next/src/amenity.js needs:
  places  [x, z, category, kind, name, street, invented, shop share, sign x, sign z, road angle]
          category: 0 community, 1 parks and play, 2 food and drink, 3 shops and services, 4 health, 5 transit
          shop share: 0, or the share of "shops below them" from which this invented shop exists (see infill.py)
  paths   [sort, width, x, z, x, z, ...]   sort 0: pathway, 1: sidewalk (pushed away from the road by what it would gain in width)
  lamps   x, z, ...        where a path lamp would stand: every 30 m along the pathways, away from the street lamps that exist
  racks   x, z, angle, ... where bike stands would be: one group at each place, each building once

What is real and what is not: names, kinds and places of shops, parks, churches and stops are OpenStreetMap's (ODbL). The schools carry
no name in the data used here. Halls and the shops below the invented apartments are invented (infill.py). The lamps, the bike stands,
the signs, the wide paths and the raised crossings are all invented: they show what such a street could look like, not what is planned.
"""
import json, math, re, sys
from shapely.geometry import LineString, Point, Polygon
from shapely.strtree import STRtree

SRC, OUT = sys.argv[1], sys.argv[2]
d = json.load(open(SRC))
STATIONS = [(12477.5, -5749.2, 'Convent Glen'), (11533.1, -5242.5, "Jeanne d'Arc"), (13695.8, -6403.8, "Place d'Orléans")]
FOOT = ('footway', 'path', 'cycleway', 'steps')
roads = [w for w in d['ways'] if w['kind'] not in FOOT and w['kind'] != 'motorway' and not w['tunnel'] and len(w['p']) > 1]
rline = [LineString(w['p']) for w in roads]; rtree = STRtree(rline)
named = [i for i, w in enumerate(roads) if w['name']]; ntree = STRtree([rline[i] for i in named])
HEALTH = re.compile(r'dental|clinic|medical|chiro|optom|massage|bioped|pharma|drug mart', re.I)
FOOD = ('cafe', 'restaurant', 'bakery', 'grocery')
# the trades of the what-if (infill.py) that are not shops and services: -> category
TRADE = {'cafe': 2, 'restaurant': 2, 'bakery': 2, 'fast_food': 2, 'pub': 2, 'ice_cream': 2, 'grocery': 2, 'greengrocer': 2, 'butcher': 2, 'pharmacy': 4, 'clinic': 4, 'dentist': 4, 'physio': 4, 'optician': 4, 'gym': 4, 'daycare': 0, 'library': 0,
         'rink': 0, 'pool': 0, 'sports_hall': 0, 'cinema': 0, 'theatre': 0, 'climbing': 0, 'bowling': 0}   # the larger places, under homes


def road(x, z, far=400):
    """-> (distance, nearest point on the road, its direction, half its width) or None"""
    p = Point(x, z); i = rtree.nearest(p)
    if i is None: return None
    l = rline[i]; s = l.project(p); q = l.interpolate(s); e = l.interpolate(min(l.length, s + 1)); b = l.interpolate(max(0, s - 1))
    dist = p.distance(q)
    if dist > far: return None
    return dist, (q.x, q.y), math.atan2(e.x - b.x, e.y - b.y), roads[i]['w'] / 2


def street(x, z):
    p = Point(x, z); i = ntree.nearest(p)
    return roads[named[i]]['name'] if i is not None and rline[named[i]].distance(p) < 150 else ''


def sign(x, z):
    """Where the sign of a place stands: a step out from a shop front that is at the street, else at the side of the nearest street."""
    r = road(x, z)
    if not r: return x, z, 0
    dist, (qx, qz), a, half = r
    if dist < .5: return x, z, a
    ux, uz = (qx - x) / dist, (qz - z) / dist
    if dist > half + 6: return qx - ux * (half + 1.8), qz - uz * (half + 1.8), a
    k = max(.6, min(1.4, dist - half - 1)); return x + ux * k, z + uz * k, a


places = []
def add(x, z, cat, kind, name, invented=0, share=0):
    sx, sz, a = sign(x, z); places.append([round(x, 1), round(z, 1), cat, kind, name, street(x, z), invented, share, round(sx, 1), round(sz, 1), round(a, 2)])


def middle(b):
    g = [Polygon(p['r']) for p in b['parts'] if len(p['r']) > 2]; g = max(g, key=lambda q: q.area); c = g.representative_point(); return c.x, c.y


seen = set(); schools = []
for b in d['buildings']:
    hall = str(b['id']).startswith('hall-'); inv = 1 if hall or b['hide'] >= 100 or str(b['id']).startswith('big-') else 0
    for s in b['shops']:
        x, z, kind, name, sort = s[:5]
        if kind == 'vacant': continue
        if hall: continue  # the café of a hall is told with the hall
        cat = TRADE.get(sort, 3) if inv else 4 if kind == 'pharmacy' or HEALTH.search(name or '') or sort in ('optician', 'hearing_aids') else 2 if kind in FOOD else 3
        add(x, z, cat, sort or kind, name, inv, b['hide'] - 100 if b['hide'] >= 100 else 0); seen.add(name)
    if hall: x, z = middle(b); add(x, z, 0, 'hall', b['name'] or 'Community Hall', 1)
    elif b['kind'] == 'school': schools.append(middle(b))
for b in d['buildings']:
    n = b['name']
    if not n or n in seen or str(b['id']).startswith('hall-'): continue
    k = b['kind']; x, z = middle(b)
    if k == 'church': add(x, z, 0, 'worship', n)
    elif k == 'public': add(x, z, 0, 'centre', n)
    elif k == 'fire_station': add(x, z, 0, 'fire', n)
    elif k == 'transportation': add(x, z, 5, 'parkride', n)
    elif k in ('retail', 'commercial'): add(x, z, 4 if HEALTH.search(n) else 3, 'clinic' if HEALTH.search(n) else 'shop', n)
    seen.add(n)
done = []
for x, z in schools:  # the buildings of one school are one entry
    if any(math.hypot(x - a, z - b) < 160 for a, b in done): continue
    done.append((x, z)); add(x, z, 0, 'school', '')
best = {}
for p in d['parks']:
    if len(p['ring']) < 3: continue
    g = Polygon(p['ring']); c = g.representative_point()
    if str(p['id']).startswith('square-'): continue
    if str(p['id']).startswith('court-'): add(c.x, c.y, 1, p['sport'], p['name'], 1); continue   # the courts of the what-if (infill.py)
    if p.get('name'):
        if p['name'] not in best or best[p['name']][0] < g.area: best[p['name']] = (g.area, c.x, c.y, 'park' if p['kind'] in ('park', 'wood', 'grass', 'garden', 'recreation_ground') else p['kind'])
    elif p['kind'] == 'playground': best['\0%d' % len(best)] = (g.area, c.x, c.y, 'playground')
plays = []
for n, (_, x, z, k) in best.items():
    if n[0] == '\0':
        if any(math.hypot(x - a, z - b) < 80 for a, b in plays): continue
        plays.append((x, z)); n = ''
    add(x, z, 1, k, n)
for x, z, n in STATIONS: add(x, z, 5, 'station', n)
stops = {}
for s in d['things'].get('stop', []):
    if s[2] and s[2] not in stops: stops[s[2]] = s
for n, s in stops.items(): add(s[0], s[1], 5, 'bus', n)

# ---------- pathways and sidewalks, for the wide ones
paths = []
def flat(l): return [round(v, 1) for c in l.simplify(.25).coords for v in c]
foot = [w for w in d['ways'] if w['kind'] in ('footway', 'path', 'cycleway') and not (w['tunnel'] or w['bridge'] or w['indoor'] or w['area'] or w['layer'] or w['cov'] or w['inStreet']) and len(w['p']) > 1]
ways = [w for w in foot if w['walk'] == '']
for w in ways: paths.append([0, w['w'], *flat(LineString(w['p']))])
for w in foot:
    if w['walk'] != 'sidewalk': continue
    P = []
    for x, z in w['p']:
        r = road(x, z, 12)
        if r and r[0] > .3: k = .75 / r[0]; x, z = x + (x - r[1][0]) * k, z + (z - r[1][1]) * k
        P.append((x, z))
    paths.append([1, w['w'], *flat(LineString(P))])

# ---------- lamps along the pathways
have = [Point(l[0], l[1]) for l in d['things'].get('lamp', [])]; htree = STRtree(have) if have else None
bld = [Polygon(p['r']) for b in d['buildings'] for p in b['parts'] if len(p['r']) > 2]; btree = STRtree(bld)
lamps = []; mine = []
for w in ways:
    l = LineString(w['p']); n = int(l.length // 30)
    for i in range(n + 1):
        s = min(l.length, 8 + i * 30)
        if s > l.length - 3 and i: break
        q = l.interpolate(s); e = l.interpolate(min(l.length, s + 1)); b = l.interpolate(max(0, s - 1)); dx, dz = e.x - b.x, e.y - b.y; L = math.hypot(dx, dz) or 1
        off = max(w['w'], 2) / 2 + .7; p = Point(q.x - dz / L * off, q.y + dx / L * off)
        if htree is not None and have[htree.nearest(p)].distance(p) < 16: continue
        if any(math.hypot(p.x - a, p.y - c) < 18 for a, c in mine[-60:]): continue
        if any(bld[j].distance(p) < 1 for j in btree.query(p.buffer(1))): continue
        r = road(p.x, p.y, 8)
        if r and r[0] < r[3] + .5: continue
        mine.append((p.x, p.y)); lamps += [round(p.x, 1), round(p.y, 1)]

# ---------- bike stands: one group at each place, a few steps along the street from its sign
racks = []; got = set()
for p in places:
    if p[3] == 'bus': continue
    k = (round(p[8] / 14), round(p[9] / 14))
    if k in got: continue
    got.add(k); a = p[10]; x, z = p[8] + math.sin(a) * 2.4, p[9] + math.cos(a) * 2.4
    if any(bld[j].distance(Point(x, z)) < .6 for j in btree.query(Point(x, z).buffer(.6))): x, z = p[8] - math.sin(a) * 2.4, p[9] - math.cos(a) * 2.4
    racks += [round(x, 1), round(z, 1), a]

# ---------- the outline of the building each place is in: on foot one has to face its wall to be asked in (src/foot.js)
from shapely.ops import unary_union
_whole = []; _part = []
for bi, b in enumerate(d['buildings']):
    ps = [Polygon(p['r']).buffer(0) for p in b['parts'] if len(p['r']) > 2]
    _whole.append(ps)
    _part += [(q, bi) for q in ps]
_ptree = STRtree([q for q, _ in _part]) if _part else None
_ring = {}
def outline(x, z):
    if _ptree is None: return []
    pt = Point(x, z); best = None; bd = 8
    for i in _ptree.query(pt.buffer(8)):
        dd = _part[i][0].distance(pt)
        if dd < bd: bd = dd; best = _part[i][1]
    if best is None: return []
    if best not in _ring:
        u = unary_union(_whole[best]).simplify(.3)
        g = max(u.geoms, key=lambda q: q.area) if u.geom_type == 'MultiPolygon' else u
        _ring[best] = [round(v, 1) for xy in list(g.exterior.coords)[:-1] for v in xy] if g.geom_type == 'Polygon' and not g.is_empty else []
    return _ring[best]
for row in places:
    row.append(outline(row[0], row[1]) if row[3] not in ('bus', 'park', 'playground', 'pitch', 'basketball', 'pickleball') else [])

json.dump({'v': 1, 'places': places, 'paths': paths, 'lamps': lamps, 'racks': racks}, open(OUT, 'w'), ensure_ascii=False, separators=(',', ':'))
from collections import Counter
print('places', len(places), dict(Counter(p[2] for p in places)), 'paths', len(paths), 'lamps', len(lamps) // 2, 'racks', len(racks) // 3)
