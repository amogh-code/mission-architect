// The strip along the bottom: speed around the Sun over time. It is a chart, a clock and the control for every date.
import { BODY, day, coast, len } from './engine.js';
import { COLOR, INK, BAD } from './stage.js';

export class Strip {
  constructor(el, { onDrag, onDrop, onSeek }) {
    this.el = el; this.cv = el.querySelector('canvas'); this.g = this.cv.getContext('2d'); this.m = null; this.now = null; this.pick = 1; this.edit = true; this.shift = {};
    let held = -1, seek = false;
    const at = e => { const r = this.cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    this.cv.addEventListener('pointerdown', e => {
      if (!this.m) return; const [x, y] = at(e); held = -1;
      if (this.edit && y > this.base - 30) { let b = 30; this.m.times.forEach((t, i) => { const d = Math.abs(this.x(t) - x); if (d < b) { b = d; held = i; } }); }
      this.cv.setPointerCapture(e.pointerId); if (held >= 0) { this.pick = held; this.off = this.x(this.m.times[held]) - x; } else { seek = true; onSeek?.(this.t(x)); } this.draw();
    });
    this.cv.addEventListener('pointermove', e => { const [x, y] = at(e); if (held >= 0) onDrag(held, this.t(x + this.off)); else if (seek) onSeek?.(this.t(x)); else this.cv.style.cursor = this.edit && y > this.base - 30 ? 'ew-resize' : 'pointer'; });
    const up = () => { if (held >= 0) onDrop?.(held); held = -1; seek = false; }; this.cv.addEventListener('pointerup', up); this.cv.addEventListener('pointercancel', up);
    this.cv.addEventListener('keydown', e => {
      if (!this.m || !this.edit) return; const k = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (k) { onDrag(this.pick, this.m.times[this.pick] + k * (e.shiftKey ? 10 : 1)); onDrop?.(this.pick); e.preventDefault(); }
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { this.pick = (this.pick + (e.key === 'ArrowUp' ? 1 : this.m.times.length - 1)) % this.m.times.length; this.draw(); e.preventDefault(); }
    });
    addEventListener('resize', () => this.draw());
  }
  set(m, range) { this.m = m; if (range) this.range = range; this.draw(); }
  x(t) { return 16 + (t - this.range[0]) / (this.range[1] - this.range[0]) * (this.w - 32); }
  t(x) { return this.range[0] + (x - 16) / (this.w - 32) * (this.range[1] - this.range[0]); }
  draw() {
    const { cv, g, m } = this; if (!m || this.el.hidden) return;
    const r = Math.min(devicePixelRatio || 1, 2), w = this.w = cv.clientWidth, h = this.h = cv.clientHeight; if (cv.width !== w * r) { cv.width = w * r; cv.height = h * r; } g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h);
    const base = this.base = h - 40, y = v => base - 14 - Math.min(1, v / 46) * (base - 24);
    g.lineJoin = 'round'; g.lineWidth = 1; g.strokeStyle = '#c3c8cd'; g.beginPath(); g.moveTo(0, base); g.lineTo(w, base); g.stroke();
    let c = COLOR.R, last = null;
    m.legs.forEach((l, i) => {
      if (i) c = COLOR[m.route[i]]; g.strokeStyle = c; g.lineWidth = 2.6; g.beginPath(); let first = true;
      for (const a of l.arcs) for (let k = 0; k <= 46; k++) { const v = len(coast(a.r, a.v, a.T * k / 46)[1]), X = this.x(a.t + a.T * k / 46), Y = y(v); if (first) { if (last != null) { g.moveTo(X, last); g.lineTo(X, Y); } else g.moveTo(X, Y); first = false; } else g.lineTo(X, Y); last = Y; }
      g.stroke();
      if (l.burn > 0.02) { const X = this.x(l.tb); g.fillStyle = INK; g.beginPath(); g.moveTo(X, base - 2); g.lineTo(X - 5, base - 12); g.lineTo(X + 5, base - 12); g.fill(); }
    });
    if (this.now != null) { const X = this.x(this.now); g.strokeStyle = INK; g.lineWidth = 1.5; g.beginPath(); g.moveTo(X, 2); g.lineTo(X, base); g.stroke(); }
    g.font = '15px Jost, sans-serif'; g.textAlign = 'center'; let lastX = -99;
    m.times.forEach((t, i) => {
      const X = this.x(t), p = m.route[i], f = i && i < m.times.length - 1 ? m.fly[i - 1] : null, wrong = f && (f.burn > 0.12 || !f.ok);
      g.fillStyle = COLOR[p]; g.beginPath(); g.arc(X, base, i === this.pick && this.edit ? 11 : 9, 0, 7); g.fill();
      if (wrong) { g.strokeStyle = BAD; g.lineWidth = 2.5; g.beginPath(); g.arc(X, base, 15, 0, 7); g.stroke(); }
      if (p === 'S') { g.strokeStyle = COLOR.S; g.lineWidth = 2; g.beginPath(); g.ellipse(X, base, 16, 4.5, -.35, 0, 7); g.stroke(); }
      const label = i === this.pick && this.edit ? day(t) : BODY[p].name, half = g.measureText(label).width / 2, Lx = Math.min(w - half, Math.max(half, X));
      if (Lx - half > lastX + 8 || i === this.pick) { if (i === this.pick && this.edit && Lx - half < lastX + 8) g.clearRect(Lx - half - 6, base + 18, half * 2 + 12, 22); g.fillStyle = i === this.pick && this.edit ? INK : '#6b7178'; g.fillText(label, Lx, base + 33); lastX = Lx + half; }
    });
  }
}
