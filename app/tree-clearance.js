import * as THREE from 'three';

// Build feet-level exclusions from the standing trees, before they fold or batch.
// Both the route grids and the physical dog capsule use the same solid footprints.
export function buildTreeClearance(rules, crowns, { height, pathLift }) {
  const cell = .65;
  const rows = new Map();
  const report = {};
  const world = new THREE.Vector3();
  const inverse = new THREE.Matrix4();
  const instance = new THREE.Matrix4();
  const matrix = new THREE.Matrix4();
  const box = new THREE.Box3();
  const bounds = new THREE.Box3();
  const altitude = (p) => p.y - rules.groundY(p.x, p.z);
  function scan(geometry, transform, kind, { foliage } = {}) {
    const source = geometry.attributes.position;
    const verts = [];
    const aboveGround = [];
    for (let i = 0; i < source.count; i++) {
      const p = new THREE.Vector3().fromBufferAttribute(source, i).applyMatrix4(transform);
      verts.push(p);
      aboveGround.push(altitude(p));
    }
    const index = geometry.index;
    bounds.makeEmpty();
    for (let i = 0, count = index?.count ?? source.count; i < count; i += 3) {
      const a = index ? index.getX(i) : i, b = index ? index.getX(i + 1) : i + 1, c = index ? index.getX(i + 2) : i + 2;
      if (foliage && !foliage.has(a)) continue;
      if (Math.min(aboveGround[a], aboveGround[b], aboveGround[c]) >= height) continue;
      if (Math.max(aboveGround[a], aboveGround[b], aboveGround[c]) < .12) continue;
      // Clip a triangle at the dog's height before projecting its low part onto the ground.
      box.makeEmpty();
      for (const [from, to] of [[a, b], [b, c], [c, a]]) {
        const y0 = aboveGround[from], y1 = aboveGround[to];
        if (y0 < height) box.expandByPoint(verts[from]);
        if ((y0 < height) !== (y1 < height)) box.expandByPoint(world.lerpVectors(verts[from], verts[to], (height - y0) / (y1 - y0)));
      }
      bounds.union(box);
      for (let z = Math.floor(box.min.z / cell); z <= Math.floor(box.max.z / cell); z++) {
        if (!rows.has(z)) rows.set(z, new Set());
        for (let x = Math.floor(box.min.x / cell); x <= Math.floor(box.max.x / cell); x++) rows.get(z).add(x);
      }
    }
    if (!bounds.isEmpty()) {
      const row = report[kind] ??= { low: 0, lifted: 0 };
      row.low++;
      row.example ??= [bounds.min.x, bounds.min.z];
    }
  }
  for (const { kind, obj } of rules.objects) {
    if (kind !== 'tree') continue;
    obj.updateWorldMatrix(true, true);
    const name = obj.userData.treeKind ?? 'tree';
    report[name] ??= { low: 0, lifted: 0 };
    obj.traverse((mesh) => {
      if (!mesh.isMesh || mesh.userData.groundLitter || mesh.userData.treeBase || (!mesh.visible && !mesh.userData.seasonal)) return;
      const geo = mesh.geometry;
      geo.computeBoundingBox();
      if (!mesh.isInstancedMesh) {
        const ground = rules.groundY(obj.position.x, obj.position.z);
        box.copy(geo.boundingBox).applyMatrix4(mesh.matrixWorld);
        if (box.min.y > ground + height + 2) return;
        // Trunks, branches and fork meshes share joints. Keep their shape and
        // let the solid grid route the dog around any low wood.
        scan(geo, mesh.matrixWorld, name);
        return;
      }
      let changed = false;
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, instance);
        matrix.multiplyMatrices(mesh.matrixWorld, instance);
        box.copy(geo.boundingBox).applyMatrix4(matrix);
        box.getCenter(world);
        const low = box.min.y - rules.groundY(world.x, world.z);
        if (low >= height + .25) continue;
        const lift = (height + .25 - low) * Math.max(pathLift(world.x, world.z), pathLift(box.min.x, box.min.z), pathLift(box.max.x, box.max.z));
        if (lift > 0) {
          report[name].liftedAt ??= [world.x, world.z];
          if (mesh.userData.willowStrand) {
            // Keep the strand attached to the branch and shorten it from the hanging end.
            const length = box.max.y - box.min.y;
            instance.scale(world.set(1, Math.max(.12, 1 - lift / length), 1));
          } else {
            const inv = inverse.copy(mesh.matrixWorld).invert().elements;
            instance.elements[12] += lift * inv[4];
            instance.elements[13] += lift * inv[5];
            instance.elements[14] += lift * inv[6];
          }
          mesh.setMatrixAt(i, instance);
          matrix.multiplyMatrices(mesh.matrixWorld, instance);
          changed = true;
          report[name].lifted++;
        }
        scan(geo, matrix, name);
      }
      if (changed) { mesh.instanceMatrix.needsUpdate = true; mesh.boundingSphere = null; mesh.boundingBox = null; }
    });
  }
  // The forest canopy instances are generated as a separate pass from the tree kit.
  const marker = new THREE.Object3D();
  for (const { mesh, list, kind } of crowns) {
    report[kind] ??= { low: 0, lifted: 0 };
    const foliage = mesh.geometry.userData.foliage;
    const indices = foliage ? new Set(foliage) : null;
    for (const [x, z, s, sy] of list) {
      marker.position.set(x, rules.groundY(x, z), z);
      marker.rotation.y = x;
      marker.scale.set(s, sy, s);
      marker.updateMatrix();
      scan(mesh.geometry, marker.matrix, kind, { foliage: indices });
    }
  }
  const first = rules.objects.length;
  const square = new THREE.BoxGeometry(1, 1, 1);
  const material = new THREE.MeshBasicMaterial();
  // Merge adjacent cells along each row. A proxy only participates in the solid
  // grid, so the dog cannot choose it as a fence to sniff or mark.
  for (const [z, cells] of rows) {
    const xs = [...cells].sort((a, b) => a - b);
    for (let i = 0; i < xs.length;) {
      const start = xs[i];
      let end = start;
      while (xs[++i] === end + 1) end++;
      const proxy = new THREE.Group();
      const mesh = new THREE.Mesh(square, material);
      proxy.position.set((start + end + 1) * cell / 2, 0, (z + .5) * cell);
      mesh.scale.set((end - start + 1) * cell, height, cell);
      proxy.add(mesh);
      rules.register('fence', proxy);
    }
  }
  rules.build();
  rules.objects.length = first;
  return {
    report,
    clear(x, z, radius) {
      for (let j = Math.floor((z - radius) / cell); j <= Math.floor((z + radius) / cell); j++) {
        const row = rows.get(j);
        if (!row) continue;
        const dz = Math.max(j * cell - z, 0, z - (j + 1) * cell);
        for (let i = Math.floor((x - radius) / cell); i <= Math.floor((x + radius) / cell); i++) {
          if (!row.has(i)) continue;
          const dx = Math.max(i * cell - x, 0, x - (i + 1) * cell);
          if (dx * dx + dz * dz <= radius * radius) return false;
        }
      }
      return true;
    },
  };
}
