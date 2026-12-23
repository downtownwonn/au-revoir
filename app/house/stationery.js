const papers = {
  cream: '크림 줄지',
  grid: '모눈 편지지',
  kraft: '우표 크라프트지',
  airmail: '하늘색 항공 편지지',
  floral: '꽃가지 편지지',
  vintage: '여백이 넓은 줄지',
  puppy: '앉아 있는 강아지 편지지',   // [house4] (2026-12-14, user) two papers with a little dog
  pawball: '발자국과 공 편지지',
};

export function stationeryId(id) {
  return Object.hasOwn(papers, id) ? id : 'cream';
}

export const paperSamples = Object.entries(papers).map(([id, name]) =>
  `<button type="button" data-stationery="${id}" aria-label="${name}" title="${name}" aria-pressed="${id === 'cream'}"></button>`,
).join('');

// (2026-12-13, user: "too much detail") simple, clean desk objects: a plain round clock face with two hands, and a small
// calendar page with its two rings. Same 47 px buttons. [house4] (2026-12-14, user) no shadows under them.
export const deskClock = `<svg viewBox="0 0 48 48" aria-hidden="true">
  <circle cx="24" cy="23" r="17" fill="#f4e7cf" stroke="#8a6248" stroke-width="3"/>
  <path d="M24 23v-9M24 23l6 4" fill="none" stroke="#5b4332" stroke-width="2.4" stroke-linecap="round"/>
  <circle cx="24" cy="23" r="1.9" fill="#5b4332"/>
</svg>`;

export const deskCalendar = `<svg viewBox="0 0 48 48" aria-hidden="true">
  <rect x="9" y="10" width="30" height="30" rx="3" fill="#f4e7cf" stroke="#8a6248" stroke-width="2"/>
  <path d="M10 13a3 3 0 0 1 3-3h22a3 3 0 0 1 3 3v6H10Z" fill="#b8644f"/>
  <path d="M17 7v6M31 7v6" stroke="#5b4332" stroke-width="2.4" stroke-linecap="round"/>
  <path d="M17 27h14M17 33h9" stroke="#a08166" stroke-width="2" stroke-linecap="round"/>
</svg>`;

export function deskTimestamp(kind, now = new Date()) {
  if (kind === 'time') {
    const hour = now.getHours();
    return `${hour < 12 ? '오전' : '오후'} ${hour % 12 || 12}시 ${now.getMinutes()}분`;
  }
  return new Intl.DateTimeFormat('ko-KR', {
    year: 'numeric', month: 'long', day: 'numeric', weekday: 'long',
  }).format(now);
}

// [house4] (2026-12-14, user: the heart sticker was ugly) a wax seal: a deep dusty-red blob with an irregular edge, a pressed
// ring with a heart in it, and a little shine. Drawn in SVG, so it is crisp at any size.
const WAX_EDGE = 'M45.4 -4.9Q47.6 0.0 46.9 5.3Q46.3 10.6 42.9 14.8Q39.5 19.0 36.6 22.9Q33.7 26.9 31.6 32.0Q29.6 37.1 24.3 38.3Q19.0 39.5 14.1 39.9Q9.2 40.2 4.6 40.8Q0.0 41.5 -4.8 41.6Q-9.5 41.7 -14.2 40.5Q-19.0 39.4 -24.1 38.0Q-29.3 36.7 -33.9 33.7Q-38.6 30.8 -40.0 25.4Q-41.4 20.0 -42.0 14.8Q-42.5 9.7 -41.8 4.9Q-41.1 0.0 -41.3 -4.7Q-41.6 -9.5 -40.0 -14.0Q-38.3 -18.5 -36.2 -22.8Q-34.1 -27.2 -31.1 -31.3Q-28.2 -35.4 -23.7 -37.7Q-19.3 -40.1 -14.6 -41.7Q-9.9 -43.3 -4.9 -46.5Q-0.0 -49.7 5.3 -47.9Q10.5 -46.2 14.5 -42.3Q18.5 -38.4 21.6 -34.7Q24.8 -31.1 28.4 -28.3Q32.0 -25.5 35.1 -21.9Q38.2 -18.4 40.7 -14.1Q43.3 -9.9 45.4 -4.9Z';
const WAX_HEART = 'M0 15C-5 11.4-15 5-15-3.6-15-9.4-10.8-13-6.6-13-3.4-13-1.2-11 0-8.4 1.2-11 3.4-13 6.6-13 10.8-13 15-9.4 15-3.6 15 5 5 11.4 0 15Z';
export const WAX_SEAL = `<svg viewBox="-56 -56 112 112" aria-hidden="true">
  <defs>
    <radialGradient id="wax-body" cx="-.28" cy="-.32" r="1.1"><stop offset="0" stop-color="#c8565e"/><stop offset=".55" stop-color="#a73a44"/><stop offset="1" stop-color="#7c2530"/></radialGradient>
    <radialGradient id="wax-press" cx=".3" cy=".35" r="1"><stop offset="0" stop-color="#b44a53"/><stop offset="1" stop-color="#8e2e39"/></radialGradient>
    <filter id="wax-soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2.2"/></filter>
    <filter id="wax-blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="1.4"/></filter>
  </defs>
  <path d="${WAX_EDGE}" transform="translate(1.5 3.5)" fill="#3a0f14" opacity=".38" filter="url(#wax-soft)"/>
  <path d="${WAX_EDGE}" fill="url(#wax-body)"/>
  <path d="${WAX_EDGE}" fill="none" stroke="#e48a8f" stroke-width="1.6" opacity=".35" transform="translate(-.8 -.8) scale(.97)"/>
  <circle r="29" fill="#6e1e28" opacity=".55" transform="translate(-1 -1)"/>
  <circle r="29" fill="#e17f86" opacity=".4" transform="translate(1.2 1.4)"/>
  <circle r="28.4" fill="url(#wax-press)"/>
  <circle r="23.5" fill="none" stroke="#7a2430" stroke-width="1.1" opacity=".55"/>
  <circle r="23.5" fill="none" stroke="#d8747c" stroke-width=".8" opacity=".5" transform="translate(.7 .8)"/>
  <path d="${WAX_HEART}" fill="#6f1f2a" opacity=".6" transform="translate(-1 -.6)"/>
  <path d="${WAX_HEART}" fill="#e98a90" opacity=".55" transform="translate(1 1.2)"/>
  <path d="${WAX_HEART}" fill="#b0434d"/>
  <ellipse cx="-20" cy="-26" rx="9" ry="4.5" transform="rotate(-32 -20 -26)" fill="#fff3ef" opacity=".42" filter="url(#wax-blur)"/>
  <ellipse cx="-24" cy="-22" rx="3" ry="1.4" transform="rotate(-38 -24 -22)" fill="#fffaf7" opacity=".6"/>
</svg>`;
