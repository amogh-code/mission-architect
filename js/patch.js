// A mission patch you can keep: the real path you chose, stitched into a badge, and a link that flies it again.
import { AU, coast, day, delivered, planet, BODY, mul } from './engine.js';
import { COLOR, INK, pathPoints } from './stage.js';
export function patch(m, rocket) {
  const box = document.querySelector('#patch'), c = box.querySelector('canvas'), g = c.getContext('2d'), name = document.querySelector('#pname'), S = 1200;
  const P = pathPoints(m, (a, k) => coast(a.r, a.v, a.T * k), 90), end = m.route.length - 1, R = Math.max(...P.pts.map(p => Math.hypot(p[0], p[1]))), sq = r => Math.sqrt(r / R) * 368;   // distances squeezed so that Venus stays visible
  const at = p => { const r = Math.hypot(p[0], p[1]), a = Math.atan2(p[1], p[0]) - Math.atan2(m.pos[end][1], m.pos[end][0]) + 0.62; return [600 + sq(r) * Math.cos(a), 600 - sq(r) * Math.sin(a)]; };
  const arc = (txt, r, mid, up) => { g.save(); g.translate(600, 600); const w = [...txt].map(x => g.measureText(x).width + 5), tot = w.reduce((a, b) => a + b, 0); let a = mid - (up ? 1 : -1) * tot / 2 / r; [...txt].forEach((x, i) => { const h = w[i] / 2 / r; a += up ? h : -h; g.save(); g.rotate(a); g.fillText(x, 0, up ? -r : r); g.restore(); a += up ? h : -h; }); g.restore(); };
  const draw = () => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, S, S); g.beginPath(); g.arc(600, 600, 575, 0, 7); g.fillStyle = INK; g.fill(); g.beginPath(); g.arc(600, 600, 452, 0, 7); g.fillStyle = '#f4f5f6'; g.fill(); g.save(); g.clip();
    g.strokeStyle = '#c6cbd0'; g.lineWidth = 2; for (const p of 'VEJS') { g.beginPath(); for (let i = 0; i <= 120; i++) { const s = planet(p, m.times[0] + (i / 120 - .5) * Math.min(BODY[p].year, 10000)), q = at(mul(s, 1 / AU)); i ? g.lineTo(...q) : g.moveTo(...q); } g.stroke(); }
    g.fillStyle = '#ffc52e'; g.beginPath(); g.arc(600, 600, 26, 0, 7); g.fill();
    g.lineWidth = 11; g.lineJoin = g.lineCap = 'round'; let i = 0; while (i < P.pts.length - 1) { g.strokeStyle = P.tones[i]; g.beginPath(); g.moveTo(...at(P.pts[i])); const t = P.tones[i]; while (i < P.pts.length - 1 && P.tones[i] === t) { i++; g.lineTo(...at(P.pts[i])); } g.stroke(); }
    m.pos.forEach((p, k) => { const q = at(mul(p, 1 / AU)), n = m.route[k], r = n === 'J' ? 30 : n === 'S' ? 34 : 17; g.fillStyle = n === 'S' ? '#e0b877' : COLOR[n]; g.beginPath(); g.arc(...q, r, 0, 7); g.fill(); g.lineWidth = 5; g.strokeStyle = '#f4f5f6'; g.stroke(); if (n === 'S') { g.strokeStyle = INK; g.lineWidth = 8; g.beginPath(); g.ellipse(...q, 66, 17, -.35, -.25, Math.PI + .25); g.stroke(); } });
    g.restore(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '500 78px Jost'; arc(name.value || 'My mission', 513, 0, true); g.font = '400 42px Jost'; arc(`${day(m.times[0])} to ${day(m.times.at(-1))}, ${(delivered(m, rocket) / 1000).toFixed(1)} tonnes`, 513, 0, false);
    g.fillStyle = '#6b7178'; g.font = '400 24px Jost'; g.textAlign = 'right'; g.fillText('Built by Amogh Sai Krishnan', S - 22, S - 24);
  };
  const link = () => { const b = Object.entries(m.burns).map(([l, b]) => [l, b.t.toFixed(2), ...b.r.map(v => Math.round(v / 1e3))].join('_')).join('~'); return `${location.origin}${location.pathname}#fly=${m.route}!${m.times.map(t => t.toFixed(2)).join('_')}!${rocket}!${(m.pick ?? []).join('')}!${(m.revs ?? []).join('')}!${b}`; };
  name.oninput = draw; draw(); document.fonts?.ready.then(draw); box.showModal();
  document.querySelector('#psave').onclick = () => c.toBlob(b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `${(name.value || 'mission').replace(/[^\w -]/g, '')}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); });
  const l = document.querySelector('#plink'); l.textContent = 'Copy link'; l.onclick = async () => { try { await navigator.clipboard.writeText(link()); l.textContent = 'Copied'; } catch { history.replaceState(null, '', link()); l.textContent = 'It is in the address bar'; } }; patch.link = link;
}
/** Read a shared link back. */
export function unpatch(h) {
  try { const [route, t, rocket, pick, revs, b] = h.replace('#fly=', '').split('!'), times = t.split('_').map(Number); if (!/^E[VEMJ]{0,5}S$/.test(route) || times.length !== route.length || times.some((x, i) => !(x > -10990 && x < 25580) || (i && x <= times[i - 1]))) return null;
    const burns = {}; if (b) for (const s of b.split('~')) { const [l, tb, ...r] = s.split('_').map(Number); if (r.length === 3 && [l, tb, ...r].every(Number.isFinite)) burns[l] = { t: tb, r: mul(r, 1e3) }; }
    return { route, times, rocket, burns, pick: [...pick].map(Number), revs: [...revs].map(Number) }; } catch { return null; }
}
