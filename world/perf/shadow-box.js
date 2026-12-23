// Au revoir - shadow box sizing + PCSS sample counts (perfkit, Performance v1.0; origin: performance-experiment/opt/scene.js).
// createShadowBox(H, LIGHT) -> setShadowBox(half, mapSize, { blocker, filter })
//   H: the papercraft harness (H.THREE, H.scene); LIGHT: the map's light config (maxPenumbra, softness), as in config.js.
//   Sizes the key light's orthographic shadow box to +-half world units and the map to mapSize, and rewrites the PCSS
//   defines of paperkit-3d's enableSoftShadows chunk so the penumbra keeps the same WORLD softness at any box size.
//   Changing blocker/filter recompiles every material (a visible hitch): do it at load or on an explicit quality change.
// Also set H.shadowOffset (THREE.Vector3) so the box sits on what the camera shows (patches/harness.js.diff, look()).
export function createShadowBox(H, LIGHT, { blocker0 = 16, filter0 = 24 } = {}) {
  const PCSS = { b: blocker0, f: filter0 };   // the sample counts currently in the chunk (enableSoftShadows defaults)
  return function setShadowBox(half = 28, mapSize = 2048, { blocker = 16, filter = 24 } = {}) {
    const L = H.scene.getObjectByProperty('isDirectionalLight', true), cam = L.shadow.camera;
    cam.left = cam.bottom = -half; cam.right = cam.top = half; cam.updateProjectionMatrix();
    if (L.shadow.mapSize.x !== mapSize) { L.shadow.mapSize.set(mapSize, mapSize); L.shadow.map?.dispose(); L.shadow.map = null; }
    const w = 2 * half, range = cam.far - cam.near, f = (v) => v.toFixed(6);
    let ch = H.THREE.ShaderChunk.shadowmap_pars_fragment;
    ch = ch.replace(/#define OR_SEARCH_UV [\d.]+/, `#define OR_SEARCH_UV ${f(LIGHT.maxPenumbra / w)}`).replace(/#define OR_PENUMBRA [\d.]+/, `#define OR_PENUMBRA ${f(range * LIGHT.softness / w)}`)
      .replace(/#define OR_MIN_UV [\d.]+/, `#define OR_MIN_UV ${f(0.02 / w)}`)
      .split(`i < ${PCSS.b};`).join(`i < ${blocker};`).split(`orVogel( i, ${PCSS.b}, phi )`).join(`orVogel( i, ${blocker}, phi )`)
      .split(`i < ${PCSS.f};`).join(`i < ${filter};`).split(`orVogel( i, ${PCSS.f}, phi + 1.7 )`).join(`orVogel( i, ${filter}, phi + 1.7 )`).split(`float( ${PCSS.f} )`).join(`float( ${filter} )`);
    PCSS.b = blocker; PCSS.f = filter;
    if (ch !== H.THREE.ShaderChunk.shadowmap_pars_fragment) {
      H.THREE.ShaderChunk.shadowmap_pars_fragment = ch;
      H.scene.traverse((o) => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => (m.needsUpdate = true)); });
    }
    return { half, mapSize, blocker, filter };
  };
}
