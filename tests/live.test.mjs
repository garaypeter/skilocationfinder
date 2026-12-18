// Live contract checks against the real sources. They catch format changes on the websites
// the app depends on. Run with LIVE=1 (GitHub Actions does this every morning).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseSkiresort, parseIntermaps, RESORTS } from '../tools/collect.mjs';

const skip = !process.env.LIVE && 'set LIVE=1 to run against the real sources';
const UA = { 'user-agent': 'Mozilla/5.0 (compatible; skilocationfinder-tests/1.0; +https://github.com/garaypeter/skilocationfinder)' };
const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');

describe('live sources', { skip }, () => {
  test('Open-Meteo returns every hourly field the app reads, per location and altitude', async () => {
    const HOURLY = app.match(/const HOURLY = '([^']+)'/)[1];
    const q = new URLSearchParams({ latitude: '48.955,47.58', longitude: '19.587,15.79', elevation: '2004,1774', hourly: HOURLY, past_days: '7', forecast_days: '4', timezone: 'Europe/Budapest', wind_speed_unit: 'kmh' });
    const r = await fetch('https://api.open-meteo.com/v1/forecast?' + q);
    assert.equal(r.status, 200, await r.clone().text());
    const j = await r.json();
    assert.equal(j.length, 2);
    for (const loc of j) {
      assert.equal(loc.hourly.time.length, 24 * 11);
      for (const f of HOURLY.split(',')) assert.ok(Array.isArray(loc.hourly[f]) && loc.hourly[f].some(v => typeof v === 'number'), `field ${f}`);
      assert.match(loc.hourly.time[0], /^\d{4}-\d\d-\d\dT00:00$/, 'local times, starting at midnight');
    }
  });

  test('skiresort.info snow report still has the fields we parse (Jasná)', async () => {
    const r = await fetch('https://www.skiresort.info/ski-resort/jasna-nizke-tatry-chopok/snow-report/', { headers: UA });
    assert.equal(r.status, 200);
    const rec = parseSkiresort(await r.text(), 'jasna');
    assert.ok(rec, 'snow report fields found');
    assert.ok(rec.kmTotal > 30 && rec.kmTotal < 80, `km total ${rec.kmTotal}`);
    assert.ok(rec.liftsTotal >= 10, `lifts total ${rec.liftsTotal}`);
    assert.ok(rec.open !== null, `status "${rec.statusText}"`);
  });

  test('Intermaps feed still lists Stuhleck lifts, including Steinbachalm', async () => {
    const r = await fetch('https://winter.intermaps.com/stuhleck/data?lang=en', { headers: UA });
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('access-control-allow-origin'), '*');
    const rec = parseIntermaps(await r.json());
    assert.ok(rec.liftsTotal >= 8);
    assert.ok(rec.lifts.some(l => /Steinbach/i.test(l.n)), 'zone matcher "Steinbach" still matches a lift');
    assert.ok(rec.lifts.every(l => ['open', 'closed', 'in_preparation', 'unknown'].includes(l.st) || l.st), 'statuses present');
  });

  test('Jasná official lift and slope tables still parse (collector source)', async () => {
    const { parseTmrLifts, parseTmrSlopes } = await import('../tools/collect.mjs');
    const h = { origin: 'https://www.jasna.sk', referer: 'https://www.jasna.sk/' };
    const lifts = parseTmrLifts(await (await fetch('https://laravel.jasna.sk/api/jasna/lanovky?lang=en', { headers: h })).text());
    const slopes = parseTmrSlopes(await (await fetch('https://laravel.jasna.sk/api/jasna/snehove-zjazdovky?lang=en', { headers: h })).text());
    assert.ok(lifts.length >= 18 && lifts.some(l => l.n.startsWith('A1')) && lifts.every(l => l.st), 'lifts with open/closed');
    assert.ok(slopes.length >= 35 && slopes.reduce((a, s) => a + s.len, 0) > 40000, 'slopes with lengths');
  });
  test('the status job is running and covers most resorts', async () => {
    const r = await fetch('https://raw.githubusercontent.com/garaypeter/skilocationfinder/status/status.json');
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('access-control-allow-origin'), '*', 'the app can read it from the phone');
    const s = await r.json();
    const hours = (Date.now() - Date.parse(s.at)) / 3600e3;
    assert.ok(hours < 14, `last collected ${hours.toFixed(1)} h ago`);
    const n = Object.keys(s.resorts).length, all = Object.keys(RESORTS).length;
    assert.ok(n >= all - 3, `${n} of ${all} resorts collected; errors: ${JSON.stringify(s.errors)}`);
  });
});
