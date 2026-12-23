const KEY = 'au-revoir-settings';
export const defaults = { master: 100, music: 100, ambience: 100, effects: 100, quality: 'auto', realWeather: true };
const levels = ['master', 'music', 'ambience', 'effects'];

export function readPreferences() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
  const preferences = { ...defaults };
  for (const key of levels) {
    if (Number.isFinite(saved[key])) preferences[key] = Math.round(Math.max(0, Math.min(100, saved[key])));
  }
  if (['auto', 'medium', 'high'].includes(saved.quality)) preferences.quality = saved.quality;
  if (typeof saved.realWeather === 'boolean') preferences.realWeather = saved.realWeather;
  return preferences;
}

export function savePreference(key, value) {
  localStorage.setItem(KEY, JSON.stringify({ ...readPreferences(), [key]: value }));
}
