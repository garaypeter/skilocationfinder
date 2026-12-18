'use strict';
{
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ls = {
  get(k, d) { try { const v = localStorage.getItem('ski.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('ski.' + k, JSON.stringify(v)); } catch (e) {} }
};

/* ---------- starting points and resorts ---------- */
const BASES0 = [
  { id: 'bud', name: 'Budapest', lat: 47.498, lon: 19.040 },
  { id: 'nag', name: 'Nagypáli', lat: 46.910, lon: 16.830 }
];
// b/t = bottom/top station (m), km = piste km (approx).
// z = lift zones: n name, s share of the pistes, g summit gust (km/h, model) above which that zone usually stops.
// Wind limits come from how these resorts typically run: exposed summit lifts stop first, the rest keeps going.
const Z = (upper, g1, name1 = 'Upper lifts', g2 = 95, name2 = 'Lower and sheltered lifts') =>
  [{ n: name1, s: upper, g: g1 }, { n: name2, s: 1 - upper, g: g2 }];
const RES0 = [
  { id: 'matra',      name: 'Mátraszentistván',            c: 'HU', lat: 47.917, lon: 19.925, b: 740,  t: 925,  km: 4,   z: [{ n: 'All lifts', s: 1, g: 90 }] },
  { id: 'donovaly',   name: 'Donovaly',                    c: 'SK', lat: 48.880, lon: 19.225, b: 913,  t: 1361, km: 11,  z: Z(.5, 75, 'Nová hoľa (top)', 95, 'Záhradište and lower slopes') },
  { id: 'jasna',      name: 'Jasná Nízke Tatry (Chopok)',  c: 'SK', lat: 48.955, lon: 19.587, b: 940,  t: 2004, km: 49,  z: [
      { n: 'A1 Funitel Priehyba–Chopok (north, wind-resistant)', s: .2, g: 95, gm: 72, m: '^A1\\b' },
      { n: 'A2 Kosodrevina–Chopok (south)', s: .2, g: 60, gm: 65, m: '^A2\\b' },
      { n: 'Lower north and south slopes', s: .6, g: 100, gm: 80, m: '^(A[3-6]|B\\d|C\\d)\\b' }] },
  { id: 'ruzomberok', name: 'Skipark Ružomberok',          c: 'SK', lat: 49.070, lon: 19.320, b: 600,  t: 1209, km: 11,  z: Z(.4, 75, 'Malinô Brdo top', 90, 'Gondola and lower slopes') },
  { id: 'vratna',     name: 'Vrátna Free Time Zone',       c: 'SK', lat: 49.210, lon: 19.050, b: 750,  t: 1500, km: 14,  z: Z(.4, 60, 'Chleb chairlift', 90, 'Paseky and lower slopes') },
  { id: 'strbske',    name: 'Štrbské Pleso',               c: 'SK', lat: 49.120, lon: 20.060, b: 1320, t: 1840, km: 12,  z: Z(.5, 70, 'Solisko upper') },
  { id: 'lomnica',    name: 'Tatranská Lomnica',           c: 'SK', lat: 49.170, lon: 20.280, b: 850,  t: 2190, km: 12,  z: Z(.3, 55, 'Lomnické sedlo', 85, 'Skalnaté pleso and lower') },
  { id: 'stuhleck',   name: 'Stuhleck (Semmering)',        c: 'AT', lat: 47.580, lon: 15.790, b: 780,  t: 1774, km: 21,  z: [{ n: 'Steinbachalm', s: .3, g: 65, gm: 95, m: 'Steinbach' }, { n: 'Main slopes and express lifts', s: .7, g: 100, gm: 115 }] },
  { id: 'monich',     name: 'Mönichkirchen–Mariensee',     c: 'AT', lat: 47.510, lon: 16.030, b: 900,  t: 1450, km: 12,  z: Z(.4, 80) },
  { id: 'maribor',    name: 'Mariborsko Pohorje',          c: 'SI', lat: 46.530, lon: 15.600, b: 325,  t: 1327, km: 41,  z: Z(.6, 80) },
  { id: 'rogla',      name: 'Rogla',                       c: 'SI', lat: 46.450, lon: 15.330, b: 1050, t: 1517, km: 13,  z: Z(.4, 80) },
  { id: 'kope',       name: 'Kope',                        c: 'SI', lat: 46.520, lon: 15.200, b: 1050, t: 1540, km: 13,  z: Z(.4, 80) },
  { id: 'weinebene',  name: 'Weinebene',                   c: 'AT', lat: 46.840, lon: 15.010, b: 1560, t: 1836, km: 12,  z: Z(.4, 75) },
  { id: 'klippitz',   name: 'Klippitztörl',                c: 'AT', lat: 46.950, lon: 14.690, b: 1460, t: 1820, km: 25,  z: Z(.4, 75) },
  { id: 'petzen',     name: 'Petzen',                      c: 'AT', lat: 46.520, lon: 14.770, b: 600,  t: 1700, km: 25,  z: Z(.5, 70, 'Upper Petzen') },
  { id: 'krvavec',    name: 'Krvavec',                     c: 'SI', lat: 46.300, lon: 14.530, b: 1450, t: 1971, km: 30,  z: Z(.5, 70) },
  { id: 'gerlitzen',  name: 'Gerlitzen',                   c: 'AT', lat: 46.690, lon: 13.910, b: 1000, t: 1911, km: 46,  z: Z(.4, 70, 'Summit lifts') },
  { id: 'bkk',        name: 'Bad Kleinkirchheim',          c: 'AT', lat: 46.810, lon: 13.800, b: 1100, t: 2055, km: 103, z: Z(.35, 70, 'Kaiserburg / summit lifts') },
  { id: 'turrach',    name: 'Turracher Höhe',              c: 'AT', lat: 46.910, lon: 13.880, b: 1400, t: 2205, km: 42,  z: Z(.4, 70) },
  { id: 'kgora',      name: 'Kranjska Gora',               c: 'SI', lat: 46.480, lon: 13.780, b: 800,  t: 1215, km: 20,  z: Z(.3, 80) },
  { id: 'nassfeld',   name: 'Nassfeld',                    c: 'AT', lat: 46.560, lon: 13.270, b: 610,  t: 2020, km: 110, z: Z(.4, 70, 'Gartnerkofel / summit lifts') }
];
// door-to-door driving hours (normal winter traffic, approximate)
const DRIVE0 = {
  bud: { matra: 1.4, monich: 2.75, donovaly: 3, stuhleck: 3, jasna: 3.75, ruzomberok: 3.5, maribor: 3.5, vratna: 3.75, rogla: 3.8, strbske: 4, kope: 4, weinebene: 4, lomnica: 4.25, petzen: 4.3, klippitz: 4.4, krvavec: 4.6, gerlitzen: 4.8, bkk: 5, turrach: 5, kgora: 5.2, nassfeld: 5.5 },
  nag: { maribor: 2, monich: 2.2, rogla: 2.4, weinebene: 2.4, kope: 2.6, stuhleck: 2.6, petzen: 2.9, klippitz: 3, matra: 3.3, krvavec: 3.4, gerlitzen: 3.5, bkk: 3.6, turrach: 3.7, kgora: 3.9, nassfeld: 4.2, donovaly: 4.6, jasna: 5, ruzomberok: 5, vratna: 5.3, strbske: 5.5, lomnica: 5.7 }
};

let bases = ls.get('bases', BASES0);
let resorts = ls.get('resorts', RES0).map(r => { const d = RES0.find(x => x.id === r.id); return d ? { ...r, ...d } : { km: 10, z: Z(.4, 75), ...r }; });
let skip = ls.get('skip', {});
let baseId = ls.get('base', 'bud');
let maxDrive = ls.get('drive2', 4);
let dayIx = ls.get('day', 1);
let wx = ls.get('wx2', {});           // resortId -> {t, days:{date:{...}}}
let lastRun = ls.get('lastRun', null);
let myDrive = ls.get('myDrive', {});   // baseId -> {resortId: hours} set by you
let status = ls.get('status', {});     // resortId -> {v: open|partly|closed, t}
let live = ls.get('live', null);        // resort reports collected every 30 min (see tools/collect.mjs)
const LIVE_URL = 'https://raw.githubusercontent.com/garaypeter/skilocationfinder/status/status.json';
let busy = false;

/* ---------- dates ---------- */
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const dates = () => [0, 1, 2, 3].map(i => { const d = new Date(); d.setDate(d.getDate() + i); return d; });
const dayName = (d, i) => i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
const shortDay = (d, i) => i === 0 ? 'Today' : i === 1 ? 'Tmrw' : d.toLocaleDateString('en-GB', { weekday: 'short' });

/* ---------- distance / drive ---------- */
function hav(a, b) {
  const R = 6371, r = x => x * Math.PI / 180, dl = r(b.lat - a.lat), dn = r(b.lon - a.lon);
  const h = Math.sin(dl / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dn / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
const base = () => bases.find(b => b.id === baseId) || bases[0];
function drive(r) {
  const mine = myDrive[baseId]?.[r.id];
  if (mine != null) return mine;
  const o = DRIVE0[baseId]?.[r.id];
  if (o != null) return o;
  return Math.round((hav(base(), r) * 1.3 / 72 + 0.25) * 4) / 4;
}
const fmtH = h => { const m = Math.round(h * 60); return Math.floor(m / 60) + 'h' + (m % 60 ? pad(m % 60) : ''); };
const inRange = () => resorts.map(r => ({ ...r, dh: drive(r) })).filter(r => r.dh <= maxDrive).sort((a, b) => a.dh - b.dh);

/* ---------- live forecast (Open-Meteo) ---------- */
const HOURLY = 'temperature_2m,rain,snowfall,weather_code,cloud_cover,wind_speed_10m,wind_gusts_10m,freezing_level_height,snow_depth';
async function meteo(list, elevKey) {
  const q = new URLSearchParams({
    latitude: list.map(r => r.lat).join(','),
    longitude: list.map(r => r.lon).join(','),
    elevation: list.map(r => elevKey === 'mid' ? Math.round((r.b + r.t) / 2) : r[elevKey]).join(','),
    hourly: HOURLY, past_days: '7', forecast_days: '4', timezone: 'Europe/Budapest', wind_speed_unit: 'kmh'
  });
  let res;
  for (const wait of [0, 3000, 8000, 15000]) {
    if (wait) { $('#go').textContent = 'Busy – retrying…'; await new Promise(r => setTimeout(r, wait)); }
    res = await fetch('https://api.open-meteo.com/v1/forecast?' + q);
    if (res.status !== 429 && res.status < 500) break;
    if (res.status === 429) { const why = await res.clone().json().catch(() => ({})); if (/daily/i.test(why.reason || '')) break; }
  }
  if (!res.ok) {
    let why = ''; try { why = (await res.json()).reason || ''; } catch (e) {}
    if (/daily/i.test(why)) throw new Error('The free forecast service has hit its daily limit for this network. Try again later or from mobile data.');
    throw new Error(res.status === 429 ? 'The forecast service is busy right now – try again in a minute.' : 'Forecast service: ' + (why || 'error ' + res.status));
  }
  const j = await res.json();
  return Array.isArray(j) ? j : [j];
}

const SKI_H = [9, 10, 11, 12, 13, 14, 15, 16];
function summarise(top, bot, mid) {
  const T = top.hourly, B = bot.hourly, idx = {};
  T.time.forEach((t, i) => { idx[t] = i; });
  const at = (h, t) => idx[t];
  const sum = (arr, from, to) => { let s = 0; for (let i = Math.max(0, from); i <= to && i < arr.length; i++) s += arr[i] || 0; return s; };
  const days = {};
  for (const d of dates()) {
    const D = ymd(d), i9 = at(T, D + 'T09:00'), i12 = at(T, D + 'T12:00'), i16 = at(T, D + 'T16:00');
    if (i9 == null || i16 == null) continue;
    const hrs = SKI_H.map(h => at(T, D + 'T' + pad(h) + ':00')).filter(i => i != null);
    const pick = (arr) => hrs.map(i => arr[i]).filter(v => v != null);
    const gust = pick(T.wind_gusts_10m), wind = pick(T.wind_speed_10m);
    // upper lifts: model gusts at the summit; lower lifts: gusts at the bottom station
    const liftH = hrs.filter(i => (T.wind_gusts_10m[i] ?? 0) < 70 && (T.wind_speed_10m[i] ?? 0) < 50).length;
    const botH = hrs.filter(i => (B.wind_gusts_10m[i] ?? 0) < 70 && (B.wind_speed_10m[i] ?? 0) < 50).length;
    const gustBot = hrs.map(i => B.wind_gusts_10m[i]).filter(v => v != null);
    const gustH = hrs.map(i => T.wind_gusts_10m[i] ?? null);
    const windH = hrs.map(i => T.wind_speed_10m[i] ?? null);
    // mid-mountain gusts: what lift closures are judged on (they matched real closures best, Jasná/Stuhleck 18 Dec 2026)
    const M = mid?.hourly, midG = M ? hrs.map(i => M.wind_gusts_10m?.[M.time.indexOf(T.time[i])] ?? null) : null;
    const midDir = M ? hrs.map(i => M.wind_direction_10m?.[M.time.indexOf(T.time[i])] ?? null) : null;
    // cold enough to make snow (≈ below −3 °C) at the bottom in the previous 7 days
    let cold = 0; for (let i = Math.max(0, i9 - 168); i < i9; i++) if ((B.temperature_2m[i] ?? 9) <= -3) cold++;
    const tTop = pick(T.temperature_2m), tBot = pick(B.temperature_2m);
    const codes = pick(T.weather_code);
    const fogH = codes.filter(c => c === 45 || c === 48).length;
    // fresh snow: from 16:00 the day before (24h) and two days before (48h)
    const snow24 = sum(T.snowfall, i16 - 24, i16), snow48 = sum(T.snowfall, i16 - 48, i16);
    const rainDay = Math.max(sum(B.rain, i9, i16), sum(T.rain, i9, i16));
    // thaw/rain in the 48h before skiing, then frozen in the morning -> icy
    let thaw = false; for (let i = Math.max(0, i9 - 48); i < i9; i++) if ((B.rain[i] || 0) > 0.2 || (B.temperature_2m[i] ?? -9) > 2) thaw = true;
    const icy = thaw && Math.min(...pick(T.temperature_2m).slice(0, 2)) < -2 && snow24 < 3;
    const dTop = T.snow_depth?.[i12], dBot = B.snow_depth?.[i12];
    days[D] = {
      gust: gust.length ? Math.round(Math.max(...gust)) : null,
      wind: wind.length ? Math.round(wind.reduce((a, b) => a + b, 0) / wind.length) : null,
      date: D, liftH, botH, gustH, windH, midG, midDir, cold, hrs: hrs.length, gustBot: gustBot.length ? Math.round(Math.max(...gustBot)) : null,
      tMinTop: tTop.length ? Math.round(Math.min(...tTop)) : null,
      tMaxTop: tTop.length ? Math.round(Math.max(...tTop)) : null,
      tMaxBot: tBot.length ? Math.round(Math.max(...tBot)) : null,
      snow24: Math.round(snow24), snow48: Math.round(snow48), rain: Math.round(rainDay * 10) / 10, icy,
      cloud: Math.round(pick(T.cloud_cover).reduce((a, b) => a + b, 0) / Math.max(1, hrs.length)),
      fogH, fz: T.freezing_level_height?.[i12] != null ? Math.round(T.freezing_level_height[i12] / 50) * 50 : null,
      depthTop: dTop != null ? Math.round(dTop * 100) : null,
      depthBot: dBot != null ? Math.round(dBot * 100) : null,
      code: codes.length ? mode(codes) : null
    };
  }
  return days;
}
function mode(a) { const c = {}; let best = a[0]; for (const v of a) { c[v] = (c[v] || 0) + 1; if (c[v] > c[best]) best = v; } return best; }
const sky = c => c == null ? '' : c <= 1 ? 'Sunny' : c <= 3 ? 'Cloudy' : c <= 48 ? 'Fog' : c <= 67 || (c >= 80 && c <= 82) ? 'Rain' : c <= 77 || c === 85 || c === 86 ? 'Snow' : 'Storm';

/* ---------- scoring ---------- */
const cl = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
function windS(g) { if (g == null) return .6; if (g <= 35) return 1; if (g <= 60) return 1 - (g - 35) / 25 * .4; if (g <= 80) return .6 - (g - 60) / 20 * .4; return cl(.2 - (g - 80) / 20 * .2); }
const STATUS = { open: { f: 1, label: 'You marked: open' }, partly: { f: .6, label: 'You marked: partly open' }, closed: { f: 0, label: 'You marked: closed' } };
function stat(id) { const x = status[id]; return x && Date.now() - x.t < 2 * 864e5 ? x.v : null; }
// Live resort report: open km/lifts, snow depth, lift-by-lift status where the resort publishes it.
const LIVE_MAX_AGE = 12 * 3600e3;   // older reports (e.g. yesterday's) are not trusted
function liveOf(id) {
  if (!live?.at || Date.now() - Date.parse(live.at) > LIVE_MAX_AGE) return null;
  const v = live.resorts?.[id]; if (!v) return null;
  // lift-by-lift feeds (the resort's own, updated live) win over the daily snow report
  const sr = v.sr || {}, im = v.im || null, imKm = im && im.kmTotal > 0;
  const liftsOpen = im?.liftsTotal ? im.liftsOpen : sr.liftsOpen ?? null, liftsTotal = im?.liftsTotal || sr.liftsTotal || null;
  return {
    at: live.at, kmListed: im?.reachable ? im.kmListed : null, areas: im?.reachable ? im.areas : null,
    kmOpen: imKm ? im.kmOpen : sr.kmOpen ?? null, kmTotal: imKm ? im.kmTotal : sr.kmTotal ?? null,
    liftsOpen, liftsTotal, closed: sr.open === false || liftsOpen === 0,
    snowTop: sr.snowTop ?? null, snowBase: sr.snowBase ?? null, quality: sr.quality || '', date: sr.reportDate || '', lifts: im?.lifts || null
  };
}
// Without a resort report: is there any snow? Natural snow, or it has been cold enough to make snow.
function noSnow(r, d) {
  if (!d || stat(r.id) === 'open' || stat(r.id) === 'partly') return false;
  return (d.depthTop ?? 0) < 5 && (d.depthBot ?? 0) < 5 && (d.cold ?? 99) < 30;
}
// For each lift zone: is it running now (resort report), and what share of 9–16 will the wind allow?
// Lift wind limits are judged on forecast mid-mountain gusts (fallback: steady summit wind at 70% of `g`).
// Each zone has a default `gm`; the status job learns each lift's real limit from logged days (tools/calibrate.mjs),
// and a learned limit — or the highest gust a lift was seen running in — replaces the default.
const windLimit = z => z.w ?? Math.round(z.g * 0.7);
const midLimit = (r, z, zl) => {
  const cal = live?.cal?.resorts?.[r.id] || {};
  const c = zl.map(l => cal[l.n]).filter(Boolean);
  const learned = c.filter(x => x.limit != null).map(x => x.limit).sort((a, b) => a - b);
  if (learned.length) return { lim: learned[Math.floor(learned.length / 2)], src: 'learned' };
  const def = z.gm ?? Math.round(z.g * 1.1), seen = Math.max(0, ...c.map(x => x.okUpTo || 0));
  return seen > def ? { lim: seen + 1, src: 'seen' } : { lim: def, src: 'default' };
};
function zonesOpen(r, d, L) {
  const useMid = Array.isArray(d.midG) && d.midG.some(v => v != null);
  const w = useMid ? d.midG : (d.windH || []), upper = r.t - (r.t - r.b) * .3;
  // Today, with a fresh resort report, the resort knows better than the forecast: lifts it reports running stay counted
  const today = d.date === ymd(new Date()) && L && !L.closed;
  const lifts = L?.lifts || live?.resorts?.[r.id]?.im?.lifts || [];
  return r.z.map((z, zi) => {
    const zl = z.m ? lifts.filter(l => new RegExp(z.m, 'i').test(l.n))
      : r.z.length === 1 ? lifts
      : zi === 0 ? lifts.filter(l => (l.top ?? 0) >= upper) : lifts.filter(l => !((l.top ?? 0) >= upper));
    const now = L?.lifts?.length && zl.length ? zl.some(l => l.st === 'open') : null;
    const { lim, src } = useMid ? midLimit(r, z, zl) : { lim: windLimit(z), src: 'summit' };
    const shut = w.map((v, i) => v != null && v >= lim ? SKI_H[i] : null).filter(v => v != null);
    if (today && now !== false) return { ...z, now, lim, src, share: 1, shut: [], overruled: shut };
    return { ...z, now, lim, src, share: w.length ? 1 - shut.length / w.length : 1, shut, overruled: [] };
  });
}
function score(r, d) {
  if (!d) return null;
  const st = stat(r.id), L = liveOf(r.id);
  const zs = zonesOpen(r, d, L);
  const thin = L ? false : (d.depthTop ?? 0) < 15 && (d.depthBot ?? 0) < 15;
  // start from what's actually open according to the resort; fall back to total km
  // no current report: count only half the resort, and say so — a full-resort guess misled on 18 Dec 2026 (Jasná summit lifts shut)
  const baseKm = L?.kmOpen != null ? L.kmOpen : r.km * (thin ? .8 : 1) * .5;
  // wind can only stop zones that are running
  const act = zs.filter(z => z.now !== false), sAct = act.reduce((a, z) => a + z.s, 0) || 1;
  const avail = act.reduce((a, z) => a + z.s * z.share, 0) / sAct;
  const km = baseKm * avail * (st ? STATUS[st].f : 1);
  const size = cl(Math.log(1 + km) / Math.log(41));                // 4 km ≈ .43, 15 km ≈ .75, 40 km ≈ 1
  let q = .75;
  q -= Math.min(.6, d.rain * .15);
  if (d.tMaxBot != null && d.tMaxBot > 3) q -= Math.min(.45, (d.tMaxBot - 3) * .08);
  if (d.tMaxTop != null && d.tMaxTop > 2) q -= .12;
  if (d.tMinTop != null && d.tMinTop < -15) q -= .15;
  if (d.icy) q -= .2;
  const fresh = d.snow24 + .5 * Math.max(0, d.snow48 - d.snow24);
  q += Math.min(.3, fresh * .02);
  if ((L?.snowTop ?? d.depthTop ?? 0) >= 50) q += .05;
  q = cl(q);
  const vis = cl(1 - d.cloud / 100 * .5 - d.fogH / 8 * .4);
  const dr = cl(1 - (r.dh - 1) / 4.5);
  let s = 100 * (.45 * size + .33 * q + .07 * vis + .15 * dr);
  const closed = st === 'closed' || (st !== 'open' && st !== 'partly' && (L ? L.closed : noSnow(r, d)));
  if (closed) s = 0;
  return { s: Math.round(s), km: Math.round(km * 10) / 10, kmTot: L?.kmTotal ?? r.km, avail, zs, q, fresh, st, thin, L, closed };
}
// [9,10,13] -> ['9:00–11:00', '13:00–14:00']
function runs(hs) { const o = []; let a = hs[0], p = hs[0]; for (const h of hs.slice(1).concat(99)) { if (h !== p + 1) { o.push(`${a}:00–${p + 1}:00`); a = h; } p = h; } return o; }
function reasons(r, d, x) {
  const good = [], bad = [], L = x.L;
  if (x.st) (x.st === 'open' ? good : bad).push(STATUS[x.st].label);
  if (!L) bad.push('no current lift report – check the resort before driving');
  else if (Date.now() - Date.parse(L.at) > 2 * 3600e3) bad.push(`lift report from ${new Date(L.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })} – may be out of date`);
  if (L) {
    const A = L.areas || [];
    const t = L.kmListed != null && L.kmListed > L.kmOpen + 1
      ? `open now: ${L.kmOpen} km skiable from one car park (${A[0] ? 'start at ' + A[0].base + ': ' + A[0].lifts.join(', ') : ''})${A.length > 1 ? ' – the other area (' + A.slice(1).map(a => a.km + ' km from ' + a.base).join(', ') + ') isn\'t connected today' : ''}; ${L.kmListed} of ${L.kmTotal} km listed open, ${L.liftsOpen}/${L.liftsTotal} lifts`
      : `open now: ${L.kmOpen ?? '?'} of ${L.kmTotal ?? '?'} km, ${L.liftsOpen ?? '?'}/${L.liftsTotal ?? '?'} lifts`;
    if (L.closed) bad.push('closed – resort report');
    else ((L.kmOpen ?? 0) < 5 || (L.kmTotal && L.kmOpen / L.kmTotal < .3) ? bad : good).push(t);
  }
  for (const z of x.zs) if (z.now === false && r.z.length > 1) bad.push(`${z.n} closed now (resort report)`);
  const windy = x.zs.filter(z => z.now !== false && z.share < 1);
  const mid = Array.isArray(d.midG) && d.midG.some(v => v != null), wmax = Math.round(Math.max(0, ...((mid ? d.midG : d.windH) || []).filter(v => v != null)));
  const wl = mid ? 'mid-mountain gusts' : 'wind';
  for (const z of windy) {
    const run = SKI_H.filter(hh => !z.shut.includes(hh));
    const when = !run.length ? 'all day' : z.shut.length <= run.length ? runs(z.shut).join(', ') : 'most of the day – possible ' + runs(run).join(', ');
    bad.push(`${z.n}: likely stopped by wind ${when} (${wl} up to ${wmax} km/h, ${z.src === 'learned' ? 'learned' : 'est.'} limit ~${z.lim})`);
  }
  if (x.zs.some(z => z.overruled.length)) bad.push(`strong wind forecast (${wl} up to ${wmax} km/h) – the resort reports its lifts running now`);
  else if (!windy.length && (d.midG || d.windH)) good.push(wmax <= (mid ? 40 : 25) ? `calm (${wl} ${wmax} km/h)` : `${wl} ${wmax} km/h – lifts should run`);
  if (x.kmTot < 8) bad.push(`small area (${x.kmTot} km) – fine for a 1–2 h session, not a full day`);
  if (x.fresh >= 5) good.push(`~${Math.round(x.fresh)} cm fresh snow`);
  if (d.rain > 1) bad.push(`rain ${d.rain} mm`);
  if (d.icy) bad.push('likely icy after thaw');
  if (d.tMaxBot != null && d.tMaxBot > 3) bad.push(`+${d.tMaxBot}° at the bottom – soft snow`);
  else if (d.tMaxTop != null) good.push(`${d.tMinTop}…${d.tMaxTop}° on top`);
  if (d.tMinTop != null && d.tMinTop < -15) bad.push('very cold');
  if (L && (L.snowTop != null || L.snowBase != null)) good.push(`snow ${L.snowBase ?? '?'}–${L.snowTop ?? '?'} cm${L.quality ? ', ' + L.quality.toLowerCase() : ''}`);
  else if (d.depthTop >= 30) good.push(`good natural snow (${d.depthTop} cm on top)`);
  else if (x.thin) bad.push('no resort report – little natural snow');
  if (d.fogH >= 4) bad.push('fog on top');
  else if (d.cloud < 35) good.push('sunny');
  return { good, bad };
}
const col = s => s >= 65 ? 'var(--good)' : s >= 45 ? 'var(--warn)' : 'var(--bad)';

/* ---------- render ---------- */
function renderBase() {
  $('#base').innerHTML = bases.map(b => `<option value="${esc(b.id)}"${b.id === baseId ? ' selected' : ''}>${esc(b.name)}</option>`).join('');
  $('#bname').textContent = base().name;
}
function renderDays() {
  $('#days').innerHTML = dates().map((d, i) => `<button type="button" aria-pressed="${i === dayIx}" data-i="${i}">${esc(dayName(d, i))}</button>`).join('');
}
function renderSettings() {
  $('#drive').value = maxDrive; $('#drivev').textContent = fmtH(maxDrive);
  const rs = resorts.map(r => ({ ...r, dh: drive(r) })).sort((a, b) => a.dh - b.dh);
  $('#rl').innerHTML = rs.map(r => `<label${r.dh > maxDrive ? ' style="opacity:.45"' : ''}><input type="checkbox" data-id="${esc(r.id)}"${skip[r.id] ? '' : ' checked'}><span>${esc(r.name)}</span><input class="dt" type="number" inputmode="decimal" step="0.25" min="0.25" max="12" value="${r.dh}" data-dt="${esc(r.id)}" aria-label="Drive hours to ${esc(r.name)}"><em>h${r.dh > maxDrive ? ' · too far' : ''}</em><button type="button" class="x" data-del="${esc(r.id)}" aria-label="Remove ${esc(r.name)}">✕</button></label>`).join('');
}
function rows() {
  const ds = dates().map(ymd), want = ds[dayIx];
  return inRange().filter(r => !skip[r.id]).map(r => {
    const w = wx[r.id], d = w?.days?.[want];
    const all = ds.map(D => w?.days?.[D] ? score(r, w.days[D]) : null);
    return { r, d, x: d ? score(r, d) : null, all, hide: d ? !!score(r, d)?.closed : (liveOf(r.id)?.closed ?? false) };
  }).sort((a, b) => (b.x?.s ?? -1) - (a.x?.s ?? -1));
}
function renderList() {
  const rs = rows();
  if (!rs.length) { $('#list').innerHTML = '<p class="empty">No resorts within your drive limit. Raise it in Settings below.</p>'; renderPick(null, []); return; }
  const shown = rs.filter(o => !o.hide), hidden = rs.filter(o => o.hide);
  $('#list').innerHTML = shown.map(card).join('') + (hidden.length ? `<details class="hid"><summary>Closed today – ${hidden.map(o => esc(o.r.name)).join(', ')}</summary><p class="note">The resort reports itself closed, or (where there's no report) there's no snow and it hasn't been cold enough to make any. If you know better, mark it open on its card.</p>${hidden.map((o, i) => card(o, shown.length + i)).join('')}</details>` : '');
  renderPick(shown[0]?.x ? shown[0] : null, shown);
}
function card(o, i) {
  const { r, d, x, all } = o;
  const head = `<div class="rh"><div class="rk">${x ? i + 1 : '·'}</div><div class="rn"><h3>${esc(r.name)}</h3><small>${fmtH(r.dh)} drive · ${x ? `~${x.km} of ${x.kmTot} km skiable` : `${r.km} km`} · ${r.b}–${r.t} m</small></div>${x ? `<div class="sc" style="color:${col(x.s)}">${x.s}</div>` : ''}</div>`;
  const report = `https://www.google.com/search?q=${encodeURIComponent(r.name + ' snow report lifts open')}`;
  if (!x) return `<article class="r">${head}<p class="note">${busy ? 'Loading…' : 'No forecast yet – tap Update.'}</p></article>`;
  const { good, bad } = reasons(r, d, x);
  const ds = dates();
  const trend = all.map((s, j) => `<div class="${j === dayIx ? 'on' : ''}">${esc(shortDay(ds[j], j))}<b style="color:${s ? col(s.s) : 'inherit'}">${s ? s.s : '–'}</b></div>`).join('');
  const w = wx[r.id], t = v => v == null ? '–' : esc(v);
  const tbl = `<div class="scroll"><table><thead><tr><th>Day</th><th>Top °C</th><th>Bottom max</th><th>Gusts top</th><th>Skiable km</th><th>New snow 24h</th><th>Rain</th><th>Sky</th><th>Snow top</th></tr></thead><tbody>${ds.map((dd, j) => { const z = w.days[ymd(dd)]; return z ? `<tr><td>${esc(shortDay(dd, j))}</td><td>${t(z.tMinTop)} / ${t(z.tMaxTop)}</td><td>${t(z.tMaxBot)}</td><td>${t(z.gust)}</td><td>${(() => { const y = score(r, z); return y ? y.km : '–'; })()}</td><td>${t(z.snow24)} cm</td><td>${t(z.rain)}</td><td>${esc(sky(z.code))}</td><td>${t(z.depthTop)} cm</td></tr>` : ''; }).join('')}</tbody></table></div>`;
  return `<article class="r">${head}
  <div class="sbar"><i style="width:${x.s}%;background:${col(x.s)}"></i></div>
  <div class="chips">${bad.map(s => `<span class="chip b">${esc(s)}</span>`).join('')}${good.map(s => `<span class="chip">${esc(s)}</span>`).join('')}</div>
  <div class="zones">${x.zs.map(z => `<div><span>${esc(z.n)}</span><i><b style="width:${z.now === false ? 100 : Math.round(z.share * 100)}%;background:${z.now === false ? 'var(--bad)' : z.share >= .99 ? 'var(--good)' : z.share > 0 ? 'var(--warn)' : 'var(--bad)'}"></b></i><em>${z.now === false ? 'closed now' : z.share >= .99 ? 'should run' : z.share > 0 ? 'wind: part of day' : 'wind: closed'}</em></div>`).join('')}</div>
  <div class="trend" aria-label="Score by day">${trend}</div>
  ${x.L?.lifts ? `<details class="more"><summary>Lifts right now (${x.L.lifts.filter(l => l.st === 'open').length}/${x.L.lifts.length} open)</summary><ul class="lifts">${x.L.lifts.map(l => `<li class="${l.st === 'open' ? 'on' : ''}">${l.st === 'open' ? '●' : '○'} ${esc(l.n)}${l.top ? ` <small>${esc(l.bot)}–${esc(l.top)} m</small>` : ''}</li>`).join('')}</ul></details>` : ''}
  <details class="more"><summary>Forecast details</summary>${tbl}
  <p class="note">Freezing level ${d.fz != null ? esc(d.fz) + ' m' : '–'}. "Snow top" is the weather model's natural snow. ${x.L ? `Resort report ${esc(x.L.date)}; future days assume today's open runs.` : 'No resort report available for this resort.'}</p></details>
  <div class="row st"><label for="st-${esc(r.id)}">Slopes today</label><select id="st-${esc(r.id)}" data-st="${esc(r.id)}">${[['', 'Not checked – assume open'], ['open', 'Open'], ['partly', 'Partly open'], ['closed', 'Closed']].map(([v, l]) => `<option value="${v}"${(x.st || '') === v ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
  <div class="links"><a href="${report}" target="_blank" rel="noopener">Live snow report & lifts ↗</a><a href="https://www.google.com/maps/dir/?api=1&destination=${r.lat},${r.lon}" target="_blank" rel="noopener">Directions ↗</a></div>
  </article>`;
}
function renderPick(o, rs) {
  const d = dates()[dayIx], dn = dayIx < 2 ? dayName(d, dayIx).toLowerCase() : 'on ' + dayName(d, dayIx);
  if (!o) {
    $('#pick').innerHTML = `<div class="lbl">${busy ? 'Checking resorts…' : 'Tap Update for a live recommendation'}</div><div class="big">—</div><div class="why">Pulls the live mountain forecast and snow model for every resort within your drive limit and ranks them.</div>`;
    return;
  }
  const { good, bad } = reasons(o.r, o.d, o.x);
  const second = rs[1]?.x ? rs[1] : null;
  // best day in the next days for the winner
  const bestDay = o.all.reduce((b, s, j) => s && (!b || s.s > b.s) ? { s: s.s, j } : b, null);
  const ds = dates();
  const tip = bestDay && bestDay.j !== dayIx && bestDay.s - o.x.s >= 8 ? ` · ${esc(dayName(ds[bestDay.j], bestDay.j))} looks better there (${bestDay.s})` : '';
  $('#pick').innerHTML = `<div class="lbl">Best bet ${esc(dn)} from ${esc(base().name)}</div><div class="big">${esc(o.r.name)}</div>
  <div class="why"><span class="score">${o.x.s}<small>/100</small></span>~${o.x.km} km skiable · ${esc(fmtH(o.r.dh))} drive · ${esc([...bad, ...good].slice(0, 2).join(' · '))}</div>
  <div class="alt">${second ? `Runner-up: ${esc(second.r.name)} (${second.x.s})` : ''}${tip}</div>`;
}
function renderStamp() {
  if (!lastRun) { $('#stamp').textContent = ''; return; }
  const m = Math.round((Date.now() - lastRun) / 60000);
  $('#stamp').textContent = `Forecast updated ${m < 1 ? 'just now' : m < 60 ? m + ' min ago' : Math.round(m / 60) + ' h ago'}${m > 180 ? ' – tap Update for fresh data' : ''}${live?.at ? ` · lift & slope status from ${new Date(live.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : ''}`;
}
const renderAll = () => { renderBase(); renderDays(); renderSettings(); renderList(); renderStamp(); };

/* ---------- update ---------- */
async function update() {
  if (busy) return;
  busy = true; $('#go').disabled = true; $('#go').textContent = 'Checking…'; $('#msg').textContent = '';
  try {
    const list = inRange().filter(r => !skip[r.id]);
    if (!list.length) throw new Error('No resorts within your drive limit.');
    const liveP = fetch(LIVE_URL + '?t=' + Math.floor(Date.now() / 6e5)).then(r => r.ok ? r.json() : null).catch(() => null);
    const tops = await meteo(list, 't');
    const bots = await meteo(list, 'b');
    const mids = await meteo(list, 'mid');
    list.forEach((r, i) => { if (tops[i]?.hourly && bots[i]?.hourly) wx[r.id] = { t: Date.now(), days: summarise(tops[i], bots[i], mids[i]) }; });
    ls.set('wx2', wx);
    const lv = await liveP; if (lv?.resorts) { live = lv; ls.set('live', live); }
    lastRun = Date.now(); ls.set('lastRun', lastRun);
  } catch (e) {
    $('#msg').textContent = (navigator.onLine === false ? 'You seem to be offline. ' : '') + (e.message || 'Update failed.') + (lastRun ? ' Showing the last results.' : '');
  }
  busy = false; $('#go').disabled = false; $('#go').textContent = 'Update – tell me where to go';
  renderList(); renderStamp();
}

/* ---------- places ---------- */
async function geocode(name) {
  const res = await fetch('https://geocoding-api.open-meteo.com/v1/search?count=6&language=en&name=' + encodeURIComponent(name));
  const j = await res.json();
  return j.results || [];
}
function useGps() {
  if (!navigator.geolocation) { $('#msg').textContent = 'This browser cannot share your location.'; return; }
  $('#gps').disabled = true; $('#gps').textContent = 'Locating…';
  navigator.geolocation.getCurrentPosition(p => {
    bases = bases.filter(b => b.id !== 'gps');
    bases.unshift({ id: 'gps', name: 'My location', lat: p.coords.latitude, lon: p.coords.longitude });
    baseId = 'gps'; ls.set('bases', bases); ls.set('base', baseId);
    $('#gps').disabled = false; $('#gps').textContent = 'Use my current location';
    renderAll(); update();
  }, err => {
    $('#gps').disabled = false; $('#gps').textContent = 'Use my current location';
    $('#msg').textContent = 'Location not available (' + (err.message || 'permission denied') + '). Pick a place from the list instead.';
  }, { enableHighAccuracy: false, timeout: 15000, maximumAge: 600000 });
}

/* ---------- events ---------- */
$('#go').addEventListener('click', update);
$('#gps').addEventListener('click', useGps);
$('#base').addEventListener('change', e => { baseId = e.target.value; ls.set('base', baseId); renderAll(); if (baseId === 'gps') useGps(); else update(); });
$('#days').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; dayIx = +b.dataset.i; ls.set('day', dayIx); renderDays(); renderList(); });
$('#drive').addEventListener('input', e => { maxDrive = +e.target.value; ls.set('drive2', maxDrive); $('#drivev').textContent = fmtH(maxDrive); renderSettings(); renderList(); });
$('#rl').addEventListener('change', e => { const id = e.target.dataset.id; if (!id) return; if (e.target.checked) delete skip[id]; else skip[id] = 1; ls.set('skip', skip); renderList(); });
$('#rl').addEventListener('click', e => { const id = e.target.dataset?.del; if (!id) return; e.preventDefault(); resorts = resorts.filter(r => r.id !== id); ls.set('resorts', resorts); renderSettings(); renderList(); });
$('#addbase').addEventListener('click', async () => {
  const q = $('#newbase').value.trim(); if (!q) return;
  try {
    const g = (await geocode(q))[0]; if (!g) throw 0;
    const id = 'b' + Date.now();
    bases.push({ id, name: g.name, lat: g.latitude, lon: g.longitude });
    baseId = id; ls.set('bases', bases); ls.set('base', baseId); $('#newbase').value = '';
    renderAll(); update();
  } catch (e) { $('#newbase').value = ''; $('#newbase').placeholder = 'Couldn\'t find that – try again'; }
});
let found = [];
$('#addres').addEventListener('click', async () => {
  const q = $('#newres').value.trim(); if (!q) return;
  try { found = await geocode(q); } catch (e) { found = []; }
  $('#resfound').innerHTML = found.length
    ? '<p class="note">Pick the right place, then set its lift altitudes:</p>' + found.map((g, i) => `<button type="button" data-g="${i}">${esc(g.name)} · ${esc(g.admin1 || '')} ${esc(g.country_code || '')} · ${esc(g.elevation ?? '?')} m</button>`).join('')
    : '<p class="note">Nothing found – try the village name.</p>';
});
$('#resfound').addEventListener('click', e => {
  const i = e.target.dataset?.g; if (i == null) return;
  const g = found[+i];
  const b = Math.round(g.elevation || 800);
  $('#resfound').innerHTML = `<div class="row"><label>Bottom m <input type="text" inputmode="numeric" id="nb" value="${b}" style="max-width:110px"></label><label>Top m <input type="text" inputmode="numeric" id="nt" value="${b + 500}" style="max-width:110px"></label><button class="btn2" type="button" id="saveres">Add ${esc(g.name)}</button></div>`;
  $('#saveres').onclick = () => {
    const nb = parseInt($('#nb').value, 10) || b, nt = parseInt($('#nt').value, 10) || b + 500;
    resorts.push({ id: 'r' + Date.now(), name: $('#newres').value.trim() || g.name, c: g.country_code || '', lat: g.latitude, lon: g.longitude, b: Math.min(nb, nt), t: Math.max(nb, nt), km: 10, z: Z(.4, 75) });
    ls.set('resorts', resorts); $('#newres').value = ''; $('#resfound').innerHTML = '';
    renderSettings(); renderList();
  };
});
$('#list').addEventListener('change', e => { const id = e.target.dataset?.st; if (!id) return; if (e.target.value) status[id] = { v: e.target.value, t: Date.now() }; else delete status[id]; ls.set('status', status); renderList(); });
$('#rl').addEventListener('change', e => { const id = e.target.dataset?.dt; if (!id) return; const h = parseFloat(e.target.value); if (!(h > 0)) return; (myDrive[baseId] ||= {})[id] = h; ls.set('myDrive', myDrive); renderSettings(); renderList(); });
setInterval(renderStamp, 60000);
renderAll();
// auto-refresh on open if data is older than 1 hour
if (!lastRun || Date.now() - lastRun > 3600000) update();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

// Test hook: only active when the test runner sets window.__SKI_TEST__ before loading the app.
if (window.__SKI_TEST__) Object.assign(window.__SKI_TEST__, {
  RES0, DRIVE0, Z, SKI_H, summarise, score, reasons, runs, zonesOpen, liveOf, noSnow, drive, rows, update, esc,
  get: () => ({ resorts, live, wx, status, baseId, maxDrive, dayIx, myDrive, skip, lastRun }),
  set(o) {
    if ('live' in o) live = o.live; if ('wx' in o) wx = o.wx; if ('status' in o) status = o.status; if ('baseId' in o) baseId = o.baseId;
    if ('maxDrive' in o) maxDrive = o.maxDrive; if ('dayIx' in o) dayIx = o.dayIx; if ('myDrive' in o) myDrive = o.myDrive; if ('skip' in o) skip = o.skip;
    renderAll();
  }
});
}
