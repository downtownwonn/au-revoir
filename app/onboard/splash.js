// [ob5] (2026-12-14, user) the app's title screen: the owner's own title from her talk ("AU REVOIR / Until we meet again",
// a waving line-drawn poodle on a soft yellow blob), redrawn here as an inline SVG (the screenshot was 407 x 130 px).
// Slot: put the original image at app/onboard/splash-logo.png (transparent or on its own background) and it is shown
// instead of the drawing, at the same place and size.
// Shown on every plain launch: before the onboarding (first run), and over the map while it loads (later launches).
const INK = '#1d1a17', BLOB = '#feefc5';
// the poodle, drawn in the screenshot's 4x crop space (708 x 520, see welcome.css .splash-logo); fills hide what is behind
const DOG = `<g fill="${BLOB}" stroke="${INK}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round">
  <path d="M333 118 L388 76 C400 60 428 56 440 68 C462 62 486 78 486 98 C504 112 504 140 490 154 C496 172 482 186 466 186 L420 196 Z"/>
  <path d="M182 152 C192 128 222 112 246 116 C262 98 300 98 318 112 C338 108 360 124 362 146 C384 156 392 186 380 206
    L384 330 C362 352 330 366 300 372 C276 392 236 394 214 380 C196 386 176 374 172 356 C160 340 156 318 160 300
    C138 290 128 266 136 246 C130 222 140 196 160 186 C162 170 170 158 182 152 Z"/>
  <path d="M168 300 C148 290 124 296 112 312 C92 308 70 322 72 344 C56 356 54 384 70 398 C70 420 92 434 112 428
    C130 440 156 432 164 414 C178 404 180 380 172 364 C180 346 180 318 168 300 Z"/>
  <path d="M384 336 C378 290 374 250 378 214 C380 180 402 162 424 162 C448 162 462 184 460 212 C458 250 462 290 468 326 L496 408"/>
  <path d="M206 410 L196 470 M206 110 C200 100 204 92 212 84 M222 116 C218 104 222 94 230 88" fill="none"/>
</g>
<g fill="${INK}"><ellipse cx="425" cy="230" rx="20" ry="22"/><ellipse cx="399" cy="198" rx="7" ry="8.5"/><ellipse cx="421" cy="185" rx="7.5" ry="9"/><ellipse cx="445" cy="195" rx="7" ry="8.5"/>
  <circle cx="287" cy="213" r="9"/><circle cx="226" cy="262" r="9"/><ellipse cx="272" cy="262" rx="14" ry="11"/></g>
<path d="M272 272 L271 290 M258 288 C272 306 296 302 306 288 C314 278 320 272 322 264" fill="none" stroke="${INK}" stroke-width="8" stroke-linecap="round"/>`;

// [ob6] (2026-12-15, user: the redrawing looked off) the owner's own image is used: splash-logo.png (her logo, grey surround
// cleared, 2x) and splash-dog.png (its poodle alone, for the first welcome page); both made by make-splash-logo.py. The
// drawings below stay only as a fallback when an image fails to load.
const LOGO_URL = new URL('./splash-logo.png', import.meta.url).href;
const DOG_URL = new URL('./splash-dog.png', import.meta.url).href;
export const DOG_IMG = `<img class="ob-guide-dog ob-guide-img" src="${DOG_URL}" width="248" height="231" alt="" aria-hidden="true" decoding="async">`;
// the poodle alone (fallback): a soft yellow blob behind it, as in the logo
export const DOG_SVG = `<svg class="ob-guide-dog" viewBox="40 40 480 450" aria-hidden="true"><ellipse cx="285" cy="285" rx="225" ry="165" fill="${BLOB}" opacity=".9"/>${DOG}</svg>`;

export const LOGO_SVG = `<svg class="splash-art" viewBox="58 4 336 124" role="img" aria-label="Au revoir. Until we meet again">
  <path d="M74 30 C118 12 252 8 332 18 C366 22 386 36 392 54 C400 70 396 96 382 108 C366 122 318 126 262 126 C196 128 120 126 86 114 C62 106 58 84 62 64 C64 48 66 36 74 30 Z" fill="${BLOB}"/>
  <text x="76" y="74" font-family="'Arial Black', 'Segoe UI Black', 'Helvetica Neue', system-ui, sans-serif" font-weight="900" font-size="30" textLength="164" lengthAdjust="spacingAndGlyphs" fill="${INK}">AU REVOIR</text>
  <text x="78" y="99" font-family="AlbumHandFull, 'Segoe Print', cursive" font-size="17.5" fill="${INK}">Until We meet again</text>
  <g transform="translate(230 0) scale(.25)">${DOG}</g>
</svg>`;

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// mountSplash() puts the title screen up (fading in) and returns { el, up, gone, done(minShown) } (gone: resolved once removed): done() waits until it has been
// visible at least `minShown` ms, fades it out and removes it. Skipped (a no-op) with ?splash=0.
export function mountSplash({ minShown = 2200 } = {}) {
  const el = document.createElement('div');
  el.className = 'splash';
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', 'Au revoir. Until we meet again');
  el.innerHTML = `<div class="splash-logo"><img class="splash-art splash-own" src="${LOGO_URL}" width="582" height="231" alt="" decoding="async"></div>`;   // [ob6]
  document.body.append(el);
  let resolveGone; const gone = new Promise((r) => { resolveGone = r; });
  const api = { el, up: true, gone, done: null };
  // [ob6] the owner's image (the drawing only if it fails); shown once decoded (at most 0.7 s), so it never pops in half drawn
  const own = el.querySelector('.splash-own');
  own.onerror = () => { el.querySelector('.splash-logo').innerHTML = LOGO_SVG; };
  const fonts = Promise.race([own.decode().catch(() => {}), wait(700)]);
  let since = performance.now();   // from when it is really shown (the font wait is not counted)
  const shown = fonts.then(() => { void el.offsetWidth; el.classList.add('in'); since = performance.now(); });
  let leaving = null;
  const done = (min = minShown) => leaving ??= (async () => {
    await shown;
    const left = min - (performance.now() - since);
    if (left > 0) await wait(left);
    el.classList.remove('in'); el.classList.add('out');
    await wait(reduced() ? 0 : 900);
    el.remove(); api.up = false; resolveGone();
  })();
  api.done = done;
  return api;
}
