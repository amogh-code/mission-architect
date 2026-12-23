// Find routes nobody told us about. A grid of dates is joined leg by leg; only the best arrivals per day and speed survive.
import { BODY, SUN, AU, DAY, planet, lambert, coast, solve, tune, flyby, throwMass, brake, delivered, dot, len, sub, add, mul, unit, bend, T_MIN, T_MAX } from './engine.js';

export const ROUTES = ['ES', 'EES', 'EJS', 'EEJS', 'EVES', 'EVEES', 'EVVES', 'EVEJS', 'EVVEJS', 'EVEEJS'];
const STEP = { V: 5, E: 6, J: 24, S: 60 };
// days a leg may take: [shortest, longest]
const SPAN = { EV: [80, 480], VE: [40, 480], EJ: [400, 1500], JS: [500, 2200], ES: [1100, 3300], VJ: [500, 1500], VS: [1100, 3300], VV: [330, 700], EE: [330, 1160] };
const K = 3.0204;                                         // km/s of fuel per factor e of mass
const memo = new Map();
const at = (p, t) => { const k = p + t; let v = memo.get(k); if (!v) { const s = planet(p, t); v = [[s[0], s[1], s[2]], [s[3], s[4], s[5]]]; memo.set(k, v); } return v; };

function pass(p, a, vin, vo) {                            // quick flyby cost, or -1
  const b = len(vo), dv = Math.abs(a - b); if (dv > 1.3) return -1;
  const B = BODY[p], m = (a + b) / 2, turn = Math.acos(Math.max(-1, Math.min(1, dot(vin, vo) / a / b))), s = Math.sin(turn / 2);
  const lim = bend(B.mu, B.r + B.min, m); if (turn > lim + 0.12) return -1;
  const rp = Math.max(B.r + B.min, (1 / Math.max(s, 1e-6) - 1) * B.mu / (m * m));
  return Math.abs(Math.sqrt(a * a + 2 * B.mu / rp) - Math.sqrt(b * b + 2 * B.mu / rp)) * 1.6 + 6 * Math.max(0, turn - lim);
}
/** Leave planet p at t with relative speed vo, burn at the far point, come back to p on day t2. */
function loop(p, t, vo, spans) {
  const [r, vp] = at(p, t), v = add(vp, vo), R = len(r), a = 1 / (2 / R - dot(v, v) / SUN);
  if (!(a > 0) || a > 3.2 * AU) return [];
  const P = 2 * Math.PI * Math.sqrt(a ** 3 / SUN) / DAY, rv = dot(r, v), ec = 1 - R / a, es = rv / Math.sqrt(SUN * a);
  const E = Math.atan2(es, ec), e = Math.hypot(es, ec); if (e < 0.02) return [];
  let far = (Math.PI - (E - e * Math.sin(E))) / (2 * Math.PI) * P; if (far < 20) far += P;
  const [rb, vb] = coast(r, v, far), out = [], y = BODY[p].year, st = STEP[p] * 1.5;
  for (let t2 = Math.ceil((t + Math.max(spans[0], P * 0.8)) / st) * st; t2 <= t + Math.min(spans[1], P * 1.22); t2 += st) {
    if (t2 - t - far < 30) continue;
    const near = (t2 - t) / y % 1; if (near > 0.3 && near < 0.7) continue;       // the planet must be back near the start
    const L = lambert(rb, at(p, t2)[0], t2 - t - far, 0)[0]; if (!L) continue;
    const dv = len(sub(L[0], vb)); if (dv < 1.1) out.push([t2, dv, sub(L[1], at(p, t2)[1]), { t: t + far, r: rb }]);
  }
  return out;
}

/** Search one route. q: {from, to, maxYears, rocket, slow, keep}. Returns tuned missions, best first. */
export function search(route, q, tick = () => {}) {
  const { from, to, maxYears = 12, rocket = 'fh', slow = 0.12, keep = 8 } = q, n = route.length - 1;
  const launch = c3 => -K * Math.log(throwMass(rocket, c3) / 5000), end = t => t + maxYears * 365.25;
  memo.clear(); let paths = 0, level = [];
  const put = (map, s) => { const k = s.t + ':' + Math.round(s.a / 0.5) + ':' + (n > 2 ? Math.round((s.t0) / 60) : 0), o = map.get(k); if (!o || s.J < o.J) map.set(k, s); };
  for (let leg = 0; leg < n; leg++) {
    const p = route[leg], d = route[leg + 1], span = SPAN[p + d], st = STEP[d], map = new Map(), last = leg === n - 1;
    const land = (s, t2, vin, cost, burn) => {
      const a = len(vin); let J = s.J + cost; if (last) J += brake(a) + slow * (t2 - s.t0) / 365.25;
      put(map, { t: t2, t0: s.t0, vin, a, J, up: s, burn });
    };
    if (leg === 0) {
      for (let t0 = Math.ceil(from / STEP.E) * STEP.E; t0 <= to; t0 += STEP.E) {
        const [r, v] = at('E', t0), s0 = { t: t0, t0, J: 0, up: null };
        if (p === d) {
          for (const lv of [4.9, 5.05, 5.2, 5.35, 5.6, 6.7, 6.95, 7.2]) for (const tilt of [-0.12, 0, 0.12]) {
            const u = unit(v), w = unit(r), vo = mul(add(mul(u, Math.cos(tilt)), w, Math.sin(tilt)), lv);
            for (const [t2, dv, vin, b] of loop('E', t0, vo, [600, 1200])) { paths++; land(s0, t2, vin, launch(lv * lv) + dv, b); }
          }
        } else for (let t = Math.ceil((t0 + span[0]) / st) * st; t <= Math.min(t0 + span[1], end(t0), T_MAX); t += st) {
          const Z = at(d, t);
          for (const L of lambert(r, Z[0], t - t0, span[1] < 600 && t - t0 > 250 ? 1 : 0)) {
            paths++; const o = sub(L[0], v), c3 = dot(o, o); if (c3 > (n < 3 ? 125 : 62)) continue;
            land(s0, t, sub(L[1], Z[1]), launch(c3), null);
          }
        }
      }
    } else {
      const byDay = new Map(); for (const s of level) (byDay.get(s.t) ?? byDay.set(s.t, []).get(s.t)).push(s);
      for (const [t, ss] of byDay) {
        const [r, v] = at(p, t);
        if (p === d) {
          const u = unit(v), w = unit(sub(r, mul(u, dot(r, u))));
          for (const s of ss) for (let g = -1.2; g <= 1.21; g += 0.15) {
            const vo = mul(add(mul(u, Math.cos(g)), w, Math.sin(g)), s.a), c = pass(p, s.a, s.vin, vo); if (c < 0) continue;
            for (const [t2, dv, vin, b] of loop(p, t, vo, span)) { paths++; if (t2 < end(s.t0)) land(s, t2, vin, c + dv, b); }
          }
        } else {
          const lim = Math.min(t + span[1], T_MAX, Math.max(...ss.map(s => end(s.t0))));
          for (let t2 = Math.ceil((t + span[0]) / st) * st; t2 <= lim; t2 += st) {
            const Z = at(d, t2);
            for (const L of lambert(r, Z[0], t2 - t, span[1] < 600 && t2 - t > 250 ? 1 : 0)) {
              paths++; const vo = sub(L[0], v), vi = sub(L[1], Z[1]); if (len(vo) > 19) continue;
              for (const s of ss) { if (t2 > end(s.t0)) continue; const c = pass(p, s.a, s.vin, vo); if (c >= 0) land(s, t2, vi, c, null); }
            }
          }
        }
      }
    }
    level = [...map.values()].sort((a, b) => a.J - b.J).slice(0, last ? 4000 : 9000);
    tick({ leg: leg + 1, of: n, paths, alive: level.length });
    if (!level.length) return { paths, found: [] };
  }
  // separate families, then tune each one
  const seeds = [];
  for (const s of level) {
    const T = [], B = []; for (let k = s; k; k = k.up) { T.unshift(k.t); B.unshift(k.burn); }
    if (seeds.some(o => o.T.every((t, i) => Math.abs(t - T[i]) < (i < n - 1 ? 30 : 150)))) continue;
    seeds.push({ T, B, J: s.J }); if (seeds.length >= keep * 2) break;
  }
  const found = [];
  for (const { T, B } of seeds) {
    const burns = {}; B.forEach((b, i) => { if (b) burns[i - 1] = b; });
    let m = pickRevs(route, T, burns); if (!m) continue;
    m = tune(m, { rocket, slow, maxYears, iters: 60 });
    if (!m || m.bad > 0.004 || m.flyburn > 0.06 || m.times[0] < from - 25 || m.times[0] > to + 25) continue;
    m.kg = delivered(m, rocket); m.score = m.dsm + m.flyburn + m.soi + launch(m.c3) + slow * m.years;
    if (found.some(o => o.times.every((t, i) => Math.abs(t - m.times[i]) < 20))) continue;
    found.push(m); tick({ leg: n, of: n, paths, found: found.length });
    if (found.length >= keep) break;
  }
  return { paths, found: found.sort((a, b) => a.score - b.score) };
}
/** Legs longer than one lap have several solutions: take the combination that hangs together best. */
function pickRevs(route, T, burns) {
  const n = route.length - 1; let best = null, bc = Infinity;
  const revs = [...Array(n)].map((_, i) => !burns[i] && T[i + 1] - T[i] > 250 && 'VE'.includes(route[i]) && 'VE'.includes(route[i + 1]) ? 1 : 0);
  const go = (i, pick) => {
    if (i === n) { const m = solve(route, T, burns, { revs, pick }); if (m) { const c = m.dsm + 2 * m.flyburn + 6 * m.bad + 0.06 * m.c3 + m.soi; if (c < bc) { bc = c; best = Object.assign(m, { revs, pick: pick.slice() }); } } return; }
    for (let k = 0; k <= revs[i] * 2; k++) go(i + 1, [...pick, k]);
  };
  go(0, []); return best;
}
