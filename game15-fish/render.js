// Дёру!: three.js сцена в мультяшном стиле. Читает состояние sim, ничего в нём не меняет.
// Приёмы: тун-шейдинг, чёрные контуры (inverted hull), глазастые препятствия, приседание и растяжение,
// всплывающие слова, режиссированная вступительная сценка и сцена поимки с жемчужиной.
import * as THREE from 'three';
import { LANES, BASE_Y, GAP_MAX, zoneAt } from './sim.js';
import { TUNE as K } from './tune.js';

export const INTRO_LEN = 7.0;
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const lerp = (a, b, k) => a + (b - a) * k;
const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1);

// ---------- настройки стиля (их крутит панель «Лаборатория», ?lab=1) ----------
const STYLE_KEYS = ['waterTop', 'waterMid', 'waterDeep', 'fog', 'sand', 'hero', 'shark', 'ink', 'light', 'toon', 'fogNear', 'fogFar'];
export const STYLE = Object.fromEntries(STYLE_KEYS.map((k) => [k, K['style.' + k]]));

// ---------- материалы ----------
function toonGradient(n) {
  const sets = { 2: [110, 255], 3: [90, 170, 255], 4: [85, 150, 215, 255], 5: [70, 120, 170, 215, 255] };
  const a = sets[n] || sets[4];
  const t = new THREE.DataTexture(new Uint8Array(a), a.length, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t;
}
let grad = toonGradient(STYLE.toon);
const mats = {};
function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!mats[key]) mats[key] = new THREE.MeshToonMaterial({ color, gradientMap: grad, ...opts });
  return mats[key];
}
const own = [];
function tmat(color, opts = {}) { const m = new THREE.MeshToonMaterial({ color, gradientMap: grad, ...opts }); own.push(m); return m; }
const heroMat = tmat(STYLE.hero);
const inkMat = new THREE.MeshBasicMaterial({ color: STYLE.ink, side: THREE.BackSide });

function outline(root, k = 0.075) {
  const list = [];
  root.traverse((o) => { if (o.isMesh && !o.userData.noOutline && !o.material.transparent) list.push(o); });
  for (const m of list) {
    const o = new THREE.Mesh(m.geometry, inkMat);
    o.scale.setScalar(1 + (m.userData.ol || k)); o.userData.noOutline = true; m.add(o);
  }
  return root;
}
const sph = (r, ws = 14, hs = 10) => new THREE.SphereGeometry(r, ws, hs);

function addEyes(g, o) {
  const { x = 0.3, y = 0.25, z = 0, r = 0.2, pr = r * 0.5, dir = -1, color = 0xffffff, crossed = false, out = 0 } = o;
  const pupils = g.userData.pupils || (g.userData.pupils = []);
  for (const sx of [-1, 1]) {
    const w = new THREE.Mesh(sph(r, 12, 10), mat(color)); w.position.set(sx * x, y, z); g.add(w);
    const p = new THREE.Mesh(sph(pr, 8, 6), mat(0x111111));
    const bx = sx * x * (crossed ? 0.55 : 1) + sx * out * r;
    p.position.set(bx, y, z + dir * r * 0.78); p.userData.noOutline = true; g.add(p);
    pupils.push({ mesh: p, bx, by: y, bz: p.position.z, reach: r * 0.42 });
  }
}
function addBrows(g, o) {
  const { x = 0.3, y = 0.5, z = 0, w = 0.4, tilt = 0.5, dir = 1, color = 0x10242f } = o;
  for (const sx of [-1, 1]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, w * 0.28, w * 0.28), mat(color));
    b.position.set(sx * x, y, z + dir * 0.05); b.rotation.z = -sx * tilt; b.userData.noOutline = true; g.add(b);
  }
}

// ---------- герой: рыба Клёпа ----------
function makeHero() {
  const g = new THREE.Group();
  const light = mat(0xffc6df), dark = mat(0xd63384);
  const body = new THREE.Mesh(sph(0.5, 16, 12), heroMat); body.scale.set(1.0, 1.05, 1.4); g.add(body);
  const belly = new THREE.Mesh(sph(0.46, 14, 10), light); belly.scale.set(0.9, 0.7, 1.25); belly.position.set(0, -0.2, 0.05); g.add(belly);
  const lips = new THREE.Mesh(sph(0.17, 10, 8), mat(0xe8326f)); lips.scale.set(1.2, 0.7, 0.8); lips.position.set(0, -0.08, -0.7); g.add(lips);
  [[0.47, 0.1, 0.1], [0.42, -0.1, -0.3], [0.4, 0.3, 0.35], [0.38, -0.15, 0.4]].forEach(([x, y, z]) => {
    for (const sx of [-1, 1]) { const d = new THREE.Mesh(sph(0.075, 8, 6), mat(0xffffff)); d.scale.x = 0.4; d.position.set(sx * x, y, z); d.userData.noOutline = true; g.add(d); }
  });
  for (let i = -1; i <= 1; i++) {
    const t = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.5, 5), mat(0x3ddc84));
    t.position.set(i * 0.1, 0.62, -0.25); t.rotation.z = -i * 0.5; t.rotation.x = -0.25; g.add(t);
  }
  addEyes(g, { x: 0.27, y: 0.28, z: -0.42, r: 0.23, pr: 0.11, dir: -1 });
  const tail = new THREE.Group(); tail.position.z = 0.78;
  for (const sy of [-1, 1]) {
    const lobe = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.85, 4), dark);
    lobe.rotation.x = -Math.PI / 2; lobe.scale.set(1, 0.22, 1);
    lobe.position.set(sy * 0.2, 0, 0.42); lobe.rotation.y = sy * 0.35; lobe.userData.ol = 0.2; tail.add(lobe);
  }
  g.add(tail);
  const fins = [];
  for (const sx of [-1, 1]) {
    const f = new THREE.Group(); f.position.set(sx * 0.46, -0.12, -0.05);
    const m = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.55, 4), dark); m.rotation.z = sx * Math.PI / 2; m.rotation.y = 0.3; m.position.x = sx * 0.2; m.userData.ol = 0.15;
    f.add(m); g.add(f); fins.push(f);
  }
  const pearl = new THREE.Group(); pearl.position.set(0, 0.62, 0.3);
  pearl.add(new THREE.Mesh(sph(0.3, 14, 10), mat(0xfff7ff, { emissive: 0x6a5a78 })));
  const hi = new THREE.Mesh(sph(0.08, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffffff })); hi.position.set(-0.1, 0.12, -0.2); hi.userData.noOutline = true; pearl.add(hi);
  g.add(pearl);
  outline(g);
  g.userData.tail = tail; g.userData.fins = fins; g.userData.pearl = pearl;
  return g;
}

// ---------- фоновая рыбёшка ----------
function makeSmall(body, fin) {
  const g = new THREE.Group();
  const b = new THREE.Mesh(sph(0.5, 12, 8), mat(body)); b.scale.set(0.9, 1, 1.35); g.add(b);
  const tail = new THREE.Group(); tail.position.z = 0.6;
  const tm = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.7, 3), mat(fin));
  tm.rotation.x = -Math.PI / 2; tm.scale.set(0.2, 1, 1); tm.position.z = 0.35; tm.userData.ol = 0.2; tail.add(tm); g.add(tail);
  addEyes(g, { x: 0.26, y: 0.22, z: -0.3, r: 0.24, pr: 0.12, dir: -1 });
  outline(g); g.userData.tail = tail; return g;
}

// ---------- червячок (еда) ----------
const WORM_N = 5;
function makeWorm() {
  const g = new THREE.Group();
  const segs = [];
  for (let i = 0; i < WORM_N; i++) {
    const r = i === 0 ? 0.27 : 0.23 - i * 0.012;
    const m = new THREE.Mesh(sph(r, 10, 8), mat(i % 2 ? 0xff9bb3 : 0xffb6c8)); g.add(m); segs.push(m);
  }
  const head = segs[0];
  for (const sx of [-1, 1]) {
    const e = new THREE.Mesh(sph(0.09, 8, 6), mat(0xffffff)); e.position.set(sx * 0.12, 0.1, 0.19); head.add(e);
    const p = new THREE.Mesh(sph(0.045, 6, 5), mat(0x111111)); p.position.set(sx * 0.12, 0.1, 0.26); p.userData.noOutline = true; head.add(p);
  }
  outline(g, 0.1);
  g.userData.segs = segs;
  return g;
}
function wriggleWorm(w, t, phase) {
  const segs = w.userData.segs;
  for (let i = 0; i < segs.length; i++) {
    segs[i].position.set(Math.sin(t * 6 - i * 0.9 + phase) * 0.14 * (i / 2 + 0.2), 0.05 + Math.abs(Math.sin(t * 3 + phase + i)) * 0.03, -i * 0.3);
  }
}

// ---------- акула ----------
// Акула: туловище одной поверхностью. Пасть — разрез в этой же поверхности: нижняя челюсть вырезана из тела
// (те же вершины, нормали и окраска), с закрытым ртом шва нет, а при открытии челюсть откидывается на шарнире в углу рта.
const SHARK = { SY: 0.84, ZH: -2.4, Y0: -0.62, SMILE: 0.42, LIFT: 0.4, A: 14, B: 10 };
function sharkSurface() {
  const { SY, ZH, Y0, SMILE, LIFT, A, B } = SHARK;
  const prof = [[0, -4.9], [0.55, -4.75], [1.05, -4.3], [1.55, -3.5], [1.9, -2.4], [2.05, -1.0], [2.0, 0.4], [1.75, 1.8], [1.3, 3.0], [0.85, 3.9], [0.55, 4.5], [0, 4.8]];
  const cr = (p0, p1, p2, p3, t) => 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);
  const rings = [];
  for (let k = 0; k < prof.length - 1; k++) {
    const p0 = prof[Math.max(0, k - 1)], p1 = prof[k], p2 = prof[k + 1], p3 = prof[Math.min(prof.length - 1, k + 2)];
    for (let j = 0; j < 4; j++) { const t = j / 4; rings.push({ r: Math.max(0, cr(p0[0], p1[0], p2[0], p3[0], t)), z: lerp(p1[1], p2[1], t) }); }
  }
  rings.push({ r: 0, z: prof[prof.length - 1][1] }); rings[0].r = 0;
  const N = rings.length, ih = rings.findIndex((q) => Math.abs(q.z - ZH) < 1e-6);
  const sm = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  for (const q of rings) {
    q.lift = LIFT * sm((-2.6 - q.z) / 2.3);
    q.ym = Y0 + SMILE * Math.pow(clamp((q.z + 4.6) / (ZH + 4.6), 0, 1), 2);
  }
  const cosH = (rings[ih].ym - rings[ih].lift) / (rings[ih].r * SY);
  rings.forEach((q, i) => {
    const c = i <= ih ? (q.r > 1e-4 ? (q.ym - q.lift) / (q.r * SY) : -1) : lerp(cosH, -0.4, sm((q.z - ZH) / 1.6));
    q.pm = Math.acos(clamp(c, -1, 1));
  });
  const U = A + 1, L = B + 1, W = U + L;
  const pos = new Float32Array(N * W * 3), nor = new Float32Array(N * W * 3), lower = new Uint8Array(N * W);
  const v = new THREE.Vector3();
  rings.forEach((q, i) => {
    const a = rings[Math.max(0, i - 1)], b = rings[Math.min(N - 1, i + 1)], dz = b.z - a.z;
    const dr = (b.r - a.r) / dz, dl = (b.lift - a.lift) / dz;
    for (let c = 0; c < W; c++) {
      const low = c >= U, phi = low ? lerp(q.pm, 2 * Math.PI - q.pm, (c - U) / B) : lerp(-q.pm, q.pm, c / A);
      const sn = Math.sin(phi), cs = Math.cos(phi), o = (i * W + c) * 3;
      pos[o] = q.r * sn; pos[o + 1] = q.r * SY * cs + q.lift; pos[o + 2] = q.z;
      if (q.r < 1e-4) v.set(0, 0, i === 0 ? -1 : 1); else v.set(SY * sn, cs, -(cs * (dr * SY * cs + dl) + SY * dr * sn * sn)).normalize();
      nor[o] = v.x; nor[o + 1] = v.y; nor[o + 2] = v.z; lower[i * W + c] = low ? 1 : 0;
    }
  });
  const top = [], jaw = [];
  const P = (k) => new THREE.Vector3(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]);
  const quad = (list, a, b, c, d) => {
    for (const [i0, i1, i2] of [[a, b, c], [b, d, c]]) {
      const p0 = P(i0), n = new THREE.Vector3().subVectors(P(i1), p0).cross(new THREE.Vector3().subVectors(P(i2), p0));
      const m = new THREE.Vector3(nor[i0 * 3] + nor[i1 * 3] + nor[i2 * 3], nor[i0 * 3 + 1] + nor[i1 * 3 + 1] + nor[i2 * 3 + 1], nor[i0 * 3 + 2] + nor[i1 * 3 + 2] + nor[i2 * 3 + 2]);
      if (n.lengthSq() < 1e-10) continue;
      if (n.dot(m) >= 0) list.push(i0, i1, i2); else list.push(i0, i2, i1);
    }
  };
  for (let i = 0; i < N - 1; i++) {
    for (let c = 0; c < A; c++) quad(top, i * W + c, i * W + c + 1, (i + 1) * W + c, (i + 1) * W + c + 1);
    for (let c = U; c < U + B; c++) quad(i < ih ? jaw : top, i * W + c, i * W + c + 1, (i + 1) * W + c, (i + 1) * W + c + 1);
  }
  const attrs = { position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(nor, 3), color: new THREE.BufferAttribute(new Float32Array(N * W * 3), 3) };
  const mk = (idx) => { const g = new THREE.BufferGeometry(); for (const k in attrs) g.setAttribute(k, attrs[k]); g.setIndex(idx); g.userData.lower = lower; return g; };
  // контур рта: точки левого и правого края губы по кольцам, от носа до угла
  const lip = [];
  for (let i = 0; i <= ih; i++) { const q = rings[i]; if (q.pm < Math.PI - 1e-3 || (i < ih && rings[i + 1].pm < Math.PI - 1e-3)) lip.push({ x: q.r * Math.sin(q.pm), y: q.r * SY * Math.cos(q.pm) + q.lift, z: q.z, bottom: q.lift - q.r * SY }); }
  return { top: mk(top), jaw: mk(jaw), lip, hinge: { y: rings[ih].ym, z: ZH } };
}
function paintShark(geo, gray) {
  const col = geo.attributes.color, low = geo.userData.lower;
  const g = new THREE.Color(gray), w = new THREE.Color(0xf4f8fb);
  for (let i = 0; i < col.count; i++) { const c = low[i] ? w : g; col.setXYZ(i, c.r, c.g, c.b); }
  col.needsUpdate = true;
}
// нёбо и дно пасти: полоса между краями губы, выгнутая вверх (нёбо) или вниз (дно)
function mouthSheet(lip, dir, color) {
  const K2 = 6, pos = [], idx = [];
  lip.forEach((p, i) => {
    const depth = dir > 0 ? 0.5 * p.x : Math.min(0.42 * p.x, (p.y - p.bottom) * 0.6);
    for (let k = 0; k <= K2; k++) { const t = k / K2 * 2 - 1; pos.push(p.x * t, p.y + dir * depth * (1 - t * t), p.z); }
    if (i) for (let k = 0; k < K2; k++) { const a = (i - 1) * (K2 + 1) + k, b = a + 1, c = a + K2 + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat(color, { side: THREE.DoubleSide })); m.userData.noOutline = true; return m;
}
export function makeShark() {
  const g = new THREE.Group();
  const S = sharkSurface();
  paintShark(S.top, STYLE.shark);
  const bodyMat = new THREE.MeshToonMaterial({ color: 0xffffff, vertexColors: true, gradientMap: grad }); own.push(bodyMat);
  const body = new THREE.Mesh(S.top, bodyMat); g.add(body);
  g.userData.bodyGeo = S.top;
  const dgray = mat(0x4b6784);

  const dorsal = new THREE.Mesh(new THREE.ConeGeometry(1.1, 3.0, 4), dgray); dorsal.scale.x = 0.25; dorsal.position.set(0, 2.9, 0.3); dorsal.rotation.x = 0.4; g.add(dorsal);
  const dorsal2 = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.2, 4), dgray); dorsal2.scale.x = 0.25; dorsal2.position.set(0, 1.5, 3.0); dorsal2.rotation.x = 0.5; g.add(dorsal2);
  for (const sx of [-1, 1]) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.85, 3.0, 3), dgray); f.rotation.z = sx * 1.25; f.rotation.x = 0.2; f.scale.z = 0.3; f.position.set(sx * 2.3, -0.9, -1.0); g.add(f);
  }
  const tail = new THREE.Group(); tail.position.z = 4.5;
  const t1 = new THREE.Mesh(new THREE.ConeGeometry(0.95, 3.4, 4), dgray); t1.position.y = 1.3; t1.scale.x = 0.28; t1.rotation.x = -0.45; tail.add(t1);
  const t2 = new THREE.Mesh(new THREE.ConeGeometry(0.7, 2.3, 4), dgray); t2.position.y = -1.0; t2.scale.x = 0.28; t2.rotation.x = Math.PI + 0.45; tail.add(t2);
  g.add(tail);
  for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) {
    const gl = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.8, 0.07), mat(0x2f4a63)); gl.position.set(sx * 1.84, 0.45, -1.75 + k * 0.3); gl.rotation.z = -sx * 0.12; gl.userData.noOutline = true; g.add(gl);
  }
  addEyes(g, { x: 1.38, y: 0.62, z: -3.1, r: 0.52, pr: 0.24, dir: -1, out: 0.25 });
  for (const sx of [-1, 1]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.24, 0.3), mat(0x10242f)); b.position.set(sx * 1.38, 1.19, -3.15); b.rotation.z = sx * 0.5; b.userData.noOutline = true; g.add(b);
  }
  const lids = [];
  for (const sx of [-1, 1]) {
    const l = new THREE.Mesh(sph(0.56, 12, 8), mat(0x5a7a9c)); l.position.set(sx * 1.38, 0.62, -3.1); g.add(l); lids.push(l);
    const ln = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.07, 0.07), mat(0x10242f)); ln.position.set(0, 0, -0.52); ln.userData.noOutline = true; l.add(ln);
  }

  // пасть изнутри: нёбо на голове, дно и язык на челюсти, тёмная глотка в глубине
  const H = S.hinge, lip = S.lip;
  g.add(mouthSheet(lip, 1, 0x8f1d3a));
  const throat = new THREE.Mesh(sph(1.15, 14, 10), mat(0x3a0a18)); throat.scale.set(1.25, 0.85, 1); throat.position.set(0, H.y - 0.25, H.z + 0.35); throat.userData.noOutline = true; g.add(throat);
  const jaw = new THREE.Group(); jaw.position.set(0, H.y, H.z);
  const jin = new THREE.Group(); jin.position.set(0, -H.y, -H.z); jaw.add(jin);
  jin.add(new THREE.Mesh(S.jaw, bodyMat));
  jin.add(mouthSheet(lip, -1, 0x7a1630));
  const mid = lip[Math.floor(lip.length * 0.6)];
  const tongue = new THREE.Mesh(sph(1, 12, 8), mat(0xe0667c)); tongue.scale.set(mid.x * 0.5, 0.16, 0.95); tongue.position.set(0, mid.y - 0.22, mid.z + 0.1); tongue.userData.noOutline = true; jin.add(tongue);
  // зубы по краю губы: верхние висят с головы, нижние стоят на челюсти со сдвигом на полшага
  const toothMat = mat(0xfbf7ea);
  let seed = 11; const rr = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const at = (f) => { const i = Math.min(lip.length - 2, Math.floor(f)), t = f - i, a = lip[i], b = lip[i + 1]; return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t) }; };
  const span = lip.length - 2.2;
  for (let n = 0; n < 9; n++) for (const up of [1, 0]) {
    const f = 0.55 + (n + (up ? 0 : 0.5)) / 9 * span; if (f > lip.length - 1.6) continue;
    const p = at(f), front = 1 - n / 9, h = (up ? 0.5 : 0.42) * (0.7 + 0.5 * front) + rr() * 0.12;
    for (const sx of p.x < 0.12 ? [1] : [-1, 1]) {
      const tt = new THREE.Mesh(new THREE.ConeGeometry(0.11 + 0.05 * front, h, 4), toothMat); tt.userData.noOutline = true;
      tt.position.set(sx * p.x * (up ? 0.93 : 0.86), p.y + (up ? -h / 2 + 0.04 : h / 2 - 0.04), p.z);
      tt.rotation.set(up ? Math.PI : 0, rr() * 3, (up ? 1 : -1) * sx * 0.12 + (rr() - 0.5) * 0.2);
      (up ? g : jin).add(tt);
    }
  }
  g.add(jaw);
  const bub = new THREE.Mesh(sph(0.5, 12, 8), new THREE.MeshBasicMaterial({ color: 0xd8fbff, transparent: true, opacity: 0.55 })); bub.position.set(0, 0.2, -5.2); bub.scale.setScalar(0.001); bub.userData.noOutline = true; g.add(bub);
  outline(g, 0.035);
  g.userData.tail = tail; g.userData.jaw = jaw; g.userData.lids = lids; g.userData.bub = bub;
  return g;
}

// ---------- кораллы: пять видов и пять палитр, вид выбирается по номеру препятствия ----------
const CORAL_PAL = [
  { a: 0xff8a3d, b: 0xa86bff, c: 0xff5d8a, tip: 0xffd34e, tip2: 0xfff0a8 },
  { a: 0xff5d8a, b: 0xff9ec7, c: 0xc93b8a, tip: 0xfff0a8, tip2: 0xffd0e4 },
  { a: 0x3fc9b0, b: 0x2aa0d6, c: 0x8be0a0, tip: 0xe8fff4, tip2: 0xb8f5e0 },
  { a: 0xffc233, b: 0xff7a3d, c: 0xe0503a, tip: 0xfff0a8, tip2: 0xffe08a },
  { a: 0x9a6bff, b: 0x6b8bff, c: 0xd06bff, tip: 0xe8d9ff, tip2: 0xc9b8ff },
];
let brainTex = null;
function brainTexture() {
  if (brainTex) return brainTex;
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, 128, 128); x.strokeStyle = 'rgba(0,0,0,.28)'; x.lineWidth = 3; x.lineCap = 'round';
  for (let y = 4; y < 128; y += 12) { x.beginPath(); for (let px = 0; px <= 128; px += 8) { const yy = y + Math.sin(px * 0.22 + y) * 4; px ? x.lineTo(px, yy) : x.moveTo(px, yy); } x.stroke(); }
  brainTex = new THREE.CanvasTexture(c); brainTex.wrapS = brainTex.wrapT = THREE.RepeatWrapping; brainTex.repeat.set(2, 1.5); brainTex.colorSpace = THREE.SRGBColorSpace;
  return brainTex;
}
function addCoral(g, id) {
  const h = Math.imul(id + 7, 2654435761) >>> 0, variant = h % 5, pal = CORAL_PAL[(h >>> 8) % CORAL_PAL.length];
  const A = mat(pal.a), B = mat(pal.b), C = mat(pal.c);
  if (variant === 0) {            // ветвистый букет (прежний)
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.9, 1.9, 8), A); trunk.position.y = 0.95; g.add(trunk);
    [[-0.85, 1.55, 0.38, 1.7, C], [0.85, 1.7, 0.4, 1.9, A], [0, 1.9, 0.5, 1.6, B], [-0.35, 1.5, 0.3, 1.5, B], [0.45, 1.5, 0.3, 1.4, C]].forEach(([x, y, r, hh, m], i) => {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.7, r, hh, 7), m); c.position.set(x, y + hh / 2, (i % 2) * 0.35 - 0.15); c.rotation.z = -x * 0.25; g.add(c);
      const tip = new THREE.Mesh(sph(r * 0.85, 8, 6), mat(i % 2 ? pal.tip : pal.tip2)); tip.position.set(x - x * 0.25 * 0.6, y + hh + 0.05, c.position.z); g.add(tip);
    });
  } else if (variant === 1) {     // мозговик: рифлёный купол и пара малых
    const tex = tmat(pal.a, { map: brainTexture() });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1.5, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), tex); dome.scale.set(1.05, 1.7, 1); g.add(dome);
    for (const [x, z, r] of [[-1.35, 0.6, 0.6], [1.3, -0.3, 0.5]]) { const d = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), tmat(pal.b, { map: brainTexture() })); d.scale.y = 1.4; d.position.set(x, 0, z); g.add(d); }
  } else if (variant === 2) {     // веер
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.32, 1.2, 6), C); stalk.position.y = 0.55; g.add(stalk);
    const fan = new THREE.Mesh(new THREE.CircleGeometry(1.55, 28), tmat(pal.a, { side: THREE.DoubleSide })); fan.position.set(0, 2.15, 0); fan.scale.set(1.1, 0.92, 1); fan.userData.noOutline = true; g.add(fan);
    const back = new THREE.Mesh(new THREE.CircleGeometry(1.55, 28), inkMat); back.position.set(0, 2.15, -0.05); back.scale.set(1.17, 0.99, 1); back.userData.noOutline = true; g.add(back);
    for (let i = 0; i < 9; i++) {
      const a = -1.25 + i * 0.31; const rib = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.45, 0.05), mat(i % 2 ? pal.tip2 : pal.b)); rib.userData.noOutline = true;
      rib.position.set(Math.sin(a) * 0.75 * 1.1, 2.15 - 0.1 + Math.cos(a) * 0.1 + 0.55 * (1 - Math.abs(a) * 0.25) * 0.5, 0.04); rib.rotation.z = -a; g.add(rib);
    }
  } else if (variant === 3) {     // трубчатый: пучок труб с тёмными устьями
    [[-0.9, -0.2, 0.3, 2.3], [-0.3, 0.3, 0.38, 3.1], [0.35, -0.15, 0.34, 2.6], [0.95, 0.25, 0.28, 1.9], [0.1, -0.7, 0.26, 1.6], [-0.55, 0.8, 0.24, 1.4]].forEach(([x, z, r, hh], i) => {
      const t = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.15, hh, 9), i % 2 ? A : B); t.position.set(x, hh / 2, z); g.add(t);
      const mouth = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.72, r * 0.72, 0.05, 9), mat(0x3a1830)); mouth.position.set(x, hh + 0.01, z); mouth.userData.noOutline = true; g.add(mouth);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.95, 0.06, 5, 10), mat(pal.tip)); ring.rotation.x = Math.PI / 2; ring.position.set(x, hh - 0.2, z); g.add(ring);
    });
  } else {                        // олений рог: растопыренные ветки
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.05, 0.8, 8), C); base.position.y = 0.4; g.add(base);
    const branch = (x, y, len, ang, depth) => {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.25, len, 6), depth % 2 ? A : B);
      b.position.set(x + Math.sin(ang) * len / 2, y + Math.cos(ang) * len / 2, 0); b.rotation.z = -ang; g.add(b);
      const ex = x + Math.sin(ang) * len, ey = y + Math.cos(ang) * len;
      if (depth > 0) { branch(ex, ey, len * 0.72, ang - 0.55, depth - 1); branch(ex, ey, len * 0.7, ang + 0.6, depth - 1); }
      else { const tip = new THREE.Mesh(sph(0.24, 7, 5), mat(pal.tip)); tip.position.set(ex, ey, 0); g.add(tip); }
    };
    branch(-0.2, 0.6, 1.4, -0.32, 2); branch(0.2, 0.6, 1.4, 0.32, 2);
  }
}

// ---------- препятствия (глаза у камня, медузы и колонны; у коралла лица нет) ----------
export function makeObstacleForTest(kind, id) { return makeObstacle(kind, id); }
function makeObstacle(kind, id = 0) {
  const g = new THREE.Group();
  if (kind === 'coral') {
    addCoral(g, id);
  } else if (kind === 'rock') {
    const r = new THREE.Mesh(new THREE.DodecahedronGeometry(1.55), mat(0x8c9aa8)); r.scale.set(1.05, 1.1, 0.95); r.position.y = 1.7; g.add(r);
    const moss = new THREE.Mesh(sph(0.8, 8, 6), mat(0x4fbf6e)); moss.scale.y = 0.45; moss.position.set(-0.2, 3.15, 0); g.add(moss);
    const moss2 = new THREE.Mesh(sph(0.5, 8, 6), mat(0x3aa35b)); moss2.scale.y = 0.4; moss2.position.set(0.9, 2.55, 0.75); g.add(moss2);
    const chip = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55), mat(0x7a8896)); chip.position.set(-1.5, 0.45, 0.7); g.add(chip);
  } else if (kind === 'mine') {
    // подводная мина: железный шар с шипами на цепи, лицо досталось от камня
    const iron = mat(0x55626e), dark = mat(0x2b343c);
    const ball = new THREE.Group(); ball.position.y = 1.95; g.add(ball);
    const b = new THREE.Mesh(sph(1.2, 16, 12), iron); ball.add(b);
    const belt = new THREE.Mesh(new THREE.TorusGeometry(1.21, 0.1, 6, 20), dark); belt.rotation.x = Math.PI / 2; ball.add(belt);
    const dirs = [[0, 1, 0], [1, 0.25, 0], [-1, 0.25, 0], [0.7, 0.75, -0.3], [-0.7, 0.75, -0.3], [0.75, -0.55, 0.3], [-0.75, -0.55, 0.3], [0, 0.3, -1], [0.6, 0.2, -0.8], [-0.6, 0.2, -0.8]];
    for (const [x, y, z] of dirs) {
      const v = new THREE.Vector3(x, y, z).normalize();
      const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.17, 0.5, 6), dark); sp.position.copy(v).multiplyScalar(1.38); sp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v); ball.add(sp);
      const cap = new THREE.Mesh(sph(0.15, 6, 5), mat(0xff4b3e)); cap.position.copy(v).multiplyScalar(1.66); ball.add(cap);
    }
    addEyes(ball, { x: 0.45, y: 0.22, z: 0.98, r: 0.3, pr: 0.14, dir: 1 });
    addBrows(ball, { x: 0.45, y: 0.62, z: 1.12, w: 0.66, tilt: -0.5, dir: 1 });
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.14, 0.2), mat(0x10242f)); m.position.set(0, -0.45, 1.1); m.userData.noOutline = true; ball.add(m);
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.24, 0.2), mat(0xffffff)); tooth.position.set(0.2, -0.56, 1.12); tooth.userData.noOutline = true; ball.add(tooth);
    for (let i = 0; i < 3; i++) { const link = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.055, 5, 8), dark); link.position.y = 0.16 + i * 0.24; link.rotation.y = i % 2 ? Math.PI / 2 : 0; g.add(link); }
    const anchor = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.62, 0.2, 8), dark); anchor.position.y = 0.1; g.add(anchor);
    g.userData.pupils = ball.userData.pupils; g.userData.ball = ball;
  } else if (kind === 'anemone') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.15, 0.9, 10), mat(0x8a3fd1)); base.position.y = 0.45; g.add(base);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2, r = i % 2 ? 0.55 : 0.85;
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.22, 2.2, 6), mat(i % 2 ? 0xff7ad9 : 0xc77bff)); t.position.set(Math.cos(a) * r, 1.7, Math.sin(a) * r); t.rotation.set(Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25); g.add(t);
      const tip = new THREE.Mesh(sph(0.2, 6, 5), mat(0xffe08a)); tip.position.set(Math.cos(a) * (r + 0.28), 2.85, Math.sin(a) * (r + 0.28)); g.add(tip);
    }
    const face = new THREE.Group();
    for (const sx of [-1, 1]) {
      const e = new THREE.Mesh(sph(0.26, 8, 6), mat(0xffffff)); e.position.set(sx * 0.38, 1.0, 0.95); face.add(e);
      const pu = new THREE.Mesh(sph(0.12, 6, 5), mat(0x111111)); pu.position.set(sx * 0.38, 1.0, 1.15); pu.userData.noOutline = true; face.add(pu);
    }
    g.add(face); g.userData.face = face;
  } else if (kind === 'crab') {
    const red = mat(0xff5a4a), dark = mat(0xc9382c);
    const body = new THREE.Mesh(sph(1.0, 14, 10), red); body.scale.set(1.5, 0.7, 1.0); body.position.y = 0.95; g.add(body);
    for (const sx of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.9, 6), dark); arm.position.set(sx * 1.55, 1.5, 0.55); arm.rotation.z = sx * 0.5; g.add(arm);
      const claw = new THREE.Mesh(sph(0.55, 10, 8), red); claw.scale.set(1, 0.9, 0.7); claw.position.set(sx * 1.95, 2.05, 0.7); g.add(claw);
      const pin = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.6, 4), dark); pin.position.set(sx * 2.05, 2.55, 0.7); g.add(pin);
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.5, 5), dark); stalk.position.set(sx * 0.45, 1.75, 0.5); g.add(stalk);
      const eye = new THREE.Mesh(sph(0.26, 8, 6), mat(0xffffff)); eye.position.set(sx * 0.45, 2.1, 0.55); g.add(eye);
      const pu = new THREE.Mesh(sph(0.12, 6, 5), mat(0x111111)); pu.position.set(sx * 0.45, 2.1, 0.78); pu.userData.noOutline = true; g.add(pu);
    }
    const legs = [];
    for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) {
      const l = new THREE.Group(); l.position.set(sx * 1.3, 0.8, -0.35 + i * 0.4);
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.0, 5), dark); m.rotation.z = sx * 1.1; m.position.x = sx * 0.4; m.position.y = -0.2; l.add(m); g.add(l); legs.push(l);
    }
    g.userData.legs = legs;
  } else if (kind === 'jelly' || kind === 'swinger') {
    const sw = kind === 'swinger';
    const bell = new THREE.Mesh(new THREE.SphereGeometry(1.3, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(sw ? 0x6ad7ff : 0xff7ad9)); bell.position.y = 5.0; bell.scale.y = 0.95; g.add(bell);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.28, 0.12, 6, 18), mat(sw ? 0xa6ecff : 0xffa6e8)); rim.rotation.x = Math.PI / 2; rim.position.y = 5.0; g.add(rim);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.05, 2.0, 5), mat(sw ? 0xc2f3ff : 0xffc2f0, { emissive: sw ? 0x225577 : 0x883377 }));
      t.position.set(Math.cos(a) * 0.85, 4.0, Math.sin(a) * 0.85); t.userData.ol = 0.25; g.add(t);
      const bulb = new THREE.Mesh(sph(0.11, 6, 5), mat(sw ? 0xf2fcff : 0xfff2fb, { emissive: sw ? 0x336688 : 0xaa6699 })); bulb.position.set(Math.cos(a) * 0.85, 3.0, Math.sin(a) * 0.85); g.add(bulb);
    }
    addEyes(g, { x: 0.42, y: 5.45, z: 0.88, r: 0.32, pr: 0.15, dir: 1, crossed: true });
    const sh = new THREE.Mesh(new THREE.CircleGeometry(1.7, 20), new THREE.MeshBasicMaterial({ color: 0x063046, transparent: true, opacity: 0.42, depthWrite: false }));
    sh.rotation.x = -Math.PI / 2; sh.position.y = 0.05; sh.userData.noOutline = true; g.add(sh);
  } else {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.55, 9, 8), mat(0x6c7a89)); p.position.y = 4.5; g.add(p);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 0.5, 8), mat(0xffc233)); band.position.y = 3.0; g.add(band);
    const band2 = new THREE.Mesh(new THREE.CylinderGeometry(1.34, 1.34, 0.35, 8), mat(0x566472)); band2.position.y = 6.4; g.add(band2);
    for (let i = 0; i < 3; i++) { const crack = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.9 - i * 0.2, 0.08), mat(0x47535f)); crack.position.set(-0.35 + i * 0.4, 4.6 + i * 0.5, 1.33); crack.rotation.z = 0.3 - i * 0.35; crack.userData.noOutline = true; g.add(crack); }
    for (let i = 0; i < 4; i++) {
      const w = new THREE.Mesh(new THREE.ConeGeometry(0.28, 2.2 + i * 0.4, 5), mat(0x3ddc84));
      const a = i * 1.7 + 0.6; w.position.set(Math.cos(a) * 1.4, 1.1 + i * 0.4, Math.sin(a) * 1.4); g.add(w);
    }
  }
  outline(g);
  return g;
}

// ---------- текстуры ----------
function sandTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#f6dc9a'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 700; i++) {
    x.fillStyle = Math.random() < 0.5 ? 'rgba(214,170,90,0.4)' : 'rgba(255,248,214,0.55)';
    x.beginPath(); x.arc(Math.random() * 256, Math.random() * 256, Math.random() * 2.6 + 0.6, 0, 7); x.fill();
  }
  x.strokeStyle = 'rgba(214,170,90,0.5)'; x.lineWidth = 5;
  for (let i = 0; i < 6; i++) { x.beginPath(); x.moveTo(0, i * 43 + 10); x.quadraticCurveTo(128, i * 43 - 12, 256, i * 43 + 10); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(30, 30); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function skyCanvas(top, mid, deep) {
  const c = document.createElement('canvas'); c.width = 4; c.height = 256;
  const x = c.getContext('2d'); const g = x.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, top); g.addColorStop(0.5, STYLE.fog); g.addColorStop(0.62, STYLE.fog); g.addColorStop(1, deep);
  x.fillStyle = g; x.fillRect(0, 0, 4, 256); return c;
}
function dotTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.beginPath(); x.arc(32, 32, 28, 0, 7); x.fill();
  x.strokeStyle = 'rgba(40,120,150,.9)'; x.lineWidth = 5; x.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const wordCache = {};
function wordTexture(text, color) {
  const key = text + color;
  if (wordCache[key]) return wordCache[key];
  const W = 640, H = 240;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  let size = 150;
  x.font = `900 ${size}px "Rubik", "Arial Black", sans-serif`;
  const w = x.measureText(text).width;
  const maxW = W - 90;                         // запас под обводку: текст не режется
  if (w > maxW) size = Math.floor(size * maxW / w);
  x.font = `900 ${size}px "Rubik", "Arial Black", sans-serif`;
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.lineWidth = 26; x.strokeStyle = '#10242f';
  x.strokeText(text, W / 2, H / 2 + 6); x.fillStyle = color; x.fillText(text, W / 2, H / 2 + 6);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return (wordCache[key] = t);
}


// ---------- зоны: вид декораций и фоновых рыб ----------
function makeDecor(zone) {
  const g = new THREE.Group(); const roll = Math.random();
  const kelp = () => { const n = 2 + ((Math.random() * 3) | 0); for (let k = 0; k < n; k++) { const h = rnd(3, 8); const w = new THREE.Mesh(new THREE.ConeGeometry(0.45, h, 5), mat(Math.random() < 0.5 ? 0x3ddc84 : 0x22b36a)); w.position.set(rnd(-0.8, 0.8), h / 2, rnd(-0.8, 0.8)); g.add(w); } g.userData.sway = true; };
  const rocks = (col) => { const r = new THREE.Mesh(new THREE.DodecahedronGeometry(rnd(1, 2.6)), mat(col)); r.position.y = 0.6; g.add(r); };
  const corals = (cols, n = 4) => { for (let k = 0; k < n; k++) { const h = rnd(1.5, 4.5); const c = new THREE.Mesh(new THREE.ConeGeometry(0.45, h, 6), mat(cols[(Math.random() * cols.length) | 0])); c.position.set(rnd(-1, 1), h / 2, rnd(-1, 1)); g.add(c); } };
  if (zone === 0) { if (roll < 0.5) kelp(); else if (roll < 0.78) rocks(Math.random() < 0.5 ? 0x8c9aa8 : 0x7487a0); else corals([0xff8a3d, 0xa86bff, 0xff5d8a]); }
  else if (zone === 1) {                                   // коралловый риф: много ярких кораллов и мозговиков
    if (roll < 0.62) { corals([0xff5d8a, 0xffb347, 0xff7ad9, 0xffe14a], 6); } else if (roll < 0.82) { const b = new THREE.Mesh(sph(rnd(1, 1.8), 10, 8), mat(0xff9bb3)); b.position.y = 0.7; g.add(b); } else kelp();
  } else if (zone === 2) {                                 // затонувший город: колонны, арки, ящики
    if (roll < 0.45) { const h = rnd(3, 7); const c = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.0, h, 8), mat(0x9aa7a0)); c.position.y = h / 2; c.rotation.z = rnd(-0.12, 0.12); g.add(c); const cap = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.5, 2.4), mat(0xb4bdb7)); cap.position.y = h + 0.2; g.add(cap); }
    else if (roll < 0.7) { for (const sx of [-1, 1]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.7, 4.5, 8), mat(0x9aa7a0)); c.position.set(sx * 1.6, 2.25, 0); g.add(c); } const t = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.7, 1.4), mat(0xb4bdb7)); t.position.y = 4.7; g.add(t); }
    else if (roll < 0.85) { const b = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.4, 1.8), mat(0x8a6a44)); b.position.y = 0.7; b.rotation.y = rnd(0, 3); g.add(b); }
    else kelp();
  } else if (zone === 3) {                                 // глубина: светящиеся водоросли и кристаллы
    if (roll < 0.5) { const n = 3; for (let k = 0; k < n; k++) { const h = rnd(3, 7); const w = new THREE.Mesh(new THREE.ConeGeometry(0.4, h, 5), mat(0x2fd0e0, { emissive: 0x0a5a6a })); w.position.set(rnd(-0.8, 0.8), h / 2, rnd(-0.8, 0.8)); g.add(w); } g.userData.sway = true; }
    else if (roll < 0.8) { for (let k = 0; k < 4; k++) { const h = rnd(1.5, 4); const c = new THREE.Mesh(new THREE.ConeGeometry(0.5, h, 5), mat(0x6aa8ff, { emissive: 0x1a3a8a })); c.position.set(rnd(-1, 1), h / 2, rnd(-1, 1)); c.rotation.z = rnd(-0.4, 0.4); g.add(c); } }
    else rocks(0x4a5f8a);
  } else {                                                 // бездна: светящиеся грибы и острые кристаллы
    if (roll < 0.55) { const h = rnd(2, 5); const st = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.45, h, 6), mat(0xd9c8ff)); st.position.y = h / 2; g.add(st); const cap = new THREE.Mesh(new THREE.SphereGeometry(rnd(1, 1.8), 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(Math.random() < 0.5 ? 0xff6ad8 : 0x7a6aff, { emissive: 0x4a1a7a })); cap.position.y = h; g.add(cap); }
    else if (roll < 0.85) { for (let k = 0; k < 3; k++) { const h = rnd(2, 6); const c = new THREE.Mesh(new THREE.ConeGeometry(0.5, h, 4), mat(0xb06bff, { emissive: 0x4a1a8a })); c.position.set(rnd(-1, 1), h / 2, rnd(-1, 1)); c.rotation.z = rnd(-0.3, 0.3); g.add(c); } }
    else rocks(0x3a3358);
  }
  outline(g, 0.06); g.userData.zone = zone; return g;
}
function makeBgFish(zone) {
  const pal = [[[0x4aa3ff, 0x2a6fd1], [0xffd34e, 0xe8a700], [0xb06bff, 0x7a3fd6], [0x4ee6a0, 0x1ea77a], [0xff8a5a, 0xd14a2a]],
    [[0xff8a3d, 0xffffff], [0xffd34e, 0xff5d8a], [0xff7ad9, 0xffe14a]], [[0xd9c36a, 0x9a8a3a], [0x9ad0c0, 0x4a8a7a]], [[0x2a3f7a, 0x6aa8ff], [0x3a2a6a, 0x9a6aff]], [[0x6a3aff, 0xff6ad8], [0x2affd0, 0x6a3aff]]][zone];
  const [b, f] = pal[(Math.random() * pal.length) | 0];
  const fish = makeSmall(b, f);
  if (zone === 1) for (const z of [-0.2, 0.25]) { const st = new THREE.Mesh(sph(0.5, 10, 8), mat(0xffffff)); st.scale.set(0.95, 1.02, 0.12); st.position.z = z; st.userData.noOutline = true; fish.add(st); }
  if (zone === 2) { for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28; const sp = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.28, 4), mat(0xfff0c0)); sp.position.set(Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0.0); sp.rotation.z = a - Math.PI / 2; sp.userData.noOutline = true; fish.add(sp); } fish.scale.multiplyScalar(1.15); }
  if (zone >= 3) { const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.6, 4), mat(0x223355)); stalk.position.set(0, 0.7, -0.2); stalk.rotation.x = -0.6; fish.add(stalk); const lamp = new THREE.Mesh(sph(0.16, 8, 6), new THREE.MeshBasicMaterial({ color: zone === 3 ? 0xfff0a0 : 0xff9aff })); lamp.position.set(0, 1.0, -0.5); lamp.userData.noOutline = true; fish.add(lamp); }
  fish.userData.zone = zone; return fish;
}

// ---------- сцена ----------
export function createView(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(STYLE.fog, STYLE.fogNear, STYLE.fogFar);
  const camera = new THREE.PerspectiveCamera(62, 1, 0.3, 400);
  const hemi = new THREE.HemisphereLight(0xdffbff, 0x3a8fa8, 1.25); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 1.3); sun.position.set(-5, 14, 8); scene.add(sun);

  const skyTex = new THREE.CanvasTexture(skyCanvas(STYLE.waterTop, STYLE.waterMid, STYLE.waterDeep)); skyTex.colorSpace = THREE.SRGBColorSpace;
  const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 16, 12), new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false }));
  scene.add(sky);
  const sand = sandTexture();
  const SAND_TILE = 420 / 30;            // длина одного повтора текстуры по Z
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(700, 420), tmat(0xffffff, { map: sand }));
  floor.rotation.x = -Math.PI / 2; scene.add(floor);
  const surface = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), new THREE.MeshBasicMaterial({ color: 0x9ff0ff, transparent: true, opacity: 0.4, side: THREE.DoubleSide, fog: true }));
  surface.rotation.x = Math.PI / 2; surface.position.y = 9.6; scene.add(surface);

  const rays = [];
  for (let i = 0; i < 7; i++) {
    const r = new THREE.Mesh(new THREE.PlaneGeometry(rnd(2, 5), 60), new THREE.MeshBasicMaterial({ color: 0xd8ffff, transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    r.rotation.z = 0.25; r.rotation.x = 0.1; r.userData = { ox: rnd(-22, 22), oz: rnd(-110, -10), ph: rnd(0, 6) };
    scene.add(r); rays.push(r);
  }

  const decor = [];
  function placeDecor(g) { g.userData.x = (Math.random() < 0.5 ? -1 : 1) * rnd(9, 28); g.position.set(g.userData.x, 0, -rnd(0, 140)); g.rotation.y = Math.random() * 6; }
  for (let i = 0; i < 70; i++) { const g = makeDecor(0); placeDecor(g); scene.add(g); decor.push(g); }

  // мелочь на песке: звёзды, ракушки, камешки. Лежат и между полос, дают ощущение скорости
  // ----- временные эффекты: взрыв мины -----
  const fxList = [];
  const fxMat = (c) => new THREE.MeshBasicMaterial({ color: c, transparent: true, depthWrite: false });
  function explode(x, y, z) {
    const add = (mesh, life, update) => { mesh.userData.noOutline = true; mesh.position.set(x, y, z); scene.add(mesh); fxList.push({ mesh, life, t: 0, update }); return mesh; };
    add(new THREE.Mesh(sph(1, 14, 10), fxMat(0xffe27a)), 0.35, (m, u) => { m.scale.setScalar(0.6 + 3.4 * Math.sqrt(u)); m.material.opacity = 1 - u; });
    add(new THREE.Mesh(sph(1, 14, 10), fxMat(0xff7a1f)), 0.55, (m, u) => { m.scale.setScalar(0.5 + 3.6 * Math.sqrt(u)); m.material.opacity = 0.9 * (1 - u * u); });
    add(new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 32), fxMat(0xfff4d6)), 0.5, (m, u) => { m.scale.setScalar(1 + 11 * Math.sqrt(u)); m.material.opacity = 0.85 * (1 - u); m.material.side = THREE.DoubleSide; });
    for (let i = 0; i < 4; i++) {
      const sm = add(new THREE.Mesh(sph(1, 8, 6), fxMat(0x3a4650)), 1.1, (m, u) => { m.scale.setScalar(0.7 + 2.2 * u); m.material.opacity = 0.55 * (1 - u); m.position.y += 0.012; });
      sm.position.set(x + rnd(-1.4, 1.4), y + rnd(-0.5, 0.8), z + rnd(-1, 1));
    }
    for (let i = 0; i < 16; i++) {
      const sh = add(new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, 0.34), mat(i % 3 ? 0x2b343c : 0xff4b3e)), 1.0, null);
      const vx = rnd(-7, 7), vy = rnd(2, 9), vz = rnd(-5, 6), sp = rnd(-12, 12);
      sh.userData.noOutline = false;
      fxList[fxList.length - 1].update = (m, u, dt2, f) => { f.vy = (f.vy ?? vy) - 22 * dt2; m.position.x += vx * dt2; m.position.y += f.vy * dt2; m.position.z += vz * dt2; m.rotation.x += sp * dt2; m.rotation.z += sp * 0.7 * dt2; m.scale.setScalar(Math.max(0.01, 1 - u * u)); };
    }
  }
  function updateFx(dt) {
    for (let i = fxList.length - 1; i >= 0; i--) {
      const f = fxList[i]; f.t += dt; const u = Math.min(1, f.t / f.life);
      if (f.update) f.update(f.mesh, u, dt, f);
      if (u >= 1) { scene.remove(f.mesh); fxList.splice(i, 1); }
    }
  }

  // ----- полосы скорости: тонкие штрихи вдоль движения, растут с разгоном -----
  const streaks = []; const streakMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false });
  for (let i = 0; i < 44; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 1), streakMat); m.userData.noOutline = true;
    m.userData.dx = (Math.random() < 0.5 ? -1 : 1) * rnd(2.8, 11); m.userData.y = rnd(0.4, 8.5); m.position.z = -rnd(0, 80);
    scene.add(m); streaks.push(m);
  }

  const props = [];
  for (let i = 0; i < 70; i++) {
    const g = new THREE.Group(); const roll = Math.random();
    if (roll < 0.35) {
      const s = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.12, 5), mat(Math.random() < 0.5 ? 0xff7a59 : 0xffb347)); g.add(s);
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 0.16, 5), mat(0xffe08a)); c.position.y = 0.04; g.add(c);
    } else if (roll < 0.7) {
      const s = new THREE.Mesh(sph(0.4, 8, 6), mat(0xfff0e0)); s.scale.set(1.2, 0.38, 1); g.add(s);
    } else {
      const s = new THREE.Mesh(new THREE.DodecahedronGeometry(rnd(0.25, 0.45)), mat(0xa7b3bd)); s.scale.y = 0.55; g.add(s);
    }
    outline(g, 0.1);
    const side = Math.random() < 0.55 ? (Math.random() < 0.5 ? -1 : 1) * rnd(1, 6) : (Math.random() < 0.5 ? -1 : 1) * rnd(6, 14);
    g.position.set(side, 0.1, -rnd(0, 140)); g.rotation.y = Math.random() * 6;
    scene.add(g); props.push(g);
  }

  const bg = [];
  function setupBg(fish, z0) {
    fish.scale.multiplyScalar(rnd(0.7, 1.3));
    const dir = Math.random() < 0.75 ? 1 : -1;
    Object.assign(fish.userData, { dir, v: rnd(3, 9), ox: (Math.random() < 0.5 ? -1 : 1) * rnd(10, 26), y: rnd(1.2, 8) });
    fish.rotation.y = dir > 0 ? 0 : Math.PI;
    fish.position.set(fish.userData.ox, fish.userData.y, z0);
  }
  for (let i = 0; i < 22; i++) { const fish = makeBgFish(0); setupBg(fish, -rnd(0, 140)); scene.add(fish); bg.push(fish); }

  const NB = 240; const bpos = new Float32Array(NB * 3);
  for (let i = 0; i < NB; i++) { bpos[i * 3] = rnd(-16, 16); bpos[i * 3 + 1] = rnd(0, 9); bpos[i * 3 + 2] = -rnd(0, 130); }
  const bgeo = new THREE.BufferGeometry(); bgeo.setAttribute('position', new THREE.BufferAttribute(bpos, 3));
  const dot = dotTexture();
  const bubbles = new THREE.Points(bgeo, new THREE.PointsMaterial({ map: dot, alphaTest: 0.4, size: 0.34, transparent: true, opacity: 0.85, depthWrite: false })); bubbles.frustumCulled = false; scene.add(bubbles);
  bgeo.setDrawRange(0, Math.min(NB, K['fx.bubbles']));
  const NP = 160; const ppos = new Float32Array(NP * 3), pvel = new Float32Array(NP * 3), plife = new Float32Array(NP);
  const pgeo = new THREE.BufferGeometry(); pgeo.setAttribute('position', new THREE.BufferAttribute(ppos, 3));
  const puffs = new THREE.Points(pgeo, new THREE.PointsMaterial({ map: dot, alphaTest: 0.4, size: 0.36, transparent: true, opacity: 0.95, depthWrite: false })); puffs.frustumCulled = false; scene.add(puffs);
  let pcur = 0;
  function burst(x, y, z, n, speed) {
    for (let i = 0; i < n; i++) {
      const k = pcur++ % NP;
      ppos[k * 3] = x; ppos[k * 3 + 1] = y; ppos[k * 3 + 2] = z;
      pvel[k * 3] = rnd(-1, 1) * speed; pvel[k * 3 + 1] = rnd(-0.3, 1.2) * speed; pvel[k * 3 + 2] = rnd(-1, 1) * speed; plife[k] = rnd(0.5, 1.0);
    }
  }
  for (let k = 0; k < NP; k++) ppos[k * 3 + 1] = -50;

  const words = [];
  function word(text, x, y, z, color = '#ffe14a', size = 1.6, life = 0.9) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: wordTexture(text, color), transparent: true, depthTest: false, fog: false }));
    sp.scale.set(size * 2.67, size, 1); sp.position.set(x, y, z); sp.renderOrder = 10; scene.add(sp);
    words.push({ sp, age: 0, life, vy: 1.4, sx: sp.scale.x, sy: sp.scale.y });
  }

  const player = makeHero(); player.scale.setScalar(1.6); scene.add(player);
  const shark = makeShark(); const SHARK_S = 0.85; shark.scale.setScalar(SHARK_S); scene.add(shark);

  // раковина вступления
  const clam = new THREE.Group(); clam.position.set(1.8, 0, 2.8);
  const shellLow = new THREE.Mesh(sph(1.0, 14, 8), mat(0xc78bff)); shellLow.scale.set(1.2, 0.45, 1.0); shellLow.position.y = 0.35; clam.add(shellLow);
  const lid = new THREE.Group(); lid.position.set(0, 0.55, 0.9);
  const shellTop = new THREE.Mesh(sph(1.0, 14, 8), mat(0xe0b0ff)); shellTop.scale.set(1.2, 0.4, 1.0); shellTop.position.set(0, 0.0, -0.9); lid.add(shellTop); clam.add(lid);
  outline(clam);
  const clamPearl = new THREE.Mesh(sph(0.34, 14, 10), mat(0xfff7ff, { emissive: 0x6a5a78 })); clamPearl.position.set(0, 0.95, 0); outline(clamPearl); clam.add(clamPearl);
  scene.add(clam);
  const flyPearl = new THREE.Mesh(sph(0.34, 14, 10), mat(0xfff7ff, { emissive: 0x6a5a78 })); outline(flyPearl); flyPearl.visible = false; scene.add(flyPearl);
  const sweat = [];
  for (let i = 0; i < 3; i++) { const d = new THREE.Mesh(sph(0.12, 8, 6), new THREE.MeshBasicMaterial({ color: 0x9be8ff })); d.visible = false; scene.add(d); sweat.push(d); }

  const obsMesh = new Map(), foodMesh = new Map();
  const flash = document.getElementById('flash');
  let lastPzW = 0;
  let lastEatWord = -9, shake = 0, camX = 0, wagT = 0, punch = 0, lastGround = true, squash = 0, ev = {};

  function resize() {
    const w = canvas.clientWidth || window.innerWidth, h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h;
    const hfov = lerp(60, 78, clamp((camera.aspect - 0.6) / 0.7, 0, 1)) * Math.PI / 180;   // в портрете уже, иначе всё впереди мелкое
    camera.baseFov = Math.max(62, (2 * Math.atan(Math.tan(hfov / 2) / camera.aspect)) * 180 / Math.PI);
    camera.fov = camera.baseFov; camera.updateProjectionMatrix();
  }
  resize();

  let toneKey = STYLE.toon;
  function setStyle(part) {
    Object.assign(STYLE, part);
    if (part.waterTop || part.waterMid || part.waterDeep || part.fog) { skyTex.image = skyCanvas(STYLE.waterTop, STYLE.waterMid, STYLE.waterDeep); skyTex.needsUpdate = true; }
    if (part.hero) heroMat.color.set(STYLE.hero);
    if (part.shark) paintShark(shark.userData.bodyGeo, STYLE.shark);
    if (part.ink) inkMat.color.set(STYLE.ink);
    if (part.sand) floor.material.color.set(STYLE.sand);
    if (part.light !== undefined) { hemi.intensity = 1.25 * STYLE.light; sun.intensity = 1.3 * STYLE.light; }
    if (part.fogNear !== undefined || part.fogFar !== undefined) { scene.fog.near = STYLE.fogNear; scene.fog.far = STYLE.fogFar; }
    if (part.toon && part.toon !== toneKey) {
      toneKey = part.toon; grad = toonGradient(toneKey);
      for (const m of [...Object.values(mats), ...own]) { m.gradientMap = grad; m.needsUpdate = true; }
    }
  }

  const words3 = (k) => K[k].split('|').filter(Boolean);
  const pickW = (k) => { const a = words3(k); return a[(Math.random() * a.length) | 0] || ''; };
  function handleEvents(sim) {
    const s = sim.state;
    for (const e of s.events) {
      if (e.type === 'hit') {
        const boom = e.kind === 'mine';
        burst(s.x, s.y, s.pz, boom ? 60 : 30, boom ? 8 : 5); shake = boom ? 1.4 : 0.7; punch = boom ? 1.6 : 1;
        if (boom) { const mo = s.obstacles.find((q) => q.id === e.id); explode(mo ? mo.x : s.x, 2.1, mo ? mo.z : s.pz - 1); }
        word(boom ? K['txt.mineWord'] : pickW('txt.hitWords'), s.x, s.y + 2.2, s.pz - 1, boom ? '#ffb02e' : '#ff6b6b', boom ? 1.9 : 1.5);
        flash.classList.toggle('boom', boom); flash.classList.remove('on'); void flash.offsetWidth; flash.classList.add('on');
      } else if (e.type === 'eat') {
        burst(s.x, s.y, s.pz - 0.5, 3, 2.2);
        if (s.t - lastEatWord > 1.0) { lastEatWord = s.t; word(pickW('txt.eatWords'), s.x, s.y + 1.7, s.pz - 1, '#ffe14a', 1.0, 0.6); }
      } else if (e.type === 'heal') {
        burst(s.x, s.y + 0.5, s.pz, 24, 3); word(K['txt.heal'], s.x, s.y + 2.4, s.pz - 1, '#6ff0a6', 1.4, 1.1);
      } else if (e.type === 'jump') { burst(s.x, s.y - 0.4, s.pz, 4, 1.6); squash = -1; if (Math.random() < 0.5) word(pickW('txt.jump'), s.x, s.y + 1.6, s.pz - 1, '#9bf0ff', 1.0, 0.6); }
      else if (e.type === 'dive') { word(pickW('txt.dive'), s.x, s.y + 1.6, s.pz - 1, '#9bf0ff', 1.0, 0.55); }
      else if (e.type === 'over') { burst(s.x, s.y, s.pz, 50, 7); shake = 1; }
    }
    s.events.length = 0;
  }

  // ----- режиссура вступления -----
  function introState(t, asp) {
    const o = {};
    const A = ease(t / 2.3);
    let fx = 1.8, fy = 1.35 + Math.sin(t * 4) * 0.08, fz = lerp(-12, 1.4, A), rotY = Math.PI, rotX = 0, rotZ = 0;
    let sqx = 1, sqy = 1, look = 0, pup = 1;
    if (t < 2.3) { rotX = Math.sin(t * 8) * 0.07; look = Math.sin(t * 2.6); rotY = Math.PI + Math.sin(t * 2.6) * 0.18 * seg(t, 1.0, 2.3); }
    if (t >= 2.3) { fz = 1.4; fy = 1.1; look = 0.8; }
    if (t >= 2.3 && t < 2.6) { const u = seg(t, 2.3, 2.6); sqy = 1 - 0.22 * u; sqx = 1 + 0.18 * u; fy = 1.1 - 0.15 * u; }
    if (t >= 2.6 && t < 3.1) { const u = seg(t, 2.6, 3.1); fy = 0.95 + Math.sin(u * Math.PI) * 1.1; sqy = 1 + 0.25 * Math.sin(u * Math.PI); sqx = 1 - 0.1 * Math.sin(u * Math.PI); }
    if (t >= 3.1 && t < 3.5) { fy = 1.0 + Math.sin(t * 22) * 0.05; rotZ = Math.sin(t * 20) * 0.1; look = -0.6; }
    if (t >= 3.8 && t < 4.6) { pup = 0.4; rotZ = Math.sin(t * 40) * 0.16; fy = 1.0 + Math.sin(t * 38) * 0.06; look = 0; }
    if (t >= 3.6 && t < 4.5) rotY = Math.PI * (1 - ease(seg(t, 4.3, 4.5)));
    if (t >= 4.5) rotY = 0;
    if (t >= 4.5) { const u = ease(seg(t, 4.5, 5.6)); fx = lerp(1.8, 0, u); fy = lerp(1.0, BASE_Y, u); fz = lerp(1.4, 0, u); sqy = 1 - 0.2 * Math.sin(Math.min(1, u * 2) * Math.PI); sqx = 1 + 0.15 * Math.sin(Math.min(1, u * 2) * Math.PI); }
    o.fish = { x: fx, y: fy, z: fz, rotY, rotX, rotZ, sqx, sqy, look, pup };
    o.pearlP = ease(seg(t, 2.65, 3.2));
    o.lidAng = t < 2.9 ? 0.9 : t < 3.05 ? lerp(0.9, -0.05, seg(t, 2.9, 3.05)) : t < 3.15 ? lerp(-0.05, 0.1, seg(t, 3.05, 3.15)) : 0.0;
    o.snore = t < 3.3 ? (Math.sin(t * 2.2) * 0.5 + 0.5) * 0.9 : 0;
    o.eyeL = t > 3.45; o.eyeR = t > 3.75;
    o.sharkY = lerp(1.15, 1.8, ease(seg(t, 3.7, 4.3))) + (t > 3.7 && t < 4.1 ? Math.sin((t - 3.7) * 30) * 0.08 : 0);
    o.sharkPitch = t > 3.7 ? -0.18 * Math.sin(seg(t, 3.7, 4.6) * Math.PI) : 0;
    o.jaw = t < 3.8 ? 0 : t < 4.55 ? ease(seg(t, 3.8, 4.1)) : t < 4.75 ? lerp(1, 0, seg(t, 4.55, 4.75)) : lerp(0, 0.2, seg(t, 4.75, 5.3));
    o.sharkLunge = t > 4.5 ? Math.sin(seg(t, 4.5, 5.2) * Math.PI) * 1.4 : 0;
    const back = Math.max(0, 1.1 - asp) * 9;
    const push = Math.min(1.5, t * 0.25);
    o.cam = [-(9.5 - push + back), 3.0 + back * 0.12, 3.0];
    o.look = [1.2, 1.3, 3.0];
    return o;
  }

  function render(sim, dt, introT = -1) {
    const s = sim.state; const intro = introT >= 0;
    handleEvents(sim);
    wagT += dt * (6 + s.speed * 0.35);
    const pz = s.pz;
    const asp = camera.aspect;
    const I = intro ? introState(introT, asp) : null;
    const k = intro ? ease((introT - 4.3) / 2.6) : 1;
    const over = s.over ? s.overT : -1;
    const hits = s.hitTimes ? s.hitTimes.length : 0;

    // ----- рыба -----
    let px = s.x, py = s.y, pzz = pz, rotY = 0, rotX = 0, rotZ = 0, sqx = 1, sqy = 1, look = 0, pup = 1;
    if (intro) { ({ x: px, y: py, z: pzz, rotY, rotX, rotZ, sqx, sqy, look, pup } = I.fish); }
    else {
      rotY = -(LANES[s.lane] - s.x) * 0.12;
      rotX = clamp(s.vy * 0.04, -0.5, 0.5) + (s.dive > 0 ? 0.25 : 0);
      rotZ = (LANES[s.lane] - s.x) * 0.08;
    }
    const grounded = s.y <= BASE_Y + 0.02 && s.vy === 0;
    if (!intro && grounded && !lastGround) squash = 1;
    lastGround = grounded; squash *= Math.pow(0.0025, dt);
    const stretch = !intro ? clamp(Math.abs(s.vy) * 0.018, 0, 0.25) : 0;
    const sq = squash * 0.22;
    if (!intro) { sqx = 1 + sq - stretch * 0.5; sqy = 1 - sq + stretch; }
    // поимка: рыбу затягивает в пасть, она отчаянно дёргается
    let fishVisible = true, fishShrink = 1;
    const jawZ = shark.position.z - 3.5 * SHARK_S;
    if (over >= 0) {
      const u = seg(over, 0.35, 0.62);
      px = lerp(px, shark.position.x, u); py = lerp(py, shark.position.y - 0.5, u); pzz = lerp(pzz, jawZ, u); fishShrink = 1 - 0.55 * u;
      rotZ += Math.sin(over * 30) * 0.5 * u; rotY += u * 2.5; fishVisible = over < 0.64;
    }
    const inv = !intro && s.inv > 0 && Math.floor(s.inv * 16) % 2 === 0 && over < 0;
    player.visible = fishVisible && !inv;
    player.position.set(px, py, pzz);
    player.rotation.set(rotX, rotY, rotZ);
    const base = 1.6 * fishShrink;
    player.scale.set(base * sqx, base * sqy, base * (1 + (1 - sqy) * 0.2));
    player.userData.tail.rotation.y = Math.sin(wagT * (intro && introT > 4.5 ? 2.2 : 1)) * 0.6;
    player.userData.fins.forEach((f, i) => { f.rotation.z = Math.sin(wagT * 1.3 + i * 3) * 0.5; });
    const danger = !intro ? clamp(hits / 3, 0, 1) : 0;
    const lookX = intro ? look : clamp((LANES[s.lane] - s.x) * 0.4, -1, 1), lookY = intro ? 0 : clamp(s.vy * 0.05, -1, 1);
    const pScale = intro ? pup : 1 - danger * 0.35;
    for (const p of player.userData.pupils) { p.mesh.position.set(p.bx + lookX * p.reach, p.by + lookY * p.reach, p.bz); p.mesh.scale.setScalar(pScale); }
    player.userData.pearl.visible = intro ? I.pearlP >= 1 : (over < 0 || over < 0.62);
    player.userData.pearl.rotation.y += dt * 1.5;

    // ----- акула -----
    const lunge = over >= 0 ? ease(over / 0.5) : 0;
    const gameNose = pz + 1.6 + (s.gap / GAP_MAX) * 3.4 - lunge * 4.6;
    let sy = 1.8 + lunge * (s.y - 1.8) * 0.4, pitch = 0;
    const snap = hits >= 2 ? 6 : 3;
    let jaw = clamp(0.2 + 0.3 * Math.max(0, Math.sin(s.t * snap)) * (hits >= 2 ? 1.6 : 0.7), 0, 1);
    let sz = gameNose + 4.9 * SHARK_S + Math.max(0, 1 - asp) * 4.8 * (1 - lunge);
    if (over >= 0) {
      jaw = over < 0.4 ? lerp(jaw, 1, ease(over / 0.35)) : over < 0.64 ? lerp(1, 0, ease(seg(over, 0.4, 0.64))) : 0.14 + 0.16 * Math.sin(over * 15);
      pitch = over > 0.64 && over < 2.6 ? Math.sin(over * 15) * 0.05 : 0;
    }
    if (intro) { sy = lerp(I.sharkY, sy, k); jaw = lerp(I.jaw, jaw, k); pitch = lerp(I.sharkPitch, pitch, k); sz -= (1 - k) * I.sharkLunge; }
    shark.position.set(shark.position.x + ((intro ? 0 : px) - shark.position.x) * Math.min(1, dt * 3), sy, sz);
    shark.rotation.x = pitch;
    shark.userData.jaw.rotation.x = -jaw * 0.9;
    shark.userData.tail.rotation.y = Math.sin(wagT * 0.7) * 0.4;
    const asleep = intro && !I.eyeL;
    const breath = asleep ? 1 + Math.sin(introT * 2.2) * 0.025 : 1;
    shark.scale.set(SHARK_S, SHARK_S * breath, SHARK_S);
    shark.userData.lids[0].visible = intro && !I.eyeL; shark.userData.lids[1].visible = intro && !I.eyeR;
    shark.userData.pupils.forEach((p, i) => { p.mesh.visible = !shark.userData.lids[i].visible; });   // под закрытым веком зрачок не торчит
    const bub = shark.userData.bub; const sn = intro ? I.snore : 0;
    bub.scale.setScalar(Math.max(0.001, sn * 1.6)); bub.visible = sn > 0.02;
    if (intro && introT > 3.28 && !ev.pop) { ev.pop = true; burst(shark.position.x, 1.5, shark.position.z - 4.4 * SHARK_S, 14, 2.5); word('Пуф!', shark.position.x, 3.4, shark.position.z - 4.4 * SHARK_S, '#d8fbff', 1.1, 0.8); }
    for (const p of shark.userData.pupils) {
      const dx = clamp((px - shark.position.x) * 0.12, -1, 1);
      const cross = over >= 0.64 ? 1 : 0;
      p.mesh.position.set(p.bx + dx * p.reach - Math.sign(p.bx) * cross * p.reach * 1.2, p.by, p.bz);
      p.mesh.scale.setScalar(intro && introT > 3.7 && introT < 4.5 ? 0.45 : 1);
    }

    // ----- раковина, жемчужина, пот -----
    clam.visible = intro;
    let pearlFly = false;
    if (intro) {
      lid.rotation.x = -I.lidAng;
      clamPearl.visible = I.pearlP <= 0;
      pearlFly = I.pearlP > 0 && I.pearlP < 1;
      if (pearlFly) {
        const bx = px, by = py + 0.8 * 1.6, bz = pzz + 0.3 * 1.6, p = I.pearlP;
        flyPearl.position.set(lerp(1.8, bx, p), lerp(0.95, by, p) + Math.sin(Math.PI * p) * 1.5, lerp(2.8, bz, p));
      }
      if (introT < 3.1 && Math.floor(introT) !== ev.z) { ev.z = Math.floor(introT); word('Z-з-з', shark.position.x - 0.2, 3.6, shark.position.z - 3.8, '#ffffff', 1.0, 0.9); }
      if (introT > 2.4 && !ev.grab) { ev.grab = true; word('Хвать!', px, py + 2.2, pzz, '#ffe14a', 1.2, 0.9); }
      if (introT > 3.7 && !ev.bang) { ev.bang = true; word('!', shark.position.x, 4.9, shark.position.z - 3.5, '#ff6b6b', 1.8, 1.1); shake = 0.6; burst(shark.position.x, 2.5, shark.position.z - 3.5, 20, 4); }
      if (introT > 4.0 && !ev.roar) { ev.roar = true; word('Гр-р-р!', shark.position.x, 4.0, shark.position.z - 3.9, '#ff9b9b', 1.5, 0.9); }
      if (introT > 4.62 && !ev.snap) { ev.snap = true; word('Щёлк!', shark.position.x, 3.2, shark.position.z - 4.4, '#ffffff', 1.3, 0.7); burst(px, py, pzz, 18, 3); }
      if (introT > 4.5 && !ev.dash) { ev.dash = true; burst(1.8, 1.0, 1.4, 22, 3.5); shake = 0.5; }
    } else if (over < 0) {
      ev = {};
    }
    sweat.forEach((d, i) => {
      const on = intro && introT > 3.8 && introT < 4.5;
      d.visible = on;
      if (on) { const a = introT * 6 + i * 2.1; d.position.set(px + Math.cos(a) * 0.8, py + 0.9 + ((a * 0.4) % 1) * 0.6 - (i * 0.1), pzz + Math.sin(a) * 0.5); }
    });
    if (over >= 1.2) {
      pearlFly = true; const p = seg(over, 1.2, 2.1);
      flyPearl.position.set(shark.position.x + lerp(0, 1.0, p), lerp(shark.position.y - 0.5, 0.45, p) + Math.sin(Math.PI * Math.min(1, p * 1.2)) * 2.2, lerp(jawZ, jawZ - 2.4, p));
      if (!ev.spit) { ev.spit = true; word('Ик!', shark.position.x, 4.4, jawZ, '#ffe14a', 1.4, 1.0); burst(shark.position.x, 2, jawZ, 20, 3); }
    }
    if (over >= 0.62 && !ev.chomp) { ev.chomp = true; word('Чавк!', shark.position.x, 3.6, jawZ, '#ff6b6b', 1.7, 1.2); burst(shark.position.x, 1.8, jawZ, 36, 5); shake = 0.8; }
    flyPearl.visible = pearlFly;

    // ----- препятствия и червячки -----
    const seen = new Set();
    for (const o of s.obstacles) {
      seen.add(o.id);
      let m = obsMesh.get(o.id);
      if (!m) { m = makeObstacle(o.kind, o.id); m.position.set(o.x, 0, o.z); scene.add(m); obsMesh.set(o.id, m); }
      m.visible = !intro;
      m.position.x = o.x; m.position.z = o.z;
      const noseZ = shark.position.z - 4.9 * SHARK_S;
      if (m.userData.toss === undefined && o.z > noseZ && o.z > pz && !o.hit && Math.abs(o.x - shark.position.x) < 3.4) m.userData.toss = 0;
      if (m.userData.toss !== undefined) {
        const u = (m.userData.toss += dt) / 0.7, side = o.x >= shark.position.x ? 1 : -1;
        m.position.x = o.x + side * u * 9; m.position.y = u * 8 - u * u * 6; m.rotation.z = -side * u * 7; m.scale.setScalar(Math.max(0.001, 1 - u * 0.6));
        if (u >= 1) m.visible = false;
      } else if (o.hit && o.kind === 'mine') { m.visible = false; }
      else if (o.hit) { m.userData.hitT = (m.userData.hitT || 0) + dt; const a = m.userData.hitT; m.scale.setScalar(Math.max(0.001, 1 - a * 3)); m.rotation.z = a * 6; }
      else if (o.kind === 'jelly') m.position.y = Math.sin(s.t * 2 + o.id) * 0.08;
      else if (o.kind === 'mine') { m.userData.ball.position.y = 1.95 + Math.sin(s.t * 2.2 + o.ph) * 0.12; m.userData.ball.rotation.z = Math.sin(s.t * 1.4 + o.ph) * 0.1; }
      else if (o.kind === 'swinger') { m.position.y = Math.sin(s.t * 2 + o.id) * 0.08; m.rotation.z = Math.cos(s.t * 1.6 + o.ph) * 0.12; }
      else if (o.kind === 'crab') { m.rotation.y = 0; m.userData.legs.forEach((l, i) => { l.rotation.z = Math.sin(s.t * 14 + i * 1.3) * 0.35; }); m.position.y = Math.abs(Math.sin(s.t * 7 + o.ph)) * 0.12; }
      else if (o.kind === 'anemone') {
        const k2 = 0.22 + 0.78 * o.open; m.scale.set(1, k2, 1);
        if (o.warn) m.rotation.z = Math.sin(s.t * 50) * 0.06; else m.rotation.z = 0;
        m.userData.face.visible = o.open > 0.5;
      }
      if (m.userData.pupils) for (const p of m.userData.pupils) {
        const dx = clamp((s.x - LANES[o.lane]) * 0.2, -1, 1);
        p.mesh.position.set(p.bx + dx * p.reach, p.by, p.bz);
      }
    }
    for (const [id, m] of obsMesh) if (!seen.has(id)) { scene.remove(m); obsMesh.delete(id); }
    const seenF = new Set();
    for (const f of s.food) {
      seenF.add(f.id);
      let m = foodMesh.get(f.id);
      if (!m) { m = makeWorm(); m.scale.setScalar(1.15); m.position.set(LANES[f.lane], f.y, f.z); scene.add(m); foodMesh.set(f.id, m); }
      m.visible = !intro;
      const nz = shark.position.z - 4.9 * SHARK_S, sh = f.z > nz && Math.abs(LANES[f.lane] - shark.position.x) < 3.4 ? clamp(1 - (f.z - nz) / 2, 0.001, 1) : 1;
      m.scale.setScalar(1.15 * sh);
      wriggleWorm(m, s.t, f.id);
    }
    for (const [id, m] of foodMesh) if (!seenF.has(id)) { scene.remove(m); foodMesh.delete(id); }

    // ----- мир -----
    // новый забег начинается с pz = 0, а декор остался там, где закончился прошлый: сдвигаем всё на ту же величину
    if (Math.abs(pz - lastPzW) > 40) {
      const d = pz - lastPzW;
      for (const g of decor) g.position.z += d;
      for (const g of props) g.position.z += d;
      for (const f of bg) f.position.z += d;
      for (const m of streaks) m.position.z += d;
      for (let i = 0; i < NB; i++) bpos[i * 3 + 2] += d;
    }
    lastPzW = pz;
    sky.position.set(0, 0, pz);
    floor.position.set(0, 0, pz - 60);
    sand.offset.y = -floor.position.z / SAND_TILE;        // песок стоит на месте, мимо едет рыба
    surface.position.set(0, 9.6, pz);
    rays.forEach((r) => {
      const d = r.userData; r.position.set(d.ox + Math.sin(s.t * 0.3 + d.ph) * 2, 6, pz + d.oz);
      r.material.opacity = 0.06 + 0.05 * Math.sin(s.t + d.ph);
      if (r.position.z > pz + 15) d.oz -= 130; if (r.position.z < pz - 120) d.oz += 130;
    });
    const zoneNow = zoneAt(s.dist);
    for (let di = 0; di < decor.length; di++) {
      const g = decor[di];
      if (g.position.z > pz + 14) {
        g.position.z -= 150 + Math.random() * 10;
        if (g.userData.zone !== zoneNow) { scene.remove(g); const n = makeDecor(zoneNow); placeDecor(n); n.position.z = g.position.z; scene.add(n); decor[di] = n; }
      }
      if (g.userData.sway) g.rotation.z = Math.sin(s.t * 1.5 + g.position.x) * 0.06;
      g.visible = !(intro && g.position.x < -4) && !(over >= 0 && g.position.distanceTo(camera.position) < 9);   // в сцене поимки ничего не лезет в объектив
    }
    for (const g of props) { if (g.position.z > pz + 14) g.position.z -= 150 + Math.random() * 10; g.visible = !intro || g.position.x > -4; }
    for (let bi = 0; bi < bg.length; bi++) {
      let f = bg[bi]; const u = f.userData; f.position.z += (u.dir > 0 ? -u.v : u.v) * dt;
      f.position.y = u.y + Math.sin(s.t * 1.3 + u.ox) * 0.3; f.userData.tail.rotation.y = Math.sin(wagT * 0.9 + u.ox) * 0.5;
      if (f.position.z > pz + 14) {
        if (u.zone !== zoneNow) { scene.remove(f); const n = makeBgFish(zoneNow); setupBg(n, pz - 130 - Math.random() * 20); scene.add(n); bg[bi] = n; continue; }
        f.position.z = pz - 130 - Math.random() * 20; u.ox = (Math.random() < 0.5 ? -1 : 1) * rnd(10, 26);
      }
      if (f.position.z < pz - 150) f.position.z = pz + 10;
      f.position.x = u.ox; f.visible = !(intro && u.ox < -4) && !(over >= 0 && f.position.distanceTo(camera.position) < 9);
    }
    for (let i = 0; i < NB; i++) {
      if (i === 0) bgeo.setDrawRange(0, Math.min(NB, K['fx.bubbles']));
      bpos[i * 3 + 1] += dt * (0.7 + (i % 5) * 0.15); if (bpos[i * 3 + 1] > 9.3) bpos[i * 3 + 1] = 0.1;
      if (bpos[i * 3 + 2] > pz + 14) { bpos[i * 3 + 2] = pz - 130; bpos[i * 3] = s.x + rnd(-16, 16); }
    }
    bgeo.attributes.position.needsUpdate = true;
    for (let q = 0; q < NP; q++) {
      if (plife[q] > 0) { plife[q] -= dt; ppos[q * 3] += pvel[q * 3] * dt; ppos[q * 3 + 1] += pvel[q * 3 + 1] * dt; ppos[q * 3 + 2] += pvel[q * 3 + 2] * dt; }
      else ppos[q * 3 + 1] = -50;
    }
    pgeo.attributes.position.needsUpdate = true;
    for (let i = words.length - 1; i >= 0; i--) {
      const w = words[i]; w.age += dt; const u = w.age / w.life;
      w.sp.position.y += w.vy * dt; w.sp.material.opacity = 1 - clamp((u - 0.6) / 0.4, 0, 1);
      const pop = u < 0.15 ? ease(u / 0.15) * 1.2 : 1.2 - 0.2 * ease((u - 0.15) / 0.2);
      w.sp.scale.set(w.sx * pop, w.sy * pop, 1);
      if (u >= 1) { scene.remove(w.sp); w.sp.material.dispose(); words.splice(i, 1); }
    }

    // ----- цвет воды и песка по зонам: плавный переход в начале каждой зоны -----
    const ZT = [{ t: [1, 1, 1], f: 1, sand: [1, 1, 1] }, { t: [0.9, 1.0, 0.88], f: 0.95, sand: [1, 0.95, 0.88] }, { t: [0.7, 0.82, 0.72], f: 0.75, sand: [0.82, 0.86, 0.8] },
      { t: [0.34, 0.48, 0.88], f: 0.55, sand: [0.6, 0.66, 0.88] }, { t: [0.28, 0.2, 0.6], f: 0.38, sand: [0.5, 0.42, 0.66] }];
    const bounds = [0, K['biome.d1'], K['biome.d2'], K['biome.d3'], K['biome.d4']];
    const zi = zoneAt(s.dist), prev = ZT[Math.max(0, zi - 1)], cur = ZT[zi], kk = zi === 0 ? 1 : ease((s.dist - bounds[zi]) / 120);
    const mix = (k) => [lerp(prev[k][0], cur[k][0], kk), lerp(prev[k][1], cur[k][1], kk), lerp(prev[k][2], cur[k][2], kk)];
    const tint = mix('t'), sandT = mix('sand'), fogK = lerp(prev.f, cur.f, kk);
    sky.material.color.setRGB(tint[0] * fogK, tint[1] * fogK, tint[2] * fogK);
    surface.material.color.setRGB(0.62 * tint[0], 0.94 * tint[1], 1.0 * tint[2]); surface.material.opacity = 0.4 * (0.5 + 0.5 * fogK);
    hemi.intensity = 1.25 * STYLE.light * (0.55 + 0.45 * fogK); sun.intensity = 1.3 * STYLE.light * (0.4 + 0.6 * fogK);
    floor.material.color.set(STYLE.sand).multiply(new THREE.Color(sandT[0], sandT[1], sandT[2]));
    const fc = new THREE.Color(STYLE.fog); scene.fog.color.setRGB(fc.r * tint[0] * fogK, fc.g * tint[1] * fogK, fc.b * tint[2] * fogK);

    // ----- камера -----
    camX += (s.x * 0.55 - camX) * Math.min(1, dt * 6);
    shake = Math.max(0, shake - dt * 2.2); punch = Math.max(0, punch - dt * 3);
    const sx = (Math.random() - 0.5) * shake * 0.5, sy2 = (Math.random() - 0.5) * shake * 0.4;
    let cam = [camX + sx, 6.8 + sy2, pz + 10.5], look2 = [camX * 0.8, 1.4, pz - 9];
    if (over >= 0) {
      const e = ease(over / 0.5); const orbit = Math.sin(over * 0.9) * 1.6;
      cam = [lerp(cam[0], s.x + 4.2 + orbit, e), lerp(cam[1], 3.2, e), lerp(cam[2], pz - 9, e)];
      look2 = [lerp(look2[0], shark.position.x, e), lerp(look2[1], 1.9, e), lerp(look2[2], jawZ + 0.5, e)];
    }
    if (intro) {
      cam = [lerp(I.cam[0], cam[0], k), lerp(I.cam[1], cam[1], k), lerp(I.cam[2], cam[2], k)];
      look2 = [lerp(I.look[0], look2[0], k), lerp(I.look[1], look2[1], k), lerp(I.look[2], look2[2], k)];
      if (shake > 0) cam[0] += sx;
    }
    camera.position.set(cam[0], cam[1], cam[2]); camera.lookAt(look2[0], look2[1], look2[2]);
    const heat = over >= 0 || intro ? 0 : clamp((s.speed - K['diff.speedStart']) / Math.max(1, K['diff.speedExtra']), 0, 1);
    updateFx(dt);
    streakMat.opacity = clamp((heat - 0.12) * 1.1, 0, 0.55);
    for (const m of streaks) {
      const u = m.userData;
      if (m.position.z > pz + 14) { m.position.z = pz - 60 - Math.random() * 30; u.dx = (Math.random() < 0.5 ? -1 : 1) * (2.8 + Math.random() * 8); u.y = 0.4 + Math.random() * 8; }
      m.position.x = s.x + u.dx; m.position.y = u.y; m.scale.z = 1.5 + heat * 14; m.visible = streakMat.opacity > 0.01;
    }
    const targetFov = camera.baseFov - punch * 6 + heat * 7;
    if (Math.abs(camera.fov - targetFov) > 0.01) { camera.fov = targetFov; camera.updateProjectionMatrix(); }
    renderer.render(scene, camera);
  }

  return { render, resize, scene, word, burst, setStyle };
}
