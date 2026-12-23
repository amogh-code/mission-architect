"""Compress JPL DE440 into data/ephemeris.js.

Heliocentric positions, ecliptic J2000, km. Chebyshev pieces, integers, zigzag varints, base64.
Usage: python3 make_ephemeris.py de440.bsp ../data/ephemeris.js
"""
import sys, base64, itertools, json
import numpy as np
from numpy.polynomial import chebyshev as C
from jplephem.spk import SPK

k = SPK.open(sys.argv[1])
J2000 = 2451545.0
T0, T1 = -11000.0, 25600.0            # days from J2000: late 1969 to early 2070
EPS = np.radians(84381.448 / 3600)
R = np.array([[1, 0, 0], [0, np.cos(EPS), np.sin(EPS)], [0, -np.sin(EPS), np.cos(EPS)]])

def helio(code, t):
    jd = J2000 + t
    return R @ (k[0, code].compute(jd) - k[0, 10].compute(jd))

def earth_off(t):                      # Earth relative to the Earth-Moon barycentre
    return R @ k[3, 399].compute(J2000 + t)

PLAN = {'venus': (2, 50, 11, .5), 'emb': (3, 70, 11, .5), 'mars': (4, 110, 11, .5),
        'jupiter': (5, 200, 8, 2.), 'saturn': (6, 300, 8, 2.)}
out, meta = bytearray(), {}
def put(n):
    n = (n << 1) ^ (n >> 63)
    while n > 127:
        out.append(n & 127 | 128); n >>= 7
    out.append(n)

for name, (code, seg, deg, q) in PLAN.items():
    n = int(np.ceil((T1 - T0) / seg)); m = 2 * deg + 6
    x = np.cos(np.pi * (np.arange(m) + .5) / m)
    V = np.linalg.pinv(C.chebvander(x, deg))
    t = (T0 + seg * (np.arange(n)[:, None] + .5 + x[None] / 2)).ravel()
    p = helio(code, t).reshape(3, n, m)
    co = np.rint(np.einsum('dm,anm->and', V, p) / q).astype(np.int64)   # axis, segment, degree
    meta[name] = dict(seg=seg, deg=deg, q=q, n=n, at=len(out))
    for a in range(3):
        for d in range(deg + 1):
            for v in co[a, :, d]: put(int(v))
    tt = np.random.default_rng(1).uniform(T0 + 1, T1 - 1, 4000)
    i = ((tt - T0) // seg).astype(int); u = 2 * ((tt - T0) / seg - i) - 1
    P = C.chebvander(u, deg)
    fit = np.einsum('td,atd->at', P, co[:, i, :] * q)
    e = np.linalg.norm(fit - helio(code, tt), axis=0)
    print(f'{name}: {len(out)-meta[name]["at"]} bytes, error rms {np.sqrt((e**2).mean()):.2f} km, max {e.max():.2f} km')

# Earth's monthly wobble (4,670 km): a sum of 30 sines in the Moon's own angles
t = np.arange(T0, T1, 1.37); y = earth_off(t); c = t / 36525
ang = np.radians(np.array([218.3164477 + 481267.88123421 * c - 1.3969713 * c, 297.8501921 + 445267.1114034 * c,
                           357.5291092 + 35999.0502909 * c, 134.9633964 + 477198.8675055 * c, 93.272095 + 483202.0175233 * c]))
cands = [(1, d, m, l, 0) for d in (-4, -2, -1, 0, 1, 2, 4) for m in (-1, 0, 1) for l in (-3, -2, -1, 0, 1, 2, 3)]
cands += [(1, d, m, l, f) for d in (-2, 0, 2) for m in (0,) for l in (-2, -1, 0, 1, 2) for f in (-2, 2)]
cz = [(0, d, m, l, 1) for d in (-4, -2, 0, 2, 4) for m in (-1, 0, 1) for l in (-2, -1, 0, 1, 2)]
cz += [(0, d, 0, l, 1) for d in (-1, 1) for l in (0,)]
def fit(cs, y, keep):
    B = np.concatenate([np.concatenate([np.cos(a), np.sin(a)]).reshape(2, -1) for a in (np.array(s) @ ang for s in cs)])
    w = np.linalg.lstsq(B.T, y.T, rcond=None)[0]
    amp = np.abs(w).reshape(len(cs), -1).max(1)
    cs = [cs[i] for i in np.argsort(-amp)[:keep]]
    B = np.concatenate([np.concatenate([np.cos(a), np.sin(a)]).reshape(2, -1) for a in (np.array(s) @ ang for s in cs)])
    w = np.linalg.lstsq(B.T, y.T, rcond=None)[0]
    return cs, w, (B.T @ w).T
cs, w, f = fit(cands, y[:2], 26); cs2, w2, f2 = fit(cz, y[2:], 8)
e = np.linalg.norm(np.vstack([f, f2]) - y, axis=0)
print(f'earth wobble: rms {np.sqrt((e**2).mean()):.2f} km, max {e.max():.2f} km')
meta['wobble'] = dict(xy=[list(s) + [round(float(v), 2) for v in w[2*i:2*i+2].ravel()] for i, s in enumerate(cs)],
                      z=[list(s) + [round(float(v), 2) for v in w2[2*i:2*i+2].ravel()] for i, s in enumerate(cs2)])
meta['t0'], meta['t1'] = T0, T1
open(sys.argv[2], 'w').write('// Planet positions from NASA/JPL ephemeris DE440, compressed by tools/make_ephemeris.py\n'
    'export const META = ' + json.dumps(meta, separators=(',', ':')) + ';\nexport const B64 = "' + base64.b64encode(out).decode() + '";\n')
# reference values for the tests
tt = [-9000.5, -6570.25, -808.1363, -613.42, 0., 366.0, 1643.6, 10405.3, 14000.7, 25000.1]
ref = {n: [helio(c, np.array([x])).ravel().round(3).tolist() for x in tt] for n, c in (('venus', 2), ('emb', 3), ('mars', 4), ('jupiter', 5), ('saturn', 6))}
ref['earth'] = [(helio(3, np.array([x])) + earth_off(np.array([x]))).ravel().round(3).tolist() for x in tt]
json.dump(dict(t=tt, km=ref), open(sys.argv[2].replace('data/ephemeris.js', 'test/de440-reference.json'), 'w'))
