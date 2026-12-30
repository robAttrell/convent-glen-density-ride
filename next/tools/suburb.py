#!/usr/bin/env python3
"""Makes the houses of the map more like those of Convent Glen North: next/tools/suburb.py <ottawa.json in> <ottawa.json out>

Two things the map data does not hold, both seen on Street View (Voyageur Drive, Vineyard Drive, Fortune Drive, Avignon Court, December 2026):
  storeys    most houses there have two storeys under a low roof. The outlines come with one height only, and the roofs drawn on them
             leave walls of one storey. Four houses in five are lifted until their eaves stand 5.3 m high (never by more than 2.6 m);
             the fifth stays a bungalow. Which ones is drawn by lot: a likeness of the streets, not a survey of each house.
  driveways  each house gets an asphalt driveway from the garage end of its front to the street: 3.2 m wide, 5.5 m before a double
             garage. Which end the garage is at is drawn by lot from the house's number (next/src/facade/styles/suburb_house.js
             reads the same number, so the door and the driveway meet). The real driveways are not in the data.
Run once on the gathered map, before infill.py. The driveways carry 'house': the id of their house, so that infill.py can take them away with it.
"""
import json, math, sys
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union
from shapely.strtree import STRtree

SRC, OUT = sys.argv[1], sys.argv[2]
d = json.load(open(SRC))
if d.get('suburb'): raise SystemExit('already done: start from the map as gathered')
HOUSE = ('detached', 'house', 'semidetached_house', 'terrace')
FOOT = ('footway', 'path', 'cycleway', 'steps', 'motorway')
roads = [w for w in d['ways'] if w['kind'] not in FOOT and not w['tunnel'] and not w['bridge'] and len(w['p']) > 1 and w['service'] not in ('driveway',)]
rl = [LineString(w['p']) for w in roads]; rt = STRtree(rl)
lifted = drives = bungalows = 0; pads = []
for b in d['buildings']:
    if b['kind'] not in HOUSE or b['hide'] or b['shops']: continue
    parts = [p for p in b['parts'] if p['y'] < 2.4 and len(p['r']) > 2]
    if not parts: continue
    seed = int(b['seed'])
    # ---- storeys
    lows = []
    for p in parts:
        x0, z0 = p['r'][0]; lows.append(min(min(a + u * (x - x0) + v * (z - z0) for a, u, v in p['p']) for x, z in p['r']))
    low = max(lows)
    if 2.6 < low < 5.3 and (seed >> 2) % 5:
        up = min(2.6, 5.3 - low)
        for p in b['parts']: p['p'] = [[round(a + up, 2), u, v] for a, u, v in p['p']]
        b['h'] = round(b['h'] + up, 2); low += up; lifted += 1
    elif low < 5.3: bungalows += 1
    if low >= 5 and not b['levels']: b['levels'] = 2
    # ---- driveway
    g = unary_union([Polygon(p['r']).buffer(0) for p in parts]); c = g.centroid; i = rt.nearest(c)
    if i is None: continue
    q = rl[i].interpolate(rl[i].project(c)); far = c.distance(q)
    if far > 45 or far < 1: continue
    R = list(g.minimum_rotated_rectangle.exterior.coords)[:4]; E = [(R[k], R[(k + 1) % 4]) for k in range(4)]
    A, B = min(E, key=lambda e: Point((e[0][0] + e[1][0]) / 2, (e[0][1] + e[1][1]) / 2).distance(q)); F = math.hypot(B[0] - A[0], B[1] - A[1])
    if F < 5: continue
    gw = 2.5 if F < 7.4 else 4.9 if F > 11.5 and (seed >> 1) & 1 else 2.6
    vx, vz = c.x - q.x, c.y - q.y; rx, rz = -vz, vx                     # to the right, for whoever looks at the house from the street
    if (B[0] - A[0]) * rx + (B[1] - A[1]) * rz < 0: A, B = B, A         # A is the left end, B the right one
    ex, ez = (B[0] - A[0]) / F, (B[1] - A[1]) / F; nx, nz = ez, -ex
    if nx * vx + nz * vz > 0: nx, nz = -nx, -nz                         # out of the house, towards the street
    s0 = F - gw - .55 if seed & 1 else .15; s1 = s0 + gw + .4
    P0 = (A[0] + ex * s0, A[1] + ez * s0); P1 = (A[0] + ex * s1, A[1] + ez * s1); m = Point((P0[0] + P1[0]) / 2, (P0[1] + P1[1]) / 2)
    L = min(32, rl[i].distance(m) - roads[i]['w'] / 2 + .4)
    if L < 1.5: continue
    ring = [P0, P1, (P1[0] + nx * L, P1[1] + nz * L), (P0[0] + nx * L, P0[1] + nz * L)]
    pads.append(Polygon(ring)); d['lots'].append({'ring': [[round(x, 2), round(z, 2)] for x, z in ring], 'side': 0, 'surface': 'asphalt', 'house': b['id']}); drives += 1
pt = STRtree(pads); n0 = len(d['trees'])
d['trees'] = [t for t in d['trees'] if not any(pads[j].distance(Point(t[0], t[1])) < .8 for j in pt.query(Point(t[0], t[1]).buffer(.8)))]
d['suburb'] = 1
json.dump(d, open(OUT, 'w'), ensure_ascii=False, separators=(',', ':'))
print('lifted', lifted, 'left low', bungalows, 'driveways', drives, 'trees moved out of their way', n0 - len(d['trees']))
