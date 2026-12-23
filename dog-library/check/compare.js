// dog-library preservation check (integration 2026-11-29). Renders one breed with
//   rt=lib : dog-library/runtime + dog-library/breeds/<id>
//   rt=src : the runtime + data folder the breed was confirmed with in its own session
// through the same fixed-step action script (seeded Math.random, dt = 1/60) and keeps PNG frames in window.__shots.
// check/run_check.py loads both and compares the frames pixel by pixel. Test tool only (not for the game).
let seed = 12345; Math.random = () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const THREE = await import('three');
const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
const { RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js');
const Q = new URLSearchParams(location.search), DOG = Q.get('dog') || 'corgi', RT = Q.get('rt') || 'lib';
const BR = '../../dog-breed-experiment/runtime/character.js', PL = '../../dog-pipeline/runtime/character.js';
const SRC = { milk: [BR, '../../dog-breed-experiment/pose-test/milk/', 'milk'], jindo: [BR, '../../dog-breed-experiment/jindo/', 'jindo'], 'border-collie': [BR, '../../dog-breed-experiment/border-collie/', 'border-collie'],
  corgi: [PL, '../../dog-pipeline/work/corgi/', 'corgi'], pom: [PL, '../../dog-pipeline/work/pom/', 'pom'], dachshund: [PL, '../../dog-pipeline/work/dachshund/', 'dachshund'] };
const [rtPath, dir, pfn] = RT === 'src' ? SRC[DOG] : ['../runtime/character.js', `../breeds/${DOG}/`, DOG];
const { createCharacter } = await import(rtPath);
const W = 480, H = 480, renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); renderer.setPixelRatio(1); renderer.setSize(W, H);
renderer.toneMapping = THREE.NeutralToneMapping; renderer.shadowMap.enabled = true; document.body.appendChild(renderer.domElement);
const env = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
const s = new THREE.Scene(); s.background = new THREE.Color('#ece8e3');
const k = new THREE.DirectionalLight('#fff4ea', 2.2); k.position.set(-2.5, 4, 3); k.castShadow = true; k.shadow.mapSize.set(2048, 2048); Object.assign(k.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 });
const f = new THREE.DirectionalLight('#e8ecff', 0.7); f.position.set(3, 1.5, -2); s.add(k, f, new THREE.HemisphereLight('#ffffff', '#d8d0c4', 0.75));
const g0 = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.MeshStandardMaterial({ color: '#e6e0d6', roughness: 1 })); g0.rotation.x = -Math.PI / 2; g0.position.y = -0.9; g0.receiveShadow = true; s.add(g0);
const [rig, profile] = await Promise.all([fetch(dir + 'rig.json', { cache: 'no-store' }).then((r) => r.json()), fetch(dir + pfn + '.character.json', { cache: 'no-store' }).then((r) => r.json())]);
const gltf = await new GLTFLoader().loadAsync(dir + 'model.glb');
const ch = createCharacter({ gltf, rig, profile: { ...profile, world: { heightMeters: { value: null } } }, env, standHeight: 1.8 }); ch.root.position.y = -0.9; s.add(ch.root);
const an = ch.animator, cam = new THREE.PerspectiveCamera(30, 1, 0.01, 80);
// views: three-quarter side, face (eyes / mouth), low (soles / pads)
const VIEWS = { side: [[3.6, 0.6, 3.2], [0, -0.1, 0]], face: [[0.25, 0.05, 2.6], [0, 0.1, 0.5]], low: [[2.2, -0.75, 2.4], [0, -0.6, 0]] };
const shots = []; const shoot = (name) => { for (const [v, [p, t]] of Object.entries(VIEWS)) { cam.position.set(...p); cam.lookAt(...t); renderer.render(s, cam); shots.push({ name: `${name}-${v}`, png: renderer.domElement.toDataURL('image/png') }); } };
const run = (sec) => { for (let i = 0, n = Math.round(sec * 60); i < n; i++) an.update(1 / 60); };
const STEPS = [['stand', () => {}, 1.5], ['walk', () => an.setGait('walk'), 1.5], ['sit', () => { an.setGait('stand'); an.sit(); }, 4], ['lie', () => an.lie(), 4], ['sleep', () => an.sleep(), 7],
  ['wake', () => an.wake(), 3], ['standup', () => an.standUp(), 3], ['stretch', () => an.stretch(), 2.5], ['sniffGround', () => { run(2); an.sniffGround({ duration: 4 }); }, 2], ['playBow', () => { run(3); an.playBow(); }, 4]];
for (const [name, fn, sec] of STEPS) { fn(); run(sec); shoot(name); }
window.__info = { dog: DOG, rt: RT, runtime: rtPath, dir, mouth: !!ch.mouth?.available, mouthKind: ch.mouth?.inside !== undefined ? 'region' : ch.mouth?.available ? 'cavity' : 'none' };
window.__shots = shots; window.__done = true;
