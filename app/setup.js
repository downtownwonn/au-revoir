const KEY = 'au-revoir-setup';
let mapGate;

export function holdMapStart() {
  let release;
  mapGate = new Promise((resolve) => { release = resolve; });
  return release;
}

export function waitForSetup() {
  return mapGate;
}

export function readSetup() {
  try { return JSON.parse(localStorage.getItem(KEY)); }
  catch { return null; }
}

export function saveSetup(setup) {
  localStorage.setItem(KEY, JSON.stringify(setup));
}

export function phaseAt(setup, now = Date.now()) {
  if (!setup || !Number.isInteger(setup.months) || setup.months < 3 || setup.months > 9 || !Number.isFinite(setup.startedAt)) return 1;
  const start = new Date(setup.startedAt);
  const end = new Date(start);
  const day = end.getDate();
  end.setDate(1);
  end.setMonth(end.getMonth() + setup.months);
  const lastDay = new Date(end.getFullYear(), end.getMonth() + 1, 0).getDate();
  end.setDate(Math.min(day, lastDay));
  return Math.max(1, Math.min(8, 1 + Math.floor(8 * (now - start) / (end - start))));
}
