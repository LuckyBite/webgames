/* Куча Мала: 3D-вид. Логику игр не трогает: берёт тот же снимок состояния и рисует его three.js.
   Сцену каждой игры описывает функция PG.scenes[id](S, st) из games3d-*.js. Она вызывается каждый кадр
   и говорит «здесь ящик, здесь шар, здесь кукла игрока»; объекты переиспользуются по ключу.
   Куклы косметические: ведущий считает кружок, а руки, ноги и голова болтаются на верле-физике у каждого зрителя.
   Координаты сцен: x и z как x и y поля (0..100), y вверх. */
import * as THREE from '../vendor/three.module.min.js';

const PG = window.PG;
PG.scenes = PG.scenes || {};
const V = PG.v3 = { ok: false, on: false, labels: [], banner: null };
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const TAU = Math.PI * 2;

let renderer, scene, root, cam, W = 0, H = 0;
const BOX = new THREE.BoxGeometry(1, 1, 1), SPH = new THREE.SphereGeometry(1, 20, 14), CYL = new THREE.CylinderGeometry(1, 1, 1, 20),
      CONE = new THREE.ConeGeometry(1, 1, 16), DISC = new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2), RING = new THREE.RingGeometry(.82, 1, 32).rotateX(-Math.PI / 2);
const UP = new THREE.Vector3(0, 1, 0), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(),
      m4 = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
const colCache = new Map();
const col = c => { let k = colCache.get(c); if (!k) { k = new THREE.Color(c); colCache.set(c, k); } return k; };
const lam = c => new THREE.MeshLambertMaterial({ color: col(c).clone() });
const mk = (geo, c) => { const m = new THREE.Mesh(geo, lam(c)); m.userData.col = c; return m; };
const paint = (m, c) => { if (m.userData.col !== c) { m.material.color.copy(col(c)); m.userData.col = c; } };

/* ══════════════ кукла ══════════════ */
const K = 1.5;   // во сколько раз кукла крупнее базовых размеров
const PEL = 0, CH = 1, HD = 2, HL = 3, HR = 4, FL = 5, FR = 6, NP = 7;
const RAD = [1.4, 1.5, 1.9, .7, .7, .8, .8].map(r => r * K);
const LINKS = [[PEL, CH, 2.5], [CH, HD, 2.5], [CH, HL, 3.1], [CH, HR, 3.1], [PEL, FL, 2.9], [PEL, FR, 2.9]].map(l => [l[0], l[1], l[2] * K]);
const MINS = [[HD, PEL, 4.5], [HL, HR, 2.4], [FL, FR, 1.7], [HL, PEL, 2.2], [HR, PEL, 2.2], [FL, CH, 3.6], [FR, CH, 3.6], [HL, HD, 1.6], [HR, HD, 1.6]].map(l => [l[0], l[1], l[2] * K]);
const KPUP = [.5, .32, .17, .07, .07, .36, .36];   // насколько сильно часть тела тянется к позе: руки и голова болтаются
const tg = new Float32Array(NP * 3), loc = new Float32Array(NP * 3);

function pose(name, ph, s) {
  const sn = Math.sin(ph), cs = Math.cos(ph), L = loc;
  const set = (i, x, y, z) => { L[i * 3] = x; L[i * 3 + 1] = y; L[i * 3 + 2] = z; };
  set(PEL, 0, 3.3, 0); set(CH, 0, 5.8, 0); set(HD, 0, 8.3, 0); set(HL, -2.4, 4.3, .3); set(HR, 2.4, 4.3, .3); set(FL, -1, .6, 0); set(FR, 1, .6, 0);
  if (name === 'climb') {
    set(HL, -1.5, 9.4 + sn * 1.2, .9); set(HR, 1.5, 9.4 - sn * 1.2, .9); set(FL, -1.1, 1.2 - sn * .8, .8); set(FR, 1.1, 1.2 + sn * .8, .8);
  } else if (name === 'pull') {
    set(PEL, 0, 2.9, -.6 + sn * .25); set(CH, 0, 5, -2 + sn * .4); set(HD, 0, 7.2, -3 + sn * .5);
    set(HL, -.5, 5.2, 1.6); set(HR, .5, 5.2, 1.6); set(FL, -1.2, .6, 1.6); set(FR, 1.2, .6, 1);
  } else if (name === 'sit') {
    set(PEL, 0, 1.9, 0); set(CH, 0, 4.3, .2); set(HD, 0, 6.7 + sn * .15, .3); set(HL, -2.2, 2.6, .8); set(HR, 2.2, 2.6, .8); set(FL, -1.4, .6, 1.8); set(FR, 1.4, .6, 1.8);
  } else if (name === 'cheer') {
    const b = Math.abs(sn);
    set(PEL, 0, 3.3 + b * .9, 0); set(CH, 0, 5.8 + b * .9, 0); set(HD, 0, 8.3 + b * .9, 0); set(HL, -2.6, 9.4 + b, 0); set(HR, 2.6, 9.4 + b, 0);
  } else if (name === 'aim') {
    set(HR, 1.1, 6.3, 3.1); set(HL, -2.3, 4.6, .6);
  } else {   // стоит или бежит
    L[FL * 3 + 2] += sn * 2.2 * s; L[FL * 3 + 1] += Math.max(0, cs) * 1.5 * s;
    L[FR * 3 + 2] -= sn * 2.2 * s; L[FR * 3 + 1] += Math.max(0, -cs) * 1.5 * s;
    L[HL * 3 + 2] -= sn * 2.5 * s; L[HR * 3 + 2] += sn * 2.5 * s; L[HL * 3 + 1] += .5 * s; L[HR * 3 + 1] += .5 * s;
    const bob = Math.abs(sn) * .45 * s;
    L[PEL * 3 + 1] += bob; L[CH * 3 + 1] += bob; L[CH * 3 + 2] += 1 * s; L[HD * 3 + 1] += bob; L[HD * 3 + 2] += 1.6 * s;
  }
}

class Doll {
  constructor(c, dark) {
    this.p = new Float32Array(NP * 3); this.q = new Float32Array(NP * 3);
    this.fresh = true; this.yaw = 0; this.ph = Math.random() * 6; this.limpT = 0; this.wasLimp = false; this.rec = 1; this.lx = 0; this.lz = 0;
    this.o = {}; this.used = false; this.acc = '';
    const g = this.g = new THREE.Group();
    this.torso = mk(SPH, c); this.head = new THREE.Group(); this.head.scale.setScalar(K); this.skull = mk(SPH, c); this.skull.scale.setScalar(1.95); this.head.add(this.skull);
    for (const s of [-1, 1]) {
      const e = mk(SPH, '#ffffff'); e.scale.setScalar(.58); e.position.set(s * .72, .28, 1.58); this.head.add(e);
      const pu = mk(SPH, '#1b1b22'); pu.scale.setScalar(.3); pu.position.set(s * .72, .28, 2.06); this.head.add(pu);
    }
    this.arms = [mk(CYL, dark), mk(CYL, dark)]; this.legs = [mk(CYL, dark), mk(CYL, dark)];
    this.hands = [mk(SPH, c), mk(SPH, c)]; this.feet = [mk(SPH, dark), mk(SPH, dark)];
    this.shadow = new THREE.Mesh(DISC, new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: .22, depthWrite: false }));
    this.ring = new THREE.Mesh(RING, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .9, depthWrite: false })); this.ring.visible = false;
    g.add(this.torso, this.head, ...this.arms, ...this.legs, ...this.hands, ...this.feet, this.shadow, this.ring);
  }
  wear(acc) {
    if (this.acc === acc) return; this.acc = acc;
    if (this.extra) { this.head.remove(this.extra); this.extra = null; }
    if (!acc) return;
    const e = this.extra = new THREE.Group();
    if (acc === 'hat') {
      const brim = mk(CYL, '#6b4423'); brim.scale.set(2.9, .25, 2.9); brim.position.y = 1.45;
      const top = mk(CYL, '#7a4f2a'); top.scale.set(1.5, 1.3, 1.5); top.position.y = 2.1; e.add(brim, top);
    } else if (acc === 'hen') {
      const comb = mk(SPH, '#e8413c'); comb.scale.set(.5, .9, 1.1); comb.position.y = 2.2;
      const beak = mk(CONE, '#ff9a2e'); beak.scale.set(.55, 1.3, .55); beak.rotation.x = Math.PI / 2; beak.position.set(0, -.35, 2.3); e.add(comb, beak);
    }
    this.head.add(e);
  }
  // мгновенный толчок: скорость хранится как разница текущей и прошлой позиции
  kick(vx, vy, vz, parts, dt) { for (const i of parts) { this.q[i * 3] -= vx * dt; this.q[i * 3 + 1] -= vy * dt; this.q[i * 3 + 2] -= vz * dt; } }
  targets(o) {
    const bx = o.x - 50, bz = o.z - 50, by = o.y || 0, f = this.yaw, sx = Math.sin(f), cz = Math.cos(f);
    for (let i = 0; i < NP; i++) {
      const lx = loc[i * 3] * K, ly = loc[i * 3 + 1] * K, lz = loc[i * 3 + 2] * K;
      tg[i * 3] = bx + cz * lx + sx * lz; tg[i * 3 + 1] = by + ly; tg[i * 3 + 2] = bz - sx * lx + cz * lz;
    }
  }
  update(dt) {
    const o = this.o, p = this.p, q = this.q, bx = o.x - 50, bz = o.z - 50;
    let mx = bx - this.lx, mz = bz - this.lz; const moved = Math.hypot(mx, mz);
    if (this.fresh || moved > 45) {   // появилась или телепортировалась: ставим сразу в позу
      this.fresh = false; this.limpT = 0; this.rec = 1;
      if (o.dx || o.dy) this.yaw = Math.atan2(o.dx, o.dy);
      pose(o.pose || 'run', 0, 0); this.targets(o); p.set(tg); q.set(tg); mx = mz = 0;
    }
    this.lx = bx; this.lz = bz;
    let want = this.yaw;
    if (o.dx || o.dy) want = Math.atan2(o.dx, o.dy); else if (moved > .05) want = Math.atan2(mx, mz);
    let d = want - this.yaw; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU;
    this.yaw += d * (1 - Math.exp(-12 * dt));
    const sp = clamp(moved / Math.max(dt, .001) / 30, 0, 1);
    this.ph = o.ph != null ? o.ph : this.ph + moved * .5 + (o.pose && o.pose !== 'run' ? dt * 7 : 0);
    pose(o.pose || 'run', this.ph, sp); this.targets(o);

    this.limpT = Math.max(0, this.limpT - dt);
    const limp = !!o.limp || this.limpT > 0;
    if (limp && !this.wasLimp) for (let i = 0; i < NP * 3; i++) q[i] -= (Math.random() - .5) * 14 * dt;   // чтобы падала каждый раз по-разному
    if (!limp && this.wasLimp) this.rec = 0;
    this.wasLimp = limp; this.rec = Math.min(1, this.rec + dt / .45);
    const floor = o.floor || 0, sub = 2, hdt = dt / sub, damp = limp ? .992 : .88, kf = Math.min(1, hdt * 60);
    for (let s = 0; s < sub; s++) {
      for (let i = 0; i < NP; i++) {
        const a = i * 3, g = limp ? 115 : (i === HL || i === HR ? 34 : 0);
        for (let k = 0; k < 3; k++) { const v = (p[a + k] - q[a + k]) * damp; q[a + k] = p[a + k]; p[a + k] += v; }
        p[a + 1] -= g * hdt * hdt;
        if (!limp) { const K = KPUP[i] * kf * this.rec; for (let k = 0; k < 3; k++) p[a + k] += (tg[a + k] - p[a + k]) * K; }
      }
      if (limp && !o.free) {   // тряпичная кукла волочится за своим кружком, если уехала далеко
        const dx = bx - p[0], dz = bz - p[2], dd = Math.hypot(dx, dz);
        if (dd > 7 * K) { const k = .05 * kf; for (let i = 0; i < NP; i++) { p[i * 3] += dx * k; p[i * 3 + 2] += dz * k; } }
      }
      for (let it = 0; it < 3; it++) {
        for (const [a, b, len] of LINKS) this.link(a, b, len, 0);
        for (const [a, b, len] of MINS) this.link(a, b, len, 1);
      }
      for (let i = 0; i < NP; i++) {
        const a = i * 3, fy = floor + RAD[i] * .7;
        if (p[a + 1] < fy) { p[a + 1] = fy; if (limp) { q[a] += (p[a] - q[a]) * .3; q[a + 2] += (p[a + 2] - q[a + 2]) * .3; } }
      }
    }
    this.draw(floor, o);
  }
  link(a, b, len, minOnly) {
    const p = this.p, A = a * 3, B = b * 3; let dx = p[B] - p[A], dy = p[B + 1] - p[A + 1], dz = p[B + 2] - p[A + 2];
    let d = Math.hypot(dx, dy, dz); if (minOnly && d >= len) return;
    if (d < 1e-4) { dy = 1; d = 1; }
    const k = (d - len) / d * .5; dx *= k; dy *= k; dz *= k;
    p[A] += dx; p[A + 1] += dy; p[A + 2] += dz; p[B] -= dx; p[B + 1] -= dy; p[B + 2] -= dz;
  }
  limb(m, ax, ay, az, i, r) {
    const p = this.p; v1.set(ax, ay, az); v2.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
    const len = v1.distanceTo(v2) || .01;
    m.position.copy(v1).add(v2).multiplyScalar(.5); m.scale.set(r, len, r);
    m.quaternion.setFromUnitVectors(UP, v2.sub(v1).divideScalar(len));
  }
  draw(floor, o) {
    const p = this.p, sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), rx = cy, rz = -sy;
    q2.setFromAxisAngle(UP, this.yaw);
    v1.set(p[3] - p[0], p[4] - p[1], p[5] - p[2]); const sl = v1.length() || 1;
    this.torso.position.set((p[0] + p[3]) / 2, (p[1] + p[4]) / 2, (p[2] + p[5]) / 2);
    this.torso.scale.set(1.8 * K, sl / 2 + 1.3 * K, 1.5 * K);
    this.torso.quaternion.setFromUnitVectors(UP, v1.divideScalar(sl)).multiply(q2);
    v1.set(p[6] - p[3], p[7] - p[4], p[8] - p[5]).normalize();
    this.head.position.set(p[6], p[7], p[8]); this.head.quaternion.setFromUnitVectors(UP, v1).multiply(q2);
    for (let k = 0; k < 2; k++) {
      const s = k ? 1 : -1, hi = k ? HR : HL, fi = k ? FR : FL;
      this.limb(this.arms[k], p[3] + rx * 1.35 * K * s, p[4] + .3 * K, p[5] + rz * 1.35 * K * s, hi, .5 * K);
      this.limb(this.legs[k], p[0] + rx * .8 * K * s, p[1] - .5 * K, p[2] + rz * .8 * K * s, fi, .58 * K);
      this.hands[k].position.set(p[hi * 3], p[hi * 3 + 1], p[hi * 3 + 2]); this.hands[k].scale.setScalar(.72 * K);
      this.feet[k].position.set(p[fi * 3], p[fi * 3 + 1], p[fi * 3 + 2]); this.feet[k].scale.set(.85 * K, .7 * K, 1.15 * K); this.feet[k].quaternion.copy(q2);
    }
    const hgt = clamp((p[1] - floor - 3 * K) / 22, 0, .7);
    this.shadow.visible = !o.noShadow && p[1] > floor - 1;
    this.shadow.position.set(p[0], floor + .08, p[2]); this.shadow.scale.setScalar(2.6 * K * (1 - hgt));
    this.ring.visible = !!o.me && p[1] > floor - 1; this.ring.position.set(p[0], floor + .12, p[2]); this.ring.scale.setScalar(3.6 * K);
  }
}

/* ══════════════ пул объектов сцены ══════════════ */
const pool = new Map(), dolls = new Map(), sparks = [];
let sparkMesh = null, sceneKey = '', lastEv = 0, lastT = 0, C = null, rect = { x: 0, y: 0, w: 1, h: 1 };
const want = { x: 50, y: 0, z: 50, pitch: 52, dist: 0, fit: null, fov: 35 }, cur = { x: 50, y: 0, z: 50, pitch: 52, dist: 150, snap: true };
let sky = '#171b2b', tilt = 0, pickKind = 'ground', pickVal = 0, pend = [];

function get(key, make) {
  let o = pool.get(key);
  if (!o) { o = make(); root.add(o); pool.set(key, o); }
  o.userData.used = true; o.visible = true; return o;
}
function reset() {
  for (const o of pool.values()) { root.remove(o); if (o.isInstancedMesh) o.dispose(); if (o.material) o.material.dispose(); }
  pool.clear();
  for (const d of dolls.values()) root.remove(d.g);
  dolls.clear(); sparks.length = 0; lastEv = 0; cur.snap = true;
}
const DEF_FIT = [[0, 0, 0], [100, 0, 0], [0, 0, 100], [100, 0, 100], [0, 12, 0], [100, 12, 0]];

/* ── то, что видит функция сцены ── */
const S = {
  ev: [], t: 0, dt: 0, me: 0,
  P(id) { const p = C.player(id), k = PG.COL[p.c % 8]; return { name: p.name, col: k.c, dark: k.d }; },
  sky(c) { sky = c; },
  tilt(a) { tilt = a; },
  cam(o) { want.x = o.x == null ? 50 : o.x; want.y = o.y || 0; want.z = o.z == null ? 50 : o.z; want.pitch = o.pitch || 52; want.dist = o.dist || 0; want.fit = o.fit || null; },
  pick(kind, val) { pickKind = kind; pickVal = val || 0; },
  ground(c, y) { const m = get('ground', () => mk(new THREE.PlaneGeometry(900, 900).rotateX(-Math.PI / 2), c)); m.position.y = y || 0; paint(m, c); },
  box(key, x, y, z, w, h, d, c, o) {
    const m = get('b:' + key, () => mk(BOX, c)); m.position.set(x - 50, y + h / 2, z - 50); m.scale.set(w, h, d);
    m.rotation.set(o && o.rx || 0, o && o.ry || 0, o && o.rz || 0); paint(m, c);
  },
  ball(key, x, y, z, r, c, o) {
    const m = get('s:' + key, () => mk(SPH, c)); m.position.set(x - 50, y, z - 50);
    m.scale.set(r * (o && o.sx || 1), r * (o && o.sy || 1), r * (o && o.sz || 1)); m.rotation.y = o && o.ry || 0; paint(m, c);
  },
  cyl(key, x, y, z, r, h, c, o) {
    const m = get('c:' + key, () => mk(o && o.cone ? CONE : CYL, c)); m.position.set(x - 50, y + h / 2, z - 50); m.scale.set(r, h, r);
    m.rotation.set(o && o.rx || 0, 0, o && o.rz || 0); paint(m, c);
  },
  // цилиндр между двумя точками: канаты, палки, флагштоки
  rope(key, x1, y1, z1, x2, y2, z2, r, c) {
    const m = get('r:' + key, () => mk(CYL, c)); v1.set(x1 - 50, y1, z1 - 50); v2.set(x2 - 50, y2, z2 - 50);
    const len = v1.distanceTo(v2) || .01; m.position.copy(v1).add(v2).multiplyScalar(.5); m.scale.set(r, len, r);
    m.quaternion.setFromUnitVectors(UP, v2.sub(v1).divideScalar(len)); paint(m, c);
  },
  disc(key, x, y, z, r, c, opacity) {
    const m = get('d:' + key, () => new THREE.Mesh(DISC, new THREE.MeshBasicMaterial({ color: col(c).clone(), transparent: true, depthWrite: false })));
    m.position.set(x - 50, y, z - 50); m.scale.setScalar(r); m.material.opacity = opacity == null ? 1 : opacity; paint(m, c);
  },
  // сетка n на n плиток; cols[k] цвет клетки или 0 (тогда base)
  tiles(key, n, cols, o) {
    o = o || {}; const cell = 100 / n, h = o.h || 1, gap = o.gap == null ? .94 : o.gap;
    const m = get('t:' + key, () => {
      const im = new THREE.InstancedMesh(BOX, new THREE.MeshLambertMaterial({ color: 0xffffff }), n * n);
      for (let k = 0; k < n * n; k++) {
        m4.compose(v1.set((k % n + .5) * cell - 50, (o.y || 0) - h / 2, ((k / n | 0) + .5) * cell - 50), q1.identity(), v2.set(cell * gap, h, cell * gap));
        im.setMatrixAt(k, m4); im.setColorAt(k, col(o.base || '#ffffff'));
      }
      im.userData.prev = new Array(n * n).fill(null); return im;
    });
    const prev = m.userData.prev; let ch = false;
    for (let k = 0; k < n * n; k++) { const c = cols[k] || o.base || '#ffffff'; if (prev[k] !== c) { prev[k] = c; m.setColorAt(k, col(c)); ch = true; } }
    if (ch) m.instanceColor.needsUpdate = true;
  },
  // много одинаковых мелочей: items = [[x, y, z, r, цвет, сплющивание по y], ...]; shape: 'ball' | 'box' | 'flat'
  dots(key, items, shape) {
    const cap = 400;
    const m = get('i:' + key, () => { const im = new THREE.InstancedMesh(shape === 'box' ? BOX : SPH, new THREE.MeshLambertMaterial({ color: 0xffffff }), cap); im.frustumCulled = false; return im; });
    const n = Math.min(cap, items.length);
    for (let k = 0; k < n; k++) {
      const it = items[k], r = it[3], sy = shape === 'flat' ? .12 : it[5] || 1;
      m4.compose(v1.set(it[0] - 50, it[1], it[2] - 50), q1.identity(), shape === 'box' ? v2.set(r * 2, r * 2 * sy, r * 2) : v2.set(r, r * sy, r));
      m.setMatrixAt(k, m4); m.setColorAt(k, col(it[4]));
    }
    m.count = n; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
  },
  /* кукла игрока. o: dx, dy куда смотрит; y высота ног над землёй; floor уровень пола; pose 'run' | 'climb' | 'pull' | 'sit' | 'cheer' | 'aim';
     ph фаза анимации; limp тряпичный режим; acc 'hat' | 'hen'; label подпись вместо имени (false убирает); sub вторая строка подписи */
  doll(id, x, z, o) {
    let d = dolls.get(id);
    if (!d) { const P = S.P(id); d = new Doll(P.col, P.dark); dolls.set(id, d); root.add(d.g); }
    d.used = true; d.g.visible = true; d.o = Object.assign({ x, z, me: id === S.me }, o); d.wear(d.o.acc || '');
  },
  fling(id, vx, vy, vz, sec) { const d = dolls.get(id); if (d) { d.limpT = Math.max(d.limpT, sec || 1.2); d.kick(vx, vy, vz, [0, 1, 2, 3, 4, 5, 6], 1 / 60); d.kick(vx * .5, vy * .6, vz * .5, [HD, CH], 1 / 60); } },
  jolt(id, vx, vy, vz) { const d = dolls.get(id); if (d) d.kick(vx, vy, vz, [CH, HD, HL, HR], 1 / 60); },
  joltNear(x, z, pow) {
    for (const d of dolls.values()) {
      const dx = d.p[0] - (x - 50), dz = d.p[2] - (z - 50), dd = Math.hypot(dx, dz);
      if (d.used && dd < 9 * K) d.kick(dx / (dd || 1) * pow, pow * .4, dz / (dd || 1) * pow, [CH, HD, HL, HR], 1 / 60);
    }
  },
  burst(x, y, z, c, n, pow) {
    for (let k = 0; k < (n || 10) && sparks.length < 160; k++) {
      const a = Math.random() * TAU, u = Math.random() * (pow || 20);
      sparks.push({ x: x - 50, y, z: z - 50, vx: Math.cos(a) * u, vy: (pow || 20) * (.5 + Math.random()), vz: Math.sin(a) * u, life: .6 + Math.random() * .5, c, r: .5 + Math.random() * .6 });
    }
  },
  label(text, x, y, z, o) { pend.push({ t: String(text), x: x - 50, y, z: z - 50, size: o && o.size || 13, col: o && o.col || '#fff' }); },
  banner(text, c, sub) { V.banner = { t: String(text), col: c || '#fff', sub: sub || '' }; },
};

function applyCam(dt) {
  root.rotation.x = tilt; root.updateMatrixWorld(true);
  cam.fov = want.fov; cam.aspect = rect.w / rect.h; cam.updateProjectionMatrix();
  const place = (x, y, z, pitch, dist) => {
    v1.set(x - 50, y, z - 50); root.localToWorld(v1);
    const a = pitch * Math.PI / 180;
    cam.position.set(v1.x, v1.y + Math.sin(a) * dist, v1.z + Math.cos(a) * dist); cam.lookAt(v1); cam.updateMatrixWorld(true);
  };
  let dist = want.dist * (cam.aspect < 1 ? Math.pow(1 / cam.aspect, .7) : 1);   // в узком портрете камера-преследователь отходит дальше
  if (!dist) {   // подбираем дистанцию, чтобы нужные точки влезли в кадр
    dist = 150; const pts = want.fit || DEF_FIT;
    for (let it = 0; it < 7; it++) {
      place(want.x, want.y, want.z, want.pitch, dist); let m = 0;
      for (const q of pts) { v2.set(q[0] - 50, q[1], q[2] - 50); root.localToWorld(v2); v2.project(cam); m = Math.max(m, Math.abs(v2.x) / .93, Math.abs(v2.y) / .9); }
      dist = clamp(dist * (m > 1 ? m : .5 + m * .5), 20, 900);
    }
  }
  const k = cur.snap ? 1 : 1 - Math.exp(-7 * dt); cur.snap = false;
  cur.x += (want.x - cur.x) * k; cur.y += (want.y - cur.y) * k; cur.z += (want.z - cur.z) * k;
  cur.pitch += (want.pitch - cur.pitch) * k; cur.dist += (dist - cur.dist) * k;
  place(cur.x, cur.y, cur.z, cur.pitch, cur.dist);
}
function project(x, y, z) {
  v1.set(x, y, z); root.localToWorld(v1); v1.project(cam);
  return v1.z > 1 ? null : { x: rect.x + (v1.x * .5 + .5) * rect.w, y: rect.y + (-v1.y * .5 + .5) * rect.h };
}

V.init = canvas => {
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.autoClear = false;
    scene = new THREE.Scene(); root = new THREE.Group(); scene.add(root);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x7c86a8, 1.5));
    const sun = new THREE.DirectionalLight(0xffffff, 1.5); sun.position.set(30, 90, 50); scene.add(sun);
    cam = new THREE.PerspectiveCamera(35, 1, 1, 3000);
    sparkMesh = new THREE.InstancedMesh(SPH, new THREE.MeshBasicMaterial({ color: 0xffffff }), 160); sparkMesh.frustumCulled = false; sparkMesh.count = 0; root.add(sparkMesh);
    V.ok = true;
  } catch (e) { console.warn('3D недоступно, остаёмся в 2D', e); V.ok = false; }
};
V.size = (w, h, dpr) => { if (w !== W || h !== H || renderer.getPixelRatio() !== dpr) { W = w; H = h; renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); } };
V.rect = L => L.land ? { x: L.ax, y: 6, w: L.S, h: L.H - 12 } : { x: 0, y: 84, w: L.W, h: Math.max(60, L.H - 84) };

// Рисует кадр. Возвращает false, если 3D-сцены для этой игры нет: тогда страница рисует её по-старому в 2D.
V.render = (client, now, L) => {
  C = client; V.labels = []; V.banner = null;
  const r = C.room, fn = r && PG.scenes[r.game], st = fn && C.view(now);
  renderer.setScissorTest(false); renderer.setClearColor(0, 0); renderer.clear();
  if (!st || !C.cur || C.cur.g !== r.game) { V.on = false; return false; }
  const key = r.game + ':' + r.round + ':' + r.code;
  if (key !== sceneKey) { sceneKey = key; reset(); lastT = now; }
  const dt = clamp((now - lastT) / 1000, 0, .05); lastT = now;
  rect = V.rect(L);
  for (const o of pool.values()) o.userData.used = false;
  for (const d of dolls.values()) d.used = false;
  S.ev = []; for (const f of C.fx) if (f.e[0] > lastEv) { lastEv = f.e[0]; S.ev.push(f.e); }
  S.t = now / 1000; S.dt = dt; S.me = C.me; pend = [];
  sky = '#9fd4ff'; tilt = 0; pickKind = 'ground'; pickVal = 0; S.cam({});
  try { fn(S, st); } catch (e) { if (V.err !== key) { V.err = key; console.error('сцена ' + r.game, e); } V.on = false; return false; }
  for (const o of pool.values()) if (!o.userData.used) o.visible = false;
  for (const d of dolls.values()) { if (d.used) d.update(dt); else d.g.visible = false; }
  let n = 0;
  for (let k = sparks.length - 1; k >= 0; k--) {
    const s = sparks[k]; s.life -= dt; if (s.life <= 0) { sparks.splice(k, 1); continue; }
    s.vy -= 70 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
    m4.compose(v1.set(s.x, s.y, s.z), q1.identity(), v2.setScalar(s.r * Math.min(1, s.life * 3))); sparkMesh.setMatrixAt(n, m4); sparkMesh.setColorAt(n, col(s.c)); n++;
  }
  sparkMesh.count = n; sparkMesh.instanceMatrix.needsUpdate = true; if (sparkMesh.instanceColor) sparkMesh.instanceColor.needsUpdate = true;
  applyCam(dt);
  renderer.setScissorTest(true);
  renderer.setViewport(rect.x, H - rect.y - rect.h, rect.w, rect.h); renderer.setScissor(rect.x, H - rect.y - rect.h, rect.w, rect.h);
  renderer.setClearColor(col(sky), 1); renderer.clear(); renderer.render(scene, cam);
  for (const [id, d] of dolls) {   // имена над головами
    if (!d.used || d.o.label === false) continue;
    const s = project(d.p[6], d.p[7] + 3.2 * K, d.p[8]); if (!s) continue;
    V.labels.push({ t: d.o.label || S.P(id).name, x: s.x, y: s.y, size: 12, col: id === S.me ? '#fff' : '#e3e8f8' });
    if (d.o.sub) V.labels.push({ t: d.o.sub, x: s.x, y: s.y - 15, size: 13, col: d.o.subCol || '#ffd84a' });
  }
  // имена в толпе не должны слипаться: тот, что правее и налез, уезжает выше
  V.labels.sort((a, b) => a.x - b.x);
  for (let i = 1; i < V.labels.length; i++) for (let j = Math.max(0, i - 4); j < i; j++) {
    const a = V.labels[j], b = V.labels[i], wa = a.t.length * a.size * .3, wb = b.t.length * b.size * .3;
    if (b.x - a.x < wa + wb + 2 && Math.abs(b.y - a.y) < 13) b.y = a.y - 14;
  }
  for (const q of pend) { const s = project(q.x, q.y, q.z); if (s) V.labels.push({ t: q.t, x: s.x, y: s.y, size: q.size, col: q.col }); }
  V.on = true; return true;
};

// Куда на поле попал палец. Нужно играм, где важно место нажатия (канаты).
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), inv = new THREE.Matrix4(), plane = new THREE.Plane();
V.pick = (cx, cy) => {
  if (!V.on) return null;
  ndc.set((cx - rect.x) / rect.w * 2 - 1, -((cy - rect.y) / rect.h * 2 - 1)); ray.setFromCamera(ndc, cam);
  inv.copy(root.matrixWorld).invert(); ray.ray.applyMatrix4(inv);
  if (pickKind === 'wall') plane.set(v1.set(0, 0, 1), -(pickVal - 50)); else plane.set(v1.set(0, 1, 0), 0);
  const hit = ray.ray.intersectPlane(plane, v2); if (!hit) return null;
  return pickKind === 'wall' ? { x: hit.x + 50, y: hit.y } : { x: hit.x + 50, y: hit.z + 50 };
};

V.dbg = () => ({ cam: cam.position.toArray().map(n => +n.toFixed(1)), cur: Object.assign({}, cur), rect, n: pool.size, dolls: dolls.size, vis: [...pool.values()].filter(o => o.visible).length, W, H });
const glc = document.getElementById('gl');
if (glc && !/[?&]2d=1/.test(location.search)) V.init(glc);
