// Au revoir app - breed-typical coats (2026-12-12). Every dog-library breed has a short list of the coats that breed really
// has, each a ready engine look (app/look/coat.js) whose markings sit only where that breed has them. Reading a dog from
// photos = choosing breed -> preset -> how deep its colours are (tones), never copying pixels (app/look/read-dog.js).
//
//   PRESETS[breed] = [{ id, ko, en, roles, expect, make }]
//     roles:  { main: [light, deep], white: [...], tan: [...], dark: [...], patch: [...] }  colour range per role (sRGB hex)
//     expect: [{ role, share, legs?, head?, frag? }]   what a photo of such a dog shows: the role's share of the coat, how
//             much of the leg band / head band it covers, whether it is fine streaks (frag) - used by the browser reader
//     make(c): engine look from the resolved role colours c = { main: '#..', ... }
//   presetLook(breed, id, tones = {})   tones = { role: 0 (light end) .. 1 (deep end) }, default 0.5 -> engine look
//   roleColour(breed, id, role, t)      the role's colour at tone t
//   catalogue()                         compact text list for the Claude request (ids + what each looks like)
import * as THREE from 'three';

const W = ['#f3ede3', '#e3d9c9'];      // white markings: [2026-12-13] warm off-white (no dog is paper-white), light .. deeper cream
const CREAMW = ['#efe4cf', '#e0cdab']; // creamy light markings of yellow dogs [2026-12-13: a touch deeper]
const TAN = ['#d39a5e', '#a5632f'];
const BLACK = ['#3b3532', '#1f1c1b'];
const look = (base, more = {}) => ({ base, regions: {}, socksHeight: 0.25, saddleSize: 0.5, muzzleSize: 0.5, pattern: { type: 'none', color: null, strength: 0.6 }, spots: [], ...more });
const solid = (id, ko, en, main, prior = 0) => ({ id, ko, en, prior, roles: { main }, expect: [{ role: 'main', share: 1 }], make: (c) => look(c.main) });
// black-and-tan points: brows, muzzle, chest, lower legs
const withPoints = (c, more = {}) => look(c.main, { regions: { brows: c.tan, muzzle: c.tan, chest: c.tan, socks: c.tan }, socksHeight: 0.32, muzzleSize: 0.42, ...more });
// dachshund: its texture already has tan points (marks), the regions only add the brows
const dachsPoints = (c, more = {}) => look(c.main, { marks: c.tan, regions: { brows: c.tan }, ...more });
// a solid coat on a two-tone breed texture: the marking class gets the same colour (one even coat)
const solidTwo = (id, ko, en, main, prior = 0) => ({ ...solid(id, ko, en, main, prior), make: (c) => look(c.main, { marks: c.main }) });

export const PRESETS = {
  milk: [
    solid('white', '흰색', 'white', ['#f4eee4', '#e6ddce']),   // [2026-12-13] warm off-white, not paper-white
    solid('cream', '크림', 'cream', ['#f7ecd8', '#e8d1aa']),
    solid('apricot', '살구색', 'apricot', ['#f2cf9e', '#dea66c'], 1),
    solid('red', '레드', 'red', ['#cf8449', '#9c4e28'], 2),
    solid('brown', '브라운', 'brown (chocolate)', ['#8e5f40', '#5a3a28'], 2),
    solid('black', '블랙', 'black', BLACK, 2),
    solid('grey', '실버·회색', 'silver / grey', ['#cfcdca', '#8e8b88'], 5),
  ],
  dachshund: [
    solidTwo('red', '레드', 'red (solid)', ['#cf8a4f', '#86452a']),
    { id: 'black-tan', ko: '블랙탄', en: 'black and tan', roles: { main: BLACK, tan: TAN },
      expect: [{ role: 'main', share: 0.78 }, { role: 'tan', share: 0.22, legs: 0.4 }], make: (c) => dachsPoints(c) },
    { id: 'choc-tan', ko: '초코탄', en: 'chocolate and tan', roles: { main: ['#7a4e34', '#4c2f20'], tan: ['#d6a06a', '#b0743f'] },
      expect: [{ role: 'main', share: 0.78 }, { role: 'tan', share: 0.22, legs: 0.4 }], make: (c) => dachsPoints(c), prior: 1 },
    solidTwo('cream', '크림', 'cream (solid)', ['#efd9b0', '#d8b27e'], 1),
    { id: 'dapple', ko: '대플', en: 'dapple (merle: silver patches on black-and-tan)', prior: 2, roles: { main: BLACK, patch: ['#c9c4bf', '#8f8984'], tan: TAN },
      expect: [{ role: 'main', share: 0.5 }, { role: 'patch', share: 0.3 }, { role: 'tan', share: 0.2, legs: 0.3 }],
      make: (c) => dachsPoints(c, { pattern: { type: 'merle', color: c.patch, strength: 0.95 } }) },
  ],
  corgi: [
    { id: 'red-white', ko: '레드 & 화이트', en: 'red and white (white blaze, chest, belly, legs)', roles: { main: ['#e3a764', '#a75b2c'], white: W },
      expect: [{ role: 'main', share: 0.65 }, { role: 'white', share: 0.35, legs: 0.5 }],
      make: (c) => look(c.main, { marks: c.white, regions: { socks: c.white, blaze: c.white }, socksHeight: 0.3, blazeWidth: 0.3 }) },
    { id: 'sable-white', ko: '세이블 & 화이트', en: 'sable and white (red with dark-tipped back and head)', prior: 1, roles: { main: ['#d9a061', '#b06a35'], dark: ['#8a5a38', '#4f3423'], white: W },
      expect: [{ role: 'main', share: 0.42 }, { role: 'dark', share: 0.23 }, { role: 'white', share: 0.35, legs: 0.5 }],
      make: (c) => look(c.main, { marks: c.white, regions: { saddle: c.dark, socks: c.white, blaze: c.white }, saddleSize: 0.45, socksHeight: 0.3, blazeWidth: 0.3 }) },
    { id: 'tri-red', ko: '삼색 (레드 헤드)', en: 'tricolour, red-headed (black saddle on the back, red head)', prior: 1, roles: { main: ['#d9995a', '#a9632f'], dark: BLACK, white: W },
      expect: [{ role: 'main', share: 0.35 }, { role: 'dark', share: 0.3, head: 0.1 }, { role: 'white', share: 0.35, legs: 0.5 }],
      make: (c) => look(c.main, { marks: c.white, regions: { saddle: c.dark, socks: c.white, blaze: c.white }, saddleSize: 0.55, saddleHead: 0, socksHeight: 0.3, blazeWidth: 0.3 }) },
    { id: 'tri-black', ko: '삼색 (블랙 헤드)', en: 'tricolour, black-headed (black back and head, tan cheeks and brows)', prior: 1, roles: { main: TAN, dark: BLACK, white: W },
      expect: [{ role: 'dark', share: 0.42, head: 0.4 }, { role: 'main', share: 0.2 }, { role: 'white', share: 0.38, legs: 0.5 }],
      make: (c) => look(c.main, { marks: c.white, regions: { saddle: c.dark, brows: c.main, socks: c.white, blaze: c.white }, saddleSize: 0.72, socksHeight: 0.3, blazeWidth: 0.3 }) },
    { id: 'fawn-white', ko: '폰 & 화이트', en: 'fawn and white (pale yellow-beige with white)', prior: 1, roles: { main: ['#efcf9f', '#d9aa6e'], white: W },
      expect: [{ role: 'main', share: 0.65 }, { role: 'white', share: 0.35, legs: 0.5 }],
      make: (c) => look(c.main, { marks: c.white, regions: { socks: c.white, blaze: c.white }, socksHeight: 0.3, blazeWidth: 0.3 }) },
  ],
  pom: [
    { id: 'orange', ko: '오렌지', en: 'orange (lighter chest and legs)', roles: { main: ['#f2b26b', '#bd6a30'], light: ['#f8dcb4', '#efc58e'] },
      expect: [{ role: 'main', share: 0.82 }, { role: 'light', share: 0.18 }],
      make: (c) => look(c.main, { regions: { chest: c.light, belly: c.light, socks: c.light }, socksHeight: 0.3 }) },
    solid('cream', '크림', 'cream', ['#f7e6c6', '#e8c896']),
    solid('white', '화이트', 'white', ['#f4eee4', '#e6ddce']),   // [2026-12-13] warm off-white
    solid('black', '블랙', 'black', BLACK, 1),
    { id: 'black-tan', ko: '블랙탄', en: 'black and tan', prior: 2, roles: { main: BLACK, tan: TAN },
      expect: [{ role: 'main', share: 0.85 }, { role: 'tan', share: 0.15, legs: 0.35 }], make: (c) => withPoints(c) },
    solid('chocolate', '초콜릿', 'chocolate brown', ['#8a5a3b', '#5a3824'], 2),
    { id: 'parti', ko: '파티 (흰 바탕 + 무늬)', en: 'parti (white with orange / black patches on head and body)', prior: 2, roles: { main: W, patch: ['#eba55e', '#3b3532'] },
      expect: [{ role: 'main', share: 0.7, legs: 0.6 }, { role: 'patch', share: 0.3, head: 0.3 }],
      make: (c) => look(c.main, { regions: { ears: c.patch }, spots: [{ anchor: 'head_top', size: 'medium', color: c.patch }, { anchor: 'left_ear', size: 'large', color: c.patch }, { anchor: 'right_ear', size: 'large', color: c.patch },
        { anchor: 'left_flank', size: 'large', color: c.patch }, { anchor: 'right_flank', size: 'large', color: c.patch }, { anchor: 'rump', size: 'large', color: c.patch }] }) },
  ],
  jindo: [
    { id: 'baekgu', ko: '백구', en: 'white (baekgu)', roles: { main: ['#f3ebdc', '#e3d5bd'] }, expect: [{ role: 'main', share: 1 }], make: (c) => look(c.main) },
    { id: 'hwanggu', ko: '황구', en: 'yellow / fawn (hwanggu) with cream underside and muzzle', roles: { main: ['#e9bd80', '#a65c32'], light: CREAMW },
      expect: [{ role: 'main', share: 0.78 }, { role: 'light', share: 0.22, legs: 0.3 }],
      make: (c) => look(c.main, { regions: { chest: c.light, belly: c.light, muzzle: c.light, socks: c.light }, socksHeight: 0.22, muzzleSize: 0.35 }) },
    { id: 'heukgu', ko: '흑구', en: 'black (heukgu)', prior: 1, roles: { main: BLACK }, expect: [{ role: 'main', share: 1 }], make: (c) => look(c.main) },
    { id: 'jaegu', ko: '재구', en: 'ash grey / wolf grey (jaegu): grey-brown with a darker back and pale underside', prior: 2, roles: { main: ['#c2b4a2', '#958571'], dark: ['#7a6b5e', '#4f443c'], light: CREAMW },
      expect: [{ role: 'main', share: 0.55 }, { role: 'dark', share: 0.25 }, { role: 'light', share: 0.2 }],
      make: (c) => look(c.main, { regions: { saddle: c.dark, chest: c.light, belly: c.light, muzzle: c.light }, saddleSize: 0.4, muzzleSize: 0.3 }) },
    { id: 'neeun', ko: '네눈박이', en: 'black and tan "four-eyed" (neeunbagi): tan brows, muzzle, chest, legs', prior: 1, roles: { main: BLACK, tan: TAN },
      expect: [{ role: 'main', share: 0.8 }, { role: 'tan', share: 0.2, legs: 0.4 }], make: (c) => withPoints(c, { socksHeight: 0.4 }) },
    { id: 'hogu', ko: '호구', en: 'brindle / tiger stripes (hogu)', prior: 2, roles: { main: ['#cf9c5f', '#9f6b38'], dark: ['#4e3a2a', '#2a201a'] },
      expect: [{ role: 'main', share: 0.6 }, { role: 'dark', share: 0.4, frag: 0.6 }],
      make: (c) => look(c.main, { pattern: { type: 'brindle', color: c.dark, strength: 0.8 } }) },
  ],
  'border-collie': [
    { id: 'black-white', ko: '블랙 & 화이트', en: 'black and white (white blaze, collar, chest, legs, tail tip)', roles: { main: BLACK, white: W },
      expect: [{ role: 'main', share: 0.62 }, { role: 'white', share: 0.38, legs: 0.5 }], make: (c) => collie(c) },
    { id: 'red-white', ko: '레드(브라운) & 화이트', en: 'red / chocolate brown and white', prior: 1, roles: { main: ['#9c6440', '#5e3622'], white: W },
      expect: [{ role: 'main', share: 0.62 }, { role: 'white', share: 0.38, legs: 0.5 }], make: (c) => collie(c) },
    { id: 'tricolour', ko: '삼색', en: 'tricolour (black and white with tan brows and cheeks)', prior: 1, roles: { main: BLACK, white: W, tan: TAN },
      expect: [{ role: 'main', share: 0.54 }, { role: 'white', share: 0.36, legs: 0.5 }, { role: 'tan', share: 0.1 }], make: (c) => collie(c, { brows: c.tan }) },
    { id: 'blue-merle', ko: '블루 멀', en: 'blue merle (grey with black blotches, white markings)', prior: 2, roles: { main: ['#b4b8bc', '#7f858b'], dark: BLACK, white: W },
      expect: [{ role: 'main', share: 0.4 }, { role: 'dark', share: 0.24 }, { role: 'white', share: 0.36, legs: 0.5 }],
      make: (c) => collie(c, {}, { pattern: { type: 'merle', color: c.dark, strength: 0.95 } }) },
  ],
};
// classic border collie: white blaze, muzzle, full collar, chest, belly, socks, tail tip
function collie(c, extra = {}, more = {}) {
  return look(c.main, { marks: c.white, regions: { blaze: c.white, muzzle: c.white, collar: c.white, chest: c.white, belly: c.white, socks: c.white, tailTip: c.white, ...extra },
    socksHeight: 0.4, muzzleSize: 0.5, blazeWidth: 0.4, collarWidth: 0.5, ...more });
}
export const BREED_IDS = Object.keys(PRESETS);
export const presetOf = (breed, id) => PRESETS[breed]?.find((p) => p.id === id) || null;

export function roleColour(breed, id, role, t = 0.5) {
  const p = presetOf(breed, id), r = p?.roles[role]; if (!r) return null;
  const a = new THREE.Color(r[0]), b = new THREE.Color(r[1]);
  return '#' + a.lerp(b, Math.min(1, Math.max(0, t))).getHexString();
}

/** Engine look for a breed's preset at the given tones (0 light .. 1 deep per role, default 0.5). Marks: only the preset's. */
export function presetLook(breed, id, tones = {}) {
  const p = presetOf(breed, id) || PRESETS[breed]?.[0]; if (!p) return null;
  const c = Object.fromEntries(Object.keys(p.roles).map((r) => [r, roleColour(breed, p.id, r, tones[r] ?? 0.5)]));
  const lk = p.make(c);
  return { ...lk, preset: { breed, id: p.id, tones: { ...tones } } };
}

/** Compact catalogue for the Claude request: per breed, the preset ids and what each looks like, + the tone roles. */
export function catalogue() {
  return BREED_IDS.map((b) => ({ breed: b, presets: PRESETS[b].map((p) => ({ id: p.id, looks: p.en, tones: Object.keys(p.roles) })) }));
}
