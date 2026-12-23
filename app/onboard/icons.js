// [ob4] (2026-12-14, user) small pencil drawings for the onboarding's favourite places and kinds of play (multi-select tiles).
// Line art in the notebook's graphite with soft watercolour fills; viewBox 0 0 64 48, no text, no external assets.
const INK = '#5d544c', GRASS = '#cfe0bd', LEAF = '#c7dcae', PINK = '#f2c6cf', LILAC = '#cdbfe6', SUN = '#f6d77e', WATER = '#bcd9e6',
  WAVE = '#7fa8bd', SAND = '#f1dfb8', WOOD = '#d9b38c', ROOF = '#b9a9d4', GINKGO = '#f3d36b', PAPER = '#fffdf7', EARTH = '#c9a27e', ROPE = '#efe2c4';
const svg = (body) => `<svg class="ob-ico" viewBox="0 0 64 48" aria-hidden="true" fill="none" stroke="${INK}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
export const ICONS = {
  // places
  field: svg(`<path d="M2 42 Q32 35 62 41 V48 H2Z" fill="${GRASS}" stroke="none"/><path d="M3 41 Q32 35 61 40"/>
    <path d="M10 37 L28 29 L50 33 L33 41 Z" fill="${PINK}"/><path d="M19 33 L41.5 37 M21 39.5 L39 31" stroke-width="1.2"/>
    <path d="M42 19 H54 L52 27 H44 Z" fill="${WOOD}"/><path d="M44 19 Q48 12 52 19"/>`),
  flowers: svg(`<path d="M2 44 Q32 40 62 44" /><path d="M17 43 V25 M32 43 V19 M47 43 V27"/><path d="M17 34 q-6 -1 -7 -6 q6 0 7 6 M32 32 q6 -2 8 -7 q-7 0 -8 7 M47 37 q-6 -2 -6 -7 q6 1 6 7" fill="${LEAF}"/>
    <circle cx="17" cy="21" r="5" fill="${PINK}"/><circle cx="32" cy="15" r="5.6" fill="${LILAC}"/><circle cx="47" cy="23" r="5" fill="${PAPER}"/>
    <circle cx="17" cy="21" r="1.6" fill="${SUN}" stroke="none"/><circle cx="32" cy="15" r="1.8" fill="${SUN}" stroke="none"/><circle cx="47" cy="23" r="1.6" fill="${SUN}" stroke="none"/>`),
  beach: svg(`<circle cx="51" cy="11" r="6" fill="${SUN}"/><path d="M2 30 q5 -4 10 0 t10 0 t10 0 t10 0 t10 0 t10 0" stroke="${WAVE}"/>
    <path d="M2 43 Q30 34 62 39 V48 H2Z" fill="${SAND}" stroke="none"/><path d="M2 43 Q30 34 62 39"/>
    <path d="M22 38 V19"/><path d="M11 21 Q22 9 33 21 Z" fill="${PINK}"/>`),
  forest: svg(`<path d="M8 44 H56"/><path d="M32 44 V27 M32 36 L26 31 M32 33 L37 28"/>
    <path d="M32 28 L13 13 Q22 3 30 6 L32 10 L34 6 Q42 3 51 13 Z" fill="${GINKGO}"/><path d="M32 27 V12 M32 27 L22 12 M32 27 L42 12" stroke-width="1"/>`),
  hill: svg(`<path d="M2 44 Q22 16 62 38 V48 H2Z" fill="${GRASS}"/><path d="M17 21 L27 13 L37 21 Z" fill="${ROOF}"/>
    <path d="M19 21 V30 M35 21 V29.5 M17 30.5 Q27 28 37 29.5" />`),
  lake: svg(`<ellipse cx="32" cy="34" rx="27" ry="10" fill="${WATER}"/><path d="M12 36 q4 -2 8 0 M44 40 q4 -2 8 0" stroke="${WAVE}"/>
    <ellipse cx="35" cy="31" rx="8" ry="3.8" fill="${PAPER}"/><circle cx="28.5" cy="25" r="3.6" fill="${PAPER}"/><path d="M25.2 24.6 L21.8 25.6 L25.2 26.6" fill="${SUN}"/>`),
  water: svg(`<path d="M2 19 Q20 24 34 18 T62 20 V36 Q48 40 38 37 T2 38 Z" fill="${WATER}" stroke="none"/><path d="M2 19 Q20 24 34 18 T62 20 M2 38 Q24 35 38 37 T62 36"/>
    <path d="M9 29 q4 -3 8 0 t8 0 M36 27 q3 -2 6 0" stroke="${WAVE}"/><ellipse cx="50" cy="28" rx="4.5" ry="2.8" fill="#dcd5c8"/><ellipse cx="44" cy="31" rx="2.6" ry="1.8" fill="#dcd5c8"/>`),
  cottage: svg(`<path d="M8 43 H56"/><rect x="20" y="23" width="24" height="20" fill="#fbf3e6"/><path d="M15 25 L32 10 L49 25 Z" fill="${ROOF}"/>
    <path d="M29 43 V35 a3.2 3.2 0 0 1 6.4 0 V43" fill="${WOOD}"/><rect x="23" y="28" width="5" height="5" fill="#ffe8a8" stroke-width="1.4"/>`),
  tree: svg(`<ellipse cx="32" cy="42" rx="22" ry="3.6" fill="${INK}" fill-opacity=".14" stroke="none"/><path d="M32 42 V26 M32 33 l-4 -3"/>
    <path d="M32 29 C18 30 15 20 21 15 C20 7 30 4 33 8 C38 3 48 7 46 15 C51 20 46 30 32 29 Z" fill="${LEAF}"/>`),
  // play
  fetch: svg(`<path d="M5 20 H19 M9 27 H21 M5 34 H18" stroke-width="1.4" opacity=".55"/><circle cx="38" cy="27" r="11" fill="#e9a48f"/>
    <path d="M29.5 20 Q38 26 46.5 20 M29.5 34 Q38 28 46.5 34" stroke-width="1.3"/>`),
  tug: svg(`<path d="M14 25 Q32 20 50 25" stroke-width="8"/><path d="M14 25 Q32 20 50 25" stroke="${ROPE}" stroke-width="5"/>
    <path d="M20 26.6 Q22 23.6 21.6 21.3 M26 25.6 Q28 22.6 27.6 20.3 M32 25.4 Q34 22.4 33.6 20 M38 25.6 Q40 22.6 39.6 20.3 M44 26.6 Q46 23.6 45.6 21.3" stroke-width="1.1"/>
    <path d="M29 25.4 Q31 22.4 30.6 20.1" stroke="${PINK}" stroke-width="2.6"/><path d="M35 25.4 Q37 22.4 36.6 20.1" stroke="${PINK}" stroke-width="2.6"/>
    <ellipse cx="13" cy="25.5" rx="5" ry="6.2" fill="${ROPE}"/><path d="M11 20 Q14.5 25.5 11 31 M15 20.3 Q18 25.5 15 30.7" stroke-width="1.1"/>
    <ellipse cx="51" cy="25.5" rx="5" ry="6.2" fill="${ROPE}"/><path d="M49 20.3 Q52 25.5 49 30.7 M53 20 Q56.5 25.5 53 31" stroke-width="1.1"/>
    <path d="M8.2 22.5 L3 21 M8 25 L2.4 25 M8 27.6 L2.8 29.4 M8.6 29.8 L4 33" stroke-width="1.4"/>
    <path d="M55.8 22.5 L61 21 M56 25 L61.6 25 M56 27.6 L61.2 29.4 M55.4 29.8 L60 33" stroke-width="1.4"/>`),
  toy: svg(`<g transform="rotate(-18 32 24)"><g stroke-width="4"><rect x="19" y="20" width="26" height="8" rx="2"/><circle cx="19" cy="19.5" r="4.8"/><circle cx="19" cy="28.5" r="4.8"/><circle cx="45" cy="19.5" r="4.8"/><circle cx="45" cy="28.5" r="4.8"/></g>
    <g fill="${PAPER}" stroke="none"><rect x="19" y="20" width="26" height="8" rx="2"/><circle cx="19" cy="19.5" r="4.8"/><circle cx="19" cy="28.5" r="4.8"/><circle cx="45" cy="19.5" r="4.8"/><circle cx="45" cy="28.5" r="4.8"/></g></g>
    <path d="M14 40 q18 4 36 0" stroke-width="1.2" opacity=".5"/>`),
  hide: svg(`<path d="M25 21 L28 9 L33 19 M38 19 L43 9 L45 21" fill="${WOOD}"/>
    <path d="M7 43 C3 33 9 27 16 28 C16 19 26 16 31 21 C37 15 47 17 48 25 C56 25 61 34 56 43 Z" fill="${LEAF}"/><circle cx="31" cy="25" r="1.5" fill="${INK}" stroke="none"/><circle cx="39" cy="25" r="1.5" fill="${INK}" stroke="none"/>`),
  dig: svg(`<path d="M2 40 H62"/><path d="M38 40 Q47 27 60 40 Z" fill="${EARTH}"/><ellipse cx="24" cy="40.5" rx="12" ry="3.8" fill="#7a5f49"/>
    <g transform="rotate(-24 22 20)"><path d="M14 25 C14 19.5 18 17 22 17 C26 17 30 19.5 30 25 C30 28.5 27 29 22 29 C17 29 14 28.5 14 25 Z" fill="${WOOD}"/>
      <ellipse cx="12.4" cy="15.6" rx="2.6" ry="3.4" fill="${WOOD}"/><ellipse cx="18.4" cy="10.8" rx="2.7" ry="3.6" fill="${WOOD}"/><ellipse cx="25.6" cy="10.8" rx="2.7" ry="3.6" fill="${WOOD}"/><ellipse cx="31.6" cy="15.6" rx="2.6" ry="3.4" fill="${WOOD}"/></g>
    <circle cx="41" cy="20" r="1.9" fill="${EARTH}"/><circle cx="48" cy="14" r="1.5" fill="${EARTH}"/><circle cx="54" cy="21" r="2.1" fill="${EARTH}"/><circle cx="36" cy="27" r="1.4" fill="${EARTH}"/>
    <path d="M33 33 q4 -5 9 -7 M36 37 q6 -5 12 -6" stroke-width="1.1" opacity=".5"/>`),
  splash: svg(`<path d="M2 31 Q17 27 32 31 T62 31 V48 H2 Z" fill="${WATER}" stroke="none"/>
    <ellipse cx="21" cy="24" rx="4.2" ry="8" transform="rotate(18 21 24)" fill="${WOOD}"/><ellipse cx="43" cy="24" rx="4.2" ry="8" transform="rotate(-18 43 24)" fill="${WOOD}"/>
    <path d="M22.5 31 C21 17 26 11 32 11 C38 11 43 17 41.5 31 Z" fill="${PAPER}"/>
    <circle cx="28.4" cy="20.5" r="1.4" fill="${INK}" stroke="none"/><circle cx="35.6" cy="20.5" r="1.4" fill="${INK}" stroke="none"/><ellipse cx="32" cy="24.6" rx="2" ry="1.4" fill="${INK}" stroke="none"/>
    <path d="M2 31 Q17 27 32 31 T62 31" stroke="${WAVE}"/><path d="M17 36 q4 -2 8 0 M39 36 q4 -2 8 0 M27 41 q5 -2 10 0" stroke="${WAVE}" stroke-width="1.4"/>
    <path d="M14 26 q-3 -4 -1 -8 M10 28 q-5 -2 -6 -6 M50 26 q3 -4 1 -8 M54 28 q5 -2 6 -6" stroke="${WAVE}" stroke-width="1.5"/>
    <circle cx="12" cy="15" r="1.5" fill="${WATER}" stroke="${WAVE}" stroke-width="1"/><circle cx="53" cy="15" r="1.5" fill="${WATER}" stroke="${WAVE}" stroke-width="1"/>`),
};
// the play kinds' drawings by their ids (app/profile-app.js PLAY_KINDS: fetch, tug, toy, hide, water, dig)
export const PLAY_ICON = { fetch: 'fetch', tug: 'tug', toy: 'toy', hide: 'hide', water: 'splash', dig: 'dig' };
