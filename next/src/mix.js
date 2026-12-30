// What if: how much of each way of getting about there is. 1 is the ride as it was; 0 is none; 2 is twice as much.
// cars: what drives; parked: cars at the kerb, in lots and on driveways (laid once, so a change loads the ride afresh);
// bikes: riders on streets and pathways; walkers: people on foot. Kept in the browser.
const KEY = 'pedal-ottawa-mix', BLANK = { cars: 1, parked: 1, bikes: 1, walkers: 1 };
let kept = {}; try { kept = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* then the ride is as it was */ }
export const mix = { ...BLANK }; for (const k in BLANK) if (Number.isFinite(+kept[k])) mix[k] = Math.max(0, Math.min(2, +kept[k]));
/** What if: the speed limit on the widened pathways, km/h. 20 is what Ottawa posts on its pathways today; the others are invented. It only counts while the wide paths are switched on (amenity.js keeps `wide`). */
export const LIMITS = [20, 30, 40, 50]; mix.limit = LIMITS.includes(+kept.limit) ? +kept.limit : 20; mix.wide = 0;
/** How much faster than today people ride on the pathways. */
export const pace = () => mix.wide ? mix.limit / 20 : 1;
/** As the ride was loaded: parked cars only change with a new load. */
export const loaded = { ...mix };
export const keepMix = () => { try { localStorage.setItem(KEY, JSON.stringify(mix)); } catch { /* until the page closes */ } };
