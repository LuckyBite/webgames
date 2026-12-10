// Люди: сотрудник (аватар для изометрии и камер), тело погибшего, служащие в окошках офиса.
// Все смотрят в -Z, начало координат на полу под ногами.
// Здесь же общий набор для фигур: сборщик геометрии, кольца, трубы, голова, кисть, малые текстуры.
// Детали лепятся в осях «вперёд +X, вверх +Y, вправо +Z» и поворачиваются в -Z при сборке.
import * as THREE from 'three';

const DEG = Math.PI / 180;
const HAND_TILT = 0.2;       // наклон фонарика вниз, рад (как в js/rig.js)

// ====================================================================
// ГПСЧ и мелочи
// ====================================================================
export function rng32(seed) {
  let a = seed | 0;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const mulc = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
export const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm3 = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const centroid = (r) => { const c = [0, 0, 0]; for (const p of r) { c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; } return mul3(c, 1 / r.length); };
export const vec = { sub3, add3, mul3, dot3, cross3, norm3 };

// ====================================================================
// Малые текстуры: буфер с окном атласа
// ====================================================================
export class Paint {
  constructor(w, h, seed = 1) {
    this.w = w; this.h = h;
    this.d = new Float32Array(w * h * 3);
    this.rnd = rng32(seed);
    this.win(0, 0, w, h);
  }
  // окно: дальше координаты от его угла, всё за краем обрезается
  win(x, y, w, h) { this.ox = x; this.oy = y; this.cw = w; this.ch = h; return this; }
  idx(x, y) {
    x = Math.floor(x); y = Math.floor(y);
    if (x < 0 || y < 0 || x >= this.cw || y >= this.ch) return -1;
    return ((y + this.oy) * this.w + x + this.ox) * 3;
  }
  mix(x, y, c, a = 1) {
    const i = this.idx(x, y); if (i < 0) return;
    const d = this.d;
    d[i] += (c[0] - d[i]) * a; d[i + 1] += (c[1] - d[i + 1]) * a; d[i + 2] += (c[2] - d[i + 2]) * a;
  }
  set(x, y, c) { this.mix(x, y, c, 1); }
  mul(x, y, k) {
    const i = this.idx(x, y); if (i < 0) return;
    this.d[i] *= k; this.d[i + 1] *= k; this.d[i + 2] *= k;
  }
  rect(x, y, w, h, c, a = 1) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.mix(x + i, y + j, c, a); }
  rectMul(x, y, w, h, k) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.mul(x + i, y + j, k); }
  // то же и зеркально относительно середины окна
  mrect(x, y, w, h, c, a = 1) { this.rect(x, y, w, h, c, a); this.rect(this.cw - x - w, y, w, h, c, a); }
  mrectMul(x, y, w, h, k) { this.rectMul(x, y, w, h, k); this.rectMul(this.cw - x - w, y, w, h, k); }
  each(fn) {
    for (let y = 0; y < this.ch; y++) for (let x = 0; x < this.cw; x++) {
      const c = fn(x, y); if (c) this.set(x, y, c);
    }
  }
  line(x0, y0, x1, y1, c, a = 1) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) this.mix(Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), c, a);
  }
  mline(x0, y0, x1, y1, c, a = 1) {
    this.line(x0, y0, x1, y1, c, a);
    this.line(this.cw - 1 - x0, y0, this.cw - 1 - x1, y1, c, a);
  }
  ell(cx, cy, rx, ry, c, a = 1) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = (x - cx) / rx, dy = (y - cy) / ry;
      if (dx * dx + dy * dy <= 1) this.mix(x, y, c, a);
    }
  }
  grain(amp) {
    for (let y = 0; y < this.ch; y++) for (let x = 0; x < this.cw; x++) {
      const i = this.idx(x, y), v = (this.rnd() - 0.5) * 2 * amp;
      this.d[i] += v; this.d[i + 1] += v; this.d[i + 2] += v;
    }
  }
  canvas() {
    const c = document.createElement('canvas');
    c.width = this.w; c.height = this.h;
    const g = c.getContext('2d');
    const img = g.createImageData(this.w, this.h);
    const o = img.data, d = this.d;
    for (let i = 0, j = 0; i < d.length; i += 3, j += 4) {
      o[j] = d[i] < 0 ? 0 : d[i] > 255 ? 255 : Math.round(d[i]);
      o[j + 1] = d[i + 1] < 0 ? 0 : d[i + 1] > 255 ? 255 : Math.round(d[i + 1]);
      o[j + 2] = d[i + 2] < 0 ? 0 : d[i + 2] > 255 ? 255 : Math.round(d[i + 2]);
      o[j + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return c;
  }
}

// прямоугольник атласа в uv, с отступом в полтекселя (чтобы соседи не затекали)
export function uvRect(W, H, x, y, w, h) {
  return { u0: (x + 0.5) / W, u1: (x + w - 0.5) / W, v0: 1 - (y + h - 0.5) / H, v1: 1 - (y + 0.5) / H };
}
// точка внутри прямоугольника: s слева направо, t снизу вверх
export const inR = (r, s, t) => [r.u0 + (r.u1 - r.u0) * clamp01(s), r.v0 + (r.v1 - r.v0) * clamp01(t)];

// ====================================================================
// Сборщик геометрии: треугольники с плоскими нормалями, всё в один меш
// ====================================================================
const _v = new THREE.Vector3();

export class Geo {
  constructor(base = null) {
    this.pos = []; this.uv = [];
    this.M = base; this.flip = base ? base.determinant() < 0 : false;
  }
  // всё, что добавлено внутри fn, проходит через матрицу m
  at(m, fn) {
    const pM = this.M, pF = this.flip;
    this.M = pM ? pM.clone().multiply(m) : m.clone();
    this.flip = this.M.determinant() < 0;
    fn(this);
    this.M = pM; this.flip = pF;
    return this;
  }
  // треугольник. inside: точка внутри тела, нормаль разворачивается от неё
  tri(a, b, c, ta, tb, tc, inside) {
    const n = cross3(sub3(b, a), sub3(c, a));
    if (dot3(n, n) < 1e-16) return this;
    let sw = false;
    if (inside) sw = dot3(n, [(a[0] + b[0] + c[0]) / 3 - inside[0], (a[1] + b[1] + c[1]) / 3 - inside[1], (a[2] + b[2] + c[2]) / 3 - inside[2]]) < 0;
    if (this.flip) sw = !sw;
    const P = sw ? [a, c, b] : [a, b, c], T = sw ? [ta, tc, tb] : [ta, tb, tc];
    for (let i = 0; i < 3; i++) {
      _v.set(P[i][0], P[i][1], P[i][2]);
      if (this.M) _v.applyMatrix4(this.M);
      this.pos.push(_v.x, _v.y, _v.z);
      this.uv.push(T[i][0], T[i][1]);
    }
    return this;
  }
  quad(a, b, c, d, ta, tb, tc, td, inside) {
    this.tri(a, b, c, ta, tb, tc, inside);
    return this.tri(a, c, d, ta, tc, td, inside);
  }
  // крышка веером
  cap(ring, f, inside) {
    for (let j = 1; j < ring.length - 1; j++) this.tri(ring[0], ring[j], ring[j + 1], f(ring[0], 0), f(ring[j], j), f(ring[j + 1], j + 1), inside);
    return this;
  }
  // оболочка по кольцам. uv(p, k, j): k номер кольца, j номер точки (у шва j = n)
  loft(rings, { uv = null, closed = true, cap0 = false, cap1 = false, skip = null, inside = null } = {}) {
    const K = rings.length, n = rings[0].length;
    const cen = rings.map(centroid);
    const f = uv || ((p, k, j) => [j / n, k / (K - 1)]);
    const m = closed ? n : n - 1;
    for (let k = 0; k < K - 1; k++) {
      const ins = inside || mul3(add3(cen[k], cen[k + 1]), 0.5);
      for (let j = 0; j < m; j++) {
        if (skip && skip(k, j)) continue;
        const j1 = (j + 1) % n;
        this.quad(rings[k][j], rings[k][j1], rings[k + 1][j1], rings[k + 1][j],
          f(rings[k][j], k, j), f(rings[k][j1], k, j + 1), f(rings[k + 1][j1], k + 1, j + 1), f(rings[k + 1][j], k + 1, j), ins);
      }
    }
    if (cap0) this.cap(rings[0], (p, j) => f(p, 0, j), inside || cen[1]);
    if (cap1) this.cap(rings[K - 1], (p, j) => f(p, K - 1, j), inside || cen[K - 2]);
    return this;
  }
  get tris() { return this.pos.length / 9; }
  // smooth: 0 плоские грани, 1 сглаженные нормали
  build(smooth = 0) {
    const pos = new Float32Array(this.pos), n = pos.length / 3;
    const nor = new Float32Array(n * 3);
    const sum = smooth > 0 ? new Map() : null;
    const key = (i) => Math.round(pos[i * 3] * 2000) + '_' + Math.round(pos[i * 3 + 1] * 2000) + '_' + Math.round(pos[i * 3 + 2] * 2000);
    for (let t = 0; t < n; t += 3) {
      const a = [pos[t * 3], pos[t * 3 + 1], pos[t * 3 + 2]];
      const b = [pos[t * 3 + 3], pos[t * 3 + 4], pos[t * 3 + 5]];
      const c = [pos[t * 3 + 6], pos[t * 3 + 7], pos[t * 3 + 8]];
      const w = cross3(sub3(b, a), sub3(c, a)), f = norm3(w);
      for (let i = 0; i < 3; i++) {
        nor[(t + i) * 3] = f[0]; nor[(t + i) * 3 + 1] = f[1]; nor[(t + i) * 3 + 2] = f[2];
        if (sum) {
          const k = key(t + i), s = sum.get(k);
          if (s) { s[0] += w[0]; s[1] += w[1]; s[2] += w[2]; } else sum.set(k, [w[0], w[1], w[2]]);
        }
      }
    }
    if (sum) {
      for (let i = 0; i < n; i++) {
        const s = norm3(sum.get(key(i)));
        const r = norm3([nor[i * 3] * (1 - smooth) + s[0] * smooth, nor[i * 3 + 1] * (1 - smooth) + s[1] * smooth, nor[i * 3 + 2] * (1 - smooth) + s[2] * smooth]);
        nor[i * 3] = r[0]; nor[i * 3 + 1] = r[1]; nor[i * 3 + 2] = r[2];
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.uv), 2));
    return g;
  }
}

// ---------- кольца и трубы ----------
export const ANG8 = [-180, -135, -90, -45, 0, 45, 90, 135];
export const ANG6 = [-180, -120, -60, 0, 60, 120];

// «яйцо» на высоте y: вперёд (+X) на xf, назад на xb, в стороны на hw. e < 1 делает сечение угловатее
export function egg(y, xf, xb, hw, angs = ANG8, e = 0.8, cx = 0) {
  return angs.map((deg) => {
    const a = deg * DEG, c = Math.cos(a), s = Math.sin(a);
    const pc = Math.abs(c) < 1e-9 ? 0 : Math.sign(c) * Math.pow(Math.abs(c), e);
    const ps = Math.abs(s) < 1e-9 ? 0 : Math.sign(s) * Math.pow(Math.abs(s), e);
    return [cx + (c >= 0 ? xf : xb) * pc, y, hw * ps];
  });
}

// труба вдоль ломаной. radii: число или [вдоль ref, поперёк]. ref задаёт, куда смотрит первая точка кольца
export function tube(path, radii, n, ref = [0, 0, 1], phase = 0) {
  const rings = [], last = path.length - 1;
  for (let i = 0; i <= last; i++) {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(last, i + 1)];
    const t = norm3(sub3(b, a));
    const u = norm3(sub3(ref, mul3(t, dot3(ref, t))));
    const v = cross3(t, u);
    let k = 1;                                   // на сгибе сечение чуть шире, иначе локоть худеет
    if (i > 0 && i < last) {
      const c = dot3(norm3(sub3(path[i], a)), norm3(sub3(b, path[i])));
      k = Math.min(1.25, 1 / Math.sqrt(Math.max(0.4, (1 + c) / 2)));
    }
    const r = radii[i], ru = (Array.isArray(r) ? r[0] : r) * k, rv = (Array.isArray(r) ? r[1] : r) * k;
    const ring = [];
    for (let j = 0; j < n; j++) {
      const ang = phase + (j / n) * Math.PI * 2, cs = Math.cos(ang), sn = Math.sin(ang);
      ring.push([path[i][0] + u[0] * ru * cs + v[0] * rv * sn, path[i][1] + u[1] * ru * cs + v[1] * rv * sn, path[i][2] + u[2] * ru * cs + v[2] * rv * sn]);
    }
    rings.push(ring);
  }
  return rings;
}

// развёртка трубы в прямоугольник: вокруг по s, вдоль по долям ts (t сверху вниз: 1 у первого кольца)
export const wrapUV = (rect, n, ts) => (p, k, j) => inR(rect, j / n, ts[k]);

// ---------- кисть ----------
// Варежка от запястья w вдоль dir, тыльная сторона смотрит по up. th = +1/-1: с какой стороны большой палец
// (вдоль cross(dir, up)). curl: насколько кончики пальцев опущены к ладони, в долях длины.
export function handGeo(g, w, dir, up, th, { len = 0.17, wid = 0.08, thick = 0.028, curl = 0.1, rect, thumb = true, lod = false } = {}) {
  dir = norm3(dir);
  const side = norm3(cross3(dir, up));
  up = cross3(side, dir);
  const S = lod
    ? [[0, 0.6, 1, 0], [0.5, 1, 0.9, curl * 0.15], [1, 0.75, 0.55, curl]]
    : [[0, 0.58, 1, 0], [0.34, 1, 1, 0], [0.62, 0.97, 0.8, curl * 0.25], [1, 0.74, 0.5, curl]];
  const at = (t, a, b, dr) => [
    w[0] + dir[0] * len * t + side[0] * a + up[0] * (b - len * dr),
    w[1] + dir[1] * len * t + side[1] * a + up[1] * (b - len * dr),
    w[2] + dir[2] * len * t + side[2] * a + up[2] * (b - len * dr)];
  const rings = S.map(([t, kw, kt, dr]) => {
    const hw = wid / 2 * kw, ht = thick / 2 * kt;
    return [at(t, -hw, -ht, dr), at(t, hw, -ht, dr), at(t, hw, ht, dr), at(t, -hw, ht, dr)];
  });
  // тыл и ладонь берут рисунок целиком, боковые грани тянут его край
  const uv = (p, k, j) => inR(rect, (j % 4 === 1 || j % 4 === 2) ? 1 : 0, 1 - S[k][0]);
  g.loft(rings, { uv, cap1: true });
  if (thumb) {
    const a = at(0.14, th * wid * 0.34, -thick * 0.1, 0), c = at(0.58, th * wid * 0.8, -thick * 0.5, curl * 0.45);
    const tr = tube([a, c], [thick * 0.55, thick * 0.34], 3, up);
    g.loft(tr, { uv: (p, k, j) => inR(rect, 0.2 + 0.3 * (j % 3) / 3, 0.86 - k * 0.2), cap1: true });
  }
  return g;
}

// ---------- голова ----------
// Профиль черепа, центр в середине головы: [y, вперёд, назад, полуширина]
export const SKULL = [
  [-0.115, 0.070, 0.030, 0.036],     // подбородок
  [-0.078, 0.088, 0.064, 0.062],     // челюсть
  [-0.036, 0.094, 0.090, 0.074],     // скулы
  [0.020, 0.089, 0.100, 0.078],      // глаза
  [0.048, 0.097, 0.102, 0.079],      // брови
  [0.090, 0.086, 0.098, 0.074],      // лоб
  [0.118, 0.048, 0.062, 0.050],      // темя
];
export const HEAD_HI = [-180, -135, -90, -55, -20, 20, 55, 90, 135];
export const HEAD_LO = [-180, -115, -55, 0, 55, 115];
export const FACE = { W: 0.07, Y0: -0.12, Y1: 0.10, EDGE: 55 };

export const skullRings = (angs = HEAD_HI, prof = SKULL) => prof.map(([y, xf, xb, hw]) => egg(y, xf, xb, hw, angs, 0.75));
// лицо кладётся проекцией спереди: 32x40 пикселей на 14x22 см
export const faceUV = (rect) => (p) => inR(rect, 0.5 - p[2] / (2 * FACE.W), (p[1] - FACE.Y0) / (FACE.Y1 - FACE.Y0));

export function noseGeo(g, rect, k = 1) {
  const f = faceUV(rect);
  const B = [0.093, 0.036, 0], L = [0.090, -0.036, -0.017], R = [0.090, -0.036, 0.017], T = [0.094 + 0.027 * k, -0.026, 0];
  const ins = [0.04, 0, 0];
  g.tri(B, L, T, f(B), f(L), f(T), ins);
  g.tri(B, T, R, f(B), f(T), f(R), ins);
  g.tri(L, R, T, f(L), f(R), f(T), ins);
  return g;
}

// голова без убора: лицо из rect face, бока и затылок из rect side (полоса от виска до затылка)
export function bareHead(g, { angs = HEAD_HI, prof = SKULL, face, side, neck = null, nose = 1 }) {
  const rings = skullRings(angs, prof), n = angs.length;
  const iL = angs.indexOf(-FACE.EDGE), iR = angs.indexOf(FACE.EDGE);
  const isFace = (j) => j >= iL && j < iR;
  const fuv = faceUV(face);
  const tOf = (y) => (y - FACE.Y0) / (FACE.Y1 - FACE.Y0);
  const suv = (p, k, j) => inR(side, (Math.abs(angs[j % n]) - FACE.EDGE) / (180 - FACE.EDGE), tOf(p[1]));
  g.loft(rings, { uv: fuv, skip: (k, j) => !isFace(j), cap0: true });
  g.loft(rings, { uv: suv, skip: (k, j) => isFace(j), cap1: true });
  if (nose) noseGeo(g, face, nose);
  if (neck) g.loft(tube([[-0.012, -0.2, 0], [-0.006, -0.075, 0]], [0.05, 0.047], 6), { uv: (p, k, j) => inR(neck, j / 6, 1 - k) });
  return g;
}

// ====================================================================
// Текстуры людей
// ====================================================================
const SKIN = [174, 150, 130];
const SKIN_DEAD = [150, 143, 133];

// Лицо 32x40 в текущем окне. Строки: 9..10 брови, 13..15 глаза, 23 ноздри, 30 рот, 38 подбородок.
export function paintFace(P, o) {
  const S = o.skin, D = mulc(S, 0.72), DD = mulc(S, 0.5), L = mulc(S, 1.1);
  const age = o.age || 0;
  P.each((x, y) => {
    const ax = Math.abs(x - 15.5);
    let k = 1;
    if (ax > 13) k = 0.76; else if (ax > 11) k = 0.87; else if (ax > 9) k = 0.95;
    if (y > 27) {                                  // челюсть сужается к подбородку
      const lim = 13.5 - (y - 27) * 0.55;
      if (ax > lim) k *= 0.62; else if (ax > lim - 2) k *= 0.86;
    }
    if (y >= 37) k *= 0.88;
    if (((x + y) & 1) === 0) k *= 0.975;
    return mulc(S, k);
  });
  // скулы и впадины щёк
  P.mrect(5, 17, 4, 2, L, 0.35);
  P.mrect(4, 21, 3, 6, D, 0.2 + age * 0.3);
  if (age > 0.5) P.mrect(5, 23, 2, 4, DD, 0.22);
  // нос: спинка светлее, крылья и ноздри темнее
  P.rect(15, 11, 2, 11, L, 0.4);
  P.mrect(13, 17, 1, 6, D, 0.45);
  P.rect(14, 23, 4, 1, D, 0.5);
  P.set(14, 23, DD); P.set(17, 23, DD);
  P.rect(15, 21, 2, 1, L, 0.5);
  P.rect(14, 24, 4, 1, D, 0.25);
  // глаза
  const eyes = o.eyes || 'open';
  if (eyes === 'open' || eyes === 'tired') {
    P.mrect(6, 12, 7, 5, D, 0.35);
    P.mrect(7, 13, 5, 1, DD, 0.9);
    P.mrect(7, 14, 5, 1, [150, 146, 138], 1);
    P.mrect(9, 14, 2, 1, [30, 27, 24], 1);
    P.mrect(7, 15, 5, 1, D, 0.55);
    if (eyes === 'tired' || age > 0.4) P.mrect(7, 17, 5, 1, D, 0.45);
  } else if (eyes === 'closed') {
    P.mrect(6, 12, 7, 5, D, 0.4);
    P.mrect(7, 14, 5, 1, DD, 0.85);
    P.mrect(8, 15, 3, 1, D, 0.5);
  } else if (eyes === 'sunken') {
    P.mrect(5, 11, 8, 7, D, 0.55);
    P.mrect(6, 12, 6, 4, [12, 11, 10], 1);
    P.mrect(6, 12, 1, 1, DD, 1); P.mrect(11, 15, 1, 1, DD, 1);
    P.mrect(6, 17, 6, 1, D, 0.6);
    P.mrect(7, 18, 4, 1, D, 0.35);
  } else if (eyes === 'scream') {
    P.mrect(4, 9, 10, 9, D, 0.5);
    P.mrect(5, 9, 8, 8, [7, 6, 6], 1);
    P.mrect(5, 9, 1, 1, DD, 1); P.mrect(12, 9, 1, 1, DD, 1); P.mrect(5, 16, 1, 1, DD, 1); P.mrect(12, 16, 1, 1, DD, 1);
    P.mrect(5, 18, 8, 1, D, 0.5);
  }
  // брови
  if (o.brow) {
    P.mrect(6, 10, 6, 1, o.brow, 0.85);
    P.mrect(7, 9, 5, 1, o.brow, o.browHeavy ? 0.85 : 0.45);
    if (o.browHeavy) P.mrect(11, 10, 2, 1, o.brow, 0.7);
  }
  // морщины
  if (age > 0.3) {
    P.mrect(5, 6, 9, 1, D, 0.35 + age * 0.25);
    P.mrect(7, 4, 8, 1, D, 0.25 + age * 0.2);
    P.mline(12, 24, 9, 30, D, 0.3 + age * 0.4);                 // носогубные складки
    P.mrect(3, 13, 2, 1, D, 0.5); P.mrect(3, 15, 2, 1, D, 0.4);
  }
  if (age > 0.7) {
    P.mline(12, 24, 9, 30, DD, 0.35);
    P.mrect(8, 33, 2, 3, D, 0.45);                              // брыли
    P.rect(13, 35, 6, 1, D, 0.4);
    P.mrect(14, 11, 1, 2, D, 0.5);                              // складка у переносицы
  }
  // рот
  const mouth = o.mouth || 'line';
  const lip = o.lip || mixc(S, [120, 78, 72], 0.5);
  if (mouth === 'line') {
    P.rect(12, 29, 8, 1, lip, 0.55);
    P.rect(11, 30, 10, 1, [58, 42, 38], 0.95);
    P.rect(12, 31, 8, 1, lip, 0.45);
    P.rect(13, 33, 6, 1, D, 0.4);
  } else if (mouth === 'lips') {
    P.rect(12, 29, 8, 1, lip, 0.9); P.rect(14, 28, 4, 1, lip, 0.5);
    P.rect(11, 30, 10, 1, [52, 36, 34], 0.95);
    P.rect(12, 31, 8, 1, lip, 0.85);
    P.rect(13, 33, 6, 1, D, 0.4);
  } else if (mouth === 'thin') {
    for (let x = 11; x <= 20; x += 2) { P.rect(x, 27, 1, 3, D, 0.5); P.rect(x, 31, 1, 2, D, 0.4); }   // складки у губ
    P.rect(11, 30, 10, 1, [24, 21, 19], 1);
    P.mrect(10, 31, 1, 1, [40, 35, 31], 1);
    P.mrect(9, 32, 1, 1, D, 0.7);
  } else if (mouth === 'scream') {
    P.mrect(7, 24, 1, 12, DD, 0.6);                             // щёки растянуты
    P.ell(15.5, 32.2, 6.6, 7.4, mulc(S, 0.45), 1);
    P.ell(15.5, 32.4, 5.6, 6.6, [6, 5, 5], 1);
    P.rect(12, 26, 8, 1, [58, 54, 48], 0.5);                    // тень верхних зубов
  }
  if (o.mustache) {
    P.rect(11, 26, 10, 2, o.mustache, 0.95);
    P.mrect(10, 27, 2, 2, o.mustache, 0.9);
    P.rect(15, 26, 2, 1, mulc(o.mustache, 0.7), 1);
  }
  if (o.stubble) {
    for (let y = 25; y < 40; y++) for (let x = 5; x < 27; x++) if ((x + y) & 1) P.mix(x, y, [96, 96, 100], o.stubble);
  }
  // волосы: чёлка и виски
  if (o.hair) {
    const H = o.hair, rows = o.hairline === undefined ? 4 : o.hairline;
    for (let x = 0; x < 32; x++) {
      const h = rows + ((x * 7 + 3) % 3 === 0 ? 1 : 0) - (o.part && x > 18 ? 1 : 0) + (x < 3 || x > 28 ? 6 : 0);
      for (let y = 0; y < h; y++) P.set(x, y, mulc(H, ((x + y) & 1) ? 1 : 0.85));
    }
    if (rows > 0) P.rect(3, rows + 1, 26, 1, D, 0.3);
  }
  // очки
  if (o.glasses) {
    const F = o.glasses;
    P.mrect(5, 12, 8, 5, [150, 160, 162], 0.16);
    P.mrect(5, 11, 9, 1, F, 1); P.mrect(5, 17, 9, 1, F, 0.9);
    P.mrect(4, 11, 1, 7, F, 1); P.mrect(13, 11, 1, 7, F, 0.9);
    P.rect(14, 13, 4, 1, F, 1);
    P.mrect(0, 13, 4, 1, F, 0.9);
    P.mrect(6, 12, 2, 1, [190, 196, 196], 0.5);
  }
  P.grain(3);
}

// Полоса головы 32x40 от виска (слева) к затылку (справа). Ухо у 8..11 столбца, строки как у лица.
export function paintHeadSide(P, o) {
  const S = o.skin, D = mulc(S, 0.72), DD = mulc(S, 0.5);
  const H = o.hair || S, style = o.style || 'short';
  P.each((x, y) => mulc(S, (0.9 - x * 0.006 - (y > 30 ? 0.1 : 0)) * (((x + y) & 1) ? 1 : 0.97)));
  const hair = (x, y) => P.set(x, y, mulc(H, (0.82 + 0.3 * P.rnd()) * (y < 3 ? 1.12 : 1)));
  for (let y = 0; y < 40; y++) for (let x = 0; x < 32; x++) {
    let on = false;
    if (style === 'short') on = y < 10 || (x >= 12 && y < 31 - (x < 16 ? 4 : 0)) || (x >= 4 && x < 8 && y < 17) || (x < 4 && y < 9);
    else if (style === 'bald') on = (x >= 5 && y >= 9 && y < 13 && x < 9) || (x >= 12 && y >= 8 && y < 29);
    else if (style === 'perm') on = y < 30;
    else if (style === 'cap') on = (y >= 6 && y < 11) || (x >= 12 && y >= 6 && y < 29) || (x >= 5 && x < 8 && y < 16);
    if (on) hair(x, y);
  }
  if (style === 'bald') { P.rect(0, 0, 32, 3, mulc(S, 1.12), 0.6); P.rect(6, 3, 20, 2, mulc(S, 1.06), 0.5); }
  if (style === 'perm') {                                       // завитки
    for (let i = 0; i < 46; i++) { const x = Math.floor(P.rnd() * 32), y = Math.floor(P.rnd() * 29); P.rect(x, y, 2, 1, mulc(H, 1.3), 0.8); P.rect(x, y + 1, 2, 1, mulc(H, 0.6), 0.8); }
  }
  if (style !== 'perm') {                                       // ухо
    P.rect(8, 13, 4, 10, mulc(S, 1.04));
    P.rect(8, 13, 1, 10, D, 0.6); P.rect(9, 12, 3, 1, D, 0.7);
    P.rect(10, 15, 1, 5, DD, 0.7); P.rect(9, 17, 1, 2, D, 0.8);
    P.rect(12, 14, 1, 8, DD, 0.5);
  }
  P.rect(0, 31, 32, 1, D, 0.35);                                // тень под челюстью и затылком
  if (o.glasses) P.rect(0, 13, 9, 1, o.glasses, 0.95);
  P.grain(3);
}

const HW = 64, HH = 48;
export const HEADR = {
  face: uvRect(HW, HH, 0, 0, 32, 40),
  side: uvRect(HW, HH, 32, 0, 32, 40),
  neck: uvRect(HW, HH, 33, 33, 7, 6),
  xa: uvRect(HW, HH, 0, 40, 32, 8),
  xb: uvRect(HW, HH, 32, 40, 32, 8),
};

// атлас головы 64x48: лицо, полоса бока и затылка, внизу две полоски под убор
function headAtlas(seed, o) {
  const P = new Paint(HW, HH, seed);
  P.win(0, 0, 32, 40); paintFace(P, o);
  P.win(32, 0, 32, 40); paintHeadSide(P, o);
  P.win(0, 40, 64, 8); P.each(() => o.skin);
  if (o.cap) {
    // околыш с кокардой и тулья
    P.win(0, 40, 32, 8);
    P.each((x, y) => mulc(o.cap, (y >= 5 ? 0.62 : 1) * (((x + y) & 1) ? 1 : 0.93)));
    P.rect(0, 4, 32, 1, mulc(o.cap, 0.5));
    P.rect(15, 5, 2, 2, [150, 142, 110]); P.set(15, 5, [176, 168, 136]);
    P.win(32, 40, 32, 8);
    P.each((x, y) => mulc([30, 30, 30], 1 + ((x + y * 3) % 7 === 0 ? 0.5 : 0)));
    P.rect(0, 0, 32, 1, [62, 62, 60]);
  }
  P.win(0, 0, HW, HH);
  return P.canvas();
}

// ----- одежда: атлас 64x64 -----
const BW = 64, BH = 64;
export const BODY = {
  front: uvRect(BW, BH, 0, 0, 28, 64),
  back: uvRect(BW, BH, 28, 0, 24, 64),
  sleeve: uvRect(BW, BH, 52, 0, 12, 40),
  hand: uvRect(BW, BH, 52, 40, 12, 20),
  spare: uvRect(BW, BH, 52, 60, 12, 4),
};

// тыл кисти в текущем окне: пальцы вниз
export function paintHand(P, S, old = 0) {
  const W = P.cw, H = P.ch, D = mulc(S, 0.66), L = mulc(S, 1.08);
  const fy = Math.round(H * 0.5);
  P.each((x, y) => mulc(S, ((x + y) & 1) ? 1 : 0.96));
  P.rectMul(0, 0, 1, H, 0.8); P.rectMul(W - 1, 0, 1, H, 0.8);
  P.rect(0, 0, W, 2, D, 0.4);
  P.rect(1, fy - 1, W - 2, 1, L, 0.7);                           // костяшки
  for (let i = 1; i < 4; i++) P.rect(Math.round(W * i / 4), fy, 1, H - fy, D, 0.9);
  P.rect(0, Math.round(H * 0.72), W, 1, D, 0.3);                 // сгиб пальцев
  for (let i = 0; i < 4; i++) P.rect(Math.round(W * i / 4) + 1, H - 2, Math.max(1, Math.round(W / 4) - 2), 1, L, 0.55);   // ногти
  P.rect(0, H - 1, W, 1, D, 0.5);
  if (old) {                                                    // жилы и пятна
    for (let i = 0; i < 3; i++) P.line(Math.round(W * (0.3 + i * 0.2)), 2, Math.round(W * (0.2 + i * 0.25)), fy - 2, [128, 130, 134], 0.5);
    for (let i = 0; i < 5; i++) P.mix(1 + Math.floor(P.rnd() * (W - 2)), 2 + Math.floor(P.rnd() * (fy - 2)), [120, 104, 90], 0.6);
  }
  P.grain(2);
}

// халат (лаборанта или рабочий): лацканы, планка с пуговицами, карманы, хлястик на спине
function paintCoat(P, o) {
  const B = o.base, Dk = mulc(B, 0.7), Lt = mulc(B, 1.07);
  const cloth = (x, y) => mulc(B, ((x + y) & 1) ? 1.02 : 0.965);
  // ----- перед 28x64 -----
  P.win(0, 0, 28, 64); P.each(cloth);
  for (let i = 0; i < 6; i++) {                                 // заломы вниз от пояса
    const x = 2 + Math.floor(P.rnd() * 24), y0 = 28 + Math.floor(P.rnd() * 12);
    P.rectMul(x, y0, 1, 64 - y0, 0.9); P.rectMul(x + 1, y0, 1, 64 - y0, 1.04);
  }
  P.mrectMul(0, 0, 2, 64, 0.84); P.mrectMul(2, 0, 1, 64, 0.93);  // бока в тени
  P.rect(0, 26, 28, 1, Dk, 0.22);                               // талия
  for (let y = 0; y < 20; y++) {                                // вырез: что под халатом
    const hw = Math.max(0, Math.round(5.5 - y * 0.29));
    P.rect(14 - hw, y, hw * 2, 1, mulc(o.inner, ((y & 1) ? 1 : 0.92)));
    P.mix(14 - hw - 1, y, Dk, 0.8); P.mix(14 + hw, y, Dk, 0.8);
    if (y < 14) {                                               // лацканы
      P.rect(14 - hw - 4, y, 3, 1, Lt, 0.7); P.rect(14 + hw + 1, y, 3, 1, Lt, 0.7);
      P.mix(14 - hw - 5, y, Dk, 0.65); P.mix(14 + hw + 4, y, Dk, 0.65);
    }
  }
  P.mrect(8, 7, 3, 1, Dk, 0.7);                                 // уступ лацкана
  if (o.collar) { P.rect(10, 0, 3, 3, o.collar); P.rect(15, 0, 3, 3, o.collar); P.rect(12, 3, 1, 1, o.collar); P.rect(15, 3, 1, 1, o.collar); }
  if (o.tie) P.rect(13, 1, 2, 15, o.tie);
  P.rect(14, 20, 1, 44, Dk, 0.7);                               // планка
  P.rect(15, 20, 1, 44, Lt, 0.4);
  for (const y of [22, 31, 40, 49]) { P.rect(11, y, 2, 2, mulc(B, 0.55)); P.set(11, y, mulc(B, 0.85)); }
  // нагрудный карман с ручкой, боковые карманы
  P.rect(18, 15, 7, 1, Dk, 0.85); P.rect(18, 16, 1, 7, Dk, 0.5); P.rect(24, 16, 1, 7, Dk, 0.5); P.rect(18, 23, 7, 1, Dk, 0.5);
  if (o.pen) { P.rect(22, 12, 1, 5, o.pen); P.set(22, 12, mulc(o.pen, 1.7)); }
  P.mrect(3, 41, 8, 1, Dk, 0.8); P.mrect(3, 42, 1, 10, Dk, 0.45); P.mrect(10, 42, 1, 10, Dk, 0.45); P.mrect(3, 52, 8, 1, Dk, 0.45);
  P.rect(0, 62, 28, 1, Dk, 0.5); P.rect(0, 63, 28, 1, Dk, 0.8);  // подол
  for (let i = 0; i < (o.dirt || 0); i++) P.ell(3 + P.rnd() * 22, 30 + P.rnd() * 30, 1.5 + P.rnd() * 2, 1.5 + P.rnd() * 2.5, [120, 112, 92], 0.18);
  P.grain(2.5);
  // ----- спина 24x64 -----
  P.win(28, 0, 24, 64); P.each(cloth);
  for (let i = 0; i < 5; i++) {
    const x = 1 + Math.floor(P.rnd() * 22), y0 = 30 + Math.floor(P.rnd() * 12);
    P.rectMul(x, y0, 1, 64 - y0, 0.9); P.rectMul(x + 1, y0, 1, 64 - y0, 1.04);
  }
  P.mrectMul(0, 0, 2, 64, 0.84);
  P.rect(0, 0, 24, 3, Dk, 0.5);                                 // воротник
  P.rect(2, 10, 20, 1, Dk, 0.4);                                // кокетка
  for (let y = 11; y < 44; y += 2) P.mix(12, y, Dk, 0.3);       // средний шов
  P.rect(6, 27, 12, 4, Lt, 0.5); P.rect(6, 27, 12, 1, Dk, 0.6); P.rect(6, 30, 12, 1, Dk, 0.6);   // хлястик
  P.set(7, 28, mulc(B, 0.5)); P.set(16, 28, mulc(B, 0.5));
  P.rect(12, 44, 1, 20, Dk, 0.85); P.rect(11, 44, 1, 20, Lt, 0.5);   // шлица
  P.rect(0, 63, 24, 1, Dk, 0.8);
  for (let i = 0; i < (o.dirt || 0); i++) P.ell(2 + P.rnd() * 20, 8 + P.rnd() * 50, 1.5 + P.rnd() * 2.5, 1.5 + P.rnd() * 3, [112, 104, 86], 0.2);
  P.grain(2.5);
  // ----- рукав 12x40 -----
  P.win(52, 0, 12, 40); P.each(cloth);
  P.rectMul(0, 0, 1, 40, 0.8); P.rectMul(11, 0, 1, 40, 0.86);
  for (const y of [17, 19, 22]) P.rect(1 + Math.floor(P.rnd() * 4), y, 5, 1, Dk, 0.5);   // складки локтя
  P.rect(0, 35, 12, 1, Dk, 0.7); P.rect(0, 39, 12, 1, Dk, 0.7); P.set(3, 37, mulc(B, 0.55));   // манжета
  P.grain(2.5);
  P.win(52, 40, 12, 20); paintHand(P, o.skin);
  P.win(52, 60, 12, 4); P.each(() => mulc(o.skin, 0.9));
  P.win(0, 0, BW, BH);
}

// вязаная кофта: резинка по вырезу и подолу, пуговицы, накладные карманы
export function paintKnit(P, o) {
  const B = o.base, Dk = mulc(B, 0.66), Lt = mulc(B, 1.14);
  const knit = (x, y) => mulc(B, ((x & 1) ? 1.04 : 0.93) * (((y + (x >> 1)) & 1) ? 1 : 0.95) * (y % 6 === 0 ? 0.95 : 1));
  const rib = (x, y) => mulc(B, (x & 1) ? 1.16 : 0.74);
  // ----- перед -----
  P.win(0, 0, 28, 64); P.each(knit);
  P.mrectMul(0, 0, 2, 64, 0.8); P.mrectMul(2, 0, 1, 64, 0.92);
  const vEnd = o.vEnd || 20;
  for (let y = 0; y < vEnd; y++) {                               // вырез: видно платье или блузку
    const hw = Math.max(0, Math.round(6 - y * 6 / vEnd));
    for (let x = 14 - hw; x < 14 + hw; x++) P.set(x, y, o.innerAt ? o.innerAt(x, y) : o.inner);
    P.rect(14 - hw - 2, y, 2, 1, Lt, 0.75); P.rect(14 + hw, y, 2, 1, Lt, 0.75);
    P.mix(14 - hw - 3, y, Dk, 0.6); P.mix(14 + hw + 2, y, Dk, 0.6);
  }
  P.rect(13, vEnd, 2, 64 - vEnd, Lt, 0.6);                       // планка
  P.rect(12, vEnd, 1, 64 - vEnd, Dk, 0.6); P.rect(15, vEnd, 1, 64 - vEnd, Dk, 0.45);
  for (let y = vEnd + 3; y < 60; y += 9) { P.rect(13, y, 2, 2, o.button || mulc(B, 0.45)); P.set(13, y, mulc(o.button || B, 1.35)); }
  for (const y of o.sag || []) { P.mrect(3, y, 8, 1, Dk, 0.45); P.mrect(4, y + 1, 6, 1, Lt, 0.3); }   // провисы под грудью
  if (o.pockets) {
    P.mrect(3, 44, 8, 2, Lt, 0.6); P.mrect(3, 46, 8, 1, Dk, 0.7); P.mrect(3, 47, 1, 9, Dk, 0.4); P.mrect(10, 47, 1, 9, Dk, 0.4); P.mrect(3, 56, 8, 1, Dk, 0.45);
  }
  for (let y = 59; y < 64; y++) for (let x = 0; x < 28; x++) P.set(x, y, rib(x, y));
  P.rect(0, 58, 28, 1, Dk, 0.6);
  if (o.brooch) { P.rect(8, 9, 2, 2, o.brooch); P.set(8, 9, mulc(o.brooch, 1.3)); }
  P.grain(2.5);
  // ----- спина -----
  P.win(28, 0, 24, 64); P.each(knit);
  P.mrectMul(0, 0, 2, 64, 0.8);
  for (let y = 0; y < 3; y++) for (let x = 0; x < 24; x++) P.set(x, y, rib(x, y));
  for (let y = 59; y < 64; y++) for (let x = 0; x < 24; x++) P.set(x, y, rib(x, y));
  P.rect(0, 58, 24, 1, Dk, 0.6);
  for (let i = 0; i < (o.wear || 0); i++) { const x = 2 + Math.floor(P.rnd() * 18), y = 8 + Math.floor(P.rnd() * 44); P.rect(x, y, 3 + Math.floor(P.rnd() * 4), 1, Dk, 0.5); }
  P.grain(2.5);
  // ----- рукав -----
  P.win(52, 0, 12, 40); P.each(knit);
  P.rectMul(0, 0, 1, 40, 0.78); P.rectMul(11, 0, 1, 40, 0.86);
  for (const y of [16, 19, 21]) P.rect(1 + Math.floor(P.rnd() * 4), y, 6, 1, Dk, 0.5);
  for (let y = 34; y < 40; y++) for (let x = 0; x < 12; x++) P.set(x, y, rib(x, y));
  P.rect(0, 33, 12, 1, Dk, 0.6);
  P.grain(2.5);
  P.win(52, 40, 12, 20); paintHand(P, o.skin, o.oldHands ? 1 : 0);
  P.win(52, 60, 12, 4); P.each(() => mulc(o.skin, 0.9));
  P.win(0, 0, BW, BH);
}

// ватник: стёганые полосы, тёмный воротник, крупные пуговицы
function paintQuilt(P, o) {
  const B = o.base, Dk = mulc(B, 0.6), Lt = mulc(B, 1.12);
  const quilt = (x, y) => {
    const m = x % 4;
    return mulc(B, (m === 0 ? 0.62 : m === 1 ? 1.1 : m === 2 ? 1.02 : 0.9) * (y % 9 === 0 ? 0.8 : 1) * (((x + y) & 1) ? 1 : 0.96));
  };
  P.win(0, 0, 28, 64); P.each(quilt);
  P.mrectMul(0, 0, 2, 64, 0.8);
  for (let y = 0; y < 12; y++) {                                 // воротник и вырез со свитером
    const hw = Math.max(0, Math.round(4 - y * 0.36));
    P.rect(14 - hw - 4, y, 4, 1, o.collar); P.rect(14 + hw, y, 4, 1, o.collar);
    P.rect(14 - hw, y, hw * 2, 1, mulc(o.inner, (y & 1) ? 1 : 0.88));
    P.mix(14 - hw - 5, y, Dk, 0.8); P.mix(14 + hw + 4, y, Dk, 0.8);
  }
  P.rect(13, 12, 2, 52, mulc(B, 0.86)); P.rect(12, 12, 1, 52, Dk, 0.8); P.rect(15, 12, 1, 52, Dk, 0.5);
  for (const y of [15, 26, 37, 48]) { P.rect(13, y, 2, 2, [38, 36, 32]); P.set(13, y, [84, 80, 72]); }
  P.mrect(3, 42, 8, 1, Dk, 0.9); P.mrect(3, 43, 8, 1, Lt, 0.3);  // прорезные карманы
  P.rect(0, 62, 28, 2, Dk, 0.6);
  P.grain(2.5);
  P.win(28, 0, 24, 64); P.each(quilt);
  P.mrectMul(0, 0, 2, 64, 0.8);
  P.rect(0, 0, 24, 4, o.collar); P.rect(0, 4, 24, 1, Dk, 0.8);
  P.rect(0, 62, 24, 2, Dk, 0.6);
  P.grain(2.5);
  P.win(52, 0, 12, 40); P.each(quilt);
  P.rectMul(0, 0, 1, 40, 0.8);
  for (const y of [17, 20]) P.rect(1, y, 7, 1, Dk, 0.5);
  P.rect(0, 35, 12, 1, Dk, 0.8); P.rect(0, 36, 12, 4, mulc(B, 0.8), 0.6);
  P.grain(2.5);
  P.win(52, 40, 12, 20); paintHand(P, o.skin, 1);
  P.win(52, 60, 12, 4); P.each(() => mulc(o.skin, 0.9));
  P.win(0, 0, BW, BH);
}

// брючина 32x54 и ботинок 32x10 под ней
const LEGR = { leg: uvRect(32, 64, 0, 0, 32, 54), shoe: uvRect(32, 64, 0, 54, 32, 10) };
function paintLegs(P) {
  const B = [50, 50, 54], Dk = mulc(B, 0.6);
  P.win(0, 0, 32, 54);
  P.each((x, y) => mulc(B, (((x - y) & 3) === 0 ? 1.16 : ((x - y) & 3) === 2 ? 0.9 : 1)));
  for (const x of [8, 24]) { P.rectMul(x, 0, 1, 54, 1.25); P.rectMul(x + 1, 0, 1, 54, 0.78); }   // стрелки
  P.rectMul(0, 0, 1, 54, 0.75); P.rectMul(16, 0, 1, 54, 0.8);
  for (const y of [24, 26, 29]) P.rect(4 + Math.floor(P.rnd() * 6), y, 8, 1, Dk, 0.5);          // колено
  for (const y of [47, 50]) P.rect(Math.floor(P.rnd() * 10), y, 14, 1, Dk, 0.45);               // гармошка внизу
  P.rect(0, 53, 32, 1, Dk, 0.8);
  P.grain(2.5);
  P.win(0, 54, 32, 10);
  P.each((x, y) => mulc([40, 36, 32], 1 + (y < 3 ? 0.25 : 0)));
  P.rect(0, 8, 32, 2, [20, 19, 18]);                            // подошва
  P.rect(18, 1, 10, 1, [78, 74, 68], 0.6);                      // блик на носке
  for (const x of [8, 11, 14]) P.rect(x, 1, 1, 3, [22, 20, 18]);   // шнуровка
  P.grain(2);
  P.win(0, 0, 32, 64);
}

// ====================================================================
// Материалы: текстуры рисуются один раз на рендер
// ====================================================================
const CACHE = new WeakMap();
const HAIRS = [[38, 33, 28], [70, 58, 46], [112, 108, 100]];

function defs() {
  const emp = (i) => ({
    skin: SKIN, hair: HAIRS[i], brow: mulc(HAIRS[i], 0.8), style: 'short', hairline: 4 - (i === 2 ? 2 : 0),
    part: i === 1, age: i === 2 ? 0.5 : 0.15, stubble: i === 0 ? 0.14 : 0, mustache: i === 1 ? mulc(HAIRS[1], 0.85) : null,
  });
  const dead = (i) => Object.assign(emp(i), { skin: SKIN_DEAD, eyes: 'closed' });
  return {
    head: {
      emp0: [301, emp(0)], emp1: [302, emp(1)], emp2: [303, emp(2)],
      dead0: [311, dead(0)], dead1: [312, dead(1)], dead2: [313, dead(2)],
      guard: [321, {
        skin: [166, 142, 124], hair: [128, 124, 116], brow: [120, 116, 108], browHeavy: true, style: 'cap', hairline: 0,
        age: 0.9, mustache: [136, 132, 124], eyes: 'tired', cap: [70, 76, 68],
      }],
      store: [322, {
        skin: [172, 150, 132], hair: [104, 100, 94], brow: [84, 80, 74], style: 'bald', hairline: 0,
        age: 0.6, eyes: 'tired', glasses: [34, 32, 30],
      }],
      hr: [323, {
        skin: [182, 160, 142], hair: [104, 84, 66], brow: [70, 56, 46], style: 'perm', hairline: 5,
        age: 0.45, mouth: 'lips', lip: [128, 82, 80], glasses: [58, 46, 40],
      }],
    },
    body: {
      labcoat: [401, paintCoat, { base: [172, 172, 162], inner: [78, 82, 76], collar: [150, 152, 150], tie: [48, 50, 56], pen: [44, 50, 70], dirt: 3, skin: SKIN }],
      deadcoat: [402, paintCoat, { base: [158, 156, 144], inner: [78, 82, 76], collar: [140, 140, 136], tie: [48, 50, 56], pen: null, dirt: 9, skin: SKIN_DEAD }],
      store: [403, paintCoat, { base: [92, 102, 114], inner: [124, 116, 100], collar: [150, 144, 128], tie: null, pen: [150, 144, 120], dirt: 4, skin: [172, 150, 132] }],
      guard: [404, paintQuilt, { base: [82, 86, 72], collar: [44, 42, 38], inner: [112, 108, 100], skin: [166, 142, 124] }],
      hr: [405, paintKnit, {
        base: [138, 124, 110], inner: [176, 170, 156], vEnd: 16, pockets: false, sag: [24], button: [84, 72, 62], brooch: [150, 136, 96],
        skin: [182, 160, 142], wear: 0,
      }],
    },
  };
}

// выдаёт материалы по имени; одинаковые фигуры делят и текстуры, и материалы
function kit(ps1) {
  let k = CACHE.get(ps1);
  if (k) return k;
  const D = defs(), mats = new Map(), canv = {};
  const make = (name) => {
    let c;
    if (D.head[name.slice(5)] && name.startsWith('head:')) {
      const [seed, o] = D.head[name.slice(5)];
      c = headAtlas(seed, o);
    } else if (name.startsWith('body:')) {
      const [seed, fn, o] = D.body[name.slice(5)];
      const P = new Paint(BW, BH, seed);
      fn(P, o);
      c = P.canvas();
    } else if (name === 'legs') {
      const P = new Paint(32, 64, 451);
      paintLegs(P);
      c = P.canvas();
    }
    canv[name] = c;
    return ps1.material({ map: ps1.texture(c, { repeat: false }) });
  };
  k = {
    mat(name) { if (!mats.has(name)) mats.set(name, make(name)); return mats.get(name); },
    canvases: canv,
    names: [...Object.keys(D.head).map((n) => 'head:' + n), ...Object.keys(D.body).map((n) => 'body:' + n), 'legs'],
  };
  CACHE.set(ps1, k);
  return k;
}

// для стенда: все холсты людей
export function peopleCanvases(ps1) {
  const k = kit(ps1);
  for (const n of k.names) k.mat(n);
  return k.canvases;
}

// ====================================================================
// Общие части тел (оси лепки: вперёд +X, вверх +Y, вправо +Z)
// ====================================================================
const TO_NEG_Z = new THREE.Matrix4().makeRotationY(Math.PI / 2);     // +X лепки становится -Z
const T = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);
const RX = (a) => new THREE.Matrix4().makeRotationX(a);
const RY = (a) => new THREE.Matrix4().makeRotationY(a);
const RZ = (a) => new THREE.Matrix4().makeRotationZ(a);
const mm = (...ms) => ms.reduce((a, b) => a.clone().multiply(b));

function mesh(parent, geo, mat, smooth = 0) {
  const m = new THREE.Mesh(geo.build(smooth), mat);
  parent.add(m);
  return m;
}
function pivot(parent, x, y, z) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

// торс по кольцам [y, вперёд, назад, полуширина]: перед и спина берут свои половины атласа
export function torsoGeo(g, prof, { front, back, angs = ANG8, e = 0.8, cap = true, y0 = null, y1 = null }) {
  const rings = prof.map(([y, xf, xb, hw, cx]) => egg(y, xf, xb, hw, angs, e, cx || 0));
  const HWm = Math.max(...prof.map((p) => p[3]));
  const a = y0 === null ? prof[0][0] : y0, b = y1 === null ? prof[prof.length - 1][0] : y1;
  const n = angs.length, isFront = (j) => angs[j] >= -90 && angs[j] < 90;
  const fuv = (p) => inR(front, 0.5 - p[2] / (2 * HWm), (p[1] - a) / (b - a));
  const buv = (p) => inR(back, 0.5 + p[2] / (2 * HWm), (p[1] - a) / (b - a));
  g.loft(rings, { uv: fuv, skip: (k, j) => !isFront(j % n) });
  g.loft(rings, { uv: buv, skip: (k, j) => isFront(j % n), cap1: cap });
  return g;
}

// рукав по точкам: плечо, локоть, запястье. Сверху скруглённая шапка плеча
function sleeveGeo(g, pts, radii, rect, n = 6, tEnd = 0) {
  const top = add3(pts[0], mul3(norm3(sub3(pts[0], pts[1])), radii[0] * 0.6));
  const path = [top, ...pts], rr = [radii[0] * 0.55, ...radii];
  const ts = [1, 0.96, ...pts.slice(1).map((p, i) => 1 - (1 - tEnd) * (i + 1) / (pts.length - 1))];
  g.loft(tube(path, rr, n), { uv: wrapUV(rect, n, ts), cap0: true });
  return g;
}

// нога от бедра вниз и ботинок носком вперёд; длина до пола len
function legGeo(g, len, { n = 6, twist = 0, lod = false } = {}) {
  const path = [[0, 0, 0], [0.012, -len * 0.49, 0], [-0.008, -len + 0.07, 0]];
  g.loft(tube(path, [[0.084, 0.082], [0.06, 0.058], [0.05, 0.047]], n), { uv: wrapUV(LEGR.leg, n, [1, 0.5, 0]), cap0: true });
  // ботинок: пятка, подъём, носок
  const S = lod ? [[-0.075, 0.07, 0.042], [0.175, 0.04, 0.042]] : [[-0.075, 0.07, 0.04], [0.045, 0.082, 0.05], [0.175, 0.038, 0.042]];
  g.at(mm(T(0, -len, 0), RY(twist)), () => {
    const rings = S.map(([x, h, hw]) => [[x, 0, -hw], [x, 0, hw], [x, h, hw], [x, h, -hw]]);
    g.loft(rings, { uv: (p) => inR(LEGR.shoe, (p[0] + 0.075) / 0.25, p[1] / 0.085), cap0: true, cap1: true });
  });
  return g;
}

// ====================================================================
// Сотрудник: стоит, в правой руке фонарик
// ====================================================================
// Возвращает {group, body, legL, legR, armL, armR, shoulder, lens}: js/rig.js качает эти части при ходьбе.
export function buildAvatar(ps1, tex) {
  const k = kit(ps1);
  const mCoat = k.mat('body:labcoat'), mHead = k.mat('head:emp0'), mLegs = k.mat('legs');
  const mTorch = ps1.material({ map: (tex && tex.metal) || null, color: tex && tex.metal ? 0x5a5a56 : 0x2c2d2b });
  const mLens = ps1.material({ color: 0x0c0c0a });

  const group = new THREE.Group();
  const HIP = 0.9, SH_Y = 1.4, SH_X = 0.245;

  const [legL, legR] = [-1, 1].map((sg) => {
    const leg = pivot(group, sg * 0.095, HIP, 0);
    mesh(leg, legGeo(new Geo(TO_NEG_Z), HIP), mLegs);
    return leg;
  });

  const body = pivot(group, 0, 0, 0);          // всё выше пояса, дышит и покачивается
  // халат до колен
  const coat = new Geo(TO_NEG_Z);
  torsoGeo(coat, [
    [0.5, 0.15, 0.155, 0.232], [0.9, 0.132, 0.138, 0.212], [1.08, 0.118, 0.122, 0.196], [1.3, 0.132, 0.126, 0.212],
    [1.425, 0.1, 0.112, 0.22], [1.485, 0.066, 0.078, 0.1], [1.505, 0.05, 0.06, 0.06],
  ], { front: BODY.front, back: BODY.back });
  mesh(body, coat, mCoat);
  // голова
  const head = new Geo(TO_NEG_Z);
  head.at(T(0.012, 1.628, 0), () => bareHead(head, { face: HEADR.face, side: HEADR.side, neck: HEADR.neck }));
  mesh(body, head, mHead, 0.55);

  // левая рука висит
  const armL = pivot(body, -SH_X, SH_Y, 0);
  {
    const g = new Geo(TO_NEG_Z);
    sleeveGeo(g, [[0, 0, 0], [-0.012, -0.29, -0.012], [0.03, -0.56, -0.005]], [0.06, 0.05, 0.043], BODY.sleeve);
    handGeo(g, [0.032, -0.55, -0.005], [0.12, -1, 0], [0, 0, -1], 1, { rect: BODY.hand, len: 0.18, wid: 0.082, curl: 0.12 });
    mesh(armL, g, mCoat);
  }

  // правая согнута в локте и держит фонарик
  const SHOULDER = 0.25, ELBOW = 1.6;
  const armR = pivot(body, SH_X, SH_Y, 0);
  armR.rotation.x = SHOULDER;
  {
    const fore = mm(T(0, -0.3, 0), RZ(ELBOW));
    const grip = mm(fore, T(0, -0.3, -0.03), RZ(-(SHOULDER + ELBOW) - HAND_TILT));   // корпус фонарика смотрит вперёд и чуть вниз
    const g = new Geo(TO_NEG_Z);
    sleeveGeo(g, [[0, 0, 0], [0, -0.3, 0]], [0.06, 0.052], BODY.sleeve, 6, 0.5);
    g.at(fore, () => {
      g.loft(tube([[0, 0.02, 0], [0, -0.24, -0.028]], [0.054, 0.043], 6), { uv: wrapUV(BODY.sleeve, 6, [0.5, 0]), cap0: true, cap1: true });
    });
    g.at(grip, () => {                                           // кулак вокруг корпуса
      const R = (x, h, w) => [[x, -h, -w], [x, -h, w], [x, h * 0.9, w], [x, h * 0.9, -w]];
      g.loft([R(-0.052, 0.03, 0.03), R(-0.02, 0.04, 0.038), R(0.035, 0.038, 0.036), R(0.05, 0.028, 0.03)],
        { uv: (p, kk, j) => inR(BODY.hand, [0, 0.33, 0.66, 1, 0.66][j], 0.5 - kk * 0.14), cap0: true, cap1: true });
    });
    mesh(armR, g, mCoat);
    const t = new Geo(TO_NEG_Z), l = new Geo(TO_NEG_Z);
    t.at(grip, () => {
      const rings = tube([[-0.085, 0, 0], [0.065, 0, 0], [0.085, 0, 0], [0.125, 0, 0]], [0.021, 0.021, 0.034, 0.036], 6, [0, 1, 0]);
      t.loft(rings, { uv: (p, kk, j) => [j / 3, kk * 0.4], cap0: true });
    });
    l.at(grip, () => {
      const ring = tube([[0.126, 0, 0], [0.127, 0, 0]], [0.036, 0.036], 6, [0, 1, 0])[0];
      l.cap(ring, () => [0.5, 0.5], [0, 0, 0]);
    });
    mesh(armR, t, mTorch);
    mesh(armR, l, mLens);
  }

  return { group, body, legL, legR, armL, armR, shoulder: SHOULDER, lens: mLens };
}

// ====================================================================
// Тело погибшего: лежит ничком вдоль оси Z, головой в -Z, рядом блокнот
// ====================================================================
// Возвращает {group, book}. seed меняет позу и голову.
export function buildCorpse(ps1, tex, seed = 0) {
  const k = kit(ps1);
  const rnd = rng32((seed | 0) * 7919 + 131);
  const r = (a, b) => a + (b - a) * rnd();
  const mCoat = k.mat('body:deadcoat'), mLegs = k.mat('legs');
  const mHead = k.mat('head:dead' + (Math.abs(seed | 0) % 3));
  const mBook = ps1.material({ map: (tex && tex.paper) || null, color: tex && tex.paper ? 0xd8d2c0 : 0xb9b39c, emissive: 0x16140f });

  // стоячая фигура кладётся лицом в пол: вверх лепки уходит в -Z, перёд в -Y, правый бок в +X
  const LAY = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(1, 0, 0));
  const base = mm(T(0, 0.135, 1.03), LAY);
  const g = new THREE.Group();

  // халат: плоский, полы разошлись
  const coat = new Geo(base);
  const spread = r(0, 0.03);
  torsoGeo(coat, [
    [0.52, 0.125, 0.1, 0.25 + spread], [0.95, 0.13, 0.115, 0.215], [1.3, 0.132, 0.12, 0.212], [1.43, 0.1, 0.105, 0.215], [1.5, 0.06, 0.07, 0.07],
  ], { front: BODY.front, back: BODY.back, angs: ANG6, y0: 0.5, y1: 1.5 });
  // руки: правая тянется к блокноту, левая как упала
  const arm = (sg, lift, bend) => {
    const sh = mm(T(0.075, 1.4, sg * 0.24), RX(-sg * lift));
    coat.at(sh, () => {
      const el = [0, -0.29, 0];
      const wr = [0, -0.29 - 0.27 * Math.cos(bend), -sg * 0.27 * Math.sin(bend)];
      const dir = norm3(sub3(wr, el));
      coat.loft(tube([[0, 0.03, 0], el, wr], [0.056, 0.05, 0.042], 5), { uv: wrapUV(BODY.sleeve, 5, [1, 0.5, 0]), cap0: true });
      handGeo(coat, add3(wr, [0.035, 0, 0]), dir, [-1, 0, 0], sg, { rect: BODY.hand, len: 0.17, wid: 0.08, thick: 0.03, curl: 0.2, thumb: false, lod: true });
    });
  };
  arm(1, r(0.35, 0.95), r(-0.9, 0.2));
  arm(-1, r(0.35, 2.3), r(0, 1.3));
  mesh(g, coat, mCoat);

  // ноги: носки вывернуты наружу
  const legs = new Geo(base);
  for (const sg of [-1, 1]) {
    const open = sg > 0 ? r(0.06, 0.4) : r(0.03, 0.22);
    legs.at(mm(T(0.06, 0.9, sg * 0.095), RX(-sg * open)), () => legGeo(legs, 0.9, { n: 5, twist: -sg * r(1.0, 1.5), lod: true }));
  }
  mesh(g, legs, mLegs);

  // голова щекой на полу
  const head = new Geo(base);
  const turn = (rnd() < 0.5 ? -1 : 1) * r(1.0, 1.45);
  head.at(mm(T(0.05, 1.615, 0), RZ(r(-0.1, 0.1)), RY(turn)), () => {
    bareHead(head, { angs: HEAD_LO, prof: [SKULL[0], SKULL[1], SKULL[3], SKULL[4], SKULL[6]], face: HEADR.face, side: HEADR.side, nose: 1 });
  });
  head.loft(tube([[0.04, 1.47, 0], [0.045, 1.56, 0]], [0.05, 0.048], 4), { uv: (p, kk, j) => inR(HEADR.neck, j / 4, kk) });
  mesh(g, head, mHead, 0.5);

  // блокнот
  const bg = new Geo();
  {
    const R = (y) => [[-0.065, y, -0.09], [0.065, y, -0.09], [0.065, y, 0.09], [-0.065, y, 0.09]];
    bg.loft([R(-0.01), R(0.01)], { uv: (p) => [(p[0] + 0.065) / 0.13, (p[2] + 0.09) / 0.18], cap0: false, cap1: true });
  }
  const book = new THREE.Mesh(bg.build(), mBook);
  book.position.set(0.5, 0.012, -0.42);
  book.rotation.y = 0.4 + r(-0.5, 0.5);
  g.add(book);
  return { group: g, book };
}

// ====================================================================
// Служащий за окошком: сидит, видно по пояс
// ====================================================================
// kind: 'guard' вахтёр, 'store' кладовщик, 'hr' кадровичка. Возвращает {group, head}.
export function buildClerk(ps1, tex, kind = 'guard') {
  const k = kit(ps1);
  if (kind !== 'store' && kind !== 'hr') kind = 'guard';
  const mBody = k.mat('body:' + kind), mHead = k.mat('head:' + kind);
  const hr = kind === 'hr', guard = kind === 'guard';
  const w = hr ? 0.9 : guard ? 1.06 : 1;                 // ширина плеч
  const belly = guard ? 0.03 : hr ? 0 : 0.012;
  const NECK = 1.335;

  const group = new THREE.Group();
  const g = new Geo(TO_NEG_Z);
  torsoGeo(g, [
    [0.55, 0.135, 0.13, 0.19 * w + (hr ? 0.03 : 0)],
    [0.82, 0.135 + belly, 0.125, 0.19 * w],
    [1.06, 0.125 + (hr ? 0.03 : belly * 0.4), 0.125, 0.2 * w],
    [1.23, 0.09, 0.115 + (guard ? 0.015 : 0), 0.212 * w],
    [1.295, 0.062, 0.08, 0.1],
    [NECK, 0.05, 0.062, 0.06],
  ], { front: BODY.front, back: BODY.back });
  // руки лежат перед собой на столе
  for (const sg of [-1, 1]) {
    const sh = [-0.005, 1.215, sg * 0.212 * w], el = [0.04, 0.93, sg * (0.245 * w + 0.01)], wr = [0.25, 0.83, sg * 0.13];
    sleeveGeo(g, [sh, el, wr], [0.058, 0.05, 0.04], BODY.sleeve, 5);
    handGeo(g, wr, [0.9, -0.05, -sg * 0.45], [0, 1, 0], -sg, { rect: BODY.hand, len: 0.16, wid: 0.078, curl: 0.12 });
  }
  mesh(group, g, mBody);

  const head = pivot(group, 0, NECK, 0);                 // шарнир на шее
  const hg = new Geo(TO_NEG_Z);
  const UP = 0.118;
  hg.at(T(0.012, UP, 0), () => {
    bareHead(hg, { face: HEADR.face, side: HEADR.side, neck: HEADR.neck });
    if (guard) {
      // фуражка: околыш, тулья шире кверху и выше спереди, козырёк
      const band0 = egg(0.066, 0.1, 0.106, 0.084, HEAD_HI, 0.8), band1 = egg(0.098, 0.1, 0.106, 0.084, HEAD_HI, 0.8);
      const top = egg(0.128, 0.128, 0.118, 0.112, HEAD_HI, 0.85).map((p) => [p[0], p[1] + p[0] * 0.2, p[2]]);
      const n = HEAD_HI.length;
      const cuv = (p, kk, j) => inR(HEADR.xa, (HEAD_HI[j % n] + 180) / 360 + (j === n ? 1 : 0), [0.05, 0.42, 1][kk]);
      hg.loft([band0, band1, top], { uv: cuv, cap1: true });
      const vis = (s) => [3, 4, 5, 6].map((j) => [band0[j][0] * s + (s > 1 ? 0.012 : 0), band0[j][1] - (s > 1 ? 0.02 : 0), band0[j][2] * (s > 1 ? 0.92 : 1)]);
      const a = vis(1), b = vis(1.5);
      for (let j = 0; j < 3; j++) {
        const u0 = inR(HEADR.xb, j / 3, 0.9), u1 = inR(HEADR.xb, (j + 1) / 3, 0.9), d0 = inR(HEADR.xb, j / 3, 0.1), d1 = inR(HEADR.xb, (j + 1) / 3, 0.1);
        hg.quad(a[j], a[j + 1], b[j + 1], b[j], u0, u1, d1, d0, [0.1, -0.2, 0]);
        hg.quad(a[j], a[j + 1], b[j + 1], b[j], u0, u1, d1, d0, [0.1, 0.4, 0]);
      }
    }
    if (hr) {
      // химическая завивка: шапка волос шире черепа, лицо открыто
      const rnd = rng32(977);
      const prof = [[-0.045, 0.06, 0.112, 0.094], [0.01, 0.092, 0.125, 0.106], [0.07, 0.108, 0.128, 0.108], [0.125, 0.098, 0.112, 0.094], [0.158, 0.05, 0.06, 0.052]];
      const rings = prof.map(([y, xf, xb, hw]) => egg(y, xf, xb, hw, HEAD_HI, 0.85).map((p) => [p[0] * (1 + (rnd() - 0.5) * 0.1), p[1] + (rnd() - 0.5) * 0.012, p[2] * (1 + (rnd() - 0.5) * 0.08)]));
      const n = HEAD_HI.length;
      const huv = (p, kk, j) => inR(HEADR.side, 0.05 + 0.9 * Math.abs(HEAD_HI[j % n]) / 180, 0.3 + 0.68 * kk / 4);
      hg.loft(rings, { uv: huv, cap1: true, skip: (kk, j) => kk < 2 && j >= 3 && j < 6 });
    }
  });
  mesh(head, hg, mHead, 0.55);
  return { group, head };
}
