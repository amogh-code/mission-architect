// The one-click demo: Cassini's trip in about seventy seconds. Same engine, same rooms, no video.
import { BODY, AU, day, coast, len, mul, sub, unit, add } from './engine.js';
import { INK, COLOR, flybyPath } from './stage.js';

const $ = s => document.querySelector(s), ease = k => k * k * (3 - 2 * k), small = () => innerWidth < 761;
export const film = {
  on: false,
  start(o) {
    Object.assign(this, o); this.on = true; const { stage, cas, strip } = this, T = cas.times, F = cas.fly; $('#film').hidden = false; $('#cap').textContent = '';
    this.ink ??= this.line({ width: 4 }, 'close'); this.ink2 ??= this.line({ width: 4 }, 'close');
    $('#strip').hidden = false; strip.edit = false; strip.set(cas, [T[0] - 60, T[5] + 60]); this.trip.set(this.casPath.pts, this.casPath.tones, this.casPath.when).show(true); stage.drawOrbits(T[0]); stage.showNames = ['V', 'E', 'J', 'S'];
    const map = (a, b, s, cap, view) => ({ s, cap, begin: () => { stage.leave(); stage.look('map', { ...view, d: view.d * (small() ? 1.35 : 1), sx: small() ? 0 : view.sx ?? -0.13, sy: view.sy ?? 0.03 }, this.i === 0); }, tick: k => this.at(a + (b - a) * k) });
    const fly = (i, s, cap, el = 0.95) => ({ s, cap, begin: () => this.enter(i, el), tick: k => this.pass(i, k) });
    const g = v => `+${v.toFixed(1)} km/s`;
    this.shots = [
      map(T[0], T[0] + 70, 5, 'October 1997. Cassini leaves Earth.', { sx: -0.2, sy: -0.06, at: mul(cas.pos[0], 0.7 / AU), d: 2.8, az: -1.9, el: 0.8 }),
      map(T[0] + 70, T[1] - 2, 5, 'It falls inward. Saturn is the other way.', { at: [0, 0, 0], d: 4.4, az: -1.5, el: 0.95 }),
      fly(0, 8, 'It slips behind Venus, and Venus pulls it along.'),
      map(T[1] + 2, T[2] - 2, 7, 'Out, round, and back for more.', { at: [0.2, 0.2, 0], d: 5.4, az: -1.2, el: 1.05 }),
      fly(1, 6, 'Venus again.'),
      map(T[2] + 2, T[3] - 2, 3, '55 days later: home.', { at: mul(cas.pos[3], 0.6 / AU), d: 3, az: -0.8, el: 0.85 }),
      fly(2, 6, 'Earth gives it a shove too.'),
      map(T[3] + 2, T[4] - 6, 6, 'Now it is fast enough to go far.', { at: mul(cas.pos[4], 0.45 / AU), d: 10, az: -1.5, el: 0.95 }),
      fly(3, 6, 'Jupiter pulls from ten million kilometres away.', 0.1),
      map(T[4] + 6, T[5], 8, 'Three and a half years of coasting.', { at: mul(cas.pos[5], 0.35 / AU), d: 19, az: -1.3, el: 1 }),
      { s: 9, cap: 'July 2004. Saturn.', begin: () => this.arrive(), tick: k => { const p = this.arr, n = p.length - 1, q = Math.min(n - 1, Math.floor(k * n)), f = k * n - q; stage.ship('close', add(p[q], mul(sub(p[q + 1], p[q]), f)), sub(p[q], p[q + 1]), small() ? 54 : 74); this.ink.u.cut.value = k; stage.near.S.ball.rotation.z += 0.0012; } },
    ];
    this.g = g; this.i = -1; this.next();
  },
  next() { this.i++; this.k = 0; const s = this.shots[this.i]; if (!s) return this.stop(); this.ink.show(false); this.ink2.show(false); this.read(); const c = $('#cap'); c.style.opacity = 0; clearTimeout(this.w); this.w = setTimeout(() => { c.textContent = s.cap; c.style.opacity = 1; }, 220); s.begin(); s.tick(0); },
  at(t) { const { stage, cas, trip, strip } = this; let l = cas.legs.findIndex((_, i) => t < cas.times[i + 1]); if (l < 0) l = cas.legs.length - 1; const a = cas.legs[l].arcs.find(a => t <= a.t + a.T) ?? cas.legs[l].arcs.at(-1), [r, v] = coast(a.r, a.v, Math.min(a.T, t - a.t)); stage.setTime(t); stage.ship('map', mul(r, 1 / AU), v, small() ? 50 : 62); trip.u.cut.value = t; strip.now = t; strip.draw(); this.read(len(v).toFixed(1), 'km/s', day(t), l ? COLOR[cas.route[l]] : INK); },
  enter(i, el) {
    const { stage, cas } = this, f = cas.fly[i], p = f.p, far = p === 'J' ? 260 : 11, P = flybyPath(f, p === 'J' ? 158 : 13, 220), V = cas.vel[i + 1]; this.P = P;
    stage.enter(p, mul(cas.pos[i + 1], -1), 0.8); const h = Math.floor(P.pts.length / 2); this.ink.set(P.pts.slice(0, h + 1), i ? COLOR[cas.route[i]] : INK, P.pts.slice(0, h + 1).map((_, k) => k)); this.ink2.set(P.pts.slice(h), COLOR[p], P.pts.slice(h).map((_, k) => k + h));
    const S = cas.pos[i + 1], side = S[0] * V[1] - S[1] * V[0] > 0 && p === 'E' ? -1 : 1, far2 = p === 'J', near = P.pts[h]; stage.look('close', far2 ? { at: [0, 0, 0], d: small() ? 15 : 10, az: Math.atan2(-near[1], -near[0]) + 0.1, el, sx: small() ? 0 : -0.16, sy: 0.06 } : { at: [0, 0, 0], d: small() ? 27 : 20, az: Math.atan2(V[1], V[0]) - Math.PI / 2 * side, el: el - 0.12, sx: small() ? 0 : -0.11, sy: small() ? 0 : -0.02 }, 1); stage.look('close', { az: stage.view.close.az + (far2 ? 0.12 : 0.45 * side), d: stage.view.close.d * 0.86 });
    this.strip.now = cas.times[i + 1]; this.strip.draw();
  },
  pass(i, k) {
    const { stage, cas } = this, f = cas.fly[i], P = this.P, n = P.pts.length - 1, u = Math.min(1, k * 1.08) * n, q = Math.min(n - 1, Math.floor(u)), p = add(P.pts[q], mul(sub(P.pts[q + 1], P.pts[q]), u - q));
    this.ink.u.cut.value = u; this.ink2.u.cut.value = u; stage.ship('close', p, sub(P.pts[q + 1], P.pts[q]), small() ? 60 : 82); stage.near[f.p].ball.rotation.z += f.p === 'V' ? 0 : 0.0015;
    const w = ease(Math.min(1, Math.max(0, (k - 0.42) / 0.3))), v = f.before + (f.after - f.before) * w; this.read(v.toFixed(1), 'km/s', w > 0 ? `${this.g((f.after - f.before) * w)} from ${BODY[f.p].name}` : BODY[f.p].name, w > 0 ? COLOR[f.p] : INK);
  },
  arrive() {
    const { stage, cas } = this; stage.enter('S', mul(cas.pos[5], -1), 0.4); this.read('6.7', 'years', '3.5 billion kilometres', COLOR.S); const ax = stage.near.S.mats[0].uniforms.axis.value, P = [ax.x, ax.y, ax.z], s = unit(mul(cas.pos[5], -1)); // an easy arc above the rings
    const X = unit(sub(s, mul(P, s[0] * P[0] + s[1] * P[1] + s[2] * P[2]))), Y = [P[1] * X[2] - P[2] * X[1], P[2] * X[0] - P[0] * X[2], P[0] * X[1] - P[1] * X[0]]; this.arr = [...Array(90)].map((_, i) => { const a = -1.1 + i / 89 * 1.75, r = 2.9 + (1 - i / 89) ** 2 * 3; return add(add(mul(X, r * Math.cos(a)), mul(Y, r * Math.sin(a))), mul(P, -0.5 - (1 - i / 89) * 0.9)); });
    this.ink.set(this.arr, COLOR.J); stage.look('close', { at: [0, 0, 0], d: small() ? 22 : 14, az: Math.atan2(s[1], s[0]) - 0.9, el: -0.2, sx: small() ? 0 : -0.1, sy: 0.05 }, 1); stage.look('close', { d: small() ? 17 : 10.4, az: Math.atan2(s[1], s[0]) - 0.35, el: -0.34 });
  },
  tick(dt) { const s = this.shots[this.i]; this.k += dt / s.s; s.tick(Math.min(1, this.k)); if (this.k >= 1) this.next(); },
  stop(silent) { if (!this.on) return; this.on = false; clearTimeout(this.w); $('#film').hidden = true; $('#cap').textContent = ''; this.ink.show(false); this.ink2.show(false); this.trip.show(false); this.trip.u.cut.value = 1e9; this.stage.leave(); this.strip.edit = true; if (silent) document.body.className = ''; else this.onEnd(); },
};
