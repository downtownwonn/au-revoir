// Au revoir app - first-run setup. 2026-12-12 (user): the note (paper) skin is the one, simplified to three pages:
//   name → photos (one pick: up to 4 well-lit ones are read for the breed and coat, every photo goes into the house album;
//   the page only says it is looking, never the result) → how fast the garden opens (a number line, 3–9 months, default 6).
//   No breed page, no look page: the dog is first seen when it comes out of the cottage in the map's opening.
//   ?ui=popup still dresses the same pages in the pop-up book skin (kept, not maintained).
// Saved keys as before: au-revoir-setup ({ breed, months, startedAt }), au-revoir-look-<breed>, the profile name, the album
// (IndexedDB), progress reset.
import { loadProfile, saveProfile, defaultProfile, TRAIT_FIELDS } from '../interaction/profile.js';
import { APP_CHOICES as CHOICES, APP_HABITS as HABITS, MULTI_CHOICES, finishProfile, memoEffects, memoKeywords, applyMemo } from './profile-app.js';   // [ob3] world places, real play, no friends, the memo counts
import { holdMapStart, readSetup, saveSetup } from './setup.js';
import { importPhotos, imageCanvas, setWorkGate, waitForPhotoWork } from './memory-photos.js';
import { resetProgress } from './progress.js';   // [progress]
import { sound as playSound, holdOutdoorSound, earlyMusic } from './sound/index.js'; // [sound] [opening2] holdOutdoorSound
import { unlockAudio } from './pop-sound.js';
import { mountSplash, DOG_IMG } from './onboard/splash.js';   // [ob5] the title screen
import { ICONS, PLAY_ICON } from './onboard/icons.js';   // [ob4] drawings for the places / play tiles   // the opening's "뿅" may play after this gesture

// ==== [ob6] WELCOME_TEXT: the two welcome pages' words, all in one place (2026-12-15) =================================
// Swap the owner's chosen sentences here. `title` may use <br> for its line break; each entry of `notes` is one paragraph.
const WELCOME_TEXT = {
  page1: {
    kicker: 'Au revoir',
    title: '안녕하세요.<br>환영해요.',
    notes: ['많이 힘드셨죠.', '이곳에서는 서두르지 않아도 괜찮아요.'],
  },
  page2: {
    title: '함께한 날들을<br>돌아보며',
    notes: ['Au revoir에서 함께한 추억을 돌아보며,<br>천천히 나아가요.', '먼저 아이에 대해 조금만 들려주세요.<br>떠오르지 않는 건 건너뛰어도 괜찮아요.'],
  },
};
// =====================================================================================================================

const query = new URLSearchParams(location.search);
const SKIN = query.get('ui') === 'popup' ? 'popup' : 'paper';
let mapModule;

function warmMap() {
  mapModule ??= import('./blockout.js');
  // The launch screen reports load failures after the user finishes setup.
  mapModule.catch(() => {});
}

async function startMap() {
  try {
    warmMap();
    await mapModule;   // the photos live in the house album now (bookshelf); the temporary map button is gone
  } catch (error) { showLoadError(error); }
}

function showLoadError(error) {
  console.error(error);
  const message = document.createElement('p');
  message.className = 'welcome-load-error';
  message.textContent = '화면을 불러오지 못했어요. 인터넷 연결을 확인하고 새로고침해 주세요.';
  document.body.append(message);
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// popup skin: paper scenery that folds up last on every spread (hills behind, trees / flowers / the cottage in front)
const tree = (x, s, c) => `<g transform="translate(${x} 92) scale(${s})"><rect x="-3" y="-26" width="6" height="28" fill="#b9946f" stroke="#fff" stroke-width="1.5"/><circle cx="0" cy="-40" r="20" fill="${c}" stroke="#fff" stroke-width="2"/><circle cx="-11" cy="-30" r="11" fill="${c}" stroke="#fff" stroke-width="2"/></g>`;
const flower = (x, y, c) => `<g transform="translate(${x} ${y})"><path d="M0 0v-14" stroke="#8fae7e" stroke-width="2"/>${[0, 72, 144, 216, 288].map((a) => `<circle cx="${(Math.cos(a / 57.3) * 4).toFixed(1)}" cy="${(-16 + Math.sin(a / 57.3) * 4).toFixed(1)}" r="3.6" fill="${c}" stroke="#fff" stroke-width="1"/>`).join('')}<circle cx="0" cy="-16" r="2.2" fill="#f6d77e"/></g>`;
const cottage = (x) => `<g transform="translate(${x} 94)"><rect x="-26" y="-34" width="52" height="34" fill="#fbf3e6" stroke="#fff" stroke-width="2"/><path d="M-32 -32 L0 -58 L32 -32 Z" fill="#b9a9d4" stroke="#fff" stroke-width="2"/><path d="M4 0v-20a7 7 0 0 1 14 0v20z" fill="#d9b38c"/><rect x="-18" y="-26" width="13" height="11" fill="#ffe8a8"/></g>`;
const DECO = [
  [cottage(250), tree(70, 1, '#f2c6cf'), tree(318, .8, '#c7dcae'), flower(120, 100, '#f2c6cf'), flower(140, 104, '#fff'), flower(190, 102, '#cdbfe6')],
  [tree(40, .9, '#c7dcae'), tree(326, 1.05, '#f2c6cf'), flower(110, 102, '#fff'), flower(250, 104, '#f2c6cf'), flower(270, 100, '#cdbfe6')],
  [tree(56, 1, '#f2c6cf'), tree(300, .85, '#c7dcae'), flower(160, 104, '#cdbfe6'), flower(200, 100, '#fff')],
  [tree(30, .8, '#c7dcae'), tree(334, .8, '#f2c6cf'), flower(80, 104, '#fff'), flower(290, 104, '#f2c6cf')],
  [tree(60, .9, '#c7dcae'), cottage(180), tree(300, 1.05, '#f2c6cf'), flower(240, 104, '#fff'), flower(110, 102, '#f2c6cf')],
];
const deco = (i) => SKIN !== 'popup' ? '' : `<svg class="ob-deco ob-hills pc" viewBox="0 0 360 110" aria-hidden="true"><path d="M0 110 V70 Q60 40 130 62 T250 52 T360 66 V110 Z" fill="#cfe0bd" stroke="#fff" stroke-width="2"/><path d="M0 110 V88 Q90 66 180 84 T360 80 V110 Z" fill="#b5cd9f" stroke="#fff" stroke-width="2"/></svg>
  <svg class="ob-deco ob-front pc" viewBox="0 0 360 110" aria-hidden="true">${DECO[i].join('')}</svg>`;
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// the dog is read from the photos (2026-12-12, user): app/look/read-dog.js readDog(canvases) -> { breed, look, confidence,
// source } (another worker's module); while it is missing or fails, the coat is read as before (look.js) on breed milk
async function readTheDog(files) {
  const canvases = [];
  for (const f of files) { try { canvases.push(await imageCanvas(f, 1280)); } catch { /* unreadable photo */ } }
  if (!canvases.length) return null;
  try {
    const { readDog } = await import('./look/read-dog.js');
    const r = await readDog(canvases);
    if (r?.breed) {
      const lk = r.look || null;
      return { breed: r.breed, saved: lk ? (lk.auto && lk.ui ? lk : { ...lk, coatColor: lk.base, source: r.source }) : null };
    }
  } catch { /* not there yet, or it failed: the coat alone */ }
  const { autoLook, uiFromAuto, savedLook } = await import('./look/look.js');
  const r = await autoLook(files, 'milk');
  return { breed: 'milk', saved: r?.auto ? savedLook(r.auto, uiFromAuto(r.auto), r.source) : null };
}
// up to 4 well-lit photos for the reading: mean brightness closest to a good exposure, too dark / blown out last
async function wellLit(files, n = 4) {
  const scored = [];
  for (const f of files) {
    try { const c = await imageCanvas(f, 64), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let s = 0;
      for (let i = 0; i < d.length; i += 4) s += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
      scored.push({ f, k: Math.abs(s / (d.length / 4) / 255 - 0.55) }); } catch { /* skip */ }
  }
  return scored.sort((a, b) => a.k - b.k).slice(0, n).map((x) => x.f);
}

async function welcome() {
  const releaseMap = holdMapStart();
  holdOutdoorSound(true);   // [opening2] only the onboarding's own paper / UI cues while it is open
  warmMap();
  import('./look/read-dog.js').then((m) => m.readDog?.ready?.()).catch(() => {});   // preload the reader while the owner writes the name
  document.head.insertAdjacentHTML('beforeend', `<link rel="stylesheet" href="${new URL(`./onboard/${SKIN}.css?v=ob6`, import.meta.url)}">`);
  const root = document.createElement('main');
  root.className = `welcome-screen ob ob-${SKIN}`;
  const G = 2;   // [ob5] (2026-12-14, user) two short welcome pages before the questions (not counted in "1 / 9")
  const steps = 9 + G;   // [ob4] places and play have a page each (multi-select tiles with drawings)
  // [opening2] (2026-12-13, user: bigger words on phones) the likes are spread over pages, so each fits one phone screen
  // [ob3] (2026-12-13, user) places + play / water, rain, day, name call / affection + the memo (it changes how the dog lives)
  const LIKES = Object.entries(CHOICES), LIKES_B = LIKES.slice(2, 6), LIKES_C = LIKES.slice(6);
  // [ob4] (2026-12-14, user) favourite places and play: any number, each a small drawing on a paper tile
  const tiles = (k) => `<div class="ob-tiles" role="group" aria-label="${CHOICES[k][0]}">${CHOICES[k][1].map(([v, t]) => `<label class="ob-tile"><input type="checkbox" name="c-${k}" value="${v}">${ICONS[k === 'playKind' ? PLAY_ICON[v] : v] || ''}<span>${t.replace('·', '·<wbr>')}</span></label>`).join('')}</div>`;
  const likeRows = (list) => list.map(([k, [label, opts]]) => `<div class="ob-choice" role="radiogroup" aria-label="${label}"><span class="ob-choice-name">${label}</span><span class="ob-choice-opts">${opts.map(([v, t]) => `<label><input type="radio" name="c-${k}" value="${v}"><span>${t}</span></label>`).join('')}</span></div>`).join('');
  root.innerHTML = `
    <div class="ob-stage">
      <form class="ob-book" novalidate autocomplete="off">
        <section class="ob-page ob-guide" data-step="g0">
          <p class="ob-kicker pc">${WELCOME_TEXT.page1.kicker}</p>
          <h1 class="ob-title pc">${WELCOME_TEXT.page1.title}</h1>
          ${WELCOME_TEXT.page1.notes.map((t) => `<p class="ob-note pc">${t}</p>`).join('')}${SKIN === 'paper' ? '' : deco(0)}
        </section>
        <section class="ob-page ob-guide" data-step="g1" hidden>
          <h1 class="ob-title pc">${WELCOME_TEXT.page2.title}</h1>
          ${WELCOME_TEXT.page2.notes.map((t) => `<p class="ob-note pc">${t}</p>`).join('')}${deco(4)}
        </section>
        <section class="ob-page" data-step="0" hidden>
          <h1 class="ob-title pc">우리 아이의 이름을 적어 주세요</h1>
          <label class="ob-line pc"><span class="ob-label">이름</span><input name="dogName" maxlength="30" autocomplete="off" enterkeyhint="next" aria-label="강아지 이름"></label>
          ${deco(0)}
        </section>
        <section class="ob-page" data-step="1" hidden>
          <h1 class="ob-title pc">사진을 몇 장 골라 주세요</h1>
          <p class="ob-note pc">온몸이 잘 보이는 밝은 사진이면 좋아요. 사진을 보고 정원에서 만날 모습을 준비할게요.</p>
          <p class="ob-note pc">고른 사진은 모두 집의 사진첩에 담겨요.</p>
          <div class="ob-photos pc"><div class="ob-thumbs" aria-live="polite"></div>
            <label class="ob-addphoto"><input name="photos" type="file" accept="image/*" multiple><span class="ob-add-label">사진 고르기</span></label></div>
          <p class="ob-status pc" role="status"></p>${deco(2)}
        </section>
        <section class="ob-page ob-traits" data-step="2" hidden>
          <h1 class="ob-title pc">어떤 아이였나요?</h1>
          ${TRAIT_FIELDS.map(([k, label, lo, hi]) => `<div class="ob-scale pc"><span class="ob-scale-name">${label}</span>
            <span class="ob-scale-line"><span class="ob-scale-ticks" aria-hidden="true">${[0, 1, 2, 3, 4].map((i) => `<i class="${i % 2 ? '' : 'big'}" style="--p:${i / 4}"></i>`).join('')}</span>
            <input type="range" name="t-${k}" min="-1" max="1" step="0.25" value="0" aria-label="${label}: ${lo}에서 ${hi}까지"></span>
            <span class="ob-scale-end lo">${lo}</span><span class="ob-scale-end hi">${hi}</span></div>`).join('')}
          ${deco(1)}
        </section>
        <section class="ob-page ob-habits" data-step="3" hidden>
          <h1 class="ob-title pc">자주 하던 버릇이 있었나요?</h1>
          <p class="ob-note pc">생각나는 것을 모두 골라 주세요.</p>
          <div class="ob-stickers pc">${HABITS.map(([id, label], i) => `<label class="ob-sticker" style="--r:${((i * 37) % 7 - 3) * 0.8}deg"><input type="checkbox" name="habit" value="${id}"><span>${label}</span></label>`).join('')}</div>
          ${deco(3)}
        </section>
        <section class="ob-page ob-likes ob-pick" data-step="4" hidden>
          <h1 class="ob-title pc">좋아하던 곳</h1>
          <p class="ob-note pc">생각나는 곳을 모두 골라 주세요.</p>
          ${tiles('spot')}
        </section>
        <section class="ob-page ob-likes ob-pick" data-step="5" hidden>
          <h1 class="ob-title pc">좋아하던 놀이</h1>
          <p class="ob-note pc">함께 하던 놀이를 모두 골라 주세요.</p>
          ${tiles('playKind')}
        </section>
        <section class="ob-page ob-likes" data-step="6" hidden>
          <h1 class="ob-title pc">이런 아이였어요</h1>
          <div class="ob-choices pc">${likeRows(LIKES_B)}</div>
        </section>
        <section class="ob-page ob-likes ob-likes-memo" data-step="7" hidden>
          <h1 class="ob-title pc">기억나는 모습</h1>
          <div class="ob-choices pc">${likeRows(LIKES_C)}</div>
          <label class="ob-memo pc"><span class="ob-label">떠오르는 모습을 적어 주세요</span><textarea name="memo" maxlength="120" rows="3" autocomplete="off" enterkeyhint="done" placeholder="들판에서 왔다갔다 뛰어다니는 걸 좋아했어요" aria-label="기억나는 모습"></textarea></label>
        </section>
        <section class="ob-page" data-step="8" hidden>
          <h1 class="ob-title pc">정원이 열리는 속도</h1>
          <p class="ob-note pc">함께 지내는 동안 정원 바깥이 조금씩 열려요.<br>얼마에 걸쳐 열릴까요?</p>
          <div class="ob-period pc">
            <output class="ob-months-value" for="months">6개월</output>
            <div class="ob-numline"><input type="range" name="months" id="months" min="3" max="9" step="1" value="6" aria-label="정원이 열리는 기간 (개월)">
              <div class="ob-ticks" aria-hidden="true">${[3, 4, 5, 6, 7, 8, 9].map((m) => `<i class="${m % 3 ? '' : 'big'}" style="--p:${(m - 3) / 6}">${m % 3 ? '' : `<b>${m}</b>`}</i>`).join('')}</div></div>
          </div>
          <p class="ob-note pc">자주 들러 주면 조금 더 일찍 열리기도 해요.</p>${deco(4)}
        </section>
        <p class="welcome-error ob-error" role="alert"></p>
        <nav class="ob-nav"><button class="ob-back" type="button" hidden>앞 장</button><span class="ob-count" aria-live="polite"></span><button class="ob-next" type="submit">다음 장</button></nav>
      </form>
    </div>`;
  document.body.append(root);
  // [ob4] the owner's own spiral binding: app/onboard/notebook.png (a transparent strip, see paper.css) replaces the drawn one
  if (SKIN === 'paper') { const nb = new Image(); nb.onload = () => root.classList.add('ob-has-notebook'); nb.src = new URL('./onboard/notebook.png', import.meta.url).href; }
  const form = root.querySelector('form'), fields = form.elements;
  const sections = [...form.querySelectorAll('.ob-page')];
  const back = form.querySelector('.ob-back'), next = form.querySelector('.ob-next'), count = form.querySelector('.ob-count');
  const error = form.querySelector('.ob-error'), status = form.querySelector('.ob-status'), thumbs = form.querySelector('.ob-thumbs');
  const monthsOut = form.querySelector('.ob-months-value');
  let step = 0, moving = false, readJobDone = () => {};
  const showMonths = () => { const m = Number(fields.months.value); monthsOut.textContent = `${m}개월`; fields.months.style.setProperty('--v', (m - 3) / 6); };
  fields.months.addEventListener('input', showMonths);
  form.addEventListener('input', (event) => { if (event.target.type === 'range') playSound('slider', { interval: .14 }); }); // [sound] [ob4] a dry pencil tick
  form.addEventListener('click', (event) => { if (event.target.closest('button, label') && !event.target.matches('input[type=range]')) playSound('tap', { interval: .085 }); }); // [sound]

  // ---- the photos: one pick; up to 4 well-lit ones are read for the dog (breed + coat), all of them go into the album ------
  const picked = []; let albumJob = Promise.resolve(), readJob = Promise.resolve(null), readTurn = 0, reading = false;
  let mapStarting;
  setWorkGate(async () => {
    await new Promise((resolve) => window.requestIdleCallback ? requestIdleCallback(resolve) : setTimeout(resolve, 32));
    if (!mapStarting) return;
    await mapStarting.catch(() => {});
    if (window.__albumPrep) await waitForPhotoWork();
  });
  const addLabel = form.querySelector('.ob-add-label'), PILE = 4;   // [ob3]
  const say = () => { status.textContent = reading ? '사진을 보고 있어요…' : picked.length ? '사진을 잘 받았어요. 고마워요.' : ''; };
  fields.photos.addEventListener('change', () => {
    const files = Array.from(fields.photos.files); fields.photos.value = '';
    if (!files.length) return;
    const before = picked.length; picked.push(...files);
    // [ob3] (2026-12-13, user: hundreds of photos spilled over the buttons) a small fanned pile of the first four, the rest a count
    files.forEach((f, i) => { if (thumbs.querySelectorAll('.ob-thumb').length >= PILE) return; const k = before + i, im = new Image(); im.alt = ''; im.decoding = 'async';
      im.src = URL.createObjectURL(f); im.className = 'ob-thumb'; im.style.setProperty('--r', `${[-9, 6, -3, 10][k % 4]}deg`); im.style.setProperty('--x', `${[-34, 30, -8, 14][k % 4]}%`); im.style.setProperty('--y', `${[4, -2, 6, 0][k % 4]}%`); im.style.zIndex = String(k + 1); thumbs.append(im); });
    thumbs.querySelector('.ob-more')?.remove();
    if (picked.length > PILE) { const more = document.createElement('span'); more.className = 'ob-more'; more.textContent = `+${picked.length - PILE}`; thumbs.append(more); }
    thumbs.setAttribute('aria-label', `사진 ${picked.length}장`);
    addLabel.textContent = '더 고르기'; if (step === G + 1) next.textContent = '다음 장';
    const turn = ++readTurn; reading = true; say();
    readJob = wellLit(picked).then(readTheDog).catch(() => null).finally(() => { if (turn === readTurn) { reading = false; say(); } });
    readJob.then((r) => { if (turn === readTurn) readJobDone(r); });
    albumJob = albumJob.then(async () => {
      const { added } = await importPhotos(files, () => {});
      if (added) import('./house/album-source.js?v=7').then(({ prepareAlbum }) =>
        prepareAlbum({ step: waitForPhotoWork, name: () => fields.dogName.value.trim() })).catch(() => {});
    }).catch(() => {});
  });

  // [sample] (2026-12-16, owner) `?sample=milk`: the photo page starts with the owner's approved sample photos of Milk
  // (app/sample/milk/, only the shooting date kept) so a visitor without dog photos can try the whole flow
  const sample = new URLSearchParams(location.search).get('sample');
  if (sample && /^[a-z]+$/.test(sample)) (async () => {
    try {
      const base = new URL(`./sample/${sample}/`, import.meta.url);
      const list = await (await fetch(new URL('list.json', base))).json();
      const files = await Promise.all(list.map(async (n) => new File([await (await fetch(new URL(n, base))).blob()], n, { type: 'image/jpeg' })));
      const dt = new DataTransfer(); files.forEach((f) => dt.items.add(f));
      fields.photos.files = dt.files; fields.photos.dispatchEvent(new Event('change'));
    } catch {}
  })();

  // ---- personality, habits, likes: only what the owner changes is kept; the rest is the detected breed's own default ------
  const touched = new Set();   // 'traits.energy', 'habits', 'spot', 'memo', ...
  let prefillBreed = null;
  const prefill = (breed) => {   // the breed's defaults on every field the owner has not touched yet
    if (breed === prefillBreed) return; prefillBreed = breed; const d = finishProfile(defaultProfile(breed), breed);   // [ob3] playKind
    for (const [k] of TRAIT_FIELDS) if (!touched.has('traits.' + k)) fields['t-' + k].value = String(d.traits[k] ?? 0);
    if (!touched.has('habits')) for (const c of form.querySelectorAll('input[name=habit]')) c.checked = d.habits.includes(c.value);
    for (const k of Object.keys(CHOICES)) if (!touched.has(k)) {
      if (MULTI_CHOICES.includes(k)) continue;   // [ob4] the tiles start empty: only what the owner picks (untouched = the breed's own)
      const r = form.querySelector(`input[name="c-${k}"][value="${d[k] ?? ''}"]`); if (r) r.checked = true; }
  };
  form.addEventListener('input', (e) => { const n = e.target.name || '';
    if (n.startsWith('t-')) touched.add('traits.' + n.slice(2)); else if (n === 'habit') touched.add('habits'); else if (n.startsWith('c-')) touched.add(n.slice(2)); else if (n === 'memo') touched.add('memo');
    if (step >= G + 2 && step <= G + 7) next.textContent = '다음 장'; });
  const inLikes = (i, t) => (i -= G, i === 4 ? t === 'spot' : i === 5 ? t === 'playKind' : ({ 6: LIKES_B, 7: LIKES_C }[i] || []).some(([k]) => k === t) || (i === 7 && t === 'memo'));   // [opening2] [ob3] [ob4]
  const pageTouched = (i) => [...touched].some((t) => { const j = i - G; return j === 2 ? t.startsWith('traits.') : j === 3 ? t === 'habits' : j >= 4 && j <= 7 ? inLikes(i, t) : false; });   // [ob5] page index - G
  // [ob3] the memo changes the profile (app/profile-app.js): read in the background once the owner leaves its page
  let memoJob = Promise.resolve(null), memoRead = null;
  const readMemo = () => { const t = fields.memo.value.trim(); if (t === memoRead) return; memoRead = t;
    memoJob = t ? memoEffects(t, { name: fields.dogName.value.trim(), wait: 20000 }).catch(() => null) : Promise.resolve(null); };
  const profileFor = (breed, name, memo) => {
    const p = finishProfile(defaultProfile(breed), breed); p.name = name;
    for (const [k] of TRAIT_FIELDS) if (touched.has('traits.' + k)) p.traits[k] = Number(fields['t-' + k].value);
    if (touched.has('habits')) p.habits = [...form.querySelectorAll('input[name=habit]:checked')].map((c) => c.value);
    for (const k of Object.keys(CHOICES)) if (touched.has(k)) p[k] = MULTI_CHOICES.includes(k) ? [...form.querySelectorAll(`input[name="c-${k}"]:checked`)].map((c) => c.value)   // [ob4] lists
      : form.querySelector(`input[name="c-${k}"]:checked`)?.value ?? '';
    if (touched.has('memo')) p.memo = fields.memo.value.trim();
    const fixed = new Set([...touched].filter((t) => t !== 'memo'));
    return memo?.fx ? applyMemo(finishProfile(p, breed), memo.fx, fixed) : finishProfile(p, breed);   // [ob3]
  };
  prefill('milk');
  readJobDone = (r) => { if (r?.breed) prefill(r.breed); };

  // ---- pages -----------------------------------------------------------------------------------------------------------
  const pcs = (s) => [...s.querySelectorAll('.pc')];
  async function show(index, dir = 1) {
    if (moving) return; moving = true;
    const from = sections[step], to = sections[index], anim = !reduced();
    if (from !== to) playSound('notebook'); // [sound]
    error.textContent = '';
    if (anim && from !== to) {
      if (SKIN === 'popup') { pcs(from).forEach((p, i) => { p.style.transitionDelay = `${(pcs(from).length - i) * 25}ms`; p.classList.remove('up'); }); await wait(420); }
      else { from.classList.add(dir > 0 ? 'turn-out' : 'turn-back'); await wait(520); from.classList.remove('turn-out', 'turn-back'); }
    }
    step = index;
    sections.forEach((s, i) => { s.hidden = i !== index; });
    count.textContent = index < G ? '' : `${index - G + 1} / ${steps - G}`;   // [ob5] the welcome pages are not counted
    back.hidden = index === 0;
    const j = index - G;   // [ob5]
    next.textContent = index === steps - 1 ? '정원으로' : j === 1 && !picked.length ? '나중에 할게요' : j >= 3 && j <= 7 && !pageTouched(index) ? '건너뛰기' : '다음 장';
    if (j > 7) readMemo();   // [ob3] [ob4] the memo is on page 8
    root.dataset.step = index;
    if (SKIN === 'popup') { pcs(to).forEach((p) => { p.style.transitionDelay = '0ms'; p.classList.remove('up'); }); to.offsetWidth;
      pcs(to).forEach((p, i) => { p.style.transitionDelay = `${120 + i * 70}ms`; p.classList.add('up'); }); }
    else if (anim && from !== to) { to.classList.add(dir > 0 ? 'turn-in' : 'turn-in-back'); setTimeout(() => to.classList.remove('turn-in', 'turn-in-back'), 560); }
    root.querySelector('.ob-stage').scrollTop = 0;
    if (index === G) setTimeout(() => fields.dogName.focus({ preventScroll: true }), anim ? 500 : 0);
    moving = false;
  }
  // the book follows the visible height (the keyboard shrinks it on phones), and the name line is scrolled into view
  const PHONE = matchMedia('(pointer: coarse) and (max-width: 900px)').matches;   // [opening2] desktop: the 9:16 frame (welcome.css)
  const fitVV = () => { if (!PHONE) return; const vv = window.visualViewport; root.style.setProperty('--ob-h', `${Math.round(vv ? vv.height : innerHeight)}px`); if (vv) root.style.top = `${Math.round(vv.offsetTop)}px`; };
  fitVV(); window.visualViewport?.addEventListener('resize', fitVV); window.visualViewport?.addEventListener('scroll', fitVV); addEventListener('resize', fitVV);
  const keepName = () => { if (document.activeElement === fields.dogName) fields.dogName.scrollIntoView({ block: 'center' }); };
  window.visualViewport?.addEventListener('resize', () => setTimeout(keepName, 60));
  fields.dogName.addEventListener('focus', () => setTimeout(keepName, 300));
  fields.memo.addEventListener('focus', () => setTimeout(() => fields.memo.scrollIntoView({ block: 'center' }), 300));
  fields.memo.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); fields.memo.blur(); } });   // [ob3] one memo, no line breaks

  back.onclick = () => { if (!moving) show(step - 1, -1); };
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (moving) return;
    const name = fields.dogName.value.trim();
    if (!name && step >= G) { error.textContent = '강아지 이름을 적어 주세요.'; if (step !== G) show(G, -1); return; }   // [ob5] not on the welcome pages
    if (step < steps - 1) { show(step + 1); return; }
    unlockAudio();   // the last tap: sound may start (the opening's pop)
    next.disabled = true; back.disabled = true;
    const loading = document.createElement('div');
    loading.className = 'ob-loading'; loading.setAttribute('role', 'status');
    loading.innerHTML = `<p>${name}의 정원을 펼치고 있어요…</p>`;
    // [lead 2026-12-15] (user: it froze on the last page) show the loading page FIRST, then the photo reading, the album
    // import and the garden's construction: any pause now happens on this calm page, never on page 9
    if (SKIN === 'popup' && !reduced()) { pcs(sections[step]).forEach((p) => { p.style.transitionDelay = '0ms'; p.classList.remove('up'); }); await wait(380); }
    root.querySelector('.ob-stage').replaceChildren(loading);
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    await wait(120);
    readMemo();   // [ob3] (no-op when it was read on the way)
    const [read, , memo] = await Promise.all([readJob, albumJob, Promise.race([memoJob, wait(22000).then(() => ({ fx: memoKeywords(fields.memo.value) }))])]);
    const breed = read?.breed || 'milk', months = Math.max(3, Math.min(9, Math.round(Number(fields.months.value) || 6)));
    try {
      if (read?.saved) localStorage.setItem('au-revoir-look-' + breed, JSON.stringify(read.saved)); else localStorage.removeItem('au-revoir-look-' + breed);
      saveProfile(breed, profileFor(breed, name, memo));   // the owner's answers on the detected breed's defaults (+ the memo [ob3])
      saveSetup({ breed, months, startedAt: Date.now() });
      resetProgress();   // [progress] a new setup starts the phases from the garden again
    } catch { error.textContent = '설정을 저장하지 못했어요. 브라우저 저장 공간을 확인해 주세요.'; next.disabled = back.disabled = false; loading.innerHTML = `<p>설정을 저장하지 못했어요. 새로고침 후 다시 시도해 주세요.</p>`; return; }
    // Give the loading state a frame before synchronous scene construction.
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    releaseMap();
    mapStarting = startMap();
    await mapStarting;
    // [ob4] (2026-12-14, user: water / nature sounds while the onboarding was still on screen) the first map frame can take
    // many seconds on a phone (shaders) while the loading page stays painted: the outdoor sound waits for two drawn frames
    // and the end of the fade, so it starts only once the onboarding is really gone
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    root.classList.add('ob-gone');
    await wait(reduced() ? 0 : 700); root.remove();
    holdOutdoorSound(false);   // [opening2] the garden's sound starts with the map (the opening)
  };
  // reopening setup (?setup=1): the saved name and period
  try {
    const s = readSetup(); if (s?.breed) fields.dogName.value = loadProfile(s.breed)?.name || '';
    if (Number.isInteger(s?.months)) fields.months.value = String(s.months);
  } catch { /* first visit */ }
  showMonths();
  step = 0; await show(0);
}

// [ob5] (2026-12-14, user) the title screen on every plain launch: before the onboarding, and over the map while it loads.
// Test links (?dog=, ?intro=, ?unlock=, ?x=) skip it; ?splash=0 skips, ?splash=1 forces. The music box starts with it.
const SPLASH = query.get('splash') === '1' || (query.get('splash') !== '0' && !['dog', 'intro', 'unlock', 'x'].some((k) => query.has(k)));
const splash = SPLASH ? (window.__splash = mountSplash()) : null;
if (splash) earlyMusic(true);
try {
  if (query.get('setup') === '1' || (!readSetup() && !query.has('dog') && !query.has('intro') && !query.has('unlock'))) { splash?.done(3400); await welcome(); }
  else {
    await startMap();
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));   // the map is drawn under it
    await splash?.done(1600);
  }
} catch (error) { splash?.done(0); showLoadError(error); }
