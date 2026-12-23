// Au revoir - dog-pipeline: BODY-TYPE PRESETS for the generic animator.
// The animator stays one (Animation v1.0 + per-dog scaling). A preset only says how a body TYPE moves differently from
// v1.0's reference dog (Milk) beyond plain size ratios: step frequency limits, spine flex, foot lift by leg length,
// sit / lie / stretch / sniff / pee shapes. A preset is chosen from BODY PROPORTIONS (never from a breed name):
//   legToBody  leg length / body length (profile.animation.bodyProportion)   Milk 0.95, dachshund 0.49
//   belly      belly underside / height (rig.bellyLine.underside)            Milk 0.27, dachshund 0.12
//   heightM    standing height in metres (owner input; may be unknown)
//   muzzle     muzzle length / head size (profile.body)                       short-nosed dogs
//   fluff      fur roughness (log.decisions.furRoughness)                     Milk 0.48 (curly), dachshund 0.23
// Values are multipliers on the dog's already-scaled parameters (1 = no change) or absolute angles (radians).
// STATUS: 'normal' and 'longLow' are implemented and verified (Milk / dachshund); the other three are DESIGNED only
// (their numbers are starting points, not tested) and resolve to 'normal' until a dog of that type is tested.
export const BODY_PRESETS = {
  normal: { label: '일반형', status: 'verified (Milk = Animation v1.0, all values neutral)' },
  longLow: {
    label: '긴 몸통·짧은 다리형', status: 'verified on the dachshund (run 3)',
    // gait: short legs step faster (pendulum rule) but beyond ~1.25 x Milk's rate the legs read as a wind-up toy; keep
    // the rate capped and let the dog be a bit slower. Foot lift / body crouch scale with the LEG, not the body size.
    freqCap: { walk: 1.2, run: 1.15, sprint: 1.1 }, liftByLeg: true,
    // a long back flexes less per joint (the same angle on a long lever lifts / drops the ends a lot) -> belly clearance
    flex: { run: 0.55, sprint: 0.45 },
    sprint: { stride: 0.85, duty: 1.15 },   // shorter, a bit longer contact: no long flying phase on short legs
    // sit: v1.0 pitches the WHOLE body about the chest; a long low body touches the ground after a few degrees and stays
    // flat. A long dog sits by tucking the PELVIS (rounded loin) with the chest kept up over straight fore legs.
    contactWide: true, sitLoin: 0, sitChestUp: 0,          // pelvis extra pitch (rad, rump down); chest raise (x fore leg length; 0: the fore legs are already straight)
    params: { lieForeReach: 0.55, dozeForeExtra: 0.4, stretchForeReach: 0.55, stretchTip: 0.6, sniffBodyTip: 0.45, peeOut: 0.7, peeUp: 0.65, sitHindScale: 0.7 },
    neckReach: 1.6, sniffChest: 0.3, sniffHeadCounter: 0.8,   // ground sniff: longer neck reach, nose leads (run 4); the chest takes less of the rotation (it swings the shoulders back)
    doze: { chest: 0.15, neck: 1.0, head: -0.6, pMax: 2.0, chin: true },   // chin as low as the rig allows with the face forward (the chin stops ~ on the fore paws)   // run 5: sleep with the neck forward, the CHIN region down to the floor
    replant: { fore: true, hind: false },   // still poses: an unreachable fore paw steps toward the shoulder (not lifted)                        // ground sniff: the long muzzle / neck do more of the reach, the chest less
  },
  // ---- BREED presets (dog-breed-experiment, 2026-11-28): the product direction is one pre-built, checked model per
  // breed, so a breed may carry its own movement character. Values are small multipliers on the normal (Milk) base -
  // the breed character must stay subtle; owner PERSONALITY is a separate layer (runtime/personality.js) on top.
  jindo: {
    label: '진돗개 (탄탄·안정)', status: 'breed preset (jindo, 2026-11-28)',
    // steady, compact: a little less spine flex in the run (a firm back), slightly longer stance in the walk, a smaller
    // head tilt; the same step rate as Milk (the body ratio is ~ Milk's)
    walk: { duty: 1.04 }, flex: { run: 0.85, sprint: 0.9 },
    bowPads: true, bowPadMax: 1.2,      // play bow: fore pads on the floor
    // hind legs (jindo rig: anatomical hip / stifle, rig/autorig-dp.mjs --hind-joints): sphinx lie, standing hinds in the bow
    hindStill: { lieBack: 0.05, liePitch: -0.7, lieOut: 0.03, liePole: [0.15, -0.6, 1], sitBack: 0.0, sitPitch: -0.7, sitOut: 0.02, sitPole: [0.4, 0.45, 1], hockLift: 0.012, bowStand: 1 },
    // fore legs in the lie / sleep (round 3): stretched forward, straight wrist (lift = forearm half-thickness / Lb)
    sitChestCounter: 0.3,   // round 14: sit - share of the body pitch the chest bone undoes (throat / chest front)
    sitNeckSlide: [0, -0.03, 0.04],   // round 13: sit - the neck joint slides forward on the chest (x body length) so the neck rises from the front of the chest
    bowClear: 0.15,   // round 12: play bow chest height (x hip height): the rump stays up, hind legs straight (as before the hind skin fix)
    foreLie: { lift: 0.06, elbowBack: 1, reach: 0.97, out: 0, pitch: 0.2, elbowAng: -0.15, elbowFloor: true, elbowLift: 0.03, pawFollow: 1, sameInSleep: true, refFore: 0.743, step: [0.05, 0.2, 0.1, 0.07] },   // round 10: sit -> lie: one fore step (FL, then FR), then stretch   // round 8: the sleep keeps the lie's fore legs
    sleepTail: [[-0.6, 0.3, 1.5], [0, 0.1, 0.25], [0, 0, 0.1], [0, 0, 0]],   // round 9: asleep the curled tail turns gently to one side and comes down a little (the hanging version pulled the rump skin)
    // round 5 (user drawing): sleep with the neck stretched forward-down and the head in line with it (not tucked), the
    // chin on the floor in front of the chest; shoulder blade turned forward in the lie
    doze: { chest: 0.0, neck: 1.2, head: -0.8, pMax: 1.4, chin: true, neckSlide: [0, -0.15, 0.05], slideAt: 0.5, refNeck: 0.374 },
    scap: { swing: 0.3, lie: -0.25, lieDrop: -0.15, lieFwd: 0.03, refFore: 0.743 },
  },
  borderCollie: {
    label: '보더콜리 (민첩·가벼움)', status: 'breed preset (border collie, 2026-11-28)',
    // light and agile: a bit more spine flex in the gallop (a flexible herding dog), slightly shorter stance (lighter
    // feet), a slightly longer sprint stride; the step rate already comes out ~ 1.1 x Milk from the body ratio
    walk: { duty: 0.96 }, run: { duty: 0.97 }, sprint: { stride: 1.05 }, flex: { run: 1.1, sprint: 1.12 },
    bowPads: true, bowPadMax: 1.2,
  },
  // ---- designed, not yet implemented / verified -------------------------------------------------------------------
  smallFluffy: { label: '소형 풍성한 털형', status: 'designed only', resolvesTo: 'normal',
    plan: 'higher step rate allowed (freqCap 1.4), smaller spine flex, wider leg-column radius in the rig (fur volume), no belly-skin detail (hidden by fur), stronger body bob damping' },
  large: { label: '중대형', status: 'designed only', resolvesTo: 'normal',
    plan: 'lower step rate (freqCap 0.85, stride x1.1), slower sit / lie timings (x1.25), heavier settle (less overshoot), deeper chest clearance in lie' },
  shortNeckMuzzle: { label: '짧은 목·주둥이형', status: 'designed only', resolvesTo: 'normal',
    plan: 'sniff / sleep reach with the body not the neck (neckReach 0.7, sniffBodyTip x1.3), chin rest offset from the jaw, smaller tilt range' },
};

// ---- pose test result (2026-11-28, user's choice per breed): the jindo SLEEP structure (fore legs stretched from the
// elbow on the floor, head forward on the floor, tail turned to the side) used only ASLEEP; the lie stays the breed's own.
// milk = normal + sleep; border collie = its preset + sleep. Pomeranian / corgi keep their own (no change).
const JINDO_SLEEP = (extra = {}) => ({ foreLie: { ...BODY_PRESETS.jindo.foreLie, sleepOnly: true }, doze: BODY_PRESETS.jindo.doze, sleepTail: BODY_PRESETS.jindo.sleepTail, scap: { ...BODY_PRESETS.jindo.scap, ...extra } });
export const SLEEP_POSE_FIELDS = ['foreLie', 'doze', 'sleepTail', 'scap'];
BODY_PRESETS.milk = { ...BODY_PRESETS.normal, label: '밀크 (일반 + 진돗개식 엎드려 자기)', status: 'pose test choice (2026-11-28)', ...JINDO_SLEEP({ lieDrop: -0.06 }) };
BODY_PRESETS.milk.doze = { ...BODY_PRESETS.jindo.doze, neckSlide: [0, -0.07, 0.025] };   // milk: half the neck slide - the full one stretched the nape / shoulder fur behind the ear into a flat plate (stretch count 1036 -> 662; original 333)
Object.assign(BODY_PRESETS.borderCollie, JINDO_SLEEP());

// choose by proportions. Returns { name, preset, reason, measured }
export function selectBodyPreset(profile, rig, { override } = {}) {
  const bp = profile?.animation?.bodyProportion?.value || {}, legToBody = bp.legToBody ?? 0.95;
  const belly = rig?.bellyLine?.underside ?? null, heightM = profile?.world?.heightMeters?.value ?? null;
  const measured = { legToBody, belly, heightM };
  // breed-experiment: the character data names its breed preset (profile bodyPreset override) -> used unless the caller overrides
  if (!override) { const pv = profile?.appearance?.bodyPreset?.value ?? profile?.animation?.bodyPreset?.value; if (pv && pv !== 'auto') override = pv; }
  let name = 'normal', reason = 'proportions close to the reference dog';
  if (override && BODY_PRESETS[override]) { name = override; reason = 'override'; }
  else if (legToBody < 0.65 && (belly == null || belly < 0.2)) { name = 'longLow'; reason = `legToBody ${legToBody.toFixed(2)} < 0.65 and belly ${belly?.toFixed?.(2)} < 0.20 H`; }
  else if (heightM != null && heightM > 0.5) { name = 'large'; reason = `height ${heightM} m > 0.5`; }
  let preset = BODY_PRESETS[name];
  if (preset.resolvesTo) { reason += ` -> '${name}' is designed only, using '${preset.resolvesTo}'`; name = preset.resolvesTo; preset = BODY_PRESETS[name]; }
  return { name, preset, reason, measured };
}
