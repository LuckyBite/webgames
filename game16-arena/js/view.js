/* Треш-Арена: графика на three.js. Мультяшный стиль: ступенчатое освещение, чёрная обводка, яркие цвета, куча частиц.
   Вид ничего не считает про игру: ему отдают готовые позиции и события. */
import * as THREE from 'three';
import { M, loadModels, char as mChar, gun as mGun, prop as mProp, propFit, mergeStatic, crate as mCrate } from './models.js';
import { fxTime, Streaks, columnMat, padDiscMat, portalMat, shockMat, boltMesh, beamMesh, flashMesh, PostFX } from './fx.js';

const AR = window.AR;
const TAU = Math.PI * 2;
export const PLAYER_COLORS = [0xff4d6d, 0x3a86ff, 0xffbe0b, 0x8338ec, 0x06d6a0, 0xfb5607, 0xf72585, 0x00b4d8, 0xa7c957, 0xffffff];
const HERO_COL = [0xff9a3c, 0x66e07a, 0xaeb9cc, 0xffd93d, 0x4fd18b];
const MOB_COL = [0x5cf06a, 0x58a8ff, 0xc268ff, 0xff6a4a, 0xe8d23c];
const W_COL = [0xffc93c, 0xff9a3c, 0x6fd0ff, 0x7dfff0, 0x57c8ff, 0xc98cff, 0xcfe0ff, 0xff5a8a, 0xff4fd8, 0x7bff6a];
const PROP_COL = [0xe8453c, 0xf4f4f4, 0x2a2a35, 0xffd93d, 0xff8a2a, 0xb98550, 0x57d86b];

const grad = new THREE.DataTexture(new Uint8Array([70, 150, 215, 255]), 4, 1, THREE.RedFormat);
grad.minFilter = grad.magFilter = THREE.NearestFilter; grad.needsUpdate = true;
const matCache = new Map();
const mat = c => { let m = matCache.get(c); if (!m) { m = new THREE.MeshToonMaterial({ color: c, gradientMap: grad }); matCache.set(c, m); } return m; };
const lineMat = new THREE.MeshBasicMaterial({ color: 0x1a0f2e, side: THREE.BackSide });
const geoBox = new THREE.BoxGeometry(1, 1, 1), geoSph = new THREE.SphereGeometry(1, 20, 14), geoCyl = new THREE.CylinderGeometry(1, 1, 1, 16), geoCone = new THREE.ConeGeometry(1, 1, 14);
const glowMat = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o == null ? 0.5 : o, blending: THREE.AdditiveBlending, depthWrite: false });

/* Меш с обводкой. g — общая геометрия единичного размера, s — размеры по осям. */
function mesh(g, color, sx, sy, sz, line, cast) {
  const m = new THREE.Mesh(g, typeof color === 'number' ? mat(color) : color);
  m.scale.set(sx, sy == null ? sx : sy, sz == null ? sx : sz);
  if (line !== 0) {
    const t = line || 0.05, o = new THREE.Mesh(g, lineMat);
    o.scale.set(1 + 2 * t / Math.max(0.05, Math.abs(m.scale.x)), 1 + 2 * t / Math.max(0.05, Math.abs(m.scale.y)), 1 + 2 * t / Math.max(0.05, Math.abs(m.scale.z)));
    m.add(o);
  }
  m.castShadow = cast !== false;
  return m;
}
/* Надписи как в комиксе: слово на колючей плашке, вылетает из точки попадания */
const WORDS = { kill: ['БАХ!', 'ХРЯСЬ!', 'ШМЯК!', 'БДЫЩ!', 'ОЙ!'], boom: ['БУМ!', 'БА-БАХ!', 'ТЫДЫЩ!'], pad: ['ПРЫГ!'], tp: ['ВЖУХ!'] }, wordTex = new Map();
function wordTexture(txt, fill) {
  const k = txt + fill; let t = wordTex.get(k); if (t) return t;
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d'); g.translate(256, 128); g.rotate(-0.08);
  g.beginPath(); const n = 22; for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * 6.283, r = i % 2 ? 1 : 0.76 + 0.1 * Math.sin(i * 2.7); g.lineTo(Math.cos(a) * 236 * r, Math.sin(a) * 112 * r); } g.closePath();
  g.fillStyle = '#16101f'; g.save(); g.translate(8, 9); g.fill(); g.restore(); g.fillStyle = fill; g.fill(); g.lineWidth = 9; g.strokeStyle = '#16101f'; g.lineJoin = 'round'; g.stroke();
  let fs = 92; g.font = `${fs}px "Dela Gothic One", Impact, sans-serif`; const w = g.measureText(txt).width; if (w > 330) { fs = fs * 330 / w; g.font = `${fs}px "Dela Gothic One", Impact, sans-serif`; }
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 16; g.strokeText(txt, 0, 4); g.fillStyle = '#fff'; g.fillText(txt, 0, 4);
  t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; wordTex.set(k, t); return t;
}
const _q = new THREE.Quaternion(), _ax = new THREE.Vector3(1, 0, 0);
const at = (p, o, x, y, z) => { o.position.set(x, y, z); p.add(o); return o; };

/* Склейка: все мелкие детали одного сустава сливаются в один меш с цветом в вершинах (и одну общую обводку).
   Персонаж из 35 деталей рисуется за 12 вызовов вместо 70, тени считаются втрое быстрее. Детали, которыми управляет анимация, не трогаем. */
const bakeMat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: grad });
function bake(root) {
  const refs = new Set(Object.values(root.userData || {}).filter(o => o && o.isObject3D));
  const M = new THREE.Matrix4(), tc = new THREE.Vector3(), nm = new THREE.Matrix3();
  const push = (geo, mtx, P, N, I, C, col) => {
    const pa = geo.attributes.position, na = geo.attributes.normal, base = P.length / 3; nm.getNormalMatrix(mtx);
    for (let i = 0; i < pa.count; i++) {
      tc.fromBufferAttribute(pa, i).applyMatrix4(mtx); P.push(tc.x, tc.y, tc.z);
      tc.fromBufferAttribute(na, i).applyMatrix3(nm).normalize(); N.push(tc.x, tc.y, tc.z);
      if (C) C.push(col.r, col.g, col.b);
    }
    if (geo.index) { const ix = geo.index; for (let i = 0; i < ix.count; i++) I.push(base + ix.getX(i)); } else for (let i = 0; i < pa.count; i++) I.push(base + i);
  };
  const mk = (P, N, I, C) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); if (C) g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return g; };
  const visit = n => {
    const parts = [];
    for (const c of [...n.children]) {
      const m = c.material;
      if (c.isMesh && c.visible && !refs.has(c) && m && m.isMeshToonMaterial && m.gradientMap === grad && !m.transparent && !m.vertexColors && c.children.every(k => k.isMesh && k.material === lineMat)) parts.push(c);
      else visit(c);
    }
    if (parts.length < 2) return;
    const P = [], N = [], I = [], C = [], OP = [], ON = [], OI = []; let cast = false;
    for (const c of parts) {
      c.updateMatrix(); push(c.geometry, c.matrix, P, N, I, C, c.material.color); cast = cast || c.castShadow;
      for (const k of c.children) { k.updateMatrix(); M.multiplyMatrices(c.matrix, k.matrix); push(k.geometry, M, OP, ON, OI, null, null); }
      n.remove(c);
    }
    const body = new THREE.Mesh(mk(P, N, I, C), bakeMat); body.castShadow = cast; n.add(body);
    if (OI.length) n.add(new THREE.Mesh(mk(OP, ON, OI, null), lineMat));
  };
  visit(root); return root;
}

/* ───────── Частицы ───────── */
class Particles {
  constructor(n, additive) {
    this.n = n; this.i = 0;
    this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 4); this.size = new Float32Array(n);
    this.v = new Float32Array(n * 3); this.life = new Float32Array(n); this.max = new Float32Array(n); this.s0 = new Float32Array(n);
    this.grav = new Float32Array(n); this.drag = new Float32Array(n); this.grow = new Float32Array(n);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('aCol', new THREE.BufferAttribute(this.col, 4)); g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 600 } }, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: 'attribute vec4 aCol; attribute float aSize; uniform float uScale; varying vec4 vC; void main(){ vC=vec4(pow(aCol.rgb, vec3(2.2)), aCol.a); vec4 mv=modelViewMatrix*vec4(position,1.); gl_PointSize=max(0.,aSize*uScale/-mv.z); gl_Position=projectionMatrix*mv; }',
      fragmentShader: additive
        ? 'varying vec4 vC; void main(){ vec2 p=abs(gl_PointCoord-.5)*2.; float d=p.x+p.y; float r=length(p); float a=smoothstep(1.,.15,d)*.75+pow(max(0.,1.-r),3.)*.6; if(a<.01) discard; gl_FragColor=vec4((vC.rgb*1.5+vec3(1.)*pow(max(0.,1.-d),4.))*vC.a*a,1.);\n#include <colorspace_fragment>\n}'
        : 'varying vec4 vC; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=smoothstep(1.,.35,d); if(a<.01) discard; gl_FragColor=vec4(vC.rgb,vC.a*a);\n#include <colorspace_fragment>\n}',
    });
    this.pts = new THREE.Points(g, this.mat); this.pts.frustumCulled = false; this.g = g;
    for (let k = 0; k < n; k++) this.pos[k * 3 + 1] = -9999;
  }
  add(x, y, z, vx, vy, vz, size, life, c, a, grav, drag, grow) {
    const k = this.i = (this.i + 1) % this.n, p = k * 3;
    this.pos[p] = x; this.pos[p + 1] = y; this.pos[p + 2] = z; this.v[p] = vx; this.v[p + 1] = vy; this.v[p + 2] = vz;
    this.col[k * 4] = (c >> 16 & 255) / 255; this.col[k * 4 + 1] = (c >> 8 & 255) / 255; this.col[k * 4 + 2] = (c & 255) / 255; this.col[k * 4 + 3] = a == null ? 1 : a;
    this.size[k] = size; this.s0[k] = size; this.life[k] = this.max[k] = life; this.grav[k] = grav || 0; this.drag[k] = drag || 0; this.grow[k] = grow || 0;
  }
  update(dt) {
    for (let k = 0; k < this.n; k++) {
      if (this.life[k] <= 0) continue;
      this.life[k] -= dt; const p = k * 3;
      if (this.life[k] <= 0) { this.pos[p + 1] = -9999; this.size[k] = 0; continue; }
      const d = Math.max(0, 1 - this.drag[k] * dt);
      this.v[p] *= d; this.v[p + 1] = this.v[p + 1] * d - this.grav[k] * dt; this.v[p + 2] *= d;
      this.pos[p] += this.v[p] * dt; this.pos[p + 1] += this.v[p + 1] * dt; this.pos[p + 2] += this.v[p + 2] * dt;
      const f = this.life[k] / this.max[k];
      this.size[k] = this.s0[k] * (f < 0.3 ? f / 0.3 : 1) * (1 + this.grow[k] * (1 - f));
    }
    this.g.attributes.position.needsUpdate = true; this.g.attributes.aCol.needsUpdate = true; this.g.attributes.aSize.needsUpdate = true;
  }
}

/* ───────── Оружие в руке ───────── */
function gunModel(w) {
  if (M.guns[w]) { const g = new THREE.Group(), m = mGun(w); m.scale.setScalar(1.25); m.rotation.y = Math.PI; m.position.set(0, -0.02, -0.28); g.add(m); return g; }
  const g = new THREE.Group();
  const bar = (c, sx, sy, sz, x, y, z) => at(g, mesh(geoBox, c, sx, sy, sz, 0.03), x, y, z);
  const cyl = (c, r, l, x, y, z, rx) => { const m = at(g, mesh(geoCyl, c, r, l, r, 0.03), x, y, z); m.rotation.x = rx == null ? Math.PI / 2 : rx; return m; };
  if (w === 0) { bar(0x4a4f6a, 0.16, 0.2, 0.5, 0, 0, -0.2); cyl(0xffd93d, 0.07, 0.35, 0, 0.02, -0.55); bar(0xff4d6d, 0.12, 0.14, 0.12, 0, -0.14, 0); }
  else if (w === 1) { const h = at(g, mesh(geoSph, 0xff9a3c, 0.3, 0.27, 0.3, 0.04), 0, 0, -0.35); at(h, mesh(geoCone, 0xff9a3c, 0.14, 0.2, 0.14, 0.05), -0.55, 0.9, 0); at(h, mesh(geoCone, 0xff9a3c, 0.14, 0.2, 0.14, 0.05), 0.55, 0.9, 0); cyl(0xff6fa8, 0.12, 0.2, 0, -0.04, -0.66); at(h, mesh(geoSph, 0x1a0f2e, 0.16, 0.2, 0.1, 0), -0.4, 0.25, -0.9); at(h, mesh(geoSph, 0x1a0f2e, 0.16, 0.2, 0.1, 0), 0.4, 0.25, -0.9); }
  else if (w === 2) { bar(0xffffff, 0.3, 0.1, 0.55, 0, -0.05, -0.3); cyl(0xf0f0f8, 0.2, 0.22, 0, 0.1, -0.35, 0); bar(0xe8e8f0, 0.32, 0.32, 0.12, 0, 0.2, 0.05); cyl(0x6fd0ff, 0.15, 0.04, 0, 0.21, -0.35, 0); }
  else if (w === 3) { bar(0x66e07a, 0.2, 0.22, 0.5, 0, 0, -0.2); cyl(0xb8ffcf, 0.06, 0.5, 0, 0, -0.6); at(g, mesh(geoSph, 0xe6fff0, 0.12, 0.12, 0.12, 0.03), 0, 0.15, -0.1); }
  else if (w === 4) { cyl(0x4aa8ff, 0.12, 0.8, 0, 0, -0.3); cyl(0xb8e6ff, 0.2, 0.12, 0, 0, -0.72); bar(0x2a4a8a, 0.14, 0.2, 0.2, 0, -0.14, 0); }
  else if (w === 5) { bar(0xb06bff, 0.2, 0.2, 0.5, 0, 0, -0.2); const r = at(g, mesh(new THREE.TorusGeometry(1, 0.2, 8, 18), 0xffffff, 0.2, 0.2, 0.2, 0.03), 0, 0, -0.6); }
  else if (w === 6) { bar(0x6fb5ff, 0.14, 0.18, 0.5, 0, 0, -0.2); const f = at(g, mesh(geoSph, 0xb8c8d8, 0.1, 0.12, 0.28, 0.03), 0, 0.12, -0.5); at(g, mesh(geoCone, 0xb8c8d8, 0.1, 0.14, 0.1, 0.03), 0, 0.12, -0.84).rotation.x = -Math.PI / 2; cyl(0x333344, 0.09, 0.4, 0, -0.02, -0.55); }
  else if (w === 7) { const t = at(g, mesh(geoCyl, 0x57d86b, 0.18, 0.9, 0.18, 0.04), 0, 0, -0.3); t.rotation.x = Math.PI / 2; at(g, mesh(geoCyl, 0xff4d6d, 0.19, 0.2, 0.19, 0.03), 0, 0, -0.78).rotation.x = Math.PI / 2; bar(0x333344, 0.12, 0.2, 0.12, 0, -0.16, 0); }
  else if (w === 8) { const b = at(g, mesh(new THREE.IcosahedronGeometry(1, 1), 0xdde6ff, 0.32, 0.32, 0.32, 0.04), 0, 0, -0.35); b.material = new THREE.MeshLambertMaterial({ color: 0xdde6ff, flatShading: true, emissive: 0x333355 }); }
  return bake(g);
}

/* ───────── Персонаж ───────── */
/* Боец из готовой модели: ноги и корпус ведёт клип движения, правая рука всегда держит оружие и наклоняется по прицелу. */
function buildCharM(hero, tint) {
  const root = new THREE.Group(), C = mChar(hero), P = { m: true, C };
  const rig = P.rig = new THREE.Group(); root.add(rig);
  const S = 1.75 / 0.78; C.model.scale.setScalar(S); C.model.rotation.y = Math.PI; rig.add(C.model);
  P.head = C.head; P.arm = C.arm; P.cur = null;
  P.gunMount = new THREE.Group(); if (C.arm) C.arm.add(P.gunMount); P.gunMount.scale.setScalar(1 / S); P.gunMount.rotation.y = Math.PI / 2; P.gunMount.position.set(-0.21, -0.01, 0);
  P.gun = null; P.gunId = -1;
  if (C.act.hold) { C.act.hold.play(); C.act.hold.setEffectiveWeight(1); }
  P.shield = new THREE.Mesh(geoSph, glowMat(0x7fe8ff, 0.22)); P.shield.scale.setScalar(1.35); P.shield.position.y = 1; P.shield.visible = false; root.add(P.shield);
  P.anti = new THREE.Mesh(geoSph, glowMat(0xb06bff, 0.25)); P.anti.scale.setScalar(1.5); P.anti.position.y = 1; P.anti.visible = false; root.add(P.anti);
  P.ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.68, 24), new THREE.MeshBasicMaterial({ color: tint, side: THREE.DoubleSide, depthWrite: false })); P.ring.rotation.x = -Math.PI / 2; root.add(P.ring);
  P.blob = new THREE.Mesh(new THREE.CircleGeometry(0.6, 16), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false })); P.blob.rotation.x = -Math.PI / 2; root.add(P.blob);
  root.userData = P; return root;
}
function buildChar(hero, tint) {
  if (M.ready) return buildCharM(hero, tint);
  const root = new THREE.Group(), P = {}; const body = HERO_COL[hero % 5];
  const rig = P.rig = at(root, new THREE.Group(), 0, 0, 0);
  rig.scale.setScalar(0.92);
  P.torso = at(rig, new THREE.Group(), 0, 0.62, 0);
  at(P.torso, mesh(geoBox, tint, 0.72, 0.72, 0.46, 0.04), 0, 0.36, 0);
  at(P.torso, mesh(geoBox, 0xffffff, 0.3, 0.3, 0.02, 0), 0, 0.4, -0.235).castShadow = false;
  P.hipL = at(rig, new THREE.Group(), -0.18, 0.62, 0); P.hipR = at(rig, new THREE.Group(), 0.18, 0.62, 0);
  const legCol = new THREE.Color(tint).multiplyScalar(0.55).getHex();
  for (const h of [P.hipL, P.hipR]) { at(h, mesh(geoBox, legCol, 0.28, 0.5, 0.3, 0.04), 0, -0.25, 0); at(h, mesh(geoBox, 0xf4f4f4, 0.32, 0.14, 0.42, 0.04), 0, -0.55, -0.05); }
  P.shL = at(rig, new THREE.Group(), -0.48, 1.22, 0); P.shR = at(rig, new THREE.Group(), 0.48, 1.22, 0);
  for (const s of [P.shL, P.shR]) { at(s, mesh(geoBox, body, 0.2, 0.55, 0.22, 0.04), 0, -0.28, 0); at(s, mesh(geoSph, body, 0.15, 0.15, 0.15, 0.04), 0, -0.6, 0); }
  P.gunMount = at(rig, new THREE.Group(), 0.48, 1.22, 0);
  P.head = at(rig, new THREE.Group(), 0, 1.62, 0);
  const hs = hero === 1 ? 1.12 : 1;
  at(P.head, mesh(geoSph, body, 0.43 * hs, 0.4 * hs, 0.42 * hs, 0.045), 0, 0, 0);
  const eye = (x, y, z, r, col) => { at(P.head, mesh(geoSph, 0xffffff, r, r * 1.2, r * 0.5, 0.02), x, y, z); at(P.head, mesh(geoSph, col || 0x1a0f2e, r * 0.55, r * 0.7, r * 0.3, 0), x, y - r * 0.1, z - r * 0.35); };
  if (hero === 0) { // кот
    at(P.head, mesh(geoCone, body, 0.14, 0.26, 0.1, 0.04), -0.26, 0.4, 0); at(P.head, mesh(geoCone, body, 0.14, 0.26, 0.1, 0.04), 0.26, 0.4, 0);
    at(P.head, mesh(geoCone, 0xff9ec0, 0.07, 0.14, 0.05, 0), -0.26, 0.38, -0.07).castShadow = false; at(P.head, mesh(geoCone, 0xff9ec0, 0.07, 0.14, 0.05, 0), 0.26, 0.38, -0.07).castShadow = false;
    eye(-0.15, 0.05, -0.37, 0.1); eye(0.15, 0.05, -0.37, 0.1);
    at(P.head, mesh(geoSph, 0xff6fa8, 0.05, 0.04, 0.04, 0), 0, -0.07, -0.42);
    for (const sx of [-1, 1]) for (const k of [-1, 0, 1]) { const w = at(P.head, mesh(geoBox, 0x1a0f2e, 0.34, 0.015, 0.015, 0), sx * 0.3, -0.1 + k * 0.05, -0.38); w.rotation.z = k * 0.2 * sx; w.castShadow = false; }
    P.tail = at(P.torso, new THREE.Group(), 0, 0.1, 0.25); at(P.tail, mesh(geoCyl, body, 0.07, 0.6, 0.07, 0.03), 0, 0.25, 0.1).rotation.x = -0.5;
  } else if (hero === 1) { // пришелец
    at(P.head, mesh(geoSph, 0x0b0b1a, 0.14, 0.2, 0.08, 0), -0.17, 0.02, -0.38); at(P.head, mesh(geoSph, 0x0b0b1a, 0.14, 0.2, 0.08, 0), 0.17, 0.02, -0.38);
    at(P.head, mesh(geoSph, 0xffffff, 0.04, 0.06, 0.03, 0), -0.14, 0.08, -0.44).castShadow = false; at(P.head, mesh(geoSph, 0xffffff, 0.04, 0.06, 0.03, 0), 0.2, 0.08, -0.44).castShadow = false;
    for (const sx of [-1, 1]) { const a = at(P.head, mesh(geoCyl, body, 0.025, 0.4, 0.025, 0.02), sx * 0.2, 0.5, 0); a.rotation.z = -sx * 0.3; at(P.head, mesh(geoSph, 0xff4fd8, 0.08, 0.08, 0.08, 0.03), sx * 0.29, 0.72, 0); }
  } else if (hero === 2) { // робот-тостер
    P.head.children[0].visible = false; P.head.children[0].castShadow = false;
    at(P.head, mesh(geoBox, body, 0.78, 0.66, 0.66, 0.045), 0, 0, 0);
    at(P.head, mesh(geoBox, 0x1a2a40, 0.6, 0.2, 0.04, 0), 0, 0.06, -0.34); at(P.head, mesh(geoBox, 0x57e0ff, 0.5, 0.08, 0.05, 0), 0, 0.06, -0.345).castShadow = false;
    at(P.head, mesh(geoCyl, 0x666d80, 0.03, 0.3, 0.03, 0.02), 0, 0.46, 0); at(P.head, mesh(geoSph, 0xff4d6d, 0.07, 0.07, 0.07, 0.03), 0, 0.63, 0);
    at(P.head, mesh(geoBox, 0x40485a, 0.5, 0.05, 0.12, 0), 0, 0.34, 0);
    at(P.torso, mesh(geoBox, 0x2c3345, 0.4, 0.06, 0.04, 0), 0, 0.5, -0.24).castShadow = false;
    P.jet = at(P.torso, mesh(geoBox, 0x666d80, 0.5, 0.55, 0.22, 0.04), 0, 0.4, 0.34);
  } else if (hero === 3) { // утка
    eye(-0.15, 0.1, -0.37, 0.09); eye(0.15, 0.1, -0.37, 0.09);
    at(P.head, mesh(geoBox, 0xff8a2a, 0.34, 0.1, 0.3, 0.03), 0, -0.1, -0.5); at(P.head, mesh(geoBox, 0xff8a2a, 0.3, 0.06, 0.24, 0.03), 0, -0.2, -0.47);
    at(P.head, mesh(geoCyl, 0xff4d6d, 0.44, 0.18, 0.44, 0.04), 0, 0.4, 0);
    P.tail = at(P.torso, mesh(geoCone, body, 0.16, 0.3, 0.1, 0.04), 0, 0.28, 0.3); P.tail.rotation.x = 1.1;
    for (const h of [P.hipL, P.hipR]) h.children[1].material = mat(0xff8a2a);
  } else { // динозавр
    eye(-0.2, 0.12, -0.34, 0.09); eye(0.2, 0.12, -0.34, 0.09);
    at(P.head, mesh(geoBox, body, 0.38, 0.26, 0.4, 0.04), 0, -0.1, -0.5); at(P.head, mesh(geoSph, 0x1a0f2e, 0.03, 0.03, 0.03, 0), -0.08, -0.04, -0.7); at(P.head, mesh(geoSph, 0x1a0f2e, 0.03, 0.03, 0.03, 0), 0.08, -0.04, -0.7);
    for (let k = 0; k < 4; k++) at(P.torso, mesh(geoCone, 0xffbe0b, 0.12 - k * 0.012, 0.22, 0.1, 0.03), 0, 0.7 - k * 0.2, 0.26);
    P.tail = at(P.torso, new THREE.Group(), 0, 0.12, 0.25); at(P.tail, mesh(geoCone, body, 0.17, 0.7, 0.17, 0.04), 0, 0, 0.35).rotation.x = Math.PI / 2 + 0.2;
  }
  if (hero !== 3 && hero !== 1 && hero !== 4 && hero !== 0) {}
  P.gun = null; P.gunId = -1;
  P.shield = new THREE.Mesh(geoSph, glowMat(0x7fe8ff, 0.22)); P.shield.scale.setScalar(1.35); P.shield.position.y = 1; P.shield.visible = false; root.add(P.shield);
  P.anti = new THREE.Mesh(geoSph, glowMat(0xb06bff, 0.25)); P.anti.scale.setScalar(1.5); P.anti.position.y = 1; P.anti.visible = false; root.add(P.anti);
  P.ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.65, 24), new THREE.MeshBasicMaterial({ color: tint, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false })); P.ring.rotation.x = -Math.PI / 2; P.ring.position.y = 0.03; root.add(P.ring);
  P.blob = new THREE.Mesh(new THREE.CircleGeometry(0.6, 16), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false })); P.blob.rotation.x = -Math.PI / 2; root.add(P.blob);
  root.userData = P; return bake(root);
}

/* ───────── Слизень ───────── */
function buildMob(t) {
  const g = new THREE.Group(), T = AR.MOBS[t], r = T.r;
  const m = new THREE.MeshToonMaterial({ color: MOB_COL[t], gradientMap: grad, transparent: true, opacity: 0.93 });
  const body = new THREE.Mesh(geoSph, m); body.scale.set(r, r * 0.95, r); body.position.y = r * 0.95; body.castShadow = true;
  const o = new THREE.Mesh(geoSph, lineMat); o.scale.setScalar(1.06); body.add(o);
  g.add(body);
  const hi = new THREE.Mesh(geoSph, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45 })); hi.scale.set(0.2, 0.12, 0.1); hi.position.set(-0.4, 0.55, -0.6); body.add(hi);
  const face = new THREE.Group(); face.position.y = r * 1.05; g.add(face);
  const eye = (x, y, big) => { const w = at(face, mesh(geoSph, 0xffffff, r * 0.24 * big, r * 0.3 * big, r * 0.1, 0.02), x * r, y * r, -r * 0.88); at(face, mesh(geoSph, 0x1a0f2e, r * 0.11 * big, r * 0.15 * big, r * 0.07, 0), x * r, (y - 0.03) * r, -r * 0.96); };
  if (t === 2) { eye(-0.3, 0.2, 1); eye(0.3, 0.2, 1); at(face, mesh(geoSph, 0x3a1060, r * 0.2, r * 0.2, r * 0.1, 0), 0, -0.2 * r, -r * 0.9); }
  else { eye(-0.3, 0.2, t === 4 ? 1.1 : 1); eye(0.3, 0.2, t === 4 ? 1.1 : 1); }
  if (t === 3) { at(face, mesh(geoCone, 0xffffff, r * 0.12, r * 0.35, r * 0.12, 0.03), -0.55 * r, 0.8 * r, 0).rotation.z = 0.5; at(face, mesh(geoCone, 0xffffff, r * 0.12, r * 0.35, r * 0.12, 0.03), 0.55 * r, 0.8 * r, 0).rotation.z = -0.5; at(face, mesh(geoBox, 0x1a0f2e, r * 0.3, r * 0.05, r * 0.05, 0), -0.3 * r, 0.42 * r, -r * 0.9).rotation.z = -0.4; at(face, mesh(geoBox, 0x1a0f2e, r * 0.3, r * 0.05, r * 0.05, 0), 0.3 * r, 0.42 * r, -r * 0.9).rotation.z = 0.4; }
  if (t === 4) { for (let k = 0; k < 5; k++) { const c = at(face, mesh(geoCone, 0xffd23f, r * 0.12, r * 0.4, r * 0.12, 0.04), (k - 2) * r * 0.28, r * 0.85 + (k % 2 ? 0 : 0.04) * r, 0); } at(face, mesh(geoBox, 0xffd23f, r * 0.85, r * 0.12, r * 0.4, 0.04), 0, r * 0.82, 0); }
  if (t === 1) { at(body, mesh(geoSph, 0xffe08a, 0.3, 0.3, 0.3, 0), 0.1, 0, 0).castShadow = false; }
  const bar = new THREE.Group(); bar.position.y = r * 2 + 0.7;
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.14), new THREE.MeshBasicMaterial({ color: 0x1a0f2e, depthTest: false, transparent: true })); bg.renderOrder = 10;
  const fg = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.08), new THREE.MeshBasicMaterial({ color: 0x57f07a, depthTest: false, transparent: true })); fg.renderOrder = 11; fg.position.z = 0.01;
  bar.add(bg); bar.add(fg); g.add(bar);
  g.userData = { body, face, m, bar, fg, r, sq: 0, wasGround: true, prevY: 0 };
  return g;
}

/* ───────── Пропы ───────── */
function buildProp(t) {
  { const mp = t === 0 ? mProp('food', 'barrel', 1.0) : t === 1 ? mProp('furn', 'toilet', 0.95) : t === 5 ? mProp('furn', 'cardboardBoxClosed', 0.95) : t === 6 ? mProp('food', 'watermelon', 0.95) : null;
    if (mp) { mp.children[0].position.y -= mp.userData.size.y / 2; return mp; } }
  const g = new THREE.Group(), c = PROP_COL[t];
  if (t === 0) { at(g, mesh(geoCyl, c, 0.45, 0.9, 0.45, 0.04), 0, 0, 0); at(g, mesh(geoCyl, 0xffd23f, 0.47, 0.12, 0.47, 0.02), 0, 0.15, 0); at(g, mesh(geoCyl, 0xffd23f, 0.47, 0.12, 0.47, 0.02), 0, -0.2, 0); }
  else if (t === 1) { at(g, mesh(geoBox, c, 0.5, 0.35, 0.65, 0.04), 0, -0.15, 0); at(g, mesh(geoCyl, 0xe8e8f4, 0.3, 0.2, 0.3, 0.03), 0, 0.05, -0.1); at(g, mesh(geoBox, c, 0.5, 0.45, 0.18, 0.04), 0, 0.2, 0.3); at(g, mesh(geoCyl, 0x6fd0ff, 0.22, 0.03, 0.22, 0), 0, 0.15, -0.1); }
  else if (t === 2) { at(g, mesh(new THREE.TorusGeometry(1, 0.38, 10, 18), c, 0.45, 0.45, 0.45, 0.03), 0, 0, 0); }
  else if (t === 3) { at(g, mesh(geoSph, c, 0.5, 0.45, 0.5, 0.04), 0, 0, 0); at(g, mesh(geoSph, c, 0.28, 0.28, 0.28, 0.03), 0, 0.5, -0.1); at(g, mesh(geoBox, 0xff8a2a, 0.2, 0.07, 0.16, 0.02), 0, 0.48, -0.36); at(g, mesh(geoSph, 0x1a0f2e, 0.04, 0.04, 0.04, 0), -0.1, 0.58, -0.3); at(g, mesh(geoSph, 0x1a0f2e, 0.04, 0.04, 0.04, 0), 0.1, 0.58, -0.3); }
  else if (t === 4) { at(g, mesh(geoCone, c, 0.34, 0.8, 0.34, 0.04), 0, 0, 0); at(g, mesh(geoCyl, 0xffffff, 0.2, 0.1, 0.2, 0.02), 0, 0, 0); }
  else if (t === 5) { at(g, mesh(geoBox, c, 0.85, 0.85, 0.85, 0.04), 0, 0, 0); at(g, mesh(geoBox, 0xe0b27a, 0.9, 0.1, 0.9, 0.02), 0, 0, 0); }
  else { at(g, mesh(geoSph, c, 0.5, 0.5, 0.5, 0.04), 0, 0, 0); at(g, mesh(geoSph, 0x1d6b30, 0.51, 0.1, 0.51, 0), 0, 0, 0); at(g, mesh(geoSph, 0xff4d6d, 0.3, 0.3, 0.3, 0), 0, 0, 0); }
  return bake(g);
}

/* ───────── Снаряды ───────── */
function buildProj(w) {
  const g = new THREE.Group();
  const glow = (c, s) => { const m = new THREE.Mesh(geoSph, glowMat(c, 0.55)); m.scale.setScalar(s); g.add(m); return m; };
  if (w === 0) { at(g, mesh(geoSph, 0xffe66d, 0.14, 0.14, 0.22, 0), 0, 0, 0); glow(0xffc93c, 0.3); }
  else if (w === 1) { at(g, mesh(geoSph, 0xff9a3c, 0.3, 0.26, 0.3, 0.05), 0, 0, 0); at(g, mesh(geoCone, 0xff9a3c, 0.1, 0.16, 0.08, 0.04), -0.17, 0.26, 0); at(g, mesh(geoCone, 0xff9a3c, 0.1, 0.16, 0.08, 0.04), 0.17, 0.26, 0); at(g, mesh(geoSph, 0x1a0f2e, 0.05, 0.07, 0.03, 0), -0.1, 0.05, -0.27); at(g, mesh(geoSph, 0x1a0f2e, 0.05, 0.07, 0.03, 0), 0.1, 0.05, -0.27); at(g, mesh(geoCone, 0xff9a3c, 0.07, 0.5, 0.07, 0.03), 0, 0, 0.4).rotation.x = -Math.PI / 2; }
  else if (w === 2) { at(g, mesh(geoBox, 0xffffff, 0.4, 0.28, 0.5, 0.04), 0, -0.15, 0); at(g, mesh(geoCyl, 0xf0f0f8, 0.26, 0.18, 0.26, 0.03), 0, 0.02, -0.06); at(g, mesh(geoBox, 0xffffff, 0.4, 0.4, 0.14, 0.04), 0, 0.12, 0.25); }
  else if (w === 4) { at(g, mesh(geoSph, 0x4aa8ff, 0.28, 0.28, 0.28, 0.03), 0, 0, 0); glow(0x9fd8ff, 0.6); }
  else if (w === 5) { at(g, mesh(geoSph, 0xb06bff, 0.24, 0.24, 0.24, 0.03), 0, 0, 0); glow(0xe0b8ff, 0.5); }
  else if (w === 6) { at(g, mesh(geoSph, 0xb8c8d8, 0.08, 0.1, 0.24, 0.02), 0, 0, 0); at(g, mesh(geoCone, 0xb8c8d8, 0.1, 0.14, 0.04, 0.02), 0, 0, 0.26).rotation.x = Math.PI / 2; }
  else if (w === 7) { at(g, mesh(geoSph, 0x57d86b, 0.34, 0.28, 0.34, 0.05), 0, 0, 0); at(g, mesh(geoSph, 0x1d6b30, 0.35, 0.06, 0.35, 0), 0, 0, 0); glow(0xff7a9a, 0.5); }
  else if (w === 8) { const b = at(g, mesh(new THREE.IcosahedronGeometry(1, 1), 0xdde6ff, 0.34, 0.34, 0.34, 0.04), 0, 0, 0); b.material = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true, emissive: 0x333355 }); glow(0xff4fd8, 0.6); }
  else { at(g, mesh(geoSph, 0x7bff6a, 0.24, 0.2, 0.24, 0.03), 0, 0, 0); glow(0x7bff6a, 0.4); }
  const bolt = { 0: [0xffc93c, 2.6, 0.4], 4: [0x57c8ff, 2.0, 0.9], 5: [0xc98cff, 2.2, 0.8], 6: [0xcfe0ff, 1.4, 0.24], 9: [0x7bff6a, 1.5, 0.65] }[w];
  if (bolt) g.add(boltMesh(bolt[0], bolt[1], bolt[2]));
  return bake(g);
}

/* ───────── Предметы на карте ───────── */
function buildPick(code) {
  const g = new THREE.Group();
  if (code < 100) { const m = gunModel(code); m.scale.setScalar(1.7); m.rotation.y = Math.PI / 2; g.add(m); }
  else {
    const t = code - 100; const mp = t === 0 ? mProp('food', 'pizza', 0.95) : t === 1 ? mProp('food', 'soda-can', 0.8) : null;
    if (mp) { mp.children[0].position.y -= mp.userData.size.y / 2; if (t === 0) mp.rotation.x = 0.9; g.add(mp); }
    else if (t === 0) { at(g, mesh(geoCone, 0xffc93c, 0.5, 0.15, 0.5, 0.04), 0, 0, 0).rotation.x = Math.PI / 2; at(g, mesh(geoCyl, 0xe8453c, 0.12, 0.05, 0.12, 0), -0.1, 0.1, -0.05); at(g, mesh(geoCyl, 0x57d86b, 0.1, 0.05, 0.1, 0), 0.12, 0.1, -0.2); }
    else if (t === 1) { at(g, mesh(geoCyl, 0xe8453c, 0.26, 0.6, 0.26, 0.04), 0, 0, 0); at(g, mesh(geoCyl, 0xffffff, 0.27, 0.2, 0.27, 0.01), 0, 0, 0); at(g, mesh(geoCyl, 0xc0c8d8, 0.2, 0.06, 0.2, 0.02), 0, 0.32, 0); }
    else if (t === 2) { at(g, mesh(geoBox, 0x8338ec, 0.28, 0.4, 0.5, 0.04), -0.2, 0, 0); at(g, mesh(geoBox, 0x8338ec, 0.28, 0.4, 0.5, 0.04), 0.2, 0, 0); at(g, mesh(geoBox, 0xffffff, 0.3, 0.1, 0.52, 0.02), -0.2, -0.22, 0); at(g, mesh(geoBox, 0xffffff, 0.3, 0.1, 0.52, 0.02), 0.2, -0.22, 0); }
    else if (t === 3) { at(g, mesh(geoCyl, 0xb8c2d4, 0.5, 0.12, 0.5, 0.04), 0, 0, 0).rotation.x = Math.PI / 2 - 0.3; at(g, mesh(geoBox, 0x666d80, 0.4, 0.07, 0.07, 0.02), 0, 0, 0.1); }
    else if (t === 4) { at(g, mesh(geoSph, 0xdfe6ff, 0.42, 0.42, 0.42, 0.04), 0, 0, 0); at(g, mesh(geoSph, 0xb8c0e0, 0.1, 0.1, 0.06, 0), -0.18, 0.1, -0.38); at(g, mesh(geoSph, 0xb8c0e0, 0.07, 0.07, 0.05, 0), 0.15, -0.12, -0.4); }
    else if (t === 6) { at(g, mesh(geoCyl, 0xaeb9cc, 0.17, 0.62, 0.17, 0.04), -0.2, 0, 0); at(g, mesh(geoCyl, 0xaeb9cc, 0.17, 0.62, 0.17, 0.04), 0.2, 0, 0); at(g, mesh(geoBox, 0x40485a, 0.5, 0.2, 0.2, 0.03), 0, 0.08, 0); at(g, mesh(geoCone, 0xff4d6d, 0.17, 0.2, 0.17, 0.03), -0.2, 0.4, 0); at(g, mesh(geoCone, 0xff4d6d, 0.17, 0.2, 0.17, 0.03), 0.2, 0.4, 0); at(g, new THREE.Mesh(geoCone, glowMat(0xffa23c, 0.9)), -0.2, -0.45, 0).scale.set(0.12, -0.3, 0.12); at(g, new THREE.Mesh(geoCone, glowMat(0xffa23c, 0.9)), 0.2, -0.45, 0).scale.set(0.12, -0.3, 0.12); }
    else { const q = at(g, mesh(new THREE.IcosahedronGeometry(1, 0), 0xb06bff, 0.42, 0.42, 0.42, 0.05), 0, 0, 0); q.material = new THREE.MeshBasicMaterial({ color: 0xc58cff }); at(g, new THREE.Mesh(geoSph, glowMat(0xb06bff, 0.35)), 0, 0, 0).scale.setScalar(0.75); }
  }
  bake(g);
  const col = code === 105 ? 0xb06bff : code < 100 ? 0xffd23f : 0x7fe8ff;
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.7, 0.9, 28), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.7, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = -0.55;
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.75, 60, 12, 1, true), columnMat(col, 0.55, 22, 0.6)); beam.position.y = 29;
  const holder = new THREE.Group(); holder.add(g); const out = new THREE.Group(); out.add(holder); out.add(ring); out.add(beam);
  out.userData = { holder, ring, beam }; return out;
}

/* ═════════════ Вид ═════════════ */
export class View {
  constructor(canvas, opts) {
    opts = opts || {};
    this.lite = !!opts.lite;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: !this.lite && !!opts.nofx, powerPreference: 'high-performance' });
    this.basePR = Math.min(window.devicePixelRatio || 1, this.lite ? 1 : 1.25); this.resScale = 1; this.slowN = 0; this.fastN = 0;
    r.setPixelRatio(this.basePR);
    if (!this.lite && !opts.noshadow) { r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; }
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(72, 1, 0.1, 400);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x8888aa, 0.9); this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffffff, 1.5); this.sun.position.set(30, 50, 20);
    this.sun.castShadow = !this.lite && !opts.noshadow; this.noadapt = !!opts.noadapt; this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera; sc.left = -28; sc.right = 28; sc.top = 28; sc.bottom = -28; sc.near = 1; sc.far = 140; this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.04;
    this.scene.add(this.sun); this.scene.add(this.sun.target);
    this.mapG = new THREE.Group(); this.scene.add(this.mapG);
    this.glow = new Particles(1400, true); this.soft = new Particles(700, false); this.scene.add(this.glow.pts); this.scene.add(this.soft.pts);
    this.chars = new Map(); this.mobs = new Map(); this.props = new Map(); this.projs = new Map(); this.dmap = new Map(); this.anim = [];
    r.autoClear = false;
    /* оружие в руках от первого лица рисуется отдельным проходом поверх всего, чтобы не лезло в стены */
    this.vmScene = new THREE.Scene(); this.vmCam = new THREE.PerspectiveCamera(58, 1, 0.02, 10);
    this.vmScene.add(new THREE.HemisphereLight(0xffffff, 0x9988aa, 1.3)); const vl = new THREE.DirectionalLight(0xffffff, 2.2); vl.position.set(1, 2, 1.5); this.vmScene.add(vl);
    this.vm = { g: new THREE.Group(), gun: null, gunId: -1, hero: -1, kick: 0, flash: 0, bob: 0, swap: 0, arm: null, pyaw: 0, ppitch: 0, sy: 0, sp: 0 };
    this.vmScene.add(this.vm.g); this.vm.g.scale.setScalar(0.38);
    this.vm.fl = flashMesh(); this.vm.g.add(this.vm.fl);
    this.bobT = 0; this.fovPunch = 0; this.pyaw = 0; this.fpOn = false;
    this.beams = []; this.waves = [];
    for (let i = 0; i < 10; i++) { const b = beamMesh(); b.userData.t = 0; this.scene.add(b); this.beams.push(b); }
    for (let i = 0; i < 12; i++) { const w = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), shockMat()); w.visible = false; w.userData = { t: 0, max: 1, r: 1 }; this.scene.add(w); this.waves.push(w); }
    this.rings = [];
    for (let i = 0; i < 10; i++) { const w = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 28), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })); w.rotation.x = -Math.PI / 2; w.visible = false; w.userData = { t: 0, max: 1, r: 1 }; this.scene.add(w); this.rings.push(w); }
    this.streaks = new Streaks(900); loadModels(); this.scene.add(this.streaks.mesh);
    this.flashes = []; for (let i = 0; i < 14; i++) { const f = flashMesh(); f.userData = { t: 0, max: 1, s: 1, roll: 0 }; this.scene.add(f); this.flashes.push(f); }
    this.post = this.lite || opts.nofx ? null : new PostFX(r, opts.msaa == null ? 4 : +opts.msaa);
    this.hurt = 0; this.screenFlash = 0; this.speedFx = 0;
    this.shake = 0; this.kick = 0; this.camPos = new THREE.Vector3(); this.time = 0; this.fovBase = 72; this.cur = { x: 0, y: 5, z: 0 };
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }
  /* динамическое разрешение: если кадр дольше 19 мс, понижаем, если быстро, возвращаем */
  adaptRes(dt) {
    if (dt > 0.12 || dt <= 0 || this.noadapt) return;
    this.ema = this.ema ? this.ema * 0.92 + dt * 0.08 : dt;
    if (this.ema > 0.019) { this.slowN++; this.fastN = 0; } else if (this.ema < 0.0125) { this.fastN++; this.slowN = 0; } else { this.slowN = this.fastN = 0; }
    let ns = this.resScale;
    if (this.slowN > 25 && ns > 0.55) ns = Math.max(0.55, ns - 0.1), this.slowN = 0; else if (this.fastN > 240 && ns < 1) ns = Math.min(1, ns + 0.1), this.fastN = 0;
    if (ns !== this.resScale) { this.resScale = ns; this.r.setPixelRatio(this.basePR * ns); this.resize(); }
  }
  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.r.setSize(w, h, false); this.cam.aspect = w / h; this.vmCam.aspect = w / h; this.vmCam.fov = w / h < 1 ? 70 : 58; this.vmCam.updateProjectionMatrix(); this.fovBase = w / h < 1 ? 96 : 78; this.cam.fov = this.fovBase; this.cam.updateProjectionMatrix();
    const u = 0.5 * h * this.r.getPixelRatio() / Math.tan(this.cam.fov * Math.PI / 360);
    this.glow.mat.uniforms.uScale.value = u; this.soft.mat.uniforms.uScale.value = u;
    if (this.post) { const v = this.r.getDrawingBufferSize(new THREE.Vector2()); this.post.setSize(v.x, v.y); }
  }
  project(x, y, z) {
    const v = new THREE.Vector3(x, y, z).project(this.cam);
    return { x: (v.x * 0.5 + 0.5) * window.innerWidth, y: (-v.y * 0.5 + 0.5) * window.innerHeight, on: v.z < 1 && v.z > -1 };
  }
  /* ── карта ── */
  setMap(map) {
    this.map = map;
    while (this.mapG.children.length) this.mapG.remove(this.mapG.children[0]);
    for (const m of [this.chars, this.mobs, this.props, this.projs]) { for (const o of m.values()) this.scene.remove(o.g || o); m.clear(); }
    this.dmap.forEach(p => this.scene.remove(p.g)); this.dmap.clear(); this.anim = [];
    const T = map.theme, pal = T.pal;
    // небо
    const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 20), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color(T.sky[0]) }, bot: { value: new THREE.Color(T.sky[1]) }, uTime: fxTime, uSun: { value: T.space ? 0 : 1 }, uDotC: { value: new THREE.Color(T.dot || 0xffffff) } },
      vertexShader: 'varying vec3 vd; void main(){ vd=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform vec3 top; uniform vec3 bot; uniform vec3 uDotC; uniform float uTime, uSun; varying vec3 vd;
        float blob(vec2 p, vec2 c, float r){ vec2 q = p - c; q.x = mod(q.x + 3.14159, 6.28318) - 3.14159; return length(q * vec2(1.0, 2.2)) - r; }
        void main(){ vec3 d = normalize(vd); float h = d.y, az = atan(d.z, d.x), el = asin(clamp(h, -1.0, 1.0));
          vec3 c = mix(bot, top, smoothstep(-0.05, 0.6, h));
          // растр у горизонта: точки мельчают с высотой
          vec2 q = vec2(az * 38.197, el * 38.197); q.x += 0.5 * mod(floor(q.y), 2.0);
          float rad = 0.4 * (1.0 - smoothstep(-0.02, 0.34, h)) * (1.0 - smoothstep(0.0, 0.5, -h));
          c = mix(c, uDotC, (1.0 - smoothstep(rad - 0.05, rad, length(fract(q) - 0.5))) * step(-0.2, h) * 0.6);
          // звёзды в космосе
          vec3 g = floor(d * 140.0); float st = fract(sin(dot(g, vec3(12.98, 78.23, 37.72))) * 43758.5453);
          c += vec3(1.0) * step(0.9965, st) * smoothstep(0.06, 0.4, h) * (1.0 - uSun);
          // солнце-клякса с лучами и обводкой
          vec3 sd = normalize(vec3(-0.45, 0.3, -0.85)); vec3 sx = normalize(cross(vec3(0.0, 1.0, 0.0), sd)), sy = cross(sd, sx);
          vec2 sp = vec2(dot(d, sx), dot(d, sy)); float sr = length(sp), sa = atan(sp.y, sp.x) + uTime * 0.08;
          float ray = 0.105 + 0.04 * abs(fract(sa * 2.228) * 2.0 - 1.0);
          float front = step(0.0, dot(d, sd)) * uSun;
          c = mix(c, vec3(0.086, 0.063, 0.12), (1.0 - smoothstep(ray + 0.008, ray + 0.011, sr)) * front);
          c = mix(c, vec3(1.0, 0.93, 0.35), (1.0 - smoothstep(ray - 0.002, ray + 0.001, sr)) * front);
          c = mix(c, vec3(1.0, 1.0, 0.9), (1.0 - smoothstep(0.058, 0.061, sr)) * front);
          // плоские облака с обводкой
          vec2 p = vec2(az + uTime * 0.004, el); float cl = 9.0;
          for (int i = 0; i < 7; i++) { float fi = float(i); vec2 cc = vec2(fi * 0.93 - 2.9, 0.2 + 0.11 * sin(fi * 2.4));
            cl = min(cl, min(blob(p, cc, 0.085), min(blob(p, cc + vec2(0.1, -0.012), 0.065), blob(p, cc + vec2(-0.1, -0.018), 0.055)))); }
          cl = max(cl, -(el - 0.0)); 
          c = mix(c, vec3(0.086, 0.063, 0.12), (1.0 - smoothstep(0.008, 0.011, cl)) * uSun);
          c = mix(c, vec3(1.0), (1.0 - smoothstep(-0.002, 0.001, cl)) * uSun);
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    }));
    this.mapG.add(sky); this.sky = sky;
    this.scene.fog = new THREE.Fog(T.fog, T.fogN, T.fogF);
    /* свет белый и одинаковый на всех картах: цвет и тени рисует комикс-шейдер карты, а бойцам нужен ровный свет */
    this.hemi.color.set(0xffffff); this.hemi.groundColor.set(0xffffff); this.hemi.intensity = 1.1;
    this.sun.color.set(0xffffff); this.sun.intensity = 2.0;
    this.mapU = this.mapU || { uS: { value: 2 }, uH: { value: 1.1 }, uShade: { value: new THREE.Color() }, uSkyC: { value: new THREE.Color() } };
    this.mapU.uShade.value.set(T.shade || 0xa08fd0); this.mapU.uSkyC.value.set(T.sky[1]);
    // вся геометрия карты одним мешем: неоновые грани, сетка и подсветка рёбер считаются в шейдере
    this.buildNeonMap(map, pal, T);
    this.buildDecor(map);
    for (const b of map.boxes) {
      const w = b.x1 - b.x0, d = b.z1 - b.z0, h = b.y1 - b.y0, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
      if (b.y0 <= -2.5 && Math.min(w, d) >= 12 && !T.noRock) {
        const rock = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 7), mat(T.space ? 0x2a2150 : 0x7a5a40)); const R = Math.min(w, d) * 0.5, H = Math.min(w, d) * 0.6;
        rock.scale.set(R, H, R); rock.rotation.x = Math.PI; rock.position.set(cx, b.y0 - H / 2, cz); this.mapG.add(rock);
      }
    }
    // батуты: диск на полу и столб шевронов, наклонённый туда, куда бросит
    for (const p of map.pads) {
      const g = new THREE.Group(); g.position.set(p.x, p.y, p.z);
      at(g, mesh(geoCyl, 0x2a1848, 1.5, 0.16, 1.5, 0, false), 0, 0.08, 0);
      const disc = at(g, new THREE.Mesh(new THREE.CircleGeometry(1.48, 36), padDiscMat(0xff4fa3)), 0, 0.18, 0); disc.rotation.x = -Math.PI / 2;
      const bg = new THREE.Group(); g.add(bg);
      at(bg, new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.38, 8, 24, 1, true), columnMat(0xff4fa3, 2.4, 3.5, 1)), 0, 4.1, 0);
      at(bg, new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.8, 6, 16, 1, true), columnMat(0xffe66d, 3.4, 2.5, 0.8)), 0, 3.1, 0);
      const hl = Math.hypot(p.hx, p.hz); let dx = 0, dz = 0, ang = 0;
      if (hl > 0.5) { dx = p.hx / hl; dz = p.hz / hl; ang = Math.min(0.9, Math.atan2(hl, p.p)); bg.quaternion.setFromAxisAngle(new THREE.Vector3(dz, 0, -dx), ang); }
      this.mapG.add(g); this.anim.push({ k: 'pad', x: p.x, y: p.y, z: p.z, vx: dx * Math.sin(ang), vy: Math.cos(ang), vz: dz * Math.sin(ang) });
    }
    // телепорты: воронка всегда повёрнута к игроку
    for (const t of map.tele) for (let s = 0; s < 2; s++) {
      const a = s * 3, g = new THREE.Group(); g.position.set(t[a], t[a + 1], t[a + 2]);
      const col = s ? 0xff9f1c : 0x2ec4ff;
      at(g, mesh(geoCyl, 0x2a1848, 1.5, 0.15, 1.5, 0, false), 0, 0.07, 0);
      const fd = at(g, new THREE.Mesh(new THREE.CircleGeometry(1.45, 32), padDiscMat(col)), 0, 0.17, 0); fd.rotation.x = -Math.PI / 2;
      const pg = new THREE.Group(); pg.position.y = 1.65; g.add(pg);
      at(pg, new THREE.Mesh(new THREE.CircleGeometry(1.4, 44), portalMat(col)), 0, 0, 0);
      const ring = at(pg, new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.06, 8, 44), glowMat(col, 1)), 0, 0, 0);
      const ring2 = at(pg, new THREE.Mesh(new THREE.TorusGeometry(1.62, 0.025, 6, 44), glowMat(0xffffff, 0.8)), 0, 0, 0);
      this.mapG.add(g); this.anim.push({ k: 'tele', pg, ring2, x: t[a], y: t[a + 1], z: t[a + 2], c: col });
    }
    // колонны антиграва
    for (const c of map.grav) {
      const g = new THREE.Group(); g.position.set(c.x, c.y0, c.z);
      const h = c.y1 - c.y0;
      at(g, new THREE.Mesh(new THREE.CylinderGeometry(c.r, c.r, h, 36, 1, true), columnMat(0x57c8ff, 1.3, h / 2.4, 0.32)), 0, h / 2, 0);
      at(g, new THREE.Mesh(new THREE.CylinderGeometry(c.r * 0.5, c.r * 0.6, h * 0.9, 20, 1, true), columnMat(0xb9f0ff, 2.2, h / 3.5, 0.16)), 0, h * 0.45, 0);
      const base = at(g, new THREE.Mesh(new THREE.CircleGeometry(c.r, 36), padDiscMat(0x57c8ff)), 0, 0.06, 0); base.rotation.x = -Math.PI / 2;
      this.mapG.add(g); this.anim.push({ k: 'grav', c });
    }
    // декор: облака / звёзды
    const rng = AR.rng(7);
    if (T.space) {
      const n = 500, pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { const a = rng() * TAU, b = Math.acos(rng() * 1.6 - 0.6), R = 260; pos[i * 3] = Math.cos(a) * Math.sin(b) * R; pos[i * 3 + 1] = Math.cos(b) * R; pos[i * 3 + 2] = Math.sin(a) * Math.sin(b) * R; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      this.mapG.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, fog: false })));
      const pl = mesh(geoSph, 0xff7ab8, 40, 40, 40, 0, false); pl.position.set(-120, 60, -160); this.mapG.add(pl);
      const rg = new THREE.Mesh(new THREE.RingGeometry(55, 75, 40), new THREE.MeshBasicMaterial({ color: 0xffd9a0, side: THREE.DoubleSide, transparent: true, opacity: 0.7 })); rg.position.copy(pl.position); rg.rotation.x = 1.2; this.mapG.add(rg);
      const mn = mesh(geoSph, 0xb8f2ff, 18, 18, 18, 0, false); mn.position.set(150, 90, 90); this.mapG.add(mn);
    } else {
      this.clouds = []; const cloudMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(T.sky[1]).lerp(new THREE.Color(T.sky[0]), 0.45), transparent: true, opacity: 0.55, fog: false });
      for (let i = 0; i < 14; i++) {
        const c = new THREE.Group(), n = 3 + (rng() * 3 | 0);
        for (let k = 0; k < n; k++) { const s = mesh(geoSph, 0xffffff, 5 + rng() * 5, 3.5 + rng() * 2.5, 4 + rng() * 3, 0, false); s.position.set(k * 6 - n * 3, rng() * 2, rng() * 3); s.material = cloudMat; c.add(s); }
        const a = rng() * TAU, R = 90 + rng() * 80; c.position.set(Math.cos(a) * R, 40 + rng() * 40, Math.sin(a) * R); c.userData.sp = 1 + rng() * 2; this.mapG.add(c); this.clouds.push(c);
      }
    }
  }
  /* прогрев: собираем все шейдеры заранее, чтобы первый выстрел или взрыв не давал рывка */
  prewarm() {
    const pools = [...this.beams, ...this.waves, ...this.rings, ...this.flashes, this.vm.fl], was = pools.map(o => o.visible);
    const tmp = [];
    for (let c = 0; c < 5; c++) { const g = buildChar(c, 0xffffff); tmp.push(g); this.scene.add(g); }
    for (let w = 0; w < 10; w++) { const g = buildProj(w); tmp.push(g); this.scene.add(g); }
    for (let t = 0; t < 5; t++) { const g = buildMob(t); tmp.push(g); this.scene.add(g); }
    for (const k of [1, 100, 105, 106]) { const g = buildPick(k); tmp.push(g); this.scene.add(g); }
    for (let t = 0; t < 7; t++) { const g = buildProp(t); tmp.push(g); this.scene.add(g); }
    pools.forEach(o => o.visible = true);
    if (!this.vm.gun) { this.vm.gun = gunModel(0); this.vm.g.add(this.vm.gun); this.vm.gunId = 0; }
    try { if (this.post) this.r.setRenderTarget(this.post.scene); this.r.compile(this.scene, this.cam); this.r.compile(this.vmScene, this.vmCam); } catch (e) {}
    this.r.setRenderTarget(null);
    pools.forEach((o, i) => o.visible = was[i]); tmp.forEach(g => this.scene.remove(g));
  }
  /* ───── карта: один меш на все коробки ───── */
  /* Комикс-заливка карты: два тона, тень в точку, чернильные рёбра граней. Освещение считает движок, мы берём из него только «свет или тень». */
  neonMaterial() {
    const m = new THREE.MeshLambertMaterial({ vertexColors: true }), U = this.mapU;
    m.onBeforeCompile = sh => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 fuv; attribute float glow; varying vec4 vF; varying float vG; varying vec3 vWn;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvF = fuv; vG = glow; vWn = normal;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vF; varying float vG; varying vec3 vWn; uniform float uS, uH; uniform vec3 uShade, uSkyC;')
        .replace('#include <opaque_fragment>', `{
          vec3 base = diffuseColor.rgb;
          float r = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)) / max(0.001, max(base.r, max(base.g, base.b)));
          float lit = smoothstep(0.07, 0.11, (r * 3.14159 - uH) / uS);
          float far = step(1.5, vG), top = step(0.5, vWn.y);
          float tile = mod(floor(vF.x / 2.5) + floor(vF.y / 2.5), 2.0);
          base *= 1.0 - 0.08 * tile * (1.0 - far);
          vec2 hp = vec2(vF.x + vF.y, vF.x - vF.y) * 1.9; float hw = fwidth(hp.x) + fwidth(hp.y);
          float dots = (1.0 - smoothstep(0.24, 0.24 + hw * 0.7, length(fract(hp) - 0.5))) * (1.0 - smoothstep(0.35, 0.9, hw));
          vec3 sh = base * uShade; sh = mix(sh, sh * 0.8, dots);
          vec3 c = mix(sh, base * mix(0.9, 1.0, top), lit);
          vec2 wq = fract(vF.xy / vec2(2.6, 3.4)); float win = step(0.22, wq.x) * step(wq.x, 0.78) * step(0.28, wq.y) * step(wq.y, 0.8) * far * (1.0 - top);
          c = mix(c, c * 0.62 + vec3(0.1, 0.08, 0.16), win); c = mix(c, uSkyC, 0.3 * far);
          float ed = min(min(vF.x, vF.z - vF.x), min(vF.y, vF.w - vF.y)), ew = fwidth(ed), w0 = max(mix(0.075, 0.3, far), ew * 1.3);
          c = mix(c, vec3(0.086, 0.063, 0.12), 1.0 - smoothstep(w0, w0 + ew, ed));
          outgoingLight = c;
        }
        #include <opaque_fragment>`);
      sh.uniforms.uS = U.uS; sh.uniforms.uH = U.uH; sh.uniforms.uShade = U.uShade; sh.uniforms.uSkyC = U.uSkyC;
      m.userData.sh = sh;
    };
    return m;
  }
  /* Наполнение карты: модели вместо части коробок (b.sk) и мелкий мусор без столкновений (map.decor). Всё склеивается в несколько мешей. */
  buildDecor(map) {
    if (!M.ready) { if (!this.decorWait) { this.decorWait = true; loadModels().then(() => { this.decorWait = false; if (M.ready && this.map) this.setMap(this.map); }); } return; }
    const list = [];
    for (const b of map.boxes) if (b.sk) { const o = propFit(b.sk[0], b.sk[1], b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0, b.ry); if (!o) continue; o.position.set((b.x0 + b.x1) / 2, b.y0, (b.z0 + b.z1) / 2); list.push({ o, ink: 0.045 }); }
    for (const d of map.decor || []) { const o = mProp(d[0], d[1], d[6]); if (!o) continue; o.position.set(d[2], d[3], d[4]); o.rotation.set(d[7] || 0, d[5] || 0, d[8] || 0); list.push({ o, ink: Math.min(0.14, Math.max(0.022, d[6] * 0.022)) }); }
    if (list.length) this.mapG.add(mergeStatic(list));
  }
  buildNeonMap(map, pal, T) {
    const P = [], N = [], C = [], F = [], Gl = [], I = [];
    const col = new THREE.Color();
    const face = (o, ax, sgn, glowV, hex) => {
      // ax 0:x 1:y 2:z — нормаль грани; u,v — оси грани
      const [x0, x1, y0, y1, z0, z1] = o; col.set(hex);
      const nx = ax === 0 ? sgn : 0, ny = ax === 1 ? sgn : 0, nz = ax === 2 ? sgn : 0;
      let pts, W, H;
      if (ax === 0) { const x = sgn > 0 ? x1 : x0; pts = [[x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0]]; W = z1 - z0; H = y1 - y0; if (sgn < 0) pts = [[x, y0, z1], [x, y0, z0], [x, y1, z0], [x, y1, z1]]; }
      else if (ax === 2) { const z = sgn > 0 ? z1 : z0; pts = [[x1, y0, z], [x0, y0, z], [x0, y1, z], [x1, y1, z]]; W = x1 - x0; H = y1 - y0; if (sgn < 0) pts = [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]]; }
      else { const y = sgn > 0 ? y1 : y0; pts = [[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]]; W = x1 - x0; H = z1 - z0; if (sgn < 0) pts = [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]]; }
      const uv = [[0, 0], [W, 0], [W, H], [0, H]], b = P.length / 3;
      for (let q = 0; q < 4; q++) { P.push(...pts[q]); N.push(nx, ny, nz); C.push(col.r, col.g, col.b); F.push(uv[q][0], uv[q][1], W, H); Gl.push(glowV); }
      I.push(b, b + 1, b + 2, b, b + 2, b + 3);
    };
    const add = (o, hex, glowV, skip) => { for (const [ax, sg] of [[0, 1], [0, -1], [2, 1], [2, -1], [1, 1], [1, -1]]) { if (skip && skip(ax, sg)) continue; face(o, ax, sg, glowV, hex); } };
    for (const b of map.boxes) { if (b.sk && M.ready && (M[b.sk[0]] || {})[b.sk[1]]) continue; const c = pal[b.c % pal.length]; add([b.x0, b.x1, b.y0, b.y1, b.z0, b.z1], c, 0, (ax, sg) => ax === 1 && sg < 0 && b.y0 > -2.5 ? false : false); }
    // далёкие здания и башни (без столкновений), чтобы горизонт не был пустым
    let sd = map.id * 977 + 13; const R = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296);
    const rad0 = map.id === 1 ? 70 : 95;
    for (let n = 0; n < (map.id === 1 ? 26 : 46); n++) {
      const a = n / (map.id === 1 ? 26 : 46) * 6.283 + R() * 0.12, d = rad0 + R() * 55, w = 6 + R() * 14, h = map.id === 1 ? 6 + R() * 22 : 18 + R() * 60;
      const cx = Math.cos(a) * d, cz = Math.sin(a) * d, y0 = map.id === 1 ? -10 + R() * 30 : -8;
      add([cx - w / 2, cx + w / 2, y0, y0 + h, cz - w / 2, cz + w / 2], pal[(n + 2) % pal.length], 2, null);
      if (R() < 0.5) add([cx - w / 2 - 0.4, cx + w / 2 + 0.4, y0 + h, y0 + h + 0.8, cz - w / 2 - 0.4, cz + w / 2 + 0.4], pal[(n + 4) % pal.length], 1, null);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('fuv', new THREE.Float32BufferAttribute(F, 4)); g.setAttribute('glow', new THREE.Float32BufferAttribute(Gl, 1));
    g.setIndex(I); g.computeBoundingSphere();
    this.neonTime = this.neonTime || { value: 0 };
    const m = new THREE.Mesh(g, this.neonMaterial()); m.receiveShadow = true; m.castShadow = true; m.frustumCulled = false; this.mapG.add(m);
  }
  /* ящики, падающие с неба: список [id, код, x, y, z, сколько ещё падать] */
  setDrops(list) {
    const seen = new Set();
    for (const d of list) {
      seen.add(d[0]); let p = this.dmap.get(d[0]);
      if (!p) { p = { code: d[1], g: buildPick(d[1]), id: d[0] }; this.scene.add(p.g); this.dmap.set(d[0], p); }
      p.x = d[2]; p.y = d[3]; p.z = d[4]; p.fall = d[5];
    }
    for (const [id, p] of this.dmap) if (!seen.has(id)) { this.scene.remove(p.g); this.dmap.delete(id); }
  }
  /* ── частицы-помощники ── */
  burst(x, y, z, n, cols, sp, size, life, grav, add, up, drag) {
    const sys = add === false ? this.soft : this.glow;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, b = Math.random() * 2 - 1, s = sp * (0.3 + Math.random() * 0.7), q = Math.sqrt(1 - b * b);
      sys.add(x, y, z, Math.cos(a) * q * s, b * s * 0.8 + (up || 0), Math.sin(a) * q * s, size * (0.6 + Math.random() * 0.8), life * (0.6 + Math.random() * 0.6), cols[(Math.random() * cols.length) | 0], 1, grav || 0, drag == null ? 1.5 : drag, 0);
    }
  }
  ring(x, y, z, r, col, t) { const w = this.rings.find(k => !k.visible) || this.rings[0]; w.visible = true; w.position.set(x, y, z); w.userData.t = w.userData.max = t || 0.5; w.userData.r = r; w.material.color.set(col); }
  sphereWave(x, y, z, r, col, t) { const w = this.waves.find(k => !k.visible) || this.waves[0]; w.visible = true; w.position.set(x, y, z); w.userData.t = w.userData.max = t || 0.4; w.userData.r = r; w.material.uniforms.uColor.value.set(col); }
  flash(x, y, z, size, col, t) { const f = this.flashes.find(k => !k.visible) || this.flashes[0]; f.visible = true; f.position.set(x, y, z); const u = f.userData; u.t = u.max = t || 0.08; u.s = size; u.roll = Math.random() * TAU; f.material.uniforms.uColor.value.set(col); }
  /* ── события ── */
  fx(e, me) {
    const near = (x, y, z) => Math.hypot(x - this.cur.x, y - this.cur.y, z - this.cur.z);
    const B = this.burst.bind(this), S = this.streaks;
    switch (e.e) {
      case 'shot': {
        const c = W_COL[e.w] || 0xffd23f;
        const ch = this.chars.get(e.i); if (ch) { ch.recoil = 1; }
        if (e.i === me && this.fpOn) { this.kick = Math.max(this.kick, e.w === 0 ? 0.015 : 0.06); this.vm.kick = 1; this.vm.flash = 0.07; this.vm.fl.rotation.z = Math.random() * TAU; this.vm.fl.material.uniforms.uColor.value.set(c); }
        else { this.flash(e.x + e.dx * 0.3, e.y + e.dy * 0.3, e.z + e.dz * 0.3, e.w === 0 ? 1.0 : 1.7, c, 0.07); S.cone(e.x, e.y, e.z, e.dx, e.dy, e.dz, 4, [c, 0xffffff], 10, 0.03, 0.14, 0.3); }
        break;
      }
      case 'beam': {
        const b = this.beams.find(k => !k.visible) || this.beams[0]; const dx = e.x2 - e.x, dy = e.y2 - e.y, dz = e.z2 - e.z, L = Math.hypot(dx, dy, dz) || 1;
        b.visible = true; b.userData.t = 0.1; b.userData.w = 0.26; b.position.set(e.x2, e.y2, e.z2); b.lookAt(e.x2 + dx, e.y2 + dy, e.z2 + dz); b.scale.set(0.26, 0.26, L); b.material.uniforms.uLen.value = L;
        this.flash(e.x2, e.y2, e.z2, 0.9, 0x7dfff0, 0.09); S.cone(e.x2, e.y2, e.z2, -dx / L, -dy / L + 0.3, -dz / L, 4, [0x7dfff0, 0xffffff], 8, 0.03, 0.2, 0.9);
        if (e.i === me && this.fpOn) { this.vm.kick = Math.max(this.vm.kick, 0.4); this.vm.flash = 0.05; this.vm.fl.material.uniforms.uColor.value.set(0x7dfff0); }
        break;
      }
      case 'puff': { const c = W_COL[e.w] || 0xfff0a0; this.flash(e.x, e.y, e.z, 0.9, c, 0.09); S.burst(e.x, e.y, e.z, 9, [c, 0xffffff], 9, 0.035, 0.28, 14, 2, 0.05); B(e.x, e.y, e.z, 2, [c], 2, 0.2, 0.25, 0, true); break; }
      case 'bounce': S.burst(e.x, e.y, e.z, 6, [0xff9a3c, 0xffffff], 7, 0.035, 0.25, 14, 2, 0.05); break;
      case 'boom': { if (Math.random() < 0.6) this.word('boom', e.x, e.y + 1.2, e.z, 2.6);
        const k = e.fx, r = e.r, c1 = { anti: [0x6fd0ff, 0xbff0ff, 0xffffff], dance: [0xff4fd8, 0xffe66d, 0x6fd0ff, 0x7aff9a], quack: [0xffd93d, 0xffffff], pounce: [0xd0b080, 0xffffff] }[k];
        const cols = c1 || ({ 1: [0xff9a3c, 0xff6fa8, 0xffe66d], 2: [0x6fd0ff, 0xffffff, 0x9fe8ff], 7: [0xff4d6d, 0x57d86b, 0xffe66d], 9: [0x7bff6a, 0xc8ff9a] }[e.w] || [0xffa02a, 0xffe66d, 0xff5a2a]);
        B(e.x, e.y, e.z, 14, cols, r * 3, 0.5, 0.55, 2, true, 1.5, 1.8);
        if (!c1 || k === 'dance') B(e.x, e.y, e.z, 12, k === 'dance' ? cols : [0x3a3050, 0x5a4a70], r * 1.6, 1.2, -1, false, 1, 2);
        this.sphereWave(e.x, e.y, e.z, r * 1.15, cols[0], 0.38); this.ring(e.x, e.y, e.z, r * 1.3, cols[0], 0.5);
        this.flash(e.x, e.y, e.z, r * 2.6, cols[0], 0.16); S.burst(e.x, e.y, e.z, 30, [...cols, 0xffffff], r * 6, 0.06, 0.6, 12, 3, 0.06);
        if (e.w === 2) B(e.x, e.y + 0.5, e.z, 16, [0x6fd0ff], 9, 0.35, 0.8, 14, true, 6, 0.5);
        const d = near(e.x, e.y, e.z); this.shake = Math.max(this.shake, Math.max(0, 1 - d / 30) * (0.35 + r * 0.08));
        break;
      }
      case 'hit': { this.flash(e.x, e.y - 0.6, e.z, 0.8, 0xff5a7a, 0.08); S.burst(e.x, e.y - 0.6, e.z, 7, [0xffffff, 0xff5a7a, 0xffd23f], 8, 0.035, 0.26, 16, 2, 0.05); break; }
      case 'kill': { this.word('kill', e.x, e.y + 1.6, e.z, 2.2); const ch = this.chars.get(e.v); const col = ch ? ch.tint : 0xffffff; B(e.x, e.y, e.z, 36, [col, 0xffe66d, 0xffffff, 0xff4fd8, 0x7fe8ff], 9, 0.5, 1.4, 12, true, 4, 0.6); B(e.x, e.y, e.z, 14, [col, 0xffffff], 5, 1.0, 1.2, 8, false, 4, 0.5); this.sphereWave(e.x, e.y, e.z, 2.8, col, 0.35); this.flash(e.x, e.y, e.z, 3.2, col, 0.14); S.burst(e.x, e.y, e.z, 34, [col, 0xffffff, 0xffe66d], 14, 0.055, 0.7, 14, 4, 0.06); if (ch) { ch.corpse = { x: e.x, y: e.y - 1, z: e.z, vx: e.vx, vy: Math.max(e.vy, 2) + 6, vz: e.vz, t: 1.1, spin: (Math.random() - 0.5) * 14 }; } break; }
      case 'wjump': { S.cone(e.x - e.nx * 0.4, e.y - 0.6, e.z - e.nz * 0.4, e.nx, 0.2, e.nz, 12, [0xff9ad1, 0xffffff, 0x7fe8ff], 9, 0.04, 0.3, 0.8); this.ring(e.x, e.y, e.z, 1.3, 0xff9ad1, 0.35); B(e.x - e.nx * 0.4, e.y, e.z - e.nz * 0.4, 14, [0xffffff, 0xff9ad1], 5, 0.3, 0.4, 0, true); if (e.i === me) { this.fovPunch += 7; } break; }
      case 'mantle': B(e.x, e.y + 0.2, e.z, 8, [0xffffff, 0xcfe8ff], 3, 0.25, 0.35, 0, true); break;
      case 'jump': if (e.d) { this.ring(e.x, e.y + 0.1, e.z, 1.2, 0x9fe8ff, 0.35); B(e.x, e.y + 0.2, e.z, 10, [0xffffff, 0x9fe8ff], 4, 0.25, 0.35, 0, true); } else B(e.x, e.y + 0.1, e.z, 6, [0xe8dcc0], 2.5, 0.4, 0.4, 0, false, 0.5); break;
      case 'land': B(e.x, e.y + 0.1, e.z, 5, [0xe8dcc0], 2.5, 0.35, 0.35, 0, false, 0.4); break;
      case 'pad': this.flash(e.x, e.y + 0.6, e.z, 2.6, 0xff4fa3, 0.12); for (let i = 0; i < 14; i++) S.spark(e.x + (Math.random() - 0.5) * 2, e.y + 0.2, e.z + (Math.random() - 0.5) * 2, 0, 12 + Math.random() * 14, 0, 0.05, 0.45, i % 2 ? 0xff4fa3 : 0xffe66d, 0, 0, 0.08); this.ring(e.x, e.y + 0.2, e.z, 2, 0xff4fa3, 0.5); B(e.x, e.y + 0.3, e.z, 16, [0xff4fa3, 0xffe66d, 0xffffff], 5, 0.3, 0.6, 0, true, 6); break;
      case 'tp': for (const [x, y, z, c] of [[e.x, e.y, e.z, 0x2ec4ff], [e.x2, e.y2, e.z2, 0xff9f1c]]) { B(x, y, z, 8, [c, 0xffffff], 5, 0.35, 0.6, 0, true, 1); this.flash(x, y, z, 3, c, 0.14); S.burst(x, y, z, 22, [c, 0xffffff], 11, 0.045, 0.45, 0, 0, 0.07); this.ring(x, y - 0.8, z, 1.3, c, 0.45); this.sphereWave(x, y, z, 1.4, c, 0.25); } break;
      case 'spawn': for (let i = 0; i < 16; i++) { const an = i / 16 * TAU; S.spark(e.x + Math.cos(an) * 0.9, e.y + 0.1, e.z + Math.sin(an) * 0.9, 0, 6 + Math.random() * 8, 0, 0.04, 0.5, i % 2 ? 0x7fe8ff : 0xffffff, 0, 0, 0.09); } this.ring(e.x, e.y + 0.1, e.z, 1.6, 0xffffff, 0.6); B(e.x, e.y + 0.5, e.z, 20, [0xffffff, 0xffe66d, 0x7fe8ff], 3, 0.3, 0.9, 0, true, 5); break;
      case 'pick': S.burst(e.x, e.y + 1, e.z, 16, e.k === 105 ? [0xb06bff, 0xffffff] : e.k >= 100 ? [0x7fe8ff, 0xffffff] : [0xffd23f, 0xffffff], 9, 0.04, 0.45, 4, 5, 0.06); this.flash(e.x, e.y + 1, e.z, 2, e.k === 105 ? 0xb06bff : 0xffd23f, 0.12); if (e.i === me) this.screenFlash = e.k === 105 ? 1 : 0.4; B(e.x, e.y + 1, e.z, 6, e.k >= 100 ? [0x7fe8ff, 0xffffff] : [0xffd23f, 0xffffff], 5, 0.3, 0.6, 0, true, 3); this.ring(e.x, e.y + 0.3, e.z, 1.2, 0xffffff, 0.4); break;
      case 'drop': { S.burst(e.x, e.y + 0.3, e.z, 20, e.k === 105 ? [0xb06bff, 0xffffff] : [0xffd23f, 0xffffff], 10, 0.045, 0.5, 12, 5, 0.06); this.flash(e.x, e.y + 0.6, e.z, 3, e.k === 105 ? 0xb06bff : 0xffd23f, 0.14); B(e.x, e.y + 0.5, e.z, 8, e.k === 105 ? [0xb06bff, 0xffffff] : [0xffd23f, 0xffffff, 0x7fe8ff], 6, 0.4, 0.7, 4, true, 2); this.ring(e.x, e.y + 0.15, e.z, 2.2, e.k === 105 ? 0xb06bff : 0xffd23f, 0.6); this.sphereWave(e.x, e.y + 0.5, e.z, 1.6, 0xffffff, 0.25); const d = near(e.x, e.y, e.z); this.shake = Math.max(this.shake, Math.max(0, 1 - d / 22) * 0.25); break; }
      case 'pkback': B(e.x, e.y + 1, e.z, 8, [0xffffff], 2, 0.3, 0.5, 0, true, 2); break;
      case 'ab': {
        const c = [0x7fe8ff, 0xb06bff, 0x57e0ff][e.h];
        if (e.i === me) this.fovPunch += e.h === 0 ? 16 : e.h === 1 ? 10 : 4;
        B(e.x, e.y + 1, e.z, 14, [c, 0xffffff], 4, 0.35, 0.5, 0, true); this.ring(e.x, e.y + 0.2, e.z, 1.8, c, 0.4); break;
      }
      case 'mobdie': { const c = MOB_COL[e.t]; S.burst(e.x, e.y + e.r, e.z, 14 + e.r * 10, [c, 0xffffff], 8 + e.r * 4, 0.05, 0.55, 14, 4, 0.06); this.flash(e.x, e.y + e.r, e.z, 1.6 + e.r * 1.6, c, 0.13); B(e.x, e.y, e.z, 20 + e.r * 14, [c, 0xffffff, 0xffe66d], 4 + e.r * 3, 0.45 + e.r * 0.2, 0.9, 12, true, 4, 0.8); B(e.x, e.y, e.z, 8, [c], 5, 0.7 * (1 + e.r * 0.5), 0.7, 6, false, 3, 1); this.sphereWave(e.x, e.y, e.z, e.r * 2, c, 0.3); if (e.r > 1.2) this.shake = Math.max(this.shake, 0.4); break; }
      case 'mobspawn': B(e.x, e.y + 0.4, e.z, 12, [0xb06bff, 0xffffff], 4, 0.3, 0.6, 0, true, 3); this.ring(e.x, e.y + 0.1, e.z, 1.5, 0xb06bff, 0.5); break;
      case 'mobland': { B(e.x, e.y + 0.1, e.z, 6 + e.r * 6, [0xd8e8c0], 3 + e.r, 0.5, 0.45, 0, false, 0.5); if (e.r > 1.2) { this.ring(e.x, e.y + 0.1, e.z, e.r * 2.2, 0xffffff, 0.4); this.shake = Math.max(this.shake, Math.max(0, 1 - near(e.x, e.y, e.z) / 25) * 0.25); } break; }
      case 'thud': B(e.x, e.y + 0.1, e.z, 4, [0xe8dcc0], 2, 0.35, 0.3, 0, false); break;
      case 'shake': this.shake = Math.max(this.shake, 0.6); break;
      case 'fx': if (e.k === 'up') B(e.x, e.y, e.z, 1, [0xbff0ff], 1, 0.3, 0.6, -6, true); else if (e.k === 'anti') { const c = this.chars.get(e.i); if (c) B(c.g.position.x, c.g.position.y + 1, c.g.position.z, 14, [0xbff0ff, 0xb06bff], 4, 0.3, 0.8, 0, true); } break;
    }
  }
  /* ── кадр ── */
  setCamera(target, yaw, pitch, dt) {
    const cp = Math.cos(pitch), sp = Math.sin(pitch), fx = -Math.sin(yaw) * cp, fy = sp, fz = -Math.cos(yaw) * cp;
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const px = target.x, py = target.y + 1.55, pz = target.z;
    const dist = 4.6;
    let cx = px - fx * dist + rx * 1.0, cy = py - fy * dist + 0.35, cz = pz - fz * dist + rz * 1.0;
    // не пускаем камеру в стены
    let best = 1;
    for (const b of this.map.boxes) { const h = AR.segBox(px, py, pz, cx, cy, cz, b); if (h && h.t < best) best = h.t; }
    if (best < 1) { const t = Math.max(0.12, best - 0.06); cx = px + (cx - px) * t; cy = py + (cy - py) * t; cz = pz + (cz - pz) * t; }
    this.camPos.set(cx, cy, cz);
    this.shake = Math.max(0, this.shake - dt * 1.6); this.kick = Math.max(0, this.kick - dt * 0.6);
    const sh = this.shake * this.shake * 0.5;
    this.cam.position.set(cx + (Math.random() - 0.5) * sh, cy + (Math.random() - 0.5) * sh, cz + (Math.random() - 0.5) * sh);
    this.cam.rotation.order = 'YXZ'; this.cam.rotation.set(pitch + this.kick, yaw, 0);
    this.cur = { x: px, y: py, z: pz };
    const fov = this.fovBase + Math.min(8, Math.hypot(target.vx || 0, target.vz || 0) * 0.3) + this.shake * 6;
    if (Math.abs(this.cam.fov - fov) > 0.05) { this.cam.fov += (fov - this.cam.fov) * Math.min(1, dt * 8); this.cam.updateProjectionMatrix(); }
  }
  setCameraFP(t, yaw, pitch, dt) {
    const sp = Math.hypot(t.vx || 0, t.vz || 0);
    if (t.g) this.bobT += dt * sp * 0.75;
    const bob = t.g ? Math.sin(this.bobT * 2) * 0.035 * Math.min(1, sp / 8) : 0;
    this.eye = this.eye == null ? 1.55 : this.eye; this.eye += ((t.sl ? 0.8 : 1.55) - this.eye) * Math.min(1, dt * 14);
    // приземление: камера коротко проседает, тем сильнее, чем быстрее падали
    if (t.g && this.wasAir && this.lastVy < -6) this.dipV = -Math.min(2.6, -this.lastVy * 0.11);
    this.wasAir = !t.g; if (!t.g) this.lastVy = t.vy || 0;
    this.dipV = (this.dipV || 0) + (-(this.dip || 0) * 180 - (this.dipV || 0) * 16) * dt; this.dip = (this.dip || 0) + this.dipV * dt;
    const px = t.x, py = t.y + this.eye + bob + this.dip, pz = t.z;
    const rv = (t.vx || 0) * Math.cos(yaw) - (t.vz || 0) * Math.sin(yaw), roll = AR.clamp(-rv * 0.004, -0.05, 0.05) + (t.sl ? 0.03 : 0);
    this.wrRoll = (this.wrRoll || 0) + ((t.wr ? 0.16 * (rv > 0 ? 1 : -1) : 0) - (this.wrRoll || 0)) * Math.min(1, dt * 8);
    this.shake = Math.max(0, this.shake - dt * 1.6); this.kick = Math.max(0, this.kick - dt * 0.6);
    const sh = this.shake * this.shake * 0.4;
    this.cam.position.set(px + (Math.random() - 0.5) * sh, py + (Math.random() - 0.5) * sh, pz + (Math.random() - 0.5) * sh);
    this.cam.rotation.order = 'YXZ'; this.cam.rotation.set(pitch + this.kick * 0.6, yaw, roll + this.wrRoll);
    this.cur = { x: px, y: py, z: pz }; this.camPos.set(px, py, pz);
    this.speedFx += (AR.clamp((sp - 11.5) / 9, 0, 1) - this.speedFx) * Math.min(1, dt * 6);
    this.fovPunch *= Math.exp(-dt * 5);
    const fov = this.fovBase + Math.min(9, sp * 0.4) + this.fovPunch + this.shake * 5;
    if (Math.abs(this.cam.fov - fov) > 0.05) { this.cam.fov += (fov - this.cam.fov) * Math.min(1, dt * 12); this.cam.updateProjectionMatrix(); }
  }
  /* rs: { players:[], mobs:[], props:[], proj:[], me, fp } */
  render(rs, dt) {
    this.time += dt; const t = this.time;
    const me = rs.me;
    // игроки
    const seen = new Set();
    for (const p of rs.players) {
      seen.add(p.i);
      let c = this.chars.get(p.i);
      const tint = PLAYER_COLORS[p.col % PLAYER_COLORS.length];
      if (!c || c.hero !== p.hero || c.mr !== M.ready) { if (c) this.scene.remove(c.g); c = { mr: M.ready, g: buildChar(p.hero, tint), hero: p.hero, tint, phase: Math.random() * 6, recoil: 0, corpse: null, lastW: -1, spin: 0, lx: p.x, lz: p.z }; this.scene.add(c.g); this.chars.set(p.i, c); }
      this.animChar(c, p, dt, t, p.i === me);
    }
    for (const [id, c] of this.chars) if (!seen.has(id)) { this.scene.remove(c.g); this.chars.delete(id); }
    // слизни
    const sm = new Set();
    for (const m of rs.mobs) {
      sm.add(m[0]); let o = this.mobs.get(m[0]);
      if (!o) { o = { g: buildMob(m[1]), t: m[1] }; o.g.userData.prevY = m[3]; this.scene.add(o.g); this.mobs.set(m[0], o); }
      const u = o.g.userData; o.g.position.set(m[2], m[3], m[4]); o.g.rotation.y = m[6];
      const vy = (m[3] - u.prevY) / Math.max(dt, 0.001); u.prevY = m[3];
      const air = !m[8];
      let target = air ? 1 + Math.min(0.35, Math.abs(vy) * 0.03) : 1 + Math.sin(t * 4 + m[0]) * 0.05;
      if (u.wasAir && !air) u.sq = 0.4; u.wasAir = air; u.sq = Math.max(0, u.sq - dt * 2.5);
      const sy = target - u.sq * Math.sin(u.sq * 3.1), sxz = 1 / Math.sqrt(Math.max(0.5, sy));
      u.body.scale.set(u.r * sxz, u.r * 0.95 * sy, u.r * sxz); u.body.position.y = u.r * 0.95 * sy; u.face.position.y = u.r * 1.0 * sy; u.face.scale.set(sxz, 1, sxz);
      u.m.emissive.setHex(m[9] ? 0xffffff : (m[7] ? 0x3050ff : 0x000000));
      u.bar.visible = m[5] < 100; u.fg.scale.x = Math.max(0.01, m[5] / 100); u.fg.position.x = -0.55 * (1 - m[5] / 100); u.bar.quaternion.copy(this.cam.quaternion); u.bar.rotation.y -= 0; u.bar.quaternion.premultiply(o.g.quaternion.clone().invert());
    }
    for (const [id, o] of this.mobs) if (!sm.has(id)) { this.scene.remove(o.g); this.mobs.delete(id); }
    // пропы
    const sp = new Set();
    for (const p of rs.props) {
      sp.add(p[0]); let o = this.props.get(p[0]);
      if (!o) { o = { g: buildProp(p[1]), x: p[2], y: p[3], z: p[4], r: AR_PR[p[1]] }; this.scene.add(o.g); this.props.set(p[0], o); }
      const dx = p[2] - o.x, dz = p[4] - o.z; o.g.rotation.z -= dx / o.r; o.g.rotation.x += dz / o.r; o.g.rotation.y += (dx - dz) * 0.1;
      o.x = p[2]; o.y = p[3]; o.z = p[4]; o.g.position.set(p[2], p[3], p[4]);
    }
    for (const [id, o] of this.props) if (!sp.has(id)) { this.scene.remove(o.g); this.props.delete(id); }
    // снаряды
    const sj = new Set();
    for (const j of rs.proj) {
      sj.add(j[0]); let o = this.projs.get(j[0]);
      if (!o) { o = { g: buildProj(j[1]), w: j[1] }; this.scene.add(o.g); this.projs.set(j[0], o); }
      o.g.position.set(j[2], j[3], j[4]);
      const sp2 = Math.hypot(j[5], j[6], j[7]) || 1;
      const isBolt = o.w === 0 || o.w === 4 || o.w === 5 || o.w === 6 || o.w === 9;
      if (isBolt || o.w === 1) o.g.lookAt(j[2] + j[5], j[3] + j[6], j[4] + j[7]); else { o.g.rotation.x += dt * 5; o.g.rotation.y += dt * 4; }
      const tc = { 0: 0xffd23f, 1: 0xff9a3c, 2: 0x9fe8ff, 4: 0x6fd0ff, 5: 0xe0b8ff, 6: 0xcfe0ff, 7: 0xff7a9a, 8: 0xff4fd8, 9: 0x7bff6a }[o.w] || 0xffffff;
      if (!isBolt) { const L = Math.min(1.8, sp2 * 0.06); this.streaks.trail(j[2], j[3], j[4], -j[5] / sp2 * L, -j[6] / sp2 * L, -j[7] / sp2 * L, 0.2, 0.22, tc, 0.75); }
      if (Math.random() < (isBolt ? 0.35 : 0.7)) this.streaks.spark(j[2], j[3], j[4], (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 3, 0.03, 0.3, tc, 4, 1, 0.06);
    }
    for (const [id, o] of this.projs) if (!sj.has(id)) { this.scene.remove(o.g); this.projs.delete(id); }
    // ящики и предметы
    let di = 0;
    for (const p of this.dmap.values()) {
      const u = p.g.userData, f = p.fall || 0; di++;
      p.g.position.set(p.x, p.y + 1.1 + f * f * 9 + Math.sin(t * 2.4 + di) * (f > 0 ? 0 : 0.18), p.z);
      u.holder.rotation.y = t * 1.8 + di; u.ring.visible = f <= 0; u.ring.position.y = f > 0 ? -50 : -0.55; u.ring.scale.setScalar(1 + Math.sin(t * 3 + di) * 0.08);
      u.beam.material.uniforms.uOp.value = (f > 0 ? 1.1 : 0.55) + Math.sin(t * 3 + di) * 0.12;
      if (f > 0 && Math.random() < 0.8) this.glow.add(p.x + (Math.random() - 0.5) * 0.6, p.y + 1.1 + f * f * 9 + 0.8, p.z + (Math.random() - 0.5) * 0.6, 0, 2, 0, 0.5, 0.5, p.code === 105 ? 0xb06bff : 0xffd23f, 0.9, 0, 1);
    }
    // анимация карты
    for (const a of this.anim) {
      if (a.k === 'pad') { if (Math.random() < 0.35) { const an = Math.random() * TAU, rr = Math.random() * 1.1, sp = 9 + Math.random() * 9; this.streaks.spark(a.x + Math.cos(an) * rr, a.y + 0.2, a.z + Math.sin(an) * rr, a.vx * sp, a.vy * sp, a.vz * sp, 0.035, 0.55, Math.random() < 0.5 ? 0xff4fa3 : 0xffe66d, 0, 0, 0.07); } }
      else if (a.k === 'tele') {
        a.pg.rotation.y = Math.atan2(this.camPos.x - a.x, this.camPos.z - a.z); a.ring2.rotation.z = t * 1.3; a.ring2.scale.setScalar(1 + Math.sin(t * 3) * 0.04);
        if (Math.random() < 0.4) { const an = Math.random() * TAU, cx = Math.cos(a.pg.rotation.y), sx = -Math.sin(a.pg.rotation.y), R = 1.7, ox = Math.cos(an) * R, oy = Math.sin(an) * R; this.streaks.spark(a.x + ox * cx, a.y + 1.65 + oy, a.z + ox * sx, -ox * cx * 3.5, -oy * 3.5, -ox * sx * 3.5, 0.03, 0.4, a.c, 0, 0, 0.09); }
      }
      else if (a.k === 'grav') { if (Math.random() < 0.6) { const an = Math.random() * TAU, rr = Math.sqrt(Math.random()) * a.c.r; this.streaks.spark(a.c.x + Math.cos(an) * rr, a.c.y0 + 0.2 + Math.random() * 2, a.c.z + Math.sin(an) * rr, 0, 8 + Math.random() * 8, 0, 0.04, 1.1, Math.random() < 0.3 ? 0xffffff : 0x7fdcff, 0, 0, 0.08); } }
    }
    if (this.clouds) for (const c of this.clouds) { c.position.x += c.userData.sp * dt; if (c.position.x > 190) c.position.x = -190; }
    // эффекты-пулы
    for (const b of this.beams) if (b.visible) { b.userData.t -= dt; b.material.uniforms.uOp.value = Math.max(0, b.userData.t / 0.1); const k = 0.5 + 0.5 * Math.max(0, b.userData.t / 0.1); b.scale.x = b.scale.y = b.userData.w * k; if (b.userData.t <= 0) b.visible = false; }
    for (const f of this.flashes) if (f.visible) { const u = f.userData; u.t -= dt; const k = Math.max(0, u.t / u.max); f.material.uniforms.uOp.value = k; f.scale.setScalar(u.s * (1.5 - k * 0.5)); f.quaternion.copy(this.cam.quaternion); f.rotateZ(u.roll); if (u.t <= 0) f.visible = false; }
    if (this.words) for (const s of this.words) if (s.userData.t > 0) { const u = s.userData; u.t -= dt; const f = 1 - u.t / u.max, k = f < 0.18 ? f / 0.18 * 1.25 : f < 0.3 ? 1.25 - (f - 0.18) / 0.12 * 0.25 : 1; s.position.y += u.vy * dt * (1 - f); const d = Math.max(4, s.position.distanceTo(this.cam.position)), sz = u.size * k * Math.min(2.2, 0.55 + d * 0.06); s.scale.set(sz * 2, sz, 1); s.material.opacity = f > 0.75 ? (1 - f) / 0.25 : 1; if (u.t <= 0) s.visible = false; }
    for (const w of this.waves) if (w.visible) { const u = w.userData; u.t -= dt; const f = 1 - u.t / u.max; w.scale.setScalar(u.r * (0.15 + (1 - (1 - f) * (1 - f)) * 0.95)); w.material.uniforms.uOp.value = Math.max(0, 1 - f) * 0.9; if (u.t <= 0) w.visible = false; }
    for (const w of this.rings) if (w.visible) { const u = w.userData; u.t -= dt; const f = 1 - u.t / u.max; w.scale.setScalar(u.r * (0.2 + f)); w.material.opacity = Math.max(0, 0.8 * (1 - f)); if (u.t <= 0) w.visible = false; }
    this.glow.update(dt); this.soft.update(dt); this.streaks.update(dt); fxTime.value = t;
    this.hurt = Math.max(0, this.hurt - dt * 1.6); this.screenFlash = Math.max(0, this.screenFlash - dt * 3);
    // солнце и тени следуют за игроком
    const c = this.cur; this.sun.target.position.set(c.x, c.y - 2, c.z); this.sun.position.set(c.x + 30, c.y + 50, c.z + 20);
    this.sky.position.copy(this.camPos);
    if (this.neonTime) this.neonTime.value = this.time;
    this.adaptRes(dt);
    this.fpOn = !!rs.fp;
    if (this.post) this.post.begin(); else this.r.setRenderTarget(null);
    this.r.clear(); this.r.render(this.scene, this.cam);
    if (this.fpOn) { this.updateVM(dt, rs.fp); this.r.clearDepth(); this.r.render(this.vmScene, this.vmCam); } else this.speedFx *= 0.9;
    if (this.post) this.post.end(this.speedFx, this.hurt, this.screenFlash);
  }
  /* оружие и рука от первого лица */
  updateVM(dt, f) {
    const v = this.vm;
    if (f.hero !== v.hero) { if (v.arm) v.g.remove(v.arm); const col = HERO_COL[f.hero % 5], a = new THREE.Group(); at(a, mesh(geoBox, col, 0.15, 0.15, 0.8, 0.04), 0.02, -0.1, 0.38).rotation.set(0.1, -0.05, 0); at(a, mesh(geoSph, col, 0.11, 0.11, 0.11, 0.04), 0, -0.04, -0.06); v.arm = a; v.g.add(a); v.hero = f.hero; }
    if (f.w !== v.gunId || v.mr !== M.ready) { v.mr = M.ready; if (v.gun) v.g.remove(v.gun); v.gun = gunModel(f.w); v.gun.position.set(0, 0.02, -0.12); v.g.add(v.gun); v.gunId = f.w; v.swap = 1; }
    v.kick = Math.max(0, v.kick - dt * 8); v.swap = Math.max(0, v.swap - dt * 4.5); v.flash -= dt; v.fl.visible = v.flash > 0; { const ff = Math.max(0, v.flash / 0.07); v.fl.material.uniforms.uOp.value = ff; v.fl.scale.setScalar(0.75 + (1 - ff) * 0.5); }
    const run = f.g ? Math.min(1, f.sp / 8) : 0; v.bob += dt * f.sp * 0.8;
    v.spr = (v.spr || 0) + ((f.spr ? 1 : 0) - (v.spr || 0)) * Math.min(1, dt * 9); v.sld = (v.sld || 0) + ((f.sl ? 1 : 0) - (v.sld || 0)) * Math.min(1, dt * 10);
    const dy = Math.atan2(Math.sin(f.yaw - v.pyaw), Math.cos(f.yaw - v.pyaw)), dp = f.pitch - v.ppitch; v.pyaw = f.yaw; v.ppitch = f.pitch;
    v.sy += (AR.clamp(-dy * 6, -0.25, 0.25) - v.sy) * Math.min(1, dt * 10); v.sp += (AR.clamp(-dp * 6, -0.2, 0.2) - v.sp) * Math.min(1, dt * 10);
    // на спринте оружие опущено и раскачивается шире, в слайде завалено набок
    const sw = 1 + v.spr * 1.6;
    v.g.position.set(0.27 + Math.cos(v.bob) * 0.012 * run * sw - v.spr * 0.03, -0.26 + Math.abs(Math.sin(v.bob)) * 0.015 * run * sw - v.swap * v.swap * 0.45 + (f.g ? 0 : 0.015) - v.spr * 0.05 - v.sld * 0.03, -0.5 + v.kick * 0.1 + v.spr * 0.04);
    v.g.rotation.set(v.kick * 0.16 + v.sp - v.swap * 0.6 - v.spr * 0.16, v.sy + v.spr * 0.3, -v.sy * 0.5 + v.spr * 0.12 - v.sld * 0.5);
    v.fl.position.set(0, 0.05, -0.9);
  }
  word(kind, x, y, z, size) {
    if (this.lite) return; this.words = this.words || [];
    let s = this.words.find(w => w.userData.t <= 0);
    if (!s) { if (this.words.length >= 8) return; s = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false, transparent: true, fog: false })); s.renderOrder = 50; s.userData = { t: 0 }; this.scene.add(s); this.words.push(s); }
    const L = WORDS[kind], txt = L[(Math.random() * L.length) | 0], fill = ['#ff3d8b', '#ffe21f', '#27e0b0'][(Math.random() * 3) | 0];
    s.material.map = wordTexture(txt, fill); s.material.rotation = (Math.random() - 0.5) * 0.5; s.material.opacity = 1; s.visible = true;
    s.position.set(x, y, z); s.userData = { t: 0.75, max: 0.75, size: size || 2.2, vy: 1.6 };
  }
  floorUnder(x, y, z) { let fy = this.map.kill; for (const b of this.map.boxes) if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && b.y1 <= y + 0.6 && b.y1 > fy) fy = b.y1; return fy; }
  animCharM(c, p, dt, t, mine) {
    const g = c.g, P = g.userData, C = P.C, A = C.act, sp = Math.hypot(p.vx || 0, p.vz || 0), run = Math.min(1, sp / 7);
    const play = (n, ts, fade) => { const a = A[n] || A.idle; if (P.cur !== a) { a.reset(); a.setEffectiveWeight(1); a.fadeIn(fade == null ? 0.12 : fade); a.play(); if (P.cur) P.cur.fadeOut(fade == null ? 0.12 : fade); P.cur = a; } a.timeScale = ts || 1; };
    if (p.d) { // мёртв: падает и улетает от удара, в конце сжимается
      const k = c.corpse;
      if (k && k.t > 0) {
        k.t -= dt; k.vy -= 24 * dt; k.x += k.vx * dt; k.y += k.vy * dt; k.z += k.vz * dt; const fy = this.floorUnder(k.x, k.y + 1, k.z); if (k.y < fy && fy > this.map.kill + 1) { k.y = fy; k.vy = 0; k.vx *= 0.9; k.vz *= 0.9; }
        g.visible = true; g.position.set(k.x, k.y, k.z); g.scale.setScalar(Math.min(1, Math.max(0.01, k.t / 0.3))); P.rig.rotation.set(0, 0, 0); P.rig.position.set(0, 0, 0);
        P.ring.visible = false; P.blob.visible = false; P.shield.visible = false; P.anti.visible = false; if (A.hold) A.hold.setEffectiveWeight(0); P.gunMount.visible = false; play('die', 1.3, 0.05); C.mixer.update(dt);
      } else g.visible = false;
      return;
    }
    c.corpse = null; g.visible = !(mine && this.fpOn); g.scale.setScalar(1); P.rig.rotation.set(0, 0, 0); P.rig.position.set(0, 0, 0); P.ring.visible = true; P.blob.visible = true;
    if (P.head) P.head.scale.setScalar(this.chaosId === 2 ? 1.7 : 1);
    g.position.set(p.x, p.y, p.z); g.rotation.y = p.a;
    const fy = this.floorUnder(p.x, p.y, p.z);
    P.blob.position.y = fy - p.y + 0.03; P.ring.position.y = fy - p.y + 0.05; P.blob.scale.setScalar(Math.max(0.5, 1.1 - (p.y - fy) * 0.05));
    if (c.lastW !== p.w) { if (P.gun) P.gunMount.remove(P.gun); P.gun = gunModel(p.w); P.gunMount.add(P.gun); c.lastW = p.w; }
    c.recoil = Math.max(0, c.recoil - dt * 8);
    let hold = 1;
    if (p.e) { // танец: клип-жест плюс прыжки и вращение всей фигурки
      hold = 0; const e = p.e, T = t * 8 + c.phase;
      play(['emote-yes', 'attack-kick-right', 'emote-no', 'pick-up'][e - 1] || 'emote-yes', 1.4);
      if (e === 1) P.rig.position.y = Math.abs(Math.sin(T)) * 0.25; else if (e === 2) { P.rig.rotation.y = t * 7; P.rig.position.y = Math.abs(Math.sin(t * 4)) * 0.3; } else if (e === 3) P.rig.rotation.z = Math.sin(T * 0.5) * 0.25; else P.rig.position.y = Math.abs(Math.sin(T * 0.8)) * 0.7;
      if (Math.random() < 0.06) this.burst(p.x, p.y + 2.3, p.z, 1, [0xff4fd8, 0xffe66d, 0x7fe8ff], 2, 0.35, 0.8, -2, true, 1.5);
    } else if ((p.s & 512) && p.g) { play('sit', 1.6); P.rig.rotation.x = 0.35; P.rig.position.y = -0.1; }
    else if (!p.g) { if (p.s & 1024) { play('sprint', 1.3); P.rig.rotation.z = 0.3; } else play((p.vy || 0) > 1 ? 'jump' : 'fall', 1); }
    else if (sp > 4.2) { play('sprint', AR.clamp(sp / 8.5, 0.75, 1.7)); P.rig.rotation.x = -Math.min(0.2, sp * 0.015); }
    else if (sp > 0.7) play('walk', AR.clamp(sp / 2.6, 0.6, 1.8));
    else play('idle', 1);
    if (A.hold) A.hold.setEffectiveWeight(hold); P.gunMount.visible = hold > 0;
    C.mixer.update(dt);
    if (hold && P.arm) { _q.setFromAxisAngle(_ax, (p.b || 0) - c.recoil * 0.25); P.arm.quaternion.premultiply(_q); }
    if (P.head && !p.e) { _q.setFromAxisAngle(_ax, (p.b || 0) * 0.5); P.head.quaternion.premultiply(_q); }
    this.charFx(c, p, t, sp, run, mine);
  }
  animChar(c, p, dt, t, mine) {
    if (c.g.userData.m) return this.animCharM(c, p, dt, t, mine);
    const g = c.g, P = g.userData;
    const sp = Math.hypot(p.vx || 0, p.vz || 0);
    if (p.d) { // мёртв: кувыркаемся и исчезаем
      const k = c.corpse;
      if (k && k.t > 0) { k.t -= dt; k.vy -= 24 * dt; k.x += k.vx * dt; k.y += k.vy * dt; k.z += k.vz * dt; g.visible = true; g.position.set(k.x, k.y, k.z); g.rotation.set(0, g.rotation.y + k.spin * dt, 0); P.rig.rotation.x += k.spin * dt; P.rig.rotation.z += k.spin * dt * 0.6; g.scale.setScalar(Math.max(0.01, k.t / 1.1)); P.ring.visible = false; P.blob.visible = false; }
      else g.visible = false;
      return;
    }
    c.corpse = null; g.visible = !(mine && this.fpOn); P.head.scale.setScalar(this.chaosId === 2 ? 1.8 : 1); g.scale.setScalar(1); P.rig.rotation.set(0, 0, 0); P.ring.visible = true; P.blob.visible = true;
    g.position.set(p.x, p.y, p.z); g.rotation.y = p.a;
    // блоб-тень на полу
    let fy = this.map.kill; for (const b of this.map.boxes) if (p.x > b.x0 && p.x < b.x1 && p.z > b.z0 && p.z < b.z1 && b.y1 <= p.y + 0.6 && b.y1 > fy) fy = b.y1;
    P.blob.position.y = fy - p.y + 0.03; P.ring.position.y = fy - p.y + 0.05; P.blob.scale.setScalar(Math.max(0.5, 1.1 - (p.y - fy) * 0.05));
    // оружие в руке
    if (c.lastW !== p.w) { if (P.gun) P.gunMount.remove(P.gun); P.gun = gunModel(p.w); P.gun.position.z = -0.15; P.gunMount.add(P.gun); c.lastW = p.w; }
    // сброс позы
    P.hipL.rotation.set(0, 0, 0); P.hipR.rotation.set(0, 0, 0); P.shL.rotation.set(0, 0, 0); P.shR.rotation.set(0, 0, 0); P.torso.rotation.set(0, 0, 0); P.head.rotation.set(0, 0, 0); P.rig.position.set(0, 0, 0); P.gunMount.visible = true;
    if (P.tail) P.tail.rotation.set(0, Math.sin(t * 6 + c.phase) * 0.4, 0);
    c.phase += dt * Math.min(sp, 10) * 1.5;
    const ph = c.phase, run = Math.min(1, sp / 7);
    c.recoil = Math.max(0, c.recoil - dt * 8);
    const pitch = p.b;
    if (p.e) { // танец
      P.gunMount.visible = false; const e = p.e, T = t * 8 + c.phase;
      if (e === 1) { P.rig.position.y = Math.abs(Math.sin(T)) * 0.12; P.torso.rotation.z = Math.sin(T) * 0.25; P.hipL.rotation.z = Math.sin(T) * 0.3; P.hipR.rotation.z = Math.sin(T) * 0.3; P.shL.rotation.z = -1.2 + Math.sin(T) * 0.9; P.shR.rotation.z = 1.2 + Math.sin(T) * 0.9; P.shL.rotation.x = Math.sin(T * 2) * 0.5; P.shR.rotation.x = Math.sin(T * 2) * 0.5; P.head.rotation.z = Math.sin(T) * 0.2; }
      else if (e === 2) { P.rig.rotation.y = t * 7; P.shL.rotation.z = -2.6; P.shR.rotation.z = 2.6; P.rig.position.y = Math.abs(Math.sin(t * 4)) * 0.2; P.hipL.rotation.x = Math.sin(T) * 0.6; P.hipR.rotation.x = -Math.sin(T) * 0.6; }
      else if (e === 3) { const s = Math.floor(t * 4 + c.phase) % 4; P.torso.rotation.y = (s % 2 ? 1 : -1) * 0.5; P.shL.rotation.z = -1.57; P.shR.rotation.z = 1.57; P.shL.rotation.x = s < 2 ? 1.4 : 0; P.shR.rotation.x = s < 2 ? 0 : 1.4; P.head.rotation.y = (s % 2 ? -1 : 1) * 0.7; P.rig.position.y = (s % 2) * 0.05; P.hipL.rotation.z = s % 2 ? 0.3 : 0; P.hipR.rotation.z = s % 2 ? 0 : -0.3; }
      else { const j = Math.abs(Math.sin(T * 0.8)); P.rig.position.y = j * 0.7; P.shL.rotation.z = -2.5 + j; P.shR.rotation.z = 2.5 - j; P.hipL.rotation.x = -j * 0.8; P.hipR.rotation.x = j * 0.8; P.hipL.rotation.z = -0.3; P.hipR.rotation.z = 0.3; P.torso.rotation.z = Math.sin(T * 0.8) * 0.15; }
      if (Math.random() < 0.06) this.burst(p.x, p.y + 2.3, p.z, 1, [0xff4fd8, 0xffe66d, 0x7fe8ff], 2, 0.35, 0.8, -2, true, 1.5);
    } else if (!p.g) { // в воздухе
      P.hipL.rotation.x = 0.5; P.hipR.rotation.x = -0.3; P.shL.rotation.z = -0.8; P.shL.rotation.x = -0.4; P.torso.rotation.x = -0.1;
      P.shR.rotation.x = Math.PI / 2 + pitch; P.gunMount.rotation.x = pitch;
    } else {
      P.hipL.rotation.x = Math.sin(ph) * 0.9 * run; P.hipR.rotation.x = -Math.sin(ph) * 0.9 * run; P.shL.rotation.x = -Math.sin(ph) * 0.8 * run; P.shL.rotation.z = -0.08;
      P.torso.rotation.x = run * 0.12; P.rig.position.y = Math.abs(Math.sin(ph)) * 0.06 * run + Math.sin(t * 2.4 + c.phase) * 0.012 * (1 - run);
      P.shR.rotation.x = Math.PI / 2 + pitch; P.gunMount.rotation.x = pitch;
    }
    if (!p.e) { P.shR.rotation.x = Math.PI / 2 + pitch - c.recoil * 0.15; P.gunMount.rotation.x = pitch; P.gunMount.position.z = c.recoil * 0.12; P.head.rotation.x = -pitch * 0.5; }
    this.charFx(c, p, t, sp, run, mine);
  }
  charFx(c, p, t, sp, run, mine) {
    const g = c.g, P = g.userData;
    // состояния
    P.shield.visible = !!(p.s & 16); P.anti.visible = !!(p.s & 1); P.shield.scale.setScalar(1.35 + Math.sin(t * 6) * 0.04);
    if (p.s & 1) { P.rig.position.y += 0.2 + Math.sin(t * 3) * 0.1; P.rig.rotation.x = Math.sin(t * 2) * 0.3; P.rig.rotation.z = Math.cos(t * 1.7) * 0.3; }
    if (!(mine && this.fpOn)) g.visible = !(p.s & 32) || Math.floor(t * 8) % 2 === 0;
    if (p.s & 128) { for (let i = 0; i < 2; i++) this.streaks.spark(p.x + (Math.random() - 0.5) * 0.3, p.y + 0.75, p.z + (Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 2 - (p.vx || 0) * 0.2, -10 - Math.random() * 6, (Math.random() - 0.5) * 2 - (p.vz || 0) * 0.2, 0.06, 0.22, i ? 0xff9a3c : 0x7fe8ff, 0, 0, 0.05); }
    if ((p.s & 512) && p.g && sp > 4) { for (let i = 0; i < 2; i++) this.streaks.spark(p.x + (Math.random() - 0.5) * 0.5, p.y + 0.08, p.z + (Math.random() - 0.5) * 0.5, -(p.vx || 0) * 0.3 + (Math.random() - 0.5) * 3, 1.5 + Math.random() * 3, -(p.vz || 0) * 0.3 + (Math.random() - 0.5) * 3, 0.03, 0.25, i ? 0xffe66d : 0xff9a3c, 12, 1, 0.05); }
    if ((p.s & 1024) && Math.random() < 0.6) this.streaks.spark(p.x + (Math.random() - 0.5) * 0.9, p.y + 0.1 + Math.random() * 0.4, p.z + (Math.random() - 0.5) * 0.9, -(p.vx || 0) * 0.2, 1 + Math.random() * 2, -(p.vz || 0) * 0.2, 0.03, 0.25, 0x7fe8ff, 8, 1, 0.05);
    if ((p.s & 128) && Math.random() < 0.3) this.burst(p.x + (Math.random() - 0.5) * 0.4, p.y + 0.6, p.z + (Math.random() - 0.5) * 0.4, 1, [0xff9a3c, 0xffe66d], 2, 0.45, 0.35, -2, true, -3);
    if (p.s & 64) { if (Math.random() < 0.4) this.burst(p.x, p.y + 1, p.z, 1, [0xb06bff, 0xffffff], 2, 0.45, 0.5, -3, true, 1.5); if (P.torso) P.torso.scale.setScalar(1.12); } else if (P.torso) P.torso.scale.setScalar(1);
    if ((p.s & 2) && run > 0.3 && Math.random() < 0.6) this.burst(p.x, p.y + 0.3, p.z, 1, [0x6fd0ff, 0xffffff], 1, 0.3, 0.3, 0, true);
    if (p.s & 4 && !p.g && Math.random() < 0.5) this.burst(p.x, p.y + 0.1, p.z, 1, [0x8338ec, 0xffffff], 1, 0.28, 0.3, 0, true);
    if (p.s & 8 && Math.random() < 0.12) this.burst(p.x, p.y + 1, p.z, 1, [0xdfe6ff], 1, 0.25, 0.8, -1.5, true, 0.5);
  }
}
const AR_PR = [0.55, 0.6, 0.62, 0.5, 0.42, 0.6, 0.5];
