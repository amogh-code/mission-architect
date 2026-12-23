import { search } from './search.js';
onmessage = e => { const { id, route, q } = e.data; let last = 0; const r = search(route, q, s => { const n = performance.now(); if (n - last > 60) { last = n; postMessage({ id, tick: s.paths }); } });
  postMessage({ id, done: true, paths: r.paths, found: r.found.map(m => ({ route, times: m.times, burns: m.burns, revs: m.revs, pick: m.pick })) }); };
