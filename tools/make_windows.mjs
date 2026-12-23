// Map every way to Saturn, launch years 1970 to 2060, with the same search the page uses.
// node tools/make_windows.mjs part of parts > part.json ; then: node tools/make_windows.mjs join a.json b.json ...
import fs from 'node:fs'; import * as E from '../js/engine.js'; import { search, ROUTES } from '../js/search.js';
const [, , a, b, ...files] = process.argv;
if (a === 'join') {
  let all = [b, ...files].flatMap(f => fs.readFileSync(f, 'utf8').trim().split('\n').map(JSON.parse)); const n = all.length, bins = new Map(), keep = [];
  for (const m of all) { const k = Math.floor(m.t[0] / 45); (bins.get(k) ?? bins.set(k, []).get(k)).push(m); }
  for (const ms of bins.values()) {
    ms.sort((x, y) => y.kg - x.kg); const got = [];
    for (const m of ms) if (!got.some(o => o.kg >= m.kg && o.y <= m.y + 0.15)) got.push(m);
    keep.push(...got);
  }
  keep.sort((x, y) => x.t[0] - y.t[0]);
  fs.writeFileSync(new URL('../data/windows.js', import.meta.url), '// Made by tools/make_windows.mjs: [route, dates, C3, burn m/s, kg at Saturn (Falcon Heavy), years, burns]\nexport default ' +
    JSON.stringify(keep.map(m => [m.r, m.t.map(t => +t.toFixed(1)), +m.c.toFixed(1), Math.round(m.d * 1000), Math.round(m.kg), +m.y.toFixed(2), m.b])) + ';\n');
  console.log(n, 'found', keep.length, 'kept');
} else {
  const W = 100, T0 = E.fromUTC('1970-01-05'), n = Math.floor((E.fromUTC('2060-06-01') - T0) / W);
  for (let i = +a; i < n; i += +b) for (const r of ROUTES) for (const y of r === 'ES' || r === 'EJS' ? [4, 6, 10] : [7, 8.5, 10, 12]) {
    if (T0 + i * W + y * 200 > E.T_MAX) continue;
    for (const m of search(r, { from: T0 + i * W, to: T0 + (i + 1) * W, maxYears: y, keep: 3, slow: y < 9 ? .15 : .05 }).found)
      if (m.years < y + .1 && m.kg > 300) console.log(JSON.stringify({ r, t: m.times, c: m.c3, d: m.dsm + m.flyburn, kg: m.kg, y: m.years, b: Object.entries(m.burns).map(([l, b]) => [+l, +b.t.toFixed(1), ...b.r.map(v => Math.round(v / 1e4))]) }));
  }
}
