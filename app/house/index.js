import { memorySpreads, mountPhotoAdd } from './album-source.js';   // (2026-12-10, album photos) the owner's photos
const asset = (name) => new URL(name, import.meta.url).href;
const vinylTextures = ['left', 'right', 'soft', 'glossy'].map((name) =>
  `url("${asset(`album-vinyl-${name}.webp`)}")`
);
const noteKey = (date) => 'aurevoir.album.memo.v1:' + date;
const letterPrefix = 'aurevoir.house.letter.v1:';
const paperCorners = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];
let noteMeasure;

function placeCaptions(dateLabel, note) {
  const text = note.textContent;
  let seed = 2166136261;
  for (const char of dateLabel.textContent) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619);
  const dateCorner = paperCorners[(seed >>> 0) % paperCorners.length];
  const dateRow = dateCorner.split('-')[0];
  const canShareRow = text.length <= 16 && !/\S{6}/u.test(text);
  const noteCorners = paperCorners.filter((corner) => corner !== dateCorner &&
    (canShareRow || !corner.startsWith(dateRow)));
  dateLabel.dataset.position = dateCorner;
  note.dataset.position = noteCorners[(seed >>> 8) % noteCorners.length];
  note.classList.remove('note-single-line');
  note.style.removeProperty('--note-font-size');
  note.textContent = text;

  const fullWidth = note.parentElement.clientWidth - 4;
  if (fullWidth <= 0) return;
  const sharedRow = note.dataset.position.startsWith(dateRow);
  const width = sharedRow ? (fullWidth - 4) / 2 : fullWidth;
  const oppositeRow = dateRow === 'top' ? 'bottom' : 'top';
  const side = note.dataset.position.split('-')[1];
  const style = getComputedStyle(note);
  const fontSize = parseFloat(style.fontSize);
  noteMeasure ??= document.createElement('canvas').getContext('2d');
  noteMeasure.font = `${style.fontSize} ${style.fontFamily}`;
  const measure = (line) => noteMeasure.measureText(line).width;

  const phrase = text.match(/^(.*\S)(\s+)(우리\s+\S+(?:\s+\S+)?)$/u);
  if (phrase && Math.max(measure(phrase[1]), measure(phrase[3])) <= fullWidth) {
    if (sharedRow && Math.max(measure(phrase[1]), measure(phrase[3])) > width) {
      note.dataset.position = `${oppositeRow}-${side}`;
    }
    note.replaceChildren(phrase[1] + phrase[2], document.createElement('br'), phrase[3]);
    return;
  }

  const ending = text.match(/\s+\S{1,2}$/u);
  if (!ending) return;
  const textWidth = measure(text);
  if (textWidth <= width || measure(text.slice(0, ending.index)) > width) return;
  if (sharedRow) note.dataset.position = `${oppositeRow}-${side}`;
  note.classList.add('note-single-line');
  if (textWidth > fullWidth - 1) {
    note.style.setProperty('--note-font-size', `${fontSize * (fullWidth - 1) / textWidth}px`);
  }
}
const closeIcon = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 5 10 10m0-10L5 15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
const clockTicks = Array.from({ length: 12 }, (_, i) =>
  `<path d="M0 -25v${i % 3 === 0 ? 5 : 3}" transform="rotate(${i * 30})" stroke-width="${i % 3 === 0 ? 1.9 : 1.1}"/>`
).join('');

const layouts = {
  1: [[[6, 6, 88, 88]]],   // (2026-12-10, album photos) a day with a single photo
  2: [
    [[0, 0, 84, 48], [16, 52, 84, 48]],
    [[16, 0, 84, 48], [0, 52, 84, 48]],
    [[0, 0, 48, 90], [52, 10, 48, 90]],
    [[0, 10, 48, 90], [52, 0, 48, 90]],
  ],
  3: [
    [[7, 0, 82, 46], [1, 51, 44, 48], [51, 52, 44, 48]],
    [[0, 8, 48, 86], [53, 1, 44, 47], [56, 53, 44, 44]],
    [[4, 4, 44, 43], [54, 10, 45, 87], [0, 54, 48, 45]],
  ],
  4: [
    [[1, 2, 45, 45], [52, 6, 47, 40], [5, 52, 43, 46], [55, 50, 42, 45]],
    [[3, 6, 44, 41], [52, 1, 46, 45], [0, 51, 47, 46], [53, 55, 43, 44]],
    [[0, 1, 48, 46], [55, 5, 43, 44], [5, 55, 41, 43], [52, 53, 47, 46]],
  ],
};

export function mountHouse({ canvas, launcher = canvas, getNight, localAlbum, previewMotion = false }) {
  const host = document.createElement('div');
  const shadow = host.attachShadow({ mode: 'open' });
  shadow.innerHTML = `
    <link rel="stylesheet" href="${asset('house.css?v=72')}">
    <section class="house" aria-label="집 내부" hidden>
      <div class="room${previewMotion ? ' preview-motion' : ''}">
        <img class="interior" alt="책장과 책상이 있는 팝업북 집">
        <svg class="curtain" viewBox="284 175 310 382" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <filter id="curtain-edge-fade" x="-8%" y="-6%" width="116%" height="112%">
              <feGaussianBlur stdDeviation="3"/>
            </filter>
            <mask id="curtain-fold-mask" maskUnits="userSpaceOnUse" x="284" y="175" width="310" height="382">
              <path fill="white" filter="url(#curtain-edge-fade)" d="M319 207
                Q440 232 576 288 L586 529 Q581 546 563 546 L531 539 L508 526 L480 519 L451 511
                Q452 490 432 478 L400 485 L392 474 Q383 444 359 437
                Q335 431 320 464 L292 469 Q297 336 319 207Z"/>
            </mask>
          </defs>
          <g mask="url(#curtain-fold-mask)">
            <image class="curtain-fabric curtain-motion" width="670" height="1190"/>
          </g>
        </svg>
        <svg class="milk-breath" viewBox="154 740 180 99" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <radialGradient id="milk-breath-edge">
              <stop offset=".58" stop-color="white"/>
              <stop offset="1" stop-color="white" stop-opacity="0"/>
            </radialGradient>
            <mask id="milk-breath-back" maskUnits="userSpaceOnUse" x="154" y="740" width="180" height="94">
              <ellipse cx="247" cy="780" rx="50" ry="16" fill="url(#milk-breath-edge)"/>
            </mask>
          </defs>
          <g mask="url(#milk-breath-back)">
            <image class="milk-back milk-motion" width="670" height="1190"/>
          </g>
        </svg>
        <svg class="clock" viewBox="171 132 66 82" preserveAspectRatio="none" role="img" aria-label="현재 시각">
          <defs><radialGradient id="clock-paper">
            <stop offset=".66" class="clock-paper-center"/>
            <stop offset="1" class="clock-paper-edge"/>
          </radialGradient></defs>
          <g transform="matrix(.83 -.21 .02 1.1 203 173)" stroke-linecap="round">
            <circle r="28" fill="url(#clock-paper)"/>
            <g class="clock-marks">${clockTicks}</g>
            <path class="clock-hour" d="M0 1V-13" stroke-width="2.6"/>
            <path class="clock-minute" d="M0 1V-20" stroke-width="1.75"/>
            <path class="clock-second" d="M0 4V-23" stroke-width="1"/>
            <circle class="clock-pin" r="2"/>
          </g>
        </svg>
        <button class="door" type="button" aria-label="${canvas ? '정원으로 나가기' : '집에서 나가기'}"></button>
        <button class="bookshelf" type="button" aria-label="앨범 열기"></button>
        <button class="desk" type="button" aria-label="편지 쓰기"></button>
        <button class="letter-box" type="button" aria-label="편지 보관함 열기"></button>
      </div>
    </section>
    <dialog class="album${previewMotion ? ' preview-motion' : ''}" aria-label="추억 앨범" aria-description="두 손가락으로 앨범을 확대하거나 축소할 수 있어요. 앨범 바깥 바닥을 누르거나 Escape 키를 누르면 닫혀요.">
      <div class="album-zoom">
        <img class="album-floor" alt="">
        <div class="spread" tabindex="-1" autofocus>
          <div class="album-art-shell" aria-hidden="true"><div class="album-art"></div></div>
          <div class="album-binding-stack" aria-hidden="true"></div>
          <div class="album-cover-edge" aria-hidden="true"></div>
          <section class="paper left"></section>
          <section class="paper right"></section>
          <p class="status" role="status" hidden></p>
          <button class="turn previous" type="button" aria-label="이전 장"></button>
          <button class="turn next" type="button" aria-label="다음 장"></button>
          <div class="album-light" aria-hidden="true"></div>
          <div class="album-window-light" aria-hidden="true"></div>
        </div>
      </div>
    </dialog>
    <dialog class="note-editor" aria-labelledby="note-title">
      <form class="note-form">
        <h2 id="note-title">메모 다시 쓰기</h2>
        <p class="note-original"></p>
        <label for="note-keywords">장소나 여행 키워드</label>
        <input id="note-keywords" name="keywords" placeholder="예: 제주 가족 여행" maxlength="80" required autofocus>
        <p class="note-message" role="status"></p>
        <div class="note-preview" hidden>
          <label for="note-revision">새 메모</label>
          <textarea id="note-revision" name="revision" rows="2" maxlength="80"></textarea>
        </div>
        <div class="note-actions">
          <button class="note-cancel" type="button">취소</button>
          <button class="note-generate" type="submit">AI로 다시 쓰기</button>
          <button class="note-save" type="button" disabled>저장</button>
        </div>
      </form>
    </dialog>
    <dialog class="letter-desk letter-editor${previewMotion ? ' preview-motion' : ''}" aria-label="편지 쓰기" aria-description="편지지 바깥 책상을 누르거나 Escape 키를 누르면 작성한 편지를 저장하고 닫아요.">
      <div class="letter-writing-view">
        <div class="letter-desk-art" aria-hidden="true"></div>
        <div class="letter-sheet letter-form" tabindex="-1" autofocus>
          <textarea class="letter-body" name="letter" aria-label="편지 내용" rows="17" spellcheck="false" autocorrect="off"></textarea>
          <div class="letter-caret-guide" aria-hidden="true"></div>
        </div>
      </div>
    </dialog>
    <dialog class="letter-desk letter-archive${previewMotion ? ' preview-motion' : ''}" aria-labelledby="letter-archive-title" aria-description="편지지 바깥 책상을 누르거나 Escape 키를 누르면 닫혀요.">
      <div class="letter-desk-art" aria-hidden="true"></div>
      <div class="letter-sheet">
        <h2 id="letter-archive-title" tabindex="-1" autofocus>편지 보관함</h2>
        <div class="letter-archive-contents">
          <p class="letter-archive-status" role="status"></p>
          <ul class="letter-list"></ul>
        </div>
        <section class="letter-reading" hidden aria-label="저장된 편지">
          <button class="letter-back" type="button">‹ 목록</button>
          <time class="letter-date"></time>
          <p class="letter-text"><span class="letter-ink"></span></p>
          <div class="letter-reading-actions">
            <button class="letter-edit" type="button">수정</button>
            <button class="letter-delete" type="button">삭제</button>
          </div>
          <form class="letter-update" hidden>
            <textarea class="letter-body" aria-label="수정할 편지 내용" rows="11" spellcheck="false" autocorrect="off" required></textarea>
            <div class="letter-update-actions">
              <button class="letter-update-cancel" type="button">취소</button>
              <button class="letter-update-save" type="submit">수정 저장</button>
            </div>
          </form>
          <div class="letter-confirm" hidden>
            <p>이 편지를 삭제할까요?</p>
            <div class="letter-delete-actions">
              <button class="letter-delete-cancel" type="button">취소</button>
              <button class="letter-delete-confirm" type="button">편지 삭제</button>
            </div>
          </div>
          <p class="letter-reading-status" role="status"></p>
        </section>
      </div>
    </dialog>`;
  document.body.append(host);
  // (2026-12-10, user) inside the house every map button and panel is hidden: everything on the page but the canvas and
  // the house itself (its dialogs live in its shadow root)
  host.dataset.houseHost = '';
  const hideMapUi = document.createElement('style');
  hideMapUi.textContent = 'html.in-house body > :not(canvas, [data-house-host], script, style, link) { visibility: hidden !important; }';
  document.head.append(hideMapUi);

  const find = (selector) => shadow.querySelector(selector);
  const house = find('.house'), room = find('.room'), interior = find('.interior');
  const curtain = find('.curtain-fabric');
  const milkBack = find('.milk-back');
  const door = find('.door'), mapHud = document.getElementById('map-hud');
  const clock = find('.clock'), hour = find('.clock-hour'), minute = find('.clock-minute'), second = find('.clock-second');
  const album = find('.album'), shelf = find('.bookshelf'), status = find('.status'), spread = find('.spread');
  const albumFloor = find('.album-floor');
  const albumZoom = find('.album-zoom');
  const previous = find('.previous'), next = find('.next');
  const editor = find('.note-editor'), form = find('.note-form'), keywords = find('#note-keywords');
  const generate = find('.note-generate'), save = find('.note-save');
  const preview = find('.note-preview'), message = find('.note-message');
  const revision = find('#note-revision');
  const letterEditor = find('.letter-editor'), letterSheet = find('.letter-form');
  const letterBody = find('.letter-editor .letter-body'), letterView = find('.letter-writing-view');
  const caretGuide = find('.letter-caret-guide'), caretMarker = document.createElement('span');
  const archive = find('.letter-archive'), letterList = find('.letter-list');
  const archiveContents = find('.letter-archive-contents'), archiveStatus = find('.letter-archive-status');
  const letterReading = find('.letter-reading'), letterBack = find('.letter-back');
  const archiveDate = find('.letter-reading .letter-date'), archiveText = find('.letter-text');
  const archiveInk = find('.letter-ink');
  const readingActions = find('.letter-reading-actions'), readingStatus = find('.letter-reading-status');
  const editLetter = find('.letter-edit'), deleteLetter = find('.letter-delete');
  const letterUpdate = find('.letter-update'), revisedLetter = find('.letter-update .letter-body');
  const updateSave = find('.letter-update-save'), deletePrompt = find('.letter-confirm');
  const deleteCancel = find('.letter-delete-cancel');
  const archiveDateFormat = new Intl.DateTimeFormat('ko-KR', { dateStyle: 'long', timeStyle: 'short' });
  let selectedLetter, lastLetterButton, letterListScroll = 0;
  let editing, request, draft;
  let spreads = [], index = 0, loading = false, unavailable = false;
  let pageFlip;
  let clockTimer;

  function updateClock() {
    clearTimeout(clockTimer);
    if (house.hidden || document.hidden) return;
    const now = new Date();
    const hours = now.getHours(), minutes = now.getMinutes(), seconds = now.getSeconds();
    hour.setAttribute('transform', `rotate(${-((hours % 12) * 30 + minutes / 2)})`);   // negative: the room is mirrored (.room scale -1 1)
    minute.setAttribute('transform', `rotate(${-(minutes * 6 + seconds / 10)})`);
    second.setAttribute('transform', `rotate(${-seconds * 6})`);
    clock.setAttribute('aria-label', `현재 시각 ${now.toLocaleTimeString('ko-KR')}`);
    clockTimer = setTimeout(updateClock, 1000 - now.getMilliseconds() + 4);
  }
  document.addEventListener('visibilitychange', updateClock);

  function renderLeaf(leaf, photos, date, notes, variation) {
    leaf.replaceChildren();
    const dateLabel = document.createElement('p');
    dateLabel.className = 'date';
    dateLabel.textContent = date;
    leaf.append(dateLabel);
    const field = document.createElement('div');
    field.className = 'photos';
    leaf.append(field);
    const options = layouts[photos.length];
    const variant = photos.length === 2
      ? (photos.every(([wide]) => !wide) ? 2 : 0) + variation % 2
      : variation % options.length;
    for (const [i, [, src, , crop]] of photos.entries()) {
      const [x, y, width, height] = options[variant][i];
      const frame = document.createElement('figure');
      frame.style.cssText = `left:${x}%;top:${y}%;width:${width}%;height:${height}%`;
      if (i === variation % photos.length && variation % 4 !== 3) frame.dataset.tape = String(variation % 3);
      const image = new Image();
      image.src = src;
      image.alt = '앨범 사진';
      if (crop) {
        const [ratio, cropX, cropY] = crop;
        const print = document.createElement('div');
        print.className = 'print';
        print.style.cssText = `--print-ratio:${ratio};--crop-x:${cropX}%;--crop-y:${cropY}%`;
        print.append(image);
        frame.append(print);
      } else frame.append(image);
      field.append(frame);
    }
    const original = notes.map(([, text]) => text).join(' ');
    const saved = readNote(date);
    const label = document.createElement('button');
    label.className = 'note note-edit';
    label.type = 'button';
    label.textContent = saved?.text || original || '메모 쓰기';
    label.setAttribute('aria-label', date + ' 메모 다시 쓰기');
    label.addEventListener('click', () => {
      if (pageFlip) return;
      editing = { date, dateLabel, label };
      const current = readNote(date);
      keywords.value = current?.keywords || '';
      find('.note-original').textContent = date + (original ? ' · ' + original : '');
      clearDraft();
      if (current?.text) {
        draft = { keywords: keywords.value };
        revision.value = current.text;
        preview.hidden = false;
        save.disabled = false;
      }
      editor.showModal();
    });
    leaf.append(label);
    placeCaptions(dateLabel, label);
  }

  function readNote(date) {
    try { return JSON.parse(localStorage.getItem(noteKey(date))); }
    catch { return null; }
  }

  function clearDraft() {
    request?.abort();
    request = null;
    draft = null;
    generate.disabled = false;
    save.disabled = true;
    preview.hidden = true;
    revision.value = '';
    message.textContent = '';
  }

  keywords.addEventListener('input', clearDraft);
  revision.addEventListener('input', () => { save.disabled = !draft || !revision.value.trim(); });
  find('.note-cancel').addEventListener('click', () => editor.close());
  editor.addEventListener('close', clearDraft);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!editing || request) return;
    const words = keywords.value.trim();
    if (!words) { message.textContent = '키워드를 입력해 주세요.'; return; }
    clearDraft();
    const pending = new AbortController();
    request = pending;
    generate.disabled = true;
    message.textContent = '메모를 쓰고 있어요…';
    try {
      const signal = AbortSignal.any([pending.signal, AbortSignal.timeout(35000)]);
      const response = await fetch('/__album-note', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keywords: words }),
        signal,
      });
      if (!response.ok) throw new Error('Note generation failed');
      const { text } = await response.json();
      if (request !== pending || !editor.open) return;
      if (typeof text !== 'string' || !text.trim()) throw new Error('Empty note');
      draft = { keywords: words };
      revision.value = text;
      preview.hidden = false;
      save.disabled = false;
      message.textContent = '';
    } catch {
      // (2026-12-10, album photos) nothing answers on the note port: say so plainly and let the owner write it
      if (request === pending && editor.open && !pending.signal.aborted) {
        message.textContent = '지금은 AI 메모를 쓸 수 없어요. 아래에 직접 써 주세요.';
        draft = { keywords: words };
        revision.value = editing.label.textContent === '메모 쓰기' ? words : editing.label.textContent;
        preview.hidden = false;
        save.disabled = !revision.value.trim();
      }
    } finally {
      if (request === pending) {
        request = null;
        generate.disabled = false;
      }
    }
  });
  save.addEventListener('click', () => {
    const text = revision.value.trim();
    if (!draft || !editing || !text) return;
    try { localStorage.setItem(noteKey(editing.date), JSON.stringify({ ...draft, text })); }
    catch { message.textContent = '이 브라우저에 메모를 저장하지 못했어요.'; return; }
    editing.label.textContent = text;
    placeCaptions(editing.dateLabel, editing.label);
    editor.close();
  });

  function renderAlbum() {
    const day = spreads[index], left = find('.left'), right = find('.right');
    status.hidden = Boolean(day);
    previous.disabled = index === 0;
    next.disabled = index + 2 >= spreads.length;
    if (!day) {
      left.replaceChildren();
      right.replaceChildren();
      status.textContent = loading ? '앨범을 불러오는 중이에요.' : unavailable ? '앨범을 불러오지 못했어요.' : '아직 앨범에 사진이 없어요.';
      return;
    }
    // The same spread keeps its own reflection when the reader flips back.
    let seed = Math.imul(index / 2 + 1, 0x9e3779b1);
    seed ^= seed >>> 16;
    const leftVinyl = (seed >>> 0) % vinylTextures.length;
    const rightVinyl = (leftVinyl + 1 + (seed >>> 2) % (vinylTextures.length - 1)) % vinylTextures.length;
    for (const [offset, leaf] of [left, right].entries()) {
      const side = offset === 0 ? 'left' : 'right';
      const texture = offset === 0 ? leftVinyl : rightVinyl;
      const variation = seed >>> (8 + offset * 8);
      spread.style.setProperty(`--vinyl-${side}`, vinylTextures[texture]);
      spread.style.setProperty(`--vinyl-position-${side}`, `${(variation >>> 3 & 7) * 14}% ${(variation >>> 6 & 3) * 33}%`);
      spread.toggleAttribute(`data-vinyl-${side}-flipped`, (variation & 1) !== 0);
      const entry = spreads[index + offset];
      if (!entry) {
        leaf.replaceChildren();
        continue;
      }
      const { photos, date, notes } = entry;
      const selected = photos.length <= 4 ? photos : Array.from({ length: 4 }, (_, i) => photos[Math.round(i * (photos.length - 1) / 3)]);
      renderLeaf(leaf, selected, date, notes, index + offset);
    }
  }

  async function loadLocalAlbum() {
    loading = true;
    renderAlbum();
    try {
      // (2026-12-10, album photos) the preview server's local JSON, else the owner's photos in this browser
      if (localAlbum) {
        const response = await fetch('/__local-album.json');
        if (!response.ok) throw new Error('Local album unavailable');
        spreads = await response.json();
      } else spreads = await memorySpreads();
      unavailable = false;
      index = Math.max(0, Math.min(index, spreads.length - (spreads.length % 2 || 2)));
    } catch {
      unavailable = true;
    } finally {
      loading = false;
      renderAlbum();
    }
  }

  function copyAlbumFace(side) {
    const face = document.createElement('div');
    face.className = `album-turn-face album-turn-${side}`;
    face.append(find(`.paper.${side}`).cloneNode(true));
    const film = document.createElement('div');
    film.className = 'album-turn-film';
    const source = getComputedStyle(spread, side === 'left' ? '::before' : '::after');
    for (const property of [
      'inset', 'background', 'box-shadow', 'opacity', 'clip-path', 'mask-image', 'transform',
    ]) {
      film.style.setProperty(property, source.getPropertyValue(property));
    }
    face.append(film);
    return face;
  }

  function turnAlbum(step) {
    const destination = index + step;
    if (pageFlip || destination < 0 || destination >= spreads.length) return;
    if (!previewMotion && matchMedia('(prefers-reduced-motion: reduce)').matches) {
      index = destination;
      renderAlbum();
      return;
    }

    const [outgoing, landing] = step > 0 ? ['right', 'left'] : ['left', 'right'];
    const front = copyAlbumFace(outgoing);
    // Keep the old page underneath the turning sheet on the side it lands on.
    const stationary = copyAlbumFace(landing);
    index = destination;
    renderAlbum();
    const back = copyAlbumFace(landing);
    back.classList.add('album-turn-back');

    const layer = document.createElement('div');
    layer.className = 'album-turn';
    layer.setAttribute('aria-hidden', 'true');
    layer.inert = true;
    const sheet = document.createElement('div');
    sheet.className = 'album-turn-sheet';
    const tip = document.createElement('div');
    tip.className = `album-turn-tip album-turn-tip-${outgoing}`;
    for (const face of [front, back]) {
      const outer = face.cloneNode(true);
      outer.classList.add('album-turn-outer');
      face.classList.add('album-turn-inner');
      tip.append(outer);
    }
    const edge = document.createElement('div');
    edge.className = 'album-turn-edge';
    tip.append(edge);
    sheet.append(front, back, tip);
    const liftedShadow = document.createElement('div');
    liftedShadow.className = `album-turn-shadow album-turn-${outgoing}`;
    const landingShadow = document.createElement('div');
    landingShadow.className = `album-turn-shadow album-turn-${landing}`;
    const rings = document.createElement('div');
    rings.className = 'album-turn-rings';
    layer.append(stationary, liftedShadow, landingShadow, sheet, rings);
    const timing = { duration: 800, fill: 'both' };
    spread.append(layer);
    const direction = step > 0 ? -1 : 1;
    const rotateSheet = (degrees) => `rotateY(${direction * degrees}deg)`;
    const animation = sheet.animate([
      { transform: rotateSheet(0), easing: 'cubic-bezier(.46,0,.78,.58)' },
      { transform: rotateSheet(36), offset: .30, easing: 'cubic-bezier(.2,.16,.68,.86)' },
      { transform: rotateSheet(165), offset: .74, easing: 'cubic-bezier(.22,.49,.54,1)' },
      { transform: rotateSheet(180) },
    ], timing);
    const tipMotion = tip.animate([
      { transform: 'rotateY(0deg)' },
      { transform: rotateSheet(-3.2), offset: .28 },
      { transform: rotateSheet(-1.6), offset: .55 },
      { transform: rotateSheet(-1.9), offset: .79 },
      { transform: rotateSheet(-.7), offset: .92 },
      { transform: 'rotateY(0deg)' },
    ], timing);
    const lift = liftedShadow.animate([
      { opacity: 0, transform: 'scaleX(1)' },
      { opacity: 0, transform: 'scaleX(1.02)', offset: .09, easing: 'ease-in' },
      { opacity: .54, transform: 'scaleX(.92)', offset: .32, easing: 'ease-in-out' },
      { opacity: .32, transform: 'scaleX(.65)', offset: .46, easing: 'ease-out' },
      { opacity: 0, transform: 'scaleX(.26)', offset: .61 },
      { opacity: 0, transform: 'scaleX(.26)' },
    ], timing);
    const settle = landingShadow.animate([
      { opacity: 0, transform: 'scaleX(.24)' },
      { opacity: 0, transform: 'scaleX(.24)', offset: .41, easing: 'ease-in-out' },
      { opacity: .47, transform: 'scaleX(.96)', offset: .65, easing: 'ease-in-out' },
      { opacity: .39, transform: 'scaleX(1.045)', offset: .74, easing: 'ease-out' },
      { opacity: 0, transform: 'scaleX(1.018)', offset: .90 },
      { opacity: 0, transform: 'scaleX(1)' },
    ], timing);
    // Blend the sheet into the flat page without changing the paper at the binding.
    const handoff = layer.animate([
      { opacity: 1 },
      { opacity: 1, offset: .89, easing: 'ease-in-out' },
      { opacity: 0, offset: .99 },
      { opacity: 0 },
    ], timing);
    pageFlip = animation;
    const finish = () => {
      tipMotion.cancel();
      lift.cancel();
      settle.cancel();
      handoff.cancel();
      layer.remove();
      if (pageFlip === animation) pageFlip = null;
    };
    animation.finished.then(finish, finish);
  }

  let albumExit;
  let zoom = 1, panX = 0, panY = 0;
  let dragStart, movedAlbum = false;
  const albumPointers = new Map();
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  function setAlbumZoom(value, from, to = from) {
    const nextZoom = clamp(value, 1, 3);
    const { left, top, width, height } = album.getBoundingClientRect();
    const centerX = left + width / 2, centerY = top + height / 2;
    const ratio = nextZoom / zoom;
    const limitX = (nextZoom - 1) * width / 2, limitY = (nextZoom - 1) * height / 2;
    // Keep the part of the spread under the gesture in the same place as the fingers move.
    panX = clamp(to.x - centerX - (from.x - centerX - panX) * ratio, -limitX, limitX);
    panY = clamp(to.y - centerY - (from.y - centerY - panY) * ratio, -limitY, limitY);
    zoom = nextZoom;
    albumZoom.style.transform = zoom === 1 ? '' : `translate(${panX}px, ${panY}px) scale(${zoom})`;
  }

  function albumGesture() {
    const [first, second] = albumPointers.values();
    if (!second) return first;
    return {
      x: (first.x + second.x) / 2,
      y: (first.y + second.y) / 2,
      distance: Math.hypot(first.x - second.x, first.y - second.y),
    };
  }

  album.addEventListener('pointerdown', (event) => {
    if (albumExit || event.button !== 0 || albumPointers.size === 2) return;
    const point = { x: event.clientX, y: event.clientY };
    if (!albumPointers.size) {
      dragStart = point;
      movedAlbum = false;
    } else movedAlbum = true;
    albumPointers.set(event.pointerId, point);
  });
  album.addEventListener('pointermove', (event) => {
    if (albumExit || !albumPointers.has(event.pointerId)) return;
    const from = albumGesture();
    albumPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const to = albumGesture();
    if (albumPointers.size === 2) {
      setAlbumZoom(zoom * to.distance / Math.max(1, from.distance), from, to);
      return;
    }
    if (zoom === 1 || (!movedAlbum && Math.hypot(to.x - dragStart.x, to.y - dragStart.y) < 6)) return;
    movedAlbum = true;
    if (!album.hasPointerCapture(event.pointerId)) album.setPointerCapture(event.pointerId);
    setAlbumZoom(zoom, from, to);
  });
  const releaseAlbumPointer = (event) => albumPointers.delete(event.pointerId);
  album.addEventListener('pointerup', releaseAlbumPointer);
  album.addEventListener('pointercancel', releaseAlbumPointer);
  album.addEventListener('pointerleave', (event) => {
    if (event.pointerType !== 'touch' && !album.hasPointerCapture(event.pointerId)) releaseAlbumPointer(event);
  });
  album.addEventListener('click', (event) => {
    if (movedAlbum && event.detail) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, { capture: true });
  album.addEventListener('wheel', (event) => {
    event.preventDefault();
    if (albumExit) return;
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? album.clientHeight : 1;
    setAlbumZoom(zoom * Math.exp(-event.deltaY * unit * .002), { x: event.clientX, y: event.clientY });
  }, { passive: false });

  function closeAlbum() {
    if (!album.open || albumExit) return;
    if (!previewMotion && matchMedia('(prefers-reduced-motion: reduce)').matches) {
      album.close();
      return;
    }

    const { translate, scale, visibility } = getComputedStyle(spread);
    const liftTime = visibility === 'hidden' ? 0 : 850;
    const floorTime = parseFloat(getComputedStyle(album).getPropertyValue('--album-floor-time'));
    const { opacity } = getComputedStyle(albumFloor);
    spread.inert = true;
    const lift = spread.animate([
      { translate, scale, visibility },
      { translate: 'var(--album-offscreen)', scale, visibility: 'hidden' },
    ], { duration: liftTime, easing: 'cubic-bezier(.4, 0, .65, 1)', fill: 'both' });
    const fade = albumFloor.animate([{ opacity }, { opacity: 0 }], {
      delay: liftTime, duration: floorTime, easing: 'ease-in-out', fill: 'both',
    });
    albumExit = [lift, fade];
    fade.finished.then(() => album.close(), () => {});
  }

  shelf.addEventListener('click', () => {
    if (albumExit) return;
    album.showModal();
    renderAlbum();
    if (!loading && (!localAlbum || !spreads.length)) loadLocalAlbum();   // (2026-12-10, album photos) re-read on each open
  });
  if (!localAlbum) mountPhotoAdd(album, () => { if (!loading && !pageFlip) loadLocalAlbum(); });   // (2026-12-10, album photos)
  function refitNotes() {
    if (!album.open) return;
    for (const note of spread.querySelectorAll(':scope > .paper > .note-edit')) {
      placeCaptions(note.parentElement.querySelector('.date'), note);
    }
  }
  new ResizeObserver(refitNotes).observe(spread);
  document.fonts.addEventListener('loadingdone', refitNotes);
  previous.addEventListener('click', () => turnAlbum(-2));
  next.addEventListener('click', () => turnAlbum(2));
  album.addEventListener('close', () => {
    pageFlip?.cancel();
    albumExit?.forEach((animation) => animation.cancel());
    albumExit = null;
    spread.inert = false;
    albumZoom.style.transform = '';
    zoom = 1;
    panX = panY = 0;
    movedAlbum = false;
    albumPointers.clear();
  });
  album.addEventListener('cancel', (event) => {
    event.preventDefault();
    closeAlbum();
  });
  function tappedBackground(event) {
    const dialog = event.currentTarget;
    if (event.target !== dialog) return false;
    const { left, right, top, bottom } = dialog.getBoundingClientRect();
    return event.clientX >= left && event.clientX < right && event.clientY >= top && event.clientY < bottom;
  }

  album.addEventListener('click', (event) => {
    if (tappedBackground(event)) closeAlbum();
  });
  find('.desk').addEventListener('click', () => {
    letterEditor.showModal();
  });
  let letterViewFrame = 0;
  function updateLetterView() {
    letterViewFrame = 0;
    if (!letterEditor.open || shadow.activeElement !== letterBody || letterSheet.inert) return;

    // Mirror the textarea's wrapping so the camera can find the active visual row.
    caretGuide.style.width = `${letterBody.clientWidth}px`;
    caretGuide.replaceChildren(letterBody.value.slice(0, letterBody.selectionEnd), caretMarker);
    const rowHeight = parseFloat(getComputedStyle(letterBody).lineHeight);
    const row = caretMarker.offsetTop + rowHeight / 2 - letterBody.scrollTop;
    const caretY = letterSheet.offsetTop + letterBody.offsetTop - letterSheet.scrollTop + clamp(row, 0, letterBody.clientHeight);
    const { width, height, top } = letterEditor.getBoundingClientRect();
    const viewport = window.visualViewport;
    const viewportTop = viewport?.offsetTop ?? 0;
    const visibleTop = Math.max(0, viewportTop - top);
    const visibleBottom = Math.min(height, viewportTop + (viewport?.height ?? window.innerHeight) - top);
    if (visibleBottom <= visibleTop) return;

    const scale = 1.25;
    const paperCenter = letterSheet.offsetLeft + letterSheet.offsetWidth / 2;
    const x = clamp(width / 2 - paperCenter * scale, width * (1 - scale), 0);
    const targetY = visibleTop + (visibleBottom - visibleTop) * .44;
    const y = clamp(targetY - caretY * scale, visibleBottom - height * scale, 0);
    letterView.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
  }

  function followLetterCaret() {
    if (shadow.activeElement !== letterBody || letterViewFrame) return;
    letterViewFrame = requestAnimationFrame(updateLetterView);
  }

  for (const event of ['focus', 'input', 'select', 'keyup', 'pointerup', 'scroll']) {
    letterBody.addEventListener(event, followLetterCaret);
  }
  window.addEventListener('resize', followLetterCaret);
  window.visualViewport?.addEventListener('resize', followLetterCaret);
  window.visualViewport?.addEventListener('scroll', followLetterCaret);
  document.fonts.addEventListener('loadingdone', followLetterCaret);
  letterEditor.addEventListener('close', () => {
    letterView.style.transform = '';
    caretGuide.replaceChildren();
  });

  function saveLetterDraft() {
    const text = letterBody.value.trim();
    if (!text) return;
    const createdAt = new Date().toISOString();
    try {
      const id = crypto.getRandomValues(new Uint32Array(4)).join('-');
      localStorage.setItem(letterPrefix + createdAt + ':' + id, JSON.stringify({ createdAt, text }));
      letterBody.value = '';
    } catch {
      // Keep the draft in the editor if storage is unavailable.
    }
  }

  for (const dialog of [letterEditor, archive]) {
    const sheet = dialog.querySelector('.letter-sheet');
    const deskArt = dialog.querySelector('.letter-desk-art');
    let exit;

    function finishLetter() {
      if (dialog === letterEditor) saveLetterDraft();
      dialog.close();
    }

    function closeLetter() {
      if (!dialog.open || exit) return;
      if (!previewMotion && matchMedia('(prefers-reduced-motion: reduce)').matches) {
        finishLetter();
        return;
      }

      const { opacity, translate } = getComputedStyle(sheet);
      const deskOpacity = getComputedStyle(deskArt).opacity;
      const timing = getComputedStyle(dialog);
      const sheetTime = Number(opacity) ? parseFloat(timing.getPropertyValue('--letter-sheet-time')) : 0;
      const deskTime = parseFloat(timing.getPropertyValue('--letter-desk-time'));
      sheet.inert = true;
      const lift = sheet.animate([{ opacity, translate }, { opacity: 0, translate: '0 -20px' }], {
        duration: sheetTime, easing: 'ease-in', fill: 'both',
      });
      const fade = deskArt.animate([{ opacity: deskOpacity }, { opacity: 0 }], {
        delay: sheetTime, duration: deskTime, easing: 'ease-in-out', fill: 'both',
      });
      exit = [lift, fade];
      fade.finished.then(finishLetter, () => {});
    }

    dialog.addEventListener('click', (event) => {
      if (tappedBackground(event)) closeLetter();
    });
    dialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      closeLetter();
    });
    dialog.addEventListener('close', () => {
      exit?.forEach((animation) => animation.cancel());
      exit = null;
      sheet.inert = false;
    });
  }
  find('.letter-box').addEventListener('click', () => {
    letterList.replaceChildren();
    letterReading.hidden = true;
    archiveContents.hidden = false;
    archiveStatus.textContent = '';
    selectedLetter = null;
    lastLetterButton = null;
    const letters = [];
    try {
      for (const key of Object.keys(localStorage)) {
        if (!key.startsWith(letterPrefix)) continue;
        const raw = localStorage.getItem(key);
        let record;
        try { record = JSON.parse(raw); }
        catch { continue; }
        if (typeof record?.createdAt !== 'string' || typeof record.text !== 'string' || !record.text.trim()) continue;
        const sent = new Date(record.createdAt);
        if (!Number.isFinite(sent.getTime())) continue;
        letters.push({ key, raw, record, sent });
      }
      if (!letters.length) archiveStatus.textContent = '아직 저장된 편지가 없어요.';
    } catch {
      archiveStatus.textContent = '편지를 불러오지 못했어요.';
    }
    letters.sort((a, b) => b.sent - a.sent);
    for (const letter of letters) {
      const { sent, record } = letter;
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      const stamp = document.createElement('time');
      stamp.className = 'letter-date';
      stamp.dateTime = sent.toISOString();
      stamp.textContent = archiveDateFormat.format(sent);
      const excerpt = document.createElement('span');
      excerpt.className = 'letter-excerpt';
      excerpt.textContent = record.text.split(/\r?\n/, 1)[0];
      button.append(stamp, excerpt);
      button.addEventListener('click', () => {
        selectedLetter = letter;
        lastLetterButton = button;
        letterListScroll = archive.scrollTop;
        archiveDate.dateTime = stamp.dateTime;
        archiveDate.textContent = stamp.textContent;
        archiveInk.textContent = letter.record.text;
        showLetterMode('read');
        archiveContents.hidden = true;
        letterReading.hidden = false;
        letterBack.focus({ preventScroll: true });
        archive.scrollTop = 0;
      });
      item.append(button);
      letterList.append(item);
    }
    archive.showModal();
    archive.scrollTop = 0;
  });
  function showLetterList() {
    letterReading.hidden = true;
    archiveContents.hidden = false;
    lastLetterButton?.focus({ preventScroll: true });
    archive.scrollTop = letterListScroll;
  }
  function showLetterMode(mode) {
    readingActions.hidden = mode !== 'read';
    archiveText.hidden = mode === 'edit';
    letterUpdate.hidden = mode !== 'edit';
    deletePrompt.hidden = mode !== 'delete';
    readingStatus.textContent = '';
  }
  function letterStillCurrent() {
    if (localStorage.getItem(selectedLetter.key) === selectedLetter.raw) return true;
    readingStatus.textContent = '다른 창에서 편지가 바뀌었어요. 보관함을 다시 열어 주세요.';
    return false;
  }
  letterBack.addEventListener('click', showLetterList);
  editLetter.addEventListener('click', () => {
    revisedLetter.value = selectedLetter.record.text;
    updateSave.disabled = true;
    showLetterMode('edit');
    revisedLetter.focus();
  });
  find('.letter-update-cancel').addEventListener('click', () => {
    showLetterMode('read');
    editLetter.focus();
  });
  revisedLetter.addEventListener('input', () => {
    const text = revisedLetter.value.trim();
    updateSave.disabled = !text || text === selectedLetter.record.text;
    readingStatus.textContent = '';
  });
  letterUpdate.addEventListener('submit', (event) => {
    event.preventDefault();
    const text = revisedLetter.value.trim();
    if (!text || updateSave.disabled) return;
    const record = { ...selectedLetter.record, text };
    const raw = JSON.stringify(record);
    try {
      if (!letterStillCurrent()) return;
      localStorage.setItem(selectedLetter.key, raw);
    } catch {
      readingStatus.textContent = '편지를 수정하지 못했어요.';
      return;
    }
    selectedLetter.record = record;
    selectedLetter.raw = raw;
    archiveInk.textContent = text;
    lastLetterButton.querySelector('.letter-excerpt').textContent = text.split(/\r?\n/, 1)[0];
    showLetterMode('read');
    readingStatus.textContent = '수정한 편지를 저장했어요.';
    editLetter.focus();
  });
  deleteLetter.addEventListener('click', () => {
    showLetterMode('delete');
    deleteCancel.focus();
  });
  deleteCancel.addEventListener('click', () => {
    showLetterMode('read');
    deleteLetter.focus();
  });
  find('.letter-delete-confirm').addEventListener('click', () => {
    try {
      if (!letterStillCurrent()) return;
      localStorage.removeItem(selectedLetter.key);
    } catch {
      readingStatus.textContent = '편지를 삭제하지 못했어요.';
      return;
    }
    const item = lastLetterButton.closest('li');
    lastLetterButton = (item.nextElementSibling ?? item.previousElementSibling)?.querySelector('button');
    item.remove();
    selectedLetter = null;
    archiveStatus.textContent = lastLetterButton ? '편지를 삭제했어요.' : '편지를 삭제했어요. 보관함이 비었어요.';
    showLetterList();
    if (!lastLetterButton) find('#letter-archive-title').focus();
  });
  door.addEventListener('click', closeHouse);
  house.addEventListener('keydown', (event) => { if (event.key === 'Escape') closeHouse(); });
  launcher.tabIndex = 0;
  launcher.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && house.hidden) open();
  });

  function open() {
    if (!house.hidden) return;
    const night = getNight();
    const illustration = asset(night ? 'night.webp' : 'day-corrected.jpg');
    interior.src = illustration;
    curtain.setAttribute('href', illustration);
    milkBack.setAttribute('href', illustration);
    albumFloor.src = asset(night ? 'album-floor-night.jpg' : 'album-floor-day.jpg');
    room.classList.toggle('night', night);
    album.classList.toggle('night', night);
    letterEditor.classList.toggle('night', night);
    archive.classList.toggle('night', night);
    house.hidden = false;
    updateClock();
    launcher.inert = true;
    if (mapHud) mapHud.inert = true;
    document.documentElement.classList.add('in-house');
    door.focus({ preventScroll: true });
  }

  function closeHouse() {
    house.hidden = true;
    clearTimeout(clockTimer);
    launcher.inert = false;
    if (mapHud) mapHud.inert = false;
    document.documentElement.classList.remove('in-house');
    launcher.focus({ preventScroll: true });
  }

  return { get opened() { return !house.hidden; }, open };
}
