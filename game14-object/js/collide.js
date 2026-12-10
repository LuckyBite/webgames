// Столкновения игрока: круг против прямоугольников в плоскости XZ, со скольжением.
// Без импортов, чтобы файл грузился и в браузере, и в Node.

const STEP = 0.1;      // длина подшага, тонкие стены не пробиваются
const ITER = 3;        // проходов выталкивания на подшаг
const TOL = 1e-3;      // допуск проверки, метры

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

// Выталкивает круг из одного прямоугольника. Меняет p, возвращает true, если был контакт.
function pushOut(p, r, c) {
  const cx = clamp(p.x, c.minX, c.maxX);
  const cz = clamp(p.z, c.minZ, c.maxZ);
  const dx = p.x - cx;
  const dz = p.z - cz;
  const d2 = dx * dx + dz * dz;
  if (d2 >= r * r) return false;
  if (d2 > 1e-12) {
    // центр снаружи: толкаем по нормали от ближайшей точки
    const d = Math.sqrt(d2);
    const k = (r - d) / d;
    p.x += dx * k;
    p.z += dz * k;
    return true;
  }
  // центр внутри: выходим через ближайшую грань
  const l = p.x - c.minX, rr = c.maxX - p.x;
  const n = p.z - c.minZ, f = c.maxZ - p.z;
  const m = Math.min(l, rr, n, f);
  if (m === l) p.x = c.minX - r;
  else if (m === rr) p.x = c.maxX + r;
  else if (m === n) p.z = c.minZ - r;
  else p.z = c.maxZ + r;
  return true;
}

function clampBounds(p, r, b) {
  if (!b) return false;
  let hit = false;
  let loX = b.minX + r, hiX = b.maxX - r;
  let loZ = b.minZ + r, hiZ = b.maxZ - r;
  if (loX > hiX) loX = hiX = (b.minX + b.maxX) / 2;
  if (loZ > hiZ) loZ = hiZ = (b.minZ + b.maxZ) / 2;
  if (p.x < loX) { p.x = loX; hit = true; } else if (p.x > hiX) { p.x = hiX; hit = true; }
  if (p.z < loZ) { p.z = loZ; hit = true; } else if (p.z > hiZ) { p.z = hiZ; hit = true; }
  return hit;
}

function resolve(x, z, r, colliders, bounds) {
  const p = { x, z };
  for (let i = 0; i < ITER; i++) {
    let hit = false;
    for (let j = 0; j < colliders.length; j++) if (pushOut(p, r, colliders[j])) hit = true;
    if (clampBounds(p, r, bounds)) hit = true;
    if (!hit) break;
  }
  return p;
}

// Первый коллайдер, в который круг заходит глубже допуска. 'bounds', если круг вышел за границы. Иначе null.
export function circleHit(x, z, r, colliders, bounds, tol = TOL) {
  const lim = r - tol;
  for (let j = 0; j < colliders.length; j++) {
    const c = colliders[j];
    const dx = x - clamp(x, c.minX, c.maxX);
    const dz = z - clamp(z, c.minZ, c.maxZ);
    if (dx * dx + dz * dz < lim * lim) return c;
  }
  if (bounds) {
    if (x < bounds.minX + lim || x > bounds.maxX - lim || z < bounds.minZ + lim || z > bounds.maxZ - lim) return 'bounds';
  }
  return null;
}

// Двигает круг (x, z) радиуса r на (dx, dz). Возвращает новое положение {x, z}.
// Из корректной точки всегда приходит в корректную: если подшаг не удалось разрешить, он отменяется.
export function moveCircle(x, z, dx, dz, r, colliders, bounds) {
  const cols = colliders || [];
  const len = Math.hypot(dx, dz);
  if (!(len > 1e-9)) return { x, z };
  const n = Math.max(1, Math.ceil(len / STEP));
  const sx = dx / n;
  const sz = dz / n;
  for (let i = 0; i < n; i++) {
    const wasOk = !circleHit(x, z, r, cols, bounds);
    let p = resolve(x + sx, z + sz, r, cols, bounds);
    if (wasOk && circleHit(p.x, p.z, r, cols, bounds)) {
      // тесный угол: пробуем по одной оси
      p = resolve(x + sx, z, r, cols, bounds);
      if (circleHit(p.x, p.z, r, cols, bounds)) {
        p = resolve(x, z + sz, r, cols, bounds);
        if (circleHit(p.x, p.z, r, cols, bounds)) break;
      }
    }
    x = p.x;
    z = p.z;
  }
  return { x, z };
}
