import { TRAIT_FIELDS, loadProfile, saveProfile } from '../../interaction/profile.js';
import { APP_CHOICES as CHOICES, APP_HABITS as HABITS, MULTI_CHOICES, finishProfile, memoEffects, applyMemo } from '../profile-app.js';   // [ob4] MULTI_CHOICES   // [ob3] the app's places / play; the memo counts
import { readSetup } from '../setup.js';
import { info, resetProgress, PHASES } from '../progress.js';
import { clearPhotos } from '../memory-photos.js';
import { makeBackup, saveBackup, readBackup, restoreBackup, lastBackup } from '../backup.js';   // [backup]
import { readPreferences, savePreference } from './prefs.js';
import { setSoundVolumes, sound } from '../sound/index.js';

const thumb = (id) => new URL(`../../world/thumbs/${id}.jpg`, import.meta.url);
const section = (title, body, open = false) => `<details${open ? ' open' : ''}><summary>${title}</summary><div class="app-setting-body">${body}</div></details>`;
const range = (id, label) => `<label class="app-volume"><span>${label}</span><output for="app-vol-${id}"></output><input id="app-vol-${id}" type="range" min="0" max="100" name="${id}"></label>`;
const volumes = { master: '전체', music: '음악', ambience: '자연의 소리', effects: '효과음' };

async function restart(eraseMemories) {
  if (eraseMemories) await clearPhotos();
  for (const key of Object.keys(localStorage)) {
    if (/^au-revoir-(look|profile)-/.test(key) || ['au-revoir-setup', 'au-revoir-opening'].includes(key)
      || (eraseMemories && /^(aurevoir\.house\.letter\.v1:|aurevoir\.album\.memo\.v1:)/.test(key))) localStorage.removeItem(key);
  }
  resetProgress();
  const url = new URL(location.href);
  for (const name of ['setup', 'dog', 'unlock', 'world', 'intro', 'opening', 'demo', 'x', 'z']) url.searchParams.delete(name);
  location.assign(url);
}

function profileEditor(form, breed, save) {
  const f = form.elements;
  function reset() {
    const profile = finishProfile(loadProfile(breed), breed);   // [ob3] playKind for older saves
    f.dogName.value = profile.name;
    for (const [key] of TRAIT_FIELDS) f[key].value = profile.traits[key];
    for (const input of form.querySelectorAll('[name=habit]')) input.checked = profile.habits.includes(input.value);
    for (const key of Object.keys(CHOICES)) if (MULTI_CHOICES.includes(key)) { for (const c of form.querySelectorAll(`[name=${key}]`)) c.checked = profile[key].includes(c.value); } else f[key].value = profile[key];   // [ob4] lists
    f.memo.value = profile.memo || '';
    form.querySelector('output').value = '';
  }
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const selected = new FormData(form);
    const before = loadProfile(breed);
    let profile = { ...before, name: f.dogName.value.trim() };
    if (!profile.name) { f.dogName.focus(); return; }
    for (const [key] of TRAIT_FIELDS) profile.traits[key] = Number(f[key].value);
    for (const key of Object.keys(CHOICES)) profile[key] = MULTI_CHOICES.includes(key) ? selected.getAll(key) : f[key].value;   // [ob4] lists
    profile.habits = selected.getAll('habit');
    profile.memo = f.memo.value.trim();
    // [ob3] a changed memo is read again (local model / word list); the owner's hand-set answers above stay as set
    if (profile.memo !== (before.memo || '')) { form.querySelector('output').value = '기억을 읽고 있어요…';
      const memo = profile.memo ? await memoEffects(profile.memo, { name: profile.name }).catch(() => null) : null;
      const fixed = new Set(['spot', 'playKind', 'water', 'rain', 'rhythm', ...TRAIT_FIELDS.map(([k]) => 'traits.' + k)]);
      profile = memo?.fx ? applyMemo(finishProfile(profile, breed), memo.fx, fixed) : { ...finishProfile(profile, breed), places: [], runsOpen: false, memoFx: null }; }
    else profile = finishProfile(profile, breed);
    saveProfile(breed, profile);
    save(profile);
    form.querySelector('output').value = '저장했어요.';
  });
  return reset;
}

function lookEditor(panel, breed) {
  const input = panel.querySelector('input'), result = panel.querySelector('output');
  const confirm = panel.querySelector('[data-replace]');
  const preview = panel.querySelector('.app-look-preview');
  let candidate, reading = 0, urls = [];
  function reset() {
    reading++;
    candidate = null;
    confirm.hidden = true;
    result.value = '';
    input.value = '';
    for (const url of urls) URL.revokeObjectURL(url);
    urls = [];
    preview.replaceChildren();
  }

  input.addEventListener('change', async () => {
    const files = [...input.files].slice(0, 4);
    reset();
    if (!files.length) return;
    const request = reading;
    for (const file of files) {
      const image = document.createElement('img');
      const url = URL.createObjectURL(file);
      urls.push(url);
      image.src = url;
      image.alt = '선택한 사진';
      preview.append(image);
    }
    result.value = '사진을 보고 있어요…';
    try {
      const { readDog } = await import('../look/read-dog.js');
      const choice = await readDog(files, { breed });
      if (request !== reading) return;
      if (!choice.look || choice.source === 'none' || !(choice.confidence > 0)) {
        result.value = '사진에서 모습을 읽지 못했어요. 다른 사진을 골라 주세요.';
        return;
      }
      candidate = choice.look;
      result.value = `사진에서 읽은 모습: ${[choice.ko, choice.summary].filter(Boolean).join(' · ') || '새로운 털빛'}`;
      confirm.hidden = false;
    } catch {
      if (request === reading) result.value = '사진을 읽지 못했어요. 다시 시도해 주세요.';
    }
  });

  confirm.addEventListener('click', () => {
    if (!candidate) return;
    localStorage.setItem('au-revoir-look-' + breed, JSON.stringify(candidate));
    location.reload();
  });
  return reset;
}

// [backup] (2026-12-23, owner) make → save (its own tap: phones only open the share sheet right after one); pick → check → confirm
function backupPanel(panel) {
  const q = (s) => panel.querySelector(s), out = q('output'), make = q('[data-make]'), keep = q('[data-save]'), input = q('input'), ask = q('[data-restore-confirm]');
  let made = null, read = null;
  const reset = () => { made = read = null; keep.hidden = ask.hidden = true; make.hidden = false; input.value = ''; out.value = lastBackup() ? `마지막 백업: ${lastBackup()}` : '아직 백업한 적이 없어요.'; };
  const busy = (on) => { make.disabled = input.disabled = on; };
  make.addEventListener('click', async () => {
    busy(true); ask.hidden = true; out.value = '모으고 있어요…';
    try {
      made = await makeBackup((n, all) => { out.value = `모으고 있어요… ${n} / ${all}`; });
      out.value = `사진 ${made.photos}장, 편지 ${made.letters}통을 담았어요. (${Math.max(.1, made.file.size / 1e6).toFixed(1)}MB)`;
      make.hidden = true; keep.hidden = false; keep.focus();
    } catch { out.value = '백업을 만들지 못했어요. 다시 시도해 주세요.'; }
    busy(false);
  });
  keep.addEventListener('click', async () => {
    try { if (made && await saveBackup(made.file)) { reset(); out.value = '저장 창을 열었어요. 파일이 잘 저장됐는지 확인해 주세요.'; } }
    catch { out.value = '저장하지 못했어요. 다시 눌러 주세요.'; }
  });
  input.addEventListener('change', async () => {
    const [file] = input.files; if (!file) return;
    reset(); busy(true); out.value = '백업을 확인하고 있어요…';
    try {
      read = await readBackup(file, (n, all) => { out.value = `백업을 확인하고 있어요… ${n} / ${all}`; });
      const d = read.createdAt; out.value = '';
      ask.querySelector('p').textContent = `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 백업이에요. 사진 ${read.records.length}장, 편지 ${read.letters}통. 지금 이 기기에 있는 사진과 편지, 정원은 이 백업으로 바뀌어요.`;
      ask.hidden = false; q('[data-restore-back]').focus();
    } catch { read = null; out.value = 'Au revoir 백업 파일이 아니거나 파일이 손상됐어요.'; }
    busy(false);
  });
  q('[data-restore-back]').addEventListener('click', reset);
  q('[data-restore-go]').addEventListener('click', async ({ target }) => {
    if (!read) return;
    target.disabled = true; out.value = '되돌리고 있어요…';
    try { await restoreBackup(read); }
    catch { out.value = '불러오지 못했어요. 저장 공간이 부족할 수 있어요. 원래 기록은 그대로예요.'; target.disabled = false; }
  });
  return reset;
}

export function mountAppSettings({ parent, themes, store, quality, breed, updateProfile, realWeather, version }) {
  const gear = document.createElement('button');
  gear.type = 'button';
  gear.className = 'app-settings-gear';
  gear.setAttribute('aria-label', '앱 설정');
  gear.textContent = '⚙';
  parent.append(gear);
  const dialog = document.createElement('dialog');
  dialog.className = 'app-settings';
  dialog.setAttribute('aria-labelledby', 'app-settings-title');
  dialog.innerHTML = `<div class="app-settings-card">
    <header><button type="button" data-close aria-label="설정 닫기"><span aria-hidden="true">←</span> 뒤로</button><h1 id="app-settings-title">설정</h1></header>
    <div class="app-settings-scroll">
    ${section('정원 테마', `<div class="app-theme-grid" role="group" aria-label="정원 테마">${themes.map(({ id, name }) =>
      `<button type="button" data-theme="${id}"><img src="${thumb(id)}" alt=""><span>${name}</span></button>`).join('')}</div>`, true)}
    ${section('소리', Object.entries(volumes).map(([id, label]) => range(id, label)).join(''))}
    ${section('화질', `<div class="app-quality" role="group" aria-label="화질"><button type="button" data-quality="auto">자동</button>
      <button type="button" data-quality="medium">보통</button><button type="button" data-quality="high">높음</button></div>`)}
    ${section('우리 아이', `<form class="app-profile">
      <label>이름<input name="dogName" required maxlength="24"></label>
      <fieldset><legend>성격</legend>${TRAIT_FIELDS.map(([id, label, left, right]) =>
        `<label class="app-trait"><span>${left}</span><input type="range" min="-1" max="1" step=".1" name="${id}" aria-label="${label}: ${left}에서 ${right}"><span>${right}</span></label>`).join('')}</fieldset>
      <fieldset><legend>습관</legend><div class="app-habits">${HABITS.map(([id, name]) => `<label><input type="checkbox" name="habit" value="${id}">${name}</label>`).join('')}</div></fieldset>
      <fieldset><legend>좋아하던 것</legend>${Object.entries(CHOICES).map(([id, [name, opts]]) => MULTI_CHOICES.includes(id)   /* [ob4] any number */
        ? `<div class="app-multi"><span>${name}</span><div class="app-habits">${opts.map(([value, text]) => `<label><input type="checkbox" name="${id}" value="${value}">${text}</label>`).join('')}</div></div>` :
        `<label>${name}<select name="${id}">${opts.map(([value, text]) => `<option value="${value}">${text}</option>`).join('')}</select></label>`).join('')}
      <label>기억나는 모습<input name="memo" maxlength="120"></label></fieldset>
      <button type="submit">저장</button> <output aria-live="polite"></output>
    </form>`)}
    ${section('모습 다시 만들기', `<div class="app-look-editor"><p>사진으로 지금 아이의 털빛을 다시 읽어요. 최대 네 장을 사용해요.</p>
      <label class="app-photo-pick">사진 고르기<input type="file" accept="image/*" multiple aria-label="모습을 읽을 사진 고르기"></label>
      <div class="app-look-preview"></div><output aria-live="polite"></output>
      <button type="button" data-replace hidden>이 모습으로 바꾸기</button></div>`)}
    ${section('날씨', `<label class="app-check"><input type="checkbox" name="realWeather"> 실제 날씨 따라가기</label>
      <p class="app-weather-note" aria-live="polite"></p><button type="button" data-location>내 위치 사용</button>
      <p class="app-setting-note">허용한 위치는 날씨와 해 뜨고 지는 시각에만 사용해요. 위치를 허용하지 않으면 서울 날씨를 보여 드려요.</p>`)}
    ${section('함께하는 기간', '<p class="app-period" aria-live="polite"></p>')}
    ${section('백업', `<div class="app-backup"><p>사진과 편지, 정원은 이 기기에만 있어요. 가끔 파일로 저장해 두면 기기를 바꿔도 이어 갈 수 있어요.</p>
      <button type="button" data-make>백업 만들기</button> <button type="button" data-save hidden>파일로 저장하기</button>
      <label class="app-photo-pick">백업 불러오기<input type="file" aria-label="백업 파일 고르기"></label>
      <output aria-live="polite"></output>
      <div data-restore-confirm hidden><p></p><button type="button" data-restore-back>취소</button> <button type="button" data-restore-go>이 백업으로 바꾸기</button></div>
      <p class="app-setting-note">백업 파일은 zip이라 앱이 없어도 사진과 편지를 열어 볼 수 있어요.</p></div>`)}
    ${section('처음부터 다시 시작', `<p>처음 설정과 정원의 진행을 지워요.</p>
      <label class="app-check"><input type="checkbox" name="eraseMemories"> 사진과 편지도 지우기</label>
      <button type="button" data-reset>처음부터 다시 시작</button>
      <div data-reset-confirm hidden><p>되돌릴 수 없어요. 정말 처음부터 다시 시작할까요?</p>
      <button type="button" data-reset-back>취소</button> <button type="button" data-reset-go>지우고 다시 시작</button>
      <output aria-live="polite"></output></div>`)}
    ${section('정보', `<p>Au revoir · ${version}</p><p>책과 종이 소리 · Kenney, StarNinjas, Luckius (CC0)<br>음악과 나머지 소리 · Au revoir</p>
      <p>강아지 모델 · Au revoir 견종 라이브러리<br>사진 분석 · Google MediaPipe, DeepLab v3 및 EfficientNet-Lite0 (Apache 2.0)</p>
      <p><a href="./sound/CREDITS.md" target="_blank" rel="noopener">소리 출처</a> · <a href="../dog-library/breeds.json" target="_blank" rel="noopener">모델 출처</a> · <a href="https://open-meteo.com/" target="_blank" rel="noopener">날씨 Open-Meteo</a></p>`)}
    </div></div>`;
  document.body.append(dialog);
  const find = (selector) => dialog.querySelector(selector);
  const resetProfile = profileEditor(find('.app-profile'), breed, updateProfile);
  const resetLook = lookEditor(find('.app-look-editor'), breed);
  const resetBackup = backupPanel(find('.app-backup'));   // [backup]
  const real = find('[name=realWeather]'), loc = find('[data-location]');
  const syncWeather = () => {
    find('.app-weather-note').textContent = realWeather.message;
    loc.hidden = realWeather.manual || !real.checked;
    realWeather.manual ? real.setAttribute('aria-description', '시연 또는 URL 지정 날씨 사용 중') : real.removeAttribute('aria-description');
  };
  const syncTheme = () => {
    for (const button of dialog.querySelectorAll('[data-theme]')) button.setAttribute('aria-pressed', String(store.state.committed === button.dataset.theme));
  };
  const syncQuality = () => {
    for (const button of dialog.querySelectorAll('[data-quality]')) button.setAttribute('aria-pressed', String(quality.st.mode === button.dataset.quality));
  };

  gear.addEventListener('click', () => {
    const prefs = readPreferences();
    syncTheme();
    syncQuality();
    for (const id of Object.keys(volumes)) {
      const input = find('#app-vol-' + id);
      input.value = prefs[id];
      input.previousElementSibling.value = prefs[id];
    }
    real.checked = prefs.realWeather;
    syncWeather();
    resetProfile();
    resetBackup();
    find('[name=eraseMemories]').checked = false;
    find('[data-reset-confirm]').hidden = true;
    const setup = readSetup(), period = info();
    find('.app-period').textContent = setup && period ? `함께하는 기간 ${setup.months}개월 · 정원 ${period.phase} / ${PHASES} 단계` : '아직 정한 기간이 없어요.';
    dialog.showModal();
    find('[data-close]').focus();
  });

  find('[data-close]').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', resetLook);
  for (const details of dialog.querySelectorAll('details')) details.addEventListener('toggle', () => {
    if (details.open && dialog.open) for (const other of dialog.querySelectorAll('details[open]')) if (other !== details) other.open = false;
  });
  for (const button of dialog.querySelectorAll('[data-theme]')) button.addEventListener('click', () => {
    store.preview(button.dataset.theme);
    store.apply();
    syncTheme();
  });
  for (const button of dialog.querySelectorAll('[data-quality]')) button.addEventListener('click', () => {
    savePreference('quality', button.dataset.quality);
    quality.set(button.dataset.quality);
    syncQuality();
  });
  for (const id of Object.keys(volumes)) find('#app-vol-' + id).addEventListener('input', ({ target }) => {
    target.previousElementSibling.value = target.value;
    savePreference(id, Number(target.value));
    setSoundVolumes(readPreferences());
    if (id === 'effects' || id === 'master') sound('tap', { interval: .15 });
  });
  real.addEventListener('change', () => { savePreference('realWeather', real.checked); realWeather.setEnabled(real.checked); syncWeather(); });
  loc.addEventListener('click', () => realWeather.useLocation());
  realWeather.events.addEventListener('change', syncWeather);
  const reset = find('[data-reset-confirm]');
  find('[data-reset]').addEventListener('click', () => { reset.hidden = false; find('[data-reset-back]').focus(); });
  find('[data-reset-back]').addEventListener('click', () => { reset.hidden = true; find('[data-reset]').focus(); });
  find('[data-reset-go]').addEventListener('click', async ({ target }) => {
    target.disabled = true;
    try { await restart(find('[name=eraseMemories]').checked); }
    catch { reset.querySelector('output').value = '저장 공간에 접근하지 못했어요. 다시 시도해 주세요.'; target.disabled = false; }
  });
  return dialog;
}
