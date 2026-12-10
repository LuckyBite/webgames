// Процедурные текстуры «Объекта 14».
// Малые холсты (бюджет PS1), всё рисуется попиксельно в буфер и кладётся на canvas.
// ГПСЧ сидированный: картинка одинаковая при каждой загрузке. Звука нет.

// ---------- ГПСЧ и мелочи ----------

function rng32(seed) {
  let a = seed | 0;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// хэш пары целых в 0..1 (для плиток и планок, не зависит от порядка обхода)
function hash2(a, b, s = 0) {
  let h = Math.imul(a | 0, 73856093) ^ Math.imul(b | 0, 19349663) ^ Math.imul(s | 0, 83492791);
  h = Math.imul(h ^ (h >>> 13), 0x5bd1e995);
  h ^= h >>> 15;
  h = Math.imul(h, 0x27d4eb2d);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const mulc = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const mod = (v, m) => ((v % m) + m) % m;
const ri = (rnd, a, b) => a + Math.floor(rnd() * (b - a + 1)); // целое a..b

// ---------- пиксельный буфер ----------

class Pix {
  constructor(w, h, wrap = true) {
    this.w = w; this.h = h; this.wrap = wrap;
    this.d = new Float32Array(w * h * 3);
  }
  // индекс пикселя; у бесшовных координаты заворачиваются, у штучных выход за край игнорируется
  i(x, y) {
    x = Math.floor(x); y = Math.floor(y);
    if (this.wrap) { x = mod(x, this.w); y = mod(y, this.h); }
    else if (x < 0 || y < 0 || x >= this.w || y >= this.h) return -1;
    return (y * this.w + x) * 3;
  }
  set(x, y, c) {
    const i = this.i(x, y); if (i < 0) return;
    this.d[i] = c[0]; this.d[i + 1] = c[1]; this.d[i + 2] = c[2];
  }
  get(x, y) {
    const i = this.i(x, y); if (i < 0) return [0, 0, 0];
    return [this.d[i], this.d[i + 1], this.d[i + 2]];
  }
  mix(x, y, c, a) {
    const i = this.i(x, y); if (i < 0) return;
    const d = this.d;
    d[i] += (c[0] - d[i]) * a; d[i + 1] += (c[1] - d[i + 1]) * a; d[i + 2] += (c[2] - d[i + 2]) * a;
  }
  mul(x, y, k) {
    const i = this.i(x, y); if (i < 0) return;
    this.d[i] *= k; this.d[i + 1] *= k; this.d[i + 2] *= k;
  }
  fill(c) { for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) this.set(x, y, c); }
  rect(x, y, w, h, c, a = 1) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.mix(x + i, y + j, c, a);
  }
  rectMul(x, y, w, h, k) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.mul(x + i, y + j, k);
  }
  // fn(x, y) возвращает цвет пикселя
  each(fn) {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const c = fn(x, y); if (c) this.set(x, y, c);
    }
  }
  // попиксельное зерно, amp в единицах яркости
  grain(rnd, amp) {
    for (let i = 0; i < this.d.length; i += 3) {
      const v = (rnd() - 0.5) * 2 * amp;
      this.d[i] += v; this.d[i + 1] += v; this.d[i + 2] += v;
    }
  }
  // рамка в 1 пиксель
  frame(x, y, w, h, c, a = 1) {
    for (let i = 0; i < w; i++) { this.mix(x + i, y, c, a); this.mix(x + i, y + h - 1, c, a); }
    for (let j = 1; j < h - 1; j++) { this.mix(x, y + j, c, a); this.mix(x + w - 1, y + j, c, a); }
  }
  // вдавленная (inset=true) или выпуклая фаска по периметру прямоугольника
  bevel(x, y, w, h, inset, kDark = 0.72, kLight = 1.1) {
    const a = inset ? kDark : kLight, b = inset ? kLight : kDark;
    for (let i = 0; i < w; i++) { this.mul(x + i, y, a); this.mul(x + i, y + h - 1, b); }
    for (let j = 1; j < h - 1; j++) { this.mul(x, y + j, a); this.mul(x + w - 1, y + j, b); }
  }
  // кладёт буфер на canvas (новый или уже существующий)
  toCanvas(canvas) {
    const c = canvas || document.createElement('canvas');
    if (c.width !== this.w) c.width = this.w;
    if (c.height !== this.h) c.height = this.h;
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

// бесшовный шум значений 0..1, cell — размер пятна в пикселях
function vnoise(rnd, w, h, cell) {
  const gw = Math.max(1, Math.round(w / cell)), gh = Math.max(1, Math.round(h / cell));
  const g = new Float32Array(gw * gh);
  for (let i = 0; i < g.length; i++) g[i] = rnd();
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const fx = x / w * gw, fy = y / h * gh;
    const x0 = Math.floor(fx), y0 = Math.floor(fy);
    let tx = fx - x0, ty = fy - y0;
    tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
    const x1 = (x0 + 1) % gw, y1 = (y0 + 1) % gh;
    const a = g[y0 * gw + x0], b = g[y0 * gw + x1], c = g[y1 * gw + x0], d = g[y1 * gw + x1];
    out[y * w + x] = (a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty;
  }
  return out;
}

// неровное пятно: fn(x, y, s), s = 1 в центре и 0 на краю
function blobShape(rnd, n = 8) {
  const k = []; for (let i = 0; i < n; i++) k.push(0.55 + rnd() * 0.75);
  return k;
}
function blob(shape, cx, cy, r, fn) {
  const n = shape.length, R = Math.ceil(r * 1.35) + 1;
  for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
    const f = (Math.atan2(y, x) / (Math.PI * 2) + 0.5) * n;
    const i0 = Math.floor(f) % n, i1 = (i0 + 1) % n, t = f - Math.floor(f);
    const rr = r * (shape[i0] * (1 - t) + shape[i1] * t);
    const dist = Math.hypot(x, y);
    if (dist <= rr) fn(cx + x, cy + y, 1 - dist / Math.max(rr, 0.001));
  }
}

// блуждающая линия (трещина, царапина)
function walk(rnd, x, y, len, dx, dy, wob, fn) {
  for (let i = 0; i < len; i++) {
    fn(Math.round(x), Math.round(y), i);
    x += dx + (rnd() - 0.5) * wob; y += dy + (rnd() - 0.5) * wob;
  }
}

// штамп по битовой маске из строк ('X' красит)
function stamp(p, x, y, rows, c, a = 1, scale = 1) {
  for (let j = 0; j < rows.length; j++) for (let i = 0; i < rows[j].length; i++) {
    if (rows[j][i] !== 'X') continue;
    for (let sy = 0; sy < scale; sy++) for (let sx = 0; sx < scale; sx++) p.mix(x + i * scale + sx, y + j * scale + sy, c, a);
  }
}

const DIGITS = {
  0: ['XXX', 'X.X', 'X.X', 'X.X', 'XXX'],
  1: ['.X.', 'XX.', '.X.', '.X.', 'XXX'],
  2: ['XXX', '..X', 'XXX', 'X..', 'XXX'],
  3: ['XXX', '..X', '.XX', '..X', 'XXX'],
  4: ['X.X', 'X.X', 'XXX', '..X', '..X'],
};

// крупные пятна тона в 3 ступени, без плавных переходов
function mottle(p, rnd, cell, kLow, kHigh, lo = 0.36, hi = 0.64) {
  const n = vnoise(rnd, p.w, p.h, cell);
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    const v = n[y * p.w + x], chk = (x + y) % 2, e = 0.035;
    if (v < lo - e || (v < lo + e && chk)) p.mul(x, y, kLow);
    else if (v > hi + e || (v > hi - e && chk)) p.mul(x, y, kHigh);
  }
}

// ---------- бесшовные ----------

// болотная масляная краска подъезда: сколы до штукатурки, царапины, потёки
function wallGreen(rnd) {
  const p = new Pix(64, 64);
  const base = [72, 88, 62], plaster = [150, 144, 126], old = [104, 116, 96];
  p.fill(base);
  mottle(p, rnd, 16, 0.9, 1.07);
  mottle(p, rnd, 6, 0.96, 1.03);
  // потёки и следы кисти
  for (let i = 0; i < 12; i++) {
    const x = ri(rnd, 0, 63), y = ri(rnd, 0, 63), len = ri(rnd, 5, 20), k = rnd() < 0.5 ? 0.9 : 1.08;
    for (let j = 0; j < len; j++) p.mul(x, y + j, k);
    p.mul(x, y + len, k < 1 ? 0.82 : 1.14);
  }
  // сколы: по краю старый светлый слой, внутри штукатурка
  const chips = [[14, 12, 5.5], [50, 42, 4], [26, 50, 2.2], [40, 20, 1.6], [4, 34, 1.4], [58, 6, 1.8]];
  for (const [cx, cy, r] of chips) {
    const sh = blobShape(rnd), inside = new Set();
    blob(sh, cx, cy, r, (x, y, s) => {
      if (s < 0.28) p.set(x, y, mulc(old, 0.95 + rnd() * 0.1));
      else { p.set(x, y, mulc(plaster, 0.88 + rnd() * 0.16)); inside.add(mod(x, 64) + mod(y, 64) * 64); }
    });
    // тень от толщины краски по верхней кромке скола
    for (const id of inside) {
      const x = id % 64, y = (id / 64) | 0;
      if (!inside.has(x + mod(y - 1, 64) * 64)) p.mul(x, y, 0.72);
    }
  }
  // царапины
  for (let i = 0; i < 5; i++) {
    const dx = rnd() < 0.5 ? 1 : -1;
    walk(rnd, ri(rnd, 0, 63), ri(rnd, 0, 63), ri(rnd, 7, 18), dx * (0.6 + rnd() * 0.4), 0.5 + rnd() * 0.5, 0.3, (x, y) => p.mix(x, y, plaster, 0.4));
  }
  p.grain(rnd, 3);
  return p;
}

// пожелтевшая побелка с разводами от протечек
function whitewash(rnd) {
  const p = new Pix(64, 64);
  p.fill([176, 170, 150]);
  mottle(p, rnd, 20, 0.94, 1.04);
  mottle(p, rnd, 7, 0.97, 1.02);
  // развод: светлая середина, бурый ободок
  const rim = [136, 118, 84];
  for (const [cx, cy, r] of [[22, 24, 17], [52, 50, 7]]) {
    const sh = blobShape(rnd, 13);
    blob(sh, cx, cy, r, (x, y, s) => {
      if (s < 0.08) p.mix(x, y, rim, 0.28);         // кромка, где вода высохла
      else if (s < 0.18) p.mix(x, y, rim, (x + y) % 2 ? 0.16 : 0.1);
      else p.mix(x, y, rim, 0.09);
    });
    // второй контур внутри: вода приходила не раз
    blob(sh, cx - 2, cy - 1, r * 0.5, (x, y, s) => { if (s < 0.16 && (x + y) % 2) p.mix(x, y, rim, 0.16); });
  }
  // ржавые потёки
  for (const [x, y0, len] of [[44, 4, 22], [45, 8, 30], [47, 2, 14], [9, 46, 12]]) {
    for (let j = 0; j < len; j++) p.mix(x, y0 + j, rim, 0.3 * (1 - j / len) + 0.06);
  }
  // волосяные трещины
  for (let i = 0; i < 3; i++) {
    walk(rnd, ri(rnd, 0, 63), ri(rnd, 0, 63), ri(rnd, 14, 28), 0.8, rnd() - 0.5, 1.1, (x, y) => p.mul(x, y, 0.78));
  }
  // отслоившиеся чешуйки
  for (let i = 0; i < 6; i++) {
    const x = ri(rnd, 0, 63), y = ri(rnd, 0, 63), w = ri(rnd, 2, 4);
    p.rectMul(x, y, w, 2, 1.06); p.rectMul(x, y + 2, w, 1, 0.84);
  }
  p.grain(rnd, 3);
  return p;
}

// лестничный бетон
function concrete(rnd) {
  const p = new Pix(64, 64);
  p.fill([112, 110, 102]);
  mottle(p, rnd, 22, 0.9, 1.06);
  mottle(p, rnd, 8, 0.95, 1.04);
  // щебень и поры
  for (let i = 0; i < 90; i++) {
    const x = ri(rnd, 0, 63), y = ri(rnd, 0, 63);
    if (rnd() < 0.5) p.mul(x, y, 0.72); else p.mul(x, y, 1.18);
  }
  for (let i = 0; i < 14; i++) {
    const x = ri(rnd, 0, 63), y = ri(rnd, 0, 63);
    p.rectMul(x, y, 2, 1, 0.6); p.rectMul(x, y + 1, 2, 1, 1.14);
  }
  // трещина и тёмные пятна
  walk(rnd, 14, 10, 34, 0.4, 1, 0.9, (x, y) => { p.mul(x, y, 0.62); p.mul(x + 1, y, 1.08); });
  walk(rnd, 26, 30, 12, 1, 0.3, 0.8, (x, y) => p.mul(x, y, 0.7));
  for (const [cx, cy, r] of [[44, 18, 7], [20, 44, 5]]) {
    blob(blobShape(rnd), cx, cy, r, (x, y, s) => p.mul(x, y, s < 0.3 ? 0.92 : 0.84));
  }
  p.grain(rnd, 5);
  return p;
}

// мелкая метлахская плитка площадки: охра и коричневая в шахмат, часть битая
function tileFloor(rnd) {
  const p = new Pix(64, 64), S = 8, N = 8;
  const ochre = [142, 118, 86], brown = [98, 74, 58], grout = [62, 56, 48], cement = [112, 104, 90];
  p.each((x, y) => {
    const i = (x / S) | 0, j = (y / S) | 0, lx = x % S, ly = y % S;
    if (lx === 0 || ly === 0) return mulc(grout, 0.9 + hash2(x, y, 3) * 0.25);
    const h = hash2(i, j, 11);
    let c = (i + j) % 2 ? brown : ochre;
    if (h > 0.965) c = cement;                      // плитку заменили раствором
    c = mulc(c, 0.9 + hash2(i, j, 5) * 0.2);
    if (lx === 1 || ly === 1) c = mulc(c, 1.08);    // блик по кромке
    if (lx === S - 1 || ly === S - 1) c = mulc(c, 0.88);
    return c;
  });
  // трещины и отбитые углы
  for (let n = 0; n < 9; n++) {
    const i = ri(rnd, 0, N - 1), j = ri(rnd, 0, N - 1), x0 = i * S, y0 = j * S;
    if (rnd() < 0.6) {
      const dir = rnd() < 0.5 ? 1 : -1;
      walk(rnd, x0 + (dir > 0 ? 1 : S - 1), y0 + ri(rnd, 1, 3), 7, dir, 0.6, 0.5, (x, y) => {
        if (x > x0 && x < x0 + S && y > y0 && y < y0 + S) p.mul(x, y, 0.55);
      });
    } else {
      const cx = x0 + (rnd() < 0.5 ? 1 : S - 1), cy = y0 + (rnd() < 0.5 ? 1 : S - 1);
      blob(blobShape(rnd, 5), cx, cy, 2.2, (x, y) => {
        if (x > x0 && x < x0 + S && y > y0 && y < y0 + S) p.set(x, y, mulc(grout, 1.15));
      });
    }
  }
  mottle(p, rnd, 20, 0.88, 1.04);   // затоптанная грязь
  p.grain(rnd, 4);
  return p;
}

// линолеум с бледным ромбом и протёртой дорожкой
function linoleum(rnd) {
  const p = new Pix(64, 64);
  const base = [126, 100, 66], worn = [142, 124, 96];
  const wn = vnoise(rnd, 64, 64, 7);
  p.each((x, y) => {
    const a = mod(x + y, 16), b = mod(x - y, 16);
    const cellA = Math.floor((x + y) / 16), cellB = Math.floor((x - y) / 16);
    let k = mod(cellA + cellB, 2) ? 1.0 : 0.93;      // ромбы двух тонов
    if (a === 0 || b === 0) k = 0.8;                 // линии узора
    else if (a === 8 && b === 8) k = 1.14;           // точка в центре ромба
    // дорожка: узор стёрт, тон светлее и серее
    const bf = Math.max(0, 1 - Math.abs(x - 32) / 22), wear = wn[y * 64 + x] * bf;
    let c = mulc(base, k);
    if (wear > 0.42) c = mixc(mulc(base, 1 + (k - 1) * 0.35), worn, 0.34);
    else if (wear > 0.3) c = mixc(mulc(base, 1 + (k - 1) * 0.65), worn, (x + y) % 2 ? 0.2 : 0.12);
    return c;
  });
  mottle(p, rnd, 18, 0.93, 1.04);
  // чёрные чиркаши от подошв
  for (let i = 0; i < 7; i++) {
    walk(rnd, ri(rnd, 18, 46), ri(rnd, 0, 63), ri(rnd, 3, 7), rnd() - 0.5, 1, 0.4, (x, y) => p.mul(x, y, 0.66));
  }
  p.grain(rnd, 3.5);
  return p;
}

// паркет ёлочкой, лак вытерт
function parquet(rnd) {
  const p = new Pix(64, 64), U = 4, N = 4, P = 2 * N, cells = 64 / U;
  const tones = [[124, 92, 58], [108, 80, 52], [134, 102, 66], [98, 72, 48], [118, 90, 62]];
  const gap = [50, 36, 26];
  p.each((x, y) => {
    const i = (x / U) | 0, j = (y / U) | 0, m = mod(i - j, P);
    let pi, pj, along, across, horiz;
    if (m < N) { horiz = 1; pi = i - m; pj = j; along = x - pi * U; across = y - j * U; }
    else { horiz = 0; pi = i; pj = j - (P - 1 - m); along = y - pj * U; across = x - i * U; }
    const a = mod(pi, cells), b = mod(pj, cells);
    const h = hash2(a, b, horiz ? 21 : 57);
    let c = tones[Math.floor(h * tones.length)];
    c = mulc(c, horiz ? 1.04 : 0.95);                           // свет по-разному ложится на два направления
    if (across === 0 || along === 0) return mixc(c, gap, 0.75); // щели
    if (hash2(a * 16 + across, b, 77) < 0.3) c = mulc(c, 0.9);  // волокно вдоль планки
    if (across === 1) c = mulc(c, 1.07);
    return c;
  });
  // вытертый лак и въевшаяся грязь
  const n = vnoise(rnd, 64, 64, 14);
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    const v = n[y * 64 + x];
    if (v > 0.68) p.mix(x, y, [146, 130, 104], 0.2); else if (v < 0.3) p.mul(x, y, 0.84);
  }
  // выпавшая планка не нужна, хватит пары тёмных щелей пошире
  p.grain(rnd, 4);
  return p;
}

// выцветшие обои: вертикальная полоса, мелкий цветок, жирные пятна
function wallpaper(rnd) {
  const p = new Pix(64, 64);
  const a = [152, 140, 114], b = [140, 130, 108], line = [118, 100, 88];
  const petal = [136, 104, 96], heart = [150, 126, 78], leaf = [104, 110, 84];
  p.each((x, y) => {
    const s = x % 16;
    if (s === 9 || s === 15) return line;
    if (s === 12) return mulc(b, 0.93);            // тонкая жилка в узкой полосе
    return s > 9 ? b : a;
  });
  // цветок в широкой полосе, через раз со сдвигом
  const flower = ['.X.X.', 'XXXXX', '.XOX.', 'XXXXX', '.X.X.'];
  for (let col = 0; col < 4; col++) for (let row = 0; row < 4; row++) {
    const x = col * 16 + 2, y = row * 16 + (col % 2 ? 10 : 2);
    stamp(p, x, y, flower, petal, 0.8);
    p.set(x + 2, y + 2, heart);
    p.set(x + 2, y + 5, leaf); p.set(x + 2, y + 6, leaf); p.set(x + 2, y + 7, leaf);   // стебель
    p.set(x + 1, y + 6, leaf); p.set(x + 3, y + 7, leaf); p.set(x + 4, y + 6, leaf);   // листья
    p.set(x + 2, y - 3 + 16, mulc(petal, 1.02));                                        // бутон между цветками
  }
  mottle(p, rnd, 24, 0.93, 1.05);   // выгорело пятнами
  // жирные пятна
  const grease = [104, 90, 62];
  for (const [cx, cy, r] of [[20, 36, 8], [50, 14, 5], [44, 54, 4]]) {
    blob(blobShape(rnd, 9), cx, cy, r, (x, y, s) => p.mix(x, y, grease, s < 0.25 ? 0.2 : 0.38));
  }
  // подтёк сверху вниз
  for (let j = 0; j < 22; j++) p.mix(6, 40 + j, grease, 0.3);
  p.grain(rnd, 3);
  return p;
}

// кухонная моющаяся краска: бледная сине-зелёная, внизу грязь, вверху копоть
// Шов по вертикали приходится на грязную полосу, поэтому tile = 1.3 м: грязь у пола и под потолком
function wallpaperKitchen(rnd) {
  const p = new Pix(64, 64);
  const base = [126, 146, 138], dirt = [84, 82, 66], soot = [86, 90, 86];
  p.fill(base);
  mottle(p, rnd, 18, 0.94, 1.04);
  const n = vnoise(rnd, 64, 1, 7);   // неровная кромка грязи
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    const up = 63 - y;                       // высота от нижнего края
    const edge = 12 + n[x] * 10;
    const chk = (x + y) % 2;                 // шашечка на границах вместо ровной ступени
    if (up < edge * 0.35) p.mix(x, y, dirt, 0.36);
    else if (up < edge * 0.7) p.mix(x, y, dirt, chk ? 0.36 : 0.18);
    else if (up < edge) p.mix(x, y, dirt, 0.18);
    else if (up < edge + 3 && chk) p.mix(x, y, dirt, 0.18);
    if (y < 2) p.mix(x, y, soot, 0.3); else if (y < 5 + n[(x + 20) % 64] * 4) p.mix(x, y, soot, chk ? 0.26 : 0.12);
  }
  // брызги и подтёки
  for (let i = 0; i < 9; i++) {
    const x = ri(rnd, 0, 63), y = ri(rnd, 24, 58), len = ri(rnd, 3, 12);
    for (let j = 0; j < len; j++) p.mix(x, y + j, dirt, 0.3);
  }
  for (let i = 0; i < 16; i++) p.mix(ri(rnd, 0, 63), ri(rnd, 30, 63), dirt, 0.45);
  // вздувшаяся краска и скол
  for (const [cx, cy, r] of [[14, 22, 3], [46, 34, 2.5]]) {
    const sh = blobShape(rnd, 6);
    blob(sh, cx, cy, r, (x, y, s) => { if (s < 0.3) p.mul(x, y, 0.84); else p.set(x, y, [160, 158, 146]); });
  }
  p.grain(rnd, 3);
  return p;
}

// белый кафель, серая затирка, грязь
function kitchenTile(rnd) {
  const p = new Pix(64, 64), S = 16;
  const tile = [178, 178, 168], grout = [106, 104, 96], cement = [116, 112, 102];
  p.each((x, y) => {
    const i = (x / S) | 0, j = (y / S) | 0, lx = x % S, ly = y % S;
    if (lx === 0 || ly === 0) return mulc(grout, 0.85 + hash2(x, y, 9) * 0.3);
    let c = mulc(tile, 0.94 + hash2(i, j, 4) * 0.1);
    if (hash2(i, j, 8) > 0.9) c = mixc(c, [170, 160, 128], 0.5);   // пожелтевшая плитка
    if (lx === 1 || ly === 1) c = mulc(c, 1.06);
    if (lx === S - 1 || ly === S - 1) c = mulc(c, 0.86);
    return c;
  });
  // одна плитка отвалилась, одна треснула
  p.each((x, y) => (x > 32 && x < 48 && y > 16 && y < 32) ? mulc(cement, 0.86 + hash2(x >> 1, y >> 1, 2) * 0.24) : null);
  p.rectMul(33, 17, 15, 1, 0.7); p.rectMul(33, 17, 1, 15, 0.7);
  walk(rnd, 1, 52, 15, 1, -0.5, 0.6, (x, y) => { if (x < 16 && y > 48) p.mul(x, y, 0.6); });
  // жирные подтёки от швов вниз
  const grime = [108, 96, 70];
  for (let i = 0; i < 12; i++) {
    const x = ri(rnd, 0, 63), y = ri(rnd, 0, 3) * S, len = ri(rnd, 3, 10);
    for (let j = 1; j <= len; j++) p.mix(x, y + j, grime, 0.34 - j * 0.02);
  }
  for (const [cx, cy, r] of [[24, 40, 7], [56, 8, 5]]) {
    blob(blobShape(rnd), cx, cy, r, (x, y, s) => p.mix(x, y, grime, s < 0.3 ? 0.12 : 0.24));
  }
  p.grain(rnd, 3);
  return p;
}

// тёмный лакированный шпон стенки
function wood(rnd) {
  const p = new Pix(64, 64);
  const base = [74, 46, 32], dark = [44, 28, 22], light = [104, 68, 44];
  const col = vnoise(rnd, 64, 1, 3), wide = vnoise(rnd, 64, 1, 16);
  p.each((x, y) => {
    let k = 0.88 + col[x] * 0.24;
    if (wide[x] > 0.62) k *= 1.12; else if (wide[x] < 0.3) k *= 0.9;
    return mulc(base, k);
  });
  // волокна: тёмные и светлые жилки с лёгким изгибом
  for (let i = 0; i < 9; i++) {
    const c = rnd() < 0.65 ? dark : light, a = rnd() < 0.5 ? 0.5 : 0.32;
    const x0 = ri(rnd, 0, 63), ph = rnd() * 6.28, amp = 1 + rnd() * 2.5;
    for (let y = 0; y < 64; y++) {
      const x = x0 + Math.round(Math.sin(y / 64 * Math.PI * 2 + ph) * amp);
      if (hash2(x0, y >> 2, 31) > 0.2) p.mix(x, y, c, a);
    }
  }
  // глазки шпона
  for (const [cx, cy] of [[18, 20], [46, 50]]) {
    for (let j = -3; j <= 3; j++) for (let i = -2; i <= 2; i++) {
      const d = Math.abs(i) * 1.5 + Math.abs(j);
      if (d === 3) p.mix(cx + i, cy + j, dark, 0.5); else if (d < 2) p.mix(cx + i, cy + j, dark, 0.3);
    }
  }
  // пыль и потёртый лак
  mottle(p, rnd, 20, 0.93, 1.06);
  for (let i = 0; i < 4; i++) {
    walk(rnd, ri(rnd, 0, 63), ri(rnd, 0, 63), ri(rnd, 5, 12), 1, 0.2, 0.3, (x, y) => p.mix(x, y, [128, 112, 96], 0.3));
  }
  p.grain(rnd, 2.5);
  return p;
}

// буро-зелёная обивка кресла и дивана
function fabric(rnd) {
  const p = new Pix(64, 64);
  const base = [88, 82, 60];
  p.each((x, y) => {
    let k = (x + y) % 2 ? 1.06 : 0.94;                    // переплетение
    if (mod(x - y, 8) === 0) k *= 0.84;                   // саржевая диагональ
    if (mod(x + y, 16) === 0 && mod(x - y, 8) === 4) k *= 1.22;   // узелки букле
    return mulc(base, k);
  });
  mottle(p, rnd, 16, 0.9, 1.06);
  // вытертые места и пятно
  for (const [cx, cy, r] of [[20, 18, 8], [48, 46, 6]]) {
    blob(blobShape(rnd), cx, cy, r, (x, y, s) => p.mix(x, y, [124, 116, 94], s < 0.3 ? 0.14 : 0.28));
  }
  blob(blobShape(rnd), 44, 14, 5, (x, y, s) => p.mul(x, y, s < 0.25 ? 0.9 : 0.78));
  p.grain(rnd, 4);
  return p;
}

// полосатая дорожка: полосы идут вдоль V, по U один повтор равен ширине дорожки
function rug(rnd) {
  const p = new Pix(64, 64);
  const red = [104, 60, 50], green = [78, 86, 70], ochre = [134, 110, 72], cream = [150, 138, 114], dark = [54, 42, 38];
  // половина ширины, вторая зеркальная
  const half = [];
  const push = (c, n) => { for (let i = 0; i < n; i++) half.push(c); };
  push(dark, 3); push(ochre, 2); push(green, 5); push(cream, 1); push(red, 7); push(dark, 1);
  push(ochre, 3); push(dark, 1); push(green, 4); push(cream, 1); push(red, 4);
  p.each((x, y) => {
    const c = half[x < 32 ? x : 63 - x];
    let k = y % 2 ? 0.93 : 1.03;                   // уток
    if (hash2(x, y >> 1, 13) > 0.8) k *= 0.9;      // ворс
    return mulc(c, k);
  });
  // вытоптанная середина и грязь по краям
  const n = vnoise(rnd, 64, 64, 12);
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    const v = n[y * 64 + x], d = Math.abs(x - 31.5);
    if (d < 14 && v > 0.5) p.mix(x, y, [128, 118, 100], 0.26);
    else if (v < 0.25) p.mul(x, y, 0.9);
  }
  p.grain(rnd, 5);
  return p;
}

// тяжёлая штора: вертикальные складки ступенями
function curtain(rnd) {
  const p = new Pix(64, 64);
  const base = [112, 98, 66];
  const steps = [0.56, 0.74, 0.9, 1.04, 1.18];
  p.each((x, y) => {
    const xx = x + 0.7 * Math.sin(y / 64 * Math.PI * 2);            // складки чуть гуляют по высоте
    const f = 0.5 + 0.3 * Math.sin(xx / 64 * Math.PI * 2 * 3 + 0.4) + 0.2 * Math.sin(xx / 64 * Math.PI * 2 * 5 + 1.9);
    let k = steps[Math.max(0, Math.min(4, Math.floor(f * 5)))];
    if (y % 2) k *= 0.96;                                            // нить
    if (mod(x, 8) === 3 && mod(y + (x >> 3) * 4, 8) === 2) k *= 0.8; // тканый мелкий узор
    return mulc(base, k);
  });
  mottle(p, rnd, 22, 0.93, 1.04);
  p.grain(rnd, 3.5);
  return p;
}

// серо-белая краска по металлу: потёки, сколы
function metal(rnd) {
  const p = new Pix(64, 64);
  p.fill([164, 164, 154]);
  const col = vnoise(rnd, 64, 1, 2);
  p.each((x, y) => mulc(p.get(x, y), 0.96 + col[x] * 0.08));
  mottle(p, rnd, 18, 0.96, 1.02);
  // потёки: светлый бок, тень, капля внизу
  for (let i = 0; i < 4; i++) {
    const x = ri(rnd, 0, 63), y = ri(rnd, 0, 63), len = ri(rnd, 6, 16);
    for (let j = 0; j < len; j++) { p.mul(x, y + j, 1.08); p.mul(x + 1, y + j, 0.86); }
    p.rectMul(x, y + len, 2, 2, 1.08); p.rectMul(x, y + len + 2, 2, 1, 0.78);
  }
  // сколы до тёмного грунта с ржавой каймой
  for (let i = 0; i < 6; i++) {
    const cx = ri(rnd, 0, 63), cy = ri(rnd, 0, 63), sh = blobShape(rnd, 6);
    blob(sh, cx, cy, 1.4 + rnd() * 2, (x, y, s) => p.set(x, y, s < 0.35 ? [112, 88, 68] : [62, 58, 54]));
  }
  // жёлтые пятна старости
  for (const [cx, cy, r] of [[14, 40, 7], [50, 16, 6]]) {
    blob(blobShape(rnd, 11), cx, cy, r, (x, y, s) => p.mix(x, y, [150, 138, 104], s < 0.3 ? 0.08 : 0.15));
  }
  p.grain(rnd, 3);
  return p;
}

// ржавчина
function rust(rnd) {
  const p = new Pix(64, 64);
  const base = [100, 70, 52], dark = [64, 48, 42], light = [122, 90, 62], pit = [42, 32, 30];
  const n1 = vnoise(rnd, 64, 64, 12), n2 = vnoise(rnd, 64, 64, 4), n3 = vnoise(rnd, 64, 64, 2);
  p.each((x, y) => {
    const v = n1[y * 64 + x] * 0.4 + n2[y * 64 + x] * 0.35 + n3[y * 64 + x] * 0.25;
    return v < 0.38 ? dark : v < 0.55 ? base : v < 0.66 ? light : mulc(base, 0.9);
  });
  // язвы и чешуя
  for (let i = 0; i < 40; i++) p.set(ri(rnd, 0, 63), ri(rnd, 0, 63), pit);
  for (let i = 0; i < 10; i++) {
    const x = ri(rnd, 0, 63), y = ri(rnd, 0, 63), w = ri(rnd, 2, 5);
    p.rectMul(x, y, w, 1, 1.2); p.rectMul(x, y + 1, w, 1, 0.66);
  }
  // остатки серой краски
  for (let i = 0; i < 3; i++) {
    blob(blobShape(rnd, 6), ri(rnd, 0, 63), ri(rnd, 0, 63), 1.5 + rnd() * 2, (x, y, s) => { if (s > 0.2) p.set(x, y, [116, 112, 102]); });
  }
  p.grain(rnd, 5);
  return p;
}

// серо-бурая шерстяная вязка: платок, кофта
function shawl(rnd) {
  const p = new Pix(64, 64);
  const grey = [104, 98, 90], brown = [98, 84, 70];
  const K = [[1.14, 0.86, 0.86, 1.14], [1.06, 1.0, 1.0, 1.06], [0.8, 1.1, 1.1, 0.8], [0.7, 0.94, 0.94, 0.7]];
  p.each((x, y) => {
    const band = (y >> 4) % 2;                       // широкие полосы двух тонов
    let c = band ? brown : grey;
    if (y % 16 === 0) c = mulc(c, 0.8);
    return mulc(c, K[y % 4][x % 4]);
  });
  mottle(p, rnd, 14, 0.9, 1.05);
  // катышки и затяжки
  for (let i = 0; i < 26; i++) p.mul(ri(rnd, 0, 63), ri(rnd, 0, 63), 1.25);
  for (let i = 0; i < 3; i++) { const x = ri(rnd, 0, 63), y = ri(rnd, 0, 63); p.rectMul(x, y, ri(rnd, 4, 8), 1, 0.7); }
  p.grain(rnd, 4);
  return p;
}

// серо-белая ткань лабораторного халата
function coat(rnd) {
  const p = new Pix(64, 64);
  const base = [170, 170, 160];
  const fold = vnoise(rnd, 64, 1, 9);
  p.each((x, y) => {
    let k = (x + y) % 2 ? 1.02 : 0.97;
    k *= fold[x] < 0.3 ? 0.94 : fold[x] > 0.7 ? 1.03 : 1;    // мягкие вертикальные заломы
    return mulc(base, k);
  });
  // строчка шва и застиранные пятна
  for (let y = 0; y < 64; y++) if (y % 3) p.mul(40, y, 0.82);
  for (const [cx, cy, r] of [[16, 44, 7], [52, 20, 5]]) {
    blob(blobShape(rnd, 11), cx, cy, r, (x, y, s) => p.mix(x, y, [140, 132, 108], s < 0.3 ? 0.07 : 0.12));
  }
  mottle(p, rnd, 20, 0.97, 1.015);
  p.grain(rnd, 3);
  return p;
}

// тёмно-серая брючная ткань
function trousers(rnd) {
  const p = new Pix(64, 64);
  const base = [52, 52, 56];
  const fold = vnoise(rnd, 64, 1, 10);
  p.each((x, y) => {
    let k = mod(x - y, 4) === 0 ? 1.16 : mod(x - y, 4) === 2 ? 0.9 : 1;   // диагональ саржи
    k *= fold[x] < 0.3 ? 0.84 : fold[x] > 0.72 ? 1.1 : 1;
    return mulc(base, k);
  });
  mottle(p, rnd, 18, 0.9, 1.06);
  p.grain(rnd, 3);
  return p;
}

// бледная сероватая кожа
function skin(rnd) {
  const p = new Pix(32, 32);
  p.fill([162, 150, 138]);
  const n = vnoise(rnd, 32, 32, 9);
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
    const v = n[y * 32 + x];
    const chk = (x + y) % 2;
    if (v < 0.27 || (v < 0.33 && chk)) p.mix(x, y, [132, 130, 132], 0.24);   // синюшные пятна
    else if (v > 0.73 || (v > 0.67 && chk)) p.mix(x, y, [174, 160, 142], 0.34);
  }
  for (let i = 0; i < 6; i++) p.mix(ri(rnd, 0, 31), ri(rnd, 0, 31), [110, 96, 88], 0.45);  // пятнышки
  p.grain(rnd, 3);
  return p;
}

// белая эмаль плиты и холодильника: сколы до чёрного металла, ржавые подтёки
function enamel(rnd) {
  const p = new Pix(64, 64);
  p.fill([184, 184, 176]);
  mottle(p, rnd, 22, 0.97, 1.02);
  const rim = [104, 80, 62], steel = [58, 54, 52];
  for (const [cx, cy, r] of [[14, 12, 3], [46, 34, 4], [28, 52, 1.8], [60, 58, 1.4]]) {
    const sh = blobShape(rnd, 7);
    // подтёк ржавчины вниз от скола
    const len = Math.round(r * 2.5 + rnd() * 6);
    for (let j = 0; j < len; j++) {
      const a = 0.22 * (1 - j / len);
      p.mix(cx, cy + r + j, rim, a); if (j < len * 0.6) p.mix(cx - 1, cy + r + j, rim, a * 0.6);
    }
    blob(sh, cx, cy, r, (x, y, s) => {
      if (s < 0.2) p.set(x, y, mulc(rim, 0.95 + rnd() * 0.15));
      else p.set(x, y, mulc(steel, 0.85 + rnd() * 0.3));
    });
    blob(sh, cx - 1, cy - 1, r + 1.2, (x, y, s) => { if (s < 0.1) p.mul(x, y, 1.05); });   // блик по кромке эмали
  }
  // жёлтые разводы и царапины
  for (const [cx, cy, r] of [[30, 26, 9], [54, 8, 5]]) {
    blob(blobShape(rnd), cx, cy, r, (x, y, s) => { const c = p.get(x, y); if (c[0] > 120) p.mix(x, y, [164, 152, 118], s < 0.3 ? 0.14 : 0.26); });
  }
  for (let i = 0; i < 5; i++) {
    walk(rnd, ri(rnd, 0, 63), ri(rnd, 0, 63), ri(rnd, 5, 14), 1, rnd() * 0.6 - 0.3, 0.2, (x, y) => { if (p.get(x, y)[0] > 120) p.mul(x, y, 0.84); });
  }
  p.grain(rnd, 2.5);
  return p;
}

function white() {
  const p = new Pix(4, 4);
  p.fill([255, 255, 255]);
  return p;
}

// ---------- штучные ----------

// дверь под коричневым дерматином: ромбы, гвозди, глазок, чистое место под номерок вверху
function doorLeather(rnd) {
  const W = 64, H = 128, p = new Pix(W, H, false);
  const base = [90, 62, 44], trim = [66, 44, 32], brass = [148, 128, 90], metalC = [118, 114, 104];
  const plate = { x0: 21, x1: 43, y0: 11, y1: 26 };     // место под номерок
  const K = [0.62, 0.84, 0.95, 1.0, 1.05, 1.09, 1.12, 1.12, 1.12];
  p.each((x, y) => {
    if (x < 3 || x >= W - 3 || y < 3 || y >= H - 3) return trim;
    if (x >= plate.x0 && x < plate.x1 && y >= plate.y0 && y < plate.y1) return mulc(base, 1.02);
    const a = mod(x + y, 16), b = mod(x - y, 16);
    const d = Math.min(Math.min(a, 16 - a), Math.min(b, 16 - b));
    let k = K[d];
    // подушка: свет сверху, низ ромба темнее
    if (d > 1 && mod(y, 16) > 8) k *= 0.93;
    return mulc(base, k);
  });
  // гвозди в узлах ромбов
  for (let y = 8; y < H - 4; y += 8) for (let x = 8; x < W - 4; x += 8) {
    if (((x >> 3) + (y >> 3)) % 2) continue;
    if (x >= plate.x0 - 2 && x < plate.x1 + 2 && y >= plate.y0 - 2 && y < plate.y1 + 2) continue;
    p.set(x, y, brass); p.set(x - 1, y, mulc(brass, 0.8)); p.set(x, y - 1, mulc(brass, 1.12));
    p.mul(x + 1, y + 1, 0.5); p.mul(x, y + 1, 0.6);
  }
  // гвозди по окантовке и строчка вокруг номерка
  for (let x = 5; x < W - 3; x += 5) { p.set(x, 1, brass); p.set(x, H - 2, mulc(brass, 0.8)); }
  for (let y = 5; y < H - 3; y += 5) { p.set(1, y, brass); p.set(W - 2, y, mulc(brass, 0.8)); }
  p.rectMul(3, 3, W - 6, 1, 0.7); p.rectMul(3, 3, 1, H - 6, 0.7);
  p.frame(plate.x0, plate.y0, plate.x1 - plate.x0, plate.y1 - plate.y0, [50, 34, 26], 0.6);
  // глазок
  const ex = 32, ey = 38;
  for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
    const d = Math.hypot(i, j);
    if (d < 1.5) p.set(ex + i, ey + j, [14, 14, 16]); else if (d < 2.4) p.set(ex + i, ey + j, metalC);
  }
  p.set(ex - 1, ey - 1, [176, 176, 168]); p.rectMul(ex - 2, ey + 3, 5, 1, 0.7);
  // накладка, ручка, скважина
  p.rect(53, 60, 5, 22, metalC); p.frame(53, 60, 5, 22, [40, 34, 30], 0.7);
  p.rect(51, 65, 8, 3, [140, 136, 124]); p.rectMul(51, 68, 8, 1, 0.5);
  p.set(55, 75, [16, 14, 14]); p.set(55, 76, [16, 14, 14]); p.set(55, 77, [16, 14, 14]);
  // засаленное место у ручки, потёртости внизу, порез с ватой
  blob(blobShape(rnd), 46, 70, 8, (x, y, s) => { if (x < 53 && x > 3) p.mul(x, y, s < 0.3 ? 0.92 : 0.82); });
  for (const [cx, cy, r] of [[20, 116, 6], [44, 112, 5], [30, 122, 4]]) {
    blob(blobShape(rnd), cx, cy, r, (x, y, s) => { if (x > 3 && x < W - 4 && y < H - 4) p.mix(x, y, [126, 100, 78], s < 0.3 ? 0.16 : 0.3); });
  }
  walk(rnd, 12, 94, 9, 0.9, 0.7, 0.3, (x, y, i) => {
    p.set(x, y, [36, 24, 20]);
    if (i > 2 && i < 7) { p.set(x, y + 1, [150, 144, 126]); p.set(x - 1, y + 1, [132, 126, 110]); }
  });
  mottle(p, rnd, 26, 0.93, 1.04);
  p.grain(rnd, 3);
  return p;
}

// межкомнатная дверь: пожелтевшая белая краска, две филёнки, ручка
function doorWood(rnd) {
  const W = 64, H = 128, p = new Pix(W, H, false);
  const paint = [174, 168, 146], woodC = [122, 98, 70];
  const col = vnoise(rnd, W, 1, 2);
  p.each((x, y) => mulc(paint, 0.97 + col[x] * 0.06));
  mottle(p, rnd, 26, 0.94, 1.03);
  // филёнки: вдавлены, сверху и слева тень
  for (const [x0, y0, w, h] of [[10, 10, 44, 48], [10, 68, 44, 50]]) {
    p.rectMul(x0, y0, w, h, 0.95);
    p.bevel(x0, y0, w, h, true, 0.66, 1.08);
    p.bevel(x0 + 1, y0 + 1, w - 2, h - 2, true, 0.74, 1.06);
    p.bevel(x0 + 4, y0 + 4, w - 8, h - 8, false, 0.88, 1.05);   // выпуклая середина филёнки
  }
  // кромка полотна
  p.bevel(0, 0, W, H, false, 0.78, 1.04);
  // желтизна и грязь у ручки
  const yel = [156, 142, 104];
  for (const [cx, cy, r] of [[24, 30, 12], [40, 96, 14], [8, 60, 6]]) {
    blob(blobShape(rnd), cx, cy, r, (x, y, s) => p.mix(x, y, yel, s < 0.3 ? 0.12 : 0.24));
  }
  blob(blobShape(rnd), 52, 64, 10, (x, y, s) => p.mix(x, y, [96, 88, 70], s < 0.3 ? 0.14 : 0.3));
  // ручка: накладка и скоба
  p.rect(54, 54, 5, 20, [112, 110, 102]); p.frame(54, 54, 5, 20, [50, 48, 44], 0.7);
  p.rect(50, 61, 8, 3, [84, 82, 76]); p.rectMul(50, 61, 8, 1, 1.4); p.rectMul(50, 64, 8, 1, 0.6);
  p.set(56, 69, [20, 20, 20]); p.set(56, 70, [20, 20, 20]);
  // сколы краски до дерева, чаще внизу
  for (const [cx, cy, r] of [[6, 122, 4], [30, 124, 3], [58, 118, 3.5], [12, 66, 2], [52, 10, 2], [20, 119, 2]]) {
    const sh = blobShape(rnd, 6);
    blob(sh, cx, cy, r, (x, y, s) => p.set(x, y, s < 0.25 ? mulc(paint, 0.8) : mulc(woodC, 0.85 + rnd() * 0.25)));
  }
  // следы от обуви внизу и потёки краски
  for (let i = 0; i < 7; i++) {
    walk(rnd, ri(rnd, 4, 52), ri(rnd, 108, 124), ri(rnd, 4, 9), 1, rnd() * 0.4 - 0.2, 0.3, (x, y) => p.mul(x, y, 0.72));
  }
  for (let i = 0; i < 5; i++) {
    const x = ri(rnd, 2, 61), y = ri(rnd, 4, 100), len = ri(rnd, 5, 12);
    for (let j = 0; j < len; j++) p.mul(x, y + j, 1.05);
    p.mul(x, y + len, 0.84);
  }
  p.grain(rnd, 3);
  return p;
}

// серая стальная дверь
function doorMetal(rnd) {
  const W = 64, H = 128, p = new Pix(W, H, false);
  const steel = [100, 104, 102], rustC = [98, 70, 54], rivet = [132, 134, 130];
  const col = vnoise(rnd, W, 1, 2);
  p.each((x, y) => mulc(steel, 0.96 + col[x] * 0.08));
  mottle(p, rnd, 28, 0.92, 1.05);
  // рама из уголка и сварной шов посередине
  p.rectMul(0, 0, W, 4, 0.8); p.rectMul(0, H - 4, W, 4, 0.74); p.rectMul(0, 4, 4, H - 8, 0.84); p.rectMul(W - 4, 4, 4, H - 8, 0.76);
  p.rectMul(4, 4, W - 8, 1, 0.66); p.rectMul(4, 4, 1, H - 8, 0.66);
  p.rectMul(4, H - 5, W - 8, 1, 1.12); p.rectMul(W - 5, 4, 1, H - 8, 1.12);
  for (let x = 5; x < W - 5; x++) { p.mul(x, 63, hash2(x, 1, 6) > 0.4 ? 0.66 : 0.82); p.mul(x, 64, 1.12); }
  // заклёпки и ржавые подтёки от них
  const rivs = [];
  for (let x = 8; x < W - 6; x += 12) { rivs.push([x, 8], [x, H - 10], [x, 60], [x, 67]); }
  for (let y = 22; y < H - 12; y += 14) { rivs.push([8, y], [W - 9, y]); }
  for (const [x, y] of rivs) {
    p.set(x, y, rivet); p.set(x + 1, y, mulc(rivet, 0.9)); p.set(x, y + 1, mulc(rivet, 0.8)); p.set(x + 1, y + 1, mulc(steel, 0.5));
    if (hash2(x, y, 44) > 0.45) {
      const len = 3 + Math.floor(hash2(x, y, 45) * 9);
      for (let j = 0; j < len; j++) p.mix(x, y + 2 + j, rustC, 0.5 * (1 - j / len));
    }
  }
  // глазок, ручка-скоба, замок
  for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
    const d = Math.hypot(i, j);
    if (d < 1.5) p.set(32 + i, 40 + j, [12, 12, 14]); else if (d < 2.4) p.set(32 + i, 40 + j, [130, 132, 128]);
  }
  p.set(31, 39, [150, 152, 150]);
  p.rect(51, 72, 3, 16, [58, 60, 60]); p.rectMul(51, 72, 1, 16, 1.5); p.rectMul(54, 73, 1, 16, 0.6);
  p.rect(49, 94, 7, 9, [80, 82, 82]); p.frame(49, 94, 7, 9, [40, 40, 40], 0.7);
  p.set(52, 97, [10, 10, 10]); p.set(52, 98, [10, 10, 10]); p.set(52, 99, [10, 10, 10]);
  // ржавчина снизу, вмятина, царапины
  const n = vnoise(rnd, W, 1, 6);
  for (let x = 0; x < W; x++) {
    const hgt = 4 + n[x] * 14;
    for (let j = 0; j < hgt; j++) p.mix(x, H - 1 - j, rustC, j < hgt * 0.5 ? 0.62 : 0.3);
  }
  blob(blobShape(rnd), 22, 96, 7, (x, y, s) => p.mul(x, y, s < 0.3 ? 1.06 : 0.88));
  for (let i = 0; i < 6; i++) {
    walk(rnd, ri(rnd, 6, 40), ri(rnd, 12, 110), ri(rnd, 6, 16), 1, rnd() - 0.5, 0.3, (x, y) => p.mul(x, y, 1.2));
  }
  p.grain(rnd, 3.5);
  return p;
}

// настенный ковёр: кайма, центральный медальон, выцвел и запылён
function carpet(rnd) {
  const W = 128, H = 96, p = new Pix(W, H, false);
  const R = [106, 62, 54], D = [50, 36, 36], C = [154, 140, 110], O = [136, 108, 70], B = [72, 76, 78];
  p.each((x, y) => {
    const mx = x < W / 2 ? x : W - 1 - x, my = y < H / 2 ? y : H - 1 - y;   // зеркало по обеим осям
    const ax = W / 2 - 1 - mx, ay = H / 2 - 1 - my;                          // от центра
    const d = Math.min(mx, my);
    if (d === 0) return D;
    if (d < 3) return O;
    if (d === 3) return D;
    if (d < 11) {
      // кайма: цепочка ромбов, в углах розетка
      if (mx < 11 && my < 11) {
        const r = Math.abs(mx - 7) + Math.abs(my - 7);
        return r <= 1 ? C : r <= 3 ? O : D;
      }
      const along = mx <= my ? ay : ax, u = mod(along, 10);
      const r = Math.abs(u - 5) + Math.abs(d - 7);
      if (r <= 1) return C;
      if (r <= 3) return O;
      if (u === 0 && (d === 5 || d === 9)) return C;
      return D;
    }
    if (d === 11) return C;
    if (d === 12) return O;
    if (d === 13) return D;
    // поле, ступенчатый рисунок
    const qx = ax & ~1, qy = ay & ~1;
    const m = qx * 0.6 + qy;
    if (m < 30) {
      if (m >= 28) return ((qx >> 1) % 2) ? D : R;       // зубцы по краю медальона
      if (m >= 26) return C;
      if (m >= 22) return D;
      if (m >= 20) return O;
      if (m >= 10) return ((qx >> 1) + (qy >> 1)) % 4 === 0 ? O : B;
      if (m >= 8) return C;
      if (m >= 4) return R;
      if (m >= 2) return O;
      return D;
    }
    // четверти медальона в углах поля
    const cx2 = (mx - 14) & ~1, cy2 = (my - 14) & ~1, mc = cx2 * 0.6 + cy2;
    if (mc < 16) {
      if (mc >= 14) return C;
      if (mc >= 10) return D;
      if (mc >= 8) return O;
      return ((cx2 >> 1) + (cy2 >> 1)) % 3 === 0 ? C : B;
    }
    // подвески над и под медальоном
    if (ax < 3 && ay >= 30 && ay < 33) return ax < 1 ? C : O;
    // мелкий повторяющийся мотив
    const lx = mod(ax, 8), ly = mod(ay, 8), r = Math.abs(lx - 4) + Math.abs(ly - 4);
    if (r === 0) return C;
    if (r === 1) return D;
    if (r === 2 && (lx === 4 || ly === 4)) return O;
    return R;
  });
  // выцвел, запылён, ткацкая строка
  const dust = [124, 114, 102];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    p.mix(x, y, dust, 0.2);
    if (y % 2) p.mul(x, y, 0.93);
  }
  const n = vnoise(rnd, W, H, 26);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const v = n[y * W + x];
    if (v > 0.66) p.mix(x, y, dust, 0.22); else if (v < 0.28) p.mul(x, y, 0.88);
  }
  // складка от провисания
  for (let x = 14; x < W - 14; x++) { const y = 70 + Math.round(Math.sin(x / 20) * 1.5); p.mul(x, y, 0.84); p.mul(x, y + 1, 1.06); }
  p.grain(rnd, 4);
  return p;
}

// ряд сине-серых почтовых ящиков 40..43
function mailbox(rnd) {
  const W = 128, H = 64, p = new Pix(W, H, false);
  const body = [74, 90, 100], num = [168, 168, 154], rustC = [98, 70, 54];
  p.fill(mulc(body, 0.8));
  for (let k = 0; k < 4; k++) {
    const x0 = k * 32 + 2, y0 = 5, w = 28, h = 54;
    const tone = 0.94 + hash2(k, 7, 3) * 0.12;
    p.rect(x0, y0, w, h, mulc(body, tone));
    p.bevel(x0, y0, w, h, false, 0.66, 1.16);
    // щель с козырьком
    p.rect(x0 + 5, y0 + 6, 18, 3, [14, 16, 18]);
    p.rectMul(x0 + 5, y0 + 5, 18, 1, 1.2); p.rectMul(x0 + 5, y0 + 9, 18, 1, 0.8);
    // номер
    const n = 40 + k;
    stamp(p, x0 + 10, y0 + 14, DIGITS[Math.floor(n / 10)], num, 0.9);
    stamp(p, x0 + 15, y0 + 14, DIGITS[n % 10], num, 0.9);
    // три смотровых отверстия
    for (let i = 0; i < 3; i++) { p.rect(x0 + 8 + i * 5, y0 + 26, 2, 2, [16, 18, 20]); p.mul(x0 + 8 + i * 5, y0 + 28, 1.15); p.mul(x0 + 9 + i * 5, y0 + 28, 1.15); }
    // замок
    p.rect(x0 + 12, y0 + 38, 4, 4, [128, 128, 120]); p.frame(x0 + 12, y0 + 38, 4, 4, [44, 46, 48], 0.6);
    p.set(x0 + 13, y0 + 39, [20, 20, 20]); p.set(x0 + 14, y0 + 40, [20, 20, 20]);
  }
  // верхний и нижний уголок рамы
  p.rectMul(0, 0, W, 2, 1.25); p.rectMul(0, 2, W, 1, 0.6); p.rectMul(0, H - 3, W, 3, 0.7);
  // облезлая краска, ржавчина по низу дверок
  for (let i = 0; i < 12; i++) {
    const cx = ri(rnd, 3, W - 4), cy = ri(rnd, 6, H - 6), sh = blobShape(rnd, 6);
    blob(sh, cx, cy, 1.2 + rnd() * 2.2, (x, y, s) => p.set(x, y, s < 0.35 ? rustC : [56, 54, 54]));
  }
  for (let x = 2; x < W - 2; x++) if (hash2(x >> 1, 3, 9) > 0.45) {
    const hgt = 1 + Math.floor(hash2(x >> 1, 5, 9) * 5);
    for (let j = 0; j < hgt; j++) p.mix(x, 58 - j, rustC, 0.5);
  }
  // у ящика 41 дверка вмята и приоткрыта: тёмная щель справа
  p.rectMul(32 + 28, 6, 2, 52, 0.4);
  blob(blobShape(rnd), 48, 40, 7, (x, y, s) => { if (x > 35 && x < 59) p.mul(x, y, s < 0.4 ? 1.05 : 0.92); });
  mottle(p, rnd, 30, 0.92, 1.04);
  p.grain(rnd, 3);
  return p;
}

// дверца электрощита: трафарет «ЩЭ» и знак молнии
function panelElectric(rnd) {
  const W = 48, H = 64, p = new Pix(W, H, false);
  const grey = [112, 114, 108], ink = [44, 44, 42], yellow = [150, 132, 76];
  p.fill(grey);
  mottle(p, rnd, 20, 0.93, 1.04);
  p.bevel(0, 0, W, H, false, 0.6, 1.14);
  p.bevel(3, 3, W - 6, H - 6, true, 0.72, 1.1);
  // петли слева, замок справа
  for (const y of [10, 48]) { p.rect(1, y, 3, 7, [84, 86, 82]); p.rectMul(1, y, 3, 1, 1.3); p.rectMul(1, y + 6, 3, 1, 0.6); }
  p.rect(40, 30, 4, 4, [70, 72, 70]); p.set(41, 31, [12, 12, 12]); p.set(42, 32, [12, 12, 12]); p.frame(39, 29, 6, 6, [50, 50, 48], 0.5);
  // трафарет с перемычками
  const SH = ['XX..XX..XX.', 'XX..XX..XX.', 'XX..XX..XX.', '...........', 'XX..XX..XX.', 'XX..XX..XX.', 'XX..XX..XX.', 'XXXX.XXXXXX', 'XXXX.XXXXXX', '.........XX', '.........XX'];
  const EH = ['.XXXXX..', 'XXXXXXX.', 'XX...XXX', '......XX', '..XXX.XX', '......XX', 'XX...XXX', 'XXXXXXX.', '.XXXXX..'];
  stamp(p, 11, 9, SH, ink, 0.8); stamp(p, 25, 9, EH, ink, 0.8);
  // жёлтый треугольник с молнией
  const tx = 24, ty = 30;
  for (let j = 0; j < 14; j++) {
    const hw = Math.round(j * 0.6);
    for (let i = -hw; i <= hw; i++) p.set(tx + i, ty + j, (j === 13 || Math.abs(i) === hw) ? ink : yellow);
  }
  stamp(p, tx - 1, ty + 5, ['..X', '.X.', 'XXX', '.X.', 'X..', 'X..'], ink, 1);
  // потёки ржавчины из-под петель, сколы, пыль
  const rustC = [98, 72, 56];
  for (const y of [17, 55]) for (let j = 0; j < 7; j++) { p.mix(2, y + j, rustC, 0.5 - j * 0.06); p.mix(3, y + j, rustC, 0.3 - j * 0.04); }
  for (let i = 0; i < 7; i++) {
    blob(blobShape(rnd, 6), ri(rnd, 4, W - 5), ri(rnd, 4, H - 5), 1 + rnd() * 1.8, (x, y, s) => p.set(x, y, s < 0.35 ? rustC : [60, 58, 56]));
  }
  for (let i = 0; i < 3; i++) walk(rnd, ri(rnd, 6, 30), ri(rnd, 44, 58), ri(rnd, 5, 10), 1, rnd() - 0.5, 0.3, (x, y) => p.mul(x, y, 1.18));
  p.grain(rnd, 3);
  return p;
}

// ночное окно: почти чёрное стекло, холодный отсвет, крест рамы
function glassDark(rnd) {
  const W = 64, H = 64, p = new Pix(W, H, false);
  const frame = [148, 144, 128], glass = [8, 10, 14];
  p.each((x, y) => {
    // отсвет: две косые полосы, ступенями
    const s = mod(x + y * 0.7, 46);
    let c = glass;
    if (s > 8 && s < 15) c = [18, 24, 32]; else if (s > 20 && s < 23) c = [13, 17, 23];
    if (hash2(x >> 1, y >> 1, 5) > 0.9) c = mulc(c, 1.3);   // грязь на стекле
    return c;
  });
  // пыль по низу стёкол
  const n = vnoise(rnd, W, 1, 5);
  for (let x = 0; x < W; x++) for (let j = 0; j < 2 + n[x] * 4; j++) { p.mix(x, 59 - j, [44, 46, 44], 0.5); p.mix(x, 20 - j, [34, 36, 36], 0.4); }
  // рама: коробка, стояк, поперечина форточки
  const bar = (x, y, w, h) => {
    p.rect(x, y, w, h, frame);
    if (w > h) { p.rectMul(x, y, w, 1, 1.08); p.rectMul(x, y + h - 1, w, 1, 0.74); }
    else { p.rectMul(x, y, 1, h, 1.08); p.rectMul(x + w - 1, y, 1, h, 0.74); }
  };
  bar(0, 0, W, 4); bar(0, H - 4, W, 4); bar(0, 0, 4, H); bar(W - 4, 0, 4, H);
  bar(30, 4, 4, H - 8); bar(4, 20, W - 8, 3);
  // тень рамы на стекле и облупившаяся краска
  p.rectMul(34, 4, 1, H - 8, 0.5); p.rectMul(4, 23, W - 8, 1, 0.5); p.rectMul(4, 4, W - 8, 1, 0.5); p.rectMul(4, 4, 1, H - 8, 0.5);
  for (let i = 0; i < 14; i++) {
    const onV = rnd() < 0.5;
    const x = onV ? (rnd() < 0.5 ? ri(rnd, 0, 3) : ri(rnd, 30, 33)) : ri(rnd, 0, 63);
    const y = onV ? ri(rnd, 0, 63) : (rnd() < 0.5 ? ri(rnd, 60, 63) : ri(rnd, 20, 22));
    p.set(x, y, [96, 84, 66]); if (rnd() < 0.5) p.set(x, y + 1, [104, 92, 72]);
  }
  // ручка форточки и шпингалет
  p.rect(31, 12, 2, 3, [70, 70, 66]); p.rect(31, 40, 2, 5, [70, 70, 66]);
  p.grain(rnd, 1.5);
  return p;
}

// бумажное объявление на скотче: заголовок и строчки нечитаемого текста
function paper(rnd) {
  const W = 48, H = 64, p = new Pix(W, H, false);
  const sheet = [178, 170, 146], ink = [52, 50, 48], inkL = [96, 92, 84];
  p.fill(sheet);
  mottle(p, rnd, 18, 0.94, 1.03);
  // сгибы листа
  p.rectMul(0, 31, W, 1, 0.86); p.rectMul(0, 32, W, 1, 1.05);
  p.rectMul(23, 0, 1, H, 0.9); p.rectMul(24, 0, 1, H, 1.04);
  // шапка: мелкая строка и крупный заголовок
  let x = 12; while (x < 36) { const w = ri(rnd, 2, 5); p.rect(x, 6, Math.min(w, 36 - x), 1, inkL, 0.8); x += w + 1; }
  x = 7; while (x < 40) { const w = ri(rnd, 4, 8); p.rect(x, 11, Math.min(w, 41 - x), 3, ink, 0.9); x += w + 2; }
  // текст: слова разной длины, абзацы
  for (let row = 0; row < 11; row++) {
    const y = 19 + row * 3;
    if (row === 4 || row === 8) continue;
    let xx = (row === 0 || row === 5 || row === 9) ? 8 : 5;
    const end = (row === 3 || row === 7) ? 26 : 43;
    while (xx < end) { const w = ri(rnd, 1, 5); p.rect(xx, y, Math.min(w, end - xx), 1, inkL, 0.85); xx += w + 1; }
  }
  // подпись и блёклая печать
  walk(rnd, 28, 55, 11, 1, 0, 1.6, (xx, yy) => p.mix(xx, yy, ink, 0.7));
  for (let a = 0; a < 40; a++) {
    const ang = a / 40 * Math.PI * 2;
    if (hash2(a, 1, 2) > 0.25) p.mix(13 + Math.round(Math.cos(ang) * 5), 54 + Math.round(Math.sin(ang) * 5), [96, 100, 122], 0.55);
  }
  p.rect(11, 53, 5, 1, [96, 100, 122], 0.5); p.rect(11, 55, 4, 1, [96, 100, 122], 0.5);
  // края: тень, загнутый угол, надрыв
  p.bevel(0, 0, W, H, false, 0.78, 1.0);
  for (let j = 0; j < 6; j++) for (let i = 0; i < 6 - j; i++) p.set(W - 1 - i, H - 1 - j, i + j === 5 ? mulc(sheet, 0.7) : mulc(sheet, 0.86));
  walk(rnd, 0, 40, 5, 1, 0.3, 0.5, (xx, yy) => p.mul(xx, yy, 0.6));
  // скотч по углам: жёлтый, полупрозрачный
  const tape = [176, 160, 110];
  for (let j = 0; j < 5; j++) for (let i = 0; i < 9; i++) {
    if (i + j < 10 && i + j > 1) { p.mix(i, j, tape, 0.6); p.mix(W - 1 - i, j, tape, 0.6); }
  }
  p.rect(19, H - 4, 10, 4, tape, 0.6);
  // пятно сырости
  blob(blobShape(rnd), 38, 44, 6, (xx, yy, s) => p.mix(xx, yy, [140, 124, 92], s < 0.2 ? 0.4 : 0.16));
  p.grain(rnd, 3);
  return p;
}

// телевизионный снег: кадр задаётся номером, поэтому замороженное время даёт ту же картинку
function tvStatic(frame) {
  const W = 64, H = 48, p = new Pix(W, H, false);
  const rnd = rng32(0x7e57 + frame * 7919);
  const band = mod(frame * 5, H + 12) - 6;      // светлая полоса ползёт вниз
  const tear = ri(rnd, 0, H - 1);               // строка со срывом
  for (let y = 0; y < H; y++) {
    let prev = 0;
    const rowK = (y & 1) ? 0.82 : 1;
    for (let x = 0; x < W; x++) {
      let v = rnd();
      v = 26 + 190 * v * v;                      // много тёмного, редкие яркие точки
      if (x > 0 && rnd() < 0.3) v = prev;        // горизонтальный смаз
      prev = v;
      let g = v * rowK;
      const bd = y - band;
      if (bd >= 0 && bd < 6) g = g * 1.3 + 18;
      if (y === tear || y === tear + 1) g = g * 0.4 + 70;
      p.set(x, y, [g, g, g]);
    }
  }
  return p;
}

// ---------- сборка ----------

// key: [рисовалка, сид, метров на один повтор по U, повторяется ли]
// Для штучных tile равен натуральной ширине предмета в метрах, size — его ширина и высота
const DEFS = {
  wallGreen: [wallGreen, 101, 1.2, true],
  whitewash: [whitewash, 102, 1.6, true],
  concrete: [concrete, 103, 1.0, true],
  tileFloor: [tileFloor, 104, 0.8, true],
  linoleum: [linoleum, 105, 1.0, true],
  parquet: [parquet, 106, 0.96, true],
  wallpaper: [wallpaper, 107, 0.64, true],
  wallpaperKitchen: [wallpaperKitchen, 108, 1.3, true],
  kitchenTile: [kitchenTile, 109, 0.6, true],
  doorLeather: [doorLeather, 110, 0.9, false, [0.9, 2.0]],
  doorWood: [doorWood, 111, 0.8, false, [0.8, 2.0]],
  doorMetal: [doorMetal, 112, 0.9, false, [0.9, 2.0]],
  wood: [wood, 113, 0.8, true],
  fabric: [fabric, 114, 0.5, true],
  carpet: [carpet, 115, 2.0, false, [2.0, 1.5]],
  rug: [rug, 116, 0.7, true],
  curtain: [curtain, 117, 0.8, true],
  metal: [metal, 118, 0.6, true],
  rust: [rust, 119, 0.6, true],
  mailbox: [mailbox, 120, 1.2, false, [1.2, 0.6]],
  panelElectric: [panelElectric, 121, 0.45, false, [0.45, 0.6]],
  tvStatic: [() => tvStatic(0), 0, 0.44, false, [0.44, 0.33]],
  glassDark: [glassDark, 123, 1.2, false, [1.2, 1.2]],
  paper: [paper, 124, 0.21, false, [0.21, 0.28]],
  shawl: [shawl, 125, 0.4, true],
  coat: [coat, 126, 0.5, true],
  trousers: [trousers, 127, 0.4, true],
  skin: [skin, 128, 0.3, true],
  enamel: [enamel, 129, 0.8, true],
  white: [white, 0, 1, true],
};

export const TEXTURE_KEYS = Object.keys(DEFS);

export function makeTextures(ps1) {
  const tex = { canvases: {}, meta: {} };
  for (const key of TEXTURE_KEYS) {
    const [draw, seed, tile, repeat, size] = DEFS[key];
    const canvas = draw(rng32(seed * 2654435761)).toCanvas();
    tex.canvases[key] = canvas;
    tex.meta[key] = { tile, w: canvas.width, h: canvas.height, repeat };
    if (size) tex.meta[key].size = size;
    tex[key] = ps1.texture(canvas, { repeat });
  }
  // снег на экране: около 12 кадров в секунду, кадр зависит только от времени
  let lastFrame = 0;
  tex.update = function (t) {
    const frame = Math.floor((t || 0) * 12);
    if (frame === lastFrame) return;
    lastFrame = frame;
    tvStatic(frame).toCanvas(tex.canvases.tvStatic);
    tex.tvStatic.needsUpdate = true;
  };
  return tex;
}
