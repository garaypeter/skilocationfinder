// One-off probe: which status sources answer from GitHub's servers? Writes probe/report.json
import { writeFile, mkdir } from 'node:fs/promises';
const im = s => `https://winter.intermaps.com/${s}/data?lang=en`;
const slugs = ['stuhleck','moenichkirchen','moenichkirchen_mariensee','mariensee','gerlitzen','nassfeld','bad_kleinkirchheim','badkleinkirchheim','turracher_hoehe','turracherhoehe','turrach','petzen','klippitztoerl','klippitzthoerl','weinebene','krvavec','kope','rogla','kranjska_gora','kranjskagora','mariborsko_pohorje','maribor','pohorje','jasna','jasna_chopok','donovaly','park_snow_donovaly','vratna','strbske_pleso','tatranska_lomnica','skipark_ruzomberok','ruzomberok','matra','matraszentistvan','semmering','zauberberg','hochkar'];
const pages = [
  'https://www.skiresort.info/ski-resort/jasna-nizke-tatry-chopok/snow-report/',
  'https://www.skiresort.info/ski-resort/stuhleck-spital-am-semmering/snow-report/',
  'https://www.skiresort.info/ski-resort/donovaly-park-snow/snow-report/',
  'https://www.bergfex.com/jasna/schneebericht/',
  'https://www.bergfex.com/stuhleck/schneebericht/',
  'https://www.bergfex.com/donovaly/schneebericht/',
  'https://www.jasna.sk/en/',
  'https://www.jasna.sk/en/snow-report/',
  'https://www.parksnow.sk/en/donovaly/',
  'https://www.vratna.sk/en/',
  'https://www.skipark.sk/en/',
  'https://www.vt.sk/en/',
  'https://www.onthesnow.com/slovakia/jasna-low-tatras/skireport',
  'https://www.snow-forecast.com/resorts/Jasna/6day/mid',
  'https://api.liftie.info/api/meta',
];
const UA = { 'user-agent': 'Mozilla/5.0 (compatible; skilocationfinder/1.0; +https://github.com/garaypeter/skilocationfinder)', 'accept-language': 'en' };
const out = { at: new Date().toISOString(), intermaps: {}, pages: {} };
for (const s of slugs) {
  try {
    const r = await fetch(im(s), { headers: UA }); const t = await r.text();
    let n = null; try { const j = JSON.parse(t); n = { lifts: j.lifts?.length, slopes: j.slopes?.length, open: j.lifts?.filter(l => l.status === 'open').length, names: (j.lifts || []).slice(0, 4).map(l => l.popup?.title) }; } catch {}
    out.intermaps[s] = { status: r.status, len: t.length, n, cors: r.headers.get('access-control-allow-origin') };
  } catch (e) { out.intermaps[s] = { err: String(e) }; }
}
for (const u of pages) {
  try {
    const r = await fetch(u, { headers: UA, redirect: 'follow' }); const t = await r.text();
    const hits = (t.match(/(lifts?[^<]{0,40}open[^<]{0,40}|\d+\s*\/\s*\d+\s*(lifts|Lifte|vlek)|geöffnet[^<]{0,60}|otvoren[^<]{0,60}|open slopes[^<]{0,60})/gi) || []).slice(0, 6);
    out.pages[u] = { status: r.status, url: r.url, len: t.length, title: (t.match(/<title>([^<]*)/i) || [])[1]?.trim().slice(0, 80), hits, apis: [...new Set((t.match(/https?:\/\/[^"' ]*(api|json|status|lift)[^"' ]*/gi) || []))].slice(0, 8) };
  } catch (e) { out.pages[u] = { err: String(e) }; }
}
await mkdir('probe', { recursive: true });
await writeFile('probe/report.json', JSON.stringify(out, null, 1));
