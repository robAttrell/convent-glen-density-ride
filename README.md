# Convent Glen North: what-if density ride

A bike ride through Convent Glen North, a suburb in Orléans (Ottawa), in 3D in the browser. You ride the neighbourhood as it is mapped
today, then move sliders to see what it could look like with gentle density: low-rise apartments in place of some houses, shops on the
ground floor, community halls, more buses, better paths.

It is a model for conversation, not a plan. Everything the sliders add is invented and the ride says so wherever it names it.

**Ride it:** https://robattrell.github.io/convent-glen-density-ride/ (a recent browser with WebGL 2; if it is slow, pick Medium or Low
under Graphics in the menu). The page is in English and French.

## Where it came from

This is a fork of **[Pedal Ottawa 3D](https://github.com/Etienne-Lefebvre/pedal-ottawa-3d)** by Etienne Lefebvre, a 1:1 bike ride through
central Ottawa built from open data. All of the ride itself (the streets, relief, buildings, light, traffic, people, sound and the map
pipeline) is that project's work, and it carries on from the projects before it:

- the engine is [Boris Bikes](https://github.com/terminum-labs/boris-bikes), a ride through London (MIT licence);
- before that came Slop Ottawa, a port of [Slop Geneva](https://github.com/emmanpi/slop-geneva) by emmanpi, built on
  [Slop Zürich](https://github.com/colorfield/slop-zurich) by colorfield and [Slop New York](https://github.com/mrdoob/slop-newyork) by mrdoob;
- 3D by [three.js](https://threejs.org).

The idea of pointing the ride at Orléans comes from that project's own [ORLEANS_PROMPT.md](ORLEANS_PROMPT.md). Its original README, with
everything about the Ottawa ride and its data, is kept as [PEDAL_OTTAWA_README.md](PEDAL_OTTAWA_README.md). None of those authors has any
part in this fork or its what-if.

The fork was made by [robAttrell](https://github.com/robAttrell), working with Claude Code (Anthropic), in December 2026.

## What this fork adds

**The map.** The same pipeline, pointed at Convent Glen North: about 2,900 detached houses plus townhouse rows, the streets around
Jeanne d'Arc Boulevard, Orléans Boulevard, Fortune Drive and Voyageur Drive, parks, schools, churches and shops.

**What if: apartments** (menu, Ride tab). A slider from 0 to 100 % replaces that share of the detached houses with small apartment
buildings of three or four storeys and 4 to 8 homes each. At 10 %, 287 houses make way and the area goes from 2,865 homes to about
4,200; the menu gives the numbers for each step. A second choice (None, Some, Many) opens shops on their ground floors. Community halls
with a café and a paved square appear among them, and 36 larger places to gather and play, each on two lots side by side: skating
rinks, swimming pools, gymnasiums, cinemas, theatres, climbing gyms and bowling alleys under five or six storeys of homes, and
basketball and pickleball courts out of doors. There are four of each, placed so that nearly every house has one of each sort
within about 900 m, a walk of some 15 minutes. You can walk into the indoor ones.

**Everything a short walk away.** The new shops come in 36 kinds, from grocery, pharmacy, clinic, bank and hardware store to daycare,
library branch, bike shop and vet. Each new shop takes the kind that is most missing where it stands. The address book opens with a
village test for the spot you are at: which of 26 everyday needs are within a 15 minute walk. The test follows
- **Add your own places.** The address book has "Add a place here": choose a kind (a café, a clinic, a hall, a park and so on) and it is placed where your bike stands, with a sign by the street. Your places count in the village test, the directions and the address book. They are kept in your browser, not in the map, and can be removed again.
- **Walk, talk and go inside.** Stop and press E (or tap the line at the foot of the screen) to get off the bike and walk. Walk up to a passer-by to ask where they are going, where they have been and how far that is: every trip is a walk of 15 minutes or less between places of the address book. Walk up to a shop or community place to go in. The trips and the rooms are invented, and say so on screen (`next/src/foot.js`, `next/src/rooms.js`).
- **Woonerf streets.** A switch on the Streets page turns every residential street (not the larger ones, and not the collectors Voyageur, Vineyard and Fortune Drive) into a Dutch living street: brick paving, planters on alternate sides that make the way bend, humps, a blue sign at each way in, and cars held to 15 km/h. Invented, not a plan (`next/src/woonerf.js`).
- **Calmer streets, each with a switch.** `next/tools/calm.py` writes `calm.txt` beside each map and `next/src/calm.js` draws it over the map as it is: a raised crosswalk over every arm of every corner, a sidewalk along every street side that had none, Jeanne-d'Arc Boulevard and Orléans Boulevard with one lane for cars each way and a bike lane on each side behind a raised island with planters and posts, and about 5,800 more trees (none, half or all). All invented, not a plan.
- **Switches in groups and a master switch.** Every change is a toggle or a slider. The Streets page groups them (Walking, Cycling, Calm streets, Finding your way, Greenery), each group with its own switch. "All what-if changes: Off" at the top of the Ride and Streets pages puts the neighbourhood back to normal and remembers what was on.
- **Compact screen.** The map, street plate, buttons and hints are smaller while riding (Ride page: Screen). Place signs are 1.6 times the size of a real one so they can be read from the saddle.
[the village test of The New Orléans](https://theneworleans.ca/villagetest/).

**What if: getting about** (menu, Ride tab).
- Buses: OC Transpo's real timetable for the lines through the map, or 2 to 15 times as many buses, evenly spaced.
- Separate sliders for moving cars, parked cars, bikes and pedestrians, each from none to twice as many.
- A speed limit for bikes on the widened pathways: 20 km/h as posted today, or 30, 40, 50.

**Streets** (menu, Streets tab). Switches for the features of a walkable, bikeable street: clear signs for shops and community
places, wayfinding fingerposts, wide sidewalks and asphalt multi-use paths with a yellow centre line, path lighting, raised crossings,
bike parking.

**Address book** (menu). Every service and community place on the map, by category and searchable, with "Guide me" directions
while you ride.

**Houses that look like the place.** Two-storey houses with brick below and siding above, garage doors and driveways, and townhouse
rows, drawn after looking at street views of the neighbourhood. No street-view imagery is in this repository or in the ride.

## What is real and what isn't

**From data:** streets, pathways, relief, building outlines, trees, parks, the names and places of shops, churches and bus stops, and
the bus timetable.

**Assumed:** how each house looks. Which houses have two storeys and which end the garage is at are drawn by lot, not surveyed. How busy
streets, sidewalks and driveways are is a guess.

**Invented:** every apartment building, shop and hall of the what-if, the extra buses, the higher path speed limits, and every street
feature the Streets tab draws. They exist nowhere and no one has proposed them.

An unofficial project, not affiliated with the City of Ottawa, OC Transpo or the Government of Canada.

## Run it

Node 24 and Python 3.

```
npm install
node next/fetch-engine.mjs   # once: fetches the engine and three.js
npm run serve                # then open http://127.0.0.1:8777/
```

`npm test` runs the original project's tests. 26 of them describe landmarks of central Ottawa that are not on this map, and fail.

Where the fork's own code is:

| What | Where |
| --- | --- |
| Which area the map covers | `js/ottawa-frame.js`, `js/ottawa-area.js` |
| Two-storey houses and driveways | `next/tools/suburb.py`, `next/src/facade/styles/suburb_house.js` |
| Corner crosswalks, added sidewalks, extra trees | `next/tools/calm.py` (writes `calm.txt` for each map), `next/src/calm.js` |
| Boulevards as Dutch main streets: one car lane each way, red bike lanes, bus pockets, compact roundabouts | `next/src/boulevard.js` |
| Winter upkeep: streets, sidewalks and pathways ploughed, with a little snow left (Streets switch) | `next/src/plow.js` |
| The apartment infill and halls, with every assumption listed | `next/tools/infill.py` |
| One map per density step | `next/tools/density.sh`, `next/src/density.js` |
| Address book, signs, paths, lamps, crossings | `next/tools/places.py`, `next/src/amenity.js` |
| Sliders for cars, bikes, pedestrians, path speed | `next/src/mix.js` |
| Bus timetable and extra buses | `tools/fetch-ottawa-buses.py`, `next/src/buses.js` |

To publish a copy: `node next/build.mjs <folder>` then `node next/tools/bundle-density.mjs <folder>`. The `gh-pages` branch holds
that build.

## Data and licences

- Streets, buildings, shops, parks and street furniture: © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), Open Database License.
- Trees, sidewalks and other city records: City of Ottawa, [Open Data Licence](https://open.ottawa.ca/pages/open-data-licence).
- Bus timetable: OC Transpo GTFS, under the City of Ottawa's open data licence.
- Relief and tree heights: Government of Canada, [Open Government Licence – Canada](https://open.canada.ca/en/open-government-licence-canada).

The full list, with textures, models and sounds, is in the ride's menu under Credits and in
[PEDAL_OTTAWA_README.md](PEDAL_OTTAWA_README.md).

The code is under the MIT licence ([LICENSE](LICENSE)), as are Pedal Ottawa 3D, Boris Bikes and three.js.
