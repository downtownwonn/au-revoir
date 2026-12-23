import { synthBuffer } from './synth.js';
import { readPreferences } from '../settings/prefs.js';

const manifestUrl = new URL('./sounds.json', import.meta.url);
export const manifest = fetch(manifestUrl).then((response) => response.ok ? response.json() : {}).catch(() => ({}));
const MAX_VOICES = 16;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

export function createMixer(ctx, sounds, random = Math.random) {
  const master = ctx.createGain();
  const lowpass = ctx.createBiquadFilter();
  lowpass.type = 'lowpass';
  lowpass.frequency.value = 3200;
  lowpass.Q.value = Math.SQRT1_2;
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -13;
  limiter.knee.value = 12;
  limiter.ratio.value = 8;
  limiter.attack.value = .004;
  limiter.release.value = .22;
  master.connect(lowpass);
  lowpass.connect(limiter);
  limiter.connect(ctx.destination);
  const buses = {};
  for (const [name, volume] of Object.entries({ effects: .85, ambience: .69, music: .58 })) {
    const bus = ctx.createGain();
    bus.gain.value = volume;
    bus.connect(master);
    buses[name] = bus;
  }
  const active = new Set(), buffers = new Map(), loading = new Map(), last = new Map();
  let volumes = { master: 100, effects: 100, music: 100, ambience: 100 }, ducked = false, insideRoom = false;
  let fx = 0, fz = 0, rightX = 1, rightZ = 0;

  function getBuffer(source) {
    if (buffers.has(source)) return buffers.get(source);
    if (source.startsWith('synth:')) {
      const buffer = synthBuffer(ctx, source.slice(6));
      buffers.set(source, buffer);
      return buffer;
    }
    if (!loading.has(source)) {
      loading.set(source, fetch(new URL('files/' + source, manifestUrl))
        .then((r) => { if (!r.ok) throw new Error('Audio asset unavailable'); return r.arrayBuffer(); })
        .then((bytes) => ctx.decodeAudioData(bytes))
        .then((buffer) => buffers.set(source, buffer)).catch(() => {}));
    }
    return null;
  }

  for (const { source, fallback = [] } of Object.values(sounds)) {
    for (const file of [source, fallback].flat()) if (!file.startsWith('synth:')) getBuffer(file);
  }

  function focus(x, z, rx = 1, rz = 0) { fx = x; fz = z; rightX = rx; rightZ = rz; }

  function stop(voice, at = ctx.currentTime, fade = 0) {
    if (voice.stopping && fade) return;
    voice.stopping = true;
    voice.end = Math.min(voice.end, at + fade);
    if (fade) {
      voice.gain.gain.setTargetAtTime(0, at, fade / 4);
    }
    voice.node.stop(at + fade);
  }

  function play(id, { at = ctx.currentTime, volume = 1, x, z, interval = 0, level = 1 } = {}) {
    const item = sounds[id];
    if (!item || at - (last.get(id) ?? -Infinity) < interval) return null;
    if ([...active].filter((voice) => voice.start <= at && voice.end > at).length >= MAX_VOICES) return null;
    const dx = x - fx, dz = z - fz;
    const distance = x == null ? 0 : Math.hypot(dx, dz);
    const attenuation = 1 / (1 + (distance / 8) ** 2);
    if (attenuation < .065) return null;
    const choices = Array.isArray(item.source) ? item.source : [item.source];
    let buffer = getBuffer(choices[Math.floor(random() * choices.length)]);
    for (const fallback of [item.fallback ?? []].flat()) {
      if (buffer) break;
      buffer = getBuffer(fallback);
    }
    if (!buffer) return null;
    const node = ctx.createBufferSource(), gain = ctx.createGain();
    const { pitch = 0, gain: variation = 0 } = item.variations ?? {};
    node.buffer = buffer;
    node.loop = item.loop;
    node.playbackRate.value = 1 + (random() * 2 - 1) * pitch;
    const strength = volume * item.gain * attenuation * (1 + (random() * 2 - 1) * variation);
    gain.gain.setValueAtTime(item.loop ? 0 : strength, at);
    if (item.loop) gain.gain.setTargetAtTime(strength * level, at, .48);
    node.connect(gain);
    let pan;
    if (x != null && ctx.createStereoPanner) {
      pan = ctx.createStereoPanner();
      pan.pan.value = clamp((dx * rightX + dz * rightZ) / 12, -.72, .72);
      gain.connect(pan);
      pan.connect(buses[item.bus]);
    } else gain.connect(buses[item.bus]);
    const voice = { id, bus: item.bus, node, gain, strength, level, start: at, end: item.loop ? Infinity : at + buffer.duration / node.playbackRate.value };
    active.add(voice);
    node.onended = () => { active.delete(voice); node.disconnect(); gain.disconnect(); pan?.disconnect(); };
    node.start(at);
    last.set(id, at);
    return voice;
  }

  function level(voice, amount) {
    if (voice.level === amount) return;
    voice.level = amount;
    voice.gain.gain.setTargetAtTime(voice.strength * amount, ctx.currentTime, .5);
  }

  function duck(on, inside, at = ctx.currentTime) {
    ducked = on;
    insideRoom = inside;
    buses.music.gain.setTargetAtTime(.58 * volumes.music / 100 * (on ? .35 : inside ? .53 : 1), at, .31);
    buses.ambience.gain.setTargetAtTime(.69 * volumes.ambience / 100 * (on ? .48 : 1), at, .31);
  }

  function setVolumes(next, immediate = false) {
    volumes = next;
    const update = (parameter, gain) => immediate ? parameter.setValueAtTime(gain, ctx.currentTime) : parameter.setTargetAtTime(gain, ctx.currentTime, .055);
    update(master.gain, volumes.master / 100);
    update(buses.effects.gain, .85 * volumes.effects / 100);
    update(buses.music.gain, .58 * volumes.music / 100 * (ducked ? .35 : insideRoom ? .53 : 1));
    update(buses.ambience.gain, .69 * volumes.ambience / 100 * (ducked ? .48 : 1));
  }

  function silence() { for (const voice of active) stop(voice); active.clear(); last.clear(); }
  return { focus, play, stop, level, duck, silence, master, buses, active, setVolumes };
}

const LOCKED = new URLSearchParams(location.search).get('sound') === '0';
let ctx, mixer, entries, indoors = false, map = false;
let outdoors = {};
const overlays = new Set(), beds = new Map();
manifest.then((items) => { entries = items; if (ctx) init(); });

function init() {
  if (entries && !mixer) {
    mixer = createMixer(ctx, entries);
    mixer.setVolumes(readPreferences(), true);
  }
  if (mixer) {
    mixer.duck(overlays.size > 0, indoors);
    updateBeds();
  }
}

export function unlockAudio() {
  if (LOCKED || document.hidden) return;
  try {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    if (!ctx) {
      ctx = new Audio();
      ctx.addEventListener('statechange', init);
    }
    // Resume synchronously inside the gesture, including touchend on iOS.
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    if (!mixer) init();
    else if (ctx.state === 'running') updateBeds();
  } catch {}
  return ctx;
}

function enabled() { return !LOCKED && !document.hidden && ctx?.state === 'running' && mixer; }

export function setSoundVolumes(volumes) { mixer?.setVolumes(volumes); }

export function sound(id, options) {
  if (!enabled()) return null;
  return mixer.play(id, options?.delay ? { ...options, at: ctx.currentTime + options.delay } : options);
}

export function soundFocus(x, z, rx, rz) { mixer?.focus(x, z, rx, rz); }

function updateBeds() {
  if (!enabled()) return;
  // [ob4] (2026-12-14, user) inside the house: the room's own sounds and, when it rains, the rain as heard through the walls
  // (a muffled bed, softer); no water, wind or birds. While the onboarding holds the outdoor sound: nothing at all.
  // [ob5] (2026-12-14, user) the music box plays softly over the title screen and the onboarding (the rest stays held) and
  // goes on into the map: the same 'music' bed, only its level rises
  const desired = outdoorHeld ? { music: EARLY_MUSIC } : indoors ? { room: 1, clock: 1, music: 1, rainIndoor: indoorRain } : map ? { ...outdoors, music: 1 } : early ? { music: EARLY_MUSIC } : {};
  for (const [id, voice] of beds) {
    if ((desired[id] ?? 0) <= .015) { mixer.stop(voice, ctx.currentTime, 1.8); beds.delete(id); }
  }
  for (const [id, level] of Object.entries(desired)) {
    if (level <= .015) continue;
    const voice = beds.get(id);
    if (voice) mixer.level(voice, level);
    else {
      const next = mixer.play(id, { level });
      if (next) beds.set(id, next);
    }
  }
}

// [opening2] (2026-12-13, user) no water, wind, birds or music bed while the onboarding is open (also its "loading" page,
// when the map already runs behind it): welcome.js holds them and lets go as the onboarding fades and the opening starts
let outdoorHeld = false, indoorRain = 0;
// [ob5] the music box before the map: the title screen (earlyMusic) and the onboarding (held), at 60 % of the map's level
const EARLY_MUSIC = .6; let early = false;
export function earlyMusic(on) { early = !!on; updateBeds(); }
export function holdOutdoorSound(on) { outdoorHeld = !!on; updateBeds(); }
export function outdoorSound(levels) { map = true; outdoors = levels; updateBeds(); }
// [ob4] the map tells the house how hard it rains outside (0 = dry); the house hears it muffled and at about half the level
export function indoorWeatherSound(rain = 0) { indoorRain = Math.max(0, rain) * .55; if (indoors) updateBeds(); }
// [ob4] true once sound can be heard (or never will: ?sound=0, no Web Audio): an unfold waits so its cue is heard
export function soundReady() { return LOCKED || !(window.AudioContext || window.webkitAudioContext) || ctx?.state === 'running'; }
// [ob4] water beds (stream / lake / sea) by the distance from the view focus to the water's edge: full within `full` units,
// about half at full + 5, nothing from `zero` (smooth both ways)
export function waterLevel(d, { full = 1.5, half = 5, zero = 25 } = {}) {
  if (!(d < zero)) return 0;
  const near = 1 / (1 + (Math.max(0, d - full) / half) ** 2);
  const u = Math.min(1, Math.max(0, (d - zero * .55) / (zero * .45)));
  return near * (1 - u * u * (3 - 2 * u));
}

export function roomSound(on) {
  indoors = on;
  if (!on) overlays.clear();
  mixer?.duck(overlays.size > 0, indoors);
  updateBeds();
}

export function duckSound(id, on) {
  if (on) overlays.add(id);
  else overlays.delete(id);
  mixer?.duck(overlays.size > 0, indoors);
}

function stopAll() { mixer?.silence(); beds.clear(); }
for (const event of ['pointerdown', 'pointerup', 'touchend', 'keydown', 'click']) {
  addEventListener(event, unlockAudio, { capture: true, passive: true });
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    stopAll();
    ctx?.suspend().catch(() => {});
  } else if (ctx && !LOCKED) ctx.resume().then(init).catch(() => {});
});

// [ob4] probe (tests and the report): every live voice with its gain right now (voice x bus x master)
window.__soundProbe = () => ({
  state: ctx?.state ?? 'none', held: outdoorHeld, indoors, map,
  indoorRain, outdoors: { ...outdoors }, voices: mixer ? [...mixer.active].filter((v) => !v.stopping || v.gain.gain.value > 1e-4).map((v) => ({ id: v.id, bus: v.bus,
    gain: +(v.gain.gain.value * mixer.buses[v.bus].gain.value * mixer.master.gain.value).toFixed(4) })) : [],
});
