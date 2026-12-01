// Au revoir - interaction test page (mobile app layout). Boots the official world unchanged, turns direct steering off
// (no tap-to-move, no 🐾 strip), and lets the dog live by itself through interaction/. UI <= 1/4 of the screen.
import '../world/scene.js';
import { createInteraction, DEFAULT_NAMES, HABITS, loadProfile, hasProfile } from '../interaction/index.js';
const HABIT_NAMES = Object.fromEntries(HABITS);

const G = window.__garden, H = G.H, THREE = H.THREE, Q = new URLSearchParams(location.search);
const breedId = Q.get('dog') || 'milk';
H.groundAt = () => null;          // the world's tap-on-ground steering finds no ground on this page (dog-ui untouched)
window.__act('stop');             // no 'auto' trail walk: the dog decides

const CSS = `
.ia { font: 14px/1.35 system-ui, -apple-system, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif; color: #4a4250; }
.ia button { font: inherit; color: inherit; border: 0; cursor: pointer; -webkit-tap-highlight-color: transparent; }
.ia-bar { position: fixed; left: 12px; right: 12px; bottom: max(12px, env(safe-area-inset-bottom)); z-index: 32; display: flex; gap: 8px; align-items: center; pointer-events: none; }
.ia-bar > * { pointer-events: auto; }
.ia-call { flex: 0 1 auto; height: 44px; padding: 0 18px; border-radius: 22px; background: #fffaf3ee; box-shadow: 0 2px 10px #4a425026; font-weight: 600; }
.ia-call:active, .ia-opt:active { transform: scale(.96); }
.ia-info { margin-left: auto; width: 44px; height: 44px; border-radius: 50%; background: #fffaf3ee; box-shadow: 0 2px 10px #4a425026; font-size: 18px; }
.ia-sheet { position: fixed; left: 0; right: 0; bottom: 0; z-index: 33; max-height: 25vh; box-sizing: border-box; background: #fffdf8f5; border-radius: 18px 18px 0 0;
  box-shadow: 0 -4px 20px #4a425026; padding: 10px 12px max(12px, env(safe-area-inset-bottom)); transform: translateY(105%); transition: transform .22s ease; }
.ia-sheet.on { transform: none; }
.ia-head { display: flex; align-items: center; margin-bottom: 8px; font-size: 13px; color: #8c8290; }
.ia-x { margin-left: auto; width: 30px; height: 30px; border-radius: 50%; background: #f3eee6; }
.ia-opts { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
.ia-opt { display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 8px 2px; border-radius: 14px; background: #f1ebe2; font-size: 12px; }
.ia-opt b { font-size: 22px; font-weight: 400; line-height: 1.1; }
.ia-panel { position: fixed; right: 12px; bottom: calc(max(12px, env(safe-area-inset-bottom)) + 52px); z-index: 32; width: min(240px, 62vw); max-height: 24vh; overflow: auto; box-sizing: border-box;
  background: #fffdf8f2; border-radius: 14px; box-shadow: 0 2px 12px #4a425026; padding: 8px 10px; font-size: 12px; display: none; }
.ia-panel.on { display: block; }
.ia-prof { display: block; margin-bottom: 6px; color: #7a6a92; font-weight: 600; text-decoration: none; }
.ia-panel label { display: flex; align-items: center; gap: 6px; margin-bottom: 6px; color: #8c8290; }
.ia-panel select, .ia-panel input { flex: 1; min-width: 0; border: 0; background: #f1ebe2; border-radius: 8px; padding: 4px 6px; font: inherit; color: #4a4250; }
.ia-need { display: grid; grid-template-columns: 44px 1fr; gap: 3px 6px; align-items: center; margin-top: 4px; }
.ia-need i { height: 6px; border-radius: 3px; background: #ece4d8; overflow: hidden; } .ia-need i s { display: block; height: 100%; background: #9a88b4; }
.ia-bub { position: fixed; z-index: 31; transform: translate(-50%, -100%); pointer-events: none; background: #fffaf3f2; border-radius: 14px; padding: 3px 9px; font-size: 18px;
  box-shadow: 0 2px 8px #4a425022; opacity: 0; transition: opacity .25s; white-space: nowrap; }
.ia-bub.on { opacity: 1; }
.ia-toast { position: fixed; left: 50%; top: calc(max(10px, env(safe-area-inset-top)) + 48px); transform: translateX(-50%); z-index: 34; background: #4a4250e6; color: #fff; border-radius: 12px;
  padding: 7px 12px; font-size: 13px; opacity: 0; transition: opacity .3s; pointer-events: none; max-width: 80vw; text-align: center; }
.ia-toast.on { opacity: 1; }`;
const NAMES = { idle: '쉬는 중', lookAround: '둘러보는 중', wander: '산책 중', sniffSpot: '냄새 맡는 중', watchCreature: '작은 생물 구경', visitWater: '물가 구경', rest: '쉬는 중',
  stretch: '기지개', mark: '영역 표시', checkIn: '나를 보는 중', zoomies: '우다다!', shelter: '비 피하는 중', notice: '나를 바라봄', 'notice-env': '하늘을 봄',
  pet: '쓰다듬 받는 중', praise: '칭찬 받는 중', play: '노는 중', sleep: '자러 감', decline: '거절', call: '이름에 반응', favorite: '좋아하던 곳', pause: '잠깐 쉼' };
const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
const ui = document.createElement('div'); ui.className = 'ia';
const PROFILE = loadProfile(breedId);
let dogName = PROFILE.name || DEFAULT_NAMES[breedId] || '멍멍이';
ui.innerHTML = `
  <div class="ia-bar"><button class="ia-call"></button><button class="ia-info" aria-label="정보">ⓘ</button></div>
  <div class="ia-panel" role="dialog" aria-label="강아지 정보">
    <a class="ia-prof" href="./profile.html?dog=${breedId}">${hasProfile(breedId) ? '생전 모습 고치기' : '생전 모습 알려주기'} ›</a>
    <div class="ia-now"></div><div class="ia-hab" style="color:#8c8290;margin-top:2px"></div><div class="ia-need"></div>
  </div>
  <section class="ia-sheet" role="dialog" aria-label="무엇을 해 줄까요">
    <div class="ia-head"><span class="ia-q"></span><button class="ia-x" aria-label="닫기">✕</button></div>
    <div class="ia-opts">
      <button class="ia-opt" data-k="pet"><b>🤚</b>쓰다듬기</button><button class="ia-opt" data-k="praise"><b>💕</b>이뻐해주기</button>
      <button class="ia-opt" data-k="play"><b>🎾</b>놀아주기</button><button class="ia-opt" data-k="sleep"><b>🌙</b>재우기</button>
    </div>
  </section>
  <div class="ia-bub"></div><div class="ia-toast"></div>`;
document.body.appendChild(ui);
for (const ev of ['pointerdown', 'pointerup', 'pointermove', 'wheel', 'touchstart', 'touchmove']) ui.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
const $ = (q) => ui.querySelector(q), sheet = $('.ia-sheet'), panel = $('.ia-panel'), bub = $('.ia-bub'), toast = $('.ia-toast');
const ya = () => { const c = dogName.charCodeAt(dogName.length - 1); return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 ? '아' : '야'; };
const setName = () => { $('.ia-call').textContent = `“${dogName}${ya()}!”`; $('.ia-q').textContent = `${dogName}에게 무엇을 해 줄까요?`;  };
setName();

let bubT = 0, toastT = 0;
const say = (e, text) => { if (e) { bub.textContent = e; bub.classList.add('on'); bubT = 2.2; } if (text) { toast.textContent = text; toast.classList.add('on'); toastT = 2.8; } };
// the printed stream's own edge: distance to the centre line minus its width there (streamHalf(t), t = point index / (n - 1))
const SP = G.L.STREAM.pts;
function streamWaterSd(x, z) {
  let best = Infinity, bt = 0;
  for (let i = 0; i < SP.length - 1; i++) { const [ax, az] = SP[i], vx = SP[i + 1][0] - ax, vz = SP[i + 1][1] - az, l2 = vx * vx + vz * vz || 1e-9;
    const u = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / l2)), d = Math.hypot(x - ax - vx * u, z - az - vz * u); if (d < best) { best = d; bt = (i + u) / (SP.length - 1); } }
  return best - G.L.streamHalf(bt);
}
const env = () => ({ weather: G.weather.state.kind, time: G.lighting.state.time, season: G.season.id });
const ia = createInteraction({
  THREE, scene: H.scene, camera: H.camera, canvas: H.renderer.domElement, pet: G.pet, dog: window.__dog,
  act: window.__act, goTo: G.goTo, walk: G.walk, rules: G.RULES, eco: G.eco, heightAt: G.L.heightAt,
  isOut: (k) => { const e = env(), f = G.ECO_RULE[k]; return !f || f(e.season, e.time, e.weather); },
  waterSd: streamWaterSd,                                 // the visible water (the rules' water also counts the bank rim)
  rulesWaterSd: (x, z) => G.L.streamDist(x, z) - 2.0,
  body: G.BODY, getEnv: env, breedId, onSay: say,
});
window.__ia = ia;

const openSheet = (on) => { sheet.classList.toggle('on', on); ui.querySelector('.ia-bar').style.visibility = on ? 'hidden' : ''; if (on) { panel.classList.remove('on'); G.ui.show?.(null); } else ia.closeMenu(); };
ia.onTouch = () => openSheet(true);
$('.ia-x').onclick = () => openSheet(false);
$('.ia-opts').onclick = (e) => { const b = e.target.closest('[data-k]'); if (!b) return; openSheet(false); ia.choose(b.dataset.k); };
$('.ia-call').onclick = () => { say('', `“${dogName}${ya()}!”`); ia.callName(); };
$('.ia-info').onclick = () => panel.classList.toggle('on');

const head = new THREE.Vector3(); let infoT = 0;
H.onStep((t, dt) => {
  ia.update(dt);
  if (bubT > 0 && (bubT -= dt) <= 0) bub.classList.remove('on');
  if (toastT > 0 && (toastT -= dt) <= 0) toast.classList.remove('on');
  if (bubT > 0) { ia.look.headPos(head); head.y += 1.4; head.project(H.camera); const r = H.renderer.domElement.getBoundingClientRect();
    bub.style.left = (r.left + (head.x + 1) / 2 * r.width) + 'px'; bub.style.top = (r.top + (1 - head.y) / 2 * r.height) + 'px'; }
  if (panel.classList.contains('on') && (infoT -= dt) <= 0) { infoT = 0.4; const b = ia.brain, n = b.need, T = b.traits;
    $('.ia-now').textContent = '지금: ' + (NAMES[b.name] || b.name) + (b.asleep ? ' 💤' : '');
    $('.ia-hab').textContent = '자주 하는 것: ' + b.preview().slice(0, 3).map(([n]) => NAMES[n] || n).join(' · ');
    $('.ia-need').innerHTML = [['체력', n.stamina], ['관심', n.social], ['심심함', n.boredom], ['목마름', n.thirst], ['유대', n.bond]]
      .map(([k, v]) => `<span>${k}</span><i><s style="width:${Math.round(v * 100)}%"></s></i>`).join(''); }
});
