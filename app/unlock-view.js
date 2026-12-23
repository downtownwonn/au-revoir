import * as THREE from 'three';

// [mapux] Pick a clear view near the zone's landmark at the widest dog framing.
export function createUnlockView(pc, camera, cam, dog, { blockers, heightAt, zoneAt, isOpen }) {
  const duration = 1.8;
  const ray = new THREE.Ray();
  const hit = new THREE.Vector3();
  const point = new THREE.Vector3();
  const cameraOffset = new THREE.Vector3();
  const right = new THREE.Vector3();
  let move = null;
  let sweep = null;
  const wide = cam.calibration.d20;
  const aim = () => cam.calibration.standH / 2;
  const outside = (p) => p.z < -1 || p.z > 1 || Math.abs(p.x) > 1 + .24 / camera.aspect || Math.abs(p.y) > 1.24;

  function pose(x, z, distance, y) {
    cam.state.focus.set(x, y - aim(), z);
    pc.look(x, z, distance, y);
  }

  function frame(zone, landmark) {
    const distance = cam.calibration.d20;
    cameraOffset.set(0, 0, distance).applyQuaternion(camera.quaternion);
    right.set(1, 0, 0).applyQuaternion(camera.quaternion);
    const landmarkHeight = heightAt(...landmark);
    point.set(landmark[0], landmarkHeight, landmark[1]);
    const obstacles = blockers.filter((b) => (b.zone === zone || isOpen(b.zone))
      && b.box.distanceToPoint(point) < distance + 18);
    const width = distance / camera.projectionMatrix.elements[0];
    const centralRayWeight = 12;
    // [map6] Prefer lawn views looking into open ground around the picnic.
    const depth = width / camera.aspect / Math.abs(cameraOffset.y / distance);
    function lockedGround(p) {
      if (zone !== 'lawn') return 0;
      let locked = 0;
      for (const dx of [-.8, 0, .8]) for (const dz of [-.8, -.4, 0, .4, .8]) {
        const groundZone = zoneAt(p.x + width * dx, p.z + depth * dz);
        if (groundZone !== zone && !isOpen(groundZone)) locked++;
      }
      return locked;
    }

    function obstruction(p) {
      ray.origin.copy(p).add(cameraOffset);
      let score = 0;
      // Sample across the focal area. Leave room in the frame for the pop-up itself.
      for (const side of [0, -.66, .66, -.34, .34]) {
        for (const rise of [-.8, 1.7]) {
          point.copy(p).addScaledVector(right, width * side);
          point.y += rise;
          ray.direction.subVectors(point, ray.origin);
          const limit = ray.direction.length() - 3;
          ray.direction.normalize();
          if (obstacles.some(({ box }) => box.containsPoint(ray.origin)
              || (ray.intersectBox(box, hit) && ray.origin.distanceTo(hit) < limit))) {
            score += side === 0 ? centralRayWeight : 1;
          }
        }
      }
      return score;
    }

    const center = new THREE.Vector3(landmark[0], landmarkHeight + 2, landmark[1]);
    let best = Infinity;
    const candidate = new THREE.Vector3();
    for (let dz = -10; dz <= 10; dz += 2) {
      for (let dx = -10; dx <= 10; dx += 2) {
        const x = landmark[0] + dx, z = landmark[1] + dz;
        if (zoneAt(x, z) !== zone || (zone === 'lawn' && Math.abs(dx) > 2)) continue;
        candidate.set(x, heightAt(x, z) + 2, z);
        const score = obstruction(candidate) * 3 + lockedGround(candidate) * 4 + Math.hypot(dx, dz);
        if (score < best) { best = score; center.copy(candidate); }
      }
    }

    // Extend the scan only while the intervening camera views stay clear.
    const end = center.clone();
    let span = 0;
    // Let foliage enter the margins during the scan while keeping the center clear.
    const allowed = Math.floor(obstruction(center) / centralRayWeight) * centralRayWeight + 5;
    const sample = new THREE.Vector3();
    for (const side of [-1, 1]) {
      for (let d = 2; d <= (zone === 'lawn' ? 2 : width * .85); d += 2) {
        candidate.copy(center).addScaledVector(right, d * side);
        candidate.y = heightAt(candidate.x, candidate.z) + 2;
        let clear = true;
        for (let n = 1; n <= d; n++) {
          sample.lerpVectors(center, candidate, n / d);
          if (zoneAt(sample.x, sample.z) !== zone || obstruction(sample) > allowed || lockedGround(sample) > lockedGround(center)) {
            clear = false;
            break;
          }
        }
        if (!clear) break;
        if (d > span) { span = d; end.copy(candidate); }
      }
    }
    sweep = { center, end };
    return [center.x, center.z, distance, center.y];
  }

  return {
    start(zone, landmark) {
      const f = cam.state.focus;
      const from = [f.x, f.z, wide, f.y + aim()];
      const to = frame(zone, landmark);
      cam.follow(false);
      pose(...from);
      move = { from, to, t: 0, follow: false };
      return [to[0], to[1]];
    },
    pan(progress) {
      const k = THREE.MathUtils.smootherstep(progress, .25, 1);
      const p = point.lerpVectors(sweep.center, sweep.end, k);
      move.to = [p.x, p.z, wide, p.y];
    },
    offscreen(x, y, z) {
      point.set(x, y, z).project(camera);
      return outside(point);
    },
    enteredFrame(x, y, z) {
      point.set(x, y, z).project(camera);
      return point.z >= -1 && point.z <= 1 && Math.abs(point.x) < .93 && Math.abs(point.y) < .93;
    },
    canFrameDog(x, y, z) {
      point.set(x, y, z);
      ray.direction.set(0, 0, -1).applyQuaternion(camera.quaternion);
      const distance = wide;
      ray.origin.copy(point).addScaledVector(ray.direction, -distance);
      return !blockers.some(({ zone, box }) => isOpen(zone) && (box.containsPoint(ray.origin)
        || (ray.intersectBox(box, hit) && ray.origin.distanceTo(hit) < distance - 1)));
    },
    toDog() {
      // [map6] Hold the end of the reveal until the dog appears, then blend once into follow.
      if (move?.follow || !move) return;
      const f = cam.state.focus;
      move = { from: [f.x, f.z, wide, f.y + aim()], t: 0, duration: 1.5, follow: true };
    },
    releaseFollow() {
      if (move?.follow) move = null;
    },
    update(dt) {
      const { from, follow } = move;
      move.t = Math.min(1, move.t + dt / (move.duration ?? duration));
      const k = THREE.MathUtils.smootherstep(move.t, 0, 1);
      const to = follow ? [dog.position.x, dog.position.z, wide, dog.position.y + aim()] : move.to;
      pose(...from.map((v, i) => THREE.MathUtils.lerp(v, to[i], k)));
      if (move.t === 1 && follow) {
        move = null;
        cam.state.frac = .2;
        cam.setTarget(.2);
        cam.follow(true);
      }
    },
    get moving() { return !!move; },
    get arrived() { return move?.t === 1; },
  };
}
