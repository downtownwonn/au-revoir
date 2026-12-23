const CACHE = 'au-revoir-weather-cache';
const INTERVAL = 30 * 60 * 1000;
const SEOUL = { latitude: 37.57, longitude: 126.98, source: 'seoul' };
const CLEAR = { kind: 'clear', level: 0 };

export function fromWeatherCode(code) {
  if (code === 0) return CLEAR;
  if ([1, 2, 3, 45, 48].includes(code)) return { kind: 'cloudy', level: code === 1 ? 1 : 2 };
  if ([71, 73, 75, 77, 85, 86].includes(code)) return { kind: 'snow', level: [75, 86].includes(code) ? 3 : code === 73 ? 2 : 1 };
  if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99].includes(code)) {
    return { kind: 'rain', level: [65, 82, 95, 96, 99].includes(code) ? 3 : [55, 57, 63, 67, 81].includes(code) ? 2 : 1 };
  }
  return CLEAR;
}

function loadCachedWeather() {
  try {
    const cached = JSON.parse(localStorage.getItem(CACHE));
    if (cached && Number.isInteger(cached.code) && Number.isFinite(cached.at)) return cached;
  } catch {}
  return null;
}

async function place(requestPermission) {
  if (!navigator.geolocation) return SEOUL;
  if (!requestPermission) {
    try {
      const permission = await navigator.permissions.query({ name: 'geolocation' });
      if (permission.state !== 'granted') return SEOUL;
    } catch { return SEOUL; }
  }
  return new Promise((resolve) => navigator.geolocation.getCurrentPosition(({ coords }) => resolve({
    latitude: Number(coords.latitude.toFixed(2)),
    longitude: Number(coords.longitude.toFixed(2)),
    source: 'device',
  }), () => resolve(SEOUL), { maximumAge: INTERVAL, timeout: 6500 }));
}

export function createRealWeather({ enabled, manual = false, apply, located = () => {} }) {
  let cached = loadCachedWeather(), pending, timer;
  let message = manual ? '시연 또는 URL에서 지정한 날씨를 사용하고 있어요.' : '';
  const events = new EventTarget();
  const announce = (text) => { message = text; events.dispatchEvent(new Event('change')); };
  const label = (entry) => entry.source === 'device' ? '기기 위치 기준' : '위치를 확인하지 못해 서울 기준';
  const useCache = (offline) => {
    apply(cached ? fromWeatherCode(cached.code) : CLEAR);
    announce(cached ? `${label(cached)} · ${offline ? '마지막 날씨를 표시하고 있어요.' : 'Open-Meteo 날씨'}`
      : offline ? '연결이 없어 맑은 날씨로 표시하고 있어요.' : '날씨를 확인하고 있어요.');
  };

  async function refresh(requestPermission = false) {
    if (!enabled || manual) return;
    clearTimeout(timer);
    pending?.abort();
    const controller = new AbortController();
    pending = controller;
    try {
      const location = await place(requestPermission);
      if (controller.signal.aborted) return;
      if (location.source === 'device') located(location.latitude, location.longitude);   // (2026-12-24) sunrise / sunset
      if (!requestPermission && cached?.source === location.source && Date.now() - cached.at < INTERVAL) {
        useCache(false);
        return;
      }
      const url = new URL('https://api.open-meteo.com/v1/forecast');
      url.search = new URLSearchParams({ latitude: location.latitude, longitude: location.longitude, current: 'weather_code' });
      const deadline = setTimeout(() => controller.abort(), 9000);
      try {
        const response = await fetch(url, { signal: controller.signal });
        if (!response.ok) throw new Error('Weather request failed');
        const { current } = await response.json();
        if (!Number.isInteger(current?.weather_code)) throw new Error('Missing weather code');
        if (controller.signal.aborted) return;
        cached = { code: current.weather_code, source: location.source, at: Date.now() };
        try { localStorage.setItem(CACHE, JSON.stringify(cached)); } catch {}
        useCache(false);
      } finally { clearTimeout(deadline); }
    } catch {
      if (pending === controller) useCache(true);
    } finally {
      if (pending === controller) {
        pending = null;
        const delay = cached ? Math.max(1000, INTERVAL - (Date.now() - cached.at)) : INTERVAL;
        timer = setTimeout(refresh, delay === 1000 ? INTERVAL : delay);
      }
    }
  }

  function setEnabled(on) {
    enabled = on;
    if (manual) return;
    clearTimeout(timer);
    const prior = pending;
    pending = null;
    prior?.abort();
    if (on) { useCache(false); refresh(); }
    else { apply(CLEAR); announce('실제 날씨를 따라가지 않아요.'); }
  }

  addEventListener('online', () => { if (enabled && !manual && !pending) refresh(); });
  if (!manual) setEnabled(enabled);
  return { events, setEnabled, useLocation: () => refresh(true), manual, get message() { return message; } };
}
