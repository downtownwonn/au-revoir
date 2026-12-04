// node --test house/test
import test from 'node:test';
import assert from 'node:assert/strict';
import { segment, assign, bursts, findHome, km } from '../memory/cluster.js';
import { composeByRule, repair, applyComposition, layoutPages, TEMPLATES } from '../memory/compose.js';

const HOME = { lat: 37.5665, lon: 126.978 }, PARK = { lat: 37.571, lon: 126.99 }, JEJU = { lat: 33.4996, lon: 126.5312 }, JEJU2 = { lat: 33.2541, lon: 126.5601 };
const at = (s) => new Date(s).getTime();
let n = 0;
const shot = (when, place, sig) => ({ id: 'x' + (++n), takenAt: at(when), ...(place ?? {}), sig });
const library = () => [
  shot('2024-05-12T10:00', PARK), shot('2024-05-12T10:07', PARK), shot('2024-05-12T10:40', PARK),          // a morning walk
  shot('2024-05-12T20:10', HOME), shot('2024-05-12T20:12', HOME),                                          // the same evening at home
  shot('2024-05-13T08:30', HOME), shot('2024-05-14T08:30', HOME), shot('2024-05-15T08:30', HOME),          // three mornings
  shot('2024-08-02T11:00', JEJU), shot('2024-08-02T18:00', JEJU), shot('2024-08-03T09:30', JEJU2), shot('2024-08-04T10:00', JEJU),   // a trip
];

test('home is where the most different days were photographed, not where the most photos were', () => {
  const home = findHome([...library(), ...Array.from({ length: 30 }, (_, i) => shot(`2024-08-02T12:${String(i).padStart(2, '0')}`, JEJU))]);
  assert.ok(km(home, HOME) < 2);
});

test('segment: time gaps split a day, and a trip away from home is one moment', () => {
  const m = segment(library());
  assert.deepEqual(m.map((x) => x.assetIds.length), [3, 2, 1, 1, 1, 4]);
  assert.deepEqual(m.map((x) => x.trip), [false, false, false, false, false, true]);
  assert.equal(m[5].days, 3);
});

test('segment: photos without GPS still split by time', () => {
  const m = segment([shot('2024-01-01T10:00'), shot('2024-01-01T10:30'), shot('2024-01-01T16:00')]);
  assert.deepEqual(m.map((x) => x.assetIds.length), [2, 1]);
});

test('assign: a new photo joins the moment it fits, others open new moments, the rest is untouched', () => {
  const lib = library(), byId = new Map(lib.map((a) => [a.id, a])), before = segment(lib);
  const late = shot('2024-05-12T10:55', PARK), trip = shot('2024-08-03T15:00', JEJU2), fresh = shot('2024-10-01T09:00', HOME);
  for (const a of [late, trip, fresh]) byId.set(a.id, a);
  const { moments, touched, created } = assign([fresh, trip, late], before, (id) => byId.get(id), { home: HOME });
  assert.deepEqual(touched.sort(), [before[0].id, before[5].id].sort());
  assert.equal(created.length, 1);
  assert.equal(moments.find((m) => m.id === before[0].id).assetIds.length, 4);
  assert.equal(moments.find((m) => m.id === before[5].id).assetIds.length, 5);
  for (const i of [1, 2, 3, 4]) assert.deepEqual(moments.find((m) => m.id === before[i].id), before[i]);
});

test('bursts: the same pose seconds apart is led by the first shot', () => {
  const a = new Float32Array([1, 0, 0.5, 0.2]), b = new Float32Array([1, 0.01, 0.5, 0.2]), c = new Float32Array([0, 1, 0, 0.9]);
  const s = [shot('2024-05-12T10:00:00', PARK, a), shot('2024-05-12T10:00:03', PARK, b), shot('2024-05-12T10:00:05', PARK, c)];
  assert.deepEqual([...bursts(s)], [[s[1].id, s[0].id]]);
});

test('layoutPages: every photo is placed once and slots match the template', () => {
  for (let k = 1; k <= 23; k++) {
    const ids = Array.from({ length: k }, (_, i) => 'p' + i), pages = layoutPages(ids);
    assert.deepEqual(pages.flatMap((p) => p.photoIds), ids);
    for (const p of pages) assert.equal(TEMPLATES[p.template], p.photoIds.length);
  }
});

test('composeByRule: a trip gets its own album, daily moments share one per season, and it asks instead of inventing', () => {
  const { albums } = composeByRule({ moments: segment(library()), petName: '우유' });
  assert.deepEqual(albums.map((a) => [a.theme, a.moments.length]), [['daily', 5], ['trip', 1]]);
  assert.equal(albums[1].title, '8월의 여행 · 3일');
  assert.ok(albums.every((a) => a.questions.length === 1 && a.moments.every((m) => m.pages.every((p) => p.caption === ''))));
});

test('repair: a sloppy composer answer still places every photo exactly once', () => {
  const moments = segment(library()), walk = moments[0], tripM = moments[5];
  const out = repair({ albums: [
    { albumId: 'nope', title: '  아침 산책  ', theme: 'walk', questions: [{ photoId: 'ghost', question: '?' }, { photoId: walk.assetIds[0], question: '어느 공원인가요?' }],
      moments: [{ momentId: walk.id, pages: [{ template: 'quad', photoIds: [walk.assetIds[1], 'ghost', walk.assetIds[1]], caption: '풀밭', decor: ['tape', 'glitter'] }] }, { momentId: 'ghost', pages: [] }] },
    { albumId: null, title: '', theme: 'unknown', moments: [{ momentId: tripM.id, pages: [] }] },
  ] }, { moments });
  const placed = out.albums.flatMap((a) => a.moments.flatMap((m) => m.pages.flatMap((p) => p.photoIds)));
  assert.deepEqual([...placed].sort(), moments.flatMap((m) => m.assetIds).sort());
  const first = out.albums[0];
  assert.equal(first.albumId, null); assert.equal(first.title, '아침 산책');
  assert.deepEqual(first.moments[0].pages[0], { template: 'hero', photoIds: [walk.assetIds[1]], caption: '풀밭', decor: ['tape'] });
  assert.deepEqual(first.questions, [{ photoId: walk.assetIds[0], question: '어느 공원인가요?' }]);
  assert.equal(out.albums[1].theme, 'other'); assert.ok(out.albums[1].title.length > 0);
});

test('applyComposition: new photos add pages; the user\'s title, captions and page order stay', () => {
  let k = 0; const uid = () => String(++k);
  const lib = library(), byId = new Map(lib.map((a) => [a.id, a])), moments = segment(lib), startOf = (id) => moments.find((m) => m.id === id)?.start ?? 0;
  let { albums } = applyComposition([], repair(composeByRule({ moments }), { moments }), { uid, startOf });
  const daily = albums.find((a) => a.theme === 'daily');
  daily.title = '우유의 봄'; daily.locks = { title: true }; daily.pages[0].caption = '제일 좋아하던 공원'; daily.pages[0].captionBy = 'user'; daily.pages[0].locked = true;
  for (const m of moments) m.albumId = albums.find((a) => a.pages.some((p) => p.momentId === m.id)).id;
  const before = JSON.parse(JSON.stringify(daily.pages));

  const late = shot('2024-05-12T10:55', PARK); byId.set(late.id, late);
  const inc = assign([late], moments, (id) => byId.get(id), { home: HOME }), touched = inc.moments.filter((m) => inc.touched.includes(m.id));
  const delta = touched.map((m) => ({ ...m, assetIds: [late.id] }));                       // only the NEW photos go to the composer
  const merged = applyComposition(albums, repair({ albums: [{ albumId: null, title: 'AI가 바꾼 제목', theme: 'walk', moments: [{ momentId: delta[0].id, pages: [{ template: 'hero', photoIds: [late.id], caption: '', decor: [] }] }] }] },
    { moments: delta, existingAlbums: albums }), { uid, startOf, source: 'claude' });
  const after = merged.albums.find((a) => a.id === daily.id);
  assert.equal(merged.albums.length, albums.length);
  assert.equal(after.title, '우유의 봄');
  assert.deepEqual(after.pages.filter((p) => !p.photoIds.includes(late.id)), before);
  const idx = after.pages.findIndex((p) => p.photoIds.includes(late.id));
  assert.equal(after.pages[idx - 1].momentId, delta[0].id);                                 // right after that walk's own pages
  assert.notEqual(after.pages[idx + 1]?.momentId, delta[0].id);
});
