// [house5] (2026-12-14, user) a short note for every album day, written by itself.
// Nothing here can see the photos, so a note never says what happened: it only uses what is known (the date, weekday,
// season, the time of day the photos were taken, how many there were, the first page) and stays warm and general,
// e.g. "봄날 오후, 함께한 하루". The owner's own note (index.js noteKey) always wins and is never overwritten.
//
//   templateNote(facts, name)  -> a note right away (picked by the date, so a day always keeps the same one)
//   autoNote(date, facts, name) -> the stored model note for this day if one passed the checks, else the template
//   refineNotes(entries, name, { signal, onNote }) -> in the background, one day at a time: asks the local model (the
//       existing note route POST /__album-note) to say the same facts in its own words; the reply is kept only when it
//       is short, Korean only and adds no event, place or person that was not in the facts. Stored per date.
const AUTO_KEY = (date) => 'aurevoir.album.auto.v1:' + date;
const SEASON = ['겨울', '겨울', '봄', '봄', '봄', '여름', '여름', '여름', '가을', '가을', '가을', '겨울'];
const WEEKDAY = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'];
const SEASON_WARM = { 봄: '따스한 봄날', 여름: '푸르른 여름날', 가을: '선선한 가을날', 겨울: '포근한 겨울날' };
const HOLIDAY = { '01-01': '새해 첫날', '12-24': '크리스마스 이브', '12-25': '크리스마스', '12-31': '한 해의 마지막 날' };

const hasFinal = (word) => { const c = word.charCodeAt(word.length - 1) - 0xac00; return c >= 0 && c < 11172 && c % 28 > 0; };
const withWa = (name) => name + (hasFinal(name) ? '과' : '와');

// the time of day of most of the day's photos (minutes from midnight), or '' when unknown
function partOfDay(minutes) {
  if (!minutes?.length) return '';
  const sorted = minutes.slice().sort((a, b) => a - b), mid = sorted[Math.floor(sorted.length / 2)] / 60;
  const spread = sorted[sorted.length - 1] - sorted[0];
  if (spread > 8 * 60) return '하루 종일';
  return mid < 5 ? '밤' : mid < 11 ? '아침' : mid < 14 ? '한낮' : mid < 18 ? '오후' : mid < 21 ? '저녁' : '밤';
}

export function dayFacts(facts = {}) {
  const [y, m, d] = (facts.day || '').split('-').map(Number);
  if (!y || !m || !d) return { undated: true, count: facts.count || 0, first: facts.first };
  const date = new Date(y, m - 1, d);
  const key = `${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  return {
    season: SEASON[m - 1], weekday: WEEKDAY[date.getDay()], part: partOfDay(facts.minutes), count: facts.count || 0,
    first: Boolean(facts.first), holiday: HOLIDAY[key] || '', weekend: date.getDay() === 0 || date.getDay() === 6, seed: y * 400 + m * 32 + d,
  };
}

// A few warm, general lines; every word is either a known fact or a generic word (함께, 하루, 시간, 기억 ...).
export function templateNote(facts, name = '') {
  const f = dayFacts(facts);
  const pick = (list) => list[(f.seed ?? (f.count + 7)) % list.length];
  const together = name ? `${withWa(name)} 함께한` : '함께한';
  if (f.undated) return pick(['날짜 모를 어느 날의 우리', '언제였는지 몰라도 함께한 날', '어느 날, 우리 둘']);
  const S = f.season, P = f.part && f.part !== '하루 종일' ? f.part : '';
  if (f.first) return `앨범의 첫 장, ${S}날${P ? ' ' + P : ''}`;
  if (f.holiday) return pick([`${f.holiday}, ${together} 하루`, `${f.holiday}를 함께`]);
  const lines = [
    `${S}날${P ? ' ' + P : ''}, ${together} 하루`,
    `${SEASON_WARM[S]}의 ${f.weekday}`,
    `${f.weekday}${P ? ' ' + P : ''}, 곁에 있던 시간`,
    `${SEASON_WARM[S]}, ${together} 시간`,
  ];
  if (f.part === '하루 종일') lines.push(`${S}날 하루 종일 함께`);
  if (P === '아침') lines.push(`${S}날 아침의 기억`);
  if (P === '저녁' || P === '밤') lines.push(`${S}날 ${P}, 함께였던 우리`);
  if (f.weekend) lines.push(`${S}날 주말, ${together} 하루`);
  if (f.count >= 6) lines.push(`사진을 ${f.count}장이나 남긴 ${S}날`);
  return pick(lines);
}

function readAuto(date) {
  try { return JSON.parse(localStorage.getItem(AUTO_KEY(date))); } catch { return null; }
}

export function autoNote(date, facts, name = '', preparedTemplate) {
  const stored = readAuto(date);
  return stored?.text && stored.v === 1 ? stored.text : preparedTemplate ?? templateNote(facts, name);
}

// The model can't see the photos and likes to add a walk, a friend or a beach (measured 2026-12-14 with exaone3.5:2.4b:
// "봄날 토요일 오후, 콩이와 함께 산책했어요", "가을날 수요일, 친구와 함께"). So a model note is kept only when EVERY word
// is a known fact (the keywords), the dog's name, or one of a few warm general words, with at most a particle after it.
const GENERAL = ['함께', '함께한', '함께였던', '함께했던', '하루', '날', '시간', '기억', '우리', '곁', '곁에', '곁에서', '있던',
  '보낸', '그날', '어느', '소중한', '다정한', '따스한', '포근한', '선선한', '푸르른', '따뜻한', '행복한', '고마운', '나란히',
  '앨범', '첫', '장', '봄', '여름', '가을', '겨울', '봄날', '여름날', '가을날', '겨울날', '주말', '한낮', '아침', '오후', '저녁', '밤', '종일'];
const PARTICLES = ['', '의', '에', '에서', '과', '와', '을', '를', '은', '는', '이', '가', '도', '이와', '이랑', '랑', '이의'];
const OK = /^[가-힣0-9 ,.·!~]+$/;

export function checkModelNote(text, keywords, name = '') {
  const line = (text || '').trim().replace(/^["“”']+|["“”']+$/g, '').replace(/[.。]$/, '');
  if (!line || line.length > 22 || !OK.test(line)) return null;
  const allowed = new Set([...GENERAL, ...keywords.split(/\s+/).filter(Boolean), ...(name ? [name] : [])]);
  for (const word of line.split(/[\s,.·!~]+/).filter(Boolean)) {
    if (!PARTICLES.some((tail) => word.length > tail.length && allowed.has(tail ? word.slice(0, -tail.length) : word))) return null;
  }
  return line;
}

export function noteKeywords(facts, name = '') {
  const f = dayFacts(facts);
  if (f.undated) return '';
  return [f.holiday, `${f.season}날`, f.weekday, f.part, name ? withWa(name) + ' 함께' : '함께', f.first ? '앨범의 첫 장' : '']
    .filter(Boolean).join(' ');
}

// one day at a time, oldest first; stops when `signal` aborts (the album closes) and picks up next time
export async function refineNotes(entries, name, { signal, onNote = () => {}, ownNote = () => false } = {}) {
  let alive = false;   // the model has answered once in this run
  for (const { date, facts } of entries) {
    if (signal?.aborted) return;
    if (!facts?.day || ownNote(date) || readAuto(date)?.v === 1) continue;
    const keywords = noteKeywords(facts, name);
    if (!keywords) continue;
    let text = null;
    try {
      const response = await fetch('/__album-note', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keywords }), signal: AbortSignal.any([signal, AbortSignal.timeout(25000)].filter(Boolean)),
      });
      if (response.status === 404 || response.status === 501) return;   // no note route on this server: templates only
      if (!response.ok && !alive) return;   // 502 before any answer = no local model right now: templates, ask again next time
      if (response.ok) { alive = true; text = checkModelNote((await response.json())?.text, keywords, name); }
    } catch (error) {
      if (signal?.aborted) return;
      if (error?.name === 'TimeoutError' || error?.name === 'TypeError') return;   // nothing answers: templates only
    }
    // a refused or odd reply keeps the template for good (by: 'template'), so the model is asked once per day
    const kept = { v: 1, text: text || templateNote(facts, name), by: text ? 'local' : 'template' };
    try { localStorage.setItem(AUTO_KEY(date), JSON.stringify(kept)); } catch { return; }
    onNote(date, kept.text);
  }
}
