// Where a ride can start: name, French name, metres east and north (UTM 18N), and which way to look (compass).  On the map names that would lie on each
// other are left out, those further down the list first.
import { utmToWorld } from '../ours/js/ottawa-frame.js';
export const STARTS = [
  // Convent Glen North and Orléans Wood: streets from the City's road centrelines, parks from its parks list
  ['Voyageur Drive', 'Promenade Voyageur', 457126, 5036347, 90],
  ['Jeanne d’Arc Boulevard North', 'Boulevard Jeanne-d’Arc Nord', 457128, 5035774, 0],
  ['Fortune Drive', 'Promenade Fortune', 457439, 5035415, 90],
  ['Vineyard Drive', 'Promenade Vineyard', 457169, 5035298, 270],
  ['Orléans Boulevard', 'Boulevard d’Orléans', 458257, 5035893, 0],
  ['Bilberry Drive', 'Promenade Bilberry', 458704, 5036169, 90],
  ['Hiawatha Park Road', 'Chemin Hiawatha Park', 457194, 5036682, 0],
  ['Voyageur Park', 'Parc Voyageur', 456688, 5036054, 0],
  ['Terry Fox Park', 'Parc Terry Fox', 457792, 5035842, 90],
  ['Décarie Park', 'Parc Décarie', 458620, 5036884, 90],
  ['Champlain Street', 'Rue Champlain', 459423, 5036578, 0],
].map(([name, fr, E, N, yaw]) => { const p = utmToWorld(E, N); return { name, fr, x: p.x, z: p.z, yaw }; });
