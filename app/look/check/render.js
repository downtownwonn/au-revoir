// Dev check (2026-12-12): renders a dog-library breed with a breed-typical coat (app/look/coat-presets.js) on a plain
// floor: window.__render(breed, id, tones, view, w, h, bg) -> canvas. Used by presets.html (the sheet) and read.html
// (rendered test images for readDog).
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { loadDog } from '../../../dog-library/index.js';
import { applyCoat } from '../coat.js';
import { presetLook } from '../coat-presets.js';
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); renderer.toneMapping = THREE.NeutralToneMapping; renderer.shadowMap.enabled = true;
const env = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
const scene = new THREE.Scene(); scene.background = new THREE.Color('#e9e4dc');
const key = new THREE.DirectionalLight('#fff4ea', 2.2); key.position.set(-2.5, 4, 3); key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 });
const fill = new THREE.DirectionalLight('#e8ecff', 0.7); fill.position.set(3, 1.5, -2);
scene.add(key, fill, new THREE.HemisphereLight('#ffffff', '#d8d0c4', 0.75));
const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.MeshStandardMaterial({ color: '#ddd6cb', roughness: 1 }));
floor.rotation.x = -Math.PI / 2; floor.position.y = -0.9; floor.receiveShadow = true; scene.add(floor); window.__floor = floor;
const camera = new THREE.PerspectiveCamera(28, 1, 0.01, 80);
const VIEWS = { front: [2.6, 0.9, 3.2], side: [-3.9, 0.6, 0.2], back: [-2.2, 1.6, -3.0], top: [1.2, 3.4, 2.0] };
export const dogs = {}; window.__dogs = dogs;
async function dog(id) {
  if (dogs[id]) return dogs[id];
  const [d, rig] = await Promise.all([loadDog(id, { env, standHeight: 1.8, ignoreHeight: true }), fetch(`../../../dog-library/breeds/${id}/rig.json`).then((r) => r.json())]);
  d.root.position.y = -0.9; d.coat = applyCoat(d, rig, null); return (dogs[id] = d);
}
let shown = null;
export const render = window.__render = async (breed, id, tones = {}, view = 'front', w = 480, h = 240, bg = null) => {
  const d = await dog(breed);
  if (shown && shown !== d) scene.remove(shown.root);
  scene.add(d.root); shown = d;
  d.coat.set(id ? presetLook(breed, id, tones) : null);
  d.animator?.update?.(0.001);
  scene.background.set(bg || '#e9e4dc'); floor.material.color.set(bg ? new THREE.Color(bg).multiplyScalar(0.93) : '#ddd6cb');
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  const v = VIEWS[view] || view, vo = Array.isArray(v) ? { p: v, t: [0, -0.25, 0] } : v;   // [2026-12-13] view may be { p, t, fov } (close-ups)
  camera.fov = vo.fov || 28; camera.updateProjectionMatrix(); camera.position.set(...vo.p); camera.lookAt(...vo.t);
  renderer.render(scene, camera);
  const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(renderer.domElement, 0, 0); return c;
};
