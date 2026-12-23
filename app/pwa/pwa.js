// Installed app (2026-12-23): registers app/sw.js on the public address and hands it the files this launch loaded before
// the worker was in charge. Off on local servers, where files change all the time (`?sw=1` turns it on for a test).
const LOCAL = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(location.hostname);
if ('serviceWorker' in navigator && (!LOCAL || new URLSearchParams(location.search).get('sw') === '1')) start().catch(() => {});

async function start() {
  const seen = new Set([new URL('../world-geometry.bin.gz', import.meta.url).href]);   // the wider world's water, before its first unlock
  let worker = null, timer = 0;
  const send = () => { timer = 0; if (worker && seen.size) { worker.postMessage({ type: 'keep', urls: [...seen] }); seen.clear(); } };
  new PerformanceObserver((list) => {
    for (const { name } of list.getEntries()) if (name.startsWith('http')) seen.add(name);
    timer ||= setTimeout(send, 3000);
  }).observe({ type: 'resource', buffered: true });
  await navigator.serviceWorker.register(new URL('../sw.js', import.meta.url), { updateViaCache: 'none' });
  const ready = await navigator.serviceWorker.ready;
  // keep out of the first load's way
  await new Promise((resolve) => { const wait = () => window.__ready ? resolve() : setTimeout(wait, 1000); wait(); });
  worker = ready.active; send();
  navigator.serviceWorker.addEventListener('controllerchange', () => { worker = navigator.serviceWorker.controller || worker; });
  // a newer build? at every launch, and when a long-open app comes back
  let asked = 0;
  const check = () => { if (!document.hidden && Date.now() - asked > 6 * 3600e3) { asked = Date.now(); worker.postMessage({ type: 'check' }); } };
  check(); document.addEventListener('visibilitychange', check);
  navigator.storage?.persist?.().catch(() => {});   // ask the browser not to clear the photos and letters when space runs low
}
