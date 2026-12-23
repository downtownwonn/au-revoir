// Memory chat inside the house (2026-12-11, lead decision): its own button at the side of the room, not hooked into the
// album, letters or the map. A helper that helps the owner look back at memories. It never speaks as the dog.
// The server route is /api/chat in world/serve.py (Claude with a key in the server's environment, else a free local Ollama
// model). No model, offline or an error: prepared gentle replies, marked as such, so the sheet always works.

import { duckSound, sound } from '../sound/index.js'; // [sound]
const asset = (name) => new URL(name, import.meta.url).href;
const HISTORY = (dog) => 'aurevoir.house.chat.v1:' + dog;
const LETTERS = 'aurevoir.house.letter.v1:';
const NOTES = 'aurevoir.album.memo.v1:';
const KEEP = 60;            // messages kept per dog
const SEND = 12;            // recent messages sent with a request
const TIMEOUT = 45000;   // the local model's first reply can take a while to load
const BREEDS = { milk: '푸들', dachshund: '닥스훈트', corgi: '웰시코기', pom: '포메라니안', jindo: '진돗개', 'border-collie': '보더콜리' };

function readJson(key) { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } }

function whoIsTheDog() {
  const setup = readJson('au-revoir-setup');   // = app/setup.js readSetup (not imported: the house preview serves app/house/ only)
  const id = setup?.breed || new URLSearchParams(location.search).get('dog') || 'milk';
  const name = (readJson('au-revoir-profile-' + id)?.name || '').trim();
  return { id, name, breed: BREEDS[id] || id };
}

// Korean particle after a name: 이랑/랑, 과/와 by the last syllable's final consonant
const hasFinal = (word) => { const c = word.charCodeAt(word.length - 1) - 0xac00; return c >= 0 && c < 11172 && c % 28 > 0; };
const withName = (dog, a, b) => dog.name ? dog.name + (hasFinal(dog.name) ? a : b) : '강아지' + b;

// only text, and only a little of it: the three newest letters and a few album notes
function memoryContext() {
  const letters = [], notes = [];
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(LETTERS)) {
        const item = readJson(key);
        if (item && typeof item.text === 'string' && item.text.trim()) letters.push({ at: item.createdAt || 0, text: item.text.trim().slice(0, 500) });
      } else if (key.startsWith(NOTES)) {
        const item = readJson(key);
        const text = typeof item === 'string' ? item : item?.text;
        if (typeof text === 'string' && text.trim()) notes.push({ date: key.slice(NOTES.length).slice(0, 20), text: text.trim().slice(0, 80) });
      }
    }
  } catch { /* storage blocked: no context */ }
  letters.sort((a, b) => b.at - a.at);
  notes.sort((a, b) => (a.date < b.date ? 1 : -1));
  return {
    letters: letters.slice(0, 3).map(({ at, text }) => ({ date: at ? new Date(at).toISOString().slice(0, 10) : '', text })),
    notes: notes.slice(0, 8),
  };
}

// ---- prepared replies (no key / offline / error). Plainly a helper, never the dog.
const QUESTIONS = [
  (d) => `${withName(d, '과', '와')} 처음 만난 날, 기억나는 장면이 있나요?`,
  (d) => `${withName(d, '이가', '가')} 제일 좋아하던 산책길은 어디였어요?`,
  (d) => `${withName(d, '이가', '가')} 좋아하던 장난감이나 간식이 있었나요?`,
  () => '함께 있을 때 가장 편안했던 시간은 언제였어요?',
  (d) => `${withName(d, '이', '')} 이름을 부르면 어떻게 다가왔는지 떠올려 볼까요?`,
  () => '사진첩에서 다시 보고 싶은 날이 있나요?',
  () => '그날 날씨나 냄새처럼 작은 것도 괜찮아요. 하나만 들려주세요.',
];
const NOT_THE_DOG = /(인 ?척|처럼 ?말|흉내|대신 ?(말|대답)|되어 ?(줘|주세요)|목소리로|너 ?(는|가)? ?.{0,8}(맞|이지|지\?)|빙의|역할)/;
const MISSING = /(보고 ?싶|그립|그리워|미안|슬프|슬퍼|눈물|울었|울어|힘들)/;

function preparedReply(text, dog, turn) {
  const ask = QUESTIONS[turn % QUESTIONS.length](dog);
  if (NOT_THE_DOG.test(text))
    return `저는 ${withName(dog, '이', '')} 대신 말할 수는 없어요. 대신 ${withName(dog, '이', '')} 이야기를 함께 기억해 드릴게요. ${ask}`;
  if (MISSING.test(text))
    return `그 마음, 천천히 꺼내 놓아도 괜찮아요. ${ask}`;
  if (text.trim().length < 6) return ask;
  return `들려주셔서 고마워요. 소중한 기억이네요. ${ask}`;
}

// Looks. Default (2026-12-12, user): a calm modern chat like ChatGPT / Claude on a phone: no feature name anywhere, a
// chat-bubble icon in the room's corner, a full-height sheet, the owner's words in right-hand bubbles, the replies as
// plain text, a rounded input bar with a send arrow, a typing indicator. It should feel like a friend to talk to.
// Kept for comparison: `?chat=paper` (notebook on the desk) and `?chat=popup` (pop-up book page), 2026-12-11.
const SKIN = { paper: 'paper', popup: 'popup' }[new URLSearchParams(location.search).get('chat')] || 'app';
const pencil = `<svg viewBox="0 0 200 18" aria-hidden="true"><rect x="18" y="2" width="146" height="14" fill="#8fa26f"/>
  <rect x="18" y="2" width="146" height="5" fill="#a9b98c"/><rect x="18" y="12" width="146" height="4" fill="#6f8152"/>
  <rect x="4" y="2" width="15" height="14" rx="2.5" fill="#e59b8f"/><rect x="15" y="1.5" width="8" height="15" fill="#c2b391"/>
  <path d="M164 2L190 9L164 16Z" fill="#e7c896"/><path d="M181.5 6.7L190 9L181.5 11.3Z" fill="#4a4640"/></svg>`;
const bubbleIcon = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4.2c-4.6 0-8.3 3.1-8.3 7 0 2.1 1.1 4 2.9 5.3-.2 1.2-.8 2.4-1.7 3.3 1.9 0 3.6-.7 4.8-1.7.7.2 1.5.2 2.3.2 4.6 0 8.3-3.1 8.3-7s-3.7-7.1-8.3-7.1z" fill="currentColor"/>
  <circle cx="8.4" cy="11.3" r="1.05" fill="var(--icon-dot)"/><circle cx="12" cy="11.3" r="1.05" fill="var(--icon-dot)"/><circle cx="15.6" cy="11.3" r="1.05" fill="var(--icon-dot)"/></svg>`;
// [chat2] the map's button: an outlined bubble in the map's plain icon style (warm white, soft dark shadow, no background)
const plainIcon = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4.6c-4.4 0-7.9 2.9-7.9 6.6 0 2 1 3.8 2.7 5-.2 1.1-.8 2.2-1.6 3.1 1.8 0 3.4-.6 4.6-1.6.7.2 1.4.2 2.2.2 4.4 0 7.9-2.9 7.9-6.7S16.4 4.6 12 4.6z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/>
  <circle cx="8.6" cy="11.3" r="1.15" fill="currentColor"/><circle cx="12" cy="11.3" r="1.15" fill="currentColor"/><circle cx="15.4" cy="11.3" r="1.15" fill="currentColor"/></svg>`;
const arrowUp = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 18.5V6M6.5 11.2 12 5.7l5.5 5.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const chevronDown = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6.5 9.5 5.5 5.5 5.5-5.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
// [ob5] (2026-12-14, user) no starter chips, no placeholder: on open the greeting is the only text; the owner starts

const markup = {
  app: `
    <div class="chat-page">
      <header class="chat-bar">
        <button class="chat-close" type="button" aria-label="닫기">${chevronDown}</button>
        <h2 class="chat-title" id="chat-title" tabindex="-1"><span class="sr-only">대화</span></h2>
        <span class="chat-bar-end" aria-hidden="true"></span>
      </header>
      <ol class="chat-log" aria-live="polite"></ol>
      <form class="chat-form">
        <div class="chat-field">
          <textarea class="chat-input" rows="1" maxlength="400" aria-label="메시지"></textarea>
          <button class="chat-send" type="submit" aria-label="보내기" disabled>${arrowUp}</button>
        </div>
      </form>
    </div>`,
  page: `
    <div class="chat-bg" aria-hidden="true"></div>
    <div class="chat-page">
      <div class="chat-rings" aria-hidden="true"></div>
      <h2 class="chat-title" id="chat-title" tabindex="-1">이야기</h2>
      <ol class="chat-log" aria-live="polite"></ol>
      <form class="chat-form">
        <textarea class="chat-input" rows="1" maxlength="400" aria-label="적을 이야기"></textarea>
        <button class="chat-send" type="submit" aria-label="적어 두기">${pencil}</button>
      </form>
    </div>`,
};

// [chat2] (2026-12-14, user) the same chat on the map: same history, same look. The map's button is a plain icon like
// the map's other buttons (no filled background), bottom right under 🐕 / 🏠. The sheet is see-through (house or map behind).
export function mountMapChat({ hud = document.getElementById('map-hud') || document.body, night = () => false } = {}) {
  const host = document.createElement('div');
  host.className = 'map-chat';
  host.style.cssText = 'position:absolute;right:max(12px,env(safe-area-inset-right));bottom:max(12px,env(safe-area-inset-bottom));width:44px;height:44px;z-index:31;';
  const shadow = host.attachShadow({ mode: 'open' });
  hud.append(host);
  for (const ev of ['pointerdown', 'pointermove', 'pointerup', 'wheel', 'touchstart', 'touchmove']) host.addEventListener(ev, (e) => e.stopPropagation());
  const inHouse = () => document.documentElement.classList.contains('in-house');
  const chat = createChat({ shadow, parent: shadow, place: 'map', night, gone: inHouse });
  // the room covers the map: the map's sheet closes when the house opens
  new MutationObserver(() => { if (inHouse() && chat.sheet.open) chat.sheet.close(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  return { ...chat, host };
}

export function mountChat({ shadow, house }) {
  // the icon sits in .house but outside the mirrored .room
  const chat = createChat({ shadow, parent: house, place: 'house', night: () => !!house.querySelector('.room.night'), gone: () => house.hidden });
  // leaving the house closes the sheet with it
  new MutationObserver(() => { if (house.hidden && chat.sheet.open) chat.sheet.close(); }).observe(house, { attributes: true, attributeFilter: ['hidden'] });
  return chat;
}

function createChat({ shadow, parent, place, night, gone }) {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = asset('chat.css?v=4');
  shadow.prepend(link);

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'chat-open ' + (place === 'map' ? 'plain' : SKIN === 'app' ? 'icon' : 'tag');
  button.setAttribute('aria-label', '이야기 나누기');
  button.title = '이야기 나누기';
  button.innerHTML = place === 'map' ? plainIcon : SKIN === 'app' ? bubbleIcon : '<span class="chat-open-tape" aria-hidden="true"></span>이야기';
  parent.append(button);

  const sheet = document.createElement('dialog');
  sheet.className = 'chat skin-' + SKIN + ' at-' + place;
  sheet.setAttribute('aria-labelledby', 'chat-title');
  sheet.innerHTML = SKIN === 'app' ? markup.app : markup.page;
  shadow.append(sheet);

  const find = (s) => sheet.querySelector(s);
  const log = find('.chat-log'), form = find('.chat-form'), input = find('.chat-input'), send = find('.chat-send');
  let dog, history = [], busy = false;

  function load() {
    dog = whoIsTheDog();
    history = readJson(HISTORY(dog.id));
    if (!Array.isArray(history)) history = [];
    // the page looks start with a greeting card; the app look shows its greeting as the empty state instead
    if (!history.length && SKIN !== 'app') history.push({ role: 'assistant', text: greeting(), at: Date.now(), prepared: true });
  }
  const greeting = () => '주변에 말하지 못한 마음이 있다면, 여기에 편하게 털어놓으세요.';   // (user, 2026-12-12) the old 'I am not the dog' line felt artificial
  function store() {
    try { localStorage.setItem(HISTORY(dog.id), JSON.stringify(history.slice(-KEEP))); } catch { /* full or blocked: keep in memory */ }
  }
  function note({ role, text, prepared, at }, fresh = false) {
    const li = document.createElement('li');
    li.className = 'chat-msg ' + (role === 'user' ? 'from-owner' : 'from-helper') + (fresh ? ' fresh' : '');
    li.style.setProperty('--tilt', `${(((at || 0) >>> 4) % 5 - 2) * 0.6}deg`);
    const words = document.createElement('span');
    words.className = 'chat-words';
    words.textContent = text;
    li.append(words);
    if (prepared && role !== 'user' && SKIN !== 'app') li.dataset.prepared = '';
    return li;
  }
  // the app look: the greeting at the top (no starters [ob5])
  function intro() {
    const li = document.createElement('li');
    li.className = 'chat-intro';
    const mark = document.createElement('span');
    mark.className = 'chat-intro-mark';
    mark.innerHTML = bubbleIcon;
    const words = document.createElement('p');
    words.textContent = greeting();
    li.append(mark, words);
    return li;
  }
  function render(freshLast = 0) {
    const items = history.map((m, i) => note(m, i >= history.length - freshLast));
    log.replaceChildren(...(SKIN === 'app' ? [intro(), ...items] : items));
    log.scrollTop = log.scrollHeight;
  }

  // [chat2] opening the sheet lets the server read this owner's prompt into the local model while they type (no reply)
  function warm() {
    const recent = history.slice(-SEND).map(({ role, text }) => ({ role, text }));
    fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ warm: true, dog: { name: dog.name, breed: dog.breed }, memories: memoryContext(), messages: recent }) }).catch(() => {});
  }

  async function ask(text) {
    const recent = history.slice(-SEND).map(({ role, text }) => ({ role, text }));
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), TIMEOUT);
    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dog: { name: dog.name, breed: dog.breed }, memories: memoryContext(), messages: recent }),
        signal: ctl.signal,
      });
      if (!response.ok) throw new Error('chat ' + response.status);
      const { reply } = await response.json();   // no model on the server: 200 with reply null -> prepared reply
      if (typeof reply !== 'string' || !reply.trim()) throw new Error('empty reply');
      return { text: reply.trim(), prepared: false };
    } catch {
      const turns = history.filter((m) => m.role === 'user').length;
      return { text: preparedReply(text, dog, turns - 1), prepared: true };
    } finally { clearTimeout(timer); }
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text || busy) return;
    sound('send'); // [sound]
    busy = true; input.value = ''; sync();
    history.push({ role: 'user', text, at: Date.now() });
    store(); render(1);
    const waiting = note({ role: 'assistant', text: SKIN === 'app' ? '' : '…', at: Date.now() }, true);
    waiting.classList.add('chat-waiting');
    waiting.setAttribute('aria-label', '답을 쓰는 중');
    if (SKIN === 'app') waiting.querySelector('.chat-words').innerHTML = '<i></i><i></i><i></i>';
    log.append(waiting); log.scrollTop = log.scrollHeight;
    const reply = await ask(text);
    if (sheet.open && !gone()) sound('receive'); // [sound]
    history.push({ role: 'assistant', text: reply.text, at: Date.now(), ...(reply.prepared && { prepared: true }) });
    store(); render(1);
    busy = false; sync();
  });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); form.requestSubmit(); }
  });
  function sync() {   // the field grows with the text (up to ~5 lines); the arrow wakes up when there is something to send
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 120) + 'px';
    send.disabled = busy || (SKIN === 'app' && !input.value.trim());
  }
  input.addEventListener('input', sync);

  // phones: keep the input bar above the on-screen keyboard (the visual viewport shrinks while it is open)
  function fitKeyboard() {
    const vv = window.visualViewport;
    if (!vv || !sheet.open) return;
    const frame = sheet.getBoundingClientRect();
    const covered = Math.max(0, frame.bottom - (vv.offsetTop + vv.height));
    sheet.style.setProperty('--kb', covered + 'px');
    if (covered) setTimeout(() => { log.scrollTop = log.scrollHeight; }, 220);   // after the bar has moved up
  }
  window.visualViewport?.addEventListener('resize', fitKeyboard);
  window.visualViewport?.addEventListener('scroll', fitKeyboard);

  button.addEventListener('click', () => {
    load(); render(); warm();
    sheet.classList.toggle('night', !!night());
    sheet.showModal();
    duckSound('chat', true); // [sound]
    sync(); fitKeyboard();
    find('.chat-title').focus({ preventScroll: true });
    log.scrollTop = log.scrollHeight;
  });
  find('.chat-close')?.addEventListener('click', () => sheet.close());
  // page looks: a tap on the desk / table outside the page closes it
  sheet.addEventListener('click', (event) => { if (SKIN !== 'app' && !event.target.closest('.chat-page')) sheet.close(); });
  sheet.addEventListener('close', () => { input.blur(); sheet.style.removeProperty('--kb'); });
  sheet.addEventListener('close', () => duckSound('chat', false)); // [sound]

  return { button, sheet };
}
