// [mapux] Small graphite doodles for the dog's nonverbal reactions.
const drawings = {
  sniff: ['M3 13c3-5 7 4 11 0 4-5-5-6-3-2 2 4 7 1 10-2', 'M4 17c2-1 4 2 7 1'],
  drop: ['M12 3c-2 4-6 8-6 12a6 6 0 0 0 12 0c0-4-4-8-6-12Z', 'M9 15c0 2 1 3 2 3'],
  sweat: ['M9 5C7 8 4 12 4 15a4 4 0 0 0 8 0c0-3-2-7-3-10Z', 'M17 4l-1 5m5-3-3 4'],
  sparkle: ['M10 3c0 6-1 8-7 9 6 0 7 2 7 8 1-6 3-8 8-8-6-1-7-3-8-9Z', 'M19 3v6m-3-3h6'],
  sun: ['M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z', 'M12 3v2m0 14v2M3 12h2m14 0h2M6 6l1 1m10 10 1 1M6 18l1-1M17 7l1-1'],
  cloud: ['M6 18a4 4 0 0 1-1-8 6 6 0 0 1 11-3 5 5 0 0 1 2 10c-4 1-8 1-12 1Z'],
  rain: ['M5 13a3 3 0 0 1 0-6 5 5 0 0 1 9-2 4 4 0 1 1 4 8Z', 'm8 16-1 3m6-3-1 4m6-4-1 3'],
  snow: ['M12 3v18M4 7l16 10M4 17 20 7M9 5l3 2 3-2m-6 14 3-2 3 2'],
  sleep: ['M3 14h7l-7 7h7m2-13h5l-5 5h5m1-10h4l-4 4h4'],
  leaf: ['M5 18C1 8 14 5 20 4c0 9-5 16-15 14Zm-2 3 13-13'],
  eyes: ['M10 12c0 3-1 5-3 5s-3-2-3-5 1-5 3-5 3 2 3 5Zm10 0c0 3-1 5-3 5s-3-2-3-5 1-5 3-5 3 2 3 5Z', 'M8 12v2m10-2v2'],
};
// [ob3] (2026-12-13, user) hearts are the opening's paper heart (app/ia-ui.js floats it, app/opening.js heart()); the paw
// bubble is gone (owners did not know what it meant)
export const HEART_KEYS = new Set(['♥', '♡']);
const symbols = new Set(['♪', '!', '?', '…', '♥', '♡']);
const aliases = {
  '킁킁': 'sniff', '👃': 'sniff', '첨벙?': 'drop', '💧': 'drop', '💦': 'drop', '👀': 'eyes',
  '💤': 'sleep', '☔': 'rain', '❄': 'snow', '😣': 'sweat', '😌': '♡', '🍂': 'leaf',
};
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const cues = {
  sniffSpot: ['sniff'], watchCreature: ['?', 'eyes', '!'], visitWater: ['drop'], rest: ['…', '♡'],
  stretch: ['sparkle'], checkIn: ['?', '♡'], zoomies: ['♪'], shelter: ['rain', 'sweat'],
  notice: ['?'], call: ['!', '?'], pet: ['♥'], praise: ['♥', 'sparkle'],
  play: ['♪'], decline: ['…'], beachPlay: ['♪'],
  outing: ['♪'], markPost: ['sniff'],
};

export function reaction(brain, weather, event) {
  const key = aliases[event] ?? event;
  if (brain.asleep || key === 'sleep') return null; // The map shows Zzz once, when the dog is actually lying asleep.
  if (brain.name === 'notice-env') return pick(weather === 'rain' ? ['rain', 'drop'] : weather === 'snow' ? ['snow', 'sparkle'] : ['sun', 'cloud']);
  if (key === '♪' && brain.name === 'play') return pick(cues.play);
  if (key === 'paw') return null;   // [ob3]
  if (symbols.has(key) || Object.hasOwn(drawings, key)) return key;
  if (brain.need.thirst > .76) return 'drop';
  if (brain.need.stamina < .22) return 'sweat';
  return cues[brain.name] ? pick(cues[brain.name]) : null;
}

export function drawReaction(bubble, key) {
  if (symbols.has(key)) { bubble.textContent = key; return; }
  bubble.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${drawings[key].map((d) => `<path d="${d}"/>`).join('')}</svg>`;
}
