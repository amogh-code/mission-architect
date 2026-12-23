// The white studio: planets, ink lines and the ship. Two rooms share one canvas:
// `map` is the Solar System (units: AU), `close` is one planet (units: that planet's radius).
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { AU, BODY, planet, unit, cross } from './engine.js';

export const INK = '#16181b', COLOR = { R: '#16181b', V: '#c58a00', E: '#1c6dd0', M: '#b8432f', J: '#a94f22', S: '#6d5f8d' }, BAD = '#d3222a';
const V3 = THREE.Vector3, col = c => new THREE.Color(c);
const EPS = 23.4392911 * Math.PI / 180;
const pole = (ra, de) => { ra *= Math.PI / 180; de *= Math.PI / 180; const x = Math.cos(de) * Math.cos(ra), y = Math.cos(de) * Math.sin(ra), z = Math.sin(de); return new V3(x, y * Math.cos(EPS) + z * Math.sin(EPS), z * Math.cos(EPS) - y * Math.sin(EPS)); };
const LOOK = {                                 // map size in px, flattening, pole direction
  Me: { px: 9, a: 0.387, P: 87.969, L: 252.25, e: 0.2056, w: 77.46, tint: '#9a948c' },
  V: { px: 24, tex: 'venus', pole: pole(272.8, 67.2) }, E: { px: 26, tex: 'earth', pole: pole(0, 90) }, M: { px: 17, tex: 'mars', pole: pole(317.7, 52.9) },
  J: { px: 64, tex: 'jupiter', flat: 0.935, pole: pole(268.06, 64.5) }, S: { px: 52, tex: 'saturn', flat: 0.902, pole: pole(40.59, 83.54) },
};
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

const BALL = {
  vertexShader: `varying vec2 vUv; varying vec3 vN, vP; void main(){ vUv=uv; vN=normalize(mat3(modelMatrix)*(normal/vec3(1.,1.,flatK*flatK)));
    vec4 w=modelMatrix*vec4(position*vec3(1.,1.,flatK),1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`.replace('varying vec2', 'uniform float flatK; varying vec2'),
  fragmentShader: `uniform sampler2D map, ring; uniform vec3 sun, centre, axis, haze, tint; uniform float size, hasRing, shine, fill, hasMap; varying vec2 vUv; varying vec3 vN, vP;
    void main(){ vec3 n=normalize(vN), v=normalize(cameraPosition-vP); float d=dot(n,sun), mu=max(dot(n,v),0.);
      vec3 c=hasMap>.5?texture2D(map,vUv).rgb:tint;
      float l=smoothstep(-.16,1.,d); l=pow(l,.8);
      if(hasRing>.5){ float s=dot(sun,axis), h=dot(vP-centre,axis); float t=-h/s; if(t>0.){ float r=length(vP+sun*t-centre)/size; float u=(r-1.2372)/1.0323; if(u>0.&&u<1.) l*=1.-.72*texture2D(ring,vec2(u,.5)).a; } }
      vec3 k=c*(fill+(1.12-fill*.6)*l);
      if(shine>0.){ float sea=smoothstep(.02,.12,c.b-c.r*1.05); k+=sea*shine*pow(max(dot(reflect(-sun,n),v),0.),38.)*vec3(1.,.96,.88)*l; }
      float rim=pow(1.-mu,3.2); k=mix(k,haze*(.42+.72*l),rim*.75);
      gl_FragColor=vec4(k,1.); #include <colorspace_fragment>
    }`.replace('#include', '\n#include').replace('<colorspace_fragment>', '<colorspace_fragment>\n'),
};
const RING = {
  vertexShader: `varying vec2 vR; varying vec3 vP; void main(){ vR=position.xy; vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader: `uniform sampler2D ring; uniform vec3 sun, centre; uniform float size, fill; varying vec2 vR; varying vec3 vP;
    void main(){ float u=(length(vR)-1.2372)/1.0323; if(u<0.||u>1.) discard; vec4 c=texture2D(ring,vec2(u,.5));
      vec3 q=vP-centre; float b=dot(q,sun); float d=length(q-sun*b)/size; float sh=b<0.?smoothstep(.94,1.0,d):1.;
      gl_FragColor=vec4(c.rgb*(fill*.55+(1.02-fill*.3)*mix(.12,1.,sh)),c.a*.96);
      #include <colorspace_fragment>
    }`,
};
const LINE = {
  vertexShader: `attribute vec3 prev, next; attribute float side, when; attribute vec3 tone; uniform vec2 res; uniform float width; varying float vS, vT; varying vec3 vC;
    void main(){ mat4 m=projectionMatrix*modelViewMatrix; vec4 a=m*vec4(prev,1.), b=m*vec4(position,1.), c=m*vec4(next,1.);
      vec2 A=a.xy/max(a.w,1e-6)*res, B=b.xy/max(b.w,1e-6)*res, C=c.xy/max(c.w,1e-6)*res; vec2 d=C-A; if(a.w<=0.) d=C-B; if(c.w<=0.) d=B-A; float l=length(d); d=l>1e-4?d/l:vec2(1.,0.);
      b.xy+=vec2(-d.y,d.x)*side*(width+1.5)*2./res*b.w; vS=side*(width+1.5); vT=when; vC=tone; gl_Position=b; }`,
  fragmentShader: `uniform float width, cut, start, alpha, dash; varying float vS, vT; varying vec3 vC;
    void main(){ if(vT>cut||vT<start) discard; float e=1.-smoothstep(width*.5-.6,width*.5+.7,abs(vS)); if(dash>0.&&fract(vT/dash)>.5) discard; if(e*alpha<.01) discard; gl_FragColor=vec4(vC,e*alpha);
      #include <colorspace_fragment>
    }`,
};

/** A pen line. pts: [[x, y, z], ...]; when: a number per point (usually the date); tones: a colour per point or one colour. */
export class Ink {
  constructor(stage, { width = 2.4, alpha = 1, dash = 0, order = 5 } = {}) {
    this.stage = stage;
    this.mat = new THREE.ShaderMaterial({ ...LINE, uniforms: { res: stage.res, width: { value: width }, cut: { value: 1e9 }, start: { value: -1e9 }, alpha: { value: alpha }, dash: { value: dash } }, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.n = 0;
  }
  set(pts, tones = INK, when = null) {
    const n = pts.length; if (n < 2) { this.mesh.visible = false; return this; } this.mesh.visible = true;
    const g = this.mesh.geometry;
    if (n > this.n) {
      const cap = Math.ceil(n * 1.3); this.n = cap; const idx = new Uint32Array((cap - 1) * 6);
      for (let i = 0; i < cap - 1; i++) idx.set([2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2], i * 6);
      g.dispose(); for (const [k, s] of [['position', 3], ['prev', 3], ['next', 3], ['tone', 3], ['side', 1], ['when', 1]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(cap * 2 * s), s));
      g.setIndex(new THREE.BufferAttribute(idx, 1));
    }
    const { position: P, prev: A, next: B, tone: C, side: S, when: W } = g.attributes, c = Array.isArray(tones) ? null : col(tones);
    const seen = new Map(), get = t => seen.get(t) ?? seen.set(t, col(t)).get(t);
    for (let i = 0; i < n; i++) {
      const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], k = c ?? get(tones[i]);
      for (let s = 0; s < 2; s++) { const j = 2 * i + s; P.setXYZ(j, p[0], p[1], p[2]); A.setXYZ(j, a[0], a[1], a[2]); B.setXYZ(j, b[0], b[1], b[2]); C.setXYZ(j, k.r, k.g, k.b); S.setX(j, s * 2 - 1); W.setX(j, when ? when[i] : i / (n - 1)); }
    }
    for (const k in g.attributes) g.attributes[k].needsUpdate = true;
    g.setDrawRange(0, (n - 1) * 6); this.stage.dirty = true; return this;
  }
  show(v) { this.mesh.visible = v; this.stage.dirty = true; return this; }
  get u() { this.stage.dirty = true; return this.mat.uniforms; }
}

export class Stage {
  constructor(canvas) {
    this.canvas = canvas; this.res = { value: new THREE.Vector2(1, 1) }; this.room = 'map'; this.dirty = true; this.t = 0; this.ticks = new Set(); this.labels = [];
    const gl = this.gl = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, logarithmicDepthBuffer: false, powerPreference: 'high-performance' });
    gl.setClearColor(0xffffff, 0); gl.outputColorSpace = THREE.SRGBColorSpace;
    this.map = new THREE.Scene(); this.close = new THREE.Scene(); this.eye = new THREE.PerspectiveCamera(32, 1, 0.001, 200); this.eye.up.set(0, 0, 1);
    this.view = { map: { at: [0, 0, 0], d: 6, az: -1.2, el: 0.9, sx: 0, sy: 0 }, close: { at: [0, 0, 0], d: 8, az: 0, el: 0.4, sx: 0, sy: 0 } };
    this.want = { map: {}, close: {} }; this.hold = 0;
    this.tex = {}; this.balls = {}; this.near = {}; this.build();
    addEventListener('resize', () => this.size()); this.size();
  }
  texture(n, png) { return this.tex[n] ??= new Promise(ok => new THREE.TextureLoader().load(`tex/${n}.${png ? 'png' : 'webp'}`, t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = THREE.RepeatWrapping; ok(t); this.dirty = true; }, undefined, () => ok(null))); }
  ball(p) {
    const L = LOOK[p], g = new THREE.Group(), geo = this.sphere ??= (() => { const s = new THREE.SphereGeometry(1, 96, 64); s.rotateX(Math.PI / 2); return s; })();
    const m = new THREE.ShaderMaterial({ ...BALL, uniforms: { map: { value: null }, ring: { value: null }, sun: { value: new V3(1, 0, 0) }, centre: { value: new V3() }, axis: { value: (L.pole ?? new V3(0, 0, 1)).clone().normalize() }, size: { value: 1 }, flatK: { value: L.flat ?? 1 }, hasRing: { value: 0 }, hasMap: { value: 0 }, shine: { value: p === 'E' ? 0.55 : 0 }, fill: { value: 0.42 }, tint: { value: col(L.tint ?? '#ccc') }, haze: { value: col({ V: '#fff3d6', E: '#a9d1ff', M: '#f0c3a2', J: '#e6d6c4', S: '#efe0bd' }[p] ?? '#ddd') } } });
    const b = new THREE.Mesh(geo, m); g.add(b); g.quaternion.setFromUnitVectors(new V3(0, 0, 1), m.uniforms.axis.value); g.ball = b; g.mats = [m]; g.p = p;
    if (L.tex) this.texture(L.tex).then(t => { m.uniforms.map.value = t; m.uniforms.hasMap.value = t ? 1 : 0; });
    if (p === 'S') {
      const r = new THREE.Mesh(new THREE.RingGeometry(1.2372, 2.2695, 220, 1), new THREE.ShaderMaterial({ ...RING, side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: { ring: { value: null }, sun: m.uniforms.sun, centre: m.uniforms.centre, size: m.uniforms.size, fill: m.uniforms.fill } }));
      r.renderOrder = 2; g.add(r); this.texture('rings', 1).then(t => { t.wrapS = THREE.ClampToEdgeWrapping; t.anisotropy = 1; t.needsUpdate = true; r.material.uniforms.ring.value = m.uniforms.ring.value = t; m.uniforms.hasRing.value = 1; });
    }
    return g;
  }
  build() {
    const sun = this.sun = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.MeshBasicMaterial({ color: '#ffc52e' })); this.map.add(sun);
    for (const p of ['Me', 'V', 'E', 'M', 'J', 'S']) { const b = this.balls[p] = this.ball(p); b.mats[0].uniforms.fill.value = 0.66; this.map.add(b); if (p !== 'Me') { const c = this.near[p] = this.ball(p); c.visible = false; this.close.add(c); } }
    this.orbits = {}; for (const p of ['Me', 'V', 'E', 'M', 'J', 'S']) { const o = this.orbits[p] = new Ink(this, { width: 1.1, alpha: 0.26, order: 1 }); this.map.add(o.mesh); }
    for (const s of [this.map, this.close]) { s.add(new THREE.HemisphereLight('#ffffff', '#b9bec6', 1.9)); const d = new THREE.DirectionalLight('#fff', 2.4); s.add(d); s.lamp = d; }
    this.ships = { map: new THREE.Group(), close: new THREE.Group() }; this.map.add(this.ships.map); this.close.add(this.ships.close);
    this.ready = new Promise(ok => new GLTFLoader().load('tex/cassini.glb', g => {
      const m = g.scene, bx = new THREE.Box3().setFromObject(m), c = bx.getCenter(new V3()); m.position.sub(c); const w = new THREE.Group(); w.add(m);
      this.shipSize = Math.max(...bx.getSize(new V3()).toArray()) / 2; for (const k in this.ships) this.ships[k].add(w.clone()); this.dirty = true; ok();
    }, undefined, () => ok()));
  }
  size() {
    const w = innerWidth, h = innerHeight, r = Math.min(devicePixelRatio || 1, 2); this.w = w; this.h = h; this.gl.setPixelRatio(r); this.gl.setSize(w, h, false); this.res.value.set(w, h); this.eye.aspect = w / h; this.dirty = true;
  }
  /** Draw every planet's path, once, for the years around t. */
  drawOrbits(t) {
    for (const p of ['V', 'E', 'M', 'J', 'S']) { const Y = BODY[p].year, pts = []; for (let i = 0; i <= 240; i++) { const s = planet(p, Math.min(Math.max(t + (i / 240 - 0.5) * Y, -10990), 25580)); pts.push([s[0] / AU, s[1] / AU, s[2] / AU]); } this.orbits[p].set(pts, '#3b4148'); }
    const L = LOOK.Me, pts = []; for (let i = 0; i <= 160; i++) pts.push(this.mercury(i / 160 * L.P)); this.orbits.Me.set(pts, '#3b4148');
  }
  mercury(t) { const L = LOOK.Me, M = ((L.L - L.w) * Math.PI / 180 + 2 * Math.PI * t / L.P); let E = M; for (let i = 0; i < 6; i++) E = M + L.e * Math.sin(E); const x = L.a * (Math.cos(E) - L.e), y = L.a * Math.sqrt(1 - L.e * L.e) * Math.sin(E), w = L.w * Math.PI / 180, r = [x * Math.cos(w) - y * Math.sin(w), x * Math.sin(w) + y * Math.cos(w)]; return [r[0], r[1], 0.12 * Math.sin(Math.atan2(r[1], r[0]) - 0.843) * Math.hypot(r[0], r[1])]; }
  /** Move the planets to date t (days). */
  setTime(t) {
    this.t = t; this.dirty = true;
    for (const p of ['V', 'E', 'M', 'J', 'S']) { const s = planet(p, Math.min(Math.max(t, -10990), 25580)); this.balls[p].position.set(s[0] / AU, s[1] / AU, s[2] / AU); }
    this.balls.Me.position.set(...this.mercury(t));
    for (const p in this.balls) { const b = this.balls[p]; b.ball.rotation.z = (t * (p === 'J' ? 0.9 : p === 'V' ? -0.02 : 0.31)) % (2 * Math.PI); b.mats[0].uniforms.sun.value.copy(b.position).negate().normalize(); b.mats[0].uniforms.centre.value.copy(b.position); }
  }
  /** Ask the camera to glide somewhere. */
  look(room, o, now) { Object.assign(this.want[room], o); if (now || reduced) { Object.assign(this.view[room], o); this.want[room] = {}; } this.dirty = true; }
  pxAU(d = this.view.map.d) { return 2 * d * Math.tan(this.eye.fov * Math.PI / 360) / this.h; }
  toScreen(v) { const q = new V3(...v).project(this.eye); return [(q.x + 1) / 2 * this.w, (1 - q.y) / 2 * this.h, q.z < 1]; }
  /** Where a screen point meets the flat plane z = z0 in the current room. */
  onPlane(x, y, z0 = 0) { this.aim(); const o = this.eye.position, d = new V3(x / this.w * 2 - 1, 1 - y / this.h * 2, 0.5).unproject(this.eye).sub(o), k = (z0 - o.z) / d.z; return k > 0 ? [o.x + d.x * k, o.y + d.y * k, z0] : null; }
  aim() {
    const v = this.view[this.room], ce = Math.cos(v.el), e = this.eye, d = v.d * (this.room === 'map' ? 1 : 1) * (this.w < this.h ? 1 + 0.35 * (this.h / this.w - 1) : 1);
    e.position.set(v.at[0] + d * ce * Math.cos(v.az), v.at[1] + d * ce * Math.sin(v.az), v.at[2] + d * Math.sin(v.el)); e.near = d / 400; e.far = d * 60 + 60; e.lookAt(v.at[0], v.at[1], v.at[2]);
    if (v.sx || v.sy) e.setViewOffset(this.w, this.h, v.sx * this.w, v.sy * this.h, this.w, this.h); else e.clearViewOffset();
    e.updateProjectionMatrix(); e.updateMatrixWorld(); return d;
  }
  /** Put the ship at p, nose along v. px: size on screen. */
  ship(room, p, v, px = 46) { const s = this.ships[room]; s.visible = !!p; if (!p) return; s.position.set(...p); s.px = px; if (v) { const f = new V3(...v).normalize(); s.quaternion.setFromUnitVectors(new V3(0, 1, 0), f); s.rotateY(this.t * 0.02 + 0.6); } this.dirty = true; }
  frame(dt) {
    for (const f of this.ticks) f(dt);
    const k = 1 - Math.exp(-dt * 4.2);
    for (const r of ['map', 'close']) {
      const w = this.want[r], v = this.view[r];
      for (const q in w) {
        if (q === 'at') { const g = w.at.map((x, i) => x - v.at[i]); v.at = v.at.map((x, i) => x + g[i] * k); if (Math.hypot(...g) < v.d * 1e-5) { v.at = w.at; delete w.at; } }
        else { let g = w[q] - v[q]; if (q === 'az') g = Math.atan2(Math.sin(g), Math.cos(g)); v[q] = q === 'd' ? v.d * (w.d / v.d) ** k : v[q] + g * k; if (Math.abs(g) < 1e-5 * (q === 'd' ? v.d : 1)) { v[q] = w[q]; delete w[q]; } }
        this.dirty = true;
      }
    }
    if (!this.dirty) return; this.dirty = false; this.draw();
  }
  draw() {
    const d = this.aim(), tan = 2 * Math.tan(this.eye.fov * Math.PI / 360) / this.h, scene = this[this.room];
    const px = p => p.distanceTo(this.eye.position) * tan;
    if (this.room === 'map') {
      const zoom = Math.min(1.5, Math.max(0.6, (7 / d) ** 0.32)); this.sun.scale.setScalar(px(this.sun.position) * 15 * zoom);
      for (const p in this.balls) { const b = this.balls[p], s = Math.max(px(b.position) * LOOK[p].px * zoom / 2 * (b.grow ?? 1), (BODY[p]?.r ?? 2440) / AU); b.scale.setScalar(s); b.mats[0].uniforms.size.value = s; }
    }
    const s = this.ships[this.room]; if (s.visible && this.shipSize) s.scale.setScalar(px(s.position) * (s.px ?? 46) / 2 / this.shipSize);
    scene.lamp.position.copy(this.room === 'map' ? this.eye.position : this.lampAt ?? this.eye.position).add(new V3(0, 0, d * 0.6));
    this.gl.render(scene, this.eye);
    for (const l of this.labels) l(this);
  }
  /** Show one planet alone. sun: direction to the Sun. */
  enter(p, sun, spin = 0) { this.room = 'close'; for (const k in this.near) { const b = this.near[k]; b.visible = k === p; if (k === p) { b.mats[0].uniforms.sun.value.set(...unit(sun)); b.ball.rotation.z = spin; this.lampAt = new V3(...unit(sun)).multiplyScalar(50); } } this.dirty = true; }
  leave() { this.room = 'map'; this.dirty = true; }
}

/** Turn a solved mission into points for one pen line, coloured by whose speed the ship is riding. */
export function pathPoints(m, where, step = 110) {
  const pts = [], when = [], tones = [], speed = []; let c = COLOR.R;
  m.legs.forEach((l, i) => {
    if (i) c = COLOR[m.route[i]];
    for (const a of l.arcs) for (let k = 0; k <= step; k++) { const t = a.t + a.T * k / step, [r, v] = where(a, k / step); pts.push([r[0] / AU, r[1] / AU, r[2] / AU]); when.push(t); tones.push(c); speed.push(Math.hypot(...v)); }
  });
  return { pts, when, tones, speed };
}
/** The flyby seen from the planet: points in planet radii, and hours from closest approach. */
export function flybyPath(f, far = 9, n = 160) {
  const { mu, r } = BODY[f.p], v = (f.vin + f.vout) / 2, rp = Math.max(f.rp, r * 0.2), e = 1 + rp * v * v / mu, h = Math.sqrt(mu * rp * (1 + e));
  const X = unit([f.vi[0] / f.vin - f.vo[0] / f.vout, f.vi[1] / f.vin - f.vo[1] / f.vout, f.vi[2] / f.vin - f.vo[2] / f.vout]), Z = unit(cross(f.vi, f.vo)), Y = cross(Z, X);
  const lim = Math.min(Math.acos(-1 / e) * 0.995, Math.acos(Math.max(-1, Math.min(1, (h * h / mu / (far * r) - 1) / e)))), pts = [], hrs = [];
  for (let i = 0; i <= n; i++) {
    const s = i / n * 2 - 1, th = lim * Math.sign(s) * Math.abs(s) ** 0.9, q = h * h / mu / (1 + e * Math.cos(th)) / r;
    pts.push([0, 1, 2].map(k => q * (Math.cos(th) * X[k] + Math.sin(th) * Y[k])));
    const F = 2 * Math.atanh(Math.sqrt((e - 1) / (e + 1)) * Math.tan(th / 2)); hrs.push((e * Math.sinh(F) - F) * Math.sqrt((rp / (e - 1)) ** 3 / mu) / 3600);
  }
  return { pts, hrs, X, Y, Z, e };
}
