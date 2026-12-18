// Learns each lift's real wind limit from logged observations (history branch, obs/*.jsonl):
// for every lift seen both running and stopped during ski hours, the mid-mountain gust that best separates the two.
// Output (calibration.json): { at, n, resorts: { id: { "<lift name>": { limit, okUpTo, n, closed, acc } } } }
//   limit:  stops at or above this gust (only when it explains the data well: >= 85% of observations, >= 3 of each)
//   okUpTo: highest gust at which it was seen running (always given; a lower bound on the real limit)
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function calibrate(rows) {
  const by = {};
  for (const o of rows) {
    const h = +o.hour.slice(11, 13);
    if (h < 9 || h > 15 || o.mid?.gust == null) continue;        // lifts are judged during ski hours only
    for (const [n, st] of o.lifts) {
      if (st !== 'open' && st !== 'closed') continue;
      ((by[o.id] ||= {})[n] ||= []).push([o.mid.gust, st === 'open']);
    }
  }
  const out = {};
  for (const [id, lifts] of Object.entries(by)) for (const [n, obs] of Object.entries(lifts)) {
    const open = obs.filter(o => o[1]), closed = obs.filter(o => !o[1]);
    if (!open.length) continue;                                  // never seen running: closed for other reasons (season, snow)
    const rec = { okUpTo: Math.round(Math.max(...open.map(o => o[0]))), n: obs.length, closed: closed.length };
    if (open.length >= 3 && closed.length >= 3) {
      let best = null;
      for (const t of [...new Set(obs.map(o => Math.round(o[0])))].sort((a, b) => a - b)) {
        const ok = obs.filter(([g, isOpen]) => (g < t) === isOpen).length;
        if (!best || ok > best.ok) best = { t, ok };
      }
      const acc = best.ok / obs.length;
      if (acc >= 0.85) Object.assign(rec, { limit: best.t, acc: Math.round(acc * 100) / 100 });
    }
    (out[id] ||= {})[n] = rec;
  }
  return out;
}

export function readHistory(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter(f => f.endsWith('.jsonl')).flatMap(f =>
    readFileSync(`${dir}/${f}`, 'utf8').split('\n').filter(Boolean).map(l => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const rows = readHistory(process.argv[2] || 'obs');
  process.stdout.write(JSON.stringify({ at: new Date().toISOString(), n: rows.length, resorts: calibrate(rows) }));
}
