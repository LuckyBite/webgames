// НИИ «Контур»: геометрия офиса. Вестибюль с вахтой, коридор с окошками кадров и склада, отдел № 14.
// Тезис тот же: свет только от ламп, которые оставили люди. Здесь это лампы дневного света и настольные.
// Насыщенных цветов в офисе нет совсем.
import * as THREE from 'three';
import { OFFICE, officeZoneAt } from './office-plan.js';
import { createKit, LOW, FIT } from './kit.js';
import { buildClerk } from './people.js';

const MATS = {
  wallGreen:   { map: 'wallGreen', flat: 0x46584a },
  whitewash:   { map: 'whitewash', flat: 0xb4b1a2 },
  paint:       { map: 'wallpaperKitchen', flat: 0x9f967c },
  tileFloor:   { map: 'tileFloor', flat: 0x6b5d4e },
  linoleum:    { map: 'linoleum', flat: 0x86703f },
  doorMetal:   { map: 'doorMetal', flat: 0x494c49 },
  doorWood:    { map: 'doorWood', flat: 0x8a8370 },
  frame:       { map: 'wood', color: 0xd9cdb8, flat: 0x4a3a2c },
  woodDark:    { map: 'wood', flat: 0x31251b },
  woodLight:   { map: 'wood', color: 0xc9b99a, flat: 0x6a5a44 },
  metal:       { map: 'metal', flat: 0x5c5f5c },
  metalDark:   { map: 'metal', color: 0x6a6f6a, flat: 0x3a3d3a },
  fabric:      { map: 'fabric', flat: 0x676150 },
  curtain:     { map: 'curtain', flat: 0x5b5547 },
  glassDark:   { map: 'glassDark', flat: 0x0b0f10 },
  paper:       { map: 'paper', flat: 0xb9b39c },
  enamel:      { map: 'enamel', flat: 0xb8b5a6 },
  enamelOld:   { map: 'enamel', color: 0xcfc8b2, flat: 0x9a9582 },
  carton:      { map: 'paper', color: 0x9a8563, flat: 0x6f5f45 },
  green:       { map: 'fabric', color: 0x5f7a5a, flat: 0x3d4f3a },
  black:       { color: 0x0d0d0c },
  tubeGlow:    { unlit: true, color: 0xdfe8dc },
  tubeGlow2:   { unlit: true, color: 0xdfe8dc },     // мигающая лампа в коридоре
  lampGlow:    { unlit: true, color: 0xffd9a0 },
};

// Затухание в ps1: (1 - d/range)^2 * N.L, стены свет не останавливают, поэтому радиусы короткие.
const OX = OFFICE.ox;
const LIGHTS = {
  lobby:  { pos: [OX + 3, 2.7, 2.6],     color: 0xd6e2d2, intensity: 1.7, range: 7.0 },
  guard:  { pos: [OX + 5.1, 1.35, 1.25], color: 0xffc98a, intensity: 1.0, range: 2.4 },
  corr1:  { pos: [OX + 3, 2.4, -2.4],    color: 0xd6e2d2, intensity: 1.4, range: 4.8 },
  corr2:  { pos: [OX + 3, 2.4, -6.6],    color: 0xd6e2d2, intensity: 1.2, range: 4.8 },
  hr:     { pos: [OX + 1.2, 1.5, -2.1],  color: 0xffc98a, intensity: 1.0, range: 2.6 },
  store:  { pos: [OX + 5.3, 2.1, -6.3],  color: 0xe9e2c4, intensity: 1.1, range: 3.6 },
  desk:   { pos: [OX + 5.9, 1.15, -2.0], color: 0xffc98a, intensity: 1.1, range: 3.0 },
  dept:   { pos: [OX + 6.4, 2.4, -2.5],  color: 0xd6e2d2, intensity: 1.0, range: 4.6 },
};

function hash(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}
// лампа дневного света в коридоре: то горит, то трещит
function tubeLevel(t) {
  const slot = Math.floor(t / 0.06);
  const win = t / 4.3;
  const phase = win - Math.floor(win);
  if (hash(Math.floor(win) + 5.0) < 0.5 && phase > 0.6 && phase < 0.86) return hash(slot) < 0.5 ? 0.15 + 0.5 * hash(slot + 0.3) : 1;
  return 1 + 0.03 * Math.sin(t * 100);
}

// Вывеска: текст на табличке. Без документа (проверки в Node) текстуры нет, остаётся ровный цвет.
function signCanvas(lines, w, h, o = {}) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = o.bg || '#27332d';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = o.fg || '#cfc9b4';
  g.lineWidth = 2;
  if (o.border !== false) g.strokeRect(2, 2, w - 4, h - 4);
  g.fillStyle = o.fg || '#cfc9b4';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const size = o.size || Math.floor((h / lines.length) * 0.62);
  g.font = `bold ${size}px "Arial Narrow", Arial, sans-serif`;
  lines.forEach((t, i) => g.fillText(t, w / 2, (h * (i + 0.5)) / lines.length + 1, w - 10));
  return c;
}

export function buildOffice(ps1, tex) {
  tex = tex || {};
  const Z = Object.fromEntries(OFFICE.zones.map((z) => [z.id, z]));
  const B = Object.fromEntries(OFFICE.booths.map((z) => [z.id, z]));
  const D = Object.fromEntries(OFFICE.doors.map((d) => [d.id, d]));
  const H = OFFICE.hatches;
  const T = OFFICE.wallT;

  // вывески и доски: свои текстуры, нарисованные на месте
  const mats = { ...MATS };
  const sign = (key, lines, w, h, o) => {
    const c = signCanvas(lines, w, h, o);
    const t = c ? ps1.texture(c, { repeat: false }) : null;
    mats[key] = t ? { tex: t } : { color: 0x2c3a33 };
    return c;
  };
  sign('sHr', ['ОТДЕЛ КАДРОВ'], 128, 24);
  sign('sStore', ['СКЛАД'], 96, 24);
  sign('sExit', ['ВЫЕЗД НА ОБЪЕКТ'], 128, 24);
  sign('sDept', ['ОТДЕЛ № 14', 'ВЫЕЗДНЫЕ ОБСЛЕДОВАНИЯ'], 128, 40, { size: 15 });
  sign('sGuard', ['ВАХТА'], 96, 24);
  sign('sOrg', ['НИИ «КОНТУР»'], 128, 28, { bg: '#3a2f25' });
  // доска объектов: три карточки, приколотые к карте района
  const boardC = signCanvas(['ОБЪЕКТЫ'], 128, 80, { bg: '#5d5646', fg: '#2a2622', size: 13, border: false });
  if (boardC) {
    const g = boardC.getContext('2d');
    g.fillStyle = '#5d5646'; g.fillRect(0, 0, 128, 80);
    g.strokeStyle = '#4a4436'; g.lineWidth = 1;
    for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(0, 12 + i * 9 + (i % 3)); g.lineTo(128, 6 + i * 9); g.stroke(); }
    g.fillStyle = '#2a2622'; g.font = 'bold 11px "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center';
    g.fillText('ОБЪЕКТЫ ОТДЕЛА', 64, 11);
    const card = (x, y, a, b2) => {
      g.fillStyle = '#c9c1a8'; g.fillRect(x, y, 34, 26);
      g.fillStyle = '#2a2622'; g.font = 'bold 12px Arial, sans-serif'; g.fillText(a, x + 17, y + 12);
      g.font = '7px Arial, sans-serif'; g.fillText(b2, x + 17, y + 22);
      g.fillStyle = '#6b2a22'; g.fillRect(x + 15, y - 2, 4, 4);
    };
    card(8, 22, '14', 'кв. 41'); card(48, 30, '22', 'гаражи'); card(88, 20, '31', 'санаторий');
    mats.sBoard = { tex: ps1.texture(boardC, { repeat: false }) };
  } else mats.sBoard = { color: 0x5d5646 };
  // доска выбывших: перерисовывается, когда кто-то не вернулся
  const memC = signCanvas([''], 128, 96, { bg: '#3a2f25', border: false });
  let memTex = null;
  if (memC) { memTex = ps1.texture(memC, { repeat: false }); mats.sMem = { tex: memTex }; } else mats.sMem = { color: 0x3a2f25 };

  const kit = createKit({ ps1, tex, mats, doorH: OFFICE.doorH, wallT: T, name: 'office' });
  const { b, footprints, tagged, matCache, material, tl, G, vface, floorQ, box, prop, place, shell, flush, OPEN } = kit;

  const panel = (z, top = 1.5) => [
    { y0: 0, y1: LOW, mat: 'wallGreen' },
    { y0: LOW, y1: top, mat: 'wallGreen' },
    { y0: top, y1: z.ceil, mat: 'whitewash' },
  ];
  const plain = (z, mat) => [{ y0: 0, y1: LOW, mat }, { y0: LOW, y1: z.ceil, mat }];
  const hatch = (h) => ({ depth: T / 2, sill: h.sill, h: h.top });
  // лампа дневного света под потолком
  const tube = (zone, x, z, y, along, mat = 'tubeGlow') => {
    const hx = along === 'x' ? 0.6 : 0.07, hz = along === 'x' ? 0.07 : 0.6;
    box(G('metalDark', zone, 'up'), x - hx - 0.03, y, z - hz - 0.03, x + hx + 0.03, y + 0.05, z + hz + 0.03, { skip: 'py' });
    box(G(mat, zone, 'up'), x - hx, y - 0.04, z - hz, x + hx, y, z + hz, { skip: 'py' });
  };

  // ======================================================================
  // ВЕСТИБЮЛЬ
  // ======================================================================
  {
    const z = Z.lobby;
    shell(z, panel(z), 'tileFloor', {
      n: [[D.arch.minX, D.arch.maxX, { ...OPEN, h: 2.3 }]],
      s: [[D.street.minX, D.street.maxX, { depth: 0.06, door: 'doorMetal', h: 2.3 }]],
    });
    tube('lobby', OX + 3, 2.6, z.ceil - 0.08, 'x');
    vface(G('sOrg', 'lobby', 'up'), OX + 2.2, 0.012, OX + 3.8, 0.012, 2.36, 2.7, FIT);

    // вахта: стойка в углу, за ней вахтёр под настольной лампой
    prop('guard', () => {
      const w = G('woodDark', 'lobby');
      box(w, OX + 4.3, 0, 1.55, OX + 6, 1.05, 1.9, { skip: 'px ny' });
      box(w, OX + 4.3, 0, 0, OX + 4.5, 1.05, 1.55, { skip: 'nz ny pz' });
      box(G('woodLight', 'lobby', 'up'), OX + 4.26, 1.05, 1.5, OX + 6, 1.09, 1.95, { skip: 'px' });
      box(G('paper', 'lobby', 'up'), OX + 4.8, 1.09, 1.6, OX + 5.15, 1.1, 1.85, { skip: 'ny' });     // журнал посещений
      box(G('black', 'lobby', 'up'), OX + 5.5, 1.09, 1.62, OX + 5.72, 1.2, 1.8, { skip: 'ny' });      // телефон
      box(G('metalDark', 'lobby', 'up'), OX + 5.3, 1.09, 1.2, OX + 5.36, 1.4, 1.26, { skip: 'ny' });  // лампа
      box(G('lampGlow', 'lobby', 'up'), OX + 5.18, 1.36, 1.1, OX + 5.4, 1.44, 1.36, { skip: 'py' });
    });
    vface(G('sGuard', 'lobby', 'up'), OX + 5.988, 0.9, OX + 5.988, 1.7, 1.9, 2.1, FIT);

    // доска выбывших на западной стене
    box(G('woodDark', 'lobby', 'up'), OX, 0.95, 1.45, OX + 0.03, 2.15, 3.55, { skip: 'nx' });
    vface(G('sMem', 'lobby', 'up'), OX + 0.034, 3.5, OX + 0.034, 1.5, 1.0, 2.1, FIT);

    // скамья и фикус в кадке
    prop('bench', () => {
      const w = G('woodLight', 'lobby');
      box(w, OX + 0.02, 0.4, 3.9, OX + 0.44, 0.45, 4.9, { skip: '' });
      for (const zz of [3.95, 4.8]) box(G('metalDark', 'lobby'), OX + 0.05, 0, zz, OX + 0.4, 0.4, zz + 0.05, { skip: 'py ny' });
    });
    prop('plant', () => {
      box(G('woodDark', 'lobby'), OX + 0.12, 0, 0.17, OX + 0.58, 0.42, 0.63);
      box(G('green', 'lobby', 'up'), OX + 0.3, 0.42, 0.35, OX + 0.4, 1.3, 0.45, { skip: 'ny py' });
      for (const [dx, dz, y] of [[-0.18, 0, 1.0], [0.1, 0.12, 1.2], [0, -0.16, 1.35], [0.14, -0.05, 0.85]]) {
        box(G('green', 'lobby', 'up'), OX + 0.35 + dx - 0.16, y, 0.4 + dz - 0.12, OX + 0.35 + dx + 0.16, y + 0.04, 0.4 + dz + 0.12, { skip: '' });
      }
    });
    // батарея под окном у входа
    box(G('enamelOld', 'lobby'), OX + 4.4, 0.14, 4.88, OX + 5.6, 0.72, 5.0, { skip: 'pz ny' });
  }

  // ======================================================================
  // КОРИДОР
  // ======================================================================
  {
    const z = Z.corridor;
    shell(z, panel(z), 'linoleum', {
      s: [[D.arch.minX, D.arch.maxX, { ...OPEN, h: 2.3 }]],
      e: [[D.dept.minZ, D.dept.maxZ, OPEN], [H.store.minZ, H.store.maxZ, hatch(H.store)]],
      w: [[H.hr.minZ, H.hr.maxZ, hatch(H.hr)]],
      n: [[D.garage.minX, D.garage.maxX, { depth: 0.06, door: 'doorMetal' }]],
    });
    tube('corridor', OX + 3, -2.4, z.ceil - 0.08, 'z', 'tubeGlow2');
    tube('corridor', OX + 3, -6.6, z.ceil - 0.08, 'z');
    // таблички
    vface(G('sHr', 'corridor', 'up'), OX + 2.012, -1.6, OX + 2.012, -2.6, 1.98, 2.2, FIT);
    vface(G('sStore', 'corridor', 'up'), OX + 3.988, -6.7, OX + 3.988, -5.9, 1.98, 2.2, FIT);
    vface(G('sDept', 'corridor', 'up'), OX + 3.988, -3.5, OX + 3.988, -2.4, 2.1, 2.5, FIT);
    vface(G('sExit', 'corridor', 'up'), OX + 2.45, -8.988, OX + 3.55, -8.988, 2.1, 2.34, FIT);
    // прилавки под окошками
    box(G('woodLight', 'corridor', 'up'), OX + 2, 0.97, -2.65, OX + 2.22, 1.01, -1.55, { skip: 'nx' });
    box(G('woodLight', 'corridor', 'up'), OX + 3.78, 0.97, -6.95, OX + 4, 1.01, -5.65, { skip: 'px' });
    // стенд с приказами и запертые двери других отделов
    vface(G('paper', 'corridor', 'up'), OX + 2.012, -4.2, OX + 2.012, -4.9, 1.2, 1.9, FIT);
    vface(G('paper', 'corridor', 'up'), OX + 2.012, -5.1, OX + 2.012, -5.5, 1.3, 1.85, FIT);
    vface(G('doorWood', 'corridor', 'up'), OX + 2.012, -6.6, OX + 2.012, -7.5, LOW, 2.02, { fit: [0, LOW / 2.02, 1, 1] });
    vface(G('doorWood', 'corridor'), OX + 2.012, -6.6, OX + 2.012, -7.5, 0.02, LOW, { fit: [0, 0, 1, LOW / 2.02] });
    // огнетушитель и ведро
    box(G('metalDark', 'corridor'), OX + 3.84, 0, -8.6, OX + 3.98, 0.5, -8.46);
  }

  // ======================================================================
  // ОТДЕЛ КАДРОВ (каморка за окошком)
  // ======================================================================
  {
    const z = B.hr;
    shell(z, plain(z, 'whitewash'), 'linoleum', { e: [[H.hr.minZ, H.hr.maxZ, hatch(H.hr)]] });
    // стол у окошка, картотека, папки
    box(G('woodDark', 'hr'), OX + 1.25, 0, -2.7, OX + 1.85, 0.95, -1.5, { skip: 'px ny' });
    box(G('paper', 'hr', 'up'), OX + 1.4, 0.95, -2.3, OX + 1.7, 0.99, -1.95, { skip: 'ny' });
    box(G('metalDark', 'hr', 'up'), OX + 1.5, 0.95, -1.8, OX + 1.56, 1.3, -1.74, { skip: 'ny' });
    box(G('lampGlow', 'hr', 'up'), OX + 1.4, 1.28, -1.9, OX + 1.66, 1.36, -1.64, { skip: 'py' });
    const c = G('metal', 'hr');
    box(c, OX + 0.3, 0, -3.3, OX + 0.75, 1.6, -0.9, { skip: 'nx nz pz ny', cell: 2 });
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      vface(G('black', 'hr', j > 0 ? 'up' : 'lo'), OX + 0.752, -1.0 - i * 0.58, OX + 0.752, -1.5 - i * 0.58, 0.1 + j * 0.38, 0.4 + j * 0.38, FIT);
    }
  }

  // ======================================================================
  // СКЛАД (каморка за окошком)
  // ======================================================================
  {
    const z = B.store;
    shell(z, plain(z, 'whitewash'), 'linoleum', { w: [[H.store.minZ, H.store.maxZ, hatch(H.store)]] });
    tube('store', OX + 5.3, -6.3, z.ceil - 0.08, 'z');
    // стеллажи с ящиками
    for (const zr of [-8.55, -4.75]) {
      const zs = zr < -6 ? [zr, zr + 0.4] : [zr - 0.0, zr + 0.4];
      box(G('metalDark', 'store'), OX + 4.6, 0, zs[0], OX + 7.1, 0.06, zs[1]);
      for (const y of [0.7, 1.35, 2.0]) box(G('metalDark', 'store', 'up'), OX + 4.6, y, zs[0], OX + 7.1, y + 0.04, zs[1], { skip: '' });
      for (let i = 0; i < 5; i++) for (const y of [0.06, 0.74, 1.39]) {
        if (hash(i * 7 + y * 13 + zr) < 0.25) continue;
        const x0 = OX + 4.7 + i * 0.48, hh = 0.3 + 0.25 * hash(i + y + zr);
        box(G(hash(i + y) < 0.5 ? 'carton' : 'woodLight', 'store', y > LOW ? 'up' : 'lo'), x0, y, zs[0] + 0.04, x0 + 0.4, y + hh, zs[1] - 0.04);
      }
    }
    box(G('woodDark', 'store'), OX + 4.15, 0, -7.0, OX + 4.6, 0.95, -5.6, { skip: 'nx ny' });      // стол кладовщика
    box(G('carton', 'store', 'up'), OX + 4.25, 0.95, -6.9, OX + 4.5, 1.15, -6.6, { skip: 'ny' });
  }

  // ======================================================================
  // ОТДЕЛ № 14
  // ======================================================================
  {
    const z = Z.dept;
    shell(z, plain(z, 'paint'), 'linoleum', { w: [[D.dept.minZ, D.dept.maxZ, OPEN]] });
    tube('dept', OX + 6.4, -2.5, z.ceil - 0.08, 'x');
    // доска объектов на северной стене
    box(G('woodDark', 'dept', 'up'), OX + 5.05, 0.92, -4.2, OX + 7.45, 2.08, -4.17, { skip: 'nz' });
    vface(G('sBoard', 'dept', 'up'), OX + 5.1, -4.166, OX + 7.4, -4.166, 0.97, 2.03, FIT);

    // стол с пишущей машинкой и лампой
    prop('desk1', () => {
      const w = G('woodDark', 'dept');
      box(w, OX + 5.2, 0.72, -2.4, OX + 6.6, 0.76, -1.7, { skip: '' });
      box(w, OX + 5.22, 0, -2.38, OX + 5.6, 0.72, -1.72, { skip: 'py ny' });
      box(w, OX + 6.5, 0, -2.38, OX + 6.56, 0.72, -1.72, { skip: 'py ny' });
      box(G('metalDark', 'dept', 'up'), OX + 5.3, 0.76, -2.25, OX + 5.72, 0.9, -1.95, { skip: 'ny' });   // машинка
      box(G('paper', 'dept', 'up'), OX + 5.36, 0.9, -2.22, OX + 5.66, 1.02, -2.2, { skip: 'ny' });
      box(G('metalDark', 'dept', 'up'), OX + 6.3, 0.76, -2.3, OX + 6.36, 1.12, -2.24, { skip: 'ny' });   // лампа
      box(G('lampGlow', 'dept', 'up'), OX + 6.02, 1.08, -2.36, OX + 6.38, 1.16, -2.1, { skip: 'py' });
      floorQ(G('paper', 'dept', 'up'), OX + 5.85, OX + 6.2, -2.0, -1.78, 0.762, FIT);
    });
    prop('chair1', () => {
      box(G('fabric', 'dept'), OX + 5.72, 0.42, -1.58, OX + 6.08, 0.47, -1.22, { skip: '' });
      box(G('woodDark', 'dept'), OX + 5.74, 0, -1.56, OX + 6.06, 0.42, -1.24, { skip: 'py ny' });
      box(G('fabric', 'dept', 'up'), OX + 5.72, 0.47, -1.26, OX + 6.08, 0.9, -1.22, { skip: 'ny' });
    });
    // второй стол, пустой: его сотрудник выбыл
    prop('desk2', () => {
      const w = G('woodDark', 'dept');
      box(w, OX + 6.9, 0.72, -3.7, OX + 8.3, 0.76, -3.0, { skip: '' });
      box(w, OX + 6.92, 0, -3.68, OX + 6.98, 0.72, -3.02, { skip: 'py ny' });
      box(w, OX + 7.9, 0, -3.68, OX + 8.28, 0.72, -3.02, { skip: 'py ny' });
      box(G('carton', 'dept', 'up'), OX + 7.3, 0.76, -3.5, OX + 7.75, 1.0, -3.15, { skip: 'ny' });        // коробка с вещами
    });
    // шкаф с папками и сейф
    prop('cabinet', () => {
      box(G('woodDark', 'dept'), OX + 8.07, 0, -2.4, OX + 8.5, 2.0, -0.8, { skip: 'px ny', cell: 2 });
      for (let j = 0; j < 4; j++) vface(G('paper', 'dept', j > 0 ? 'up' : 'lo'), OX + 8.066, -2.3, OX + 8.066, -0.9, 0.12 + j * 0.47, 0.5 + j * 0.47, FIT);
    });
    prop('safe', () => {
      box(G('metalDark', 'dept'), OX + 4.32, 0, -1.28, OX + 4.88, 1.1, -0.77, { cell: 2 });
      box(G('metal', 'dept', 'up'), OX + 4.885, 0.5, -1.08, OX + 4.9, 0.62, -0.96, { skip: 'nx' });
    });
    // окно со шторой на восточной стене
    vface(G('glassDark', 'dept', 'up'), OX + 8.488, -3.9, OX + 8.488, -2.9, 0.95, 2.15, FIT);
    box(G('curtain', 'dept', 'up'), OX + 8.4, 0.3, -4.1, OX + 8.44, 2.4, -3.7, { skip: 'px py' });
  }

  // ======================================================================
  // СБОРКА
  // ======================================================================
  const group = new THREE.Group();
  group.name = 'office';
  flush(b, group);

  // служащие за окошками. Модели смотрят в -Z
  const clerks = [];
  const seat = (kind, x, z, face) => {
    const c = buildClerk(ps1, tex, kind);
    c.group.position.set(x, 0, z);
    c.group.rotation.y = face;
    group.add(c.group);
    clerks.push({ ...c, kind, x, z, face });
  };
  seat('guard', OX + 5.1, 0.95, Math.PI);          // лицом в вестибюль
  seat('hr', OX + 1.15, -2.1, -Math.PI / 2);       // лицом к окошку (на восток)
  seat('store', OX + 5.0, -6.3, Math.PI / 2);      // лицом к окошку (на запад)

  const lights = {};
  for (const [name, L] of Object.entries(LIGHTS)) {
    lights[name] = ps1.addLight({ position: new THREE.Vector3(L.pos[0], L.pos[1], L.pos[2]), color: L.color, intensity: L.intensity, range: L.range });
  }
  const tubeColor = new THREE.Color(MATS.tubeGlow2.color);

  // доска выбывших: имена последних
  function setMemorial(dead) {
    if (!memC) return;
    const g = memC.getContext('2d');
    g.fillStyle = '#3a2f25'; g.fillRect(0, 0, 128, 96);
    g.fillStyle = '#c9c1a8'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = 'bold 11px "Arial Narrow", Arial, sans-serif';
    g.fillText('ВЫБЫЛИ ПРИ ИСПОЛНЕНИИ', 64, 10, 120);
    g.fillRect(8, 18, 112, 1);
    g.font = '9px Arial, sans-serif'; g.textAlign = 'left';
    const list = dead.slice(-7);
    if (!list.length) { g.textAlign = 'center'; g.fillText('пока никто', 64, 52); }
    list.forEach((d, i) => {
      const y = 28 + i * 9.5;
      g.fillStyle = '#8f8876'; g.fillRect(8, y - 3, 7, 7);          // карточка без лица
      g.fillStyle = '#c9c1a8'; g.fillText('№ ' + d.n + '  ' + d.name, 20, y, 100);
    });
    memTex.needsUpdate = true;
  }
  setMemorial([]);

  function update(dt, t, player) {
    const k = tubeLevel(t);
    lights.corr1.intensity = LIGHTS.corr1.intensity * k;
    const u = matCache.get('tubeGlow2');
    if (u && u.uniforms && u.uniforms.uColor) u.uniforms.uColor.value.copy(tubeColor).multiplyScalar(Math.min(1, 0.2 + 0.8 * k));
    // служащие провожают сотрудника взглядом, но не дальше чем на 70 градусов
    if (player) for (const c of clerks) {
      const dx = player.x - c.x, dz = player.z - c.z;
      if (dx * dx + dz * dz > 49) continue;
      let a = Math.atan2(-dx, -dz) - c.face;
      a = Math.atan2(Math.sin(a), Math.cos(a));
      const want = Math.max(-1.2, Math.min(1.2, a));
      c.head.rotation.y += (want - c.head.rotation.y) * (dt > 0 ? 1 - Math.exp(-3 * dt) : 1);
    }
    return k;
  }

  function setCutaway(on, zoneId) {
    for (const m of tagged) {
      const u = m.userData;
      m.visible = !(on && (u.ceiling || (u.upper && u.zone !== zoneId)));
    }
  }

  update(0, 0, OFFICE.spawn);

  return { group, update, setCutaway, setMemorial, lights, footprints, clerks, zoneAt: officeZoneAt, tubeAt: { x: OX + 3, z: -2.4 } };
}
