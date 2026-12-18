// Test harness: loads the real index.html + app.js into jsdom with mocked network.
import { JSDOM } from 'jsdom';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const HTML = readFileSync(root + 'index.html', 'utf8').replace(/<script src="app\.js[^"]*"><\/script>/, '');
const APP = readFileSync(root + 'app.js', 'utf8');

const open = new Set();
export const closeAll = () => { for (const w of open) w.close(); open.clear(); };

const pad = n => String(n).padStart(2, '0');
export const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
export const day = i => { const d = new Date(); d.setDate(d.getDate() + i); return ymd(d); };

// One Open-Meteo location: 7 past days + 4 forecast days, hourly.
// `at(dateStr, hour, dayOffset)` returns overrides for that hour.
export function location(at = () => ({})) {
  const h = { time: [], temperature_2m: [], rain: [], snowfall: [], weather_code: [], cloud_cover: [], wind_speed_10m: [], wind_gusts_10m: [], freezing_level_height: [], snow_depth: [] };
  const start = new Date(); start.setDate(start.getDate() - 7); start.setHours(0, 0, 0, 0);
  for (let i = 0; i < 24 * 11; i++) {
    const d = new Date(start); d.setHours(start.getHours() + i);
    const D = ymd(d), hr = d.getHours(), off = Math.round((new Date(D + 'T12:00') - new Date(day(0) + 'T12:00')) / 864e5);
    const o = { temp: -5, rain: 0, snow: 0, code: 2, cloud: 40, wind: 20, gust: 30, fz: 1500, depth: 0.3, ...at(D, hr, off) };
    h.time.push(`${D}T${pad(hr)}:00`);
    h.temperature_2m.push(o.temp); h.rain.push(o.rain); h.snowfall.push(o.snow); h.weather_code.push(o.code);
    h.cloud_cover.push(o.cloud); h.wind_speed_10m.push(o.wind); h.wind_gusts_10m.push(o.gust);
    h.freezing_level_height.push(o.fz); h.snow_depth.push(o.depth);
  }
  return { hourly: h };
}

// A live status record as tools/collect.mjs writes it
export const sr = (o = {}) => ({ sr: { slug: 'x', statusText: 'Ski resort open', open: true, kmOpen: 20, kmTotal: 20, liftsOpen: 10, liftsTotal: 10, snowTop: 60, snowBase: 40, quality: 'Artificial snow', reportDate: '16 Dec 2026', ...o } });

/**
 * Load the app.
 * weather(resortId, 'top'|'bottom') -> at() overrides function for location()
 * live: status.json object or null; meteo: {status, body} to simulate failures
 */
export async function loadApp({ storage = {}, weather = () => () => ({}), live = null, meteo = null, offline = false } = {}) {
  const dom = new JSDOM(HTML, { url: 'https://garaypeter.github.io/skilocationfinder/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window; open.add(w);
  const store = { lastRun: Date.now(), ...storage };          // lastRun set: no automatic update on load
  for (const [k, v] of Object.entries(store)) w.localStorage.setItem('ski.' + k, JSON.stringify(v));
  const calls = [];
  w.fetch = async (u) => {
    u = String(u); calls.push(u);
    if (offline) throw new TypeError('Failed to fetch');
    if (u.includes('raw.githubusercontent.com')) return live ? { ok: true, status: 200, json: async () => structuredClone(live) } : { ok: false, status: 404, json: async () => ({}) };
    if (u.includes('api.open-meteo.com')) {
      if (meteo) return { ok: meteo.status < 400, status: meteo.status, json: async () => meteo.body, clone() { return this; } };
      const q = new URL(u).searchParams, lat = q.get('latitude').split(',').map(Number), lon = q.get('longitude').split(',').map(Number), el = q.get('elevation').split(',').map(Number);
      const R = T.RES0;
      const body = lat.map((la, i) => { const r = R.find(x => Math.abs(x.lat - la) < 1e-6 && Math.abs(x.lon - lon[i]) < 1e-6); const which = el[i] === r?.t ? 'top' : el[i] === r?.b ? 'bottom' : 'mid'; return location(weather(r?.id, which)); });
      return { ok: true, status: 200, json: async () => body };
    }
    if (u.includes('geocoding-api')) return { ok: true, status: 200, json: async () => ({ results: [] }) };
    throw new Error('unexpected fetch ' + u);
  };
  w.__SKI_TEST__ = {};
  w.eval(APP);
  const T = w.__SKI_TEST__;
  const $ = s => w.document.querySelector(s);
  return { w, T, $, $$: s => [...w.document.querySelectorAll(s)], calls, close: () => w.close() };
}

// Visible resort cards (not the hidden/closed section) in rank order
export const cards = ctx => ctx.$$('#list > .r').map(a => ({
  name: a.querySelector('h3').textContent, score: +a.querySelector('.sc')?.textContent,
  sub: a.querySelector('small').textContent, chips: [...a.querySelectorAll('.chip')].map(c => c.textContent),
  zones: [...a.querySelectorAll('.zones div')].map(z => z.textContent)
}));
export const hidden = ctx => ctx.$$('details.hid .r h3').map(h => h.textContent);
