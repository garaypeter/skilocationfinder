import { writeFile, mkdir } from 'node:fs/promises';
const UA = { 'user-agent': 'Mozilla/5.0 (compatible; skilocationfinder/1.0; +https://github.com/garaypeter/skilocationfinder)', 'accept-language': 'en' };
const out = { at: new Date().toISOString() };
const get = async u => { const r = await fetch(u, { headers: UA }); return { s: r.status, t: await r.text() }; };
// 1) structure of a snow report page
const j = await get('https://www.skiresort.info/ski-resort/jasna-nizke-tatry-chopok/snow-report/');
const t = j.t; const frag = [];
for (const k of ['Open slopes', 'Open ski lifts', 'liftsopen', 'Snow depth', 'snowheight', 'lift-status', 'Lift status', 'open', 'ld+json']) {
  let i = -1, n = 0; while ((i = t.indexOf(k, i + 1)) >= 0 && n < 3) { frag.push({ k, s: t.slice(Math.max(0, i - 300), i + 500).replace(/\s+/g, ' ') }); n++; }
}
out.jasnaFrag = frag;
// lift-status page may list each lift
const ls = await get('https://www.skiresort.info/ski-resort/jasna-nizke-tatry-chopok/lift-status/');
out.liftStatus = { s: ls.s, len: ls.t.length, frag: ls.t.slice(Math.max(0, ls.t.indexOf('Chopok') - 200), ls.t.indexOf('Chopok') + 1500).replace(/\s+/g, ' ') };
// 2) find slugs from country snow report lists
out.links = {};
for (const c of ['slovakia', 'slovenia', 'hungary', 'austria/lower-austria', 'austria/styria']) {
  try { const r = await get(`https://www.skiresort.info/snow-reports/${c}/`);
    out.links[c] = { s: r.s, l: [...new Set((r.t.match(/\/ski-resort\/[a-z0-9-]+\/snow-report\//g) || []))] };
  } catch (e) { out.links[c] = String(e); }
}
await mkdir('probe', { recursive: true });
await writeFile('probe/report2.json', JSON.stringify(out, null, 1));
