#!/usr/bin/env python3
"""What if the streets of Convent Glen North were rebuilt for people on foot and on bikes: next/tools/calm.py <ottawa.json> <calm.txt out>

Reads a map (after suburb.py, or one of infill.py's) and leaves it as it is. Writes what the ride can switch on over it
(next/src/calm.js, the menu's Streets page). Everything in the file is invented: a picture of what such streets could look
like, not what is there and not a plan of the City's.
  cross   x, z, direction of the street, its width: a crosswalk over every arm of every corner where three or more streets meet,
          collectors and boulevards included (not the highway and its ramps), except where one is mapped already. The ride raises them.
  walks   [outline, holes...]: a sidewalk of 1.8 m at the kerb along each side of a street that has none within 6 m of its kerb
          (the City's surveyed sidewalks stay as they are). Not along lanes to parking lots, the highway, bridges.
  trees   x, z, height, crown, shape, year: a tree about every 9 m along both sides of every street, 3.6 m behind the kerb, and up to
          one for every 60 m2 of lawn in the parks, never nearer than 4.5 m to another tree, a building, a driveway or a sports
          field. Shapes are drawn by lot from the trees the City lists in the same map.
The boulevards with one lane each way are not in the file: the ride narrows them itself (next/src/calm.js).
"""
import json, math, random, sys
from collections import defaultdict
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union, substring
from shapely.strtree import STRtree
import shapely

SRC, OUT = sys.argv[1], sys.argv[2]
d = json.load(open(SRC))
rnd = random.Random(1974)
STREET = ('residential', 'living_street', 'unclassified', 'tertiary', 'secondary', 'primary')
def poly(ring, holes=()):
    try:
        g = Polygon(ring, holes).buffer(0)
        return g if not g.is_empty else None
    except Exception: return None
ways = d['ways']
cars = [w for w in ways if w['kind'] in STREET and len(w['p']) > 1 and not w['tunnel'] and not w['area']]
ground = [w for w in cars if not w['bridge'] and not w['link']]

# ---------------------------------------------------------------- crossings at corners
legs = defaultdict(list)      # node -> [(way, index of the point, step)]
for w in ground:
    n = w['n']
    for i, k in enumerate(n):
        if i > 0: legs[k].append((w, i, -1))
        if i < len(n) - 1: legs[k].append((w, i, 1))
corner = {k for k, L in legs.items() if len(L) >= 3}
have = [Point(sum(c['pts'][0::2]) / (len(c['pts']) / 2), sum(c['pts'][1::2]) / (len(c['pts']) / 2)) for c in d['crossings']]
grid = defaultdict(list)
def near(x, z, r):
    return any(math.hypot(x - a, z - b) < r for i in range(-1, 2) for j in range(-1, 2) for a, b in grid[(int(x // 12) + i, int(z // 12) + j)])
for p in have: grid[(int(p.x // 12), int(p.y // 12))].append((p.x, p.y))
added = 0; CROSS = []
for k in sorted(corner):
    L = legs[k]
    for w, i, step in L:
        reach = max((o['w'] for o, _, _ in L if o is not w), default=w['w']) / 2 + 2.2
        reach = min(reach, 13)
        # walk out along this arm to the next corner (or the end of the street)
        pts = [w['p'][i]]; j = i + step; far = 0; end = False
        while 0 <= j < len(w['p']):
            far += math.dist(pts[-1], w['p'][j]); pts.append(w['p'][j])
            if w['n'][j] in corner: end = True; break
            j += step
        if far < reach + 3.5: continue
        if end and far < 2 * reach + 7 and not (w['n'][j] > k): continue      # a short block: one crossing in its middle is enough
        at = far / 2 if end and far < 2 * reach + 7 else reach
        l = LineString(pts); c = l.interpolate(at); e = l.interpolate(min(far, at + .5)); dx, dz = e.x - c.x, e.y - c.y; m = math.hypot(dx, dz) or 1; dx /= m; dz /= m
        if near(c.x, c.y, 9): continue
        h = w['w'] / 2
        CROSS += [round(c.x, 1), round(c.y, 1), round(math.atan2(dz, dx), 3), round(w['w'], 1)]
        grid[(int(c.x // 12), int(c.y // 12))].append((c.x, c.y)); added += 1

# ---------------------------------------------------------------- sidewalks
old = [g for r in d['sidewalks'] if len(r[0]) > 2 for g in [poly(r[0], r[1:])] if g]
oldU = unary_union(old); taken = oldU.buffer(6, quad_segs=2)
asphalt = unary_union([LineString(w['p']).buffer(w['w'] / 2 + .05, cap_style=2, quad_segs=2) for w in ways if w['kind'] in STREET + ('service', 'motorway') and len(w['p']) > 1 and not w['tunnel']] + [Point(w['p'][e]).buffer(w['w'] / 2 + .05, quad_segs=3) for w in cars for e in (0, -1)])
houses = unary_union([g for b in d['buildings'] for p in b.get('parts', []) if len(p.get('r', [])) > 2 for g in [poly(p['r'])] if g]).buffer(.6, quad_segs=1)
water = unary_union([g for q in d['water'] for g in [poly(q['ring'], q.get('holes', []))] if g])
bands = []
for w in ground:
    l = LineString(w['p'])
    if l.length < 8: continue
    bands.append(l.buffer(w['w'] / 2 + 1.8, cap_style=2, quad_segs=2))
new = unary_union(bands).difference(unary_union([taken, asphalt, houses, water]))
new = new.buffer(-.35, join_style=2).buffer(.35, join_style=2)      # no slivers
pieces = [g for g in (new.geoms if hasattr(new, 'geoms') else [new]) if g.geom_type == 'Polygon' and g.area > 8]
walked = 0; WALKS = []
for g in pieces:
    g = shapely.segmentize(g.simplify(.08), 5)
    if g.is_empty or g.geom_type != 'Polygon': continue
    WALKS.append([[v for x, z in g.exterior.coords[:-1] for v in (round(x, 1), round(z, 1))]] + [[v for x, z in h.coords[:-1] for v in (round(x, 1), round(z, 1))] for h in g.interiors if Polygon(h).area > 1]); walked += g.area
newU = unary_union(pieces)

# ---------------------------------------------------------------- trees
kinds = [(t[4], t[5]) for t in d['trees']] or [(0, 5)]; TREES = []
tg = defaultdict(list)
for t in d['trees']: tg[(int(t[0] // 6), int(t[1] // 6))].append((t[0], t[1]))
def crowded(x, z, r=4.5):
    return any(math.hypot(x - a, z - b) < r for i in range(-1, 2) for j in range(-1, 2) for a, b in tg[(int(x // 6) + i, int(z // 6) + j)])
paved = [LineString(w['p']).buffer((w['w'] or 2) / 2 + 1.2, cap_style=2, quad_segs=1) for w in ways if len(w['p']) > 1 and not w['tunnel']]
lots = [g for q in d['lots'] for g in [poly(q['ring'])] if g]
fields = [g for q in d['parks'] if q['kind'] in ('pitch', 'playground') for g in [poly(q['ring'])] if g]
block = unary_union(paved + [g.buffer(.9, quad_segs=1) for g in lots] + [g.buffer(1.5, quad_segs=1) for g in fields] + [houses.buffer(2.2, quad_segs=1), oldU.buffer(.7, quad_segs=1), newU.buffer(.7, quad_segs=1), water.buffer(1)])
shapely.prepare(block)
def plant(x, z, big=1):
    if crowded(x, z) or block.contains(Point(x, z)): return 0
    k, s = rnd.choice(kinds); h = round(rnd.uniform(6.5, 11.5) * big, 1); TREES.extend([round(x, 1), round(z, 1), h, round(h * rnd.uniform(.7, .9), 1), k, s]); tg[(int(x // 6), int(z // 6))].append((x, z)); return 1
along = inpark = 0
for w in ground:
    l = LineString(w['p']); off = w['w'] / 2 + 3.6
    for side in (-1, 1):
        s = rnd.uniform(3, 9)
        while s < l.length - 3:
            c = l.interpolate(s); e = l.interpolate(s + .5); dx, dz = e.x - c.x, e.y - c.y; m = math.hypot(dx, dz) or 1
            along += plant(c.x - dz / m * off * side, c.y + dx / m * off * side); s += rnd.uniform(7.5, 10)
for q in d['parks']:
    if q['kind'] not in ('park', 'grass', 'garden'): continue
    g = poly(q['ring'])
    if not g or g.area < 60: continue
    x0, z0, x1, z1 = g.bounds; shapely.prepare(g)
    for _ in range(int(min(400, g.area / 60) * 3)):
        x, z = rnd.uniform(x0, x1), rnd.uniform(z0, z1)
        if g.contains(Point(x, z)): inpark += plant(x, z, 1.1) if rnd.random() < .5 else 0

json.dump({'v': 1, 'cross': CROSS, 'walks': WALKS, 'trees': TREES}, open(OUT, 'w'), separators=(',', ':'))
print('calm: crossings', added, '| sidewalks %d pieces, %.0f m2' % (len(WALKS), walked), '| trees along streets', along, 'in parks', inpark)
