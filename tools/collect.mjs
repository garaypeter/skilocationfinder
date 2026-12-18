// Collects live resort status (open lifts/slopes, snow depth) and writes status.json.
// Runs in GitHub Actions every 30 minutes; the app reads the result from the `status` branch.
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

// sr = skiresort.info slugs to try (first that works wins); im = Intermaps feed slug (lift-by-lift status)
export const RESORTS = {
  matra:      { sr: ['matraszentistvan', 'matra-ski-park-matraszentistvan', 'skipark-matraszentistvan', 'matrapark-matraszentistvan'] },
  donovaly:   { sr: ['donovaly-park-snow'] },
  jasna:      { sr: ['jasna-nizke-tatry-chopok'], tmr: 'jasna' },
  ruzomberok: { sr: ['malino-brdo-ruzomberok'] },
  vratna:     { sr: ['vratna'] },
  strbske:    { sr: ['strbske-pleso'] },
  lomnica:    { sr: ['tatranska-lomnica'] },
  stuhleck:   { sr: ['stuhleck-spital-am-semmering'], im: 'stuhleck' },
  monich:     { sr: ['moenichkirchen-mariensee', 'mariensee-moenichkirchen', 'moenichkirchen'], im: 'moenichkirchen_mariensee' },
  maribor:    { sr: ['mariborsko-pohorje-maribor'] },
  rogla:      { sr: ['rogla'] },
  kope:       { sr: ['kope'] },
  weinebene:  { sr: ['weinebene'], im: 'weinebene' },
  klippitz:   { sr: ['klippitztoerl'], im: 'klippitztoerl' },
  petzen:     { sr: ['petzen'], im: 'petzen' },
  krvavec:    { sr: ['krvavec'] },
  gerlitzen:  { sr: ['gerlitzen-alpe', 'gerlitzen'], im: 'gerlitzen' },
  bkk:        { sr: ['bad-kleinkirchheim'], im: 'bad_kleinkirchheim' },
  turrach:    { sr: ['turracher-hoehe'], im: 'turracher_hoehe' },
  kgora:      { sr: ['kranjska-gora'] },
  nassfeld:   { sr: ['nassfeld-hermagor', 'nassfeld'], im: 'nassfeld' }
};
const UA = { 'user-agent': 'Mozilla/5.0 (compatible; skilocationfinder/1.0; +https://github.com/garaypeter/skilocationfinder)', 'accept-language': 'en' };
const num = s => { if (s == null) return null; const m = String(s).replace(',', '.').match(/-?\d+(\.\d+)?/); return m ? +m[0] : null; };
const field = (t, f) => { const m = t.match(new RegExp(`data-live-field="${f}"[^>]*>([^<]*)<`)); return m ? m[1].trim() : null; };

// Parse a skiresort.info snow-report page. Returns null if the page has no snow report fields.
export function parseSkiresort(t, slug) {
  const slope = field(t, 'slopeShortLabel'), lift = field(t, 'liftShortLabel'), status = field(t, 'statusLabel') || '';
  if (!slope && !lift && !status) return null;
  const [kmOpen, kmTotal] = (slope || '').split('/').map(num);
  const [liftsOpen, liftsTotal] = (lift || '').split('/').map(num);
  return {
    slug, statusText: status,
    open: /closed/i.test(status) ? false : /open/i.test(status) ? true : null,
    kmOpen: kmOpen ?? null, kmTotal: kmTotal ?? null, liftsOpen: liftsOpen ?? null, liftsTotal: liftsTotal ?? null,
    snowTop: num(field(t, 'snowTop')), snowBase: num(field(t, 'snowBase')), quality: field(t, 'snowreportSnowquality'),
    reportDate: field(t, 'snowreportChangeDateLabel'), lastSnow: field(t, 'snowreportLastsnowLabel'), note: field(t, 'statusNote') || null
  };
}
async function skiresort(slugs) {
  for (const slug of slugs) {
    const r = await fetch(`https://www.skiresort.info/ski-resort/${slug}/snow-report/`, { headers: UA });
    if (!r.ok) continue;
    const rec = parseSkiresort(await r.text(), slug);
    if (rec) return rec;
  }
  throw new Error('no skiresort.info page for ' + slugs.join(', '));
}
// Jasná's own live tables (the data behind jasna.sk's "Lifts and slopes operation" page): every lift and slope, open or closed.
const cellsOf = tr => [...tr.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map(m => ({
  text: m[1].replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim(),
  alts: [...m[1].matchAll(/(?:alt|title)="([^"]*)"/g)].map(a => a[1])
}));
const stateOf = cells => { const a = cells.flatMap(c => c.alts).join(' ').toLowerCase(); return /\bclosed\b|zatvoren/.test(a) ? 'closed' : /\bopen\b|otvoren/.test(a) ? 'open' : null; };
export function parseTmrLifts(html) {
  const out = [];
  for (const tr of html.split(/<tr[\s>]/).slice(1)) {
    const c = cellsOf('<tr>' + tr), code = c.find(x => /^[ABC]\d{1,2}$/.test(x.text))?.text;
    if (!code) continue;
    const i = c.findIndex(x => x.text === code), nums = c.slice(i + 2).map(x => num(x.text)).filter(v => v != null);
    out.push({ n: `${code} ${c[i + 1]?.text || ''}`.trim(), st: stateOf(c), len: nums[0] ?? null, bot: nums[2] ?? null, top: nums[3] ?? null });
  }
  return out;
}
export function parseTmrSlopes(html) {
  const out = [];
  for (const tr of html.split(/<tr[\s>]/).slice(1)) {
    const c = cellsOf('<tr>' + tr), i = c.findIndex(x => /^\d{1,2}[a-d]?$/.test(x.text));
    if (i < 0) continue;
    const nums = c.slice(i + 2).map(x => num(x.text)).filter(v => v != null);   // snow, length, elevation, start, finish
    out.push({ id: c[i].text, n: c[i + 1]?.text || '', st: stateOf(c), len: nums.length >= 4 ? nums[nums.length - 4] : 0 });
  }
  return out;
}
// "Open" on Jasná's slope list doesn't mean reachable: with the summit lifts shut most open slopes can't be skied,
// and the north and south sides split into separate areas. Using the lift-and-run network from the Jasná planner
// (same author), count the slope metres reachable from each open lift's bottom station, only the reachable part of
// partly reachable slopes. kmOpen = the best single area (what you can ski from one car park); kmAll = all areas.
export function reachable(engineSrc, lifts, slopes) {
  const module = { exports: {} };
  vm.runInNewContext(engineSrc, { module });
  const { LIFTS, RUNS, DESC, WALKS = [], NODES } = module.exports;
  const open = new Set(lifts.filter(l => l.st === 'open').map(l => l.n.split(' ')[0]));
  const runOpen = new Set(slopes.filter(s => s.st === 'open').map(s => s.id));
  const len = Object.fromEntries(RUNS.map(r => [r.id, r.len]));
  const L = LIFTS.filter(l => open.has(l.id)), D = DESC.filter(d => d.parts.every(p => runOpen.has(p.id)));
  const from = n0 => {
    const seen = new Set([n0]), q = [n0], used = new Map(), ls = new Set();
    const go = t => { if (!seen.has(t)) { seen.add(t); q.push(t); } };
    while (q.length) {
      const n = q.shift();
      for (const l of L) if (l.from === n) { ls.add(l.id); go(l.to); }
      for (const d of D) if (d.from === n) { for (const p of d.parts) used.set(p.id, Math.max(used.get(p.id) || 0, p.f)); go(d.to); }
      for (const w of WALKS) if (w[0] === n) go(w[1]);
    }
    return { used, lifts: [...ls].sort(), m: [...used].reduce((a, [id, f]) => a + f * len[id], 0) };
  };
  const areas = new Map(), all = new Map();
  for (const l of L) {
    const r = from(l.from), key = r.lifts.join(',');
    for (const [id, f] of r.used) all.set(id, Math.max(all.get(id) || 0, f));
    const prev = areas.get(key);
    if (!prev || r.m > prev.m) areas.set(key, { ...r, base: NODES?.[l.from]?.[0] || l.from });
  }
  const km = m => Math.round(m / 100) / 10;
  // keep areas that aren't contained in a bigger one
  const list = [...areas.values()].filter(a => ![...areas.values()].some(b => b !== a && b.m > a.m && a.lifts.every(x => b.lifts.includes(x))))
    .sort((a, b) => b.m - a.m).map(a => ({ km: km(a.m), lifts: a.lifts, base: a.base, slopes: [...a.used.keys()] }));
  return { kmOpen: list[0]?.km ?? 0, kmAll: km([...all].reduce((a, [id, f]) => a + f * len[id], 0)), areas: list };
}
async function tmr(site) {
  const get = async kind => { const r = await fetch(`https://laravel.jasna.sk/api/${site}/${kind}?lang=en`, { headers: { ...UA, origin: 'https://www.jasna.sk', referer: 'https://www.jasna.sk/' } }); if (!r.ok) throw new Error(`tmr ${kind} ${r.status}`); return r.text(); };
  const lifts = parseTmrLifts(await get('lanovky')), slopes = parseTmrSlopes(await get('snehove-zjazdovky'));
  if (!lifts.length || !slopes.length) throw new Error('tmr: no rows parsed');
  const km = a => Math.round(a.reduce((x, s) => x + s.len, 0) / 100) / 10;
  const listed = km(slopes.filter(s => s.st === 'open'));
  let reach = null;
  if (site === 'jasna') {
    const r = await fetch('https://raw.githubusercontent.com/garaypeter/jasna-planner/main/engine.js');
    if (r.ok) reach = reachable(await r.text(), lifts, slopes);
  }
  return { lifts, kmOpen: reach ? reach.kmOpen : listed, kmAll: reach?.kmAll ?? null, areas: reach?.areas ?? null, kmListed: listed, reachable: !!reach, kmTotal: km(slopes), liftsOpen: lifts.filter(l => l.st === 'open').length, liftsTotal: lifts.length };
}

// Parse an Intermaps lift/slope feed.
export function parseIntermaps(j) {
  const ai = x => x.popup?.['additional-info'] || {};
  const lifts = (j.lifts || []).map(l => ({ n: l.popup?.title || '', st: l.status, top: ai(l)['altitude-mountain'] ?? null, bot: ai(l)['altitude-valley'] ?? null, len: ai(l).length ?? null, type: l.subtitle || '' }));
  const slopes = (j.slopes || []).map(s => ({ n: s.popup?.title || '', st: s.status, len: ai(s).length || 0 }));
  const km = a => Math.round(a.reduce((x, s) => x + s.len, 0) / 100) / 10;
  return { lifts, kmOpen: km(slopes.filter(s => s.st === 'open')), kmTotal: km(slopes), liftsOpen: lifts.filter(l => l.st === 'open').length, liftsTotal: lifts.length };
}
async function intermaps(slug) {
  const r = await fetch(`https://winter.intermaps.com/${slug}/data?lang=en`, { headers: UA });
  if (!r.ok) throw new Error('intermaps ' + r.status);
  return parseIntermaps(await r.json());
}

// Resort positions and lift altitudes come from the app itself (RES0 in app.js), so there is one list to maintain.
export function resortsFromApp(src = readFileSync(new URL('../app.js', import.meta.url), 'utf8')) {
  return [...src.matchAll(/\{ id: '([a-z]+)',\s+name: '[^']*',\s+c: '[A-Z]*', lat: ([\d.]+), lon: ([\d.]+), b: (\d+),\s*t: (\d+)/g)]
    .map(m => ({ id: m[1], lat: +m[2], lon: +m[3], b: +m[4], t: +m[5], mid: Math.round((+m[4] + +m[5]) / 2) }));
}
// Forecast at mid-mountain and summit for yesterday..+2 days: what the app scores on, and what gets logged against lift status.
export async function forecast(list) {
  const pts = list.flatMap(r => [[r, 'mid', r.mid], [r, 'top', r.t]]);
  const q = new URLSearchParams({ latitude: pts.map(p => p[0].lat).join(','), longitude: pts.map(p => p[0].lon).join(','), elevation: pts.map(p => p[2]).join(','),
    hourly: 'wind_speed_10m,wind_gusts_10m,wind_direction_10m,temperature_2m,rain,snowfall', past_days: '1', forecast_days: '3', timezone: 'Europe/Budapest', wind_speed_unit: 'kmh' });
  const r = await fetch('https://api.open-meteo.com/v1/forecast?' + q);
  if (!r.ok) throw new Error('open-meteo ' + r.status);
  const j = await r.json(), out = {};
  pts.forEach(([res, lvl], i) => {
    const h = j[i].hourly;
    (out[res.id] ||= { time: h.time })[lvl] = { wind: h.wind_speed_10m, gust: h.wind_gusts_10m, dir: h.wind_direction_10m, temp: h.temperature_2m, rain: h.rain, snow: h.snowfall };
  });
  return out;
}
// One observation per resort per run: lift states now + the forecast wind for this hour. Feeds tools/calibrate.mjs.
export function observations(out, wx, now = new Date()) {
  const hh = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Budapest', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hour12: false }).format(now).replace(' ', 'T') + ':00';
  const rows = [];
  for (const [id, rec] of Object.entries(out.resorts)) {
    const w = wx?.[id], i = w ? w.time.indexOf(hh) : -1, lifts = rec.im?.lifts;
    if (i < 0 || !lifts?.length) continue;
    rows.push({ at: out.at, hour: hh, id, mid: { gust: w.mid.gust[i], wind: w.mid.wind[i], dir: w.mid.dir[i] }, top: { gust: w.top.gust[i], wind: w.top.wind[i], dir: w.top.dir[i] },
      lifts: lifts.map(l => [l.n, l.st]) });
  }
  return rows;
}

export async function collect() {
const out = { at: new Date().toISOString(), resorts: {}, errors: {} };
for (const [id, src] of Object.entries(RESORTS)) {
  const rec = {};
  try { rec.sr = await skiresort(src.sr); } catch (e) { out.errors[id + ':sr'] = String(e.message || e); }
  if (src.im) { try { rec.im = await intermaps(src.im); } catch (e) { out.errors[id + ':im'] = String(e.message || e); } }
  if (src.tmr) { try { rec.im = await tmr(src.tmr); } catch (e) { out.errors[id + ':tmr'] = String(e.message || e); } }   // official lift-by-lift status wins
  if (rec.sr || rec.im) out.resorts[id] = rec;
  await new Promise(r => setTimeout(r, 1500)); // be gentle with the sources
}
try { out.wx = await forecast(resortsFromApp()); } catch (e) { out.errors.forecast = String(e.message || e); }
  await writeFile('status.json', JSON.stringify(out));
  await writeFile('observations.jsonl', observations(out, out.wx).map(o => JSON.stringify(o)).join('\n'));
console.log(Object.keys(out.resorts).length, 'resorts;', Object.keys(out.errors).length, 'errors', out.errors);
  return out;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await collect();
