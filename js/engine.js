// The whole physics of the site. No dependencies, runs in the page, in workers and in Node.
// Units: km, km/s, days. Frame: Sun at the centre, ecliptic J2000. Time: days from J2000 (TDB).
import { META, B64 } from '../data/ephemeris.js';

export const AU = 149597870.7, DAY = 86400, G0 = 0.00980665;
export const SUN = 132712440041.28;
export const BODY = {
  V: { name: 'Venus', key: 'venus', mu: 324858.592, r: 6051.8, min: 300, year: 224.701, a: 0.7233, soi: 616000 },
  E: { name: 'Earth', key: 'earth', mu: 398600.436, r: 6378.14, min: 300, year: 365.256, a: 1.0, soi: 925000 },
  M: { name: 'Mars', key: 'mars', mu: 42828.375, r: 3396.2, min: 300, year: 686.98, a: 1.5237, soi: 577000 },
  J: { name: 'Jupiter', key: 'jupiter', mu: 126686531.9, r: 71492, min: 300000, year: 4332.59, a: 5.2034, soi: 48200000 },
  S: { name: 'Saturn', key: 'saturn', mu: 37931206.2, r: 60268, min: 20000, year: 10759.2, a: 9.5371, soi: 54500000 },
};
export const T_MIN = META.t0 + 1, T_MAX = META.t1 - 1;

// ---------- small vectors
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const len = a => Math.hypot(a[0], a[1], a[2]);
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a, b, k = 1) => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];
export const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const unit = a => mul(a, 1 / (len(a) || 1));
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// ---------- dates
const LEAPS = [[1972.5, 11], [1973, 12], [1974, 13], [1975, 14], [1976, 15], [1977, 16], [1978, 17], [1979, 18], [1980, 19], [1981.5, 20],
  [1982.5, 21], [1983.5, 22], [1985.5, 23], [1988, 24], [1990, 25], [1991, 26], [1992.5, 27], [1993.5, 28], [1994.5, 29], [1996, 30],
  [1997.5, 31], [1999, 32], [2006, 33], [2009, 34], [2012.5, 35], [2015.5, 36], [2017, 37]];
const MS2000 = Date.UTC(2000, 0, 1, 12);
const lag = ms => { const y = 1970 + ms / 31556952000; let s = 10; for (const [a, b] of LEAPS) if (y >= a - 1e-4) s = b; return (s + 32.184) / DAY; };
export const fromUTC = s => { const ms = typeof s === 'number' ? s : Date.parse(s.length > 10 ? s + 'Z' : s + 'T00:00Z'); return (ms - MS2000) / 864e5 + lag(ms); };
export const toDate = t => new Date(MS2000 + (t - lag(MS2000 + t * 864e5)) * 864e5);
const MON = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
export const day = t => { const d = toDate(t); return `${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };

// ---------- planets, from JPL DE440
const co = (() => {
  const raw = typeof atob === 'function' ? Uint8Array.from(atob(B64), c => c.charCodeAt(0)) : Uint8Array.from(Buffer.from(B64, 'base64'));
  const out = {};
  for (const k of ['venus', 'emb', 'mars', 'jupiter', 'saturn']) {
    const { n, deg, q, at } = META[k], w = deg + 1, c = new Float64Array(n * 3 * w);
    let p = at;
    for (let a = 0; a < 3; a++) for (let d = 0; d < w; d++) for (let i = 0; i < n; i++) {
      let v = 0, s = 1, b;
      do { b = raw[p++]; v += (b & 127) * s; s *= 128; } while (b > 127);
      c[(i * 3 + a) * w + d] = (v % 2 ? -(v + 1) / 2 : v / 2) * q;
    }
    out[k] = c;
  }
  return out;
})();
function cheb(key, t, o) {
  const { seg, deg, n } = META[key], w = deg + 1, c = co[key];
  const i = Math.max(0, Math.min(n - 1, Math.floor((t - META.t0) / seg)));
  const x = 2 * ((t - META.t0) / seg - i) - 1, k = 2 / seg / DAY;
  for (let a = 0; a < 3; a++) {
    const b = (i * 3 + a) * w;
    let p0 = 1, p1 = x, d0 = 0, d1 = 1, p = c[b] + c[b + 1] * x, v = c[b + 1];
    for (let j = 2; j < w; j++) {
      const p2 = 2 * x * p1 - p0, d2 = 2 * p1 + 2 * x * d1 - d0;
      p += c[b + j] * p2; v += c[b + j] * d2; p0 = p1; p1 = p2; d0 = d1; d1 = d2;
    }
    o[a] = p; o[a + 3] = v * k;
  }
  return o;
}
const RATE = [481266.48426291, 445267.1114034, 35999.0502909, 477198.8675055, 483202.0175233].map(d => d * Math.PI / 180 / 36525);
const BASE = [218.3164477, 297.8501921, 357.5291092, 134.9633964, 93.272095].map(d => d * Math.PI / 180);
function wobble(t, o) {
  const A = BASE.map((b, i) => b + RATE[i] * t);
  const run = (rows, axes) => {
    for (const r of rows) {
      let a = 0, w = 0;
      for (let i = 0; i < 5; i++) { a += r[i] * A[i]; w += r[i] * RATE[i]; }
      const c = Math.cos(a), s = Math.sin(a), m = axes.length; w /= DAY;
      axes.forEach((ax, j) => { const C = r[5 + j], S = r[5 + m + j]; o[ax] += C * c + S * s; o[ax + 3] += w * (S * c - C * s); });
    }
  };
  run(META.wobble.xy, [0, 1]); run(META.wobble.z, [2]);
  return o;
}
/** Position and velocity of a planet: [x, y, z, vx, vy, vz]. */
export function planet(p, t, o = new Float64Array(6)) {
  return p === 'E' ? wobble(t, cheb('emb', t, o)) : cheb(BODY[p].key, t, o);
}

// ---------- falling around the Sun: universal-variable Kepler step
export function coast(r, v, days, mu = SUN) {
  const dt = days * DAY, R = len(r), sv = dot(r, v) / Math.sqrt(mu), al = 2 / R - dot(v, v) / mu, sq = Math.sqrt(mu);
  let x = Math.abs(al) > 1e-14 && al > 0 ? sq * dt * al : Math.sign(dt) * Math.sqrt(R) * Math.min(3, Math.abs(dt) * sq / R ** 1.5);
  let c2, c3, f, rr;
  const at = x => {
    const z = al * x * x;
    if (z > 1e-6) { const s = Math.sqrt(z); c2 = (1 - Math.cos(s)) / z; c3 = (s - Math.sin(s)) / (z * s); }
    else if (z < -1e-6) { const s = Math.sqrt(-z); c2 = (1 - Math.cosh(s)) / z; c3 = (Math.sinh(s) - s) / (-z * s); }
    else { c2 = 0.5 - z / 24; c3 = 1 / 6 - z / 120; }
    f = sv * x * x * c2 + (1 - al * R) * x ** 3 * c3 + R * x - sq * dt;
    rr = sv * x * (1 - z * c3) + (1 - al * R) * x * x * c2 + R;
    return sv * (1 - z * c2) + (1 - al * R) * x * (1 - z * c3);
  };
  for (let i = 0; i < 60; i++) {           // Laguerre's method: converges from almost anywhere
    const d2 = at(x), h = Math.sqrt(Math.abs(16 * rr * rr - 20 * f * d2)), dx = 5 * f / (rr + (rr < 0 ? -h : h));
    x -= dx; if (Math.abs(dx) < 1e-9 * (1 + Math.abs(x))) break;
  }
  at(x);
  const z = al * x * x, F = 1 - x * x * c2 / R, G = dt - x ** 3 * c3 / sq, r1 = add(mul(r, F), v, G), R1 = len(r1);
  const Fd = sq / (R * R1) * x * (z * c3 - 1), Gd = 1 - x * x * c2 / R1;
  return [r1, add(mul(r, Fd), v, Gd)];
}

// ---------- Lambert's problem: which path joins A to B in exactly this time? (Izzo 2015)
function tofx(x, N, l) {
  const E = x * x - 1, rho = Math.abs(E), d = Math.abs(x - 1);
  if (d < 0.01 && N === 0) {
    const z = Math.sqrt(1 + l * l * E), eta = z - l * x, S1 = 0.5 * (1 - l - x * eta);
    let S = 1, C = 1; for (let j = 0; j < 40; j++) { C *= (3 + j) * (1 + j) / (2.5 + j) * S1 / (j + 1); S += C; if (Math.abs(C) < 1e-13) break; }
    return (eta ** 3 * 4 / 3 * S + 4 * l * eta) / 2;
  }
  const y = Math.sqrt(rho), z = Math.sqrt(1 + l * l * E), g = x * z - l * E;
  const dd = E < 0 ? N * Math.PI + Math.acos(Math.max(-1, Math.min(1, g))) : Math.log(y * (z - l * x) + g);
  return (x - l * z - dd / y) / E;
}
const DT = [0, 0, 0];
function dtdx(x, T, l) {
  const u = 1 - x * x, y = Math.sqrt(1 - l * l * u), l3 = l ** 3;
  DT[0] = (3 * T * x - 2 + 2 * l3 * x / y) / u;
  DT[1] = (3 * T + 5 * x * DT[0] + 2 * (1 - l * l) * l3 / y ** 3) / u;
  DT[2] = (7 * x * DT[1] + 8 * DT[0] - 6 * (1 - l * l) * l3 * l * l * x / y ** 5) / u;
}
function house(T, x, N, l) {
  for (let i = 0; i < 15; i++) {
    const t = tofx(x, N, l); dtdx(x, t, l);
    const d = t - T, a = DT[0] * DT[0], n = x - d * (a - d * DT[1] / 2) / (DT[0] * (a - d * DT[1]) + DT[2] * d * d / 6);
    const e = Math.abs(n - x); x = n; if (e < 1e-11 || !(e < 1e9)) break;
  }
  return x;
}
/** Every prograde path from r1 to r2 in `days`, as [v1, v2] pairs. `revs` allows whole extra laps of the Sun. */
export function lambert(r1, r2, days, revs = 0, mu = SUN) {
  const R1 = len(r1), R2 = len(r2), c = len(sub(r2, r1)), s = (R1 + R2 + c) / 2;
  const i1 = mul(r1, 1 / R1), i2 = mul(r2, 1 / R2), h = unit(cross(i1, i2));
  let l = Math.sqrt(Math.max(0, 1 - c / s)), t1 = cross(h, i1), t2 = cross(h, i2);
  if (h[2] < 0) { l = -l; t1 = mul(t1, -1); t2 = mul(t2, -1); }
  const T = Math.sqrt(2 * mu / s ** 3) * days * DAY, T00 = Math.acos(l) + l * Math.sqrt(1 - l * l), T1 = 2 / 3 * (1 - l ** 3), xs = [];
  xs.push(house(T, T >= T00 ? -(T - T00) / (T - T00 + 4) : T <= T1 ? T1 * (T1 - T) / (0.4 * (1 - l ** 5) * T) + 1 : (T / T00) ** (Math.LN2 / Math.log(T1 / T00)) - 1, 0, l));
  for (let N = 1; N <= Math.min(revs, Math.floor(T / Math.PI)); N++) {
    let x = 0, Tm = T00 + N * Math.PI;
    if (T < Tm) {
      for (let i = 0; i < 12; i++) { dtdx(x, Tm, l); const n = x - DT[0] * DT[1] / (DT[1] * DT[1] - DT[0] * DT[2] / 2); const e = Math.abs(n - x); x = n; Tm = tofx(x, N, l); if (e < 1e-12) break; }
      if (!(Tm <= T)) break;
    }
    const a = ((N + 1) * Math.PI / (8 * T)) ** (2 / 3), b = (8 * T / (N * Math.PI)) ** (2 / 3);
    xs.push(house(T, (a - 1) / (a + 1), N, l), house(T, (b - 1) / (b + 1), N, l));
  }
  const g = Math.sqrt(mu * s / 2), q = (R1 - R2) / c, sg = Math.sqrt(Math.max(0, 1 - q * q)), out = [];
  for (const x of xs) {
    const y = Math.sqrt(1 - l * l + l * l * x * x), a = l * y - x, b = q * (l * y + x), vt = g * sg * (y + l * x);
    if (!(y > 0)) continue;
    out.push([add(mul(i1, g * (a - b) / R1), t1, vt / R1), add(mul(i2, -g * (a + b) / R2), t2, vt / R2)]);
  }
  return out;
}

// ---------- flybys
/** Turn angle for a pass at radius rp with speed v far away. */
export const bend = (mu, rp, v) => 2 * Math.asin(1 / (1 + rp * v * v / mu));
/** A planet turns `vin` into `vout` (both relative to it). How close must we pass, and what burn is left over? */
export function flyby(p, vin, vout) {
  const { mu, r, min } = BODY[p], a = len(vin), b = len(vout), turn = Math.acos(Math.max(-1, Math.min(1, dot(vin, vout) / a / b)));
  const ka = mu / (a * a), kb = mu / (b * b), most = r + min;
  const f = rp => Math.asin(ka / (ka + rp)) + Math.asin(kb / (kb + rp)) - turn;
  let lo = 1, hi = 1e9;                                   // turn falls as distance grows, so bisect in log space
  for (let i = 0; i < 60; i++) { const m = Math.sqrt(lo * hi); if (f(m) > 0) lo = m; else hi = m; }
  const rp = Math.sqrt(lo * hi), at = Math.max(rp, r * 1.01);
  const burn = Math.abs(Math.sqrt(a * a + 2 * mu / at) - Math.sqrt(b * b + 2 * mu / at));
  return { turn, rp, alt: rp - r, burn, ok: rp >= most, short: Math.max(0, turn - 2 * Math.asin(Math.min(1, (ka + kb) / 2 / ((ka + kb) / 2 + most)))), vin: a, vout: b };
}
/** Direct model: enter with vin, pass at rp, plane angle b. */
export function swing(p, vin, rp, b) {
  const v = len(vin), d = bend(BODY[p].mu, rp, v), i = mul(vin, 1 / v), j = unit(cross(i, [0, 0, 1])), k = cross(i, j);
  const c = Math.cos(d), s = Math.sin(d), q = add(mul(j, Math.cos(b)), k, Math.sin(b));
  return mul(add(mul(i, c), q, s), v);
}

// ---------- rockets and arrival
// Kilograms a rocket can throw at a launch energy C3 (km²/s²). NASA Launch Services Program, July 2021.
export const ROCKETS = {
  fh: { name: 'Falcon Heavy', pts: [15010, 12345, 10115, 6640, 4690], top: 100 },
  vulcan: { name: 'Vulcan VC6', pts: [10800, 9100, 7600, 5100, 3600], top: 95 },
  atlas: { name: 'Atlas V 551', pts: [6105, 5060, 4140, 2670, 1910], top: 95 },
  titan: { name: 'Titan IVB', pts: null, top: 60 },
};
const C3S = [0, 10, 20, 40, 55];
/** Payload in kg. Inside the published table: smooth interpolation. Beyond 55: the same rocket-equation curve, extended. */
export function throwMass(rk, c3) {
  if (rk === 'titan') return 5712 * Math.exp(-(c3 - 16.6) * 0.0285);     // scaled from Cassini's own launch
  const p = ROCKETS[rk].pts;
  for (let i = 0; i < 4; i++) if (c3 <= C3S[i + 1]) { const u = (c3 - C3S[i]) / (C3S[i + 1] - C3S[i]); return p[i] * (p[i + 1] / p[i]) ** u; }
  const k = Math.log(p[3] / p[4]) / 15;
  return p[4] * Math.exp(-k * (c3 - 55) - 0.00012 * (c3 - 55) ** 2);
}
export const ISP = 308;                                                  // Cassini's main engine, seconds
export const afterBurn = (kg, dv) => kg * Math.exp(-dv / (G0 * ISP));
/** Brake into Cassini's first orbit: closest point 80,230 km from Saturn's centre, once round in 117 days. */
export function brake(v, rp = 80230, days = 117) {
  const mu = BODY.S.mu, a = Math.cbrt(mu * (days * DAY / 2 / Math.PI) ** 2);
  return Math.sqrt(v * v + 2 * mu / rp) - Math.sqrt(mu * (2 / rp - 1 / a));
}

// ---------- a whole mission
/**
 * route 'EVVEJS', times [t0..tn], burns {leg: {t, r}} for deep-space burns.
 * Every leg is solved with Lambert; flybys must then make the ends meet. pick[leg] chooses among multi-lap paths.
 */
export function solve(route, times, burns = {}, opt = {}) {
  const n = route.length - 1, P = [...route].map((p, i) => planet(p, times[i]));
  const pos = P.map(s => [s[0], s[1], s[2]]), vel = P.map(s => [s[3], s[4], s[5]]);
  let aimIn = pos, aimOut = pos, m = null;
  // A ship passes beside a planet, not through its middle. With opt.fine we aim there and solve again.
  for (let k = 0; k <= (opt.fine ?? 0); k++) {
    m = once(route, times, burns, opt, pos, vel, aimIn, aimOut);
    if (!m || k === (opt.fine ?? 0)) break;
    aimIn = pos.slice(); aimOut = pos.slice();
    m.fly.forEach((f, i) => { const q = side(f); aimIn[i + 1] = add(pos[i + 1], q[0]); aimOut[i + 1] = add(pos[i + 1], q[1]); });
  }
  return m;
}
/** Offsets of the two straight-line asymptotes from the planet, for a pass at f.rp. */
function side(f) {
  const mu = BODY[f.p].mu, d = unit(sub(f.vi, f.vo)), rp = Math.max(f.rp, BODY[f.p].r);
  const off = v => { const u = unit(v), s = len(v), w = unit(add(d, u, -dot(d, u))); return mul(w, rp * Math.sqrt(1 + 2 * mu / (rp * s * s))); };
  return [off(f.vi), off(f.vo)];
}
function once(route, times, burns, opt, pos, vel, aimIn, aimOut) {
  const n = route.length - 1, legs = [], fly = [];
  let dsm = 0;
  for (let i = 0; i < n; i++) {
    const T = times[i + 1] - times[i], b = burns[i], from = aimOut[i], to = aimIn[i + 1];
    if (!(T > 5)) return null;
    if (b) {
      const T1 = b.t - times[i], T2 = times[i + 1] - b.t;
      if (!(T1 > 2 && T2 > 2)) return null;
      const A = lambert(from, b.r, T1, 0)[0], B = lambert(b.r, to, T2, 0)[0];
      if (!A || !B) return null;
      const dv = sub(B[0], A[1]);
      legs.push({ v1: A[0], v2: B[1], arcs: [{ t: times[i], r: from, v: A[0], T: T1 }, { t: b.t, r: b.r, v: B[0], T: T2 }], burn: len(dv), dv, tb: b.t });
      dsm += len(dv);
    } else {
      const all = lambert(from, to, T, opt.revs?.[i] ?? 0), L = all[Math.min(opt.pick?.[i] ?? 0, all.length - 1)];
      if (!L) return null;
      legs.push({ v1: L[0], v2: L[1], arcs: [{ t: times[i], r: from, v: L[0], T }], burn: 0 });
    }
  }
  let flyburn = 0, bad = 0;
  for (let i = 1; i < n; i++) {
    const vin = sub(legs[i - 1].v2, vel[i]), vout = sub(legs[i].v1, vel[i]), f = flyby(route[i], vin, vout);
    f.gain = len(sub(legs[i].v1, legs[i - 1].v2)); f.before = len(legs[i - 1].v2); f.after = len(legs[i].v1);
    f.vi = vin; f.vo = vout; f.p = route[i]; f.t = times[i];
    fly.push(f); flyburn += f.burn; bad += f.short;
  }
  const out = sub(legs[0].v1, vel[0]), inn = sub(legs[n - 1].v2, vel[n]), c3 = dot(out, out), vinf = len(inn);
  return { route, times: [...times], burns, legs, fly, pos, vel, c3, vout: out, vin: inn, vinf, dsm, flyburn, bad, soi: brake(vinf), years: (times[n] - times[0]) / 365.25 };
}
/** Where the ship is at time t: [position, velocity]. */
export function where(m, t) {
  for (const l of m.legs) for (const a of l.arcs) if (t <= a.t + a.T + 1e-9) return coast(a.r, a.v, Math.max(0, t - a.t));
  const n = m.pos.length - 1; return [m.pos[n], m.vel[n]];
}
/** Kilograms that end up orbiting Saturn. */
export const delivered = (m, rk) => afterBurn(throwMass(rk, m.c3), m.dsm + m.flyburn + m.soi);

// ---------- tuning: slide dates and burns until the fuel stops falling
/** Quasi-Newton descent with measured slopes. Good for the smooth valleys these problems have. */
export function descend(f, x, { iters = 80, h = 1e-4 } = {}) {
  const n = x.length; let fx = f(x), H = null;
  const grad = x => x.map((_, i) => { const a = x.slice(), b = x.slice(); a[i] += h; b[i] -= h; return (f(a) - f(b)) / (2 * h); });
  let g = grad(x);
  for (let it = 0; it < iters; it++) {
    if (!H) H = x.map((_, i) => x.map((_, j) => i === j ? 1 / (1 + Math.hypot(...g)) : 0));
    let d = H.map(r => -r.reduce((s, v, j) => s + v * g[j], 0)), gd = d.reduce((s, v, i) => s + v * g[i], 0);
    if (!(gd < 0)) { H = null; if (it && fx === f(x) && Math.hypot(...g) < 1e-7) break; d = g.map(v => -v / (1 + Math.hypot(...g))); gd = d.reduce((s, v, i) => s + v * g[i], 0); if (!(gd < 0)) break; }
    let a = 1, y = null, fy = Infinity;
    for (let k = 0; k < 26; k++, a *= 0.5) { y = x.map((v, i) => v + a * d[i]); fy = f(y); if (fy <= fx + 1e-4 * a * gd) break; }
    if (!(fy < fx)) { if (H) { H = null; g = grad(x); if (it % 7 === 6) break; continue; } break; }
    const g2 = grad(y), s = y.map((v, i) => v - x[i]), q = g2.map((v, i) => v - g[i]), sq = s.reduce((t, v, i) => t + v * q[i], 0);
    const drop = fx - fy; x = y; fx = fy; g = g2;
    if (H && sq > 1e-12) {
      const Hq = H.map(r => r.reduce((t, v, j) => t + v * q[j], 0)), qHq = q.reduce((t, v, i) => t + v * Hq[i], 0), k = (1 + qHq / sq) / sq;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) H[i][j] += k * s[i] * s[j] - (Hq[i] * s[j] + s[i] * Hq[j]) / sq;
    } else H = null;
    if (drop < 1e-7) break;
  }
  return [x, fx];
}
const soft = (x, e) => Math.sqrt(x * x + e * e) - e;
/**
 * Improve a plan. free: which dates may move. goal: 'fuel' | 'mass'. slow: cost of one more year, km/s.
 * Returns a solved mission, or null.
 */
export function tune(m, { free, rocket = 'fh', slow = 0.05, goal = 'mass', fine = 2, maxYears = 99, holdBurn = false, iters = 60, risk = 4 } = {}) {
  const n = m.times.length, legsB = Object.keys(m.burns).map(Number), opt = { fine: 0, pick: m.pick, revs: m.revs };
  free ??= m.times.map(() => true);
  const pack = [], x0 = [];
  m.times.forEach((t, i) => { if (free[i]) { pack.push(['t', i]); x0.push(t / 10); } });
  for (const l of legsB) { if (!holdBurn) { pack.push(['b', l]); x0.push(m.burns[l].t / 10); } for (let a = 0; a < 3; a++) { pack.push(['r', l, a]); x0.push(m.burns[l].r[a] / AU / 0.05); } }
  const un = x => {
    const T = m.times.slice(), B = {}; for (const l of legsB) B[l] = { t: m.burns[l].t, r: m.burns[l].r.slice() };
    pack.forEach((k, i) => { if (k[0] === 't') T[k[1]] = x[i] * 10; else if (k[0] === 'b') B[k[1]].t = x[i] * 10; else B[k[1]].r[k[2]] = x[i] * 0.05 * AU; });
    return [T, B];
  };
  let x = x0; if (!x.length) return Object.assign(solve(m.route, m.times, m.burns, { ...opt, fine }) ?? {}, { pick: m.pick, revs: m.revs });
  for (const e of [0.06, 0.006, 0.0006]) {
    const cost = x => {
      const [T, B] = un(x); if (T[0] < T_MIN || T[n - 1] > T_MAX) return 1e3;
      const q = solve(m.route, T, B, { ...opt, fine: e > 0.01 ? 1 : fine }); if (!q) return 1e3;
      let c = 0; for (const l of q.legs) c += soft(l.burn, e); for (const f of q.fly) c += soft(f.burn, e) * risk + 30 * f.short;   // burning beside a planet is risky: avoid it
      if (goal === 'mass') c += q.soi - 3.0204 * Math.log(throwMass(rocket, q.c3) / 5000) + slow * q.years;
      return c + 5 * Math.max(0, q.years - maxYears) ** 2;
    };
    [x] = descend(cost, x, { iters });
  }
  const [T, B] = un(x), out = solve(m.route, T, B, { ...opt, fine });
  return out && Object.assign(out, { pick: m.pick, revs: m.revs });
}
