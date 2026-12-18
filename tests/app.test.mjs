// Behaviour tests for the ranking app, written from the agreed specification:
//  - rank by what you can actually ski: live open km, minus lift zones the wind will stop, on good snow, for the drive
//  - resorts that report themselves closed (or with no snow and no snowmaking weather) are hidden
//  - Jasná: A1 Funitel (north) keeps running in strong wind, A2 Kosodrevina–Chopok (south) stops around 60 km/h
//  - Stuhleck: Steinbachalm stops around 65 km/h, the rest keeps running
//  - small areas are flagged as short-session only; drive time and drive limit count
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { loadApp, cards, hidden, sr, day } from './helpers.mjs';
import { closeAll } from './helpers.mjs';
test.after(closeAll);

const RES_IDS = ['matra', 'donovaly', 'jasna', 'ruzomberok', 'vratna', 'strbske', 'lomnica', 'stuhleck', 'monich', 'maribor', 'rogla', 'kope', 'weinebene', 'klippitz', 'petzen', 'krvavec', 'gerlitzen', 'bkk', 'turrach', 'kgora', 'nassfeld'];
const only = (...ids) => Object.fromEntries(RES_IDS.filter(i => !ids.includes(i)).map(i => [i, 1]));
const live = (resorts) => ({ at: new Date().toISOString(), resorts, errors: {} });
// mid-mountain gusts g (km/h) on day +1 (or `day`), with a matching summit wind; model summit gusts run far higher
const windy = (g, hours = [9, 10, 11, 12, 13, 14, 15, 16], day = 1) => (id, which) => (D, h, off) => (off === day && hours.includes(h) ? (which === 'mid' ? { gust: g } : which === 'top' ? { wind: Math.round(g / 2), gust: Math.round(g * 1.6) } : {}) : {});
async function run(opts) { const ctx = await loadApp(opts); await ctx.T.update(); return ctx; }

describe('Jasná wind model (A1 Funitel vs A2 Kosodrevina–Chopok)', () => {
  test('70 km/h mid-mountain gusts: A2 stopped all day, A1 Funitel keeps running', async () => {
    const ctx = await run({ storage: { skip: only('jasna'), day: 1 }, weather: windy(70), live: live({ jasna: sr({ kmOpen: 26, kmTotal: 52.1 }) }) });
    const [c] = cards(ctx);
    assert.ok(c.chips.some(t => t.startsWith('A2 Kosodrevina–Chopok (south): likely stopped by wind all day')), c.chips.join(' | '));
    assert.ok(!c.chips.some(t => t.startsWith('A1')), 'A1 Funitel must not be reported as stopped at 72 km/h');
    assert.match(c.zones.find(z => z.startsWith('A1')), /should run/);
    ctx.close();
  });
  test('only A1 is labelled A1, and A2 is the southern Kosodrevina lift', async () => {
    const ctx = await loadApp();
    const z = ctx.T.RES0.find(r => r.id === 'jasna').z;
    assert.match(z.find(x => x.n.startsWith('A1')).n, /Funitel/);
    assert.match(z.find(x => x.n.startsWith('A2')).n, /Kosodrevina/);
    assert.ok(z.find(x => x.n.startsWith('A1')).g > z.find(x => x.n.startsWith('A2')).g, 'Funitel tolerates more wind than A2');
    ctx.close();
  });
  test('wind window wording lists the hours the lift may still run', async () => {
    const ctx = await run({ storage: { skip: only('jasna'), day: 1 }, weather: windy(70, [9, 10, 11, 12, 14, 15, 16]), live: live({ jasna: sr() }) });
    const chip = cards(ctx)[0].chips.find(t => t.startsWith('A2'));
    assert.match(chip, /most of the day – possible 13:00–14:00/);
    assert.match(chip, /mid-mountain gusts up to 70 km\/h, est. limit ~65/);
    ctx.close();
  });
  test('short gusty spell is reported as those hours, not "most of the day"', async () => {
    const ctx = await run({ storage: { skip: only('jasna'), day: 1 }, weather: windy(70, [11, 12]), live: live({ jasna: sr() }) });
    assert.match(cards(ctx)[0].chips.find(t => t.startsWith('A2')), /stopped by wind 11:00–13:00/);
    ctx.close();
  });
  test('calm day: no zone reported as stopped', async () => {
    const ctx = await run({ storage: { skip: only('jasna'), day: 1 }, weather: windy(20), live: live({ jasna: sr() }) });
    const c = cards(ctx)[0];
    assert.ok(!c.chips.some(t => /stopped by wind/.test(t)));
    assert.ok(c.chips.some(t => /lifts should run|calm/.test(t)));
    ctx.close();
  });
});

describe('Stuhleck lift-by-lift status', () => {
  const imLifts = steinbach => ({ lifts: [
    { n: '[A] Stuhleckbahn', st: 'open', top: 1320, bot: 782 }, { n: '[D] Weißenelfbahn', st: 'open', top: 1639, bot: 1301 },
    { n: '[C] Steinbachalmbahn', st: steinbach, top: 1774, bot: 1355 }], kmOpen: 14, kmTotal: 25.9, liftsOpen: 3, liftsTotal: 3 });
  test('Steinbachalm stops at 100 km/h mid-mountain gusts, main slopes keep running', async () => {
    const ctx = await run({ storage: { skip: only('stuhleck'), day: 1 }, weather: windy(100), live: live({ stuhleck: { ...sr({ kmOpen: 14, kmTotal: 25.9 }), im: imLifts('open') } }) });
    const c = cards(ctx)[0];
    assert.ok(c.chips.some(t => t.startsWith('Steinbachalm: likely stopped by wind')));
    assert.match(c.zones.find(z => z.startsWith('Main')), /should run/);
    ctx.close();
  });
  test('Steinbachalm already closed by the resort: reported as closed, not counted twice', async () => {
    const L = s => live({ stuhleck: { ...sr({ kmOpen: 14, kmTotal: 25.9 }), im: imLifts(s) } });
    const a = await run({ storage: { skip: only('stuhleck'), day: 1 }, weather: windy(100), live: L('closed') });
    const ca = cards(a)[0];
    assert.ok(ca.chips.includes('Steinbachalm closed now (resort report)'));
    assert.ok(!ca.chips.some(t => t.startsWith('Steinbachalm: likely stopped')));
    // with the zone already closed, the open km are all on the main slopes, which wind doesn't stop
    assert.match(ca.sub, /~14 of 25.9 km skiable/);
    a.close();
  });
});

describe('forecast wind vs what the resort reports (Stuhleck, 18 Dec 2026)', () => {
  const imOpen = { lifts: [{ n: '[A] Stuhleckbahn', st: 'open', top: 1320, bot: 782 }, { n: '[D] Weißenelfbahn', st: 'open', top: 1639, bot: 1301 }, { n: '[C] Steinbachalmbahn', st: 'open', top: 1774, bot: 1355 }], kmOpen: 18.7, kmTotal: 25.9, liftsOpen: 5, liftsTotal: 11 };
  // the real model output that day: summit gusts 102–130 km/h, sustained 28–41 km/h; every main lift was running
  const realDay = (off) => (id, which) => (D, h) => h >= 9 && h <= 16 ? (which === 'top' ? { wind: [28, 32, 39, 41, 41, 42, 40, 37][h - 9], gust: [104, 113, 125, 127, 130, 102, 102, 108][h - 9] } : which === 'mid' ? { gust: 78 } : {}) : {};
  test('huge summit gusts but moderate mid-mountain gusts: no lift predicted closed', async () => {
    const ctx = await run({ storage: { skip: only('stuhleck'), day: 1 }, weather: realDay(1), live: live({ stuhleck: { ...sr({ kmOpen: 18.7, kmTotal: 25.9 }), im: imOpen } }) });
    const c = cards(ctx)[0];
    assert.ok(!c.chips.some(t => /stopped by wind/.test(t)), c.chips.join(' | '));
    assert.match(c.sub, /~18.7 of 25.9 km skiable/);
    ctx.close();
  });
  test('today: lifts the resort reports running are trusted over a windy forecast', async () => {
    const ctx = await run({ storage: { skip: only('stuhleck'), day: 0 }, weather: windy(110, undefined, 0), live: live({ stuhleck: { ...sr({ kmOpen: 18.7, kmTotal: 25.9 }), im: imOpen } }) });
    const c = cards(ctx)[0];
    assert.match(c.sub, /~18.7 of 25.9 km skiable/, 'all open km counted today');
    assert.ok(c.chips.some(t => /strong wind forecast.*reports its lifts running now/.test(t)), 'but you are warned');
    assert.ok(!c.chips.some(t => /stopped by wind/.test(t)));
    ctx.close();
  });
  test('tomorrow: the same windy forecast does predict closures', async () => {
    const ctx = await run({ storage: { skip: only('stuhleck'), day: 1 }, weather: windy(110), live: live({ stuhleck: { ...sr({ kmOpen: 18.7, kmTotal: 25.9 }), im: imOpen } }) });
    assert.ok(cards(ctx)[0].chips.some(t => /Steinbachalm: likely stopped by wind/.test(t)));
    ctx.close();
  });
});

describe('Jasná with its own lift-by-lift status (18 Dec 2026: summit lifts shut)', () => {
  const L = (st, n) => ({ n, st, top: 2004, bot: 1349 });
  const im = { lifts: [L('closed', 'A1 Priehyba - Chopok'), L('closed', 'A2 Kosodrevina - Chopok'), L('closed', 'A3 Grand - Brhliská'), L('open', 'A5 Krupová - Kosodrevina'), L('open', 'B2 Záhradky - Priehyba'), L('open', 'B3 Biela Púť - Koliesko'), L('open', 'B6 Srdiečko - Kosodrevina')], kmOpen: 17.3, kmTotal: 52.1, liftsOpen: 4, liftsTotal: 7 };
  test('summit lifts reported closed: shown as closed, km from the open slopes only', async () => {
    const ctx = await run({ storage: { skip: only('jasna'), day: 0 }, live: live({ jasna: { ...sr({ kmOpen: 26, kmTotal: 52.1, reportDate: '16 Dec 2026' }), im } }) });
    const c = cards(ctx)[0];
    assert.ok(c.chips.includes('A1 Funitel Priehyba–Chopok (north, wind-resistant) closed now (resort report)'), c.chips.join(' | '));
    assert.ok(c.chips.includes('A2 Kosodrevina–Chopok (south) closed now (resort report)'));
    assert.match(c.sub, /~17.3 of 52.1 km skiable/, 'uses the live lift-by-lift km, not the 2-day-old snow report');
    assert.ok(c.chips.some(t => t.startsWith('open now: 17.3 of 52.1 km, 4/7 lifts')));
    ctx.close();
  });
});

test('Jasná: reachable km used, with the listed-open figure shown for comparison', async () => {
  const im = { lifts: [{ n: 'A1 Priehyba - Chopok', st: 'closed' }, { n: 'A5 Krupová - Kosodrevina', st: 'open' }], kmOpen: 6.1, kmAll: 9.7, kmListed: 33.2, reachable: true, kmTotal: 52.8, liftsOpen: 5, liftsTotal: 21,
    areas: [{ km: 6.1, base: 'Záhradky', lifts: ['B2', 'B3', 'B8'] }, { km: 3.6, base: 'Krupová', lifts: ['A5', 'B6'] }] };
  const ctx = await run({ storage: { skip: only('jasna'), day: 0 }, live: live({ jasna: { ...sr(), im } }) });
  const c = cards(ctx)[0];
  assert.match(c.sub, /~6.1 of 52.8 km skiable/);
  assert.ok(c.chips.includes("open now: 6.1 km skiable from one car park (start at Záhradky: B2, B3, B8) – the other area (3.6 km from Krupová) isn't connected today; 33.2 of 52.8 km listed open, 5/21 lifts"), c.chips.join(' | '));
  ctx.close();
});

describe('no current report', () => {
  test('never claims the whole resort: half the km and a clear warning', async () => {
    const ctx = await run({ storage: { skip: only('jasna') }, live: null });
    const c = cards(ctx)[0];
    assert.match(c.sub, /~2[0-9](\.\d)? of 49 km skiable/, c.sub);
    assert.ok(c.chips.includes('no current lift report – check the resort before driving'));
    ctx.close();
  });
  test('an old (but not stale) report says how old it is', async () => {
    const lv = { ...live({ jasna: sr() }), at: new Date(Date.now() - 5 * 3600e3).toISOString() };
    const ctx = await run({ storage: { skip: only('jasna') }, live: lv });
    assert.ok(cards(ctx)[0].chips.some(t => /^lift report from \d\d:\d\d – may be out of date/.test(t)));
    ctx.close();
  });
});

describe('learned wind limits', () => {
  const imJ = { lifts: [{ n: 'A1 Priehyba - Chopok', st: 'open', top: 2004 }, { n: 'A2 Kosodrevina - Chopok', st: 'open', top: 2004 }, { n: 'A5 Krupová - Kosodrevina', st: 'open', top: 1488 }], kmOpen: 30, kmTotal: 52.8, liftsOpen: 3, liftsTotal: 3 };
  const withCal = cal => ({ ...live({ jasna: { ...sr(), im: imJ } }), cal: { at: '', n: 99, resorts: { jasna: cal } } });
  test('a learned limit replaces the estimate', async () => {
    const ctx = await run({ storage: { skip: only('jasna'), day: 1 }, weather: windy(60), live: withCal({ 'A2 Kosodrevina - Chopok': { limit: 55, okUpTo: 52, n: 40, closed: 9, acc: 0.93 } }) });
    assert.ok(cards(ctx)[0].chips.some(t => /^A2 .*learned limit ~55/.test(t)), cards(ctx)[0].chips.join(' | '));
    ctx.close();
  });
  test('a lift seen running in stronger gusts raises its limit', async () => {
    const a = await run({ storage: { skip: only('jasna'), day: 1 }, weather: windy(80), live: withCal({}) });
    assert.ok(cards(a)[0].chips.some(t => t.startsWith('A1')), 'default 72: A1 predicted stopped at 80');
    a.close();
    const b = await run({ storage: { skip: only('jasna'), day: 1 }, weather: windy(80), live: withCal({ 'A1 Priehyba - Chopok': { okUpTo: 86, n: 12, closed: 0 } }) });
    assert.ok(!cards(b)[0].chips.some(t => t.startsWith('A1')), 'seen running at 86: not stopped at 80');
    b.close();
  });
});

describe('live resort reports', () => {
  test('a resort that reports itself closed is hidden from the ranking', async () => {
    const ctx = await run({ storage: { skip: only('jasna', 'donovaly', 'ruzomberok') }, live: live({ jasna: sr(), donovaly: sr(), ruzomberok: sr({ open: false, statusText: 'Ski resort closed', kmOpen: 0, liftsOpen: 0 }) }) });
    assert.deepEqual(hidden(ctx), ['Skipark Ružomberok']);
    assert.ok(!cards(ctx).some(c => c.name === 'Skipark Ružomberok'));
    ctx.close();
  });
  test('0 lifts open counts as closed', async () => {
    const ctx = await run({ storage: { skip: only('stuhleck', 'monich') }, live: live({ stuhleck: sr(), monich: { im: { lifts: [], kmOpen: 0, kmTotal: 0, liftsOpen: 0, liftsTotal: 7 } } }) });
    assert.deepEqual(hidden(ctx), ['Mönichkirchen–Mariensee']);
    ctx.close();
  });
  test('ranking follows open km when everything else is equal', async () => {
    // Donovaly and Stuhleck are both 3 h from Budapest
    const ctx = await run({ storage: { skip: only('donovaly', 'stuhleck') }, live: live({ donovaly: sr({ kmOpen: 1.2, kmTotal: 11 }), stuhleck: sr({ kmOpen: 14, kmTotal: 25.9 }) }) });
    assert.deepEqual(cards(ctx).map(c => c.name), ['Stuhleck (Semmering)', 'Donovaly']);
    assert.match(cards(ctx)[1].chips.join(' '), /open now: 1.2 of 11 km/);
    ctx.close();
  });
  test('the card shows open km, lifts and snow from the report', async () => {
    const ctx = await run({ storage: { skip: only('jasna') }, live: live({ jasna: sr({ kmOpen: 26, kmTotal: 52.1, liftsOpen: 10, liftsTotal: 20, snowBase: 30, snowTop: 60 }) }) });
    const c = cards(ctx)[0];
    assert.ok(c.chips.includes('open now: 26 of 52.1 km, 10/20 lifts'));
    assert.ok(c.chips.some(t => t.startsWith('snow 30–60 cm')));
    assert.match(c.sub, /of 52.1 km skiable/);
    ctx.close();
  });
  test('a stale report (older than 12 hours) is not trusted', async () => {
    const old = { ...live({ ruzomberok: sr({ open: false, liftsOpen: 0, kmOpen: 0 }) }), at: new Date(Date.now() - 20 * 3600e3).toISOString() };
    const ctx = await run({ storage: { skip: only('ruzomberok') }, live: old });
    assert.deepEqual(hidden(ctx), [], 'yesterday\'s "closed" must not hide the resort today');
    ctx.close();
  });
  test('without a report: no natural snow and no snowmaking weather -> hidden', async () => {
    const warm = () => () => ({ temp: 5, depth: 0 });
    const ctx = await run({ storage: { skip: only('matra') }, weather: warm, live: live({}) });
    assert.deepEqual(hidden(ctx), ['Mátraszentistván']);
    ctx.close();
  });
  test('without a report: cold enough to make snow -> shown, flagged as small', async () => {
    const ctx = await run({ storage: { skip: only('matra') }, weather: () => () => ({ temp: -6, depth: 0 }), live: live({}) });
    const c = cards(ctx)[0];
    assert.equal(c.name, 'Mátraszentistván');
    assert.ok(c.chips.some(t => t.startsWith('small area')));
    ctx.close();
  });
});

describe('weather and snow quality', () => {
  const base = { storage: { skip: only('stuhleck'), day: 1 }, live: live({ stuhleck: sr() }) };
  const scoreWith = async at => { const ctx = await run({ ...base, weather: () => at }); const s = cards(ctx)[0].score; ctx.close(); return s; };
  test('rain lowers the score', async () => {
    assert.ok(await scoreWith((D, h, off) => off === 1 && h >= 9 && h <= 16 ? { rain: 2 } : {}) < await scoreWith(() => ({})));
  });
  test('warm bottom station (soft snow) lowers the score', async () => {
    assert.ok(await scoreWith((D, h, off) => off === 1 ? { temp: 8 } : {}) < await scoreWith(() => ({})));
  });
  test('fresh snow overnight raises the score', async () => {
    assert.ok(await scoreWith((D, h, off) => off === 0 && h >= 20 ? { snow: 3 } : {}) > await scoreWith(() => ({})));
  });
  test('the selected day uses that day\'s forecast', async () => {
    const ctx = await run({ ...base, weather: windy(130) });            // windy only on day +1
    const d1 = cards(ctx)[0].score;
    ctx.$$('#days button')[2].click();
    const d2 = cards(ctx)[0].score;
    assert.ok(d2 > d1, `calm day +2 (${d2}) should beat windy day +1 (${d1})`);
    ctx.close();
  });
});

describe('drive time and settings', () => {
  test('resorts beyond the drive limit are not checked', async () => {
    const ctx = await run({ storage: { drive2: 2 }, live: live({}) });
    const names = cards(ctx).map(c => c.name);
    assert.deepEqual(names, ['Mátraszentistván']);
    assert.ok(!ctx.calls.some(u => u.includes('api.open-meteo.com') && u.includes('48.955')), 'Jasná must not be fetched');
    ctx.close();
  });
  test('a corrected drive time is used and remembered', async () => {
    const ctx = await run({ storage: { skip: only('jasna') }, live: live({ jasna: sr() }) });
    const inp = ctx.$('[data-dt=jasna]'); inp.value = '4.5'; inp.dispatchEvent(new ctx.w.Event('change', { bubbles: true }));
    assert.equal(JSON.parse(ctx.w.localStorage.getItem('ski.myDrive')).bud.jasna, 4.5);
    assert.equal(cards(ctx).length, 0, 'at 4.5 h Jasná is beyond the 4 h default limit');
    ctx.close();
  });
  test('Nagypáli start point uses its own drive times', async () => {
    const ctx = await loadApp({ storage: { base: 'nag' } });
    assert.equal(ctx.T.drive({ id: 'maribor', lat: 46.53, lon: 15.6 }), 2);
    ctx.close();
  });
  test('marking a resort closed hides it; partly open reduces its km', async () => {
    const ctx = await run({ storage: { skip: only('stuhleck', 'jasna') }, live: live({ stuhleck: sr({ kmOpen: 20 }), jasna: sr({ kmOpen: 20 }) }) });
    const sel = ctx.$('[data-st=jasna]'); sel.value = 'partly'; sel.dispatchEvent(new ctx.w.Event('change', { bubbles: true }));
    assert.match(cards(ctx).find(c => c.name.startsWith('Jasná')).sub, /~12 of/);
    ctx.$('[data-st=jasna]').value = 'closed'; ctx.$('[data-st=jasna]').dispatchEvent(new ctx.w.Event('change', { bubbles: true }));
    assert.ok(hidden(ctx).some(n => n.startsWith('Jasná')));
    ctx.close();
  });
  test('an expired marker (older than 2 days) is ignored', async () => {
    const ctx = await run({ storage: { skip: only('jasna'), status: { jasna: { v: 'closed', t: Date.now() - 3 * 864e5 } } }, live: live({ jasna: sr() }) });
    assert.equal(hidden(ctx).length, 0);
    ctx.close();
  });
});

describe('robustness', () => {
  test('forecast daily limit: clear message, no crash', async () => {
    const ctx = await run({ meteo: { status: 429, body: { error: true, reason: 'Daily API request limit exceeded. Please try again tomorrow.' } } });
    assert.match(ctx.$('#msg').textContent, /daily limit/);
    assert.equal(ctx.$('#go').disabled, false);
    ctx.close();
  });
  test('offline: clear message, last results kept', async () => {
    const ok = await run({ storage: { skip: only('jasna') }, live: live({ jasna: sr() }) });
    const saved = Object.fromEntries(['wx2', 'live', 'skip', 'lastRun'].map(k => [k, JSON.parse(ok.w.localStorage.getItem('ski.' + k))]));
    ok.close();
    const ctx = await run({ storage: saved, offline: true });
    assert.match(ctx.$('#msg').textContent, /Showing the last results/);
    assert.equal(cards(ctx).length, 1);
    ctx.close();
  });
  test('missing live data still ranks from the forecast', async () => {
    const ctx = await run({ storage: { skip: only('jasna', 'stuhleck') }, live: null });
    assert.equal(cards(ctx).length, 2);
    ctx.close();
  });
  test('text from outside is never rendered as HTML', async () => {
    const evil = '<img src=x onerror="window.__pwned=1">';
    const ctx = await run({ storage: { skip: only('jasna') }, live: live({ jasna: sr({ quality: evil, reportDate: evil }) }) });
    assert.equal(ctx.$('#list img'), null);
    assert.equal(ctx.w.__pwned, undefined);
    ctx.close();
  });
  test('settings saved by older versions still load', async () => {
    const old = [{ id: 'stuhleck', name: 'Stuhleck', c: 'AT', lat: 47.58, lon: 15.79, b: 780, t: 1774 }];
    const ctx = await loadApp({ storage: { resorts: old } });
    const r = ctx.T.get().resorts.find(x => x.id === 'stuhleck');
    assert.ok(r.km > 0 && r.z.length === 2);
    ctx.close();
  });
  test('the recommendation names the top-ranked open resort', async () => {
    const ctx = await run({ storage: { skip: only('donovaly', 'stuhleck') }, live: live({ donovaly: sr({ kmOpen: 1 }), stuhleck: sr({ kmOpen: 14 }) }) });
    assert.match(ctx.$('#pick .big').textContent, /Stuhleck/);
    ctx.close();
  });
});
