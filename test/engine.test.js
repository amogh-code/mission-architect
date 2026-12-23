import fs from 'node:fs'; import assert from 'node:assert/strict'; import test from 'node:test';
import * as E from '../js/engine.js';
const ref = JSON.parse(fs.readFileSync(new URL('./de440-reference.json', import.meta.url)));
test('planet positions match JPL DE440 to within 30 km', () => {
  for (const [p, k] of [['V', 'venus'], ['E', 'earth'], ['M', 'mars'], ['J', 'jupiter'], ['S', 'saturn']])
    ref.t.forEach((t, i) => { const s = E.planet(p, t), d = E.len(E.sub([s[0], s[1], s[2]], ref.km[k][i])); assert.ok(d < 30, `${k} ${t}: ${d} km`); });
});
test('planet velocities are the slope of the positions', () => {
  for (const p of 'VEMJS') for (const t of [-800.2, 3.3, 9000.1]) {
    const a = E.planet(p, t - .01), b = E.planet(p, t + .01), s = E.planet(p, t);
    for (let i = 0; i < 3; i++) assert.ok(Math.abs((b[i] - a[i]) / (.02 * E.DAY) - s[i + 3]) < 2e-4);
  }
});
test('Lambert: textbook case (Vallado, example 7-5)', () => {
  const [[v1, v2]] = E.lambert([15945.34, 0, 0], [12214.83899, 10249.46731, 0], 76 / 1440, 0, 398600.4418);
  const near = (a, b) => assert.ok(E.len(E.sub(a, b)) < 2e-4, `${a} vs ${b}`);
  near(v1, [2.058913, 2.915965, 0]); near(v2, [-3.451565, .910315, 0]);
});
test('Lambert paths land where they should, every lap count', () => {
  let n = 0, seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let k = 0; k < 400; k++) {
    const t = -9000 + rnd() * 20000, T = 40 + rnd() * 900, a = 'VEM'[k % 3], b = 'EVMJ'[k % 4], r1 = [...E.planet(a, t)].slice(0, 3), r2 = [...E.planet(b, t + T)].slice(0, 3);
    for (const [v1, v2] of E.lambert(r1, r2, T, 2)) { const [r, v] = E.coast(r1, v1, T); assert.ok(E.len(E.sub(r, r2)) < 50, `miss ${E.len(E.sub(r, r2))} km`); assert.ok(E.len(E.sub(v, v2)) < 1e-4); n++; }
  }
  assert.ok(n > 700, String(n));
});
test('a flyby keeps its speed and closes on itself', () => {
  const vin = [3, 5, .4], out = E.swing('V', vin, 6351.8, 1.1), f = E.flyby('V', vin, out);
  assert.ok(Math.abs(E.len(out) - E.len(vin)) < 1e-9); assert.ok(Math.abs(f.rp - 6351.8) < .01); assert.ok(f.burn < 1e-6);
});
test('dates survive the round trip', () => { assert.equal(E.toDate(E.fromUTC('1997-10-15T08:43:00')).toISOString().slice(0, 16), '1997-10-15T08:43'); });
test('braking at Saturn costs what Cassini paid', () => { assert.ok(Math.abs(E.brake(5.5) - .626) < .04, String(E.brake(5.5))); });
