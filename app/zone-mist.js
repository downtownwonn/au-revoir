import * as THREE from 'three';
import { BOUNDS, UNLOCK, heightAt, zoneAt } from './terrain.js';

// Two translucent sheets follow the terrain. Their texture feathers the zone edge
// and carries the cloud pattern, so the layers need only ordinary textured draws.
export function createZoneMist(scene, unlocked) {
  const clouds = new Map();
  const step = 1.5;
  const cols = Math.ceil((BOUNDS.x1 - BOUNDS.x0) / step);
  const rows = Math.ceil((BOUNDS.z1 - BOUNDS.z0) / step);
  const labels = Array.from({ length: rows }, (_, j) =>
    Array.from({ length: cols }, (_, i) => zoneAt(BOUNDS.x0 + (i + .5) * step, BOUNDS.z0 + (j + .5) * step)));

  for (const zone of UNLOCK.slice(1)) {
    if (unlocked.has(zone)) continue;
    let left = cols, right = 0, top = rows, bottom = 0;
    labels.forEach((row, j) => row.forEach((id, i) => {
      if (id !== zone) return;
      left = Math.min(left, i); right = Math.max(right, i + 1);
      top = Math.min(top, j); bottom = Math.max(bottom, j + 1);
    }));
    const w = right - left, h = bottom - top;
    const pixels = new Uint8Array(w * h * 4);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      if (labels[top + j][left + i] !== zone) continue;
      let edge = 5;
      for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) {
        const other = labels[top + j + dz]?.[left + i + dx];
        if (other && other !== zone) edge = Math.min(edge, Math.hypot(dx, dz));
      }
      const x = left + i, z = top + j;
      const ripple = .5 + .22 * Math.sin(x * .27 + z * .18) + .18 * Math.cos(z * .35 - x * .12);
      const k = (j * w + i) * 4;
      pixels.set([247, 246, 243, 255 * THREE.MathUtils.smoothstep(edge + ripple, .6, 5) * (.83 + .17 * ripple)], k);
    }
    const map = new THREE.DataTexture(pixels, w, h);
    map.colorSpace = THREE.SRGBColorSpace;
    map.magFilter = map.minFilter = THREE.LinearFilter;
    map.needsUpdate = true;
    const geometry = new THREE.PlaneGeometry(w * step, h * step, Math.ceil(w / 3), Math.ceil(h / 3));
    geometry.rotateX(-Math.PI / 2);
    const positions = geometry.attributes.position;
    const x = BOUNDS.x0 + (left + w / 2) * step, z = BOUNDS.z0 + (top + h / 2) * step;
    map.repeat.y = -1;
    map.offset.y = 1;
    for (let i = 0; i < positions.count; i++) {
      positions.setY(i, Math.max(0, heightAt(x + positions.getX(i), z + positions.getZ(i))));
    }
    const layers = [.65, 3.4].map((y, i) => {
      const material = new THREE.MeshBasicMaterial({ map, transparent: true, opacity: i ? .72 : 1,
        depthWrite: false, alphaTest: .01, toneMapped: false });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(x, y, z);
      mesh.renderOrder = 20 + i;
      mesh.userData.dynamic = true;
      scene.add(mesh);
      return mesh;
    });
    clouds.set(zone, layers);
  }

  return {
    update(t) {
      for (const [zone, [low, high]] of clouds) {
        const drift = Math.sin(t * .28 + UNLOCK.indexOf(zone));
        low.position.y = .65 + .23 * drift;
        high.position.y = 3.4 + .48 * drift;
      }
    },
    reveal(zone, progress) {
      const layers = clouds.get(zone);
      if (!layers) return;
      const [low, high] = layers;
      high.material.opacity = .72 * (1 - progress);
      low.material.opacity = 1 - progress;
      if (progress < 1) return;
      clouds.delete(zone);
      low.material.map.dispose();
      low.geometry.dispose();
      for (const layer of layers) {
        layer.removeFromParent();
        layer.material.dispose();
      }
    },
  };
}
