"""Turn NASA pictures into planet maps. All sources are NASA images, free to use with credit.
PIA07782 Jupiter (Cassini), PIA11141 Saturn (Cassini), PIA08389 rings (Cassini), PIA23791 Venus (Mariner 10),
PIA00407 Mars (Viking), Blue Marble July 2004 (Earth). Usage: make_textures.py SRC_DIR OUT_DIR"""
import sys
import numpy as np
from PIL import Image, ImageFilter
Image.MAX_IMAGE_PIXELS = None
src, out = sys.argv[1], sys.argv[2]
op = lambda n: Image.open(f'{src}/{n}.jpg').convert('RGB')
save = lambda im, n, q=84: im.save(f'{out}/{n}.webp', quality=q, method=6)

save(op('earth').resize((4096, 2048), Image.LANCZOS), 'earth', 80)
save(op('jup').resize((3072, 1536), Image.LANCZOS), 'jupiter', 86)

def globe(im, cx, cy, r, w=2048, lon0=0.0, squeeze=1.0, blur=0, base=None, keep=1.0, calm=0):
    """Unwrap a photographed half globe, then mirror it round the back."""
    h = w // 2; a = np.asarray(im, np.float32)
    lon = (np.arange(w) + .5) / w * 2 * np.pi - np.pi; lat = np.pi / 2 - (np.arange(h) + .5) / h * np.pi
    L, B = np.meshgrid(np.arcsin(np.sin(lon)) * squeeze + lon0, lat)
    x = cx + r * np.cos(B) * np.sin(L); y = cy - r * np.sin(B)
    m = np.asarray(Image.fromarray(a[np.clip(y, 0, a.shape[0]-1).astype(int), np.clip(x, 0, a.shape[1]-1).astype(int)].astype(np.uint8)), np.float32)
    if blur:                                   # take the lighting out, keep the clouds
        q = np.asarray(Image.fromarray(m.astype(np.uint8)).resize((w//8, h//8)).filter(ImageFilter.GaussianBlur(blur/8)).resize((w, h), Image.BICUBIC), np.float32)
        m = np.array(base) * (1 + keep * (m - q) / np.maximum(q, 30))
    if calm:                                   # the photo sees the poles edge-on: fade them into plain cloud
        k = np.clip((np.abs(lat) - calm) / .5, 0, 1); k = (k * k * (3 - 2 * k))[:, None, None]; m = m * (1 - k) + np.array(base) * k
    return Image.fromarray(np.clip(m, 0, 255).astype(np.uint8))

def disc(im, x0=0, x1=None, th=28):
    g = np.asarray(im.convert('L'))[:, x0:x1]; ys = np.where((g > th).sum(1) > 4)[0]; xs = np.where((g > th).sum(0) > 4)[0]
    return x0 + xs[0], x0 + xs[-1], ys[0], ys[-1]

v = op('pia23791'); w = v.size[0]; a, b, c, d = disc(v, w // 2 + 60, w - 4); r = (d - c) / 2
save(globe(v, a + r, (c + d) / 2, r * .985, squeeze=.6, lon0=-.38, blur=170, base=(222, 199, 160), keep=1.0, calm=.72), 'venus')
m = op('pia00407'); a, b, c, d = disc(m, 0, None, 20)
save(globe(m, (a + b) / 2, (c + d) / 2, (b - a) / 2 * .985, squeeze=.86, blur=420, base=(196, 122, 78), keep=1.0), 'mars', 80)

# Saturn: Cassini's own colours, read down the middle of the globe, plus faint streaks
s = op('pia11141'); a = np.asarray(s, np.float32); H, W = a.shape[:2]; cx = W * .505
col = a[:, int(cx) - 120:int(cx) + 120].mean(1); lum = col.sum(1); ys = np.where(lum > 60)[0]; top, bot = ys[0], ys[-1]
h, w = 1024, 2048; lat = np.pi / 2 - (np.arange(h) + .5) / h * np.pi
yy = (top + bot) / 2 - (bot - top) / 2 * np.sin(lat) * .985
p = np.stack([np.interp(yy, np.arange(H), col[:, i]) for i in range(3)], 1)
bad = (lat > -.30) & (lat < .36); good = ~bad                         # the rings cross the middle: bridge them
for i in range(3): p[bad, i] = np.interp(np.where(bad)[0], np.where(good)[0], p[good, i])
p /= (np.cos(lat * .92) ** .42)[:, None]; p[np.abs(lat) > 1.36] = p[np.argmin(np.abs(np.abs(lat) - 1.36))]
p = np.stack([np.convolve(np.pad(p[:, i], 24, 'edge'), np.hanning(33) / np.hanning(33).sum(), 'same')[24:-24] for i in range(3)], 1)
pole = np.clip((np.abs(lat) - 1.05) / .4, 0, 1)[:, None]; p = p * (1 - .55 * pole) + .55 * pole * np.array([176, 160, 128]) * p.max() / 230
rng = np.random.default_rng(3); n = rng.normal(size=(h, w)); f = np.fft.fft2(n)
ky, kx = np.fft.fftfreq(h)[:, None], np.fft.fftfreq(w)[None]
n = np.real(np.fft.ifft2(f * np.exp(-(kx * 340) ** 2 - (ky * 16) ** 2))); n /= n.std()
im = p[:, None, :] * (1 + .014 * n[..., None]); im = im.mean(2, keepdims=True) * .3 + im * .7; im *= np.array([1.06, .985, .93]); im *= 222 / np.percentile(im, 98)
save(Image.fromarray(np.clip(im, 0, 255).astype(np.uint8)), 'saturn', 88)

# Rings: 74,565 to 136,780 km from Saturn's centre, natural colour; brightness doubles as how solid they look
g = op('pia08389'); k = np.asarray(g, np.float32)[200:780].mean(0); W = k.shape[0]
k = np.stack([np.interp((np.arange(2048) + .5) / 2048 * W, np.arange(W), np.convolve(k[:, i], np.ones(5) / 5, 'same')) for i in range(3)], 1)
L = k.max(1); al = np.clip(L / 150, 0, 1) ** .8 * 255; rgb = k / np.maximum(L, 8)[:, None] * np.clip(84 + L * .6, 0, 214)[:, None]
Image.fromarray(np.dstack([np.repeat(rgb[None], 4, 0), np.repeat(al[None], 4, 0)]).astype(np.uint8), 'RGBA').save(f'{out}/rings.png')
