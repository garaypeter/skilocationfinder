// Unit tests: data integrity, forecast summary, helpers, and the status collector's parsers.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { loadApp, location, day } from './helpers.mjs';
import { calibrate } from '../tools/calibrate.mjs';
import { observations, resortsFromApp } from '../tools/collect.mjs';
import { closeAll } from './helpers.mjs';
test.after(closeAll);
import { RESORTS, parseSkiresort, parseIntermaps, parseTmrLifts, parseTmrSlopes, reachable } from '../tools/collect.mjs';

const ctx = await loadApp();
const { RES0, DRIVE0, SKI_H, summarise, runs, esc } = ctx.T;

describe('resort data', () => {
  test('ids are unique', () => assert.equal(new Set(RES0.map(r => r.id)).size, RES0.length));
  for (const r of RES0) test(`${r.id}: sane numbers and zones`, () => {
    assert.ok(r.lat > 45 && r.lat < 50 && r.lon > 12 && r.lon < 22, 'coordinates in Central Europe');
    assert.ok(r.b > 200 && r.t > r.b && r.t < 2700, 'bottom below top');
    assert.ok(r.km > 0 && r.km < 200);
    assert.ok(Math.abs(r.z.reduce((a, z) => a + z.s, 0) - 1) < 1e-9, 'zone shares add up to 1');
    for (const z of r.z) { assert.ok(z.g >= 40 && z.g <= 130, 'wind limit plausible'); if (z.m) new RegExp(z.m); }
  });
  test('every resort is collected by the status job', () => { for (const r of RES0) assert.ok(RESORTS[r.id], r.id); });
  test('every drive time refers to a real resort', () => { for (const b of Object.values(DRIVE0)) for (const id of Object.keys(b)) assert.ok(RES0.some(r => r.id === id), id); });
});

describe('forecast summary', () => {
  const d1 = day(1);
  const top = location((D, h) => D === d1 ? { gust: h >= 11 && h <= 12 ? 80 : 30, temp: -4 } : {});
  const bot = location((D, h) => D === d1 ? { temp: h === 13 ? 4 : 1, rain: h === 10 ? 1.5 : 0 } : {});
  const days = summarise(top, bot);
  const s = days[d1];
  test('covers today and the next three days', () => assert.deepEqual([...Object.keys(days)], [0, 1, 2, 3].map(day)));
  test('hourly summit gusts for 9:00–16:00', () => { assert.equal(s.gustH.length, SKI_H.length); assert.equal(s.gust, 80); });
  test('lift-friendly hours count gusts under 70 km/h', () => assert.equal(s.liftH, 6));
  test('rain and bottom temperature', () => { assert.equal(s.rain, 1.5); assert.equal(s.tMaxBot, 4); });
  test('snow depth converted from m to cm', () => assert.equal(s.depthTop, 30));
  test('fresh snow sums the 24 h before 16:00', () => {
    const t2 = location((D, h) => (D === day(0) && h >= 17) || (D === d1 && h <= 8) ? { snow: 1 } : {});
    const z = summarise(t2, bot)[d1];
    assert.equal(z.snow24, 16);
  });
  test('thaw then frost is flagged as icy', () => {
    const b2 = location((D, h) => D === day(0) && h === 14 ? { temp: 6 } : {});
    const t2 = location((D, h) => D === d1 && h <= 10 ? { temp: -8 } : {});
    assert.equal(summarise(t2, b2)[d1].icy, true);
    assert.equal(summarise(top, location())[d1].icy, false);
  });
});

describe('helpers', () => {
  test('runs() merges consecutive hours', () => {
    assert.deepEqual([...runs([9, 10, 13])], ['9:00–11:00', '13:00–14:00']);
    assert.deepEqual([...runs([16])], ['16:00–17:00']);
  });
  test('esc() escapes HTML', () => assert.equal(esc('<a href="x">\'&'), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;'));
});

describe('status collector parsers', () => {
  const page = (f) => Object.entries(f).map(([k, v]) => `<span data-live-field="${k}">${v}</span>`).join('');
  test('skiresort.info snow report', () => {
    const r = parseSkiresort(page({ statusLabel: 'Ski resort open', slopeShortLabel: '26/52.1', liftShortLabel: '10/20', snowTop: '60', snowBase: '30', snowreportSnowquality: 'Artificial snow', snowreportChangeDateLabel: ' 16 Dec 2026 ' }), 'jasna');
    assert.deepEqual({ open: r.open, kmOpen: r.kmOpen, kmTotal: r.kmTotal, liftsOpen: r.liftsOpen, liftsTotal: r.liftsTotal, snowTop: r.snowTop, snowBase: r.snowBase, date: r.reportDate },
      { open: true, kmOpen: 26, kmTotal: 52.1, liftsOpen: 10, liftsTotal: 20, snowTop: 60, snowBase: 30, date: '16 Dec 2026' });
  });
  test('closed resort', () => assert.equal(parseSkiresort(page({ statusLabel: 'Ski resort closed', liftShortLabel: '0/9' })).open, false));
  test('page without a snow report', () => assert.equal(parseSkiresort('<html>404</html>'), null));
  test('decimal commas and missing numbers', () => {
    const r = parseSkiresort(page({ statusLabel: 'Ski resort open', slopeShortLabel: '3,5/14,6' }));
    assert.equal(r.kmOpen, 3.5); assert.equal(r.liftsOpen, null);
  });
  // shaped like laravel.jasna.sk/api/jasna/lanovky and /snehove-zjazdovky (18 Dec 2026)
  const liftRow = (st, code, name, nums) => `<tr><td><img src="x" alt="${st}"></td><td><img alt="Kabínková lanovka"></td><td>${code}</td><td>${name}</td>${nums.map(n => `<td>${n}</td>`).join('')}<td>-</td></tr>`;
  const slopeRow = (st, id, name, nums) => `<tr><td><img alt="${st}"></td><td><img alt="Medium"></td><td>${id}</td><td>${name}</td><td></td><td><img alt="Very good"></td>${nums.map(n => `<td>${n}</td>`).join('')}</tr>`;
  test('Jasná official lift table', () => {
    const html = `<table id="lanovky_table"><thead><tr><th colspan="4">Chairlifts, ski lifts</th><th>Length<br/>(m)</th></tr></thead><tbody>
      ${liftRow('Closed', 'A1', 'Priehyba - Chopok', [2130, 655, 1349, 2004, 2480])}${liftRow('Open', 'A5', 'Krupová - Kosodrevina', [1212, 404, 1084, 1488, 2800])}</tbody></table>`;
    assert.deepEqual(parseTmrLifts(html).map(l => ({ ...l })), [
      { n: 'A1 Priehyba - Chopok', st: 'closed', len: 2130, bot: 1349, top: 2004 },
      { n: 'A5 Krupová - Kosodrevina', st: 'open', len: 1212, bot: 1084, top: 1488 }]);
  });
  test('Jasná official slope table', () => {
    const html = `<table>${slopeRow('Open', '1', 'Petra Vlhová', [60, 2070, 400, 1650, 1250])}${slopeRow('Closed', '1a', 'Vrcholová Chopok - Luková', [0, 1300, 354, 2004, 1650])}</table>`;
    assert.deepEqual(parseTmrSlopes(html).map(x => ({ ...x })), [{ id: '1', n: 'Petra Vlhová', st: 'open', len: 2070 }, { id: '1a', n: 'Vrcholová Chopok - Luková', st: 'closed', len: 1300 }]);
  });
  test('reachable km: only slopes reachable through open lifts, partial slopes counted partly, best single area', () => {
    // two separate areas: lift N1 (a->b) with run n1 b->a; lift S1 (c->d) with run s1 d->c, and s2 only partly (half) from d
    const engine = `module.exports = { NODES: { a: ['North base'], c: ['South base'] },
      LIFTS: [{ id: 'N1', from: 'a', to: 'b' }, { id: 'S1', from: 'c', to: 'd' }, { id: 'X1', from: 'b', to: 'd' }],
      RUNS: [{ id: 'n1', len: 2000 }, { id: 's1', len: 1000 }, { id: 's2', len: 3000 }],
      DESC: [{ from: 'b', to: 'a', parts: [{ id: 'n1', f: 1 }] }, { from: 'd', to: 'c', parts: [{ id: 's1', f: 1 }] }, { from: 'd', to: 'c', parts: [{ id: 's2', f: 0.5 }] }], WALKS: [] };`;
    const sl = [{ id: 'n1', st: 'open' }, { id: 's1', st: 'open' }, { id: 's2', st: 'open' }];
    const r = reachable(engine, [{ n: 'N1 x', st: 'open' }, { n: 'S1 y', st: 'open' }, { n: 'X1 z', st: 'closed' }], sl);
    assert.equal(r.kmOpen, 2.5, 'best single area: south 1 km + half of 3 km');
    assert.equal(r.kmAll, 4.5);
    assert.deepEqual([...r.areas.map(a => a.base)], ['South base', 'North base']);
    const joined = reachable(engine, [{ n: 'N1 x', st: 'open' }, { n: 'S1 y', st: 'open' }, { n: 'X1 z', st: 'open' }], sl);
    assert.equal(joined.kmOpen, 4.5, 'connecting lift open: one area with everything');
  });
  test('Intermaps feed: lifts and open km', () => {
    const j = {
      lifts: [{ status: 'open', subtitle: 'Chairlift', popup: { title: '[C] Steinbachalmbahn', 'additional-info': { 'altitude-mountain': 1774, 'altitude-valley': 1355, length: 1393 } } }, { status: 'closed', popup: { title: 'Minilift' } }],
      slopes: [{ status: 'open', popup: { 'additional-info': { length: 2350 } } }, { status: 'closed', popup: { 'additional-info': { length: 1650 } } }, { status: 'open', popup: {} }]
    };
    const r = parseIntermaps(j);
    assert.equal(r.liftsOpen, 1); assert.equal(r.liftsTotal, 2);
    assert.equal(r.kmOpen, 2.4); assert.equal(r.kmTotal, 4);
    assert.deepEqual(r.lifts[0], { n: '[C] Steinbachalmbahn', st: 'open', top: 1774, bot: 1355, len: 1393, type: 'Chairlift' });
  });
});

describe('learning wind limits', () => {
  const obs = (hour, gust, st) => ({ hour: `2026-12-18T${String(hour).padStart(2, '0')}:00`, id: 'jasna', mid: { gust }, lifts: [['A2 x', st], ['A4 x', 'closed'], ['A5 x', 'open']] });
  const rows = [[9, 40, 'open'], [10, 50, 'open'], [11, 58, 'open'], [12, 62, 'closed'], [13, 70, 'closed'], [14, 75, 'closed'], [15, 45, 'open'], [8, 90, 'open'], [16, 99, 'closed']].map(r => obs(...r));
  const cal = calibrate(rows).jasna;
  test('finds the gust that separates running from stopped', () => assert.equal(cal['A2 x'].limit, 62));
  test('ignores hours outside 9–16', () => assert.equal(cal['A2 x'].n, 7));
  test('a lift never seen running is not learned from (closed for other reasons)', () => assert.equal(cal['A4 x'], undefined));
  test('a lift only seen running gives okUpTo, no limit', () => { assert.equal(cal['A5 x'].okUpTo, 75); assert.equal(cal['A5 x'].limit, undefined); });
  test('too few or contradictory observations: no limit', () => {
    const mixed = [[9, 40, 'closed'], [10, 80, 'open'], [11, 45, 'closed'], [12, 85, 'open'], [13, 50, 'closed'], [14, 90, 'open']].map(r => obs(...r));
    assert.equal(calibrate(mixed).jasna['A2 x'].limit, undefined);
  });
  test('observations pair this hour\'s forecast with the lift states', () => {
    const now = new Date('2026-12-18T10:20:00Z');           // 11:20 Budapest
    const time = ['2026-12-18T10:00', '2026-12-18T11:00'];
    const o = observations({ at: now.toISOString(), resorts: { jasna: { im: { lifts: [{ n: 'A1 x', st: 'closed' }] } } } },
      { jasna: { time, mid: { gust: [70, 77], wind: [20, 25], dir: [190, 192] }, top: { gust: [60, 65], wind: [28, 30], dir: [190, 190] } } }, now);
    assert.deepEqual(o[0].mid, { gust: 77, wind: 25, dir: 192 });
    assert.deepEqual(o[0].lifts, [['A1 x', 'closed']]);
  });
  test('the collector reads every resort from the app', () => assert.equal(resortsFromApp().length, RES0.length));
});

test.after(() => ctx.close());
