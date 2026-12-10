// НИИ «Контур»: план офиса. Только данные, без импортов (читается и в браузере, и в Node).
// Офис стоит в том же мире, что и квартира, но в 40 метрах восточнее: свет и туман одной сцены до другой не достают.
// Метры, Y вверх. Коридор уходит в -Z (север), вход с улицы на юге.

const T = 0.15;   // толщина стен
const OX = 40;    // сдвиг офиса по X

export const OFFICE = {
  eyeHeight: 1.6,
  playerRadius: 0.28,
  wallT: T,
  doorH: 2.05,
  ox: OX,

  // в вестибюле, лицом к коридору
  spawn: { x: OX + 3, z: 3.9, yaw: 0 },

  bounds: { minX: OX - T, maxX: OX + 8.65, minZ: -9.15, maxZ: 5.15 },

  zones: [
    { id: 'lobby',    name: 'Вестибюль',   minX: OX,        maxX: OX + 6,   minZ: 0,    maxZ: 5,     ceil: 3.0 },
    { id: 'corridor', name: 'Коридор',     minX: OX + 2,    maxX: OX + 4,   minZ: -9,   maxZ: -0.15, ceil: 2.7 },
    { id: 'dept',     name: 'Отдел № 14',  minX: OX + 4.15, maxX: OX + 8.5, minZ: -4.2, maxZ: -0.6,  ceil: 2.7 },
  ],

  // каморки за окошками: в них не войти, но их видно
  booths: [
    { id: 'hr',    name: 'Отдел кадров', minX: OX + 0.3,  maxX: OX + 1.85, minZ: -3.3, maxZ: -0.9,  ceil: 2.7 },
    { id: 'store', name: 'Склад',        minX: OX + 4.15, maxX: OX + 7.2,  minZ: -8.6, maxZ: -4.35, ceil: 2.7 },
  ],

  doors: [
    { id: 'arch',   a: 'lobby',    b: 'corridor', open: true,  minX: OX + 2.2,  maxX: OX + 3.8,  minZ: -0.15, maxZ: 0 },
    { id: 'dept',   a: 'corridor', b: 'dept',     open: true,  minX: OX + 4,    maxX: OX + 4.15, minZ: -3.4,  maxZ: -2.5 },
    { id: 'garage', a: 'corridor', b: null,       open: false, minX: OX + 2.55, maxX: OX + 3.45, minZ: -9.15, maxZ: -9 },
    { id: 'street', a: 'lobby',    b: null,       open: false, minX: OX + 2.2,  maxX: OX + 3.8,  minZ: 5,     maxZ: 5.15 },
  ],

  // окошки в стенах коридора: подоконник на 1.0, верх на 1.9
  hatches: {
    hr:    { minX: OX + 1.85, maxX: OX + 2,    minZ: -2.6, maxZ: -1.6, sill: 1.0, top: 1.9 },
    store: { minX: OX + 4,    maxX: OX + 4.15, minZ: -6.9, maxZ: -5.7, sill: 1.0, top: 1.9 },
  },

  colliders: [
    // --- вестибюль ---
    { minX: OX - T,    maxX: OX,          minZ: -T,   maxZ: 5 + T, tag: 'wall' },
    { minX: OX + 6,    maxX: OX + 6 + T,  minZ: -T,   maxZ: 5 + T, tag: 'wall' },
    { minX: OX - T,    maxX: OX + 6 + T,  minZ: 5,    maxZ: 5 + T, tag: 'wall' },
    { minX: OX - T,    maxX: OX + 2.2,    minZ: -T,   maxZ: 0,     tag: 'wall' },
    { minX: OX + 3.8,  maxX: OX + 6 + T,  minZ: -T,   maxZ: 0,     tag: 'wall' },
    { minX: OX + 4.3,  maxX: OX + 6,      minZ: 0,    maxZ: 1.9,   tag: 'guard' },
    { minX: OX,        maxX: OX + 0.45,   minZ: 3.9,  maxZ: 4.9,   tag: 'bench' },
    { minX: OX + 0.1,  maxX: OX + 0.6,    minZ: 0.15, maxZ: 0.65,  tag: 'plant' },
    // --- коридор ---
    { minX: OX + 2 - T, maxX: OX + 2,     minZ: -9 - T, maxZ: -T,   tag: 'wall' },
    { minX: OX + 4,    maxX: OX + 4 + T,  minZ: -9 - T, maxZ: -3.4, tag: 'wall' },
    { minX: OX + 4,    maxX: OX + 4 + T,  minZ: -2.5,  maxZ: -T,    tag: 'wall' },
    { minX: OX + 2 - T, maxX: OX + 4 + T, minZ: -9 - T, maxZ: -9,   tag: 'wall' },
    // --- отдел ---
    { minX: OX + 4.15, maxX: OX + 8.65,   minZ: -4.35, maxZ: -4.2,  tag: 'wall' },
    { minX: OX + 4.15, maxX: OX + 8.65,   minZ: -0.6,  maxZ: -0.45, tag: 'wall' },
    { minX: OX + 8.5,  maxX: OX + 8.65,   minZ: -4.35, maxZ: -0.45, tag: 'wall' },
    { minX: OX + 5.2,  maxX: OX + 6.6,    minZ: -2.4,  maxZ: -1.7,  tag: 'desk1' },
    { minX: OX + 5.7,  maxX: OX + 6.1,    minZ: -1.6,  maxZ: -1.2,  tag: 'chair1' },
    { minX: OX + 6.9,  maxX: OX + 8.3,    minZ: -3.7,  maxZ: -3.0,  tag: 'desk2' },
    { minX: OX + 8.05, maxX: OX + 8.5,    minZ: -2.4,  maxZ: -0.8,  tag: 'cabinet' },
    { minX: OX + 4.3,  maxX: OX + 4.9,    minZ: -1.3,  maxZ: -0.75, tag: 'safe' },
  ],

  // куда смотреть и что там можно сделать (js/hub.js)
  points: {
    memorial: [OX + 0.03, 1.55, 2.5],
    guard:    [OX + 5.1, 1.3, 1.9],
    hr:       [OX + 2.03, 1.45, -2.1],
    store:    [OX + 3.97, 1.45, -6.3],
    board:    [OX + 6.25, 1.5, -4.17],
    garage:   [OX + 3, 1.4, -8.97],
    street:   [OX + 3, 1.4, 4.97],
  },

  // позы для снимков: yaw и pitch в градусах
  views: [
    { id: 'of-lobby',    x: OX + 3,   z: 4.2,  yaw: 0,   pitch: 0 },
    { id: 'of-guard',    x: OX + 3.6, z: 3.0,  yaw: -50, pitch: -4 },
    { id: 'of-memorial', x: OX + 1.6, z: 2.5,  yaw: 90,  pitch: -2 },
    { id: 'of-corridor', x: OX + 3,   z: -0.6, yaw: 0,   pitch: -2 },
    { id: 'of-hr',       x: OX + 3.2, z: -2.1, yaw: 90,  pitch: -4 },
    { id: 'of-store',    x: OX + 2.8, z: -6.3, yaw: -90, pitch: -4 },
    { id: 'of-dept',     x: OX + 4.7, z: -2.9, yaw: -70, pitch: -6 },
    { id: 'of-board',    x: OX + 6.2, z: -3.2, yaw: 0,   pitch: 2 },
    { id: 'of-garage',   x: OX + 3,   z: -7.4, yaw: 0,   pitch: 0 },
  ],
};

function inBox(b, x, z) {
  return x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ;
}
function boxDist(b, x, z) {
  const dx = Math.max(b.minX - x, 0, x - b.maxX);
  const dz = Math.max(b.minZ - z, 0, z - b.maxZ);
  return Math.hypot(dx, dz);
}

// Зона офиса по точке. В открытом проёме отдаётся ближайшая из двух зон.
export function officeZoneAt(x, z) {
  for (const zn of OFFICE.zones) if (inBox(zn, x, z)) return zn.id;
  for (const d of OFFICE.doors) {
    if (!d.open || !inBox(d, x, z)) continue;
    const za = OFFICE.zones.find((q) => q.id === d.a);
    const zb = OFFICE.zones.find((q) => q.id === d.b);
    return boxDist(za, x, z) <= boxDist(zb, x, z) ? za.id : zb.id;
  }
  return null;
}
