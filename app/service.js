export function developerMode(query) {
  const value = query.get('dev');
  try {
    if (value === '1' || value === '0') sessionStorage.setItem('au-revoir-dev', value);
    return sessionStorage.getItem('au-revoir-dev') === '1';
  } catch {
    return value === '1';
  }
}

// (2026-12-24, owner: "겨울이라 이미 해가 졌는데 앱에서는 아직 해가 지고 있다") the real sunrise and sunset of the day, not fixed
// hours. Place: the one used for the weather when allowed (kept in memory only), else Seoul; on a phone set to another time
// zone, the middle of that zone.
let sunPlace = null;
export function setSunPlace(latitude, longitude) { sunPlace = { latitude, longitude }; }
export function sunTimes(now = new Date(), place = sunPlace) {
  const offset = -now.getTimezoneOffset() / 60, { latitude, longitude } = place ?? { latitude: 37.57, longitude: offset === 9 ? 126.98 : offset * 15 };
  const noon = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12), rad = Math.PI / 180;
  const n = Math.round(+noon / 864e5 + 2440587.5 - 2451545 + 0.0008), J = n - longitude / 360;   // NOAA's short formula: within 1-2 minutes
  const M = (357.5291 + 0.98560028 * J) % 360, C = 1.9148 * Math.sin(M * rad) + 0.02 * Math.sin(2 * M * rad) + 0.0003 * Math.sin(3 * M * rad), L = (M + C + 282.9372) % 360;
  const transit = 2451545 + J + 0.0053 * Math.sin(M * rad) - 0.0069 * Math.sin(2 * L * rad), sinD = Math.sin(L * rad) * Math.sin(23.4397 * rad);
  const cosH = (Math.sin(-0.833 * rad) - Math.sin(latitude * rad) * sinD) / (Math.cos(latitude * rad) * Math.cos(Math.asin(sinD)));
  const half = Math.acos(Math.max(-1, Math.min(1, cosH))) / rad / 360, at = (j) => (j - 2440587.5) * 864e5;
  return { rise: at(transit - half), set: at(transit + half) };
}

export function calendar(now = new Date()) {
  const month = now.getMonth();
  const { rise, set } = sunTimes(now), t = +now, MIN = 60000;
  return {
    season: ['winter', 'spring', 'summer', 'autumn'][Math.floor(((month + 1) % 12) / 3)],
    time: t < rise - 40 * MIN || t >= set + 20 * MIN ? 'night' : t < rise + 45 * MIN ? 'dawn' : t < set - 45 * MIN ? 'day' : 'dusk',
  };
}

export function followCalendar(update) {
  let timer;
  function tick() {
    clearTimeout(timer);
    const now = new Date();
    if (!window.__timelapse?.active) update(calendar(now));   // [timelapse] the presentation time-lapse drives season / time / weather while it runs (app/timelapse.js)
    timer = setTimeout(tick, 60000 - now.getSeconds() * 1000 - now.getMilliseconds());
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
  tick();
}

export function mountFrameHud(parent) {
  const output = document.createElement('output');
  output.className = 'frame-hud';
  parent.append(output);
  let since = performance.now(), frames = 0;
  function frame(now) {
    frames++;
    if (now - since >= 1000) {
      output.textContent = `${Math.round(frames * 1000 / (now - since))} fps`;
      frames = 0;
      since = now;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

// ---- [ob3] gentle changes in the service (2026-12-13, user: "시간·계절·날씨가 어떻게 바뀌나") -------------------------------------
// Before: the time of day blended in 1.2 s (world/lighting.js default), the weather switched at once (all drops, the wet
// ground and the overcast sky in ~1.5 s), the season repainted the whole map at once, in view, at midnight.
// Now (service only; the demo / developer switches stay fast):
//   * time of day: blends over TIME_BLEND seconds (lighting.set(time, { duration }), approved world/lighting.js option);
//   * weather: starts light and builds up (level 1 -> 2 -> 3, ~20 s a step) while the sky clouds over in ~45 s; it eases
//     off the same way (steps down, the sky clears in ~30 s); cloudy days only grey the sky, over ~45 s;
//   * season: changed while nobody looks (tab hidden, or inside the house); if the map stays in view for 20 min, under a
//     slow paper-coloured veil (1.6 s in, 2.2 s out).
export const TIME_BLEND = 150;
const ramp = (from, to, sec) => ({ from, to, sec, t: 0 });

export function createGentleWeather({ H, weather, lighting }) {
  const S = { kind: 'clear', level: 0, cloudy: 0, target: null, stepT: 0, sky: null, skyNow: 0 };   // skyNow = the overcast we last asked for (lighting.setWeather replaces its state object, so its `now` can't be read back)
  const api = { started: false };
  function skyTo(kind, to, sec) { S.sky = { kind, ...ramp(S.skyNow, to, sec) }; }
  /** kind 'clear' | 'cloudy' | 'rain' | 'snow', level 1..3; instant = at load (no fade) */
  function apply({ kind, level }, { instant = false } = {}) {
    const falling = kind === 'cloudy' ? 'clear' : kind, lv = falling === 'clear' ? 0 : Math.max(1, Math.min(3, level || 1));
    const cloudy = kind === 'cloudy' ? (level === 1 ? 0.10 : 0.22) : 0;
    if (instant) {
      weather.set(falling, lv || 2); S.kind = falling; S.level = lv; S.skyNow = falling === 'clear' ? 0 : lighting.state.weather.overcast;
      if (cloudy) { lighting.setWeather('rain', cloudy, { instant: true }); S.skyNow = cloudy; } else if (falling === 'clear') lighting.setWeather('clear', 0, { instant: true });
      S.target = null; S.sky = null; S.cloudy = cloudy; return;
    }
    S.target = { kind: falling, level: lv, cloudy }; S.stepT = 0;
  }
  H.onStep((t, dt) => {
    // the sky: our own slow ramp on top of the weather's 1.5 s ease
    if (S.sky) { const r = S.sky; r.t += dt; const u = Math.min(1, r.t / r.sec), e = u * u * (3 - 2 * u);
      S.skyNow = r.from + (r.to - r.from) * e; lighting.setWeather(r.to === 0 && u >= 1 ? 'clear' : r.kind, S.skyNow); if (u >= 1) S.sky = null; }
    const T = S.target; if (!T || (S.stepT -= dt) > 0) return;
    if (S.kind !== 'clear' && (T.kind !== S.kind || T.level < S.level)) {   // easing off (or changing kind: off first)
      if (S.level > 1) { S.level--; weather.set(S.kind, S.level); const to = lighting.state.weather.overcast; lighting.setWeather(S.kind, S.skyNow); skyTo(S.kind, to, 18); S.stepT = 15; return; }
      const k = S.kind; weather.set('clear'); S.kind = 'clear'; S.level = 0;
      lighting.setWeather(k, S.skyNow); skyTo(k, T.cloudy || 0, 30); S.stepT = T.kind === 'clear' ? 0 : 32; if (T.kind === 'clear') S.target = null; return;
    }
    if (T.kind === 'clear') {   // clear / cloudy: only the sky
      skyTo('rain', T.cloudy, 45); S.cloudy = T.cloudy; S.target = null; return; }
    if (S.level < T.level) {   // building up: light first
      S.kind = T.kind; S.level++;
      weather.set(S.kind, S.level); const to = lighting.state.weather.overcast; lighting.setWeather(S.kind, S.skyNow); skyTo(S.kind, to, S.level === 1 ? 45 : 20);
      S.stepT = 20; if (S.level >= T.level) S.target = null; return; }
    S.target = null;
  });
  return Object.assign(api, { apply, state: S });
}

export function gentleSeason({ setSeason, getSeason, parent = document.body, inHouse = () => document.documentElement.classList.contains('in-house') }) {
  let pending = null, since = 0, timer = null;
  const veil = document.createElement('div');
  veil.style.cssText = 'position:absolute;inset:0;z-index:30;pointer-events:none;background:#f3ecdf;opacity:0;transition:opacity 1.6s ease';
  parent.append(veil);
  const now = () => { if (pending && pending !== getSeason()) setSeason(pending); pending = null; clearInterval(timer); timer = null; };
  function check() {
    if (!pending) return;
    if (document.hidden || inHouse()) { now(); return; }
    if (Date.now() - since > 20 * 60 * 1000) {   // still in view after 20 min: under a slow veil
      const s = pending; pending = null; clearInterval(timer); timer = null;
      veil.style.transition = 'opacity 1.6s ease'; veil.style.opacity = '0.92';
      setTimeout(() => { if (s !== getSeason()) setSeason(s); requestAnimationFrame(() => requestAnimationFrame(() => { veil.style.transition = 'opacity 2.2s ease'; veil.style.opacity = '0'; })); }, 1700);
    }
  }
  document.addEventListener('visibilitychange', check);
  return {
    /** the calendar's season: now when hidden / in the house, else when nobody looks (or under the veil after 20 min) */
    want(season) { if (season === getSeason()) { pending = null; return; }
      if (pending === season) return; pending = season; since = Date.now(); check(); if (pending && !timer) timer = setInterval(check, 2000); },
    get pending() { return pending; },
  };
}
