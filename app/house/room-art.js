// Masks use the same 670 × 1190 space as the SVG overlays, before the room is mirrored.
const poodleCurtain = `M319 207 Q440 232 576 288 L586 529 Q581 546 563 546
  L531 539 L508 526 L480 519 L451 511 Q452 490 432 478 L400 485 L392 474
  Q383 444 359 437 Q335 431 320 464 L292 469 Q297 336 319 207Z`;

// These illustrations share the window outline. Keep the breeze inside the cloth
// and clear of the lamp and flowers in front of it.
const curtain = `M321 207 Q440 237 564 283 L570 518 Q568 533 549 533
  Q524 529 484 514 Q456 508 442 487 L428 490 L412 468 L379 468 L364 440
  L350 443 L334 461 L308 455 Q309 334 321 207Z`;


// (2026-12-13, owner's art) the empty cushion: the owner's dog-free room cut down to the cushion + rug, aligned and
// colour-matched to each room picture (rooms/make-empty-cushion.py), with a feathered alpha edge. Box = x, y, width,
// height in the 670 x 1190 overlay space before the mirror.
const emptyCushion = {
  poodle: { day: ['rooms/empty-cushion-poodle-day.webp', [24.2, 722.1, 415.1, 277.7]], night: ['rooms/empty-cushion-poodle-night.webp', [25.0, 722.0, 415.0, 279.0]] },
  jindo: { day: ['rooms/empty-cushion-jindo-day.webp', [24.8, 721.6, 413.8, 279.2]], night: ['rooms/empty-cushion-jindo-night.webp', [24.8, 721.6, 413.8, 279.2]] },
  corgi: { day: ['rooms/empty-cushion-corgi-day.webp', [24.8, 721.6, 413.8, 279.2]], night: ['rooms/empty-cushion-corgi-night.webp', [24.8, 721.6, 413.8, 279.2]] },
  'border-collie': { day: ['rooms/empty-cushion-border-collie-day.webp', [24.8, 721.6, 413.8, 279.2]], night: ['rooms/empty-cushion-border-collie-night.webp', [24.8, 722.0, 413.8, 278.1]] },
};

// (2026-12-24, owner) the table above and below the room for screens taller than 9:16 (rooms/make-bands.py)
const bands = (room, light) => ['top', 'bottom'].map((side) => `rooms/band-${room}-${light}-${side}.webp`);

const rooms = {
  milk: {
    day: ['day-corrected.jpg', [247, 780, 50, 16]],
    night: ['night.webp', [247, 780, 50, 16]],
  },
  jindo: {
    day: ['rooms/jindo-day.webp', [252, 800, 36, 17]],
    night: ['rooms/jindo-night.webp', [251, 801, 37, 17]],
  },
  corgi: {
    day: ['rooms/corgi-day.webp', [265, 797, 38, 17]],
    night: ['rooms/corgi-night.webp', [260, 792, 40, 17]],
  },
  'border-collie': {
    day: ['rooms/border-collie-day.webp', [252, 795, 43, 17]],
    night: ['rooms/border-collie-night.webp', [253, 794, 42, 17]],
  },
};

export function roomArt(breed, night) {
  const room = Object.hasOwn(rooms, breed) ? rooms[breed] : rooms.milk;
  const [file, back] = room[night ? 'night' : 'day'];
  const id = room === rooms.milk ? 'poodle' : breed;
  const [emptyFile, emptyBox] = emptyCushion[id][night ? 'night' : 'day'];
  return { file, back, bands: bands(id, night ? 'night' : 'day'), fabric: room === rooms.milk ? poodleCurtain : curtain, empty: { file: emptyFile, box: emptyBox } };
}
