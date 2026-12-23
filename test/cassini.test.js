import test from 'node:test'; import assert from 'node:assert/strict';
import { fromUTC, len, sub, mul, where, solve } from '../js/engine.js'; import { search } from '../js/search.js'; import { cassini, CASSINI, OTHERS } from '../js/real.js';
import flown from '../data/cassini-flown.js'; import windows from '../data/windows.js';
const m = cassini(), near = (a, b, e, w) => assert.ok(Math.abs(a - b) <= e, `${w}: ${a} vs ${b}`);
test('Cassini comes out right from its dates alone', () => {
  near(m.c3, CASSINI.c3, 0.5, 'launch energy'); near(m.dsm, CASSINI.dsm, 0.02, 'deep space burn'); near(m.soi, CASSINI.soi, 0.05, 'braking');
  m.fly.forEach((f, i) => { near(f.turn * 180 / Math.PI, CASSINI.fly[i].turn, 0.5, `bend ${i}`); near(f.gain, CASSINI.fly[i].push, 0.1, `push ${i}`); });
});
test('our line stays within 4 million km of the flown track', () => { for (const [t, ...r] of flown) assert.ok(len(sub(mul(r, 1000), where(m, t)[0])) < 4e6); });
test('the search finds the dates by itself', () => {
  const T = CASSINI.times.map(fromUTC), r = search('EVVEJS', { from: fromUTC('1997-09-01'), to: fromUTC('1998-03-01'), maxYears: 7.5, rocket: 'titan', keep: 3 });
  const best = Math.min(...r.found.map(f => Math.max(...f.times.slice(0, 5).map((t, i) => Math.abs(t - T[i]))))); assert.ok(best < 8, `worst date is ${best} days off`);
});
test('Voyagers pass Jupiter within 5% of the flown distance', () => { for (const o of OTHERS.slice(0, 2)) { const f = solve('EJS', o.times.map(fromUTC), {}, { fine: 3 }).fly[0]; near(f.rp / o.rj, 1, 0.05, o.name); } });
test('every dot on the chart is a whole trip', () => { assert.ok(windows.length > 1500); for (const [r, t] of windows) { assert.equal(r.length, t.length); t.forEach((x, i) => assert.ok(!i || x > t[i - 1])); } });
