import * as E from './engine.js';
import { Stage, Ink, COLOR, INK, BAD, pathPoints, flybyPath } from './stage.js';
import { Strip } from './strip.js';
import { CASSINI, OTHERS, cassini } from './real.js';
import { ROUTES } from './search.js';
import { film } from './film.js';
import { checkPage } from './check.js';
import { patch, unpatch } from './patch.js';

const $ = s => document.querySelector(s), { AU, BODY, len, sub, add, mul, unit, dot, cross } = E;
const stage = new Stage($('#stage')), root = document.documentElement, small = () => innerWidth < 761;
const say = (h, s = '') => { if ($('#say').textContent !== h) $('#say').textContent = h; if ($('#sub').textContent !== s) $('#sub').textContent = s; };
const acts = (...b) => { $('#acts').replaceChildren(...b.filter(Boolean).map(([t, f, main]) => { const e = document.createElement('button'); e.textContent = t; e.dataset.touch = ''; if (main) e.className = 'main'; e.onclick = f; return e; })); };
const read = (big = '', unitText = '', note = '', tone = INK, extra = '') => { $('#read').style.setProperty('--tone', tone); $('#read').innerHTML = big === '' ? '' : `<b>${big}${unitText ? `<small>${unitText}</small>` : ''}</b>${note ? `<i>${note}</i>` : ''}${extra}`; };
const num = (v, d = 1) => Math.abs(v).toLocaleString('en', { minimumFractionDigits: d, maximumFractionDigits: d });
const line = (o, room = 'map') => { const l = new Ink(stage, o); stage[room].add(l.mesh); l.show(false); return l; };
const cas = cassini(), casPath = pathPoints(cas, (a, k) => E.coast(a.r, a.v, a.T * k));

// ---------- names beside planets
const tags = {};
for (const p of ['V', 'E', 'M', 'J', 'S']) { const s = document.createElement('span'); s.textContent = BODY[p].name; $('#names').append(s); tags[p] = s; }
stage.showNames = [];
stage.labels.push(st => {
  for (const p in tags) {
    const on = st.room === 'map' && st.showNames.includes(p); tags[p].hidden = !on; if (!on) continue;
    const b = st.balls[p].position, [x, y, ok] = st.toScreen([b.x, b.y, b.z]), r = st.balls[p].scale.x / st.pxAU(st.eye.position.distanceTo(b)); tags[p].hidden = !ok;
    const gap = r * (p === 'S' ? 2.35 : 1) + 7; tags[p].style.transform = `translate(${x + gap > st.w - 52 ? x - gap - 46 : x + gap}px, ${y - 10}px)`;
  }
});

// ---------- chapters
const chapters = [];
let ch = null, idx = -1;
const done = new Set(JSON.parse(sessionStorage.getItem('done') || '[]'));
const finish = i => { done.add(i); sessionStorage.setItem('done', JSON.stringify([...done])); rail(); };
function rail() { [...$('#rail').children].forEach((b, i) => { b.setAttribute('aria-current', i === idx); b.classList.toggle('done', done.has(i)); }); }
export function go(i) {
  ch?.leave?.(); idx = i; ch = chapters[i]; read(); acts(); say(''); $('#strip').hidden = $('#years').hidden = $('#check').hidden = true; document.body.className = '';
  stage.ship('map', null); stage.ship('close', null); stage.showNames = []; stage.leave(); rail(); ch.enter(); if (location.hash.slice(1) !== ch.id && !location.hash.startsWith('#fly=')) history.replaceState(null, '', i ? '#' + ch.id : location.pathname);
  $('#rail').classList.toggle('solid', i === 5); window.Amogh?.tuck?.(small() && i > 0); window.Amogh?.refresh?.();
}
const orbitView = { drag(dx, dy) { const v = stage.view[stage.room]; stage.look(stage.room, { az: v.az - dx * 0.006, el: Math.max(stage.room === 'map' ? 0.12 : -1.5, Math.min(1.5, v.el + dy * 0.005)) }, 1); } };

// ---------- 1 · Throw
{
  const aimLine = line({ width: 2.2, dash: 0.03, alpha: 0.55 }), flown = line({ width: 3.2 }), pull = line({ width: 3 }), MAX = 6.8;
  let t0, craft, vel, t, tries, best, far, state;
  const predict = (r, v) => { const pts = [], when = []; let peak = 0, tp = 0; for (let i = 0; i <= 260; i++) { const d = i * 8, [q] = E.coast(r, v, d), R = len(q) / AU; if (R > peak) { peak = R; tp = d; } pts.push(mul(q, 1 / AU)); when.push(t + d); if (d > tp + 40 && i > 6) break; } return { pts, when, peak, tp }; };
  const home = () => { const s = E.planet('E', t); return [[s[0], s[1], s[2]], [s[3], s[4], s[5]]]; };
  const ch1 = {
    id: 'throw', name: 'Throw',
    enter() {
      t0 = t = E.fromUTC(Date.now()); tries = 0; best = 0; state = 'ready'; stage.setTime(t); stage.drawOrbits(t);
      const s = E.planet('S', t), sa = Math.atan2(s[1], s[0]); stage.look('map', { at: [0, 0, 0], d: small() ? 27 : 19, az: sa - (small() ? 2.75 : 2.14), el: small() ? 0.8 : 0.72, sx: small() ? 0 : -0.06, sy: small() ? -0.06 : -0.09 }, idx === 0 && !this.was); this.was = 1;
      stage.showNames = ['E', 'J', 'S']; say('Throw this at Saturn.', 'Pull back from Earth. Let go.'); acts(['Watch Cassini do it', () => play()]); this.rest();
    },
    leave() { for (const l of [aimLine, flown, pull]) l.show(false); },
    rest() { const [r, v] = home(); stage.ship('map', mul(r, 1 / AU), v, small() ? 66 : 74); },
    down(x, y) { if (state === 'fly') return false; const [r] = home(), [a, b] = stage.toScreen(mul(r, 1 / AU)); if (Math.hypot(x - a, y - b) > 130) return false; state = 'aim'; flown.show(false); this.o = [a, b]; this.power = 0; return true; },
    move(x, y) {
      const [r, v] = home(), P = stage.onPlane(x, y), e = mul(r, 1 / AU), away = [e[0] - P[0], e[1] - P[1], 0], px = Math.hypot(x - this.o[0], y - this.o[1]);
      this.power = Math.min(1, px / 170); const s = this.power * MAX, dir = unit(away); vel = add(v, dir, s); craft = r;
      const lim = Math.min(1, 170 / px); pull.set([e, [e[0] - away[0] * lim, e[1] - away[1] * lim, 0]], INK).show(px > 12);
      const q = predict(r, vel); aimLine.set(q.pts, INK).show(px > 12); stage.ship('map', e, vel, small() ? 66 : 74); read(num(s), 'km/s', this.power >= 1 ? 'as hard as a Falcon Heavy can' : 'faster than Earth is going', INK);
    },
    up() { pull.show(false); aimLine.show(false); if (this.power < 0.08) { state = 'ready'; read(); return; } const q = predict(craft, vel); far = q.peak; flown.set(q.pts, INK, q.when); this.q = q; this.s = 0; this.start = t; state = 'fly'; say(' ', ''); acts(); stage.showNames = ['E', 'J', 'S']; },
    tick(dt) {
      if (state !== 'fly') { if (state === 'ready') { t += dt * 1.2; stage.setTime(t); this.rest(); } return; }
      const T = this.q.when.at(-1) - this.start; this.s += dt * Math.max(150, T / 4.2); t = this.start + this.s; stage.setTime(t); flown.u.cut.value = t;
      const [r, v] = E.coast(craft, vel, this.s), R = len(r) / AU; stage.ship('map', mul(r, 1 / AU), v, 54); read(num(Math.min(R, far)), 'of 9.5', 'times Earth\u2019s distance from the Sun', INK);
      if (this.s >= T) { state = 'ready'; tries++; best = Math.max(best, far); finish(0); stage.ship('map', null); t = this.start; stage.setTime(t); this.rest();
        read(num(far), 'of 9.5', 'then it fell back', BAD);
        say(best > 2.4 ? 'It always falls back.' : 'It fell back.', best > 2.4 ? 'That was all a Falcon Heavy has, with a ship as heavy as Cassini.' : 'Pull further. Try throwing the way Earth is moving.');
        acts(best > 2.4 || tries > 1 ? ['Borrow some speed', () => go(1), 1] : null, ['Watch Cassini do it', () => play()]); }
    },
  };
  chapters.push(ch1);
}

// ---------- 2 · Borrow
{
  const inn = line({ width: 3, dash: 0 }, 'close'), out = line({ width: 4.2 }, 'close'), trail = [0, 1, 2, 3, 4].map(() => line({ width: 1.4, alpha: 0.4, order: 1 }, 'close'));
  const f0 = cas.fly[0], V = cas.vel[1], sun = mul(cas.pos[1], -1), w = f0.vin, Z = unit(cross(f0.vi, f0.vo)), hat = unit(f0.vi), sidew = unit(cross(Z, hat)), vb = len(add(V, f0.vi));
  let b, path, hrs, clock, crash, held, won;
  const aim = off => {                             // off: how far to the side the ship is aimed, in planet radii
    b = off; const { mu, r } = BODY.V, B = Math.abs(off) * r, rp = -mu / w ** 2 + Math.hypot(mu / w ** 2, B), s = off < 0 ? 1 : -1, turn = E.bend(mu, Math.max(rp, 1), w) * s;
    const vo = add(mul(hat, Math.cos(turn) * w), sidew, Math.sin(turn) * w); crash = rp < r + 100;
    const P = flybyPath({ p: 'V', vin: w, vout: w, vi: f0.vi, vo, rp }, 11.5, 180), va = len(add(V, vo)); path = P.pts; hrs = P.hrs;
    let cut = path.length; if (crash) cut = path.findIndex(p => len(p) < 1.005); const mid = Math.round(path.length / 2);
    inn.set(path.slice(0, crash ? Math.max(2, cut) : mid + 1), crash ? BAD : INK).show(true); if (crash) out.show(false); else out.set(path.slice(mid), COLOR.V).show(true);
    const d = va - vb, W = small() ? 190 : 300, sc = W / 46, goal = f0.after;
    const bars = `<svg width="${W}" height="54"><rect x="${W - vb * sc}" y="0" width="${vb * sc}" height="12" fill="${INK}"/><rect x="${W - va * sc}" y="20" width="${va * sc}" height="12" fill="${COLOR.V}"/><path d="M${W - goal * sc} 14v24" stroke="${INK}" stroke-width="2"/><text x="${W - goal * sc}" y="53" font-size="15" text-anchor="middle" fill="#6b7178">Cassini</text></svg>`;
    if (crash) read('Crash', '', 'too close', BAD); else read((d < 0 ? '\u2212' : '+') + num(d), 'km/s', `${Math.round((rp - r) / 10) * 10 > 99999 ? 'far away' : (Math.round((rp - r) / 10) * 10).toLocaleString('en') + ' km above the clouds'}`, d < 0 ? INK : COLOR.V, bars);
    if (!crash && d > f0.after - vb - 0.12 && !won && !held) { won = 1; finish(1); }
    return { d, crash, alt: rp - r };
  };
  chapters.push({
    id: 'borrow', name: 'Borrow',
    enter() {
      won = 0; clock = 0; stage.enter('V', sun, 1.2); const up = Z[2] > 0 ? 1 : -1, az = Math.atan2(V[1], V[0]) - Math.PI / 2;
      stage.look('close', { at: [0, 0, 0], d: small() ? 27 : 20, az, el: 0.86 * up, sx: small() ? 0 : -0.07, sy: small() ? -0.06 : -0.02 }, 1);
      const h = unit(V); trail.forEach((l, i) => { const q = mul(unit(cross([0, 0, 1], h)), (i - 2) * 0.42), a = Math.sqrt(1 - ((i - 2) * 0.42) ** 2) + 0.35; l.set([add(q, h, -a), add(q, h, -a - 3.2 + Math.abs(i - 2) * 0.8)], '#5c4a1c').show(true); });
      say('Pass behind Venus.', 'Drag the path. Venus is racing to the right.'); acts(['Next', () => go(2)]); aim(5.2);
    },
    leave() { inn.show(false); out.show(false); trail.forEach(l => l.show(false)); },
    down(x, y) { held = 1; this.move(x, y); return true; },
    move(x, y) { const P = stage.onPlane(x, y); if (!P) return; const off = Math.max(-9, Math.min(9, dot(P, sidew))); aim(off); clock = 0; },
    up() { held = 0; const r = aim(b); if (r.crash) { say('Too close.', 'Skim the clouds, don\u2019t hit them.'); acts(['Next', () => go(2)]); } else if (r.d < 0) { say('You gave speed away.', 'You passed in front. Try behind.'); acts(['Next', () => go(2)]); } else if (won) { say('Free speed.', 'Venus paid for it. It is too heavy to notice.'); acts(['Now line up five planets', () => go(2), 1]); } else say('Closer.', 'The nearer you pass, the harder it throws you.'); },
    key(k) { const s = { ArrowLeft: -0.15, ArrowRight: 0.15, ArrowUp: -0.15, ArrowDown: 0.15 }[k]; if (s) { held = 0; aim(Math.max(-9, Math.min(9, b + s))); this.up(); return true; } },
    tick(dt) { clock += dt * 0.27; const n = path.length - 1, end = crash ? path.findIndex(p => len(p) < 1.02) / n : 1, k = Math.min(end, clock) * n, i = Math.min(n - 1, Math.floor(k)), q = k - i; const p = path[i].map((v, j) => v + (path[i + 1][j] - v) * q); stage.ship('close', p, sub(path[i + 1], path[i]), small() ? 64 : 84); stage.near.V.ball.rotation.z += dt * 0.03; if (clock > end + 0.18) clock = 0; stage.dirty = true; },
  });
}

// ---------- trip editor, shared by Line up and Plan
const trip = line({ width: 3.4 }), rings = [0, 1, 2, 3, 4].map(() => line({ width: 2.4, order: 6 }));
const PV = E.where;
let mission = null, clock = 0, playing = false, solved = () => {}, drawn = null;
const need = m => m.dsm + m.flyburn + Math.max(0, Math.sqrt(m.c3) - 4.35) + m.bad * 6;
function show(m) {
  mission = m; drawn = pathPoints(m, (a, k) => E.coast(a.r, a.v, a.T * k)); trip.set(drawn.pts, drawn.tones, drawn.when).show(true); trip.u.cut.value = 1e9;
  rings.forEach((l, i) => { const f = m.fly[i], bad = f && (f.burn > 0.12 || !f.ok); if (!bad) return l.show(false); const c = mul(m.pos[i + 1], 1 / AU), R = Math.min(0.16 + f.burn * 0.045, 1.1) * (f.p === 'J' ? 3 : 1), pts = []; for (let k = 0; k <= 48; k++) pts.push([c[0] + R * Math.cos(k / 7.64), c[1] + R * Math.sin(k / 7.64), c[2]]); l.set(pts, BAD).show(true); });
}
const strip = new Strip($('#strip'), {
  onDrag(i, t) { if (!mission) return; playing = false; const T = mission.times.slice(), lo = i ? T[i - 1] + 25 : E.T_MIN, hi = i < T.length - 1 ? T[i + 1] - 25 : E.T_MAX; T[i] = Math.max(lo, Math.min(hi, t)); retime(T); stage.setTime(T[i]); stage.ship('map', mul(E.where(mission, T[i])[0], 1 / AU), E.where(mission, T[i])[1], 44); solved(); },
  onDrop() { solved(true); },
  onSeek(t) { playing = false; clock = Math.max(mission.times[0], Math.min(mission.times.at(-1), t)); place(); },
});
function retime(T) {
  const burns = {}; for (const l in mission.burns) { const a = mission.times[l], b = mission.times[+l + 1], u = (mission.burns[l].t - a) / (b - a); burns[l] = { t: T[l] + u * (T[+l + 1] - T[l]), r: mission.burns[l].r }; }
  let m = E.solve(mission.route, T, burns, { pick: mission.pick, revs: mission.revs, fine: 1 }); if (!m) return; m.pick = mission.pick; m.revs = mission.revs;
  if (Object.keys(burns).length) m = E.tune(m, { free: T.map(() => false), goal: 'fuel', holdBurn: true, fine: 1, iters: 9 }) ?? m;
  show(m); strip.set(m);
}
function place() { const [r, v] = PV(mission, clock); stage.setTime(clock); stage.ship('map', mul(r, 1 / AU), v, small() ? 40 : 46); strip.now = clock; strip.draw(); }
function glide(to, then) {                          // move every date to a better place, with weight
  const a = mission.times.slice(), g = to.times; playing = false; let v = 0;
  const step = k => retime(a.map((t, i) => t + (g[i] - t) * k)); const end = () => { show(to); strip.set(to); solved(true); then?.(); };
  if (window.Amogh?.spring && !matchMedia('(prefers-reduced-motion: reduce)').matches) window.Amogh.spring({ from: 0, to: 1, stiffness: 60, damping: 15, onUpdate: k => { v = k; step(k); }, onDone: end }); else end();
}
const runTrip = dt => { if (!mission) return; if (playing) { clock += dt * (mission.times.at(-1) - mission.times[0]) / 16; if (clock >= mission.times.at(-1)) { clock = mission.times.at(-1); playing = false; } place(); trip.u.cut.value = clock; if (!playing) trip.u.cut.value = 1e9; } };
const fly = () => { clock = mission.times[0]; playing = true; trip.u.cut.value = clock; };
const fuelBar = (v, max, mark, label) => { const W = small() ? 190 : 300, k = x => Math.min(1, x / max) * W; return `<svg width="${W}" height="44"><rect width="${W}" height="12" fill="#d5d9dd"/><rect x="${W - k(v)}" width="${k(v)}" height="12" fill="${v > mark * 1.25 ? BAD : INK}"/><path d="M${W - k(mark)} -4v24" stroke="${INK}" stroke-width="2"/><text x="${W - k(mark)}" y="38" font-size="15" text-anchor="middle" fill="#6b7178">${label}</text></svg>`; };

// ---------- 3 · Line up
{
  let won, moved;
  const start = () => { const T = cas.times.map((t, i) => t + [0, -14, 8, -6, 50, 160][i]); mission = { ...cas, burns: cas.burns }; retime(T); };
  chapters.push({
    id: 'line-up', name: 'Line up',
    enter() {
      won = 0; moved = 0; playing = false; $('#strip').hidden = false; document.body.className = 'lifted'; strip.edit = true; strip.now = null; strip.pick = 1; strip.range = [cas.times[0] - 60, cas.times.at(-1) + 330];
      stage.drawOrbits(cas.times[0]); stage.setTime(cas.times[1]); stage.look('map', { at: [-0.4, 1.5, 0], d: small() ? 24 : 16, az: -1.1, el: 0.98, sx: small() ? 0 : 0.0, sy: small() ? 0.02 : 0.05 }); stage.showNames = ['V', 'E', 'J', 'S'];
      say('Line up five planets.', 'Slide the dates until the red rings are gone.'); acts(['Let it settle', () => this.settle()], ['Next', () => go(3)]);
      solved = drop => { const n = need(mission); moved += drop ? 1 : 0; read(num(n), 'km/s', 'of fuel needed', n > 1 ? BAD : INK, fuelBar(n, 12, 0.61, 'Cassini')); if (drop && n < 1.3 && n > 0.7 && !won) { won = 2; return glide(cas); } if (drop && n < 0.95 && won !== 1) { won = 1; finish(2); say('That is Cassini\u2019s route.', 'Four planets did the work. The engine did almost none.'); acts(['Fly it', fly], ['Now hit the brakes', () => go(3), 1]); } };
      start(); solved();
    },
    leave() { trip.show(false); rings.forEach(l => l.show(false)); mission = null; },
    settle() { glide(cas); }, down: () => 'orbit', tick: runTrip,
  });
}

// ---------- 4 · Brake
{
  const gone = line({ width: 3.6 }, 'close'), next = line({ width: 2.2, dash: 0.02, alpha: 0.6 }, 'close'), burnt = line({ width: 7, order: 7 }, 'close'), { mu, r: R } = BODY.S, THRUST = 0.626 / 96 / 60;
  let r, v, t, used, burning, pts, tones, when, hot, state, setup, wasBound;
  const plan = () => {                              // the real way Cassini came in: speed and direction from its dates
    const vin = cas.vin, w = len(vin), P = stage.near.S.mats[0].uniforms.axis.value, pole = [P.x, P.y, P.z]; let best = null;
    for (let b = 0; b < 6.283; b += 0.02) { const vo = E.swing('S', vin, 80230, b), i = Math.acos(dot(unit(cross(vin, vo)), pole)) * 57.3, e = Math.abs(i - 17); if (!best || e < best.e) best = { e, vo }; }
    return flybyPath({ p: 'S', vin: w, vout: w, vi: vin, vo: best.vo, rp: 80230 }, 11, 400);
  };
  const orbit = (r, v) => { const e = dot(v, v) / 2 - mu / len(r), a = -mu / 2 / e; return { bound: e < 0, days: e < 0 ? 2 * Math.PI * Math.sqrt(a ** 3 / mu) / 86400 : Infinity }; };
  const ahead = () => { const o = orbit(r, v), out = [], span = o.bound ? Math.min(o.days, 60) : 1.6; for (let i = 0; i <= 150; i++) { const [q] = E.coast(r, v, span * (i / 150) ** 2, mu); out.push(mul(q, 1 / R)); if (len(q) > 60 * R) break; } next.set(out, INK).show(true); return o; };
  const board = { id: 'brake', name: 'Brake',
    enter() { stage.enter('S', mul(cas.pos[5], -1), 0.4); setup ??= plan(); const Z = setup.Z, X = setup.X;
      stage.look('close', { at: mul(X, 0.5), d: small() ? 24 : 15, az: 4.25, el: -0.36, sx: small() ? 0 : -0.1, sy: small() ? -0.04 : 0.02 }, 1); this.again(); },
    leave() { for (const l of [gone, next, burnt]) l.show(false); burning = false; },
    again() {
      const P = setup.pts, i0 = P.findIndex((_, i) => setup.hrs[i] > -4.2), a = E.BODY.S; r = mul(P[i0], R); const dir = unit(sub(P[i0 + 1], P[i0])), sp = Math.sqrt(cas.vinf ** 2 + 2 * mu / len(r)); v = mul(dir, sp);
      t = setup.hrs[i0]; used = 0; burning = false; wasBound = 0; pts = [mul(r, 1 / R)]; when = [0]; hot = []; state = 'go'; burnt.show(false); gone.show(false);
      say('Hit the brakes.', 'Hold anywhere to fire the engine.'); acts(['Next', () => go(4)]); ahead(); this.dial();
    },
    dial() { const o = orbit(r, v); read(num(used * 1000, 0), 'm/s', o.bound ? `caught: once round in ${o.days > 999 ? 'years' : Math.round(o.days) + ' days'}` : 'still too fast to stay', o.bound ? COLOR.S : BAD, fuelBar(used, 1, CASSINI.soi, 'Cassini')); return o; },
    down() { if (state !== 'go') return 'orbit'; burning = true; return true; }, move() {}, up() { burning = false; },
    key(k, down) { if (k !== ' ') return; if (state === 'go') burning = down; return true; },
    tick(dt) {
      if (state !== 'go') return; const D = len(r) / R, rate = Math.min(1.5, 0.42 + Math.max(0, D - 2.2) * 0.22), hrs = Math.min(dt, 0.05) * rate, n = 12, h = hrs * 3600 / n; if (used >= 1) burning = false;
      for (let i = 0; i < n; i++) { const acc = q => { const g = -mu / len(q) ** 3; return mul(q, g); }; if (burning) { v = add(v, unit(v), -THRUST * h); used += THRUST * h; } let a = acc(r); const vh = add(v, a, h / 2); r = add(r, vh, h); a = acc(r); v = add(vh, a, h / 2); }
      t += hrs; const p = mul(r, 1 / R); pts.push(p); when.push(pts.length); gone.set(pts, COLOR.J).show(pts.length > 2); if (burning) { hot.push(p); if (hot.length > 2) burnt.set(hot, INK).show(true); }
      stage.ship('close', p, mul(v, burning ? -1 : 1), small() ? 58 : 74); const o = ahead(); this.dial(); stage.near.S.ball.rotation.z += dt * 0.06;
      if (len(r) < R) { state = 'end'; say('Into the clouds.', 'Too much, too early.'); acts(['Try again', () => this.again(), 1], ['Next', () => go(4)]); }
      else if (t > 0 && len(r) > 9 * R) { state = 'end'; const good = o.bound; if (good) finish(3); say(good ? (Math.abs(used - 0.626) < 0.07 ? 'You are in orbit.' : used < 0.72 ? 'Captured.' : 'Captured, but thirsty.') : 'Gone forever.', good ? 'Braking works best at the closest, fastest moment.' : used > 0.3 ? 'Right idea, wrong moment. Brake at the closest point.' : 'Brake longer, right beside Saturn.'); acts(['Try again', () => this.again(), !good], ['Plan your own trip', () => go(4), good]); stage.look('close', { d: small() ? 40 : 30 }); }
    },
  };
  chapters.push(board);
}

// ---------- 5 · Plan
{
  const REAL = [['Pioneer 11', '1973-04-06', 6.4], ['Voyager 2', '1977-08-20', 4.0], ['Voyager 1', '1977-09-05', 3.2], ['Cassini', '1997-10-15', 6.7]].map(([n, d, y]) => [n, E.fromUTC(d), y]);
  let data = null, rocket = 'fh', hover = -1, chosen = -1, job = 0, workers = [], extra = [], W, H, box;
  const cv = $('#years canvas'), g = cv.getContext('2d'), X0 = E.fromUTC('1970-01-01'), X1 = E.fromUTC('2061-01-01');
  const X = t => (small() ? 12 : 74) + (t - X0) / (X1 - X0) * (W - (small() ? 24 : 90)), Y = y => H - 30 - (Math.min(y, 12.4) - 2.6) / 9.8 * (H - 44), kg = d => E.afterBurn(E.throwMass(rocket, d[2]), d[3] / 1000 + E.brake(d.vinf ?? (d.vinf = 5.2)));
  const mass = d => rocket === 'fh' ? d[4] : d[4] * E.throwMass(rocket, d[2]) / E.throwMass('fh', d[2]), rad = d => Math.max(1.3, Math.sqrt(mass(d)) * (small() ? 0.032 : 0.068)), all = () => [...data, ...extra], tone = d => COLOR[d[0].length > 2 ? d[0].at(-2) : 'R'];
  const paint = () => {
    if (!data || $('#years').hidden) return; const r = Math.min(devicePixelRatio || 1, 2); W = cv.clientWidth; H = cv.clientHeight; if (cv.width !== W * r || cv.height !== H * r) { cv.width = W * r; cv.height = H * r; } g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, W, H);
    g.font = '14px Jost, sans-serif'; g.textAlign = 'center'; g.fillStyle = '#6b7178'; g.strokeStyle = '#d5d9dd'; g.lineWidth = 1;
    for (let y = 1970; y <= 2060; y += small() ? 30 : 10) { const x = X(E.fromUTC(`${y}-01-01`)); g.fillText(y, Math.max(18, Math.min(W - 18, x)), H - 8); g.beginPath(); g.moveTo(x, H - 26); g.lineTo(x, H - 31); g.stroke(); }
    g.beginPath(); g.moveTo(0, H - 28); g.lineTo(W, H - 28); g.stroke(); g.textAlign = 'left'; if (!small()) for (const y of [4, 6, 8, 10, 12]) g.fillText(`${y} years`, 2, Y(y) + 4);
    const A = all(); g.globalAlpha = 0.7; A.forEach((d, i) => { g.fillStyle = tone(d); g.beginPath(); g.arc(X(d[1][0]), Y(d[5]), rad(d), 0, 7); g.fill(); }); g.globalAlpha = 1;
    for (const [n, t, y] of REAL) { const x = X(t), q = Y(y); g.lineWidth = 2.5; g.strokeStyle = '#fff'; g.beginPath(); g.arc(x, q, 9, 0, 7); g.stroke(); g.lineWidth = 2; g.strokeStyle = INK; g.beginPath(); g.arc(x, q, 7, 0, 7); g.stroke(); if (!small() || n === 'Cassini') { g.textAlign = n === 'Voyager 2' ? 'right' : 'left'; const L = x + (n === 'Voyager 2' ? -13 : 13), w = g.measureText(n).width; g.fillStyle = 'rgb(255 255 255 / .8)'; g.fillRect(n === 'Voyager 2' ? L - w - 2 : L - 2, q - 9, w + 4, 18); g.fillStyle = INK; g.fillText(n, L, q + 5); } }
    for (const i of [hover, chosen]) if (i >= 0 && A[i]) { const d = A[i]; g.lineWidth = 3; g.strokeStyle = INK; g.beginPath(); g.arc(X(d[1][0]), Y(d[5]), rad(d) + 4, 0, 7); g.stroke(); }
  };
  const near = (x, y) => { let b = small() ? 30 : 22, k = -1; all().forEach((d, i) => { const q = Math.hypot(X(d[1][0]) - x, Y(d[5]) - y) - rad(d) * 0.7; if (q < b) { b = q; k = i; } }); return k; };
  const tell = d => { const n = [...d[0]].map(p => `<span style="display:inline-block;width:${p === 'J' || p === 'S' ? 22 : 15}px;height:${p === 'J' || p === 'S' ? 22 : 15}px;border-radius:50%;background:${COLOR[p]};margin-left:8px;vertical-align:middle"></span>`).join(''); read(num(mass(d) / 1000), 'tonnes', `${E.day(d[1][0])}, ${num(d[5])} years`, tone(d), `<div style="margin-top:12px">${n}</div>`); };
  const load = (d, quick) => {
    const burns = {}; for (const [l, t, ...r] of d[6]) burns[l] = { t, r: mul(r, 1e4) }; const n = d[1].length - 1; let best = null;
    const revs = d.revs ?? [...Array(n)].map((_, i) => !burns[i] && d[1][i + 1] - d[1][i] > 250 && 'VE'.includes(d[0][i]) && 'VE'.includes(d[0][i + 1]) ? 1 : 0), go = (i, pick) => { if (i === n) { const m = E.solve(d[0], d[1], burns, { revs, pick, fine: 1 }); if (m && (!best || need(m) + m.soi < best.s)) best = { s: need(m) + m.soi, m: Object.assign(m, { revs, pick }) }; return; } for (let k = 0; k <= revs[i] * 2; k++) go(i + 1, [...pick, k]); };
    if (d.pick) best = { m: Object.assign(E.solve(d[0], d[1], burns, { revs, pick: d.pick, fine: 1 }), { revs, pick: d.pick }) }; else go(0, []);
    return best && (quick ? best.m : E.tune(best.m, { rocket, slow: 0.05, maxYears: d[5] + 0.4 }) ?? best.m);
  };
  const plan5 = { id: 'plan', name: 'Plan',
    async enter() {
      document.body.className = 'lifted-years'; stage.showNames = ['E', 'J', 'S']; const t = E.fromUTC(Date.now()); stage.drawOrbits(t); stage.setTime(t); stage.look('map', { at: [0, 0, 0], d: small() ? 40 : 36, az: -1.4, el: 1.02, sx: small() ? 0 : -0.14, sy: small() ? 0.12 : 0.17 });
      $('#years').hidden = false; this.list(); data ??= (await import('../data/windows.js')).default; if (ch !== this) return; paint();
      const h = location.hash.startsWith('#fly=') && !this.opened && unpatch(location.hash); this.opened = 1;
      if (h) { if (h.rocket in E.ROCKETS) rocket = h.rocket; const m = E.solve(h.route, h.times, h.burns, { pick: h.pick, revs: h.revs, fine: 2 }); if (m) return this.show(Object.assign(m, { pick: h.pick, revs: h.revs })); }
      if (chosen >= 0) tell(all()[chosen]);
    },
    list() { stage.look('map', { at: [0, 0, 0], d: small() ? 40 : 36, az: -1.4, el: 1.02, sx: small() ? 0 : -0.14, sy: small() ? 0.12 : 0.17 }); stage.showNames = ['E', 'J', 'S']; trip.show(false); rings.forEach(l => l.show(false)); stage.ship('map', null); mission = null; $('#strip').hidden = true; $('#years').hidden = false; document.body.className = 'lifted-years'; say('Pick a year.', 'Every dot is a real way to Saturn. Bigger dots carry more.'); this.buttons(); paint(); },
    buttons() { acts(...Object.entries(E.ROCKETS).filter(([k]) => k !== 'titan').map(([k, r]) => [r.name, () => { rocket = k; this.buttons(); paint(); if (chosen >= 0) tell(all()[chosen]); }])); [...$('#acts').children].forEach((b, i) => b.setAttribute('aria-pressed', Object.keys(E.ROCKETS)[i] === rocket)); },
    open(d) {
      const m = load(d); if (m) this.show(m);
    },
    show(m) {
      $('#years').hidden = true; $('#strip').hidden = false; document.body.className = 'lifted'; strip.edit = true; strip.pick = 0; strip.range = [m.times[0] - 80, m.times.at(-1) + 200]; stage.drawOrbits(m.times[0]); finish(4);
      stage.showNames = [...new Set(m.route)]; const far = 7; stage.look('map', { at: mul(m.pos.at(-1), 0.3 / AU), d: small() ? 27 : 21, az: Math.atan2(m.pos.at(-1)[1], m.pos.at(-1)[0]) - 2.25, el: 0.95, sx: small() ? 0 : -0.1, sy: 0.05 }); show(m); strip.set(m); this.m0 = m;
      solved = () => { const q = mission, bad = q.fly.some(f => f.burn > 0.12 || !f.ok), w = E.delivered(q, rocket); say(`${q.route.length > 2 ? 'Past ' + [...q.route].slice(1, -1).map(p => BODY[p].name).join(', ') : 'Straight there'}.`, `${E.day(q.times[0])} to ${E.day(q.times.at(-1))}`); read(num(w / 1000), 'tonnes', `reaches Saturn in ${num(q.years)} years`, bad ? BAD : INK, fuelBar(q.dsm + q.flyburn + q.soi, 4, cas.dsm + CASSINI.soi, 'Cassini\u2019s fuel')); };
      solved(); fly(); acts(['Fly again', fly], ['Tune it', () => { const m = E.tune(mission, { rocket, slow: 0.05, maxYears: mission.years + 1 }); if (m) glide(m); }], ['Search this year', () => this.hunt()], ['Make a patch', () => patch(mission, rocket)], ['All years', () => this.list()]);
    },
    hunt() {                                         // run the full search live, on every core
      const id = ++job, mid = mission.times[0], total = {}; let left = ROUTES.length, n = 0; const q = { from: mid - 180, to: mid + 180, maxYears: 11, rocket, keep: 5, slow: 0.1 }, queue = [...ROUTES], found = [];
      this.list(); say('Searching.', 'Trying every date and every order of planets, on your machine.'); acts();
      const N = Math.min(navigator.hardwareConcurrency || 4, 8, ROUTES.length); while (workers.length < N) workers.push(new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }));
      const feed = w => { const route = queue.shift(); if (route) w.postMessage({ id, route, q }); };
      for (const w of workers) { w.onmessage = e => { if (e.data.id !== id || ch !== this) return; const { tick, done: fin, paths } = e.data; if (tick) { total[e.data.route ?? w] = tick; } if (fin) { n += paths; left--; for (const m of e.data.found) { const s = Object.assign(E.solve(m.route, m.times, m.burns, { pick: m.pick, revs: m.revs, fine: 2 }) ?? {}, {}); if (!s.times) continue; const d = [m.route, m.times, s.c3, (s.dsm + s.flyburn) * 1000, E.delivered(s, 'fh'), s.years, Object.entries(m.burns).map(([l, b]) => [+l, b.t, ...mul(b.r, 1e-4)])]; d.pick = m.pick; d.revs = m.revs; found.push(d); extra.push(d); } feed(w); }
          read(num(n / 1000, 0) + 'k', 'paths', `${found.length} ways found`, INK); paint(); if (!left) { say(found.length ? `${found.length} ways found.` : 'Nothing this year.', 'Tap a dot to fly it.'); this.buttons(); } }; feed(w); }
    },
    leave() { trip.show(false); rings.forEach(l => l.show(false)); mission = null; job++; },
    down: () => 'orbit', tick: runTrip, paint,
  };
  chapters.push(plan5);
  const at = e => { const r = cv.getBoundingClientRect(); return near(e.clientX - r.left, e.clientY - r.top); };
  cv.addEventListener('pointermove', e => { if (!data) return; const k = at(e); if (k !== hover) { hover = k; paint(); const i = k >= 0 ? k : chosen; if (i >= 0) tell(all()[i]); } });
  cv.addEventListener('click', e => { if (!data) return; const k = at(e); if (k >= 0) { chosen = k; plan5.open(all()[k]); } });
  cv.addEventListener('keydown', e => { if (!data) return; const s = { ArrowRight: 1, ArrowLeft: -1, ArrowUp: 10, ArrowDown: -10 }[e.key]; if (s) { chosen = Math.max(0, Math.min(all().length - 1, (chosen < 0 ? 0 : chosen) + s)); tell(all()[chosen]); paint(); e.preventDefault(); } if (e.key === 'Enter' && chosen >= 0) plan5.open(all()[chosen]); });
  addEventListener('resize', paint); plan5.current = () => mission;
}

// ---------- 6 · Check
chapters.push({ id: 'check', name: 'Check', enter() { $('#check').hidden = false; checkPage($('#check'), cas, casPath); finish(5); }, leave() {} });

// ---------- the film
function play() { ch?.leave?.(); acts(); read(); $('#strip').hidden = $('#years').hidden = true; document.body.className = 'filming lifted'; film.start({ stage, cas, casPath, trip, strip, read, line, onEnd: () => { document.body.className = ''; go(idx === 0 || idx < 0 ? 1 : idx); } }); }
$('#stop').onclick = () => film.stop();
document.querySelector('#patch').addEventListener('close', () => stage.dirty = true);

// ---------- wiring
for (const [i, c] of chapters.entries()) { const b = document.createElement('button'); b.textContent = c.name; b.onclick = () => { if (film.on) film.stop(true); go(i); }; $('#rail').append(b); }
const cvs = $('#stage'); let mode = null, lx = 0, ly = 0; const touches = new Map();
cvs.addEventListener('pointerdown', e => { touches.set(e.pointerId, [e.clientX, e.clientY]); lx = e.clientX; ly = e.clientY; if (film.on || !ch) return; const r = ch.down?.(lx, ly); mode = r === true ? 'play' : 'orbit'; cvs.classList.add('pull'); cvs.setPointerCapture(e.pointerId); });
cvs.addEventListener('pointermove', e => {
  if (!touches.has(e.pointerId)) return; const old = touches.get(e.pointerId); touches.set(e.pointerId, [e.clientX, e.clientY]);
  if (touches.size === 2 && mode === 'orbit') { const [a, b] = [...touches.values()], o = [...touches.entries()].map(([k, v]) => k === e.pointerId ? old : v), z = Math.hypot(o[0][0] - o[1][0], o[0][1] - o[1][1]) / Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])); stage.look(stage.room, { d: Math.max(1.2, Math.min(60, stage.view[stage.room].d * z)) }, 1); }
  else if (mode === 'play') ch.move(e.clientX, e.clientY); else if (mode === 'orbit') orbitView.drag(e.clientX - lx, e.clientY - ly); lx = e.clientX; ly = e.clientY;
});
const lift = e => { if (!touches.delete(e.pointerId)) return; if (mode === 'play') ch.up?.(); if (!touches.size) { mode = null; cvs.classList.remove('pull'); } };
cvs.addEventListener('pointerup', lift); cvs.addEventListener('pointercancel', lift);
cvs.addEventListener('wheel', e => { e.preventDefault(); const r = stage.room; stage.look(r, { d: Math.max(r === 'map' ? 1.2 : 2.6, Math.min(60, (stage.want[r].d ?? stage.view[r].d) * Math.exp(e.deltaY * 0.0012))) }); }, { passive: false });
addEventListener('keydown', e => { if (e.target.closest?.('input,button,canvas[tabindex],dialog')) return; if (film.on) { if (e.key === 'Escape') film.stop(); return; } if (ch?.key?.(e.key, true)) return e.preventDefault(); if (e.key === 'PageDown' && idx < 5) go(idx + 1); if (e.key === 'PageUp' && idx > 0) go(idx - 1); });
addEventListener('keyup', e => { if (e.key === ' ') ch?.key?.(' ', false); });
addEventListener('hashchange', () => { const i = chapters.findIndex(c => '#' + c.id === location.hash); if (i >= 0 && i !== idx) go(i); });

let last = performance.now();
const tick = now => { const dt = Math.min(0.1, (now - last) / 1000); last = now; step(dt); requestAnimationFrame(tick); };
const step = dt => { if (film.on) film.tick(dt); else ch?.tick?.(dt); stage.frame(dt); };
const first = location.hash.startsWith('#fly=') ? 4 : chapters.findIndex(c => '#' + c.id === location.hash);
go(first < 0 ? 0 : first); if (!new URLSearchParams(location.search).has('hold')) requestAnimationFrame(tick);
if (new URLSearchParams(location.search).has('film')) play();
Object.assign(window, { MA: { stage, E, cas, go, step, play, film, chapters, strip, get mission() { return mission; } } });
