// Строитель сцен: стены с проёмами, полы, потолки, коробки мебели.
// Вся статика копится в группы (материал, зона, часть) и превращается в один меш на группу.
// Им строятся и квартира (js/level.js), и офис (js/office.js).
import * as THREE from 'three';

export const LOW = 0.45;      // выше этой линии стены и декор прячутся в разрезе
export const CELL = 0.6;      // предел стороны квада у стен, полов и потолков
export const FIT = { fit: [0, 0, 1, 1] };
const UP = [0, 1, 0];

const _v = new THREE.Vector3();
const _n = new THREE.Vector3();

// Накопитель квадов и коробок
class Builder {
  constructor() {
    this.groups = new Map();
    this.m = null;          // текущая матрица (для повёрнутых вещей)
    this.stack = [];
    this.track = null;      // габарит текущей вещи в плане
  }

  group(mat, zone, part, shell) {
    const key = `${mat}|${zone}|${part}|${shell ? 's' : 'x'}`;
    let g = this.groups.get(key);
    if (!g) {
      g = { mat, zone, part, shell: !!shell, pos: [], nor: [], uv: [], idx: [] };
      this.groups.set(key, g);
    }
    return g;
  }

  push(m) {
    this.stack.push(this.m);
    this.m = this.m ? this.m.clone().multiply(m) : m.clone();
  }

  pop() {
    this.m = this.stack.pop();
  }

  // прямоугольник: o начало, U и V единичные оси, нормаль = U x V. Режется на клетки не больше cell
  rect(g, o, U, V, ul, vl, uv, cell = CELL) {
    if (ul <= 1e-6 || vl <= 1e-6) return;
    const nu = Math.max(1, Math.ceil(ul / cell - 1e-6));
    const nv = Math.max(1, Math.ceil(vl / cell - 1e-6));
    _n.set(U[1] * V[2] - U[2] * V[1], U[2] * V[0] - U[0] * V[2], U[0] * V[1] - U[1] * V[0]);
    if (this.m) _n.transformDirection(this.m);
    const nx = _n.x, ny = _n.y, nz = _n.z;
    const base = g.pos.length / 3;
    for (let j = 0; j <= nv; j++) {
      const t = (vl * j) / nv;
      for (let i = 0; i <= nu; i++) {
        const s = (ul * i) / nu;
        _v.set(o[0] + U[0] * s + V[0] * t, o[1] + U[1] * s + V[1] * t, o[2] + U[2] * s + V[2] * t);
        if (this.m) _v.applyMatrix4(this.m);
        g.pos.push(_v.x, _v.y, _v.z);
        g.nor.push(nx, ny, nz);
        if (uv.fit) {
          const f = uv.fit;
          g.uv.push(f[0] + (f[2] - f[0]) * (s / ul), f[1] + (f[3] - f[1]) * (t / vl));
        } else {
          g.uv.push((uv.u0 + s) / uv.T, (uv.v0 + t) / uv.T);
        }
        const tr = this.track;
        if (tr) {
          if (_v.x < tr.minX) tr.minX = _v.x;
          if (_v.x > tr.maxX) tr.maxX = _v.x;
          if (_v.z < tr.minZ) tr.minZ = _v.z;
          if (_v.z > tr.maxZ) tr.maxZ = _v.z;
        }
      }
    }
    const w = nu + 1;
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        const a = base + j * w + i, b = a + 1, c = a + w + 1, d = a + w;
        g.idx.push(a, b, c, a, c, d);
      }
    }
  }
}

// mats: {имя: {map: ключ текстуры, color: подкраска, flat: цвет без текстуры, unlit}}.
// В mats обязаны быть 'frame' (откосы проёмов) и материал потолка (по умолчанию 'whitewash').
export function createKit({ ps1, tex, mats, doorH = 2.05, wallT = 0.15, name = 'level' }) {
  tex = tex || {};
  const meta = tex.meta || {};
  const DH = doorH;

  const b = new Builder();        // статика
  const footprints = [];
  const tagged = [];

  // --- материалы ---
  const matCache = new Map();
  const warned = new Set();
  function material(key) {
    let m = matCache.get(key);
    if (m) return m;
    const def = mats[key];
    if (!def) throw new Error(`[${name}] нет материала "${key}"`);
    const opts = { color: def.color !== undefined ? def.color : 0xffffff };
    if (def.unlit) opts.unlit = true;
    if (def.emissive !== undefined) opts.emissive = def.emissive;
    if (def.side !== undefined) opts.side = def.side;
    if (def.tex) {
      // готовая текстура (вывески офиса рисуются на месте)
      opts.map = def.tex;
    } else if (def.map) {
      const t = tex[def.map];
      if (t) {
        opts.map = t;
      } else {
        // текстуры нет: ровный цвет и одно предупреждение
        if (!warned.has(def.map)) {
          warned.add(def.map);
          console.warn(`[${name}] нет текстуры "${def.map}", ставлю ровный цвет`);
        }
        opts.color = def.flat !== undefined ? def.flat : 0x808080;
      }
    }
    m = ps1.material(opts);
    m.name = key;
    matCache.set(key, m);
    return m;
  }
  const tileOf = (key) => {
    const k = mats[key].map;
    const t = k && meta[k] && meta[k].tile;
    return t > 0 ? t : 1;
  };
  // UV в метрах, делённых на шаг текстуры
  const tl = (key, u0 = 0, v0 = 0) => ({ T: tileOf(key), u0, v0 });

  // --- примитивы ---
  // группа статики: G(материал, зона, часть). Части: 'lo' до 0.45 м и мебель, 'up' выше, 'ceil' потолок
  const G = (mat, zone, part = 'lo', shell = false) => b.group(mat, zone, part, shell);

  // вертикальная грань: концы слева направо, если смотреть на лицевую сторону
  function vface(g, ax, az, bx, bz, y0, y1, uv, cell, bld = b) {
    const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz);
    bld.rect(g, [ax, y0, az], [dx / L, 0, dz / L], UP, L, y1 - y0, uv, cell);
  }
  // горизонтальная грань лицом вверх
  function floorQ(g, x0, x1, z0, z1, y, uv, cell, bld = b) {
    bld.rect(g, [x0, y, z1], [1, 0, 0], [0, 0, -1], x1 - x0, z1 - z0, uv, cell);
  }
  // горизонтальная грань лицом вниз
  function ceilQ(g, x0, x1, z0, z1, y, uv, cell, bld = b) {
    bld.rect(g, [x0, y, z0], [1, 0, 0], [0, 0, 1], x1 - x0, z1 - z0, uv, cell);
  }
  // коробка. o.skip: какие грани не строить (px nx py ny pz nz), по умолчанию без дна. o.fit: текстура 0..1 на грань
  function box(g, x0, y0, z0, x1, y1, z1, o = {}) {
    const skip = o.skip !== undefined ? o.skip : 'ny';
    const cell = o.cell || 1.0;
    const bld = o.bld || b;
    const uv = o.fit ? FIT : tl(g.mat, 0, 0);
    if (!skip.includes('px')) vface(g, x1, z1, x1, z0, y0, y1, uv, cell, bld);
    if (!skip.includes('nx')) vface(g, x0, z0, x0, z1, y0, y1, uv, cell, bld);
    if (!skip.includes('pz')) vface(g, x0, z1, x1, z1, y0, y1, uv, cell, bld);
    if (!skip.includes('nz')) vface(g, x1, z0, x0, z0, y0, y1, uv, cell, bld);
    if (!skip.includes('py')) floorQ(g, x0, x1, z0, z1, y1, uv, cell, bld);
    if (!skip.includes('ny')) ceilQ(g, x0, x1, z0, z1, y0, uv, cell, bld);
  }
  // вещь с коллайдером: запоминаем её габарит в плане, чтобы сверить с коллайдерами плана
  function prop(tag, fn) {
    b.track = { tag, minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
    fn();
    footprints.push(b.track);
    b.track = null;
  }
  const place = (x, z, deg) => new THREE.Matrix4().makeRotationY((deg * Math.PI) / 180).setPosition(x, 0, z);

  // --- стена с проёмами ---
  // Концы слева направо, если смотреть из комнаты. bands: полосы по высоте. openings: [{s0, s1, ...}] в метрах от левого конца.
  function wall(zone, ax, az, bx, bz, bands, openings = []) {
    const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz);
    const ux = dx / L, uz = dz / L;
    const nx = -uz, nz = ux;                       // нормаль внутрь комнаты
    const P = (s) => [ax + ux * s, az + uz * s];
    const partOf = (y1) => (y1 <= LOW + 1e-6 ? 'lo' : 'up');

    const solid = (s0, s1) => {
      if (s1 - s0 < 1e-4) return;
      const [x0, z0] = P(s0), [x1, z1] = P(s1);
      for (const bn of bands) {
        vface(G(bn.mat, zone, partOf(bn.y1), true), x0, z0, x1, z1, bn.y0, bn.y1, tl(bn.mat, s0, bn.y0));
      }
    };

    const hole = (op) => {
      if (op.bare) return;                         // пустой пролёт без откосов (выход на марши)
      const h = op.h || DH, d = op.depth;
      const [lx, lz] = P(op.s0), [rx, rz] = P(op.s1);
      const lbx = lx - nx * d, lbz = lz - nz * d, rbx = rx - nx * d, rbz = rz - nz * d;
      const y0o = op.sill || 0;                    // окошко: проём начинается не от пола
      // стена над проёмом и под окошком
      for (const bn of bands) {
        if (bn.y1 > h) {
          const y0 = Math.max(bn.y0, h);
          vface(G(bn.mat, zone, 'up', true), lx, lz, rx, rz, y0, bn.y1, tl(bn.mat, op.s0, y0));
        }
        if (y0o > 0 && bn.y0 < y0o) {
          const y1 = Math.min(bn.y1, y0o);
          vface(G(bn.mat, zone, partOf(y1), true), lx, lz, rx, rz, bn.y0, y1, tl(bn.mat, op.s0, bn.y0));
        }
      }
      // откосы (дверная коробка): половина толщи стены со своей стороны
      for (const [ya, yb, part] of [[0, LOW, 'lo'], [LOW, h, 'up']]) {
        const y0 = Math.max(ya, y0o), y1 = yb;
        if (y1 - y0 < 1e-4) continue;
        const gf = G('frame', zone, part);
        vface(gf, lx, lz, lbx, lbz, y0, y1, tl('frame', 0, y0));
        vface(gf, rbx, rbz, rx, rz, y0, y1, tl('frame', 0, y0));
      }
      // низ перемычки и порог (у окошка: подоконник)
      b.rect(G('frame', zone, 'up'), [lbx, h, lbz], [ux, 0, uz], [nx, 0, nz], op.s1 - op.s0, d, tl('frame'));
      b.rect(G('frame', zone, y0o > LOW ? 'up' : 'lo'), [lx, y0o, lz], [ux, 0, uz], [-nx, 0, -nz], op.s1 - op.s0, d, tl('frame'));
      // закрытое полотно в глубине проёма
      if (op.door) {
        const gap = op.gap || 0;
        vface(G(op.door, zone, 'lo'), lbx, lbz, rbx, rbz, gap, LOW, { fit: [0, gap / h, 1, LOW / h] });
        vface(G(op.door, zone, 'up'), lbx, lbz, rbx, rbz, LOW, h, { fit: [0, LOW / h, 1, 1] });
        // щель под дверью светится
        if (gap > 0 && op.glow) vface(G(op.glow, zone, 'lo'), lbx, lbz, rbx, rbz, 0, gap, FIT);
      }
    };

    const ops = openings.slice().sort((p, q) => p.s0 - q.s0);
    let s = 0;
    for (const op of ops) {
      solid(s, op.s0);
      hole(op);
      s = op.s1;
    }
    solid(s, L);
  }

  // проём из мировых координат вдоль стены в метры от её левого конца
  const span = (start, c0, c1, extra) => ({
    s0: Math.min(Math.abs(c0 - start), Math.abs(c1 - start)),
    s1: Math.max(Math.abs(c0 - start), Math.abs(c1 - start)),
    ...extra,
  });
  const OPEN = { depth: wallT / 2 };

  // коробка комнаты: четыре стены лицом внутрь, пол, потолок
  function shell(z, bands, floorMat, opens, ceilMat = 'whitewash') {
    const o = { n: [], s: [], w: [], e: [], ...opens };
    wall(z.id, z.minX, z.minZ, z.maxX, z.minZ, bands, o.n.map((p) => span(z.minX, p[0], p[1], p[2])));   // северная
    wall(z.id, z.maxX, z.maxZ, z.minX, z.maxZ, bands, o.s.map((p) => span(z.maxX, p[0], p[1], p[2])));   // южная
    wall(z.id, z.minX, z.maxZ, z.minX, z.minZ, bands, o.w.map((p) => span(z.maxZ, p[0], p[1], p[2])));   // западная
    wall(z.id, z.maxX, z.minZ, z.maxX, z.maxZ, bands, o.e.map((p) => span(z.minZ, p[0], p[1], p[2])));   // восточная
    floorQ(G(floorMat, z.id, 'lo', true), z.minX, z.maxX, z.minZ, z.maxZ, 0, tl(floorMat, z.minX, -z.maxZ));
    ceilQ(G(ceilMat, z.id, 'ceil', true), z.minX, z.maxX, z.minZ, z.maxZ, z.ceil, tl(ceilMat, z.minX, z.minZ));
  }

  // накопитель превращается в меши: по одному на группу
  function flush(bld, parent) {
    for (const g of bld.groups.values()) {
      if (!g.idx.length) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(g.pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(g.nor, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(g.uv, 2));
      const n = g.pos.length / 3;
      geo.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(g.idx) : new Uint16Array(g.idx), 1));
      geo.computeBoundingSphere();
      geo.computeBoundingBox();
      const mesh = new THREE.Mesh(geo, material(g.mat));
      mesh.name = `${g.mat}:${g.zone}:${g.part}`;
      mesh.userData = { zone: g.zone, upper: g.part !== 'lo' };
      if (g.part === 'ceil') mesh.userData.ceiling = true;
      if (g.shell) mesh.userData.shell = true;
      parent.add(mesh);
      tagged.push(mesh);
    }
  }

  return {
    b, newBuilder: () => new Builder(),
    footprints, tagged, matCache,
    material, tl, G, vface, floorQ, ceilQ, box, prop, place, wall, span, OPEN, shell, flush,
  };
}
