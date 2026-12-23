// AU REVOIR - the pop-up unfold for unlocking (and the opening of the garden), after popup-experiment/popup-anim.js (the
// garden intro the user liked): the ground's colour spreads first; then, at each spot, the house pops up, the hills rise
// sheet by sheet, the bridge folds up, trees, bushes, stones (sheet by sheet), props, reeds, and every flower on its own
// stem, each on a ~12 % overshoot spring. Here the timing also follows a wave from the origin (the dog), the speed of the
// ground's colour spreading, so each spot unfolds right after its colour arrives. Locked = every piece lying flat.
export const spring = (u) => (u <= 0 ? 0 : u >= 2.4 ? 1 : 1 - Math.exp(-5 * u) * Math.cos(7.5 * u));
export const ease = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : 1 - Math.pow(1 - u, 3));
export const START = { house: 0.7, terrain: 1.2, bridge: 1.5, tree: 1.75, bush: 2.3, stone: 2.35, prop: 2.55, reed: 2.75, pad: 2.8, flower: 2.9 };   // popup-anim.js T
export const DUR = { house: 0.85, tree: 0.75, bush: 0.6, prop: 0.55, reed: 0.5, flower: 0.45, bridge: 0.8 };
export const WAVE = 45;   // units per second: the ground's colour front (and the wave the pieces follow)
// pieces lie toward the camera (+z): from the fixed 38-degree view a piece lying back looks almost like a standing one,
// so the fold barely showed; lying forward, every piece sweeps through the whole arc as it pops up
export const FOLD_DIR = 1;
const HALF_PI = Math.PI / 2 * FOLD_DIR;

/** remember a piece's built pose (the open state) */
export function pieceOf(o, x, z, kind) {
  return { o, x, z, kind, y0: o.position.y, rx0: o.rotation.x, kids: o.children.map((c) => ({ c, y0: c.position.y, rx0: c.rotation.x })) };
}
/** u: seconds since this piece's start (null = open, exactly as built; -1 = folded flat / under the page) */
export function pose(p, u) {
  const { o, kind } = p, open = u == null;
  if (kind === 'terrain') o.position.y = open ? p.y0 : -0.6 + (p.y0 + 0.6) * ease(u / 0.55);
  else if (kind === 'stone') p.kids.forEach(({ c, y0 }, i) => { c.position.y = open ? y0 : y0 - 0.9 + 0.9 * ease((u - i * 0.09) / 0.35); });
  else if (kind === 'pad') o.position.y = open ? p.y0 : p.y0 - 0.3 + 0.3 * ease(u / 0.4);
  else if (kind === 'bridge' && o.userData.follow) o.userData.follow(open ? 1 : Math.min(1, spring(u / DUR.bridge)));
  else if (kind === 'flower') p.kids.forEach(({ c, rx0 }, i) => { c.rotation.x = open ? rx0 : rx0 + (1 - spring((u - i * 0.06) / DUR.flower)) * HALF_PI; });
  else o.rotation.x = open ? p.rx0 : p.rx0 + (1 - spring(u / (DUR[kind] ?? 0.55))) * HALF_PI;
}
/** the start time of a piece in an unfold from (ox, oz) */
export const startOf = (p, ox, oz) => (START[p.kind] ?? START.prop) - 0.55 + Math.hypot(p.x - ox, p.z - oz) / WAVE + (p.kind === 'terrain' ? p.y0 * 1.3 : 0);
/** how long a piece takes to settle after its start */
export const settleOf = (p) => (p.kind === 'flower' ? p.kids.length * 0.06 + DUR.flower * 2.4 : p.kind === 'stone' ? p.kids.length * 0.09 + 0.35 : (DUR[p.kind] ?? 0.55) * 2.4);
/** the ground reveal radius t seconds after the start (a soft start) */
export const revealR = (t) => (t <= 0 ? 0 : WAVE * (t < 0.35 ? t * t / 0.7 : t - 0.175));
