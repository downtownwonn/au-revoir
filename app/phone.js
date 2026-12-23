// Phone speed (2026-12-24, owner: "휴대폰 속도 고쳐줘"). What a frame costs is mostly pixels, shadows and lights, so phones get
// their own quality table, begin at its middle (not at the heaviest level) and remember the level they settled on.
//            render DPR (a phone screen has 2-3.5)   the same shadow samples in every level: a step never recompiles
const SAMPLES = [8, 12];
export const PHONE_TIERS = {
  high: { label: 'High', dprMax: 1.75, shadow: 2048, pcss: SAMPLES, msaa: 4, taps: 24 },
  medium: { label: 'Medium', dprMax: 1.4, shadow: 1024, pcss: SAMPLES, msaa: 4, taps: 16 },
  low: { label: 'Low', dprMax: 1.1, shadow: 1024, pcss: SAMPLES, msaa: 4, taps: 12 },
};
const KEY = 'au-revoir-phone-level';
export function phoneLevel() { try { const v = localStorage.getItem(KEY); return v in PHONE_TIERS ? v : 'medium'; } catch { return 'medium'; } }
export function keepPhoneLevel(level) { try { localStorage.setItem(KEY, level); } catch {} }

// By day every lamp's light is at zero, yet each pixel still worked it out (~20 % of a frame), and the shaders compiled at
// the start carried all of them. The lights are now off by day. Lights joining or leaving need other shaders: those are
// prepared a little at a time while the garden goes on, and the lamps switch once all are ready (some seconds into the
// 2.5 min dusk or dawn, when their light is still near zero).
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
export function lampsOnlyWhenLit(H, post) {
  const lamps = [], { renderer, scene, camera } = H; scene.traverse((o) => { if (o.isPointLight) lamps.push(o); });
  if (!lamps.length) return;
  const show = (on) => { for (const l of lamps) l.visible = on; }, lit = () => lamps.some((l) => l.intensity > 0);
  let on = lit(), busy = false; show(on);
  async function prepare(next) {
    const seen = new Set(), queue = [];
    scene.traverse((o) => { if (!o.material || o.isLight) return;
      const key = [].concat(o.material).map((m) => m.uuid).join() + [o.isInstancedMesh, o.isSkinnedMesh, o.receiveShadow, !!o.instanceColor];
      if (!seen.has(key)) { seen.add(key); queue.push(o); } });
    let since = performance.now();
    for (const object of queue) {
      const had = new Set(renderer.info.programs), target = renderer.getRenderTarget();
      show(next); renderer.setRenderTarget(post.rtScene);
      try { renderer.compile({ traverse: (visit) => visit(object), traverseVisible() {} }, camera, scene); } finally { renderer.setRenderTarget(target); show(on); }
      for (const program of renderer.info.programs) if (!had.has(program)) {
        for (let i = 0; i < 100 && !program.isReady(); i++) await wait(50);
        program.getUniforms(); await wait(60); since = performance.now();   // its first use, on its own
      }
      if (performance.now() - since > 6) { await wait(20); since = performance.now(); }
    }
  }
  H.onStep(() => {
    if (busy || lit() === on) return;
    busy = true; const next = !on;
    prepare(next).catch(() => {}).then(() => { on = next; show(on); busy = false; });
  });
}
