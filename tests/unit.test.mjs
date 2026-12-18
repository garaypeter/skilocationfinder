// Unit tests: data integrity, forecast summary, helpers, and the status collector's parsers.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { loadApp, location, day } from './helpers.mjs';
import { closeAll } from './helpers.mjs';
test.after(closeAll);
import { RESORTS, parseSkiresort, parseIntermaps, parseTmrLifts, parseTmrSlopes, reachableKm } from '../tools/collect.mjs';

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
  test('reachable km: only slopes reachable through open lifts count', () => {
    // tiny stand-in for the planner engine: lift L1 serves run r1, lift L2 serves r2
    const engine = `module.exports = { LIFTS: [{ id: 'L1', from: 'a' }, { id: 'L2', from: 'b' }], RUNS: [{ id: 'r1', len: 1000 }, { id: 'r2', len: 2500 }],
      plan: (c, st) => ({ avail: c.from === 'a' && st.lifts.L1 && st.runs.r1 ? ['r1'] : c.from === 'b' && st.lifts.L2 && st.runs.r2 ? ['r2'] : [] }) };`;
    const slopes = [{ id: 'r1', st: 'open' }, { id: 'r2', st: 'open' }];
    assert.equal(reachableKm(engine, [{ n: 'L1 x', st: 'open' }, { n: 'L2 y', st: 'closed' }], slopes), 1);
    assert.equal(reachableKm(engine, [{ n: 'L1 x', st: 'open' }, { n: 'L2 y', st: 'open' }], slopes), 3.5);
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

test.after(() => ctx.close());
