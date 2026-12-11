// Au revoir app - first-run setup (2026-12-11 redesign, user): the same steps and data in two skins to compare.
//   ?ui=paper  a small notebook on the house's desk: real paper pages, handwriting, lines to write on, breed stamps,
//              photos taped on a page, the period as ribbon bookmarks; pages turn (default)
//   ?ui=popup  a pop-up book: each step a spread whose paper pieces fold up on hinges, cut-out labels, the breeds as little
//              paper dogs standing up
// Steps: name → breed → photos (one pick: the first 4 are read for the coat, all of them go into the house album) →
//        the look (automatic coat, sliders, live preview; app/look/setup-look.js) → how fast the garden opens (3 / 6 / 9 months).
// Saved keys as before: au-revoir-setup, au-revoir-look-<breed>, the profile name, the album (IndexedDB), garden start date.
import { loadBreeds } from '../dog-library/index.js';
import { loadProfile, saveProfile } from '../interaction/profile.js';
import { holdMapStart, readSetup, saveSetup } from './setup.js';
import { importPhotos } from './memory-photos.js';
import { mountSetupLook } from './look/setup-look.js';   // [look] photo -> coat look, sliders, preview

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

const shortName = (name) => name.replace(/\s*\(.*\)\s*/, '').trim();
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

async function welcome() {
  const releaseMap = holdMapStart();
  warmMap();
  const breeds = await loadBreeds();
  document.head.insertAdjacentHTML('beforeend', `<link rel="stylesheet" href="${new URL(`./onboard/${SKIN}.css`, import.meta.url)}">`);
  const root = document.createElement('main');
  root.className = `welcome-screen ob ob-${SKIN}`;
  const steps = 5;
  root.innerHTML = `
    <div class="ob-stage">
      <form class="ob-book" novalidate autocomplete="off">
        <section class="ob-page" data-step="0">
          <p class="ob-kicker pc">Au revoir</p>
          <h1 class="ob-title pc">우리 아이의 이름을 적어 주세요</h1>
          <label class="ob-line pc"><span class="ob-label">이름</span><input name="dogName" maxlength="30" autocomplete="off" enterkeyhint="next" aria-label="강아지 이름"></label>
          <p class="ob-note pc">정원에서 이 이름으로 불러 줄게요.</p>${deco(0)}
        </section>
        <section class="ob-page" data-step="1" hidden>
          <h1 class="ob-title pc">누구를 가장 닮았나요?</h1>
          <div class="ob-breeds">${breeds.map((b, i) => `
            <label class="ob-breed pc"><input type="radio" name="breed" value="${b.id}"${i ? '' : ' checked'}><span class="ob-dog"><img src="./onboard/dogs/${b.id}.png" alt="" draggable="false"></span><span class="ob-breed-name">${shortName(b.name)}</span></label>`).join('')}
          </div>
          <p class="ob-note pc">털 색과 무늬는 다음 장에서 사진을 보고 맞춰요.</p>${deco(1)}
        </section>
        <section class="ob-page" data-step="2" hidden>
          <h1 class="ob-title pc">사진을 몇 장 붙여 주세요</h1>
          <p class="ob-note pc">처음 고른 네 장으로 털 색과 무늬를 읽고, 고른 사진은 모두 집의 사진첩에 담아요. 나중에 사진첩에서 더 넣을 수 있어요.</p>
          <div class="ob-photos pc"><div class="ob-thumbs"></div>
            <label class="ob-addphoto"><input name="photos" type="file" accept="image/*" multiple><span class="ob-add-label">사진 고르기</span></label></div>
          <p class="ob-status pc" role="status"></p>${deco(2)}
        </section>
        <section class="ob-page ob-look" data-step="3" hidden></section>
        <section class="ob-page" data-step="4" hidden>
          <h1 class="ob-title pc">정원이 열리는 속도</h1>
          <p class="ob-note pc">함께 지내는 동안 정원 바깥이 조금씩 열려요. 얼마에 걸쳐 열릴까요?</p>
          <div class="ob-months">
            <label class="ob-month pc"><input type="radio" name="months" value="3"><b>3개월</b><span>조금 빨리</span></label>
            <label class="ob-month pc"><input type="radio" name="months" value="6" checked><b>6개월</b><span>보통</span></label>
            <label class="ob-month pc"><input type="radio" name="months" value="9"><b>9개월</b><span>천천히</span></label>
          </div>
          <p class="ob-note pc">자주 들러 주면 조금 더 일찍 열리기도 해요.</p>${deco(4)}
        </section>
        <p class="welcome-error ob-error" role="alert"></p>
        <nav class="ob-nav"><button class="ob-back" type="button" hidden>앞 장</button><span class="ob-count" aria-live="polite"></span><button class="ob-next" type="submit">다음 장</button></nav>
      </form>
    </div>`;
  document.body.append(root);
  const form = root.querySelector('form'), fields = form.elements;
  const sections = [...form.querySelectorAll('.ob-page')];
  const back = form.querySelector('.ob-back'), next = form.querySelector('.ob-next'), count = form.querySelector('.ob-count');
  const error = form.querySelector('.ob-error'), status = form.querySelector('.ob-status'), thumbs = form.querySelector('.ob-thumbs');
  const breedId = () => form.querySelector('input[name=breed]:checked')?.value || breeds[0].id;
  let step = 0, lookBusy = false, moving = false;
  const look = mountSetupLook(sections[3], { breed: breedId, external: true, bg: null, busy: (on) => { lookBusy = on; next.disabled = on; },
    title: '이 모습이 닮았나요?', intro: '사진에서 읽은 털 색이에요. 손가락으로 돌려 보고, 아래에서 고칠 수 있어요.' });   // [look]
  for (const el of sections[3].children) el.classList.add('pc');
  sections[3].insertAdjacentHTML('beforeend', deco(3));

  // ---- the photos: one pick for both the coat (first 4) and the album (all) ---------------------------------------------
  const picked = []; let albumJob = Promise.resolve(), albumAdded = 0;
  const addLabel = form.querySelector('.ob-add-label');
  fields.photos.addEventListener('change', () => {
    const files = Array.from(fields.photos.files); fields.photos.value = '';
    if (!files.length) return;
    const before = picked.length; picked.push(...files);
    files.forEach((f, i) => { if (thumbs.children.length >= 9) return; const im = new Image(); im.alt = ''; im.src = URL.createObjectURL(f); im.className = 'ob-thumb'; im.style.setProperty('--r', `${((before + i) % 5 - 2) * 2.4}deg`); thumbs.append(im); });
    thumbs.dataset.more = picked.length > 9 ? `+${picked.length - 9}` : '';
    addLabel.textContent = '더 고르기';
    if (before < 4) look.read(picked.slice(0, 4));   // the coat is read from the first four
    albumJob = albumJob.then(() => importPhotos(files, (done, total) => { status.textContent = `사진첩에 담는 중… ${total}장 중 ${done}장`; }))
      .then((r) => { albumAdded += r.added; status.textContent = `사진첩에 ${albumAdded}장을 담았어요.` + (r.full ? ' 저장 공간이 부족해 멈췄어요.' : ''); })
      .catch(() => { status.textContent = '사진첩에 담지 못한 사진이 있어요. 나중에 집에서 다시 넣을 수 있어요.'; });
  });

  // ---- pages -----------------------------------------------------------------------------------------------------------
  const pcs = (s) => [...s.querySelectorAll('.pc')];
  async function show(index, dir = 1) {
    if (moving) return; moving = true;
    const from = sections[step], to = sections[index], anim = !reduced();
    error.textContent = '';
    if (anim && from !== to) {
      if (SKIN === 'popup') { pcs(from).forEach((p, i) => { p.style.transitionDelay = `${(pcs(from).length - i) * 25}ms`; p.classList.remove('up'); }); await wait(420); }
      else { from.classList.add(dir > 0 ? 'turn-out' : 'turn-back'); await wait(520); from.classList.remove('turn-out', 'turn-back'); }
    }
    step = index;
    sections.forEach((s, i) => { s.hidden = i !== index; });
    count.textContent = `${index + 1} / ${steps}`;
    back.hidden = index === 0;
    next.textContent = index === steps - 1 ? '정원으로' : index === 2 && !picked.length ? '나중에 할게요' : '다음 장';
    next.disabled = index === 3 && lookBusy;
    root.dataset.step = index;
    if (SKIN === 'popup') { pcs(to).forEach((p) => { p.style.transitionDelay = '0ms'; p.classList.remove('up'); }); to.offsetWidth;
      pcs(to).forEach((p, i) => { p.style.transitionDelay = `${120 + i * 70}ms`; p.classList.add('up'); }); }
    else if (anim && from !== to) { to.classList.add(dir > 0 ? 'turn-in' : 'turn-in-back'); setTimeout(() => to.classList.remove('turn-in', 'turn-in-back'), 560); }
    root.querySelector('.ob-stage').scrollTop = 0;
    if (index === 0) setTimeout(() => fields.dogName.focus({ preventScroll: true }), anim ? 500 : 0);
    moving = false;
  }
  // phones: keep the field in view above the keyboard
  fields.dogName.addEventListener('focus', () => setTimeout(() => fields.dogName.scrollIntoView({ block: 'center', behavior: 'smooth' }), 300));
  fields.photos.addEventListener('click', () => { if (step === 2 && !picked.length) next.textContent = '다음 장'; });
  form.addEventListener('change', (e) => { if (e.target.name === 'photos') next.textContent = '다음 장'; });

  back.onclick = () => { if (!moving && !lookBusy) show(step - 1, -1); };
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (moving || lookBusy) return;
    const name = fields.dogName.value.trim();
    if (!name) { error.textContent = '강아지 이름을 적어 주세요.'; if (step) show(0, -1); return; }
    if (step < steps - 1) { show(step + 1); return; }
    const breed = breedId();
    next.disabled = true; back.disabled = true;
    if (picked.length) { error.textContent = ''; status.textContent ||= '사진첩에 담는 중…'; await albumJob; }
    try {
      const saved = look.saved();   // [look] engine look + slider values (old readers still find coatColor)
      if (saved) localStorage.setItem('au-revoir-look-' + breed, JSON.stringify(saved)); else localStorage.removeItem('au-revoir-look-' + breed);
      saveProfile(breed, { ...loadProfile(breed), name });
      saveSetup({ breed, months: Number(form.querySelector('input[name=months]:checked')?.value || 6), startedAt: Date.now() });
    } catch { error.textContent = '설정을 저장하지 못했어요. 브라우저 저장 공간을 확인해 주세요.'; next.disabled = back.disabled = false; return; }
    const loading = document.createElement('div');
    loading.className = 'ob-loading';
    loading.setAttribute('role', 'status');
    loading.innerHTML = `<p>${name}의 정원을 펼치고 있어요…</p>`;
    look.dispose();   // [look] free the preview's WebGL context before the map
    if (SKIN === 'popup' && !reduced()) { pcs(sections[step]).forEach((p) => { p.style.transitionDelay = '0ms'; p.classList.remove('up'); }); await wait(380); }
    root.querySelector('.ob-stage').replaceChildren(loading);
    // Give the loading state a frame before synchronous scene construction.
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    releaseMap();
    await startMap();
    root.classList.add('ob-gone'); setTimeout(() => root.remove(), 700);
  };
  // reopening setup (?setup=1): the saved name, breed and period
  try {
    const s = readSetup(); if (s?.breed) { const r = form.querySelector(`input[name=breed][value="${s.breed}"]`); if (r) r.checked = true; fields.dogName.value = loadProfile(s.breed)?.name || ''; }
    if (s?.months) { const r = form.querySelector(`input[name=months][value="${s.months}"]`); if (r) r.checked = true; }
  } catch { /* first visit */ }
  step = 0; await show(0);
}

try {
  if (query.get('setup') === '1' || (!readSetup() && !query.has('dog') && !query.has('intro') && !query.has('unlock'))) await welcome();
  else await startMap();
} catch (error) { showLoadError(error); }
