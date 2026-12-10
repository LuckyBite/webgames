// Объект 14: план сцены. Только данные, без импортов (читается и в браузере, и в Node).
// Метры. Y вверх, пол y=0. Квартира уходит в -Z (север), площадка в +Z (юг).

const T = 0.15;   // толщина стен

export const PLAN = {
  eyeHeight: 1.6,
  playerRadius: 0.28,
  wallT: T,
  doorH: 2.05,

  // на площадке, лицом к открытой двери кв. 41
  spawn: { x: 2.6, z: 1.7, yaw: 0 },

  bounds: { minX: 0, maxX: 7.0, minZ: -7.6, maxZ: 2.8 },

  zones: [
    { id: 'landing', name: 'Лестничная площадка', minX: 0,    maxX: 5.2, minZ: 0,    maxZ: 2.8,   ceil: 2.7 },
    { id: 'hall',    name: 'Прихожая',            minX: 2.0,  maxX: 3.2, minZ: -5.0, maxZ: -0.15, ceil: 2.5 },
    { id: 'room',    name: 'Комната',             minX: 3.35, maxX: 7.0, minZ: -5.0, maxZ: -1.0,  ceil: 2.5 },
    { id: 'kitchen', name: 'Кухня',               minX: 0.6,  maxX: 3.2, minZ: -7.6, maxZ: -5.15, ceil: 2.5 },
    // ванная, она же фотолаборатория. Заперта, пока не найден ключ
    { id: 'bath',    name: 'Ванная',              minX: 0.35, maxX: 1.85, minZ: -2.9, maxZ: -1.1,  ceil: 2.5 },
  ],

  // проёмы в стенах: коробка проёма в толще стены. a и b: зоны по обе стороны (null: за дверью ничего нет)
  doors: [
    { id: 'd41',     a: 'landing', b: 'hall',    open: true,  minX: 2.15, maxX: 3.05, minZ: -0.15, maxZ: 0 },
    { id: 'room',    a: 'hall',    b: 'room',    open: true,  minX: 3.2,  maxX: 3.35, minZ: -3.6,  maxZ: -2.7 },
    { id: 'kitchen', a: 'hall',    b: 'kitchen', open: true,  minX: 2.15, maxX: 3.05, minZ: -5.15, maxZ: -5.0 },
    { id: 'd40',     a: 'landing', b: null,      open: false, minX: 0.5,  maxX: 1.4,  minZ: -0.15, maxZ: 0 },
    { id: 'd42',     a: 'landing', b: null,      open: false, minX: 3.8,  maxX: 4.7,  minZ: -0.15, maxZ: 0 },
    { id: 'bath',    a: 'hall',    b: 'bath',    open: false, minX: 1.85, maxX: 2.0,  minZ: -2.4,  maxZ: -1.6 },
  ],

  // лестничные марши за перилами (не проходимы): вниз и вверх
  stairs: {
    z0: 2.8, z1: 5.9, step: 0.28, rise: 0.165, count: 11,
    down: { minX: 0,   maxX: 1.35 },
    up:   { minX: 1.5, maxX: 2.8 },
  },

  colliders: [
    // --- площадка: стены ---
    { minX: -T,   maxX: 0,      minZ: -T,   maxZ: 2.95, tag: 'wall' },
    { minX: 5.2,  maxX: 5.2 + T, minZ: -T,  maxZ: 2.95, tag: 'wall' },
    { minX: 2.8,  maxX: 5.2 + T, minZ: 2.8, maxZ: 2.95, tag: 'wall' },
    { minX: -T,   maxX: 0.5,    minZ: -T,   maxZ: 0,    tag: 'wall' },
    { minX: 0.5,  maxX: 1.4,    minZ: -T,   maxZ: 0,    tag: 'door40' },
    { minX: 1.4,  maxX: 2.15,   minZ: -T,   maxZ: 0,    tag: 'wall' },
    { minX: 3.05, maxX: 3.8,    minZ: -T,   maxZ: 0,    tag: 'wall' },
    { minX: 3.8,  maxX: 4.7,    minZ: -T,   maxZ: 0,    tag: 'door42' },
    { minX: 4.7,  maxX: 5.2 + T, minZ: -T,  maxZ: 0,    tag: 'wall' },
    // --- площадка: перила и марши ---
    { minX: 0,    maxX: 2.8,    minZ: 2.62, maxZ: 2.8,  tag: 'railing' },
    { minX: 0,    maxX: 2.8,    minZ: 2.8,  maxZ: 5.9,  tag: 'stairs' },
    // --- площадка: вещи ---
    { minX: 5.06, maxX: 5.2,    minZ: 1.45, maxZ: 2.35, tag: 'radiator' },
    { minX: 4.76, maxX: 5.16,   minZ: 0.1,  maxZ: 0.74, tag: 'case' },
    { minX: 3.0,  maxX: 4.2,    minZ: 2.66, maxZ: 2.8,  tag: 'mailboxes' },
    { minX: 4.45, maxX: 5.0,    minZ: 2.7,  maxZ: 2.8,  tag: 'board' },

    // --- прихожая: стены ---
    { minX: 1.85, maxX: 2.0,    minZ: -5.0, maxZ: -2.4, tag: 'wall' },
    { minX: 1.85, maxX: 2.0,    minZ: -2.4, maxZ: -1.6, tag: 'door-bath' },
    { minX: 1.85, maxX: 2.0,    minZ: -1.6, maxZ: -T,   tag: 'wall' },
    { minX: 3.2,  maxX: 3.35,   minZ: -5.0, maxZ: -3.6, tag: 'wall' },
    { minX: 3.2,  maxX: 3.35,   minZ: -2.7, maxZ: -T,   tag: 'wall' },
    { minX: 0.45, maxX: 2.15,   minZ: -5.15, maxZ: -5.0, tag: 'wall' },
    { minX: 3.05, maxX: 3.35,   minZ: -5.15, maxZ: -5.0, tag: 'wall' },
    // --- прихожая: вещи ---
    { minX: 2.0,  maxX: 2.25,   minZ: -1.08, maxZ: -T,  tag: 'door41-leaf' },

    // --- ванная: стены и вещи (восточная стена общая с прихожей) ---
    { minX: 0.2,  maxX: 0.35,   minZ: -3.05, maxZ: -0.95, tag: 'wall' },
    { minX: 0.2,  maxX: 1.85,   minZ: -3.05, maxZ: -2.9, tag: 'wall' },
    { minX: 0.2,  maxX: 1.85,   minZ: -1.1, maxZ: -0.95, tag: 'wall' },
    { minX: 0.35, maxX: 1.05,   minZ: -2.9, maxZ: -1.4, tag: 'tub' },
    { minX: 1.25, maxX: 1.85,   minZ: -1.45, maxZ: -1.1, tag: 'enlarger' },

    // --- комната: стены ---
    { minX: 3.35, maxX: 7.15,   minZ: -1.0, maxZ: -0.85, tag: 'wall' },
    { minX: 7.0,  maxX: 7.15,   minZ: -5.15, maxZ: -0.85, tag: 'wall' },
    { minX: 3.35, maxX: 7.15,   minZ: -5.15, maxZ: -5.0, tag: 'wall' },
    // --- комната: вещи ---
    { minX: 3.5,  maxX: 5.5,    minZ: -5.0, maxZ: -4.5, tag: 'wallunit' },
    { minX: 4.22, maxX: 5.46,   minZ: -4.46, maxZ: -3.37, tag: 'armchair' },
    { minX: 6.4,  maxX: 7.0,    minZ: -4.35, maxZ: -3.45, tag: 'tv' },
    { minX: 4.3,  maxX: 6.2,    minZ: -1.85, maxZ: -1.0, tag: 'sofa' },
    { minX: 3.7,  maxX: 4.0,    minZ: -1.6, maxZ: -1.3, tag: 'floorlamp' },
    { minX: 4.42, maxX: 4.8,    minZ: -3.32, maxZ: -2.98, tag: 'nightstand' },
    { minX: 5.6,  maxX: 7.0,    minZ: -5.0, maxZ: -4.84, tag: 'curtain' },

    // --- кухня: стены ---
    { minX: 0.45, maxX: 0.6,    minZ: -7.75, maxZ: -5.15, tag: 'wall' },
    { minX: 0.45, maxX: 3.35,   minZ: -7.75, maxZ: -7.6, tag: 'wall' },
    { minX: 3.2,  maxX: 3.35,   minZ: -7.75, maxZ: -5.15, tag: 'wall' },
    // --- кухня: вещи ---
    { minX: 1.15, maxX: 2.15,   minZ: -7.6, maxZ: -6.9, tag: 'table' },
    { minX: 1.3,  maxX: 1.6,    minZ: -6.87, maxZ: -6.57, tag: 'stool' },
    { minX: 2.17, maxX: 2.47,   minZ: -7.42, maxZ: -7.12, tag: 'stool' },
    { minX: 0.6,  maxX: 1.17,   minZ: -6.05, maxZ: -5.5, tag: 'stove' },
    { minX: 0.6,  maxX: 1.17,   minZ: -6.7, maxZ: -6.1, tag: 'sink' },
    { minX: 2.45, maxX: 3.2,    minZ: -7.6, maxZ: -6.48, tag: 'fridge' },
  ],

  // по одной камере на зону, в углу под потолком
  cctv: [
    { zone: 'landing', name: 'КАМ 01', pos: [5.0, 2.45, 2.6],    target: [2.3, 1.0, 0.5],   fov: 78 },
    { zone: 'hall',    name: 'КАМ 02', pos: [2.15, 2.25, -4.85], target: [2.7, 0.9, -0.6],  fov: 70 },
    { zone: 'room',    name: 'КАМ 03', pos: [6.85, 2.25, -1.15], target: [4.4, 0.8, -3.6],  fov: 78 },
    { zone: 'kitchen', name: 'КАМ 04', pos: [0.75, 2.25, -5.3],  target: [2.45, 0.8, -6.7], fov: 82 },
    { zone: 'bath',    name: 'КАМ 05', pos: [1.7, 2.25, -2.75],  target: [0.9, 0.8, -1.6],  fov: 86 },
  ],

  // голова фигуры в кресле
  focus: { x: 4.81, y: 1.21, z: -3.91 },

  // позы для снимков. yaw и pitch в градусах. zone и cctv (номер камеры) добавлены сверх договора
  views: [
    { id: 'fp-spawn',     cam: 'fp',   x: 2.6,  z: 1.7,   yaw: 0,   pitch: 0,  zone: 'landing' },
    { id: 'fp-hall',      cam: 'fp',   x: 2.65, z: -0.55, yaw: 0,   pitch: -3, zone: 'hall' },
    { id: 'fp-figure',    cam: 'fp',   x: 3.3,  z: -3.15, yaw: -63, pitch: -8, zone: 'room' },
    { id: 'fp-kitchen',   cam: 'fp',   x: 2.6,  z: -5.6,  yaw: 20,  pitch: -6, zone: 'kitchen' },
    { id: 'iso-landing',  cam: 'iso',  x: 2.6,  z: 1.5,   yaw: 0,   pitch: 0,  zone: 'landing' },
    { id: 'iso-hall',     cam: 'iso',  x: 2.6,  z: -2.4,  yaw: 0,   pitch: 0,  zone: 'hall' },
    { id: 'iso-room',     cam: 'iso',  x: 4.1,  z: -2.9,  yaw: -70, pitch: 0,  zone: 'room' },
    { id: 'iso-kitchen',  cam: 'iso',  x: 1.9,  z: -6.2,  yaw: 30,  pitch: 0,  zone: 'kitchen' },
    { id: 'cctv-landing', cam: 'cctv', x: 2.6,  z: 1.4,   yaw: 0,   pitch: 0,  zone: 'landing', cctv: 0 },
    { id: 'cctv-hall',    cam: 'cctv', x: 2.6,  z: -2.2,  yaw: 0,   pitch: 0,  zone: 'hall',    cctv: 1 },
    { id: 'cctv-room',    cam: 'cctv', x: 3.9,  z: -3.0,  yaw: -70, pitch: 0,  zone: 'room',    cctv: 2 },
    { id: 'cctv-kitchen', cam: 'cctv', x: 2.2,  z: -5.9,  yaw: 20,  pitch: 0,  zone: 'kitchen', cctv: 3 },
    // виды первого выезда
    { id: 'fp-key',       cam: 'fp',   x: 4.25, z: -2.5,  yaw: -28, pitch: -50, zone: 'room' },
    { id: 'fp-bath',      cam: 'fp',   x: 1.5,  z: -1.8,  yaw: 17,  pitch: -4, zone: 'bath' },
    { id: 'fp-escape',    cam: 'fp',   x: 2.75, z: -2.6,  yaw: 180, pitch: -2, zone: 'hall' },
  ],
};

function inBox(b, x, z) {
  return x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ;
}

// расстояние от точки до коробки зоны в плане
function boxDist(b, x, z) {
  const dx = Math.max(b.minX - x, 0, x - b.maxX);
  const dz = Math.max(b.minZ - z, 0, z - b.maxZ);
  return Math.hypot(dx, dz);
}

// Зона по точке. В открытом проёме отдаётся ближайшая из двух зон. В стене и снаружи: null.
export function zoneAt(x, z) {
  for (const zn of PLAN.zones) if (inBox(zn, x, z)) return zn.id;
  for (const d of PLAN.doors) {
    if (!d.open || !inBox(d, x, z)) continue;
    const za = PLAN.zones.find((q) => q.id === d.a);
    const zb = PLAN.zones.find((q) => q.id === d.b);
    return boxDist(za, x, z) <= boxDist(zb, x, z) ? za.id : zb.id;
  }
  return null;
}
