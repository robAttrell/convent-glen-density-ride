#!/usr/bin/env python3
"""What if: a share of the detached houses makes way for low-rise apartment buildings, some with shops on the ground floor.

usage: python3 next/tools/infill.py <share 0-100> <shops 0-100> <ottawa.json in> <ottawa.json out> [summary.json]

Nothing of this is mapped: every building it adds is INVENTED, a model of what could be built. It reads the city as
next/tools/gather.mjs wrote it and writes it again with houses taken out and apartment buildings put in their place;
next/tools/build_map.py and what follows it then build a map of their own (next/tools/density.sh).

Assumed, all of it:
  - which houses go first: those near an O-Train station and those on a main street, the rest by lot (a fixed draw per house,
    so a larger share always contains the smaller one);
  - every house that goes is replaced by one small building on its own lot: it stands where the house stood, keeps its
    distance from the street and its width, and is deep enough for 150 to 210 m2 a floor, two homes on each: 4 to 8 homes
    in three or four storeys (four more often near a station or on a main street);
  - gathering places: three houses side by side make way for a community hall of two storeys with a cafe, beside a paved
    square with benches, picnic tables and bike racks. Three of them at the smallest share, twelve when every house goes,
    spread over the neighbourhood, by a park or on a main street where that is possible;
  - larger places to gather and play: 36 of them, four of each sort, on two lots side by side (more where the lots are row homes),
    each sort placed where it brings the houses nearest to it and 150 m or more from the others, for a walk of 15 minutes or less. Indoors, under four or
    five storeys of homes (five or six storeys in all): a skating rink, a swimming pool, a gymnasium, a cinema, a theatre, a
    climbing gym and a bowling alley. Out of doors: a basketball court and pickleball courts. They are the same at every share;
  - shops on the ground floor on main streets, and in the given share of the other buildings. The building's 'hide' is then
    100 + the share from which the ride shows them: its menu can ask for fewer shops than were built, not for more;
  - a home takes 75 m2 of 80 % of the floor area above the shops.
"""
import re, json, math, sys, hashlib
from shapely.geometry import Polygon, LineString, Point
from shapely.strtree import STRtree
from shapely.ops import unary_union

SHARE, SHOPS, SRC, DST = float(sys.argv[1]), float(sys.argv[2]), sys.argv[3], sys.argv[4]
HOUSE = {'detached', 'house', 'semidetached_house', 'bungalow', 'terrace'}   # row homes too: each home of a row is a lot of its own, and its building stands wall to wall with the neighbours
STATIONS = [('Convent Glen', 12477.5, -5749.2), ("Jeanne d'Arc", 11533.1, -5242.5), ("Place d'Orléans", 13695.8, -6403.8)]   # the O-Train's line 1 east, from the City's layer of stations
MAIN = {'secondary', 'tertiary', 'primary'}; STREET = MAIN | {'residential', 'unclassified'}
BRICK = [0x8a4a3a, 0x9a5a44, 0xb08a60, 0x6e4a3c, 0xa39484, 0x7c463a, 0xc2a57c, 0x5f4a42]
# What the new shops are: everything a household needs within a month, a short walk away. The list starts from the village test of
# The New Orléans (theneworleans.ca/villagetest: coffee, groceries, corner stores, medical, dental and pharmacy, restaurants, hardware,
# libraries, gyms, post and shipping, banks, barbers and hair salons) and adds the rest of a month's errands.
# trade (the address book names it, next/src/amenity.js), the shop front the ride draws for it, and how far apart two of them should
# be at most, in metres as the crow flies: 500 m is some 8 minutes on foot along the streets, 900 m some 15.
TRADES = [('cafe', 'cafe', 400), ('grocery', 'grocery', 500), ('convenience', 'grocery', 400), ('restaurant', 'restaurant', 400), ('bakery', 'bakery', 600), ('pharmacy', 'pharmacy', 600),
          ('clinic', 'other', 700), ('dentist', 'other', 800), ('daycare', 'other', 600), ('hair', 'hair', 600), ('barber', 'hair', 800), ('bank', 'bank', 800), ('post_office', 'other', 800),
          ('hardware', 'other', 800), ('gym', 'other', 800), ('library', 'books', 900), ('fast_food', 'restaurant', 600), ('pub', 'pub', 800), ('laundry', 'other', 800), ('greengrocer', 'grocery', 900),
          ('butcher', 'grocery', 1000), ('physio', 'other', 1000), ('optician', 'other', 1200), ('vet', 'other', 1200), ('bike_shop', 'other', 1000), ('books', 'books', 1200), ('clothes', 'boutique', 900),
          ('thrift', 'boutique', 1000), ('shoes', 'boutique', 1300), ('florist', 'boutique', 1300), ('pet', 'other', 1300), ('repair', 'other', 1200), ('ice_cream', 'cafe', 1200), ('alcohol', 'grocery', 1200),
          ('toys', 'books', 1400), ('cowork', 'other', 1200)]
# what is mapped today counts too: a new pharmacy is not put beside a real one
SAME = {'hairdresser': 'hair', 'supermarket': 'grocery', 'doctors': 'clinic', 'veterinary': 'vet', 'bicycle': 'bike_shop', 'doityourself': 'hardware', 'laundry': 'laundry', 'dry_cleaning': 'laundry', 'games': 'toys'}
STOREY, GROUND_SHOP, PARAPET, HOME = 3.1, 4.2, .6, 75

def draw(s, salt=''):
    return int.from_bytes(hashlib.sha256((salt + s).encode()).digest()[:6], 'big') / 2 ** 48

# ---------- what the invented places are called. INVENTED names, made up for this ride from the neighbourhood's own themes (the river, the
# voyageurs, the glen and its convent, herons, maples, bikes), in both of its languages. They are made up here; any likeness to a real business is by chance. A name is
# used once before any is used twice, and two shops of one name are as far apart as can be: no street names, no numbers.
FUN = {
 'cafe': ['Spoke & Bean', 'Café du Portage', 'The Daily Pedal', 'Heron Perk', 'Le Petit Glen', 'Second Gear Coffee', 'Café des Voyageurs', 'Maple Steam', 'The Slow Drip', 'Café Rive Est'],
 'grocery': ['Glen Pantry', 'Marché du Quartier', 'The Full Basket', 'Voyageur Provisions', 'Épicerie de la Rivière', 'Harvest Corner', 'Le Garde-Manger', 'Fifteen-Minute Foods'],
 'convenience': ['The Quick Paddle', 'Dépanneur du Coin', 'Milk Run', 'Nip Out', 'Le Dépan-Vélo', 'Corner & Co.', 'Back in Five', 'Dépanneur Chez Nous'],
 'restaurant': ['The Portage Table', 'Chez Orléans', 'Riverbend Kitchen', 'La Grande Tablée', 'The Canoe & Fork', 'Bistro du Couvent', 'Long Sault Supper Club', 'Table des Voisins', 'The Glen Grill'],
 'bakery': ['Rise & Ride', 'Boulangerie du Glen', 'The Butter Tart Works', 'Pain Perdu', 'Knead for Speed', 'La Mie des Voyageurs', 'Crumb & Crust', 'Le Fournil d’Orléans'],
 'pharmacy': ['Glen Apothecary', 'Pharmacie du Quartier', 'The Remedy Corner', 'Heron Health Pharmacy', 'Pharmacie Rive Est', 'Well & Good Pharmacy'],
 'clinic': ['Riverbend Family Clinic', 'Clinique du Glen', 'The Walk-In on the Corner', 'Clinique Bon Voisin', 'Maple Leaf Medical', 'Voyageur Health'],
 'dentist': ['Bright Spokes Dental', 'Sourire du Glen', 'The Tooth Ferry', 'Dentisterie des Érables', 'Floss & Gloss Dental', 'Heron Smiles'],
 'daycare': ['Little Voyageurs', 'Garderie Les Petits Hérons', 'Tadpole Corner', 'Les Petits Pas', 'Acorn House', 'Garderie du Glen'],
 'hair': ['Shear Delight', 'Salon du Glen', 'Mane Street', 'Coiffure Belle Rive', 'Curl Up & Dye', 'Salon Les Ciseaux d’Or'],
 'barber': ['The Close Shave', 'Barbier du Coin', 'Fade & Blade', 'Le Rasoir du Voyageur', 'Sideburn Station', 'Barbier Chez Gaston'],
 'bank': ['Caisse du Quartier', 'Riverbend Credit Union', 'Glen Savings', 'Caisse des Voyageurs', 'The Piggy Bank', 'Caisse Rive Est'],
 'post_office': ['The Parcel Portage', 'Comptoir Postal du Glen', 'Stamp & Ship', 'Colis et Cie', 'Return to Sender', 'Le Courrier du Coin'],
 'hardware': ['Nuts & Bolts on the Glen', 'Quincaillerie du Quartier', 'The Fix-It Shed', 'Quincaillerie Le Bricoleur', 'Hammer & Paddle', 'The Tool Library'],
 'gym': ['Uphill Both Ways Fitness', 'Gym du Glen', 'The Sweat Lodge', 'Centre Plein Souffle', 'Second Wind', 'Portage Strength'],
 'library': ['The Reading Room', 'Bibliothèque du Glen', 'Heron Branch Library', 'Bibliothèque des Voyageurs', 'The Book Nook Branch', 'Bibliothèque Rive Est'],
 'fast_food': ['Poutine Junction', 'The Fry Bicycle', 'Casse-Croûte du Coin', 'Shawarma Shortcut', 'Le Roi de la Patate', 'Wrap & Roll', 'Patate et Pédale'],
 'pub': ['The Thirsty Cyclist', 'Le Vieux Portage', 'The Heron & Hound', 'Brasserie du Glen', 'The Flat Tire', 'La Dernière Ligne Droite', 'The Lock & Paddle'],
 'laundry': ['Spin Cycle', 'Buanderie du Coin', 'Suds & Duds', 'La Lessive du Glen', 'Fresh Sheets', 'Buanderie Belle Mousse'],
 'greengrocer': ['The Green Fender', 'Fruiterie du Glen', 'Roots & Shoots', 'Le Potager d’Orléans', 'Beet Street', 'Fruiterie Quatre-Saisons'],
 'butcher': ['The Prime Cut', 'Boucherie du Quartier', 'Chop Shop on the Glen', 'Boucherie Le Voyageur', 'Meat & Greet', 'Boucherie des Érables'],
 'physio': ['Back in the Saddle Physio', 'Physio du Glen', 'Good Knees', 'Physio Plein Élan', 'The Stretch', 'Physio Rive Est'],
 'optician': ['Clear Path Optical', 'Lunetterie du Glen', 'Four Eyes', 'Vue sur la Rivière', 'The Spectacle Shop', 'Lunetterie Belle Vue'],
 'vet': ['Paws & Pedals Vet', 'Vétérinaire du Glen', 'The Wagging Tail Clinic', 'Clinique Poils et Plumes', 'Heron Hollow Vet', 'Vétérinaire Bon Chien'],
 'bike_shop': ['Glen Chain & Gear', 'Vélo du Glen', 'The Wheel Deal', 'Cycles Voyageur', 'Two Tired Bikes', 'Atelier Roue Libre', 'Spoke Folk'],
 'books': ['Chapter & Verse', 'Librairie du Glen', 'The Dog-Eared Page', 'Librairie Mots et Merveilles', 'Spine & Leaf', 'Librairie Rive Est'],
 'clothes': ['Threads on the Glen', 'Boutique Belle Saison', 'The Toque Shop', 'Mode du Quartier', 'Layer Up', 'Boutique Fil d’Orléans'],
 'thrift': ['Second Spin Thrift', 'Friperie du Glen', 'Twice Loved', 'Friperie Deuxième Vie', 'The Hand-Me-Down', 'Friperie Trouvailles'],
 'shoes': ['Sole Mates', 'Chaussures du Glen', 'The Boot Room', 'Au Bon Pas', 'Heel & Toe', 'Chaussures Grand Pied'],
 'florist': ['Petal Pusher', 'Fleuriste du Glen', 'The Trillium Stand', 'Fleurs de la Rive', 'Stem & Spoke', 'Fleuriste Mille Pétales'],
 'pet': ['The Fetching Post', 'Animalerie du Glen', 'Whisker Lane', 'Animalerie Pattes et Cie', 'Bark Avenue', 'Le Coin des Bêtes'],
 'repair': ['The Mending Post', 'Atelier du Coin', 'Fix & Stitch', 'Atelier Réparetout', 'Good as New', 'Le Rafistoleur'],
 'ice_cream': ['The Double Scoop', 'Crèmerie du Glen', 'Brain Freeze', 'Crèmerie Belle Boule', 'Cone Voyage', 'La Vache qui Roule'],
 'alcohol': ['The Bottle Portage', 'Cave du Glen', 'Hops & Grapes', 'Le Cellier du Quartier', 'Cork & Spoke', 'La Bonne Bouteille'],
 'toys': ['The Toy Canoe', 'Jouets du Glen', 'Blocks & Bikes', 'Jouets Mille Jeux', 'Pogo & Pals', 'Le Coffre à Jouets'],
 'cowork': ['The Shared Desk', 'Espace du Glen', 'Work From Here', 'Atelier Commun', 'The Common Room', 'Bureau du Quartier']}
HALLS = ['Heron Hall', 'Salle des Érables', 'The Glen Commons', 'Maison du Voisinage', 'Voyageur Hall', 'Salle du Portage', 'Riverbend Hall', 'La Grande Salle', 'The Gathering Place', 'Salle de la Rivière', 'Trillium Hall', 'Maison des Voisins', 'Cardinal Commons', 'Salle Belle Rive', 'Lantern Hall', 'Salle du Couvent']
called = {}
def fun(trade, road, key):
    """A name for a shop of this trade: one that no shop has yet, and once all are taken, the one whose namesake is farthest away."""
    L = FUN.get(trade)
    if not L: return ''
    k = int(draw(key, 'name') * len(L)); x, z = (float(v) for v in key.split(','))
    n = max((L[(k + j) % len(L)] for j in range(len(L))), key=lambda n: min((math.hypot(x - a, z - b) for a, b in called.get(n, [])), default=1e9))
    called.setdefault(n, []).append((x, z)); return n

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
    if b['kind'] not in HOUSE or b['hide'] or b['shops'] or not 40 < g.area < 450 or not ride.contains(g.centroid): continue
    w, t, n, dist = front(g)
    if dist > 45: continue
    c = g.centroid; ds = min(math.hypot(c.x - x, c.y - z) for _, x, z in STATIONS); main = w['kind'] in MAIN
    near = max(math.exp(-ds / 450), .7 if main else 0)
    houses.append(dict(i=i, g=g, w=w, t=t, n=n, main=main, ds=ds, key=draw(b['id']) - .55 * near))
houses.sort(key=lambda h: h['key'])
for k, h in enumerate(houses): h['at'] = 100 * (k + .5) / len(houses)      # the share at which this house goes
going = [h for h in houses if h['at'] <= SHARE]

# ---------- three neighbours on one street: the places where a community hall and its square can go
root = {h['i']: h['i'] for h in houses}
def find(a):
    while root[a] != a: root[a] = root[root[a]]; a = root[a]
    return a
ht = STRtree([h['g'] for h in houses])
for h in houses:
    for j in ht.query(h['g'].buffer(7)):
        o = houses[int(j)]
        if o['i'] <= h['i'] or o['g'].distance(h['g']) > 7: continue
        same = (h['w']['name'] and h['w']['name'] == o['w']['name']) or h['w']['id'] == o['w']['id']
        dx, dz = o['g'].centroid.x - h['g'].centroid.x, o['g'].centroid.y - h['g'].centroid.y
        if same and abs(h['t'][0] * o['t'][0] + h['t'][1] * o['t'][1]) > .95 and abs(dx * h['n'][0] + dz * h['n'][1]) < 5 and h['n'][0] * o['n'][0] + h['n'][1] * o['n'][1] > .8: root[find(o['i'])] = find(h['i'])
groups = {}
for h in houses: groups.setdefault(find(h['i']), []).append(h)
green = [Polygon(p['ring']).buffer(0) for p in d['parks'] if p['kind'] in ('park', 'playground', 'pitch', 'recreation_ground')]; gtree = STRtree(green)
sites = []
for G in groups.values():
    t = G[0]['t']; G.sort(key=lambda h: h['g'].centroid.x * t[0] + h['g'].centroid.y * t[1])
    for k in range(0, len(G) - 2, 3):
        run = G[k:k + 3]
        if any(run[j + 1]['g'].distance(run[j]['g']) > 7 for j in range(2)): continue
        c = run[1]['g'].centroid; near = float(green[int(gtree.nearest(c))].distance(c)) if green else 999
        sites.append(dict(run=run, x=c.x, z=c.y, good=near < 90 or any(h['main'] for h in run)))
pool = [s for s in sites if s['good']] if sum(s['good'] for s in sites) >= 24 else sites
mid = ride.centroid; order = []
if pool:
    order = [min(pool, key=lambda s: math.hypot(s['x'] - mid.x, s['z'] - mid.y))]          # the first in the middle, each next one as far from the others as can be
    while len(order) < min(40, len(pool)):
        order.append(max((s for s in pool if s not in order), key=lambda s: min(math.hypot(s['x'] - o['x'], s['z'] - o['z']) for o in order)))
HUBS = max(3, round(SHARE / 100 * 12)) if SHARE > 0 else 0

# ---------- what a new building must keep clear of
def keep_clear(gone):
    block = [F[i].buffer(2) for i in range(len(B)) if i not in gone and not F[i].is_empty]; hard = []
    for w in ways:
        if w['bridge'] or w['tunnel']: continue
        hard.append(LineString(w['p']).buffer((float(w['w']) or 2) / 2 + (1.5 if w['kind'] in STREET or w['kind'] == 'motorway' else .5), cap_style=2))
    for r in d['sidewalks']:
        if len(r[0]) > 2: hard.append(Polygon(r[0], r[1:]).buffer(0))
    away = {B[i]['id'] for i in gone}                              # a house that goes takes its driveway with it (suburb.py)
    for k in ('water', 'lots'):
        for q in d[k]:
            if q.get('house') not in away or q.get('house') is None: hard.append(Polygon(q['ring']).buffer(0))
    for p in d['parks']: hard.append(Polygon(p['ring'], p.get('holes') or []).buffer(0))
    for r in d['rails']: hard.append(LineString(r['p']).buffer(8))
    hard = [g for g in hard if not g.is_empty]
    return STRtree([g for g in block if not g.is_empty] + hard), STRtree([F[i] for i in range(len(B)) if i not in gone and not F[i].is_empty]), STRtree(hard)
placed = []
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
def frame(run):
    O = run[0]['g'].centroid; t, n = axes(run[0]); loc = lambda x, z: ((x - O.x) * t[0] + (z - O.y) * t[1], (x - O.x) * n[0] + (z - O.y) * n[1])
    pts = [loc(x, z) for h in run for x, z in h['g'].convex_hull.exterior.coords]; u0, u1 = min(p[0] for p in pts), max(p[0] for p in pts); v0, v1 = min(p[1] for p in pts), max(p[1] for p in pts)
    at = lambda u, v: (O.x + u * t[0] + v * n[0], O.y + u * t[1] + v * n[1]); rect = lambda a, b, c, e: Polygon([at(u, v) for u, v in ((a, c), (b, c), (b, e), (a, e))])
    return u0, u1, v0, v1, at, rect
def street_first(g, h):
    """The corners of an outline, beginning with the side on the street."""
    c = list(g.exterior.coords)[:-1]; O = h['g'].centroid; n = h['n']; N = len(c)
    k0 = min(range(N), key=lambda k: ((c[k][0] + c[(k + 1) % N][0]) / 2 - O.x) * n[0] + ((c[k][1] + c[(k + 1) % N][1]) / 2 - O.y) * n[1] - .02 * math.hypot(c[(k + 1) % N][0] - c[k][0], c[(k + 1) % N][1] - c[k][1]))
    return [[round(x, 2), round(z, 2)] for x, z in c[k0:] + c[:k0]]
def record(id_, kind, ring, first, base, H, levels, colour, shops, hide=0, name='', lobby=0):
    if Polygon(ring).exterior.is_ccw != Polygon(first['parts'][0]['r']).exterior.is_ccw: ring = [ring[0]] + ring[:0:-1]
    return {'id': id_, 'lv': 0, 'name': name, 'kind': kind, 'seed': int(draw(first['id'], 'seed') * 65535), 'base': base, 'h': H, 'levels': levels, 'hide': hide, 'known': 0, 'style': 1, 'colour': colour, 'glass': None, 'roof': None,
            'shopStreet': '', 'lobby': lobby, 'rail': '', 'material': '', 'shops': shops, 'parts': [{'r': ring, 'h': [], 'y': 0, 'p': [[H, 0, 0]], 'm': 0, 'n': 0, 'g': 0, 'w': None}]}

new, out, kept, shop_n, homes_new, homes_old, halls = [], set(), 0, 0, 0, 0, 0; todo = []
T = d['things']
for k in ('bench', 'table', 'patio', 'rack'): T.setdefault(k, [])

# ---------- the larger places: a rink, a pool, a gymnasium, a cinema... on two lots side by side, homes above those that are indoors
BIG = [('rink', 1, ['Blue Line Arena', 'Aréna des Flocons', 'Frozen Pond Arena', 'Patinoire du Nord']), ('pool', 1, ['The Deep End', 'Piscine des Nénuphars', 'Cannonball Pool', 'Bassin des Castors']),
       ('sports_hall', 1, ['Hoop House', 'Gymnase du Rebond', 'The Field House', 'Gymnase des Voyageurs']), ('cinema', 1, ['The Popcorn Palace', 'Ciné-Quartier', 'Matinee House', 'Cinéma du Coin']),
       ('theatre', 1, ['Footlights Playhouse', 'Théâtre de la Ruelle', 'The Second Act', 'Scène du Voisinage']), ('climbing', 1, ['Chalk & Rope', 'Escalade Le Rocher', 'The Overhang', 'Paroi du Glen']),
       ('bowling', 1, ['Ten Pin Alley', 'Salon de Quilles Abat', 'Gutter Ball Lanes', 'Quilles du Quartier']), ('basketball', 0, ['Rim Rattler Court', 'Terrain du Panier', 'Swish Court', 'Terrain des Trois-Points']),
       ('pickleball', 0, ['Dink Yard', 'Terrains du Cornichon', 'The Kitchen Courts', 'Terrains de la Volée'])]
EACH = 4
def big_sites():
    cand = []
    for G in groups.values():
        for k in range(len(G) - 1):
            run = [G[k]]
            while len(run) < 5 and k + len(run) < len(G) and G[k + len(run)]['g'].distance(run[-1]['g']) <= 7:
                run.append(G[k + len(run)]); u0, u1 = frame(run)[:2]
                if u1 - u0 >= 24: break
            if len(run) < 2: continue
            u0, u1 = frame(run)[:2]
            if not 24 <= u1 - u0 <= 42: continue
            c = unary_union([h['g'] for h in run]).centroid; cand.append(dict(run=run, x=c.x, z=c.y))
    return cand
bigs = 0; big_homes = 0; taken = set()
if SHARE > 0:
    cand = big_sites(); bt_i = [i for i in range(len(B)) if not F[i].is_empty]; bt = STRtree([F[i].buffer(2) for i in bt_i]); hard0 = keep_clear(set())[2]
    drive = {}
    for q in d['lots']:
        if q.get('house') is not None: drive.setdefault(q['house'], []).append(Polygon(q['ring']).buffer(.05))
    def fits(g, run):
        own = {h['i'] for h in run}; mine = [q for h in run for q in drive.get(B[h['i']]['id'], [])]
        if not ride.contains(g) or any(p.distance(g) < 3 for p in placed): return False
        if any(bt_i[int(j)] not in own and bt.geometries[int(j)].intersects(g) for j in bt.query(g)): return False
        return not any(hard0.geometries[int(j)].intersects(g) and not any(m.covers(hard0.geometries[int(j)]) for m in mine) for j in hard0.query(g))
    # Where each goes: the sorts take turns, four rounds; each takes the site that brings the houses nearest to its sort (the sum over
    # the houses of the squared distance to the nearest one), 150 m or more from the sites already taken, so that they do not bunch up.
    import numpy as np
    ok = []
    for c in cand:
        u0, u1, v0, v1, at, rect = frame(c['run']); c['g'] = next((q for q in (rect(u0, u1, v0, v0 + depth) for depth in (26, 22, 19)) if fits(q, c['run'])), None)
        if c['g'] is not None: ok.append(c)
    HP = np.array([[h['g'].centroid.x, h['g'].centroid.y] for h in houses]); SP = np.array([[c['x'], c['z']] for c in ok]); DD = ((HP[:, None, :] - SP[None, :, :]) ** 2).sum(2)
    alive = np.ones(len(ok), bool); cur = [np.full(len(HP), 4e6) for _ in BIG]; chosen = []
    for nth in range(EACH):
        for k in range(len(BIG)):
            if not alive.any(): break
            tot = np.minimum(cur[k][:, None], DD).sum(0); tot[~alive] = np.inf; j = int(tot.argmin()); s = ok[j]
            s['what'] = BIG[k]; s['nth'] = nth; chosen.append(s); cur[k] = np.minimum(cur[k], DD[:, j]); taken |= {h['i'] for h in s['run']}
            alive &= ((SP - SP[j]) ** 2).sum(1) >= 150 ** 2
    for s in chosen:
        kind, indoor, names = s['what']; run = s['run']; ids = {h['i'] for h in run}; u0, u1, v0, v1, at, rect = frame(run); W = u1 - u0; first = B[run[0]['i']]; base = min(B[h['i']]['base'] for h in run); g = s['g']
        if not indoor: g = rect(u0 + 1, u1 - 1, v0 + 1, v0 + 1 + (17.5 if kind == 'pickleball' else min(16, (W - 2) / 1.3)))
        name = names[s['nth'] % len(names)]
        if indoor:
            levels = 6 if draw(first['id'], 'tall') < .5 else 5; H = round(6 + (levels - 1) * STOREY + PARAPET, 2); ring = street_first(g, run[0]); a, b = ring[0], ring[1]
            new.append(record('big-' + first['id'], 'apartments', ring, first, base, H, levels, BRICK[int(draw(first['id'], 'brick') * len(BRICK))], [[round((a[0] + b[0]) / 2, 2), round((a[1] + b[1]) / 2, 2), 'other', name, kind]], name=name, lobby=1))
            n_ = max(1, round(g.area * .8 / HOME)) * (levels - 1); homes_new += n_; big_homes += n_; shop_n += 1
            for j in (-1, 1):
                x, z = at((u0 + u1) / 2 + j * 4, v0 - 1.6); T['rack'].append([round(x, 2), round(z, 2), 0, 'rack', ''])
        else:
            d['parks'].append({'id': 'court-' + first['id'], 'kind': 'pitch', 'name': name, 'surface': 'asphalt', 'sport': kind, 'ring': [[round(x, 2), round(z, 2)] for x, z in list(g.exterior.coords)[:-1]], 'holes': []})
            for j in range(3):
                x, z = at(u0 + 3 + j * 2.2, v0 - .4); T['bench'].append([round(x, 2), round(z, 2), None, 1])
            x, z = at(u1 - 3, v0 - .4); T['rack'].append([round(x, 2), round(z, 2), 0, 'rack', ''])
        placed.append(g); out |= ids; homes_old += len(run); bigs += 1
    going = [h for h in going if h['i'] not in taken]

# ---------- the community halls and their squares
for s in order:
    if halls >= HUBS: break
    run = s['run']; ids = {h['i'] for h in run}
    if ids & taken: continue
    btree, raw, hard = keep_clear({h['i'] for h in going} | taken | ids)
    u0, u1, v0, v1, at, rect = frame(run); W = u1 - u0; depth = min(20, max(v1 - v0, 15)); hall = rect(u0, u0 + W * .48, v0, v0 + depth)
    if not ride.contains(hall) or any(btree.geometries[int(j)].intersects(hall) for j in btree.query(hall)) or any(p.distance(hall) < 3 for p in placed): continue
    sq = rect(u0 - 1, u1 + 1, v0 - 7, v0 + depth + 2)
    for j in hard.query(sq): sq = sq.difference(hard.geometries[int(j)])
    for j in raw.query(sq): sq = sq.difference(raw.geometries[int(j)].buffer(1.5))
    sq = sq.buffer(-.4).buffer(.4); sq = max(sq.geoms, key=lambda g: g.area) if sq.geom_type == 'MultiPolygon' else sq
    if sq.is_empty or sq.area < 250: continue
    first = B[run[0]['i']]; ring = street_first(hall, run[0]); e0, e1 = at(u0 + W * .48, v0 + depth * .3), at(u0 + W * .48, v0 + depth * .7)      # the cafe opens on the square
    new.append(record('hall-' + first['id'], 'civic', ring, first, min(B[h['i']]['base'] for h in run), 9.2, 2, 0xb9a57e, [[round((e0[0] + e1[0]) / 2, 2), round((e0[1] + e1[1]) / 2, 2), 'cafe', '', '']], name=HALLS[halls % len(HALLS)], lobby=1))
    d['parks'].append({'id': 'square-' + first['id'], 'kind': 'plaza', 'name': '', 'surface': 'paving_stones', 'sport': '', 'ring': [[round(x, 2), round(z, 2)] for x, z in list(sq.exterior.coords)[:-1]], 'holes': []})
    inside = lambda u, v: sq.buffer(-1).contains(Point(at(u, v)))
    x0 = u0 + W * .48
    for j in range(4):                                             # tables before the cafe, benches round the square, tables at its back, racks at the street
        u, v = x0 + 2.2, v0 + depth * (.25 + .17 * j)
        if inside(u, v): T['patio'].append([round(at(u, v)[0], 2), round(at(u, v)[1], 2), 0])
    for j in range(5):
        u, v = x0 + 5 + (u1 - x0 - 6) * j / 4, v0 + depth
        if inside(u, v): T['bench'].append([round(at(u, v)[0], 2), round(at(u, v)[1], 2), None, 1])
    for j in range(3):
        u, v = u1 - 1.5, v0 + depth * (.2 + .3 * j)
        if inside(u, v): T['bench'].append([round(at(u, v)[0], 2), round(at(u, v)[1], 2), None, 1])
    for j in range(3):
        u, v = x0 + 7 + (u1 - x0 - 10) * j / 2, v0 + depth * .62
        if inside(u, v): T['table'].append([round(at(u, v)[0], 2), round(at(u, v)[1], 2)])
    for j in range(2):
        u, v = x0 + 4 + j * 1.2, v0 - 2
        if inside(u, v): T['rack'].append([round(at(u, v)[0], 2), round(at(u, v)[1], 2), 0, 'rack', ''])
    placed.append(hall); taken |= ids; out |= ids; halls += 1; homes_old += 3; shop_n += 1
going = [h for h in going if h['i'] not in taken]; gone = {h['i'] for h in going} | taken
btree, raw, hard = keep_clear(gone)
def free(g): return ride.contains(g) and not any(btree.geometries[int(j)].intersects(g) for j in btree.query(g)) and not any(p.distance(g) < 3 for p in placed)
def tight(g):
    """Room for a building that stands wall to wall with its neighbours, as the houses before it did."""
    q = g.buffer(-.3)
    return ride.contains(g) and not any(raw.geometries[int(j)].intersects(q) for j in raw.query(q)) and not any(p.intersects(q) for p in placed)

# ---------- the apartment buildings, one on each lot
going.sort(key=lambda h: h['at'])
for h in going:
    first = B[h['i']]; u0, u1, v0, v1, at, rect = frame([h]); W = u1 - u0; want = 150 + 60 * draw(first['id'], 'size'); best = None
    for e in (.75, 0):
        for a in (want, want * .9, 150):
            depth = min(22, max(11, a / (W + 2 * e))); g = rect(u0 - e, u1 + e, v0, v0 + depth)
            if free(g): best = g; break
        if best: break
    if not best:
        for depth in (min(22, max(11, 150 / W)), v1 - v0):
            g = rect(u0, u1, v0, v0 + depth)
            if tight(g): best = g; break
    if not best:
        q = h['g'].convex_hull
        if ride.contains(q) and q.area > 60: best = q
    if not best: kept += 1; continue
    placed.append(best); close = h['ds'] < 600
    levels = 4 if draw(first['id'], 'high') < (.6 if h['main'] or close else .2) else 3; st = 1 if h['main'] else 1 + int(draw(first['id'], 'shop') * 100); shop = st <= SHOPS      # st: the ride shows these shops when its menu asks for at least this share (src/density.js)
    H = round((GROUND_SHOP + (levels - 1) * STOREY if shop else levels * STOREY) + PARAPET, 2); ring = street_first(best, h); shops = []
    if shop:
        a, b = ring[0], ring[1]; L = math.hypot(b[0] - a[0], b[1] - a[1]); k = max(1, round(L / 8))
        for j in range(k):
            f = (j + .5) / k; shops.append([round(a[0] + (b[0] - a[0]) * f, 2), round(a[1] + (b[1] - a[1]) * f, 2), 'other', '', '']); todo.append((st, draw(first['id'], 'order%d' % j), shops[-1], h['w']['name'] or ''))
        shop_n += k
    new.append(record('infill-' + first['id'], 'apartments', ring, first, first['base'], H, levels, BRICK[int(draw(first['id'], 'brick') * len(BRICK))], shops, hide=100 + st if shop else 0))
    out.add(h['i']); homes_old += 1; homes_new += min(8, max(2, max(1, round(best.area * .8 / HOME)) * (levels - (1 if shop else 0))))

# Which shop is what: the shops that open first (main streets, then by the share at which the menu shows them) choose first, and each
# takes the trade that is missing most where it stands: the one whose nearest shop is farthest away, measured in its own spacing.
have = {t: [] for t, _, _ in TRADES}
for i, b in enumerate(B):
    if i in out: continue
    for q in b['shops']:
        t = SAME.get(q[4], q[4]) or q[2]
        if t in have: have[t].append((q[0], q[1]))
for st, _, q, road in sorted(todo, key=lambda o: o[:2]):
    best = max(TRADES, key=lambda T: (min((math.hypot(q[0] - x, q[1] - z) for x, z in have[T[0]]), default=1e5) / T[2], draw('%s,%s' % (q[0], q[1]), T[0])))
    q[2], q[4] = best[1], best[0]; have[best[0]].append((q[0], q[1])); q[3] = fun(best[0], road, '%s,%s' % (q[0], q[1]))
gone = {B[i]['id'] for i in out}; d['lots'] = [l for l in d['lots'] if l.get('house') not in gone]  # the driveways of the houses that went (suburb.py)
d['buildings'] = [b for i, b in enumerate(B) if i not in out] + new
if placed:
    pt = STRtree(placed); d['trees'] = [q for q in d['trees'] if not any(placed[int(j)].distance(Point(q[0], q[1])) < 1.5 for j in pt.query(Point(q[0], q[1]).buffer(1.5)))]
json.dump(d, open(DST, 'w'), separators=(',', ':'))
S = dict(share=SHARE, shops=SHOPS, houses=len(houses), replaced=len(out), buildings=len(new) - halls - sum(1 for b in new if b['id'].startswith('big-')), halls=halls, bigs=bigs, bigHomes=big_homes, homesBefore=len(houses), homesAfter=len(houses) - homes_old + homes_new, shopUnits=shop_n, keptForLackOfRoom=kept)
print(json.dumps(S))
if len(sys.argv) > 5: json.dump(S, open(sys.argv[5], 'w'))
