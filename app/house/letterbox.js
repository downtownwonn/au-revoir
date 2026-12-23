// Letter box (편지 보관함) as a real object on the desk (2026-12-11, user): replaces the list UI. A wooden box sits on the
// letter desk; tapping its lid opens it and shows the saved letters standing in it as envelopes, a handwritten date on
// each. Tap one: it comes out and the letter unfolds (graphite text on the stationery). A pencil lies by the letter: tap it
// to write on the letter again, tap it again to put it down (saved, original date kept). A long press on the letter offers
// two paper slips: 버리기 / 그대로 두기. Tapping the desk puts the letter back, then closes the box and leaves the desk.
// Storage is the desk's own (`aurevoir.house.letter.v1:<createdAt>:<id>` = { createdAt, text, stationery }).
import { duckSound, sound } from '../sound/index.js'; // [sound]
import { stationeryId } from './stationery.js?v=2';
const PREFIX = 'aurevoir.house.letter.v1:';
const asset = (name) => new URL(name, import.meta.url).href;
const dateLabel = new Intl.DateTimeFormat('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' });
const dateShort = (t) => { const d = new Date(t); return `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}.`; };
const LONG_PRESS = 650;

function readLetters() {
  const out = [];
  for (const key of Object.keys(localStorage)) {
    if (!key.startsWith(PREFIX)) continue;
    const raw = localStorage.getItem(key);
    try {
      const record = JSON.parse(raw);
      // the desk saves createdAt as an ISO string; older test data used a number: accept both (2026-12-12 [mobile] fix: real letters never showed)
      const at = typeof record?.createdAt === 'number' ? record.createdAt : Date.parse(record?.createdAt);
      if (record && typeof record.text === 'string' && Number.isFinite(at)) out.push({ key, raw, record, at });
    } catch { /* not a letter */ }
  }
  return out.sort((a, b) => a.at - b.at);   // oldest at the back of the box
}

const pencilSvg = `
  <svg viewBox="0 0 200 18" aria-hidden="true">
    <defs>
      <linearGradient id="lb-pencil-body" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#a9b98c"/><stop offset=".35" stop-color="#8fa26f"/><stop offset=".7" stop-color="#7a8d5c"/><stop offset="1" stop-color="#65764b"/>
      </linearGradient>
      <linearGradient id="lb-pencil-band" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#e8dcc0"/><stop offset=".5" stop-color="#b9aa86"/><stop offset="1" stop-color="#8f8262"/>
      </linearGradient>
    </defs>
    <rect x="18" y="2" width="146" height="14" fill="url(#lb-pencil-body)"/>
    <path d="M18 6.6H164M18 11.4H164" stroke="#5d6e44" stroke-opacity=".35" stroke-width=".8"/>
    <rect x="4" y="2" width="15" height="14" rx="2.5" fill="#e59b8f"/>
    <rect x="15" y="1.5" width="8" height="15" fill="url(#lb-pencil-band)"/>
    <path d="M164 2L190 9L164 16Z" fill="#e7c896"/>
    <path d="M181.5 6.7L190 9L181.5 11.3Z" fill="#4a4640"/>
  </svg>`;

export function mountLetterBox({ shadow, room, previewMotion = false }) {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = asset('letterbox.css?v=2');
  shadow.append(link);

  const dialog = document.createElement('dialog');
  dialog.className = 'letter-desk letter-tin' + (previewMotion ? ' preview-motion' : '');
  dialog.setAttribute('aria-label', '편지 보관함');
  dialog.setAttribute('aria-description', '상자 뚜껑을 누르면 열려요. 편지 봉투를 누르면 꺼내 읽고, 책상을 누르면 다시 넣어요.');
  dialog.innerHTML = `
    <div class="letter-desk-art" aria-hidden="true"></div>
    <div class="lb-stage">
      <div class="lb-box">
        <div class="lb-inside">
          <div class="lb-slot" role="list" aria-label="넣어 둔 편지"></div>
          <p class="lb-empty" hidden>아직 넣어 둔 편지가 없어요</p>
        </div>
        <div class="lb-front" aria-hidden="true"><span class="lb-pull"></span></div>
        <button class="lb-lid" type="button" aria-label="편지 상자 열기">
          <span class="lb-lid-top"><span class="lb-label">편지</span></span>
        </button>
      </div>
      <div class="lb-reading" hidden>
        <div class="lb-paper" tabindex="-1">
          <span class="lb-crease" aria-hidden="true"></span>
          <time class="lb-date"></time>
          <p class="letter-text lb-text"><span class="letter-ink"></span></p>
          <textarea class="letter-body lb-edit" aria-label="고쳐 쓸 편지 내용" spellcheck="false" autocorrect="off" hidden></textarea>
        </div>
        <button class="lb-pencil" type="button" aria-label="연필로 고쳐 쓰기">${pencilSvg}</button>
        <div class="lb-slips" hidden>
          <button class="lb-slip lb-slip-throw" type="button">버리기</button>
          <button class="lb-slip lb-slip-keep" type="button">그대로 두기</button>
        </div>
      </div>
    </div>`;
  shadow.append(dialog);

  const $ = (s) => dialog.querySelector(s);
  const box = $('.lb-box'), lid = $('.lb-lid'), slot = $('.lb-slot'), empty = $('.lb-empty');
  const reading = $('.lb-reading'), paper = $('.lb-paper'), dateEl = $('.lb-date'), ink = $('.lb-text .letter-ink');
  const textEl = $('.lb-text'), edit = $('.lb-edit'), pencil = $('.lb-pencil'), slips = $('.lb-slips');
  const motion = () => previewMotion || !matchMedia('(prefers-reduced-motion: reduce)').matches;
  let letters = [], current = null, fromEnvelope = null, busy = false, pressTimer = 0;

  function fill() {
    letters = readLetters();
    slot.replaceChildren(...letters.map((letter, i) => {
      const env = document.createElement('button');
      env.type = 'button';
      env.className = 'lb-env';
      env.setAttribute('role', 'listitem');
      env.style.setProperty('--tilt', `${((Math.floor(letter.at / 1000) >>> 3) % 7 - 3) * 0.45}deg`);
      env.style.setProperty('--shift', `${((Math.floor(letter.at / 1000) >>> 6) % 5 - 2) * 2}px`);
      env.style.zIndex = String(i + 1);
      const when = new Date(letter.at);
      env.setAttribute('aria-label', `${dateLabel.format(when)}에 쓴 편지 꺼내기`);
      env.innerHTML = '<span class="lb-env-flap"></span>';
      const label = document.createElement('span');
      label.className = 'lb-env-date';
      label.textContent = dateShort(when);
      env.append(label);
      env.addEventListener('click', (event) => { event.stopPropagation(); takeOut(letter, env); });
      return env;
    }));
    empty.hidden = letters.length > 0;
  }

  // ---- the box
  function openLid() {
    if (box.classList.contains('open')) return;
    sound('lid'); // [sound]
    box.classList.add('open');
    lid.setAttribute('aria-label', '편지 상자 닫기');
    requestAnimationFrame(() => { slot.scrollTop = slot.scrollHeight; });
  }
  lid.addEventListener('click', (event) => {
    event.stopPropagation();
    if (box.classList.contains('open')) close(); else openLid();
  });

  function open(night) {
    fill();
    dialog.classList.toggle('night', night);
    box.classList.remove('open', 'leaving');
    reading.hidden = true;
    current = null;
    lid.setAttribute('aria-label', '편지 상자 열기');
    dialog.showModal();
    lid.focus({ preventScroll: true });
  }

  async function close() {
    if (busy || !dialog.open) return;
    if (current) { await putBack(); return; }
    if (box.classList.contains('open')) sound('lid', { volume: .8 }); // [sound]
    busy = true;
    if (motion()) {
      const wasOpen = box.classList.contains('open');
      box.classList.remove('open');
      if (wasOpen) await wait(560);
      box.classList.add('leaving');
      await wait(380);
      const art = $('.letter-desk-art');
      const fade = art.animate([{ opacity: getComputedStyle(art).opacity }, { opacity: 0 }], { duration: 420, easing: 'ease-in-out', fill: 'forwards' });
      await Promise.race([fade.finished.catch(() => {}), wait(900)]);   // never held open by a stalled animation
    }
    dialog.close();
    busy = false;
  }
  dialog.addEventListener('close', () => {
    duckSound('letterbox', false); // [sound]
    for (const a of dialog.getAnimations({ subtree: true })) if (a instanceof Animation && !(a instanceof CSSAnimation)) a.cancel();
    box.classList.remove('open', 'leaving'); reading.hidden = true; current = null; busy = false;
  });
  dialog.addEventListener('cancel', (event) => { event.preventDefault(); close(); });
  // a tap on the bare desk: put the letter back, or close the box
  dialog.addEventListener('click', (event) => {
    if (event.target.closest('.lb-paper, .lb-pencil, .lb-slip, .lb-lid, .lb-env')) return;
    if (!slips.hidden) { showSlips(false); return; }
    close();
  });

  // ---- one letter out of the box
  async function takeOut(letter, env) {
    if (busy || current) return;
    duckSound('letterbox', true); sound('envelope'); sound('letter', { delay: .16, volume: .65 }); // [sound]
    busy = true;
    current = letter; fromEnvelope = env;
    dateEl.dateTime = new Date(letter.at).toISOString();
    dateEl.textContent = dateLabel.format(new Date(letter.at));
    paper.dataset.stationery = stationeryId(letter.record.stationery);
    ink.textContent = letter.record.text;
    setEditing(false); showSlips(false);
    paper.scrollTop = 0;
    reading.hidden = false;
    if (motion()) {
      const a = env.getBoundingClientRect(), b = paper.getBoundingClientRect();
      env.classList.add('lifted');
      // the envelope rises out of the box, then the folded letter opens from its thirds
      const dx = a.left + a.width / 2 - (b.left + b.width / 2), dy = a.top - b.top;
      paper.animate([
        { transform: `translate(${dx}px, ${dy}px) scale(${a.width / b.width}, ${(a.height / b.height) * 0.9})`, opacity: 0.2, offset: 0 },
        { transform: `translate(0, ${b.height * 0.33}px) scale(.94, .34)`, opacity: 1, offset: 0.45 },
        { transform: 'translate(0, 0) scale(1, 1)', opacity: 1, offset: 1 },
      ], { duration: 1100, easing: 'cubic-bezier(.3,.7,.25,1)' });
      pencil.animate([{ opacity: 0, translate: '0 18px' }, { opacity: 1, translate: '0 0' }], { duration: 500, delay: 800, fill: 'backwards' });
      await wait(1100);
    }
    paper.focus({ preventScroll: true });
    busy = false;
  }

  async function putBack() {
    if (busy || !current) return;
    sound('fold'); // [sound]
    if (!edit.hidden) saveEdit();
    showSlips(false);
    busy = true;
    if (motion() && fromEnvelope?.isConnected) {
      const a = fromEnvelope.getBoundingClientRect(), b = paper.getBoundingClientRect();
      const dx = a.left + a.width / 2 - (b.left + b.width / 2), dy = a.top - b.top;
      pencil.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'forwards' });
      await paper.animate([
        { transform: 'translate(0, 0) scale(1, 1)', opacity: 1 },
        { transform: `translate(0, ${b.height * 0.33}px) scale(.94, .34)`, opacity: 1, offset: 0.5 },
        { transform: `translate(${dx}px, ${dy}px) scale(${a.width / b.width}, ${(a.height / b.height) * 0.9})`, opacity: 0 },
      ], { duration: 900, easing: 'cubic-bezier(.5,0,.6,1)' }).finished.catch(() => {});
      for (const an of pencil.getAnimations()) an.cancel();
    }
    reading.hidden = true;
    duckSound('letterbox', false); // [sound]
    fromEnvelope?.classList.remove('lifted');
    current = null; fromEnvelope = null; busy = false;
    fill();
  }

  // ---- the pencil: write on the letter again
  function setEditing(on) {
    edit.hidden = !on;
    textEl.hidden = on;
    pencil.classList.toggle('writing', on);
    pencil.setAttribute('aria-label', on ? '연필 내려놓기 (고친 내용 저장)' : '연필로 고쳐 쓰기');
  }
  edit.addEventListener('input', () => sound('pencil', { interval: .13 })); // [sound]
  function saveEdit() {
    const text = edit.value.trim();
    setEditing(false);
    if (!current || !text || text === current.record.text) return;
    if (localStorage.getItem(current.key) !== current.raw) { ink.textContent = current.record.text; return; }   // changed elsewhere: keep it
    const record = { ...current.record, text };
    const raw = JSON.stringify(record);
    try { localStorage.setItem(current.key, raw); } catch { return; }
    current.record = record; current.raw = raw;
    ink.textContent = text;
  }
  pencil.addEventListener('click', (event) => {
    event.stopPropagation();
    if (!current) return;
    showSlips(false);
    if (edit.hidden) {
      edit.value = current.record.text;
      setEditing(true);
      edit.focus({ preventScroll: true });
      edit.setSelectionRange(edit.value.length, edit.value.length);
    } else saveEdit();
  });

  // ---- a long press on the letter: throw it away?
  function showSlips(on) { slips.hidden = !on; paper.classList.toggle('held', on); }
  paper.addEventListener('pointerdown', (event) => {
    if (!edit.hidden || !event.isPrimary) return;
    const x = event.clientX, y = event.clientY;
    clearTimeout(pressTimer);
    pressTimer = setTimeout(() => showSlips(true), LONG_PRESS);
    const cancel = (e) => { if (e.type !== 'pointermove' || Math.hypot(e.clientX - x, e.clientY - y) > 10) { clearTimeout(pressTimer); off(); } };
    const off = () => { for (const t of ['pointerup', 'pointercancel', 'pointermove']) paper.removeEventListener(t, cancel); };
    for (const t of ['pointerup', 'pointercancel', 'pointermove']) paper.addEventListener(t, cancel);
  });
  paper.addEventListener('contextmenu', (event) => event.preventDefault());
  paper.addEventListener('click', (event) => event.stopPropagation());
  $('.lb-slip-keep').addEventListener('click', (event) => { event.stopPropagation(); showSlips(false); });
  $('.lb-slip-throw').addEventListener('click', async (event) => {
    event.stopPropagation();
    if (!current || busy) return;
    try { localStorage.removeItem(current.key); } catch { return; }
    sound('fold'); // [sound]
    showSlips(false);
    busy = true;
    if (motion()) {
      pencil.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 250, fill: 'forwards' });
      await paper.animate([
        { transform: 'none', opacity: 1, filter: 'none' },
        { transform: 'scale(.55, .45) rotate(-8deg)', opacity: 1, filter: 'brightness(.92)', offset: 0.55 },
        { transform: 'translate(0, 40%) scale(.12) rotate(-30deg)', opacity: 0, filter: 'brightness(.85)' },
      ], { duration: 800, easing: 'ease-in' }).finished.catch(() => {});
      for (const an of pencil.getAnimations()) an.cancel();
    }
    reading.hidden = true;
    current = null; fromEnvelope = null; busy = false;
    duckSound('letterbox', false); // [sound]
    fill();
  });

  return { open, dialog };
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
