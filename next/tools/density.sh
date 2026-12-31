#!/bin/sh
# One map of the what-if: next/tools/density.sh <share of the houses, 0-100> [share of the new buildings built for shops, default 50]
# Writes next/data/d<share>/ (map.z, far.z, b/), which the ride loads with ?density=<share> or from its menu. See next/tools/infill.py for all that is assumed.
# Needs the whole map built once before (gather.mjs and what comes before it): it reads tools/data/cache/wide/ottawa.json.
set -e
cd "$(dirname "$0")/../.."; ROOT=$(pwd); S=$1; SHOPS=${2:-50}; REAL=${OTTAWA_CACHE:-$ROOT/tools/data/cache}; C=${TMPDIR:-/tmp}/density/$S
rm -rf "$C"; mkdir -p "$C/wide/built"
for f in "$REAL"/*; do [ "$(basename "$f")" = wide ] || ln -s "$f" "$C/"; done
for f in "$REAL"/wide/*; do case "$(basename "$f")" in ottawa.json|built) ;; *) ln -s "$f" "$C/wide/";; esac; done
for f in fronts.json lines.json; do [ -f "$REAL/wide/built/$f" ] && cp "$REAL/wide/built/$f" "$C/wide/built/"; done
mkdir -p "$ROOT/next/data/d$S"
python3 next/tools/infill.py "$S" "$SHOPS" "$REAL/wide/ottawa.json" "$C/wide/ottawa.json" "$ROOT/next/data/d$S/summary.json"
export OTTAWA_CACHE="$C"
python3 next/tools/build_map.py
node next/tools/ice.mjs
node next/tools/ground.mjs
node next/tools/split.mjs "$ROOT/next/data/d$S"
rm -f "$ROOT/next/data/d$S/ice.js"
# the address book and the street features of this share (next/src/amenity.js)
python3 next/tools/places.py "$C/wide/ottawa.json" "$ROOT/next/data/d$S/places.txt"
# the calmer streets the ride can switch on over this share (next/src/calm.js)
python3 next/tools/calm.py "$C/wide/ottawa.json" "$ROOT/next/data/d$S/calm.txt"
# what every share comes to, for the menu: the ride reads next/data/density.json
python3 -c "import json,glob; L=sorted((json.load(open(f)) for f in glob.glob('next/data/d*/summary.json')), key=lambda o: o['share']); json.dump(L, open('next/data/density.json', 'w'))"
