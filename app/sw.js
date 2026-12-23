// The installed app's files (2026-12-23). version.json (written by app/pwa/build-pages.py) names the build and the hash of
// every file. One build = one cache, and a launch only ever uses one build: a newer one is fetched beside it (unchanged
// files are copied), every file is checked against its hash, and the next launch switches once all of it is here.
// The app asks for that itself ('check' from app/pwa/pwa.js): the browser's own worker update waits for idle time, which
// never comes while the map is drawn. Only app files are kept here, never the owner's photos or letters.
const PREFIX = 'au-revoir-app-', META = PREFIX + 'meta';
const HOME = self.registration.scope, ROOT = new URL('../', HOME).href, CDN = 'https://cdn.jsdelivr.net/';

const readMeta = async (name) => { const r = await (await caches.open(META)).match(HOME + name); return r ? r.json() : null; };
const writeMeta = async (name, value) => { const c = await caches.open(META); return value ? c.put(HOME + name, new Response(JSON.stringify(value))) : c.delete(HOME + name); };
const pathOf = (url) => (url === HOME ? HOME + 'index.html' : url).slice(ROOT.length).split(/[?#]/)[0];
const cacheable = (url) => url.startsWith(CDN) || (url.startsWith(ROOT) && !url.includes('/api/') && !url.includes('/__') && !url.endsWith('/version.json'));
async function sameAs(build, url, response) {   // is this the file this build was made with?
  if (url.startsWith(CDN)) return true;         // exact versions in the address
  const digest = await crypto.subtle.digest('SHA-256', await response.arrayBuffer());
  return Array.from(new Uint8Array(digest).slice(0, 8), (b) => b.toString(16).padStart(2, '0')).join('') === build.files[pathOf(url)];
}
const load = (url) => fetch(url, { mode: 'cors', credentials: 'omit', cache: url.startsWith(CDN) ? 'default' : 'no-cache' });
const latest = async () => { const r = await fetch(HOME + 'version.json', { cache: 'no-store' }); if (!r.ok) throw new Error('no version.json'); return r.json(); };
async function each(urls, work) {
  const list = [...urls], next = async () => { for (let url; (url = list.pop());) await work(url); };
  await Promise.all(Array.from({ length: 6 }, next));
}

let current;   // the build this launch uses
const build = () => (current ??= readMeta('current').catch(() => null));

async function keep(urls) {
  const now = await build(); if (!now) return;
  const cache = await caches.open(PREFIX + now.build);
  await each(new Set(urls.filter(cacheable)), async (url) => {
    if (await cache.match(url)) return;
    const response = await load(url).catch(() => null);
    if (response?.status === 200 && await sameAs(now, url, response.clone())) await cache.put(url, response);
  });
}
let checking = null;
const check = () => checking ??= (async () => {
  const now = await build(), next = await latest(), ready = await readMeta('next');
  if (!now || next.build === now.build || next.build === ready?.build) return;
  const old = await caches.open(PREFIX + now.build), fresh = await caches.open(PREFIX + next.build);
  await each((await old.keys()).map((request) => request.url), async (url) => {
    const path = pathOf(url), cdn = url.startsWith(CDN);
    if (!cdn && !next.files[path] || await fresh.match(url)) return;   // gone from the new build, or fetched by an earlier try
    if (cdn || next.files[path] === now.files[path]) return fresh.put(url, await old.match(url));
    const response = await load(url);
    if (response.status !== 200 || !await sameAs(next, url, response.clone())) throw new Error('not this build yet: ' + path);
    await fresh.put(url, response);
  });
  await writeMeta('next', next);
})().catch(() => {}).finally(() => { checking = null; });   // offline or half published: again at the next launch
async function launch(event) {   // a new page: switch to a build that is ready, unless another window still runs this one
  const next = await readMeta('next');
  if (next && !(await self.clients.matchAll({ type: 'window' })).some((client) => client.id !== event.clientId && client.id !== event.resultingClientId)) {
    await writeMeta('current', next); await writeMeta('next', null); current = next;
    event.waitUntil((async () => { for (const name of await caches.keys()) if (name.startsWith(PREFIX) && name !== META && name !== PREFIX + next.build) await caches.delete(name); })());
  }
}

self.addEventListener('install', (event) => event.waitUntil((async () => {
  if (!await readMeta('current')) await writeMeta('current', await latest());
  await keep([HOME]); self.skipWaiting();
})()));
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
self.addEventListener('message', (event) => {
  if (event.data?.type === 'keep' && Array.isArray(event.data.urls)) event.waitUntil(keep(event.data.urls));
  if (event.data?.type === 'check') event.waitUntil(check());
});
self.addEventListener('fetch', (event) => {
  const { request } = event, page = request.mode === 'navigate', key = page ? HOME : request.url.split('#')[0];
  if (request.method !== 'GET' || request.headers.has('range')) return;
  if (page ? !/\/(index\.html)?$/.test(new URL(request.url).pathname) : !cacheable(key)) return;
  event.respondWith((async () => {
    if (page) await launch(event).catch(() => {});
    const now = await build(), cache = now && await caches.open(PREFIX + now.build), hit = await cache?.match(key);
    if (hit) return hit;
    const response = await load(key);
    if (cache && response.status === 200) {
      const copy = response.clone();
      event.waitUntil(sameAs(now, key, copy.clone()).then((same) => same && cache.put(key, copy)).catch(() => {}));
    }
    return response;
  })());
});
