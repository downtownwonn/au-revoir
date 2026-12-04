// Au revoir - house / memory: photos -> moments (추억 단위). Pure functions, no DOM (node --test house/test).
//
// Stage 1 of the album pipeline: cheap, on-device, no model call.
//   segment()  a first import: split by time gaps and place jumps, then join the visits of one trip away from home
//   assign()   later imports: each new photo joins the moment it fits, the rest become new moments. Nothing that was
//              already grouped is looked at again, and only the touched moments are returned for re-composition.
//   bursts()   near-duplicates shot within seconds (so a page does not show five copies of one pose)
// An asset is { id, takenAt (ms), lat?, lon?, sig? (Float32Array, a visual signature) }.
export const DEFAULTS = {
  gapMs: 3 * 3600e3,       // a quiet gap longer than this starts a new moment
  jumpKm: 3,               // ...and so does moving this far between two shots
  awayKm: 30,              // farther than this from home counts as away
  tripGapMs: 36 * 3600e3,  // visits away from home this close in time
  tripKm: 120,             // ...and space are one trip
  burstMs: 8000, burstSim: 0.97,
};

const R = 6371, rad = (d) => d * Math.PI / 180;
export const hasGeo = (a) => a != null && Number.isFinite(a.lat) && Number.isFinite(a.lon);
export function km(a, b) {
  const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
export function cosine(a, b) {
  if (!a || !b || a.length !== b.length) return 0;
  let d = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) { d += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  return na && nb ? d / Math.sqrt(na * nb) : 0;
}
const dayKey = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };

/** Home = the ~2 km cell photographed on the most different days (one long trip never outvotes daily life). */
export function findHome(assets) {
  const cells = new Map();
  for (const a of assets) {
    if (!hasGeo(a)) continue;
    const k = `${Math.round(a.lat / 0.02)}:${Math.round(a.lon / 0.02)}`;
    const c = cells.get(k) ?? { days: new Set(), lat: 0, lon: 0, n: 0 };
    c.days.add(dayKey(a.takenAt)); c.lat += a.lat; c.lon += a.lon; c.n++; cells.set(k, c);
  }
  let best = null;
  for (const c of cells.values()) if (!best || c.days.size > best.days.size || (c.days.size === best.days.size && c.n > best.n)) best = c;
  return best ? { lat: best.lat / best.n, lon: best.lon / best.n } : null;
}

/** One moment from its assets: time range, place (mean of the located shots), day count. */
export function summarize(id, list, extra = {}) {
  const sorted = [...list].sort((a, b) => a.takenAt - b.takenAt), geo = sorted.filter(hasGeo);
  return {
    id, assetIds: sorted.map((a) => a.id), start: sorted[0].takenAt, end: sorted[sorted.length - 1].takenAt,
    lat: geo.length ? geo.reduce((s, a) => s + a.lat, 0) / geo.length : null,
    lon: geo.length ? geo.reduce((s, a) => s + a.lon, 0) / geo.length : null,
    days: new Set(sorted.map((a) => dayKey(a.takenAt))).size, trip: false, ...extra,
  };
}

const awayFrom = (home, p, o) => !!home && hasGeo(p) && km(home, p) > o.awayKm;

export function segment(assets, opts = {}) {
  const o = { ...DEFAULTS, ...opts }, sorted = [...assets].sort((a, b) => a.takenAt - b.takenAt);
  if (!sorted.length) return [];
  const home = 'home' in opts ? opts.home : findHome(sorted);
  // 1. visits: a time gap or a place jump starts a new one
  const visits = [[sorted[0]]];
  for (let i = 1; i < sorted.length; i++) {
    const p = sorted[i - 1], a = sorted[i];
    const jump = hasGeo(p) && hasGeo(a) && km(p, a) > o.jumpKm;
    if (a.takenAt - p.takenAt > o.gapMs || jump) visits.push([a]); else visits[visits.length - 1].push(a);
  }
  // 2. trips: consecutive visits away from home, close in time and space, are one moment
  const groups = [];
  for (const v of visits) {
    const s = summarize('', v), last = groups[groups.length - 1];
    if (last && awayFrom(home, s, o) && awayFrom(home, last.sum, o) && s.start - last.sum.end < o.tripGapMs && km(last.sum, s) < o.tripKm) {
      last.list.push(...v); last.sum = summarize('', last.list); last.merged = true;
    } else groups.push({ list: [...v], sum: s, merged: false });
  }
  return groups.map((g) => summarize('m' + g.list[0].id, g.list, { trip: awayFrom(home, g.sum, o) && (g.merged || g.sum.end - g.sum.start > 6 * 3600e3) }));
}

/** Incremental import. `byId` resolves the assets of the existing moments (only the touched ones are read). */
export function assign(newAssets, moments, byId, opts = {}) {
  const o = { ...DEFAULTS, ...opts }, out = moments.map((m) => ({ ...m })), touched = new Set(), rest = [];
  for (const a of [...newAssets].sort((x, y) => x.takenAt - y.takenAt)) {
    let best = null, bestD = Infinity;
    for (const m of out) {
      const gap = m.trip ? o.tripGapMs : o.gapMs, reach = m.trip ? o.tripKm : o.jumpKm;
      const d = a.takenAt < m.start ? m.start - a.takenAt : a.takenAt > m.end ? a.takenAt - m.end : 0;
      if (d > gap || (hasGeo(a) && hasGeo(m) && km(a, m) > reach)) continue;
      if (d < bestD) { best = m; bestD = d; }
    }
    if (!best) { rest.push(a); continue; }
    const list = [...best.assetIds.map(byId).filter(Boolean), a];
    Object.assign(best, summarize(best.id, list, { trip: best.trip, albumId: best.albumId }));
    touched.add(best.id);
  }
  const created = segment(rest, { ...opts, home: 'home' in opts ? opts.home : null });
  return { moments: [...out, ...created].sort((a, b) => a.start - b.start), touched: [...touched], created: created.map((m) => m.id) };
}

/** Near-duplicates: assetId -> the id of the first shot of its burst. */
export function bursts(assets, opts = {}) {
  const o = { ...DEFAULTS, ...opts }, sorted = [...assets].sort((a, b) => a.takenAt - b.takenAt), lead = new Map();
  let head = null;
  for (const a of sorted) {
    if (head && a.takenAt - head.takenAt <= o.burstMs && cosine(a.sig, head.sig) >= o.burstSim) lead.set(a.id, head.id);
    else head = a;
  }
  return lead;
}
