// Au revoir - dog-pipeline runtime: GENERIC animator = Animation v1.0 (newmodel-pipeline/anim/quadruped-animator-v5.js)
// + per-dog gaits / distances / tail / head range from the character profile (built by build-runtime.py).
// Au revoir - quadruped animator v5 = ANIMATION v1.0 (v4 / v3 / v2 / v1 kept). v5 over v4:
//  SNIFF        sniff({ duration, intensity }): an overlay (works standing, walking, with any tail wag): the head lifts
//               and reaches a touch, bursts of quick sniffs (nose-led micro nods), slow scanning left / right
//  SNIFF GROUND sniffGround({ duration, intensity }): from the stand: the front of the body tips down a little about
//               the hips (fore legs bend, rump stays up), neck and head reach down until the nose is just above the
//               ground (SOLVED every frame from the head's own vertices: it never goes through), small side-to-side
//               searching, then back to the stand
//  STRETCH      stretch({ hold, intensity }): the play-bow stretch: hind feet stay put, the rump stays high, the fore
//               paws walk forward, chest and shoulders sink toward the ground, the back curves, the neck reaches out;
//               hold, then back to the stand. Joint rotations and weight shift only (no bone stretching)
//  DOZE         reworked: the dog stretches FORWARD to sleep: fore paws further out, shoulders / chest forward and a
//               touch lower, the neck reaches forward and down, the head follows nose-forward; the chin is solved to
//               rest on the floor in front of / between the fore paws (no neck stretching, no curling in)
//  SIT          the hind paws stand on their soles (paw kept flat, no hock roll), timing and step distance unchanged
// (v4 header follows)
// Au revoir - quadruped animator v4 (v3 / v2 / v1 kept). v4 over v3, nothing else touched:
//  BLINK  a blink is a fast, eased close (0.05 s) - touch (0.03 s) - open (0.08 s); intervals are irregular (0.6 s +
//         an exponential wait, sometimes a double blink). Separate from SLEEPY closing (slow), see closeEyes({ mode }).
//  DOZE   the default sleep: from the lie, the body and neck relax, the head lowers slowly until the chin rests on the
//         fore paws (chest + neck tip forward, the head pitches back up to keep the jaw level; the amount is SOLVED from the head's own vertices so the chin
//         touches, never sinks), the eyes close slowly, slow regular breathing. wake(): eyes open slowly first, then the
//         head comes up to the lie. stand <-> sit <-> lie <-> doze. The v3 curl is kept as curlSleep() (experimental).
//  SIT    the hind feet's two short steps and the pelvis going down now OVERLAP from the first frame: the pelvis
//         starts down with the first step and touches as the last step ends; standing up is the same, backwards.
// (v3 header follows)
// Au revoir - quadruped animator v3 (v2 = quadruped-animator-v2.js and v1 are kept for comparison).
// v3 over v2:
//  TAIL   each tail joint wags about ITS OWN side-swing axis (perpendicular to the joint's rest direction and to the body's
//         left-right axis). v2 turned every joint about the vertical axis: the tail stem rises almost vertically from
//         the rump, so a vertical-axis turn only twisted it in place and the lower half barely moved.
//  SIT    the hind feet come about twice as far forward (two short steps each), under the body
//  SPRINT a separate excited gait (half-bound): bigger stride, stronger spine flex / extension, a long clear flight,
//         landing compression, head and tail reacting; blends with run / walk like any gait
//  TILT   default angle halved (0.19 rad), a quicker, springier timing
//  CURL   curled sleep from the lie: weight to one side, hind legs drawn in, spine and neck bent in a C over several
//         joints, fore legs gathered, head down near the hind paws, tail wrapped along; slow breathing, occasional
//         twitches; wake returns to the lie. stand <-> sit <-> lie <-> curl chain automatically.
//  EYES   eyelid controller 0..1 (blinks when awake, slow close when sleepy / asleep, slow open on waking); it calls
//         opts.eyes.set(v) (see anim/eyes.js, which builds the lid on the mesh)
//  FEET   a foot can be CARRIED by its parent bone (f.carry 0..1) instead of planted in the world: used for the curl
// Same structure and API as v1 (base layer packs blended by weight, IK legs, head / tail / breathing overlays, noise);
// v2 changes and additions:
//  WALK   the foot path and the IK had discontinuities (found by measuring, see REPORT-anim2.md):
//         (1) lift-off: in the body frame a planted foot moves back at the body's speed, the swing curve started at
//             zero speed -> a velocity jump every step. Now the swing is a Hermite curve whose end tangents equal the
//             stance speed (no jump at lift-off or touch-down: the foot leaves and lands at zero WORLD speed)
//         (2) the lift was sin^0.8 (infinite slope at 0) -> a smooth bump that is 0 with 0 slope at both ends,
//             peaking early (the paw clears the ground first, then reaches)
//         (3) the paw pitch jumped from the heel-lift value to 0 at lift-off -> one continuous curve over the cycle
//         (4) the mesh's legs are modelled almost straight (hip-ankle = 99.9 % of the leg length) and the fore paws
//             stand ahead of the shoulders: at the ends of a stance the target was out of reach, the IK clamped, the
//             knee snapped straight and the paw floated. Now: soft IK (the leg approaches full extension
//             asymptotically), each stance is centred under its hip joint while moving, the body carries itself a
//             little lower in the gait (a natural soft stance), and the heel lifts during push-off.
//         + weight shift over the supporting legs, pelvis / shoulder roll and yaw linked to the legs, head nod and
//           tail sway following the footfalls (small).
//  SIT    timed in stages: the hind feet step forward one after the other (under the body), then the pelvis goes down
//         and back while the chest moves back over the fore paws (fore legs vertical); the pitch is solved from the
//         mesh so the rump just touches the ground. Standing up is the same path backwards (the feet step back last).
//  LIE    from the sit: weight forward, the fore paws walk out one by one, the chest and belly come down level to the
//         ground (heights solved from the mesh), the head stays up. lie <-> sit <-> stand are chained automatically.
//  PEE    leg-lift on either side: weight shifts onto the other three legs, the pelvis rolls, the near hind leg lifts
//         out sideways with the knee and hock folded, holds, lowers, settles.
// API (v1 + new): setGait / sit / lie / standUp / pee('L'|'R', { hold }) / tilt / setWag / update(dt) -> { velocity }
//   a.posture ('stand' | 'sit' | 'lie' | 'pee' | transitions), a.params (timings and amounts), a.state
import * as THREE from 'three';

const LEGS = ['FL', 'FR', 'BL', 'BR'];
const clamp01 = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t);
const smooth = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); };
const smoother = (t) => { t = clamp01(t); return t * t * t * (t * (t * 6 - 15) + 10); };
const seg = (x, a, b) => smoother((x - a) / (b - a));          // eased 0..1 over [a, b]
const bump = (x, a, b) => { const p = clamp01((x - a) / (b - a)); return 16 * p * p * (1 - p) * (1 - p); };   // 0 -> 1 -> 0, zero slope at both ends
const approach = (cur, target, dt, tau) => cur + (target - cur) * (1 - Math.exp(-dt / Math.max(1e-4, tau)));
function noise1(seed) { const r = (k) => Math.abs(Math.sin(seed * 12.9898 + k * 78.233)) * 6.283; const p = [r(1), r(2), r(3)]; return (t) => (Math.sin(t * 0.61 + p[0]) + Math.sin(t * 1.37 + p[1]) * 0.6 + Math.sin(t * 2.71 + p[2]) * 0.3) / 1.9; }
// Hermite on [0,1]
const herm = (p0, p1, m0, m1, t) => { const t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * p0 + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * p1 + (t3 - t2) * m1; };

export const GAITS = {
  walk: { freq: 1.15, stride: 0.62, duty: 0.66, lift: 0.075, crouch: 0.03, centre: 0.9, offsets: { BL: 0, FL: 0.25, BR: 0.5, FR: 0.75 } },
  run: { freq: 2.5, stride: 1.45, duty: 0.3, lift: 0.16, crouch: 0.03, centre: 0.75, offsets: { BL: 0, BR: 0.11, FL: 0.47, FR: 0.58 } },
  // excited half-bound: hinds land almost together, then the fores; short contacts, a long flight after the fores push off
  sprint: { freq: 2.35, stride: 2.15, duty: 0.22, lift: 0.26, crouch: 0.035, centre: 0.55, offsets: { BL: 0, BR: 0.06, FL: 0.4, FR: 0.47 } },
};
export const WAG_LEVELS = [
  { name: '없음', freq: 1.0, amp: [0, 0, 0, 0], rump: 0 },
  { name: '편안함', freq: 0.85, amp: [0, 0.03, 0.12, 0.2], rump: 0 },
  { name: '기분 좋음', freq: 2.0, amp: [0.05, 0.3, 0.16, 0.16], rump: 0 },
  { name: '신남', freq: 2.6, amp: [0.4, 0.12, 0.14, 0.16], rump: 0 },
  { name: '매우 신남', freq: 3.7, amp: [0.5, 0.14, 0.16, 0.18], rump: 0.022 },
];

import { buildRegions } from './body-regions.js';
import { selectBodyPreset, BODY_PRESETS } from './body-presets.js';
export { BODY_PRESETS };
export function createAnimator(skinned, rig, opts = {}) {
  // ---- per-dog scaling (dog-pipeline): opts.profile = the character profile (extract-profile.mjs). Strides follow leg
  // length, step frequency the pendulum rule, absolute reaches / lifts / clearances the body size. Without a profile
  // everything equals Animation v1.0 (Milk).
  let WAG_SCALE = 1;
  const prof = opts.profile, A = prof?.animation, S = A?.scale?.value ?? 1, SS = A?.strideScale?.value ?? 1, FS = A?.frequencyScale?.value ?? 1;
  const BPsel = opts.bodyPreset ?? selectBodyPreset(prof, rig, { override: opts.bodyPresetName }), BP = BPsel.preset;
  const RPL = BP.replant || (A?.replantFore?.value ? { fore: true, hind: false } : null);   // [dog-pipeline] replant: body preset, or the character's own setting (corgi / pom)
  const LS = BP.liftByLeg ? SS : S;   // foot lift / crouch: with the leg length (short legs cannot lift as high)
  const GA = Object.fromEntries(Object.entries(GAITS).map(([k, g]) => { const cap = BP.freqCap?.[k], gm = BP[k] || {};
    return [k, { ...g, stride: g.stride * SS * (gm.stride ?? 1), duty: Math.min(0.8, g.duty * (gm.duty ?? 1)), freq: g.freq * (cap ? Math.min(FS, cap) : FS), lift: g.lift * LS, crouch: g.crouch * LS }]; }));
  const FLEX = { run: BP.flex?.run ?? 1, sprint: BP.flex?.sprint ?? 1 };

  const sk = skinned.skeleton, B = Object.fromEntries(sk.bones.map((b) => [b.name, b])), armature = B.hips.parent;
  const rest = new Map(sk.bones.map((b) => [b, { p: b.position.clone(), q: b.quaternion.clone() }]));
  const R = Object.fromEntries(rig.bones.map((b) => [b.name, new THREE.Vector3(...b.pos)]));
  const ground = rig.n2.ground, Lb = rig.n2.bodyLength, rnd = opts.seed ?? 1;
  const P = {
    sitDown: 1.9, sitUp: 1.4, sitHindStep: 0.055, sitChestBack: 0.05, sitForeBack: 0.06, sitPawPitch: -0.12, sitPawLift: 0.0, sitClear: 0.004,
    lieDown: 2.1, lieUp: 1.6, lieForeReach: 0.36, lieForePitch: -1.15, lieForeLift: 0.045, lieClear: 0.012, lieHeadUp: 0.12,
    peeShift: 0.5, peeLift: 0.65, peeHold: 2.2, peeLower: 0.6, peeSettle: 0.45, peeOut: 0.36, peeUp: 0.42, peeRoll: 0.16, peeShiftX: 0.05,
    softIK: 0.02, standCrouch: 0.022, breath: 1, sitHindScale: 2.0, tiltAmount: 0.19,
    dozeDown: 3.4, dozeUp: 2.2, chinRest: 0.015, dozeForeExtra: 0.16, dozeForward: 0.04, sniffGroundClear: 0.025, sniffBodyTip: 0.4, stretchTip: 0.5, stretchForeReach: 0.42, stretchIn: 1.0, stretchOut: 0.9, blinkClose: 0.05, blinkTouch: 0.03, blinkOpen: 0.08, eyeNormal: 0.12, eyeSleepy: 1.4, eyeWake: 1.1, curlDown: 2.6, curlUp: 1.8, curlSide: 1, curlBend: [-0.6, 0.55, 0.55, 0.45, 0.55, 0.3], curlRoll: 0.22, curlDrop: -0.06, curlNeck: 0.85, curlHead: 0.45, ...opts.params };
  for (const k of ["lieClear", "peeShiftX", "standCrouch", "chinRest", "dozeForward", "sniffGroundClear", "curlDrop", "sitClear"]) if (!(opts.params && k in opts.params) && typeof P[k] === 'number') P[k] *= S;   // absolute distances scale with the dog
  for (const k of ["sitPawLift", "lieForeReach", "lieForeLift", "peeOut", "peeUp", "dozeForeExtra", "stretchForeReach"]) if (!(opts.params && k in opts.params) && typeof P[k] === 'number') P[k] *= SS;   // paw distances scale with the legs
  for (const [k, m] of Object.entries(BP.params || {})) if (!(opts.params && k in opts.params) && typeof P[k] === 'number') P[k] *= m;   // body-type preset
  if (A?.tailWag?.value) { WAG_SCALE = A.tailWag.value.enabled ? A.tailWag.value.amplitude : 0; }
  if (A?.headRange?.value?.tilt != null && !(opts.params && 'tiltAmount' in opts.params)) P.tiltAmount = A.headRange.value.tilt;
  // legs: rest joints, lengths, knee pole in the parent's frame
  const legs = {};
  for (const k of LEGS) {
    const hip = R[`leg${k}_upper`], knee = R[`leg${k}_lower`], ankle = R[`leg${k}_paw`], toe = new THREE.Vector3(...rig.n2.legs[k].toe);
    const u = ankle.clone().sub(hip).normalize(), kr = knee.clone().sub(hip), pole = kr.clone().sub(u.clone().multiplyScalar(kr.dot(u))).normalize();
    legs[k] = { k, front: k[0] === 'F', side: Math.sign(hip.x) || 1, hip, knee, ankle, toe, L1: knee.distanceTo(hip), L2: ankle.distanceTo(knee), pole, toeToAnkle: ankle.clone().sub(toe),
      underHip: hip.z - ankle.z, bu: B[`leg${k}_upper`], bl: B[`leg${k}_lower`], bp: B[`leg${k}_paw`], bt: B[`leg${k}_toe`] || null, bs: B[`leg${k}_scap`] || null };   // bs: shoulder blade (add-scapula.mjs), optional   // bt: toe joint (add-toes.mjs), optional
  }
  // tail: each joint's own side-swing axis (perpendicular to its rest direction and to the left-right axis)
  const tailAxis = [0, 1, 2, 3].map((i) => { const a = R['tail' + i], b = i < 3 ? R['tail' + (i + 1)] : R.tail3.clone().add(R.tail3.clone().sub(R.tail2));
    const d = b.clone().sub(a).normalize(), ax = new THREE.Vector3(1, 0, 0).cross(d); return ax.lengthSq() > 1e-6 ? ax.normalize() : new THREE.Vector3(0, 1, 0); });
  // ---- contact samples from the mesh (rigid with their main bone: enough to solve heights / pitches once) ----------
  const G = skinned.geometry, Pa = G.attributes.position, SI = G.attributes.skinIndex, SW = G.attributes.skinWeight, names = sk.bones.map((b) => b.name);
  const WAS_T = new Set(rig.hindWeights?.wasTorso || []);   // skin re-weighted by hind-weights.mjs keeps its old (torso) role in the pose solving below
  const rumpS = [], torsoS = [], headNeckS = [];
  for (let i = 0; i < Pa.count; i += 4) {
    let best = -1, bw = 0; for (let c = 0; c < 4; c++) { const w = SW.getComponent(i, c); if (w > bw) { bw = w; best = SI.getComponent(i, c); } }
    const n = WAS_T.has(i) ? 'hips' : names[best], p = new THREE.Vector3(Pa.getX(i), Pa.getY(i), Pa.getZ(i));
    if ((n === 'hips' || n === 'spine1') && p.z < R.hips.z + 0.05 * Lb && (BP.contactWide || Math.abs(p.x) < 0.2)) rumpS.push(p);
    if (['hips', 'spine1', 'spine2', 'chest'].includes(n) && (BP.contactWide || Math.abs(p.x) < 0.25)) torsoS.push(p); if (['neck', 'head'].includes(n)) headNeckS.push(p);
  }
  const X = new THREE.Vector3(1, 0, 0);
  const minYRot = (S, pivot, th, pivotNew) => { let m = 1e9; const v = new THREE.Vector3(); for (const p of S) { v.copy(p).sub(pivot).applyAxisAngle(X, th).add(pivotNew); m = Math.min(m, v.y); } return m; };
  // SIT: chest goes back over the fore paws; pitch th about the chest; solve th so the rump just touches the ground
  const LOIN = BP.sitLoin ?? 0, foreLen = (() => { const h = R.legFL_upper, a = R.legFL_paw; return h && a ? h.distanceTo(a) : 0; })(), CHEST_UP = (BP.sitChestUp ?? 0) * foreLen;
  const chestSit = R.chest.clone().add(new THREE.Vector3(0, CHEST_UP, -P.sitChestBack));
  const hipsFor = (th) => chestSit.clone().add(R.hips.clone().sub(R.chest).applyAxisAngle(X, th));
  let thSit = LOIN ? 0 : -0.2; for (let it = 0; it < 60; it++) { const h = hipsFor(thSit); if (minYRot(rumpS, R.hips, thSit + LOIN, h) > ground + P.sitClear) thSit -= 0.025; else break; }
  const hipsSit = hipsFor(thSit);
  // LIE: level body lowered until the torso just clears the ground
  const lieDrop = (ground + P.lieClear) - Math.min(minYRot(torsoS, R.hips, 0, R.hips), minYRot(headNeckS, R.hips, 0, R.hips) + 0.25 * (R.head.y - R.chest.y));
  let tipMax = 0; for (let th = 0.02; th <= 1.0; th += 0.02) { if (minYRot(torsoS, R.hips, th, R.hips) < ground + 0.03) break; tipMax = th; }
  // contact samples for the skin-based ground contact (run 4): the body underside at rest (torso / thigh / neck skin
  // below the hip joints), the rump subset behind the hips; ~700 vertices
  const contact = (() => { const all = [], rump = [], ys = R.hips.y; const cand = [];
    // lie / doze: the torso underside (torso / neck / head skin) touches; sit: the rump and haunches (incl. thigh skin on
    // the upper leg bones, and the rump above the hip height at rest: it is what comes down)
    for (let i = 0; i < Pa.count; i++) { const y = Pa.getY(i), z = Pa.getZ(i), rear = z < R.hips.z + 0.12 * Lb; if (y > ground + 0.75 * (ys - ground) && !(rear && y < ys + 0.2 * (ys - ground))) continue;
      let best = -1, bw = 0; for (let c = 0; c < 4; c++) { const w = SW.getComponent(i, c); if (w > bw) { bw = w; best = SI.getComponent(i, c); } } const n = names[best];
      const torso = ['hips', 'spine1', 'spine2', 'chest', 'neck', 'head'].includes(n) || WAS_T.has(i), thigh = /^leg.._upper$/.test(n);   // WAS_T: hind-weights.mjs re-weighted skin keeps its old role in the contact sets
      if (!torso && !thigh) continue; cand.push([i, torso, rear]); }
    const stp = Math.max(1, Math.floor(cand.length / 900)); for (let k = 0; k < cand.length; k += stp) { const [i, torso, rear] = cand[k]; if (torso && Pa.getY(i) < ground + 0.75 * (ys - ground)) all.push(i); if (rear) rump.push(i); }
    return { all, rump, v: new THREE.Vector3(), mInv: new THREE.Matrix4(), clear: 0.004 * S, maxC: 0.25 * (ys - ground) }; })();
  const REG = (() => { const r = buildRegions(skinned, rig); return { ...r.regions, pads: r.pads, padN: Object.fromEntries(Object.entries(r.padN).map(([k, l]) => [k, l.reduce((a, n) => a.add(n), new THREE.Vector3()).normalize()])), chinS: r.regions.chin.filter((_, i) => i % 2 === 0).map((i) => new THREE.Vector3(Pa.getX(i), Pa.getY(i), Pa.getZ(i)).sub(R.head)) }   /* relative to the head joint, like headS */; })();
  // paw pads: turn the paw bone so the mean pad normal points down (<= 1.2 rad from the IK result: a wrist / hock range),
  // and the rigid pad points (rest, relative to the paw joint) to find how low the pads are
  const PADS = Object.fromEntries(Object.entries(REG.pads).map(([k, l]) => [k, l.filter((_, i) => i % 3 === 0).map((i) => new THREE.Vector3(Pa.getX(i), Pa.getY(i), Pa.getZ(i)).sub(R[`leg${k}_paw`]))]));
  function padFix(L, k, w, maxAng = 0.35) { L.bp.updateMatrixWorld(true); const qm = armQinv.clone().multiply(L.bp.getWorldQuaternion(new THREE.Quaternion())), n = REG.padN[k].clone().applyQuaternion(qm);
    let qf = new THREE.Quaternion().setFromUnitVectors(n, new THREE.Vector3(0, -1, 0)); const ang = 2 * Math.acos(Math.min(1, Math.abs(qf.w))), lim = Math.min(1, maxAng / Math.max(1e-6, ang)) * w;   /* run 6: only a slight tilt of the paw */
    qf = new THREE.Quaternion().slerp(qf, lim); const pq = armQinv.clone().multiply(L.bp.parent.getWorldQuaternion(new THREE.Quaternion())); L.bp.quaternion.copy(pq.invert().multiply(qf.multiply(qm))); }
  function padLow(L, k) { L.bp.updateMatrixWorld(true); const m = new THREE.Matrix4().multiplyMatrices(armMinv, L.bp.matrixWorld), v = new THREE.Vector3(); let lo = Infinity; for (const p of PADS[k]) lo = Math.min(lo, v.copy(p).applyMatrix4(m).y); return lo; }
  const LEVER = Math.max(0.2 * Lb, R.chest.z - R.hips.z + 0.1 * Lb);
  const solved = { bodyPreset: BPsel.name, bodyPresetReason: BPsel.reason, tipMax: +tipMax.toFixed(2), sitPitch: +thSit.toFixed(3), hipsSit: hipsSit.toArray().map((x) => +x.toFixed(3)), lieDrop: +lieDrop.toFixed(3), rumpSamples: rumpS.length, torsoSamples: torsoS.length };

  // ---- state -------------------------------------------------------------------------------------------------------
  const st = { t: 0, gait: 'stand', gaitW: { stand: 1, walk: 0, run: 0, sprint: 0 }, speed: 1, phase: { walk: 0, run: 0, sprint: 0 }, curl: 0, doze: 0, chinPitch: null, wakeHold: 0, eye: 0, eyeTarget: 0, eyeRate: 6, blinkT: 2, blink: null, twitch: null, twitchT: 5,
    sit: 0, lie: 0, posture: 'stand', target: 'stand', pee: null, queue: null,
    tilt: null, tiltV: 0, wag: 0, wagP: { freq: 1, amp: [0, 0, 0, 0], rump: 0 }, wagPhase: 0, velocity: 0, clamped: 0 };
  const nz = Array.from({ length: 12 }, (_, i) => noise1(rnd * 7.1 + i));

  const pack = () => ({ hp: [0, 0, 0], hr: [0, 0, 0], s1: [0, 0, 0], s2: [0, 0, 0], ch: [0, 0, 0], nk: [0, 0, 0], hd: [0, 0, 0], tl: [0, 0, 0], feet: Object.fromEntries(LEGS.map((k) => [k, { x: 0, y: 0, z: 0, pitch: 0, carry: 0, cx: 0, cy: 0, cz: 0 }])) });
  const addPack = (o, a, w) => { if (!w) return; for (const key of ['hp', 'hr', 's1', 's2', 'ch', 'nk', 'hd', 'tl']) for (let i = 0; i < 3; i++) o[key][i] += a[key][i] * w;
    for (const k of LEGS) for (const c of ['x', 'y', 'z', 'pitch', 'carry', 'cx', 'cy', 'cz']) o.feet[k][c] += (a.feet[k][c] || 0) * w; };

  // ---- gait: one continuous foot cycle ----------------------------------------------------------------------------
  function footCycle(g, ph, L) {
    const d = g.duty, sweep = g.stride * st.speed * d, half = sweep / 2, c = L.underHip * g.centre;   // centre the stance under the hip joint
    const heel = L.front ? 0.18 : 0.3;   // paw pitch reached at lift-off (heel / carpus lifting during push-off)
    if (ph < d) { const p = ph / d; return { x: 0, y: 0, z: c + half - sweep * p, pitch: heel * smooth((p - 0.6) / 0.4) }; }
    const p = (ph - d) / (1 - d), vS = -sweep / d * (1 - d);           // stance speed in swing-phase units: the swing starts and ends with it
    const z = c + herm(-half, half, vS, vS, p);
    const y = g.lift * bump(Math.pow(p, 1.2), 0, 1);                    // lifts early, lands softly
    const fold = L.front ? 0.9 : 0.55;                                  // paw folds in the swing, opens before the landing
    const pitch = heel * (1 - smooth(p / 0.35)) + fold * bump(p, 0.0, 0.85) - 0.12 * bump(p, 0.7, 1.0);   // continuous: heel value -> fold -> slight toe-up reach -> 0
    return { x: 0, y, z, pitch };
  }
  function standPack(t) {
    const o = pack(), b = Math.sin(t * 2.1) * P.breath;
    o.hp[1] = -P.standCrouch;   // the modelled legs are straight: stand a hair lower so the soft IK keeps every paw ON the ground
    o.s2[0] = b * 0.012; o.ch[0] = -b * 0.014; o.nk[0] = b * 0.01;
    o.hd[1] = nz[0](t * 0.5) * 0.09; o.hd[0] = nz[1](t * 0.6) * 0.03;
    return o;
  }
  function walkPack(t) {
    const g = GA.walk, o = pack(), ph = st.phase.walk, w = 2 * Math.PI * ph;
    for (const k of LEGS) o.feet[k] = footCycle(g, (ph + g.offsets[k]) % 1, legs[k]);
    // weight: the body lowers a little in the gait, dips softly as each foot takes weight (4 per cycle), and sways
    // toward the side whose legs carry it (the lateral walk has two same-side legs down at a time)
    o.hp[1] = -g.crouch - 0.006 * (0.5 + 0.5 * Math.cos(4 * w - 0.6));
    o.hp[0] = 0.012 * Math.sin(w - 0.9);
    // pelvis: yaw with the hind legs, roll drops toward the swinging hind leg; shoulders opposite, a quarter later
    o.hr[1] = 0.04 * Math.sin(w); o.hr[2] = 0.025 * Math.sin(w + 0.5); o.hr[0] = 0.012 * Math.sin(2 * w);
    o.s1[1] = -0.022 * Math.sin(w); o.s2[1] = -0.012 * Math.sin(w); o.s1[2] = -0.015 * Math.sin(w + 0.5);
    o.ch[1] = -0.035 * Math.sin(w + Math.PI / 2); o.ch[2] = -0.022 * Math.sin(w + Math.PI / 2 + 0.5);
    // head: steady (counter-turn) with a soft nod per fore footfall; tail: a lazy sway that trails the pelvis
    o.nk[1] = 0.035 * Math.sin(w + Math.PI / 2); o.nk[0] = 0.012 * Math.sin(2 * w + 1.2); o.hd[0] = 0.02 * Math.sin(2 * w + 0.4); o.hd[1] = nz[0](t * 0.4) * 0.05;
    o.tl[1] = 0.09 * Math.sin(w - 0.6); o.tl[0] = 0.02 * Math.sin(2 * w);
    return o;
  }
  function runPack(t) {
    const g = GA.run, o = pack(), ph = st.phase.run, w = 2 * Math.PI * ph;
    for (const k of LEGS) o.feet[k] = footCycle(g, (ph + g.offsets[k]) % 1, legs[k]);
    const flex = Math.cos(w - 0.35) * FLEX.run;
    o.hr[0] = -0.13 * flex - 0.03; o.s1[0] = 0.09 * flex; o.s2[0] = 0.08 * flex; o.ch[0] = 0.04 * flex;
    o.nk[0] = -(-0.13 * flex + 0.09 * flex + 0.08 * flex + 0.04 * flex) * 0.85 + 0.06; o.hd[0] = 0.04 * Math.sin(w);
    o.hp[1] = 0.035 * Math.cos(w - 2.6) + 0.01 - g.crouch; o.hp[2] = 0.02 * Math.sin(w);
    o.tl[0] = -0.35 + 0.08 * flex; o.tl[1] = 0.12 * Math.sin(w + 0.8);
    return o;
  }
  function sprintPack(t) {
    const g = GA.sprint, o = pack(), ph = st.phase.sprint, w = 2 * Math.PI * ph;
    for (const k of LEGS) { o.feet[k] = footCycle(g, (ph + g.offsets[k]) % 1, legs[k]); if (o.feet[k].y > 0) o.feet[k].pitch *= 1.25; }
    // spine: strongly gathered when the hinds land (ph ~0-0.12), fully extended as the fores reach (~0.38) and in the flight
    const flex = Math.cos(w - 0.3) * FLEX.sprint;
    o.hr[0] = -0.2 * flex - 0.04; o.s1[0] = 0.14 * flex; o.s2[0] = 0.12 * flex; o.ch[0] = 0.07 * flex;
    // body height: up in the flight after the fores push off (~0.6-0.95), compressed just after each landing (shock absorbed in the legs)
    o.hp[1] = -g.crouch + 0.085 * bump(ph, 0.56, 1.0) + 0.03 * bump(ph, 0.12, 0.4) - 0.03 * bump(ph, 0.0, 0.14) - 0.035 * bump(ph, 0.4, 0.55);
    o.hp[2] = 0.035 * Math.sin(w);
    o.hr[2] = 0.02 * Math.sin(w + 0.5);                                   // a light roll from the lead change
    o.nk[0] = -(o.hr[0] + o.s1[0] + o.s2[0] + o.ch[0]) * 0.8 + 0.05 + 0.05 * Math.sin(w - 0.6); o.hd[0] = 0.05 * Math.sin(w - 1.0);   // head rides with a happy bob
    o.hd[1] = 0.06 * Math.sin(w * 0.5);
    o.tl[0] = -0.42 + 0.12 * flex; o.tl[1] = 0.16 * Math.sin(w + 0.8);   // tail streams back and flicks
    return o;
  }
  // ---- postures: s = sit progress (0..1), l = lie progress (0..1, only from a full sit) ---------------------------
  function posturePack(s, l, t) {
    const o = standPack(t);
    // SIT ---------------------------------------------------------------------------------------------------------
    // stages along s: hind feet step forward (BL 0-.24, BR .12-.36) -> pelvis down and back (.22-1) -> hocks flat (.45-1)
    // two short steps per hind foot (BL, BR, BL, BR), each half the way; then the pelvis goes down
    const STEPS = { BL: [[0.0, 0.3], [0.38, 0.7]], BR: [[0.1, 0.4], [0.48, 0.82]] };   // overlapping the descent below
    const hipsStep = (k) => 0.5 * seg(s, ...STEPS[k][0]) + 0.5 * seg(s, ...STEPS[k][1]);
    const stepLift = (k) => 0.055 * (bump(s, ...STEPS[k][0]) + bump(s, ...STEPS[k][1]));
    const e = seg(s, 0.04, 0.88), th = thSit * e;   // pelvis goes down WITH the steps, touches as the last one ends
    const hipsT = R.chest.clone().add(new THREE.Vector3(0, CHEST_UP * e, -P.sitChestBack * e)).add(R.hips.clone().sub(R.chest).applyAxisAngle(X, th));   // chest eases back while the body pitches
    const pre = bump(s, 0, 0.3) * 0.015;                                 // a small lean forward while the hind feet step
    o.hp = [0, hipsT.y - R.hips.y - P.standCrouch * (1 - e), hipsT.z - R.hips.z + pre]; o.hr[0] += th;   // continuous with the standing crouch at s = 0
    o.s1[0] += 0.08 * e; o.s2[0] += 0.04 * e;                            // rounded loin
    if (LOIN) { const ke = e * (l > 0 ? 1 - seg(l, 0.25, 1) : 1); o.hr[0] += LOIN * ke; o.s1[0] -= 0.55 * LOIN * ke; o.s2[0] -= 0.45 * LOIN * ke; }   // preset: the pelvis tucks, the back curves the chest up again (undone while lying down)
    { const [kn, kh] = BP.sitNeck || [0.5, 0.32], kc = BP.sitChestCounter || 0; o.ch[0] += -th * kc; o.nk[0] += -th * (kn - kc); o.hd[0] += -th * kh; }   // kc (jindo round 14): the chest takes part of the counter-pitch (its front / throat no longer juts forward under the head)   // head stays level (jindo round 13: the neck undoes more of the body pitch so it leans forward from the chest, not pushed back)
    o.tl[0] += 0.25 * e;
    for (const k of ['BL', 'BR']) { const f = o.feet[k], L = legs[k], st2 = hipsStep(k);
      const zSit = (hipsSit.z + P.sitHindStep * Lb - L.toe.z) * P.sitHindScale;   // final toe: well under the body (v2 x 2)
      f.z = zSit * st2; f.y = stepLift(k) + P.sitPawLift * seg(s, 0.5, 1); f.pitch = P.sitPawPitch * seg(s, 0.55, 1); }
    for (const k of ['FL', 'FR']) { /* fore paws planted; the chest moving back makes the fore legs vertical */ }
    if (l <= 0) return o;
    // LIE ---------------------------------------------------------------------------------------------------------
    // stages along l: weight forward (0-.3) -> fore paws walk out (FL .15-.45, FR .3-.6) -> chest / pelvis down level (.35-1)
    const fw = bump(l, 0, 0.5) * 0.05, down = seg(l, 0.35, 1);
    const sitH = [o.hp[1], o.hp[2]], lieH = [lieDrop, 0.04 * Lb];        // level body, slid a touch forward
    o.hp[1] = sitH[0] + (lieH[0] - sitH[0]) * down; o.hp[2] = sitH[1] + (lieH[1] - sitH[1]) * down + fw;
    o.hr[0] = th * (1 - seg(l, 0.25, 1));                                 // body back to level
    o.s1[0] *= 1 - down * 0.7; o.s2[0] *= 1 - down * 0.7;
    o.nk[0] = -o.hr[0] * 0.5 - P.lieHeadUp * down; o.hd[0] = -o.hr[0] * 0.32 + 0.04 * down;   // head up, resting
    o.tl[0] = 0.25 + 0.1 * down;
    if (BP.foreLie?.pitch && st.lieMode !== 'bow') { const fp = BP.foreLie.pitch * down * (BP.foreLie.sleepOnly ? smooth(Math.min(1, st.doze)) : 1) * (BP.foreLie.refFore ? R.legFL_upper.distanceTo(R.legFL_paw) / BP.foreLie.refFore : 1); /* refFore (pose test): short fore legs -> the front comes down less */ o.hr[0] += fp; o.nk[0] -= 0.6 * fp; o.hd[0] -= 0.3 * fp; }   // breed-experiment (jindo): front of the body down onto the floor (the chest rests between the stretched fore legs), head kept up
    for (const k of ['FL', 'FR']) { const f = o.feet[k], a = k === 'FL' ? 0.15 : 0.3, b = a + 0.3;
      f.z = P.lieForeReach * seg(l, a, b); f.y = 0.07 * bump(l, a, b) + P.lieForeLift * down; f.pitch = P.lieForePitch * seg(l, 0.45, 1); }
    return o;
  }
  // CURL (c 0..1, from the full lie): roll onto one side, hind legs drawn forward, a C through hips > spine > chest >
  // neck > head (each joint a part of the bend: no single kink), fore legs gathered, head down by the hind paws, tail along
  function curlPack(c, t) {
    const o = posturePack(1, 1, t), sd = P.curlSide;
    const roll = seg(c, 0, 0.35), hind = seg(c, 0.12, 0.5), bend = seg(c, 0.22, 0.85), fore = seg(c, 0.35, 0.72), head = seg(c, 0.55, 1), tail = seg(c, 0.55, 1);
    const [bh, b1, b2, bc, bn, bd] = P.curlBend;
    o.hr[1] += sd * bh * bend; o.s1[1] += sd * b1 * bend; o.s2[1] += sd * b2 * bend; o.ch[1] += sd * bc * bend; o.nk[1] = sd * bn * bend; o.hd[1] = sd * bd * head;
    o.hr[2] += sd * P.curlRoll * roll; o.hp[1] -= P.curlDrop * roll; o.hp[0] = -sd * 0.05 * roll;
    o.s1[0] *= 1 - bend; o.s2[0] *= 1 - bend;
    o.nk[0] = (o.nk[0] || 0) * (1 - head) + P.curlNeck * head; o.hd[0] = (o.hd[0] || 0) * (1 - head) + P.curlHead * head;   // head comes down to rest (yaw is applied before pitch: turned, then lowered)
    o.hd[2] = sd * 0.25 * head;                                           // cheek turned to the ground
    o.tl[0] = o.tl[0] * (1 - tail) - 2.2 * tail; o.tl[1] = -sd * 1.5 * tail; o.tl[2] = 0;   // tail swung back and down, then round the curl's outside toward the nose
    // legs carried by the body (they lie against it), drawn in
    for (const k of LEGS) { const f = o.feet[k], L = legs[k], inside = Math.sign(L.side) === Math.sign(sd);
      f.carry = (L.front ? fore : hind);
      f.cx = sd * (L.front ? 0.08 : 0.12) * f.carry; f.cz = (L.front ? -0.12 : 0.26) * f.carry; f.cy = (inside ? 0.02 : 0.0) * f.carry;
      f.pitch = f.pitch * (1 - f.carry) + (L.front ? -1.1 : -0.9) * f.carry; }
    return o;
  }
  // DOZE (d 0..1, from the full lie): relax, then lower the head until the chin rests (pitch solved, see update)
  function dozePack(d, t) {
    const o = posturePack(1, 1, t), relax = seg(d, 0, 0.35), lower = seg(d, 0.15, 0.85);
    o.nk[0] += P.lieHeadUp * relax;                                       // the neck lets go of the lifted-head tension
    if (!BP.foreLie?.sameInSleep) { o.s2[0] += 0.015 * relax; o.ch[0] += 0.01 * relax; o.hp[1] -= 0.006 * relax; }   // the body settles a few mm
    // v5: stretch forward - the fore paws slide further out, shoulders / chest move forward and tip down a little
    const fwd = seg(d, 0.1, 0.6);
    for (const k of ['FL', 'FR']) { const f = o.feet[k], a = k === 'FL' ? 0.1 : 0.22; f.z += P.dozeForeExtra * seg(d, a, a + 0.35); f.y += 0.04 * bump(d, a, a + 0.35); }
    if (!BP.foreLie?.sameInSleep) { o.hp[2] += P.dozeForward * fwd; o.hr[0] += 0.05 * fwd; o.s2[0] -= 0.03 * fwd; }   // jindo (round 8): the body stays as in the lie (same fore legs)
    o.hd[1] *= 1 - relax; o.hd[0] *= 1 - relax;                           // no more looking about
    st.dozeLower = lower;
    return o;
  }
  // EVENTS from the stand: ground sniff / stretch (timed, eased in and out; intensity scales the pose)
  function eventEnv(E, tin, tout) { return seg(E.t, 0, tin) * (1 - seg(E.t, E.dur - tout, E.dur)); }
  function sniffGroundPack(t) {
    const o = standPack(t), E = st.event, k = E.k, e = eventEnv(E, 0.9, 0.8);
    o.hr[0] += Math.min(P.sniffBodyTip, 0.85 * tipMax) * k * e;                                    // the front tips down about the hips: rump stays up
    o.ch[0] += 0.06 * k * e; o.hd[1] = 0;
    for (const f of ['FL', 'FR']) o.feet[f].z += 0.06 * k * e;            // a touch of reach in the fore paws (the fore legs bend under the lowered chest)
    o.s2[0] -= 0.04 * k * e;
    o.tl[0] -= 0.12 * e;                                                  // tail up while busy
    st.sniffLower = e * k; return o;
  }
  function stretchPack(t) {
    const o = standPack(t), E = st.event, k = E.k, e = eventEnv(E, P.stretchIn, P.stretchOut);
    o.hr[0] += Math.min(P.stretchTip, 0.95 * tipMax) * k * e; o.hp[1] += 0.02 * k * e; o.hp[2] -= 0.03 * k * e;   // chest down, rump high and back
    o.s1[0] -= 0.09 * k * e; o.s2[0] -= 0.07 * k * e; o.ch[0] -= 0.05 * k * e;         // the back curves (sags) between rump and shoulders
    o.nk[0] -= 0.14 * k * e; o.hd[0] -= 0.06 * k * e; o.hd[1] = 0;                     // neck reaches forward along the stretch, the head looks ahead
    for (const f of ['FL', 'FR']) { const F = o.feet[f], a = f === 'FL' ? 0 : 0.18; const walk = seg(E.t, a, a + 0.6) * (1 - seg(E.t, E.dur - P.stretchOut, E.dur - P.stretchOut + 0.6 + a * 0.5));
      F.z += P.stretchForeReach * k * walk; F.y += 0.05 * bump(E.t, a, a + 0.6) + 0.035 * k * e; F.pitch = -1.0 * k * e; }   // fore paws walk out, forearms flat
    o.tl[0] -= 0.18 * e; return o;
  }
  // PEE: q runs over the stages in seconds; the lifting leg is BL ('L') or BR ('R')
  function peePack(t) {
    const o = standPack(t), E = st.pee, k = E.side === 'L' ? 'BL' : 'BR', L = legs[k], sd = L.side;
    const T = E.t, a1 = P.peeShift, a2 = a1 + P.peeLift, a3 = a2 + E.hold, a4 = a3 + P.peeLower, a5 = a4 + P.peeSettle;
    const shift = seg(T, 0, a1) * (1 - seg(T, a4, a5)), lift = seg(T, a1, a2) * (1 - seg(T, a3, a4));
    st.peeLiftV = lift; st.peeSide = E.side;   // drives the leg-lift corrective shape (anim/correctives.js)
    o.hp[0] = -sd * P.peeShiftX * shift;                                  // weight onto the other three legs
    o.hp[1] = -P.standCrouch - 0.01 * shift;   // keep the standing crouch (else a jump when the lift ends)
    o.hr[2] = sd * P.peeRoll * lift + -sd * 0.02 * shift;                 // pelvis rolls: the lifted side up
    o.s1[2] = -sd * P.peeRoll * 0.55 * lift; o.s2[2] = -sd * P.peeRoll * 0.25 * lift;   // the chest stays level
    o.hr[1] = -sd * 0.04 * lift; o.ch[1] = sd * 0.03 * lift;
    o.tl[0] = -0.08 * lift; o.tl[1] = -sd * 0.15 * lift;
    o.hd[1] += sd * 0.12 * lift;                                          // a glance back toward the target
    const f = o.feet[k];
    f.x = sd * P.peeOut * lift; f.y = P.peeUp * lift + 0.02 * bump(T, a1 - 0.1, a1 + 0.2); f.z = -0.04 * lift; f.pitch = 0.6 * lift;
    if (T >= a5) { st.pee = null; st.posture = 'stand'; st.peeLiftV = 0; }
    return o;
  }

  function tiltValue(dt) {
    if (st.tiltWait) { const W = st.tiltWait; W.t += dt; if (st.gait !== 'stand' || st.queue?.gait || W.t > 1.2) st.tiltWait = null; else if (!api.footShift && !moving() && st.velocity <= 0.02) { st.tiltWait = null; st.tilt = W.T; } }   // [tilt-limit] waits until the paws are still
    const T = st.tilt; if (!T) return 0;
    T.t += dt; const { rise, hold, fall, amount, side } = T;
    if (T.out || st.gait !== 'stand' || moving() || st.velocity > 0.05 || api.footShift) {   // [tilt-limit] it moves: the tilt eases out in 0.3 s from where it is
      if (!T.out) { const p = T.t - dt, v0 = p < rise ? smooth(p / rise) * (1 + 0.2 * Math.sin(Math.PI * p / rise)) : p < rise + hold ? 1 : p < rise + hold + fall ? 1 - smoother((p - rise - hold) / fall) : 0; T.out = { t: 0, v0 }; }
      T.out.t += dt; if (T.out.t >= 0.3) { st.tilt = null; return 0; } return side * amount * T.out.v0 * (1 - smoother(T.out.t / 0.3)); }
    let v; if (T.t < rise) { const p = T.t / rise; v = smooth(p) * (1 + 0.2 * Math.sin(Math.PI * p)); }   // a springier lean
    else if (T.t < rise + hold) { const h = T.t - rise; v = 1 + 0.06 * Math.exp(-h * 3) * Math.sin(h * 14) + 0.025 * Math.sin(h * 4.5); }   // settles, then tiny curious bobs
    else if (T.t < rise + hold + fall) v = 1 - smoother((T.t - rise - hold) / fall);
    else { st.tilt = null; v = 0; }
    return side * amount * v;
  }
  // ---- sleep layer: slow deep breathing, rare small twitches (a paw, the tail tip, the head) --------------------------
  function sleepLayer(o, dt, t) {
    const a = smooth((st.curl - 0.6) / 0.4), br = Math.sin(t * 1.35) * a;   // ~0.2 Hz
    o.s2[0] += br * 0.02; o.ch[0] += -br * 0.012; o.s1[0] += br * 0.008;
    o.hd[1] *= 1 - a; o.hd[0] += 0;                                       // no idle look-about while asleep
    st.twitchT -= dt;
    if (a > 0.9 && !st.twitch && st.twitchT <= 0) { const parts = ['FL', 'BL', 'tail', 'head', 'FR']; st.twitch = { part: parts[Math.floor(Math.random() * parts.length)], t: 0, v: 0 }; st.twitchT = 4 + Math.random() * 6; }
    if (st.twitch) { const T = st.twitch; T.t += dt; T.v = bump(T.t, 0, 0.35) + 0.6 * bump(T.t, 0.3, 0.6); if (T.part === 'head') o.hd[0] += 0.03 * T.v; if (T.t > 0.6) st.twitch = null; }
  }
  // ---- eyes: 0 open .. 1 closed. Awake: blinks every 2.5-6 s (now and then a double blink). Curling / asleep: slow
  // close; waking: slow open. closeEyes / openEyes for behaviours (sleepy: closeEyes({ speed: 0.3 })).
  function eyes(dt) {
    let target = st.eyeTarget, time = st.eyeTime ?? P.eyeNormal;
    if (st.curl > 0) { target = Math.max(target, smooth((st.curl - 0.55) / 0.4)); time = P.eyeSleepy; }
    if (st.doze > 0 && st.target === 'doze') { target = Math.max(target, smooth((st.doze - 0.5) / 0.45)); time = P.eyeSleepy; }   // drowsy: slow
    if (st.target === 'lie' && st.wakeHold > 0) time = P.eyeWake;           // waking: slow open
    // eased approach at a constant rate (full travel in 'time' seconds): no exponential crawl at the end
    { const step = dt / Math.max(0.02, time), cur = st.eyeBase ?? 0, dlt = target - cur; st.eyeBase = Math.abs(dlt) <= step ? target : cur + Math.sign(dlt) * step; }
    const asleep = st.curl > 0 || st.doze > 0.05;
    if (!st.eyeHold && !asleep) { st.blinkT -= dt; if (st.blinkT <= 0 && !st.blink) { st.blink = { t: 0, twice: Math.random() < 0.15 }; st.blinkT = Math.min(9, 0.6 - 3.2 * Math.log(1 - Math.random() * 0.98)); } }   // irregular: 0.6 s + exponential wait
    let b = 0; if (st.blink) { const T = st.blink; T.t += dt; const c = P.blinkClose, h = P.blinkTouch, o = P.blinkOpen, one = c + h + o;
      const shape = (x) => x < 0 ? 0 : x < c ? smooth(x / c) : x < c + h ? 1 : x < one ? 1 - smooth((x - c - h) / o) : 0;
      b = Math.max(shape(T.t), T.twice ? shape(T.t - one - 0.06) : 0); if (T.t > (T.twice ? 2 * one + 0.06 : one)) st.blink = null; }
    st.eye = Math.min(1, smooth(st.eyeBase) + b * (1 - smooth(st.eyeBase)));
    opts.eyes?.set(st.eye);
  }
  // ---- chin: the head's own vertices (rigid with the head bone) give the lowest point; bisection on the extra pitch
  const headS = []; { const hj = names.indexOf('head'); for (let i = 0; i < Pa.count; i += 3) for (let c = 0; c < 4; c++) if (SI.getComponent(i, c) === hj && SW.getComponent(i, c) > 0.9) { headS.push(new THREE.Vector3(Pa.getX(i), Pa.getY(i), Pa.getZ(i)).sub(R.head)); break; } }
  // the head goes down the way a dog's does: shoulders / chest and neck tip forward and down (the neck reaches out a
  // little: the head joint slides forward along the neck), the head itself pitches back up so the jaw lies level
  // v5: the neck reaches FORWARD and down (chest leads a little), the head stays nose-forward (only a small net pitch
  // down): the chin comes down in front of the fore paws. No translation of the head joint: no neck stretching.
  const DZ = { chest: 0.18, neck: 1.0, head: -0.62, pMax: 1.5, chin: false, ...(BP.doze || {}) };
  // round 5 (jindo, user drawing): DZ.neckSlide moves the neck joint forward / down from the chest (chest frame, x the
  // body length) so the neck line runs forward-down from the withers instead of rising then bending down
  // pose test: DZ.refNeck (the neck length chest -> head the values were tuned on) scales the slide to this dog's neck
  const neckK = DZ.refNeck ? R.chest.distanceTo(R.head) / DZ.refNeck : 1;
  const neckRest = rest.get(B.neck).p, slideV = DZ.neckSlide ? new THREE.Vector3(...DZ.neckSlide).multiplyScalar(Lb * neckK) : null;
  function dozeHead(p) { if (slideV) B.neck.position.copy(neckRest).addScaledVector(slideV, Math.min(1, p / (DZ.slideAt ?? 0.6)));
    rot(B.chest, [DZ.chest * p, 0, 0], 'mul'); rot(B.neck, [DZ.neck * p, 0, 0], 'mul'); rot(B.head, [DZ.head * p, 0, 0], 'mul'); }   // run 5: per body preset (normal = run 3)
  // ground sniff: the neck goes down a lot, the head points the nose down
  function sniffHead(p) { rot(B.chest, [0.15 * (BP.sniffChest ?? 1) * p, 0, 0], 'mul'); rot(B.neck, [1.0 * p, 0, 0], 'mul'); rot(B.head, [-(BP.sniffHeadCounter ?? 0.55) * p, 0, 0], 'mul'); }   // run 4: nose leads forward-down   // the neck reaches down-forward, the head keeps the nose leading (not tucked)
  // generic reach: the largest p in [0, pMax] whose lowest head point stays at or above 'want' (bisection, the pose of
  // this frame; chest / neck / head quaternions restored afterwards)
  const headSs = headS.filter((_, i) => i % 3 === 0);
  function reach(applyFn, want, pMax, samples = headSs) {
    const q0c = B.chest.quaternion.clone(), q0n = B.neck.quaternion.clone(), q0h = B.head.quaternion.clone();
    const at = (p) => { B.chest.quaternion.copy(q0c); B.neck.quaternion.copy(q0n); B.head.quaternion.copy(q0h); applyFn(p); B.chest.updateMatrixWorld(true);
      const m = new THREE.Matrix4().multiplyMatrices(armMinv, B.head.matrixWorld), v = new THREE.Vector3(); let lo = 1e9; for (const q of samples) lo = Math.min(lo, v.copy(q).applyMatrix4(m).y); return lo; };
    let r; if (at(pMax) >= want) r = { p: pMax, low: at(pMax) }; else { let a = 0, b = pMax; for (let i = 0; i < 12; i++) { const mm = (a + b) / 2; if (at(mm) >= want) a = mm; else b = mm; } r = { p: a, low: at(a) }; }
    B.chest.quaternion.copy(q0c); B.neck.quaternion.copy(q0n); B.head.quaternion.copy(q0h); B.chest.updateMatrixWorld(true); return r; }
  function chinLow() { B.neck.updateMatrixWorld(true); const m = new THREE.Matrix4().multiplyMatrices(armMinv, B.head.matrixWorld), v = new THREE.Vector3(); let lo = 1e9; for (const p of headS) lo = Math.min(lo, v.copy(p).applyMatrix4(m).y); return lo; }
  function solveChin() {
    const q0n = B.neck.quaternion.clone(), q0h = B.head.quaternion.clone(), want = ground + P.chinRest; let a = 0, b = 1.6;
    const q0c = B.chest.quaternion.clone(), p0h = B.head.position.clone();
    const at = (p) => { B.chest.quaternion.copy(q0c); B.neck.quaternion.copy(q0n); B.head.quaternion.copy(q0h); B.head.position.copy(p0h); dozeHead(p); B.chest.updateMatrixWorld(true); return chinLow(); };
    const restore = () => { B.chest.quaternion.copy(q0c); B.neck.quaternion.copy(q0n); B.head.quaternion.copy(q0h); B.head.position.copy(p0h); B.chest.updateMatrixWorld(true); };
    st.chinReach = { lieChin: +(at(0) - ground).toFixed(3), maxReach: +(at(b) - ground).toFixed(3) };
    if (at(b) > want) { restore(); return b; }
    for (let i = 0; i < 18; i++) { const m = (a + b) / 2; if (at(m) > want) a = m; else b = m; }
    restore(); return (a + b) / 2;
  }
  // sniff pulses: bursts of 3-5 quick sniffs (~7 Hz) with pauses, irregular
  function sniffPulse(t) { const cyc = 1.1 + 0.3 * nz[9](t * 0.3), ph = (t % cyc) / cyc, inBurst = ph < 0.55 ? 1 : 0; return inBurst * Math.max(0, Math.sin(t * 2 * Math.PI * 7)) ** 2 * smooth(ph / 0.08) * (1 - smooth((ph - 0.45) / 0.1)); }
  // ---- IK (soft) ---------------------------------------------------------------------------------------------------
  const tmpQ = new THREE.Quaternion(), armQinv = new THREE.Quaternion(), armMinv = new THREE.Matrix4();
  const modelQuat = (obj, out) => { obj.getWorldQuaternion(out); return out.premultiply(armQinv); };
  const modelPos = (obj, out) => obj.getWorldPosition(out).applyMatrix4(armMinv);
  function solveLeg(L, toeT, pitch, yaw = 0) {
    const qPitch = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0));
    const ankleT = toeT.clone().add(L.toeToAnkle.clone().applyQuaternion(qPitch));
    L.bu.parent.updateMatrixWorld(true);
    const H = modelPos(L.bu, new THREE.Vector3()), parentQ = modelQuat(L.bu.parent, new THREE.Quaternion());
    const d = ankleT.clone().sub(H), raw = d.length(), Lmax = L.L1 + L.L2, s = P.softIK * Lmax, u = d.normalize();
    // soft IK: beyond Lmax - s the reach approaches Lmax exponentially (no snap to straight, no knee pop)
    let dist = raw > Lmax - s ? Lmax - s * Math.exp(-(raw - (Lmax - s)) / s) : raw; dist = Math.max(dist, Math.abs(L.L1 - L.L2) + 1e-3);
    const pole = L.pole.clone().applyQuaternion(parentQ), wv = pole.sub(u.clone().multiplyScalar(pole.dot(u))).normalize();
    const a = (L.L1 * L.L1 - L.L2 * L.L2 + dist * dist) / (2 * dist), h = Math.sqrt(Math.max(0, L.L1 * L.L1 - a * a));
    const K = H.clone().add(u.clone().multiplyScalar(a)).add(wv.multiplyScalar(h)), A = H.clone().add(u.clone().multiplyScalar(dist));
    const restU = L.knee.clone().sub(L.hip).normalize(), restL = L.ankle.clone().sub(L.knee).normalize();
    const qU = new THREE.Quaternion().setFromUnitVectors(restU, K.clone().sub(H).normalize());
    const qL = new THREE.Quaternion().setFromUnitVectors(restL.clone().applyQuaternion(qU), A.clone().sub(K).normalize()).multiply(qU);
    L.bu.quaternion.copy(parentQ.clone().invert().multiply(qU));
    L.bl.quaternion.copy(qU.clone().invert().multiply(qL));
    L.bp.quaternion.copy(qL.clone().invert().multiply(qPitch));
    return { short: raw - dist };   // > 0: the paw is short of its target (lifted) by this much
  }
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');   // yaw, then pitch, then roll: a turned neck still nods DOWN (curl); the same as XYZ for the small angles elsewhere
  const rot = (bone, r, mode = 'set') => { euler.set(r[0], r[1], r[2]); tmpQ.setFromEuler(euler); if (mode === 'set') bone.quaternion.copy(rest.get(bone).q).multiply(tmpQ); else bone.quaternion.multiply(tmpQ); };

  // ---- posture state machine ---------------------------------------------------------------------------------------
  // stand <-> sit <-> lie (stand -> lie goes through the sit, lie -> stand through the sit); pee only from a standstill
  // events need the stand: from a sit / lie / sleep the dog gets up first (queued); a gait is stopped
  function startEvent(e) { st.gait = 'stand'; st.pee = null; if (st.sit > 0 || st.lie > 0 || st.doze > 0 || st.curl > 0) { st.target = 'stand'; st.queue = { event: e }; } else st.event = e; }
  const moving = () => st.gaitW.walk + st.gaitW.run + st.gaitW.sprint > 0.04;
  function stepPosture(dt) {
    if (st.pee) { if (moving()) return; st.posture = 'pee'; st.pee.t += dt; return; }
    const want = st.target;
    if (want !== 'doze' && st.doze > 0) { if (st.wakeHold > 0) { st.wakeHold -= dt; st.posture = 'waking'; return; } st.doze = Math.max(0, st.doze - dt / P.dozeUp); st.posture = 'doze->lie'; return; }
    if (want === 'doze') {
      if (moving()) return;
      if (st.curl > 0) { st.curl = Math.max(0, st.curl - dt / P.curlUp); st.posture = 'curl->lie'; return; }
      if (st.sit < 1) { st.sit = Math.min(1, st.sit + dt / P.sitDown); st.posture = 'stand->sit'; }
      else if (st.lie < 1) { st.lie = Math.min(1, st.lie + dt / P.lieDown); st.posture = 'sit->lie'; }
      else if (st.doze < 1) { st.doze = Math.min(1, st.doze + dt / P.dozeDown); st.posture = 'lie->doze'; }
      else st.posture = 'doze';
      return;
    }
    if (want !== 'curl' && st.curl > 0) { st.curl = Math.max(0, st.curl - dt / P.curlUp); st.posture = 'curl->lie'; return; }
    if (want === 'curl') {
      if (moving()) return;
      if (st.sit < 1) { st.sit = Math.min(1, st.sit + dt / P.sitDown); st.posture = 'stand->sit'; }
      else if (st.lie < 1) { st.lie = Math.min(1, st.lie + dt / P.lieDown); st.posture = 'sit->lie'; }
      else if (st.curl < 1) { st.curl = Math.min(1, st.curl + dt / P.curlDown); st.posture = 'lie->curl'; }
      else st.posture = 'curl';
      return;
    }
    if (want === 'stand') {
      if (st.lie > 0) { st.lie = Math.max(0, st.lie - dt / P.lieUp); st.posture = 'lie->sit'; }
      else if (st.sit > 0) { st.sit = Math.max(0, st.sit - dt / P.sitUp); st.posture = 'sit->stand'; }
      else st.posture = 'stand';
    } else if (want === 'sit') {
      if (moving()) return;
      if (st.lie > 0) { st.lie = Math.max(0, st.lie - dt / P.lieUp); st.posture = 'lie->sit'; }
      else if (st.sit < 1) { st.sit = Math.min(1, st.sit + dt / P.sitDown); st.posture = 'stand->sit'; }
      else st.posture = 'sit';
    } else if (want === 'lie') {
      if (moving()) return;
      if (st.sit < 1) { st.sit = Math.min(1, st.sit + dt / P.sitDown); st.posture = 'stand->sit'; }
      else if (st.lie < 1) { st.lie = Math.min(1, st.lie + dt / P.lieDown); st.posture = 'sit->lie'; }
      else st.posture = 'lie';
    }
    if (st.posture === 'stand' && st.queue) { const q = st.queue; st.queue = null; if (q.gait) { st.gait = q.gait; st.speed = q.speed; } if (q.pee) st.pee = q.pee; if (q.event) st.event = q.event; }
  }

  const api = {
    params: P, gaits: GA, wagLevels: WAG_LEVELS, state: st, solved,
    footShift: null,   // [turn-step] { FL?: Vector3, FR?, BL?, BR? } added to each toe target (armature space); null / missing leg = unchanged
    get velocity() { return st.velocity; }, get posture() { return st.posture; },
    setGait(g, { speed = 1 } = {}) { if (g !== 'stand') st.event = null; /* moving off cancels a ground sniff / stretch; the air sniff overlay may continue */ if (g !== 'stand' && (st.sit > 0 || st.lie > 0 || st.curl > 0 || st.pee)) { st.queue = { gait: g, speed }; st.target = 'stand'; return; } st.gait = g; st.speed = speed; },
    sit() { st.gait = 'stand'; st.target = 'sit'; st.queue = null; },
    lie() { st.gait = 'stand'; st.target = 'lie'; st.queue = null; st.lieMode = 'rest'; },
    playBow() { st.gait = 'stand'; st.target = 'lie'; st.queue = null; st.lieMode = 'bow'; },   // run 5: run 4's lie (chest down, rump up): play invitation / interest
    sleep() { st.gait = 'stand'; st.target = 'doze'; st.queue = null; st.lieMode = 'rest'; },          // lie down, rest the chin, fall asleep
    sniff({ duration = 3, intensity = 1 } = {}) { st.sniff = { t: 0, dur: Math.max(1, duration), k: Math.max(0, Math.min(1.3, intensity)) }; },   // overlay: any posture / gait
    sniffGround({ duration = 3.5, intensity = 1 } = {}) { const e = { type: 'sniffGround', t: 0, dur: Math.max(1.8, duration), k: Math.max(0.3, Math.min(1, intensity)) }; startEvent(e); },
    stretch({ hold = 1.6, intensity = 1 } = {}) { const e = { type: 'stretch', t: 0, dur: P.stretchIn + hold + P.stretchOut, k: Math.max(0.3, Math.min(1, intensity)) }; startEvent(e); },
    get event() { return st.event?.type || null; },
    curlSleep() { st.gait = 'stand'; st.target = 'curl'; st.queue = null; },      // v3's curled sleep (experimental, not the default)
    wake() { if (st.target === 'doze' || st.doze > 0) { st.target = 'lie'; st.wakeHold = 0.7; st.eyeTarget = 0; st.eyeHold = false; } else if (st.target === 'curl' || st.curl > 0) st.target = 'lie'; },   // eyes first, then the head
    blink() { if (!st.blink && st.eye < 0.5) st.blink = { t: 0 }; },
    // mode 'normal' = a deliberate close (~0.12 s); 'sleepy' = drowsy, slow (~1.4 s); or { time } in seconds
    closeEyes({ mode = 'normal', time } = {}) { st.eyeTarget = 1; st.eyeTime = time ?? (mode === 'sleepy' ? P.eyeSleepy : P.eyeNormal); st.eyeHold = true; },
    openEyes({ mode = 'normal', time } = {}) { st.eyeTarget = 0; st.eyeTime = time ?? (mode === 'sleepy' ? P.eyeWake : P.eyeNormal); st.eyeHold = false; },
    get eyeClose() { return st.eye; },
    standUp() { st.target = 'stand'; },
    pee(side = 'L', { hold = P.peeHold } = {}) { const e = { side, t: 0, hold }; st.gait = 'stand'; if (st.sit > 0 || st.lie > 0) { st.target = 'stand'; st.queue = { pee: e }; } else st.pee = e; },
    // [tilt-limit] (2026-12-13, user: "갸웃거리기 모션 이상으로 갸웃거리면 부자연스럽거든 ... 갸웃한 상태로 걸어다니는 것도"): the amount
    // never goes past the breed's own tilt (P.tiltAmount; the random spread only makes it smaller); no tilt while the dog
    // walks / runs; asked while the last steps die away or during a stepped turn on the spot (footShift) it waits until the
    // paws are still (<= 1.2 s), else it is dropped. A running tilt eases out in 0.3 s as soon as the dog moves (tiltValue).
    tilt({ side = Math.random() < 0.5 ? 1 : -1, amount = P.tiltAmount, hold = 0.9 + Math.random() * 0.6 } = {}) { if (st.curl > 0.3 || st.doze > 0.3) return;
      if (st.gait !== 'stand' || st.queue?.gait) return;   // [tilt-limit] walking / running (or about to): no tilt
      const T = { t: 0, side: Math.sign(side) || 1, amount: Math.min(Math.abs(amount), P.tiltAmount) * (0.9 + 0.1 * Math.random()), rise: 0.3, hold, fall: 0.5 };   // [tilt-limit] at most the breed's own
      if (api.footShift || moving() || st.velocity > 0.02) { st.tiltWait = { T, t: 0 }; return; } st.tiltWait = null; st.tilt = T; },   // the last steps still dying away: wait
    get tilting() { return !!(st.tilt || st.tiltWait); },   // [tilt-limit]
    setWag(level) { st.wag = Math.max(0, Math.min(4, level | 0)); },
    reset() { for (const [b, r] of rest) { b.position.copy(r.p); b.quaternion.copy(r.q); } },
    update(dt) {
      dt = Math.min(dt, 1 / 20); st.t += dt; const t = st.t;
      stepPosture(dt);
      for (const g of ['stand', 'walk', 'run', 'sprint']) st.gaitW[g] = approach(st.gaitW[g], st.gait === g ? 1 : 0, dt, g === 'sprint' || st.gait === 'sprint' ? 0.45 : 0.32);
      const sw = st.gaitW.stand + st.gaitW.walk + st.gaitW.run + st.gaitW.sprint; for (const g in st.gaitW) st.gaitW[g] /= sw;
      for (const g of ['walk', 'run', 'sprint']) st.phase[g] = (st.phase[g] + dt * GA[g].freq * Math.sqrt(st.speed) * (1 + 0.03 * nz[2 + (g !== 'walk')](t))) % 1;
      st.velocity = ['walk', 'run', 'sprint'].reduce((v, g) => v + st.gaitW[g] * GA[g].stride * st.speed * GA[g].freq * Math.sqrt(st.speed), 0);
      const o = pack();
      if (st.event && !moving()) { st.event.t += dt; if (st.event.t >= st.event.dur) st.event = null; }
      const still = st.event?.type === 'sniffGround' ? sniffGroundPack(t) : st.event?.type === 'stretch' ? stretchPack(t) : st.pee ? peePack(t) : st.doze > 0 ? dozePack(st.doze, t) : st.curl > 0 ? curlPack(st.curl, t) : (st.sit > 0 || st.lie > 0) ? posturePack(st.sit, st.lie, t) : standPack(t);
      if (st.curl > 0) sleepLayer(still, dt, t);
      if (st.doze > 0) { const a = smooth((st.doze - 0.6) / 0.4), br = Math.sin(t * 1.45) * a; still.s2[0] += br * 0.016; still.ch[0] -= br * 0.01; still.s1[0] += br * 0.006; }   // slow, regular breathing
      addPack(o, still, st.gaitW.stand); addPack(o, walkPack(t), st.gaitW.walk); addPack(o, runPack(t), st.gaitW.run); addPack(o, sprintPack(t), st.gaitW.sprint);
      { const wSit = st.sit * (1 - st.lie), wLie = Math.max(st.lie, st.doze), bow = st.lieMode === 'bow', C = contact;
        if (!bow) { const w = Math.max(wSit, wLie);
          if (w > 0.02) { armature.updateMatrixWorld(true); C.mInv.copy(armature.matrixWorld).invert(); const lowOf = (list) => { let lo = Infinity; for (const i of list) { skinned.getVertexPosition(i, C.v); C.v.applyMatrix4(skinned.matrixWorld).applyMatrix4(C.mInv); if (C.v.y < lo) lo = C.v.y; } return lo; };
            const rl = lowOf(REG.rump), eR = rl - (ground + C.clear), g = smooth(Math.min(1, w * 1.4));
            st.pitchCorr = Math.max(-0.7, Math.min(0.25, (st.pitchCorr || 0) - eR / LEVER * Math.min(1, dt * (eR < 0 ? 10 : 3)) * g)); st.rumpLow = +(rl - ground).toFixed(3);
            if (wLie > 0.02) { const cl = lowOf(REG.chest), eC = cl - (ground + C.clear); st.contactCorr = Math.max(-C.maxC, Math.min(C.maxC, (st.contactCorr || 0) - eC * Math.min(1, dt * (eC < 0 ? 12 : 3)) * smooth(Math.min(1, wLie * 1.4)))); st.chestLow = +(cl - ground).toFixed(3); }
            else st.contactCorr = (st.contactCorr || 0) * Math.max(0, 1 - dt * 4); }
          else { st.pitchCorr = (st.pitchCorr || 0) * Math.max(0, 1 - dt * 4); st.contactCorr = (st.contactCorr || 0) * Math.max(0, 1 - dt * 4); } }
        else st.pitchCorr = (st.pitchCorr || 0) * Math.max(0, 1 - dt * 4); }
      { const wSit = st.sit * (1 - st.lie), wLie = Math.max(st.lie, st.doze), w = st.lieMode === 'bow' ? Math.max(wSit, wLie) : 0, C = contact;
        if (w > 0.02) { armature.updateMatrixWorld(true); C.mInv.copy(armature.matrixWorld).invert(); let lo = Infinity; const set = wLie > wSit ? C.all : C.rump;
          for (const i of set) { skinned.getVertexPosition(i, C.v); C.v.applyMatrix4(skinned.matrixWorld).applyMatrix4(C.mInv); if (C.v.y < lo) lo = C.v.y; }
          const err = lo - (ground + C.clear + (st.lieMode === 'bow' && wLie > wSit ? (BP.bowClear || 0) * (R.hips.y - ground) : 0)); st.contactCorr = Math.max(-C.maxC, Math.min(C.maxC, (st.contactCorr || 0) - err * Math.min(1, dt * (err < 0 ? 14 : 2.5)) * smooth(Math.min(1, w * 1.4)))); st.contactLow = +(lo - ground).toFixed(3); }
        else st.contactCorr = (st.contactCorr || 0) * Math.max(0, 1 - dt * 4); }
      api.reset();
      B.hips.position.add(new THREE.Vector3(...o.hp)); B.hips.position.y += st.contactCorr || 0; const hipsPre = B.hips.position.clone();
      rot(B.hips, o.hr); if (Math.abs(st.pitchCorr || 0) > 1e-5) { const qh = B.hips.quaternion.clone(), cRel = R.chest.clone().sub(R.hips), cP = hipsPre.clone().add(cRel.clone().applyQuaternion(qh)), qx = new THREE.Quaternion().setFromAxisAngle(X, st.pitchCorr); B.hips.quaternion.premultiply(qx); B.hips.position.copy(cP.sub(cRel.applyQuaternion(B.hips.quaternion))); }   /* run 5: pitch about the chest (rump contact) */ rot(B.spine1, o.s1); rot(B.spine2, o.s2); rot(B.chest, o.ch); rot(B.neck, o.nk); rot(B.head, o.hd);
      if (slideV || BP.sitNeckSlide) B.neck.position.copy(neckRest);   // the neck joint at rest unless sleeping (dozeHead slides it)
      // round 13 (jindo): in the sit the trunk pitches up ~40 deg and the neck base (fixed on the chest) tipped BACK behind
      // the shoulders ("the head is pushed back, not joined to the body"): the neck joint slides forward on the chest
      if (BP.sitNeckSlide) { const w = smooth(Math.min(1, st.sit)) * (1 - smooth(Math.min(1, Math.max(st.lie, st.doze)))); if (w > 1e-3) { B.chest.updateMatrixWorld(true); const qc = armQinv.clone().multiply(B.chest.getWorldQuaternion(new THREE.Quaternion())).invert(); B.neck.position.addScaledVector(new THREE.Vector3(...BP.sitNeckSlide).applyQuaternion(qc), w * Lb); } }   // given in MODEL space (the chest is pitched up)
      if (st.doze > 0) {   // lower the head: neck 60 % / head 40 % of a pitch solved once so the chin just rests on the ground
        armature.updateMatrixWorld(true); armQinv.copy(armature.getWorldQuaternion(new THREE.Quaternion())).invert(); armMinv.copy(armature.matrixWorld).invert();
        const r = reach(dozeHead, ground + (DZ.chin ? 0.002 : P.chinRest), DZ.pMax * (st.dozeLower ?? 0), DZ.chin ? REG.chinS : undefined); st.chinPitch = r.p; st.chinHeight = +(r.low - ground).toFixed(3);
        dozeHead(r.p);
      }
      if (st.event?.type === 'sniffGround' && st.sniffLower > 0) {   // nose down to just above the ground, then searching
        armature.updateMatrixWorld(true); armQinv.copy(armature.getWorldQuaternion(new THREE.Quaternion())).invert(); armMinv.copy(armature.matrixWorld).invert();
        const r = reach(sniffHead, ground + P.sniffGroundClear, 1.45 * (BP.neckReach ?? 1) * st.sniffLower); st.noseHeight = +(r.low - ground).toFixed(3); sniffHead(r.p);
        const sc = st.sniffLower, W8 = (st.sniffWalk ||= { yaw: 0, yawT: 0, hold: 0, reach: 0, reachT: 0 }); W8.hold -= dt;
        if (W8.hold <= 0) { const u = Math.random(); W8.yawT = (Math.random() * 2 - 1) * (0.12 + 0.28 * Math.random()); W8.reachT = (Math.random() - 0.3) * 0.12; W8.hold = u < 0.25 ? 1.4 + Math.random() * 1.6 : 0.5 + Math.random() * 0.9; }   // a new spot: side, a bit nearer / further, how long
        W8.yaw += (W8.yawT - W8.yaw) * Math.min(1, dt * 3.2); W8.reach += (W8.reachT - W8.reach) * Math.min(1, dt * 2.5);
        rot(B.neck, [W8.reach * sc, (0.8 * W8.yaw + 0.05 * nz[6](t)) * sc, 0], 'mul'); rot(B.chest, [0, 0.25 * W8.yaw * sc, 0], 'mul');
        rot(B.head, [-0.03 * sc * sniffPulse(t), 0.1 * sc * Math.sin(t * 1.7 + 0.5), 0], 'mul'); }
      if (st.sniff) { const S = st.sniff; S.t += dt; const e = seg(S.t, 0, 0.5) * (1 - seg(S.t, S.dur - 0.5, S.dur)), k = S.k * e;
        rot(B.neck, [-0.12 * k, 0.25 * k * (0.6 * Math.sin(t * 0.8) + 0.4 * nz[7](t * 1.3)), 0], 'mul');      // head up and scanning
        rot(B.head, [-0.06 * k - 0.035 * k * sniffPulse(t), 0.08 * k * nz[8](t * 2), 0], 'mul');             // nose-led quick sniffs
        if (S.t >= S.dur) st.sniff = null; }
      const tv = tiltValue(dt); st.tiltV = tv;
      if (tv) { rot(B.head, [-0.05 * Math.abs(tv), 0.18 * tv, tv], 'mul'); rot(B.neck, [0, 0.04 * tv, 0.08 * tv], 'mul'); }
      const W = WAG_LEVELS[st.wag], wp = st.wagP;
      wp.freq = approach(wp.freq, W.freq, dt, 0.5); wp.rump = approach(wp.rump, W.rump, dt, 0.4); for (let i = 0; i < 4; i++) wp.amp[i] = approach(wp.amp[i], W.amp[i], dt, 0.45);
      st.wagPhase += dt * wp.freq * (1 + 0.05 * nz[4](t * 0.7)) * 2 * Math.PI;
      const ampK = (1 + 0.12 * nz[5](t * 0.5)) * WAG_SCALE;
      const quiet = 1 - 0.85 * smooth(Math.max(st.curl, st.doze) * 1.5);                    // asleep: no wagging
      rot(B.tail0, o.tl);
      for (let i = 0; i < 4; i++) { if (i) rot(B['tail' + i], [0, 0, 0]); B['tail' + i].quaternion.multiply(tmpQ.setFromAxisAngle(tailAxis[i], Math.sin(st.wagPhase - i * 0.55) * wp.amp[i] * ampK * quiet)); }
      // round 6 (jindo, user): asleep the curled tail lets go and hangs down limp behind the rump (like a dachshund's)
      if (BP.sleepTail && st.doze > 0) { const c = smooth(Math.min(1, st.doze * 1.3)), T = BP.sleepTail; ['tail0', 'tail1', 'tail2', 'tail3'].forEach((n, i) => { const r = Array.isArray(T[i]) ? T[i] : [T[i], 0, 0]; if (B[n]) rot(B[n], [r[0] * c, r[1] * c, r[2] * c], 'mul'); }); }   // per bone [pitch, yaw, roll] (or a pitch)
      if (st.curl > 0.3) { const c = smooth((st.curl - 0.3) / 0.7); rot(B.tail1, [-0.8 * c, -P.curlSide * 0.45 * c, 0], 'mul'); rot(B.tail2, [-0.6 * c, -P.curlSide * 0.4 * c, 0], 'mul'); rot(B.tail3, [-0.4 * c, -P.curlSide * 0.3 * c, 0], 'mul'); }   // the curl of the plume opens so the tail lies flat along the body
      if (st.twitch?.part === 'tail') rot(B.tail3, [0, st.twitch.v * 0.25, 0], 'mul');
      if (wp.rump > 1e-4) { const h = -Math.sin(st.wagPhase - 0.35) * wp.rump; rot(B.hips, [0, h, h * 0.6], 'mul'); rot(B.spine1, [0, -h * 0.7, -h * 0.4], 'mul'); rot(B.spine2, [0, -h * 0.3, -h * 0.2], 'mul'); }
      armature.updateMatrixWorld(true); armQinv.copy(armature.getWorldQuaternion(new THREE.Quaternion())).invert(); armMinv.copy(armature.matrixWorld).invert();
      st.clamped = 0; st.short = 0;
      for (const k of LEGS) { const L = legs[k], f = o.feet[k]; let toeT = L.toe.clone().add(new THREE.Vector3(f.x, f.y, f.z));
        if (api.footShift?.[k]) toeT.add(api.footShift[k]);   // [turn-step] opt-in (2026-12-13): a caller's model-space offset per paw (interaction/turn.js steps the paws while turning on the spot); null = unchanged
        { const wS = L.front && st.lieMode !== 'bow' ? Math.max(st.sit, st.lie, st.doze) : 0;
          if (wS > 0.01 && BP.straightFore !== false) { const Hh = modelPos(L.bu, new THREE.Vector3()), reachL = BP.foreSitRest ? L.ankle.distanceTo(L.hip) * BP.foreSitRest : 0.985 * (L.L1 + L.L2), ah = L.ankle.y - ground;   // foreSitRest (jindo round 11): the elbow keeps its standing bend (a straightened elbow folded the skin behind it out)
            const dy = Hh.y - (ground + ah), dz = Math.sqrt(Math.max(0, reachL * reachL - dy * dy)), lieW = smooth(Math.min(1, Math.max(st.lie, st.doze)));
            const fz = Hh.z + dz * ((BP.sitForeZ ?? 0.15) * (1 - lieW) + lieW) - L.toeToAnkle.z, k = smooth(Math.min(1, wS));   // sit: nearly under the shoulder; lie: forward along the floor
            toeT.lerp(new THREE.Vector3(toeT.x, ground, fz), k); f.pitch *= 1 - k; } }
        // breed-experiment (jindo, round 3): FORE legs stretched out in the lie / sleep (user: "do not bend the fore paws,
        // stretch them; pads need not face the floor"). Sphinx: the upper arm goes down from the shoulder to the elbow on
        // the floor, the forearm lies flat forward, the paw continues the forearm (no wrist bend; bp set straight below).
        // breed-experiment: SHOULDER BLADE (add-scapula.mjs, user drawing). Gait: the blade follows the upper leg's swing a
        // little (previous frame, SC.swing); lie / sleep: it turns so the point of the shoulder comes forward (SC.lie rad).
        if (L.bs && BP.scap) { const SC = { swing: 0.3, lie: -0.25, ...(BP.scap || {}) }, wl = st.lieMode === 'bow' ? 0 : BP.foreLie?.sleepOnly ? smooth(Math.min(1, st.doze)) : smooth(Math.min(1, Math.max(st.lie, st.doze)));
          const ws = smooth(Math.min(1, st.sit)) * (1 - wl), a = (L.swingPrev || 0) * SC.swing * (1 - wl) * (1 - ws) + SC.lie * wl;   // round 12: no blade swing in the sit (it pulled the neck / chest join)
          L.bs.quaternion.copy(rest.get(L.bs).q).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), a));
          // round 6 (user photo: the elbow on the floor right under the shoulder): the blade SLIDES down the chest wall in the
          // lie (a dog's shoulder blade is not bolted to the ribs) so the upper arm can reach the floor from the shoulder
          const fk = SC.refFore ? L.hip.distanceTo(L.ankle) / SC.refFore : 1; L.bs.position.copy(rest.get(L.bs).p).add(new THREE.Vector3(0, (SC.lieDrop || 0) * wl * fk, (SC.lieFwd || 0) * wl * fk)); }   // refFore: values tuned on a fore leg this long (shoulder -> wrist)
        let foreOut = 0;
        // round 10 (user): sit -> lie: each fore paw first takes ONE STEP forward (lifted, placed, like the hind feet in the
        // sit), then the legs stretch out. FL.step = [start FL, start FR, step length x Lb, lift x Lb]; the paw's sit
        // position is remembered while sitting (L.sitToe)
        let stepW = 0, stepPos = null;
        if (L.front && BP.foreLie?.step && !BP.foreLie.sleepOnly && st.lieMode !== 'bow' && st.doze <= 0) { const [aL, aR, len, lift] = BP.foreLie.step, a = k === 'FL' ? aL : aR;
          if (st.lie < 0.01) L.sitToe = toeT.clone(); else if (L.sitToe && st.lie < 1) { const t = seg(st.lie, a, a + 0.2);
            stepPos = L.sitToe.clone().add(new THREE.Vector3(0, lift * Lb * bump(st.lie, a, a + 0.2), len * Lb * smooth(t))); stepW = 1 - smooth(seg(st.lie, a + 0.24, 1)); } }
        if (L.front && BP.foreLie && st.lieMode !== 'bow') { const FL = BP.foreLie; foreOut = FL.sleepOnly ? smooth(Math.min(1, st.doze)) : smooth(Math.min(1, Math.max(seg(st.lie, 0.3, 1), st.doze)));   // sleepOnly (pose test): the stretched fore legs only asleep, the lie keeps the breed's own
          if (stepPos) { const [aL, aR] = FL.step, a = k === 'FL' ? aL : aR; foreOut = smooth(Math.min(1, seg(st.lie, a + 0.24, 1))); toeT.copy(stepPos); }
          if (foreOut > 0.01) { const Hh = modelPos(L.bu, new THREE.Vector3()), r = FL.lift * Lb, h = Hh.y - (ground + r);
            let ez = Hh.z - FL.elbowBack * Math.sqrt(Math.max(0, L.L1 * L.L1 - h * h)), wz = ez + FL.reach * L.L2, wy = ground + r, fore = new THREE.Vector3(0, 0, 1);   // elbow below / behind the shoulder, the wrist straight in front of it
            if (FL.elbowAng != null) {   // user drawing (round 5): the elbow tucked BACK beside the chest (upper arm FL.elbowAng rad behind the vertical), the forearm down-forward to the floor
              // round 6 (user photo): FL.elbowFloor - the elbow ON the floor (a negative elbowAng: in front of the shoulder), the forearm flat forward
              const ey = FL.elbowFloor ? ground + (FL.elbowLift ?? FL.lift) * Lb : Math.max(ground + r, Hh.y - L.L1 * Math.cos(FL.elbowAng)); ez = Hh.z - Math.sign(FL.elbowAng || 1) * Math.sqrt(Math.max(0, L.L1 * L.L1 - (Hh.y - ey) ** 2));
              if (k === 'FL') st.foreLieDiag = { shoulderH: +(Hh.y - ground).toFixed(3), L1: +L.L1.toFixed(3), elbowY: +(ey - ground).toFixed(3), elbowDz: +(ez - Hh.z).toFixed(3) };
              const dyF = Math.min(0.95 * L.L2, ey - wy); wz = ez + Math.sqrt(L.L2 * L.L2 - dyF * dyF) * FL.reach; fore.set(0, -dyF, wz - ez).normalize(); }
            const restL = L.ankle.clone().sub(L.knee).normalize(), flat = new THREE.Vector3(0, 0, 1).lerp(fore, FL.pawFollow ?? 1).normalize();
            const pit = Math.atan2(flat.z, flat.y) - Math.atan2(restL.z, restL.y);      // the paw turned like the forearm (pawFollow < 1: closer to flat along the floor)
            const wrist = new THREE.Vector3(L.toe.x + L.side * (FL.out || 0) * Lb, wy, wz + (st.doze > 0 && !FL.sameInSleep ? P.dozeForeExtra * 0.3 * smooth(st.doze) : 0));
            const toe = wrist.clone().sub(L.toeToAnkle.clone().applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(pit, 0, 0))));
            toeT.lerp(toe, foreOut); f.pitch = f.pitch * (1 - foreOut) + pit * foreOut; } }
        // breed-experiment (jindo): HIND legs in still poses. With a long hind leg and the hip low, the 'knee forward' rest
        // pole projected on the hip->ankle line pointed UP: the thigh folded up over the rump ('the rump breaks, the thigh
        // disappears'). Lie / sleep: the ankle comes to the floor beside the hip and the knee folds FORWARD, out and down
        // along the belly (a sphinx lie); play bow: the hind legs stay standing.
        if (!L.front && BP.hindStill) { const HS = BP.hindStill; L.pole0 ||= L.pole.clone(); L.pole.copy(L.pole0);
          // the jindo rig has a real HOCK (paw bone = metatarsus + foot): in the lie and the sit the hock rests on the floor
          // behind the hip and the metatarsus lies forward along it (pitch), the stifle folds forward / out beside the belly
          const bow = st.lieMode === 'bow', wL = bow ? 0 : smooth(Math.min(1, Math.max(st.lie, st.doze))), wS = bow ? 0 : smooth(Math.min(1, st.sit)) * (1 - wL);
          const wB = bow ? smooth(Math.min(1, st.lie)) * (HS.bowStand ?? 0) : 0, w = Math.max(wL, wS);
          if (w > 0.01) { const Hh = modelPos(L.bu, new THREE.Vector3()), back = (wL * HS.lieBack + wS * HS.sitBack) / w, pit = (wL * HS.liePitch + wS * HS.sitPitch) / w, out = (wL * HS.lieOut + wS * HS.sitOut) / w;
            const hock = new THREE.Vector3(Hh.x + L.side * out * Lb, ground + HS.hockLift * Lb, Hh.z - back * Lb), qP = new THREE.Quaternion().setFromEuler(new THREE.Euler(pit, 0, 0));
            const toe = hock.clone().sub(L.toeToAnkle.clone().applyQuaternion(qP));
            toeT.lerp(toe, w); f.pitch = f.pitch * (1 - w) + pit * w;
            const pq = modelQuat(L.bu.parent, new THREE.Quaternion()).invert();   // the pole is given in MODEL space (the pelvis is pitched in the sit)
            const P0 = HS.liePole.map((x, i) => (wL * x + wS * HS.sitPole[i]) / w);
            L.pole.lerp(new THREE.Vector3(L.side * P0[0], P0[1], P0[2]).normalize().applyQuaternion(pq), w).normalize(); }
          if (wB > 0.01) { toeT.lerp(new THREE.Vector3(L.toe.x, ground, L.toe.z), wB); f.pitch *= 1 - wB; } }
        if (f.carry > 1e-3) {   // carried by the parent bone (rest offset from the parent joint, moved with it), kept above the ground
          const par = L.bu.parent, pm = new THREE.Matrix4().multiplyMatrices(armMinv, par.matrixWorld), pRest = R[par.name];
          const carried = L.toe.clone().sub(pRest).add(new THREE.Vector3(f.cx, f.cy, f.cz)).applyMatrix4(pm); carried.y = Math.max(carried.y, ground + 0.01 + f.y);
          toeT = toeT.lerp(carried, Math.min(1, f.carry)); }
        if (st.twitch?.part === k) toeT.y += 0.025 * st.twitch.v;
        let r = solveLeg(L, toeT, f.pitch);
        if (r.short > 0.004 && RPL && (L.front ? RPL.fore : RPL.hind) && (st.velocity || 0) < 0.05) { const Hh = modelPos(L.bu, new THREE.Vector3()), dy = toeT.y - Hh.y, Lm = (L.L1 + L.L2 + L.toeToAnkle.length()) * 0.96;
          const hz = Math.sqrt(Math.max(0, Lm * Lm - dy * dy)), dx = toeT.x - Hh.x, dz = toeT.z - Hh.z, dh = Math.hypot(dx, dz); if (dh > hz) { toeT.x = Hh.x + dx * hz / dh; toeT.z = Hh.z + dz * hz / dh; r = solveLeg(L, toeT, f.pitch); st.replanted = (st.replanted || 0) + 1; } }
        { const sE = st.event?.type === 'stretch' ? Math.min(1, st.event.t * 2) * (1 - seg(st.event.t, st.event.dur - 0.6, st.event.dur)) : 0;
          const bowF = L.front && st.lieMode === 'bow' && BP.bowPads ? st.lie : 0;   // breed-experiment: play bow fore pads toward the floor (run 5 left them facing forward)
          const wPad = (L.front ? Math.max(st.lieMode === 'bow' ? bowF : Math.max(st.lie, st.doze), sE) : Math.max(st.sit, st.lie)) * (1 - foreOut);   // stretched fore legs: no pad turn (straight wrist)
          if (wPad > 0.01 && REG.padN[k]) { for (let it = 0; it < 3; it++) { padFix(L, k, wPad, bowF > 0.01 ? (BP.bowPadMax ?? 1.2) : 0.35); const lo = padLow(L, k); if (lo >= ground - 0.002 || it === 2) break; toeT.y += ground - lo; r = solveLeg(L, toeT, f.pitch); } } }   /* always ends with the pads turned */
        // breed-experiment: TOE joint (add-toes.mjs). The toes keep level with the floor while the paw is on / near it (the
        // foot rolls over the knuckle instead of tipping as one block); stretched fore legs in the lie: the toes half curl
        // down toward the floor. Limited to TOE.max rad; off in the air.
        if (L.bs) { const q = L.bu.quaternion; L.swingPrev = 2 * Math.atan2(q.x, q.w); }   // the upper leg's swing (for the blade next frame)
        if (L.bt) { const TOE = { flat: 0.85, lie: 0.55, max: 0.9, ...(BP.toe || {}) };
          L.bp.updateMatrixWorld(true); const pq = armQinv.clone().multiply(L.bp.getWorldQuaternion(new THREE.Quaternion()));
          const near = 1 - smooth(Math.min(1, Math.max(0, toeT.y - ground) / (0.08 * Lb)));
          const w = foreOut > 0.01 ? TOE.lie * foreOut + TOE.flat * near * (1 - foreOut) : TOE.flat * near;
          let q = pq.clone().invert();   // local rotation that brings the toes back to their rest (level) orientation
          const ang = 2 * Math.acos(Math.min(1, Math.abs(q.w))); if (ang > TOE.max) q = new THREE.Quaternion().slerp(q, TOE.max / ang);
          L.bt.quaternion.copy(new THREE.Quaternion().slerp(q, Math.max(0, Math.min(1, w)))); }
        if (r.short > 0.004) { st.clamped++; (st.clampLegs ||= {})[k] = Math.max(st.clampLegs[k] || 0, r.short); } st.short = Math.max(st.short, r.short); L.target = toeT; }
      armature.updateMatrixWorld(true);
      eyes(dt);
      return { velocity: st.velocity };
    },
    legs, ground,
  };
  return api;
}
