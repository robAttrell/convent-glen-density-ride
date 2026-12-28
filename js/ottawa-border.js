// Written by tools/build-border.mjs from OpenStreetMap (© OpenStreetMap contributors, ODbL): the border between Ottawa and Gatineau, from west to east, as [x, z] in metres.
export const BORDER = [[9693,-6099],[9885,-6239],[9988,-6347],[10231,-6566],[10476,-6762],[10594,-6845],[10725,-6919],[10880,-6986],[11266,-7110],[11433,-7185],[11626,-7314],[12208,-7765],[12456,-7941],[13064,-8267]];

/** Which city a place is in: the border runs down the river, Gatineau lies north of it. */
export function cityAt(x, z) {
  const last = BORDER.length - 1, ring = [...BORDER, [BORDER[last][0], -1e5], [BORDER[0][0], -1e5]]; let north = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) if (ring[i][1] > z !== ring[j][1] > z && x < (ring[j][0] - ring[i][0]) * (z - ring[i][1]) / (ring[j][1] - ring[i][1]) + ring[i][0]) north = !north;
  return north ? 'Gatineau' : 'Ottawa';
}
