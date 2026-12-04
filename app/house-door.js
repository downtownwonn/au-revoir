// Au revoir app - the cottage door. Tap the cottage: the dog walks to the door and the house opens (house/house.js,
// loaded on the first visit only). Near the door a small "집에 들어가기" button also shows. While inside, the world's
// loop is paused; leaving resumes it where it was.
import { DEFAULT_NAMES, loadProfile } from '../interaction/index.js';

const CSS = `.hd-pill { position: fixed; left: 50%; bottom: calc(max(12px, env(safe-area-inset-bottom)) + 58px); transform: translateX(-50%); z-index: 32; height: 44px; padding: 0 20px; border: 0; border-radius: 22px;
  background: #7a6a92; color: #fff; font: 600 14px/1 system-ui, -apple-system, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif; box-shadow: 0 2px 10px #4a425040; cursor: pointer; white-space: nowrap; }
.hd-pill[hidden] { display: none; }`;
const LABEL = '🏠 집에 들어가기';

export function mountHouseDoor({ H, house, dog, leadTo, breedId, palette, pause, resume }) {
  const THREE = H.THREE, canvas = H.renderer.domElement;
  // the spot in front of the door (the cottage's own x = 1.35, pieces-themed.js), in world coordinates
  const s = house.scale ?? 1, lx = 1.35 * s, lz = house.d / 2 * s + 2, c = Math.cos(house.yaw), sn = Math.sin(house.yaw);
  const door = { x: house.x + lx * c + lz * sn, z: house.z - lx * sn + lz * c };
  const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style);
  const pill = document.createElement('button'); pill.className = 'hd-pill'; pill.textContent = LABEL; pill.hidden = true; document.body.appendChild(pill);
  for (const ev of ['pointerdown', 'pointerup']) pill.addEventListener(ev, (e) => e.stopPropagation());

  const ray = new THREE.Raycaster(), v = new THREE.Vector3(), ndc = new THREE.Vector2();
  // the cottage in the scene, found again on every press (a theme repaint replaces it). world-rules.js tags it 'cottage'
  const cottage = () => { let best = null, bd = 3; H.scene.traverse((o) => { if (o.userData.kind !== 'cottage' && o.userData.kind !== 'house') return; o.getWorldPosition(v); const d = Math.hypot(v.x - house.x, v.z - house.z); if (d < bd) { bd = d; best = o; } }); return best; };
  let inside = null, isOpen = false, opening = false, want = 0, claimed = false;

  async function enter() {
    if (opening || isOpen) return; opening = true; pill.textContent = '문을 여는 중…';
    try {
      inside ??= await (await import('../house/house.js')).mountHouse({ palette: palette(), petName: loadProfile(breedId).name || DEFAULT_NAMES[breedId] || '우리 강아지', onClose: () => { isOpen = false; resume(); } });
      isOpen = true; want = 0; pause(); inside.open();
    } catch (e) { console.error('house:', e); }
    opening = false; pill.textContent = LABEL;
  }
  pill.addEventListener('click', enter);

  // a short, still, one-finger press on the cottage (capture: this runs before the ground tap of world/dog-ui.js).
  // Its length is read from the events' own time stamps: other listeners run between this one and the next (the first
  // press unlocks the sound), and a slow frame must not turn a tap into a long press.
  const downs = new Map();
  canvas.addEventListener('pointerdown', (e) => downs.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp, n: downs.size + 1 }), true);
  canvas.addEventListener('pointercancel', (e) => downs.delete(e.pointerId), true);
  canvas.addEventListener('pointerup', (e) => {
    const d = downs.get(e.pointerId); downs.delete(e.pointerId); if (!d || d.n > 1 || downs.size) return;
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8 || e.timeStamp - d.t > 450) return;
    const r = canvas.getBoundingClientRect(), target = cottage(); if (!target) return;
    ndc.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2); ray.setFromCamera(ndc, H.camera);
    const hit = ray.intersectObject(target, true)[0]; if (!hit) { want = 0; return; }   // a press elsewhere: the dog is no longer on its way in
    v.copy(dog.position); v.y += 1.6;   // a press on the dog standing in front of the house is for the dog
    if (ray.ray.distanceToPoint(v) < 2 && v.distanceTo(ray.ray.origin) < hit.distance) return;
    claimed = true; setTimeout(() => { claimed = false; }, 0);
    if (Math.hypot(dog.position.x - door.x, dog.position.z - door.z) < 2.2 || !leadTo(door.x, door.z)) enter(); else want = performance.now();
  }, true);

  H.onStep(() => {
    const d = Math.hypot(dog.position.x - door.x, dog.position.z - door.z);
    pill.hidden = isOpen || d > 5;
    if (want && performance.now() - want > 30000) want = 0;
    if (want && d < 2.2) enter();
  });
  return { claimed: () => claimed, enter, door, target: cottage, get open() { return isOpen; }, get house() { return inside; } };
}
