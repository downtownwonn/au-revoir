// dog-library viewer (test page, not the game): pick one of the 6 official breeds and play every motion.
// ?dog=<id>  (milk, dachshund, corgi, pom, jindo, border-collie). The menu starts folded and covers at most 1/4 of the view.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { loadBreeds, loadDog } from './index.js';

const Q = new URLSearchParams(location.search);
const renderer = new THREE.WebGLRenderer({ antialias: true }); renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.toneMapping = THREE.NeutralToneMapping; renderer.shadowMap.enabled = true; document.body.appendChild(renderer.domElement);
const env = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
const scene = new THREE.Scene(); scene.background = new THREE.Color('#ece8e3');
const key = new THREE.DirectionalLight('#fff4ea', 2.2); key.position.set(-2.5, 4, 3); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 });
const fill = new THREE.DirectionalLight('#e8ecff', 0.7); fill.position.set(3, 1.5, -2); scene.add(key, fill, new THREE.HemisphereLight('#ffffff', '#d8d0c4', 0.75));
const floor = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.MeshStandardMaterial({ color: '#e6e0d6', roughness: 1 })); floor.rotation.x = -Math.PI / 2; floor.position.y = -0.9; floor.receiveShadow = true; scene.add(floor);
const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 80); camera.position.set(3.6, 0.6, 3.2); const controls = new OrbitControls(camera, renderer.domElement); controls.target.set(0, -0.1, 0); controls.enableDamping = true;
const resize = () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  const k = Math.max(1, 1.15 / camera.aspect); camera.position.set(3.6 * k, 0.6 * k, 3.2 * k); };   // narrow (phone) screens: step back so the whole dog fits
addEventListener('resize', resize); resize();

const breeds = await loadBreeds();
let dog = null, cur = Q.get('dog') || breeds[0].id;
const ui = document.getElementById('ui'), nameEl = document.getElementById('name');
document.getElementById('fold').onclick = () => { ui.style.display = ui.style.display === 'flex' ? 'none' : 'flex'; };
const ACTS = [['stand', '서기'], ['walk', '걷기'], ['run', '달리기'], ['sprint', '신나게'], ['sit', '앉기'], ['lie', '엎드리기'], ['sleep', '자기'], ['wake', '깨기'], ['standup', '일어나기'],
  ['stretch', '기지개'], ['sniffGround', '바닥 냄새'], ['playBow', '놀이 유도'], ['peeL', '소변'], ['tilt', '갸웃'], ['wag0', '꼬리0'], ['wag2', '꼬리2'], ['wag4', '꼬리4'], ['mouthClose', '입 다묾'], ['mouthOpen', '입 벌림'], ['mouthAuto', '입 자동']];
const act = (a) => { const an = dog?.animator; if (!an) return;
  if (['walk', 'run', 'sprint'].includes(a)) an.setGait(a); else if (a === 'stand') { an.setGait('stand'); an.standUp(); } else if (a === 'standup') an.standUp();
  else if (['sit', 'lie', 'sleep', 'wake', 'stretch', 'playBow'].includes(a)) an[a](); else if (a === 'sniffGround') an.sniffGround({ duration: 4 });
  else if (a === 'peeL') an.pee('L'); else if (a === 'tilt') an.tilt(); else if (a.startsWith('wag')) an.setWag(+a.slice(3));
  else if (a === 'mouthClose') an.mouth?.setClosed(1); else if (a === 'mouthOpen') an.mouth?.setClosed(0); else if (a === 'mouthAuto') an.mouth?.auto(); };
window.__act = act;
const draw = () => { const b = breeds.find((x) => x.id === cur);
  ui.innerHTML = `<div class="row">${breeds.map((x) => `<button data-dog="${x.id}" class="${x.id === cur ? 'on' : ''}">${x.name}</button>`).join('')}</div>
    <div class="row">${ACTS.map(([a, l]) => `<button data-act="${a}">${l}</button>`).join('')}</div>
    <div id="note">${b.status === 'included-as-is' ? '현재 구현 그대로 포함 (미완성 동작 있음). ' : ''}알려진 문제 ${b.knownIssues.length}개 — breeds.json 참고</div>`;
  ui.querySelectorAll('[data-dog]').forEach((el) => (el.onclick = () => show(el.dataset.dog)));
  ui.querySelectorAll('[data-act]').forEach((el) => (el.onclick = () => act(el.dataset.act))); };
async function show(id) { cur = id; draw(); nameEl.textContent = '불러오는 중…';
  if (dog) { scene.remove(dog.root); dog = null; }
  const d = await loadDog(id, { env, standHeight: 1.8, ignoreHeight: true });   // test page: every breed the same height (the garden uses heightMeters)
  if (cur !== id) return; dog = d; dog.root.position.y = -0.9; scene.add(dog.root); window.__dog = dog;
  nameEl.textContent = dog.breed.name + (dog.breed.status === 'included-as-is' ? ' (현재 상태 그대로)' : ''); }
await show(cur);
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => { const dt = Math.min(0.05, clock.getDelta()); dog?.update(dt); controls.update(); renderer.render(scene, camera); });
