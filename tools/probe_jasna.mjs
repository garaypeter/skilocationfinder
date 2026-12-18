// One-off: record the network calls jasna.sk makes to fill its lift table.
import { chromium } from 'playwright-core';
import { writeFile } from 'node:fs/promises';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
const p = await b.newPage();
const out = [];
p.on('response', async r => {
  const u = r.url(), ct = r.headers()['content-type'] || '';
  if (/\.(png|jpe?g|svg|woff2?|css|gif|webp)(\?|$)/i.test(u)) return;
  let body = ''; try { if (/json|xml|text\/plain|javascript/.test(ct) || /api|ajax|json|lift|status|snow/i.test(u)) body = (await r.text()).slice(0, 400); } catch {}
  out.push({ u, s: r.status(), ct, cors: r.headers()['access-control-allow-origin'] || null, body });
});
await p.goto('https://www.jasna.sk/en/resort/resort-info/lifts-and-slopes', { waitUntil: 'networkidle', timeout: 60000 });
await p.waitForTimeout(3000);
const rows = await p.$$eval('table tr', t => t.slice(0, 4).map(r => r.innerText.replace(/\s+/g, ' ')));
await writeFile('probe.json', JSON.stringify({ rows, calls: out.filter(c => !/google|facebook|cookiebot|gtm|analytics|hotjar|doubleclick/i.test(c.u)) }, null, 1));
await b.close();
