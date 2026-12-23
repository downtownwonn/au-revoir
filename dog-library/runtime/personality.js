// Au revoir - dog-breed-experiment: OWNER PERSONALITY layer (separate from the breed's base movement).
// Layers, applied in this order (each only multiplies the one before; 1 / 0 = no change):
//   1. animator v1.0 (Milk)            : runtime/animator-generic.js
//   2. per-dog body scaling            : character profile (extract-profile.mjs: stride / frequency from the body)
//   3. BREED preset                    : runtime/body-presets.js (jindo / borderCollie): how the breed moves
//   4. PERSONALITY (this file)         : how THIS dog behaves (owner text / photos -> traits), never the body mechanics
// Traits are -1 .. +1 (0 = the breed's default). They change rhythm, amplitude and the CHOICE of actions (for the
// behaviour system), not joints, contacts or the rig: a personality can never break ground contact or pad direction.
// STATUS: interface + mapping only (no behaviour system yet); the lab can try it with ?persona={"energy":0.5,...}
export const TRAITS = {
  energy: 'calm (-1) .. lively (+1): breathing rate, idle fidget, gait choice (walk vs run), wag level at rest',
  sociability: 'reserved .. friendly: wag level when greeted, playBow frequency, tilt frequency',
  curiosity: 'indifferent .. curious: sniff / sniffGround frequency and duration, head tilt amount',
  confidence: 'timid .. bold: tail carriage height (low tail = shy), crouch while walking',
};
const k = (x, lo, hi) => 1 + (x >= 0 ? x * (hi - 1) : -x * (lo - 1));   // trait -1..1 -> multiplier lo..1..hi
// -> animator options (only parameters that are safe to scale) + behaviour weights for a future behaviour system
export function personalityToAnimOpts(traits = {}) {
  const t = { energy: 0, sociability: 0, curiosity: 0, confidence: 0, ...traits };
  return {
    paramScale: { breath: k(t.energy, 0.85, 1.2), tiltAmount: k(t.curiosity, 0.8, 1.2) },
    behaviour: { restWag: Math.round(1 + 1.5 * Math.max(0, t.energy + t.sociability) / 2), greetWag: t.sociability > 0.3 ? 4 : 3,
      playBowRate: k(t.sociability, 0.3, 2), sniffRate: k(t.curiosity, 0.4, 2), runChance: k(t.energy, 0.3, 2), tailCarry: k(t.confidence, 0.6, 1.1) },
  };
}
