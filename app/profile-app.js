// [ob3] Au revoir app - the life profile as the app asks for it (2026-12-13, user). interaction/profile.js stays the
// library's own (shared, unchanged); this file is the app's version of its choices and what they mean on the map:
//   * favourite places = the world's places (zones + outing places in app/blockout.js), saved in `spot`;
//   * real kinds of play (`playKind`), each mapped onto what the brain's "놀아주기" already does (`play`: zoomies / chase / bow);
//   * the friends question is gone;
//   * the free-text memo ("기억나는 모습") changes the profile: the local model (POST /api/memo, world/serve.py) or, when no
//     model answers, the keyword rules below, both limited to the fixed fields in MEMO_SCHEMA (nothing invented).
// Applied by memoEffects() -> applyMemo(profile, fx). Fields the owner set by hand always win over the memo.
import { TRAIT_FIELDS, HABITS, normalizeProfile } from '../interaction/profile.js';

// place groups: [id, label, outing place ids (app/blockout.js places), brain spot kind it also counts as]
export const PLACE_GROUPS = [
  ['field', '잔디밭·피크닉', ['picnic', 'swing', 'well']],
  ['flowers', '꽃밭', ['flowers']],
  ['beach', '바다·해변', ['beach', 'camp', 'castle', 'lighthouse']],
  ['forest', '숲·은행나무', ['ginkgo']],
  ['hill', '언덕·정자', ['gazebo', 'lookout']],
  ['lake', '호수·연못', ['lake', 'board', 'reeds', 'pond']],
  ['water', '시냇물·물가', ['lake', 'board', 'pond']],
  ['cottage', '집 앞', ['home']],
  ['tree', '나무 그늘', ['ginkgo', 'gazebo']],
];
export const PLACE_OF = Object.fromEntries(PLACE_GROUPS.map(([id, , places]) => [id, places]));
export const OPEN_FIELDS = ['field', 'flowers', 'beach'];   // where a dog that loved running runs about

// kinds of play: [id, label, brain play pattern (interaction/brain.js R.play), what it shows]
//   chase = runs off, looks back at you, comes back (a fetch / hide-and-seek run); bow = play bows in front of you with
//   little hops (a tug invitation); zoomies = runs about near you
export const PLAY_KINDS = [
  ['fetch', '공 던지기', 'chase'],
  ['tug', '터그 놀이', 'bow'],
  ['toy', '장난감 물고 다니기', 'zoomies'],
  ['hide', '숨바꼭질', 'chase'],
  ['water', '물놀이', 'zoomies'],
  ['dig', '땅 파기', 'zoomies'],
];
export const PLAY_OF = Object.fromEntries(PLAY_KINDS.map(([id, , play]) => [id, play]));

// the app's question list (onboarding + settings): like interaction CHOICES, minus the friends, with places and play reworked
export const APP_CHOICES = {
  spot: ['좋아하던 곳', PLACE_GROUPS.map(([id, label]) => [id, label])],   // [ob4] any number (none = no favourite)
  playKind: ['좋아하던 놀이', PLAY_KINDS.map(([id, label]) => [id, label])],
  water: ['물', [['like', '좋아함'], ['', '보통'], ['avoid', '싫어함']]],
  rain: ['비', [['dislike', '싫어함'], ['', '보통'], ['like', '좋아함']]],
  rhythm: ['하루 리듬', [['', '보통'], ['morning', '아침형'], ['evening', '저녁형'], ['sleepy', '종일 잠꾸러기']]],
  call: ['이름 부르면', [['always', '늘 달려옴'], ['', '대체로 옴'], ['selective', '기분 따라']]],
  affection: ['애정 표현', [['clingy', '찰싹 붙음'], ['', '다정함'], ['independent', '쿨함']]],
};
// running / chasing are habits now (they were "play" before): 갑자기 우다다 (zoomies) is the library's; '쫓아가기 좋아함'
// counts as the watcher habit (it already makes the dog chase creatures more: brain.js watchCreature)
export const APP_HABITS = HABITS.map(([id, label]) => [id, id === 'watcher' ? '움직이는 것 쫓아가기' : label]);

// [ob4] (2026-12-14, user) favourite places and play are lists now (any number): `spot` and `playKind` are saved as arrays.
// Older saves with one value (or '') still load: listOf() turns them into a list.
export const MULTI_CHOICES = ['spot', 'playKind'];
const PLACE_IDS = PLACE_GROUPS.map(([id]) => id), PLAY_IDS = PLAY_KINDS.map(([id]) => id);
export const listOf = (v, known) => [...new Set((Array.isArray(v) ? v : v ? [v] : []).filter((x) => !known || known.includes(x)))];

/** saved-form profile: spot / playKind as lists, play from the first kind of play; the memo's places as outing weights */
export function finishProfile(p, breed) {
  const q = normalizeProfile(p, breed);
  q.spot = listOf(q.spot, PLACE_IDS);
  q.playKind = listOf(q.playKind, PLAY_IDS);
  if (!q.playKind.length) q.playKind = [{ chase: 'fetch', bow: 'tug' }[q.play] || 'toy'];
  q.play = PLAY_OF[q.playKind[0]] || 'zoomies';
  if (q.playKind.includes('water') && !q.water) q.water = 'like';
  return q;
}

// [ob4] the brain (interaction/brain.js, shared, unchanged) reads one `spot` of its own kinds and one `play` pattern: this
// view gives it the first chosen place it knows (flowers / water / tree / cottage / bench) and a play pattern that turns
// between all chosen kinds of play (a new one every 40 s); the full lists stay in `spots` / `playKinds` (app/outings.js)
const BRAIN_SPOT = { flowers: 'flowers', water: 'water', lake: 'water', tree: 'tree', forest: 'tree', cottage: 'cottage', hill: 'bench' };
export function brainProfile(p, breed) {
  const q = finishProfile(p, breed);
  const view = { ...q, spots: q.spot, playKinds: q.playKind, spot: q.spot.map((s) => BRAIN_SPOT[s]).find(Boolean) || '' };
  const patterns = [...new Set(q.playKind.map((k) => PLAY_OF[k]).filter(Boolean))];
  Object.defineProperty(view, 'play', { enumerable: true, get: () => patterns.length < 2 ? patterns[0] || 'zoomies' : patterns[Math.floor(Date.now() / 40000) % patterns.length] });
  return view;
}

// ---- the memo -----------------------------------------------------------------------------------------------------------
const TRAIT_IDS = TRAIT_FIELDS.map(([k]) => k), HABIT_IDS = HABITS.map(([k]) => k);
// the fixed schema the model must fill (also sent to the server as the Ollama `format`); nothing else is read
export const MEMO_SCHEMA = {
  type: 'object',
  properties: {
    traits: { type: 'object', properties: Object.fromEntries(TRAIT_IDS.map((k) => [k, { type: 'integer', enum: [-1, 0, 1] }])) },
    habits: { type: 'array', items: { type: 'string', enum: HABIT_IDS } },
    places: { type: 'array', items: { type: 'string', enum: PLACE_GROUPS.map(([k]) => k) } },
    playKind: { type: 'string', enum: ['', ...PLAY_KINDS.map(([k]) => k)] },
    water: { type: 'string', enum: ['', 'like', 'avoid'] },
    rain: { type: 'string', enum: ['', 'like', 'dislike'] },
    rhythm: { type: 'string', enum: ['', 'morning', 'evening', 'sleepy'] },
    runsOpen: { type: 'boolean' },
  },
  required: ['traits', 'habits', 'places', 'playKind', 'water', 'rain', 'rhythm', 'runsOpen'],
};
const EMPTY = () => ({ traits: {}, habits: [], places: [], playKind: '', water: '', rain: '', rhythm: '', runsOpen: false });
/** keep only the schema's values (a model's answer, or anything stored) */
export function cleanFx(fx) {
  const o = EMPTY(); if (!fx || typeof fx !== 'object') return o;
  for (const k of TRAIT_IDS) { const v = Math.round(Number(fx.traits?.[k])); if (v === 1 || v === -1) o.traits[k] = v; }
  const S = MEMO_SCHEMA.properties;
  o.habits = [...new Set((Array.isArray(fx.habits) ? fx.habits : []).filter((h) => HABIT_IDS.includes(h)))].slice(0, 3);
  o.places = [...new Set((Array.isArray(fx.places) ? fx.places : []).filter((h) => S.places.items.enum.includes(h)))].slice(0, 3);
  for (const k of ['playKind', 'water', 'rain', 'rhythm']) if (S[k].enum.includes(fx[k])) o[k] = fx[k];
  o.runsOpen = fx.runsOpen === true;
  return o;
}
// keyword rules (the fallback, and always on top of the model for words that are plain): [regex, effect]
const KW = [
  [/(들판|잔디|풀밭|마당|운동장|공원)/, { places: ['field'] }],
  [/(뛰어|뛰|달리|달려|우다다|질주|왔다\s*갔다|왔다갔다)/, { habits: ['zoomies'], traits: { energy: 1 } }],
  [/((들판|잔디|풀밭|마당|운동장|공원|넓은|바닷가|해변|모래).{0,12}(뛰|달리|달려|우다다))|((뛰|달리|달려|우다다).{0,12}(들판|잔디|풀밭|마당|운동장|공원|넓은|바닷가|해변|모래))/, { runsOpen: true }],
  [/(꽃)/, { places: ['flowers'] }],
  [/(바다|바닷가|해변|모래사장|파도)/, { places: ['beach'] }],
  [/(숲|산책로|낙엽|은행)/, { places: ['forest'] }],
  [/(언덕|정자|높은\s*곳|전망)/, { places: ['hill'], habits: ['lookout'] }],
  [/(호수|연못|오리)/, { places: ['lake'] }],
  [/(물을?\s*좋아|물놀이|수영|헤엄|첨벙|개울|시냇물|냇가|계곡)/, { water: 'like', places: ['water'] }],
  [/(물을?\s*(싫어|무서워)|목욕을?\s*싫어)/, { water: 'avoid' }],
  [/(비\s*오는\s*날을?\s*좋아|빗속|비를?\s*좋아)/, { rain: 'like' }],
  [/(비를?\s*싫어|천둥)/, { rain: 'dislike' }],
  [/(낮잠|잠이\s*많|잠꾸러기|늘\s*자|많이\s*잤|자는\s*걸\s*좋아|졸려|꾸벅)/, { habits: ['napper'], rhythm: 'sleepy' }],
  [/(아침마다|아침형|새벽)/, { rhythm: 'morning' }],
  [/(저녁마다|밤마다|저녁형|밤에\s*신나)/, { rhythm: 'evening' }],
  [/(냄새|킁킁|코를?\s*박)/, { habits: ['sniffer'], traits: { curiosity: 1 } }],
  [/(쫓아|쫒아|잡으려|새를?\s*보면|나비)/, { habits: ['watcher'] }],
  [/(따라다|졸졸|껌딱지|옆에만|곁에만|붙어)/, { habits: ['followsMe'], traits: { sociability: 1 } }],
  [/(돌아보|쳐다보|눈을?\s*맞)/, { habits: ['checkIn'] }],
  [/(갸웃)/, { habits: ['tilter'] }],
  [/(기지개)/, { habits: ['stretcher'] }],
  [/(멀리\s*(보|바라)|창밖)/, { habits: ['lookout'] }],
  [/(겁이?\s*(좀\s*|조금\s*|꽤\s*)?많|겁쟁이|무서워|소심|낯가림|낯을?\s*가)/, { traits: { confidence: -1 } }],
  [/(용감|씩씩|당당|대담)/, { traits: { confidence: 1 } }],
  [/(느긋|얌전|조용|차분|게으)/, { traits: { energy: -1 } }],
  [/(활발|신나|에너지|장난꾸러기|까불)/, { traits: { energy: 1 } }],
  [/(호기심|궁금)/, { traits: { curiosity: 1 } }],
  [/(사람을?\s*좋아|애교|사랑이?\s*많)/, { traits: { sociability: 1 } }],
  [/(혼자\s*(있|노)|독립|시크|쿨)/, { traits: { sociability: -1 } }],
  [/(공\s*(놀이|던|물|가져|가지고)|공을|공만|프리스비|원반)/, { playKind: 'fetch' }],
  [/(터그|줄다리기|당기기)/, { playKind: 'tug' }],
  [/(인형|장난감)/, { playKind: 'toy' }],
  [/(숨바꼭질|숨기)/, { playKind: 'hide' }],
  [/(땅\s*파|땅파|구멍|흙)/, { playKind: 'dig' }],
  [/(소리에?\s*예민|예민|짖)/, { habits: ['alert'] }],
];
export function memoKeywords(text) {
  const t = String(text || ''), o = EMPTY();
  for (const [re, fx] of KW) if (re.test(t)) {
    for (const [k, v] of Object.entries(fx.traits || {})) o.traits[k] = v;
    for (const h of fx.habits || []) if (!o.habits.includes(h)) o.habits.push(h);
    for (const p of fx.places || []) if (!o.places.includes(p)) o.places.push(p);
    for (const k of ['playKind', 'water', 'rain', 'rhythm']) if (fx[k]) o[k] = fx[k];
    if (fx.runsOpen) o.runsOpen = true;
  }
  if (o.runsOpen) { for (const p of OPEN_FIELDS) if (!o.places.includes(p)) o.places.push(p); if (!o.habits.includes('zoomies')) o.habits.unshift('zoomies'); o.traits.energy = 1; }
  return cleanFx(o);
}
/** the memo -> effects: the local model (server) when it answers within `wait` ms, the keyword rules on top / instead */
export async function memoEffects(text, { name = '', wait = 15000 } = {}) {
  const memo = String(text || '').trim(); if (!memo) return { fx: EMPTY(), by: 'none' };
  const kw = memoKeywords(memo);
  let model = null;
  if (!(Object.keys(kw.traits).length || kw.habits.length || kw.places.length || kw.playKind || kw.water || kw.rain || kw.rhythm || kw.runsOpen)) try {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), wait);
    const r = await fetch('/api/memo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ctl.signal,
      body: JSON.stringify({ memo, name }) });
    clearTimeout(timer);
    if (r.ok) { const j = await r.json(); if (j?.fx) model = cleanFx(j.fx); }
  } catch { /* no server route, no model, or too slow: the keywords */ }
  // 2026-12-13 measured: exaone3.5:2.4b, even with a fixed effect list and quotes, adds traits / habits nobody wrote
  // (a running memo also got "겁이 많음" and "따라다님"). So the word list leads: when it understood the memo, its effects
  // are used as they are; the model reads only the memos the word list did not understand (its grounded effects, at most 3).
  const hit = Object.keys(kw.traits).length || kw.habits.length || kw.places.length || kw.playKind || kw.water || kw.rain || kw.rhythm || kw.runsOpen;
  if (hit || !model) return { fx: kw, by: hit ? 'keywords' : 'none' };
  const fx = cleanFx(model);
  if (fx.runsOpen) for (const p of OPEN_FIELDS) if (!fx.places.includes(p) && fx.places.length < 3) fx.places.push(p);
  return { fx, by: 'model' };
}
/** the memo's effects on a profile; `fixed` = fields the owner set by hand ('traits.energy', 'habits', 'spot', ...) */
export function applyMemo(p, fx, fixed = new Set()) {
  const q = { ...p, traits: { ...p.traits }, habits: [...(p.habits || [])] };
  fx = cleanFx(fx);
  for (const [k, v] of Object.entries(fx.traits)) if (!fixed.has('traits.' + k)) q.traits[k] = Math.max(-1, Math.min(1, (q.traits[k] ?? 0) + 0.5 * v));
  for (const h of fx.habits) if (!q.habits.includes(h)) q.habits.push(h);   // added even when the owner picked habits: the memo only adds
  for (const k of ['water', 'rain', 'rhythm']) if (fx[k] && !fixed.has(k)) q[k] = fx[k];
  if (fx.playKind && !fixed.has('playKind')) q.playKind = [fx.playKind];   // [ob4] lists
  if (!fixed.has('spot') && !listOf(q.spot).length && fx.places[0]) q.spot = [fx.places[0]];
  q.places = fx.places;          // outing weights (app/outings.js [ob3])
  q.runsOpen = fx.runsOpen;      // runs about on open fields (app/outings.js [ob3])
  q.memoFx = fx;
  return q;
}
