// Winter upkeep, a what-if like the rest: streets, sidewalks, pathways and everything this ride adds to them are ploughed.
// Not to bare pavement: some snow is left in streaks and patches, and what lies beneath stays readable. Off: the engine's own winter,
// in which about half of the pathways are left under the snow and sidewalks are only trodden.
/* how much of the snow stays on a ploughed surface: a thin film, and streaks where the blade left some (snN: the snow noise of src/light/chunks.js) */
const LEFT = '( .1 + .5 * smoothstep( .5, .72, snN( lW.xz * .8 ) * .6 + snN( lW.xz * 3.7 ) * .4 ) )';
export const plow = {
  on: 1, u: { value: 1 }, mats: new Map(),
  /** A material of something that lies on the ground and is cleared. green: its vertex colours hold lawn too, which keeps its snow. */
  add(m, green = false) { this.mats.set(m, green ? `mix( ${LEFT}, 1., step( vColor.r + .05, vColor.g ) )` : LEFT); if (this.on) m.defines = { ...m.defines, SNOW_MASK: this.mats.get(m) }; return m; },
  set(on) { this.on = on ? 1 : 0; this.u.value = this.on; for (const [m, mask] of this.mats) { m.defines = { ...m.defines }; if (this.on) m.defines.SNOW_MASK = mask; else delete m.defines.SNOW_MASK; m.needsUpdate = true; } },
};
