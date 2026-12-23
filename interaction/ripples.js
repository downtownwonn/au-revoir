// Au revoir - interaction: RIPPLES on water near the dog's nose. A small pool of rings (one shared geometry, own fading
// material each; never batched, ~8 extra draws at most, only while visible). waterSd(x, z): signed distance to the
// VISIBLE water (negative = on the water). Any map: pass its own waterSd and heightAt.
import * as THREE from 'three';

export function createRipples(scene, { waterSd, heightAt = () => 0, count = 8, color = '#f4fbff' } = {}) {
  const geo = new THREE.RingGeometry(0.86, 1, 40); geo.rotateX(-Math.PI / 2);
  const pool = Array.from({ length: count }, () => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false }));
    m.visible = false; m.renderOrder = 4; scene.add(m); return { m, t: -1, life: 1.8, size: 1.4 }; });
  let next = 0, cool = 0;
  const grad = (x, z, e = 0.15) => { const gx = waterSd(x + e, z) - waterSd(x - e, z), gz = waterSd(x, z + e) - waterSd(x, z - e), l = Math.hypot(gx, gz) || 1; return [gx / l, gz / l]; };
  /** the nearest point on the water (sd = -inset) from (x, z), or null if it is further than reach */
  function waterPoint(x, z, reach = 3, inset = 0.25) {
    for (let i = 0; i < 12; i++) { const d = waterSd(x, z); if (d > reach) return null; if (d <= -inset + 0.05) return [x, z]; const [gx, gz] = grad(x, z), s = d + inset; x -= gx * s; z -= gz * s; }
    return waterSd(x, z) < 0.05 ? [x, z] : null;
  }
  function spawn(x, z, { size = 1.4, life = 1.8 } = {}) {
    const room = -waterSd(x, z) * 0.9; if (room < 0.25) return false;   // a ring never grows past the water's edge
    const r = pool[next]; next = (next + 1) % count; r.t = 0; r.life = life; r.size = Math.min(size, room) - 0.15;
    r.m.position.set(x, heightAt(x, z) + 0.05, z); r.m.visible = true;
  }
  return {
    waterPoint, spawn, grad,
    /** nose: world position of the dog's nose; strong: 0..1 (drinking / pawing = more) */
    update(dt, nose, strong = 0) {
      cool -= dt;
      if (nose && cool <= 0) { const p = waterPoint(nose.x, nose.z, 1.6 + strong, 0.9);   // well inside the water: room for the ring
        if (p) { spawn(p[0] + (Math.random() - 0.5) * 0.3, p[1] + (Math.random() - 0.5) * 0.3, { size: 1.0 + Math.random() * 0.8 + strong }); cool = strong > 0.5 ? 0.45 : 0.9 + Math.random() * 0.6; } }
      for (const r of pool) { if (r.t < 0) continue; r.t += dt; const k = r.t / r.life;
        if (k >= 1) { r.t = -1; r.m.visible = false; continue; }
        r.m.scale.setScalar(0.15 + r.size * k); r.m.material.opacity = 0.75 * (1 - k) * Math.min(1, k * 6); }
    },
  };
}
