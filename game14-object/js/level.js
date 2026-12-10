// Объект 14: геометрия сцены. Лестничная площадка и квартира 41.
// Вся статика копится в группы (материал, зона, часть) и превращается в один меш на группу.
import * as THREE from 'three';
import { PLAN, zoneAt } from './plan.js';
import { createKit, LOW, FIT } from './kit.js';


// Материалы. map: ключ текстуры, color: подкраска поверх текстуры, flat: цвет, если текстуры нет.
const MATS = {
  wallGreen:        { map: 'wallGreen', flat: 0x46584a },
  whitewash:        { map: 'whitewash', flat: 0xb4b1a2 },
  concrete:         { map: 'concrete', flat: 0x6c6a63 },
  tileFloor:        { map: 'tileFloor', flat: 0x6b5d4e },
  linoleum:         { map: 'linoleum', flat: 0x86703f },
  parquet:          { map: 'parquet', flat: 0x6b5035 },
  wallpaper:        { map: 'wallpaper', flat: 0x968b6e },
  wallpaperKitchen: { map: 'wallpaperKitchen', flat: 0x9f967c },
  kitchenTile:      { map: 'kitchenTile', flat: 0xa3a491 },
  doorLeather:      { map: 'doorLeather', flat: 0x47301f },
  doorWood:         { map: 'doorWood', flat: 0x8a8370 },
  doorMetal:        { map: 'doorMetal', flat: 0x494c49 },
  frame:            { map: 'wood', color: 0xd9cdb8, flat: 0x4a3a2c },
  woodDark:         { map: 'wood', flat: 0x31251b },
  fabric:           { map: 'fabric', flat: 0x676150 },
  carpet:           { map: 'carpet', flat: 0x5e3a30 },
  rug:              { map: 'rug', flat: 0x5a4636 },
  curtain:          { map: 'curtain', flat: 0x5b5547 },
  metal:            { map: 'metal', flat: 0x5c5f5c },
  rust:             { map: 'rust', flat: 0x4e3b2c },
  mailbox:          { map: 'mailbox', flat: 0x4f5a55 },
  panelElectric:    { map: 'panelElectric', flat: 0x55584f },
  glassDark:        { map: 'glassDark', flat: 0x0b0f10 },
  paper:            { map: 'paper', flat: 0xb9b39c },
  shawl:            { map: 'shawl', flat: 0x6f6a5c },
  coatDark:         { map: 'coat', color: 0x5c574e, flat: 0x33302b },
  trousers:         { map: 'trousers', flat: 0x2c2b29 },
  skin:             { map: 'skin', color: 0xb0a69a, flat: 0x6f6456 },
  enamel:           { map: 'enamel', flat: 0xb8b5a6 },
  enamelOld:        { map: 'enamel', color: 0xcfc8b2, flat: 0x9a9582 },
  black:            { color: 0x0d0d0c },
  tvStatic:         { map: 'tvStatic', unlit: true, color: 0xc6ccd4, flat: 0x8a949e },
  bulbGlow:         { unlit: true, color: 0xffd9a0 },
  fridgeGlow:       { unlit: true, color: 0xb4c2c8 },
  redGlow:          { unlit: true, color: 0xff1e12 },   // единственный насыщенный цвет в сцене
};

// Источники света. Затухание в ps1: (1 - d/range)^2 * N.L. Стены свет не останавливают (теней нет), поэтому радиусы короткие.
const LIGHTS = {
  bulb:   { pos: [2.6, 2.24, 1.4],    color: 0xffbe78, intensity: 2.0,  range: 4.8 },
  tv:     { pos: [5.95, 0.82, -3.9],  color: 0xa9b8d0, intensity: 1.25, range: 4.8 },
  fridge: { pos: [2.72, 1.0, -6.7],   color: 0xc9d6de, intensity: 1.0,  range: 2.6 },
  red:    { pos: [2.12, 0.22, -2.0],  color: 0xff2010, intensity: 1.2,  range: 1.6 },
  // красный фонарь в ванной: включается, когда дверь открыта (сквозь закрытую дверь светит только щель)
  dark:   { pos: [1.4, 1.55, -2.5],   color: 0xff2010, intensity: 1.5,  range: 2.8 },
};

function hash(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

// Яркость лампочки на площадке: почти ровно, с короткими неровными провалами. Зависит только от t.
function bulbLevel(t) {
  let k = 1 + 0.02 * Math.sin(t * 61.0);                 // дрожь накала
  const slot = Math.floor(t / 0.07);
  const win = t / 3.1;
  const phase = win - Math.floor(win);
  const bad = hash(Math.floor(win) + 17.0) < 0.35;       // в этом окне контакт барахлит
  if (bad && phase > 0.55 && phase < 0.8) {
    if (hash(slot) < 0.45) k *= 0.22 + 0.5 * hash(slot + 0.5);
  } else if (hash(slot + 91.0) < 0.015) {
    k *= 0.55;                                           // редкий одиночный провал
  }
  return k;
}

// Яркость экрана: скачет вместе с шумом, 12 раз в секунду
function tvLevel(t) {
  const f = Math.floor(t * 12);
  let k = 0.74 + 0.46 * hash(f + 3.3);
  if (hash(f + 40.7) < 0.04) k *= 0.5;
  return k;
}

export function buildLevel(ps1, tex) {
  tex = tex || {};
  const meta = tex.meta || {};
  const Z = Object.fromEntries(PLAN.zones.map((z) => [z.id, z]));
  const D = Object.fromEntries(PLAN.doors.map((d) => [d.id, d]));
  const DH = PLAN.doorH;

  const kit = createKit({ ps1, tex, mats: MATS, doorH: DH, wallT: PLAN.wallT, name: 'level' });
  const { b, footprints, tagged, matCache, material, tl, G, vface, floorQ, ceilQ, box, prop, place, wall, OPEN, shell, flush } = kit;
  const bd = kit.newBuilder();    // лампочка на шнуре (качается отдельно)

  // ======================================================================
  // ПЛОЩАДКА
  // ======================================================================
  {
    const z = Z.landing, st = PLAN.stairs;
    const bands = [
      { y0: 0, y1: LOW, mat: 'wallGreen' },
      { y0: LOW, y1: 1.5, mat: 'wallGreen' },
      { y0: 1.5, y1: z.ceil, mat: 'whitewash' },
    ];
    shell(z, bands, 'tileFloor', {
      n: [
        [D.d40.minX, D.d40.maxX, { depth: 0.06, door: 'doorLeather' }],
        [D.d41.minX, D.d41.maxX, OPEN],
        [D.d42.minX, D.d42.maxX, { depth: 0.06, door: 'doorMetal' }],
      ],
      s: [[st.down.minX, st.up.maxX, { bare: true }]],
    });

    // шахты маршей: стены, торец, простенок между маршами
    const dn = st.down, up = st.up;
    const dnBands = [{ y0: -1.95, y1: 0, mat: 'concrete' }, ...bands];
    const upBands = [bands[0], bands[1], { y0: 1.5, y1: 4.6, mat: 'whitewash' }];
    wall('landing', dn.minX, st.z1, dn.minX, st.z0, dnBands);            // запад, вниз
    wall('landing', dn.maxX, st.z0, dn.maxX, st.z1, dnBands);            // простенок со стороны марша вниз
    wall('landing', dn.maxX, st.z1, dn.minX, st.z1, dnBands);            // торец вниз
    wall('landing', up.minX, st.z1, up.minX, st.z0, upBands);            // простенок со стороны марша вверх
    wall('landing', up.maxX, st.z0, up.maxX, st.z1, upBands);            // восток, вверх
    wall('landing', up.maxX, st.z1, up.minX, st.z1, upBands);            // торец вверх
    wall('landing', up.minX, st.z0, dn.maxX, st.z0, bands);              // торец простенка к площадке
    ceilQ(G('whitewash', 'landing', 'ceil', true), dn.minX, dn.maxX, st.z0, st.z1, z.ceil, tl('whitewash', dn.minX, st.z0));

    // ступени: вверх с подступенками, вниз одни проступи (подступенки смотрят от площадки)
    for (let i = 0; i < st.count; i++) {
      const za = st.z0 + i * st.step, zb = Math.min(za + st.step, st.z1);
      const yu = (i + 1) * st.rise;
      const part = yu <= LOW + 1e-6 ? 'lo' : 'up';
      const gu = G('concrete', 'landing', part, true);
      vface(gu, up.maxX, za, up.minX, za, i * st.rise, yu, tl('concrete', 0, i * st.rise), 1.4);
      floorQ(gu, up.minX, up.maxX, za, zb, yu, tl('concrete', up.minX, -zb), 1.4);
      floorQ(G('concrete', 'landing', 'lo', true), dn.minX, dn.maxX, za, zb, -yu, tl('concrete', dn.minX, -zb), 1.4);
    }

    // перила поперёк обоих маршей
    prop('railing', () => {
      const g = G('rust', 'landing', 'up');
      const zc = 2.71, x0 = 0.05, x1 = st.up.maxX - 0.05;
      box(g, x0, 0.98, zc - 0.02, x1, 1.02, zc + 0.02, { skip: '' });
      box(g, x0, 0.1, zc - 0.012, x1, 0.125, zc + 0.012, { skip: '' });
      for (const px of [x0, (dn.maxX + up.minX) / 2, x1]) {
        box(g, px - 0.02, 0, zc - 0.02, px + 0.02, 0.98, zc + 0.02, { skip: 'py ny' });
      }
      const n = 16;
      for (let i = 1; i < n; i++) {
        const px = x0 + ((x1 - x0) * i) / n;
        if (Math.abs(px - (dn.maxX + up.minX) / 2) < 0.06) continue;
        box(g, px - 0.008, 0.125, zc - 0.008, px + 0.008, 0.98, zc + 0.008, { skip: 'py ny' });
      }
    });

    // почтовые ящики и щиток на южной стене
    prop('mailboxes', () => {
      box(G('metal', 'landing', 'up'), 3.0, 1.05, 2.68, 4.2, 1.65, 2.8, { skip: 'nz pz', cell: 2 });
      vface(G('mailbox', 'landing', 'up'), 4.2, 2.68, 3.0, 2.68, 1.05, 1.65, FIT);
    });
    prop('board', () => {
      box(G('metal', 'landing', 'up'), 4.5, 1.15, 2.71, 4.95, 1.75, 2.8, { skip: 'nz pz' });
      vface(G('panelElectric', 'landing', 'up'), 4.95, 2.71, 4.5, 2.71, 1.15, 1.75, FIT);
    });
    // объявление на восточной стене
    vface(G('paper', 'landing', 'up'), 5.185, 0.78, 5.185, 1.08, 1.34, 1.74, FIT);
    // батарея
    prop('radiator', () => {
      box(G('enamelOld', 'landing'), 5.08, 0.14, 1.45, 5.2, 0.72, 2.35, { skip: 'px ny' });
    });
    // казённый кофр с аппаратурой
    prop('case', () => {
      const g = G('metal', 'landing');
      box(g, 4.78, 0, 0.12, 5.14, 0.34, 0.72);
      box(g, 4.9, 0.34, 0.36, 5.02, 0.37, 0.48);
    });
  }

  // ======================================================================
  // ПРИХОЖАЯ
  // ======================================================================
  {
    const z = Z.hall;
    const bands = [
      { y0: 0, y1: LOW, mat: 'wallpaper' },
      { y0: LOW, y1: z.ceil, mat: 'wallpaper' },
    ];
    shell(z, bands, 'linoleum', {
      s: [[D.d41.minX, D.d41.maxX, OPEN]],
      w: [[D.bath.minZ, D.bath.maxZ, OPEN]],          // полотно двери ванной живое, см. ниже
      e: [[D.room.minZ, D.room.maxZ, OPEN]],
      n: [[D.kitchen.minX, D.kitchen.maxX, OPEN]],
    });

    // дорожка на линолеуме
    b.rect(G('rug', 'hall'), [2.25, 0.012, -0.6], [1, 0, 0], [0, 0, -1], 0.7, 4.0, { fit: [0, 0, 1, 4.0 / 0.7] });

    // полотно двери 41: распахнуто внутрь, стоит вдоль западной стены, дерматином в прихожую
    prop('door41-leaf', () => {
      b.push(place(D.d41.minX, z.maxZ, 96));
      const w = 0.88, h = 2.02, th = 0.04;
      for (const [y0, y1, part] of [[0.01, LOW, 'lo'], [LOW, h, 'up']]) {
        vface(G('doorLeather', 'hall', part), 0, th, w, th, y0, y1, { fit: [0, y0 / h, 1, y1 / h] });
        vface(G('doorWood', 'hall', part), w, 0, 0, 0, y0, y1, { fit: [0, y0 / h, 1, y1 / h] });
        box(G('frame', 'hall', part), 0, y0, 0, w, y1, th, { skip: part === 'lo' ? 'nz pz py ny' : 'nz pz ny', cell: 3 });
      }
      b.pop();
    });

    // вешалка с пальто на восточной стене
    box(G('frame', 'hall', 'up'), 3.17, 1.6, -1.85, 3.2, 1.72, -1.1, { skip: 'px' });
    // пальто мягкое, коллайдера нет: мимо него протискиваются вдоль стены
    box(G('coatDark', 'hall', 'up'), 3.08, 0.78, -1.65, 3.19, 1.62, -1.25, { skip: 'px' });
  }

  // ======================================================================
  // КОМНАТА
  // ======================================================================
  let focus = null;
  {
    const z = Z.room;
    const bands = [
      { y0: 0, y1: LOW, mat: 'wallpaper' },
      { y0: LOW, y1: z.ceil, mat: 'wallpaper' },
    ];
    shell(z, bands, 'parquet', { w: [[D.room.minZ, D.room.maxZ, OPEN]] });

    // телевизор на тумбе у восточной стены
    prop('tv', () => {
      const w = G('woodDark', 'room');
      box(w, 6.4, 0, -4.35, 6.95, 0.5, -3.45);
      box(w, 6.45, 0.5, -4.22, 6.93, 1.02, -3.58, { skip: 'nx ny' });
      vface(G('black', 'room'), 6.45, -4.22, 6.45, -3.58, 0.5, 1.02, FIT);
      vface(G('tvStatic', 'room'), 6.444, -4.18, 6.444, -3.74, 0.6, 0.93, FIT);
    });

    // кресло с фигурой. Локальные оси кресла: +X вперёд (к телевизору)
    prop('armchair', () => {
      const M = place(4.75, -3.9, 10);
      b.push(M);
      const f = G('fabric', 'room');
      box(G('woodDark', 'room'), -0.4, 0, -0.4, 0.36, 0.14, 0.4);
      box(f, -0.44, 0.14, -0.42, -0.26, 1.05, 0.42);            // спинка
      box(f, -0.26, 0.14, -0.3, 0.4, 0.44, 0.3);                // сиденье
      box(f, -0.26, 0.14, -0.44, 0.4, 0.62, -0.3);              // подлокотники
      box(f, -0.26, 0.14, 0.3, 0.4, 0.62, 0.44);

      // фигура живая и собирается в js/granny.js. Здесь только точка её головы
      const lean = new THREE.Matrix4().makeRotationZ((-14 * Math.PI) / 180).setPosition(-0.12, 0.58, 0);
      b.push(lean);
      focus = new THREE.Vector3(0.02, 0.65, 0).applyMatrix4(b.m);
      b.pop();
      b.pop();
    });

    // диван у южной стены, над ним ковёр
    prop('sofa', () => {
      const f = G('fabric', 'room');
      box(f, 4.3, 0.1, -1.85, 6.2, 0.42, -1.0, { skip: 'pz ny' });
      box(f, 4.3, 0.42, -1.22, 6.2, 0.88, -1.0, { skip: 'pz ny' });
      box(f, 4.3, 0.42, -1.85, 4.46, 0.62, -1.22, { skip: 'pz ny' });
      box(f, 6.04, 0.42, -1.85, 6.2, 0.62, -1.22, { skip: 'pz ny' });
      box(G('shawl', 'room'), 5.5, 0.42, -1.72, 6.0, 0.5, -1.3);      // сложенное одеяло
    });
    vface(G('carpet', 'room', 'up'), 6.25, -1.015, 4.25, -1.015, 0.9, 2.4, FIT);

    // стенка у северной стены
    prop('wallunit', () => {
      const w = G('woodDark', 'room');
      box(w, 3.5, 0, -5.0, 5.5, 0.78, -4.5, { skip: 'nz ny' });
      box(w, 3.5, 0.78, -5.0, 5.5, 2.05, -4.58, { skip: 'nz ny' });
      vface(G('glassDark', 'room'), 4.1, -4.572, 4.9, -4.572, 1.0, 1.7, FIT);
    });

    // тумбочка у правой руки, на ней лежит ключ от ванной (сам ключ живой, см. js/game.js)
    prop('nightstand', () => {
      const w = G('woodDark', 'room');
      box(w, 4.44, 0, -3.3, 4.78, 0.5, -3.0);
      box(G('enamelOld', 'room'), 4.47, 0.5, -3.27, 4.75, 0.512, -3.03, { skip: 'ny' });     // салфетка
      box(G('enamel', 'room'), 4.5, 0.512, -3.1, 4.57, 0.6, -3.03);                           // кружка
    });

    // торшер, выключен
    prop('floorlamp', () => {
      const m = G('metal', 'room');
      box(m, 3.73, 0, -1.57, 3.97, 0.03, -1.33);
      box(m, 3.835, 0.03, -1.465, 3.865, 1.42, -1.435, { skip: 'py ny' });
      box(G('fabric', 'room'), 3.7, 1.4, -1.6, 4.0, 1.72, -1.3, { skip: '' });
    });

    // окно с тяжёлой шторой на северной стене
    prop('curtain', () => {
      const fr = G('enamelOld', 'room', 'up');
      vface(G('glassDark', 'room', 'up'), 5.8, -4.985, 6.8, -4.985, 0.9, 2.2, FIT);
      box(fr, 5.74, 2.2, -5.0, 6.86, 2.26, -4.96, { skip: 'nz' });
      box(fr, 5.74, 0.84, -5.0, 6.86, 0.9, -4.9, { skip: 'nz' });
      box(fr, 5.74, 0.9, -5.0, 5.8, 2.2, -4.96, { skip: 'nz py ny' });
      box(fr, 6.8, 0.9, -5.0, 6.86, 2.2, -4.96, { skip: 'nz py ny' });
      box(fr, 6.28, 0.9, -5.0, 6.32, 2.2, -4.97, { skip: 'nz py ny' });
      const cu = G('curtain', 'room', 'up');
      box(cu, 5.62, 0.2, -4.9, 6.52, 2.36, -4.87, { skip: 'nz py' });
      box(cu, 6.76, 0.2, -4.9, 6.97, 2.36, -4.87, { skip: 'nz py' });
      box(G('woodDark', 'room', 'up'), 5.6, 2.36, -4.94, 7.0, 2.41, -4.85, { skip: 'px' });
    });
  }

  // ======================================================================
  // КУХНЯ
  // ======================================================================
  {
    const z = Z.kitchen;
    const bands = [
      { y0: 0, y1: LOW, mat: 'kitchenTile' },
      { y0: LOW, y1: 1.5, mat: 'kitchenTile' },
      { y0: 1.5, y1: z.ceil, mat: 'wallpaperKitchen' },
    ];
    shell(z, bands, 'linoleum', { s: [[D.kitchen.minX, D.kitchen.maxX, OPEN]] });

    // стол под окном, на нём газета и кружка
    prop('table', () => {
      const w = G('woodDark', 'kitchen');
      box(G('enamelOld', 'kitchen'), 1.15, 0.7, -7.55, 2.15, 0.74, -6.9, { skip: '' });
      for (const [lx, lz] of [[1.18, -7.52], [2.07, -7.52], [1.18, -6.98], [2.07, -6.98]]) {
        box(w, lx, 0, lz, lx + 0.05, 0.7, lz + 0.05, { skip: 'py ny' });
      }
      floorQ(G('paper', 'kitchen'), 1.5, 1.86, -7.32, -7.06, 0.752, FIT);
      box(G('enamel', 'kitchen'), 1.95, 0.74, -7.2, 2.03, 0.83, -7.12);
    });
    prop('stool', () => {
      const w = G('woodDark', 'kitchen');
      box(w, 1.3, 0.4, -6.87, 1.6, 0.44, -6.57, { skip: '' });
      box(w, 1.33, 0, -6.84, 1.57, 0.4, -6.6, { skip: 'py ny' });
    });
    prop('stool', () => {
      const w = G('woodDark', 'kitchen');
      box(w, 2.17, 0.4, -7.42, 2.47, 0.44, -7.12, { skip: '' });
      box(w, 2.2, 0, -7.39, 2.44, 0.4, -7.15, { skip: 'py ny' });
    });

    // газовая плита с чайником
    prop('stove', () => {
      const e = G('enamelOld', 'kitchen');
      box(e, 0.6, 0, -6.05, 1.15, 0.85, -5.5, { skip: 'nx ny' });
      box(e, 0.6, 0.85, -6.05, 0.64, 1.0, -5.5, { skip: 'nx ny' });
      floorQ(G('metal', 'kitchen'), 0.68, 1.11, -6.01, -5.54, 0.853, tl('metal'));
      vface(G('black', 'kitchen'), 1.153, -5.58, 1.153, -5.97, 0.22, 0.6, FIT);
      box(G('enamel', 'kitchen'), 0.76, 0.853, -5.9, 0.94, 1.0, -5.74);
    });
    // мойка
    prop('sink', () => {
      box(G('enamelOld', 'kitchen'), 0.6, 0, -6.7, 1.15, 0.82, -6.1, { skip: 'nx ny' });
      box(G('enamel', 'kitchen'), 0.6, 0.82, -6.7, 1.15, 0.87, -6.1, { skip: 'nx ny' });
      const m = G('metal', 'kitchen');
      floorQ(m, 0.72, 1.07, -6.63, -6.17, 0.873, tl('metal'));
      box(m, 0.64, 0.87, -6.42, 0.67, 1.1, -6.38, { skip: 'ny' });
      box(m, 0.67, 1.07, -6.42, 0.86, 1.1, -6.38, { skip: 'nx' });
    });
    // навесной шкафчик над мойкой
    box(G('enamelOld', 'kitchen', 'up'), 0.6, 1.45, -6.7, 0.9, 2.05, -6.1, { skip: 'nx' });

    // холодильник напротив проёма, дверца приоткрыта, внутри холодный свет
    prop('fridge', () => {
      const e = G('enamel', 'kitchen');
      box(e, 2.5, 0, -7.55, 3.1, 1.45, -6.95, { skip: 'pz nz ny', cell: 1.5 });
      vface(G('fridgeGlow', 'kitchen'), 2.5, -6.955, 3.1, -6.955, 0, 1.45, FIT, 2);
      const k = G('black', 'kitchen');
      for (const y of [0.42, 0.78, 1.14]) vface(k, 2.5, -6.949, 3.1, -6.949, y, y + 0.018, FIT);
      vface(k, 2.5, -6.949, 3.1, -6.949, 0, 0.06, FIT);
      b.push(place(3.1, -6.95, 40));
      box(e, -0.6, 0.03, 0, 0, 1.45, 0.05, { skip: '', cell: 1.5 });
      box(G('metal', 'kitchen'), -0.57, 0.85, 0.05, -0.54, 1.05, 0.075, { skip: 'nz' });
      b.pop();
    });

    // окно
    {
      const fr = G('enamelOld', 'kitchen', 'up');
      vface(G('glassDark', 'kitchen', 'up'), 1.2, -7.585, 2.2, -7.585, 0.95, 2.1, FIT);
      box(fr, 1.14, 2.1, -7.6, 2.26, 2.16, -7.56, { skip: 'nz' });
      box(fr, 1.14, 0.89, -7.6, 2.26, 0.95, -7.5, { skip: 'nz' });
      box(fr, 1.14, 0.95, -7.6, 1.2, 2.1, -7.56, { skip: 'nz py ny' });
      box(fr, 2.2, 0.95, -7.6, 2.26, 2.1, -7.56, { skip: 'nz py ny' });
      box(fr, 1.68, 0.95, -7.6, 1.72, 2.1, -7.57, { skip: 'nz py ny' });
    }
    // потолочный светильник, выключен
    {
      const cxm = (z.minX + z.maxX) / 2, czm = (z.minZ + z.maxZ) / 2;
      box(G('black', 'kitchen', 'up'), cxm - 0.008, 2.32, czm - 0.008, cxm + 0.008, z.ceil, czm + 0.008, { skip: 'py ny' });
      box(G('enamelOld', 'kitchen', 'up'), cxm - 0.16, 2.2, czm - 0.16, cxm + 0.16, 2.32, czm + 0.16, { skip: '' });
    }
  }

  // ======================================================================
  // ВАННАЯ, она же фотолаборатория
  // ======================================================================
  {
    const z = Z.bath;
    const bands = [
      { y0: 0, y1: LOW, mat: 'kitchenTile' },
      { y0: LOW, y1: 1.5, mat: 'kitchenTile' },
      { y0: 1.5, y1: z.ceil, mat: 'whitewash' },
    ];
    shell(z, bands, 'tileFloor', { e: [[D.bath.minZ, D.bath.maxZ, OPEN]] });

    // ванна вдоль западной стены, поперёк неё доска с кюветами
    prop('tub', () => {
      const e = G('enamelOld', 'bath');
      box(e, 0.35, 0, -2.9, 1.05, 0.58, -1.4, { skip: 'nx nz ny', cell: 1.6 });
      floorQ(G('black', 'bath'), 0.43, 0.97, -2.82, -1.48, 0.583, FIT, 2);
      box(G('woodDark', 'bath'), 0.35, 0.585, -2.35, 1.05, 0.615, -1.95, { skip: 'nx' });
      for (const [x0, z0] of [[0.42, -2.31], [0.74, -2.31], [0.58, -2.13]]) {
        box(G('enamel', 'bath'), x0, 0.615, z0, x0 + 0.26, 0.655, z0 + 0.16);
        floorQ(G('black', 'bath'), x0 + 0.02, x0 + 0.24, z0 + 0.02, z0 + 0.14, 0.658, FIT);
      }
      // смеситель
      const m = G('metal', 'bath', 'up');
      box(m, 0.36, 0.7, -1.62, 0.4, 0.95, -1.58, { skip: 'nx ny' });
      box(m, 0.4, 0.9, -1.62, 0.6, 0.94, -1.58, { skip: 'nx' });
    });

    // тумба с фотоувеличителем
    prop('enlarger', () => {
      box(G('woodDark', 'bath'), 1.3, 0, -1.42, 1.82, 0.74, -1.12, { skip: 'pz ny' });
      box(G('enamelOld', 'bath', 'up'), 1.34, 0.74, -1.4, 1.78, 0.77, -1.14, { skip: 'ny' });
      floorQ(G('paper', 'bath', 'up'), 1.44, 1.66, -1.36, -1.2, 0.773, FIT);
      const m = G('metal', 'bath', 'up');
      box(m, 1.72, 0.77, -1.3, 1.76, 1.52, -1.26, { skip: 'ny' });
      const k = G('black', 'bath', 'up');
      box(k, 1.44, 1.24, -1.37, 1.72, 1.46, -1.19, { skip: '' });
      box(k, 1.5, 1.1, -1.33, 1.6, 1.24, -1.23, { skip: 'py' });
    });

    // красный фонарь на северной стене
    box(G('metal', 'bath', 'up'), 1.33, 1.66, -2.9, 1.57, 1.9, -2.875, { skip: 'nz' });
    box(G('redGlow', 'bath', 'up'), 1.36, 1.69, -2.875, 1.54, 1.87, -2.8, { skip: 'nz' });
    // верёвка для снимков над ванной (сами снимки вешает js/game.js)
    box(G('black', 'bath', 'up'), 0.745, 1.8, -2.9, 0.755, 1.81, -1.1, { skip: 'nz pz' });
  }

  // ======================================================================
  // ЛАМПОЧКА НА ШНУРЕ (площадка): отдельная группа, качается
  // ======================================================================
  const bulbPivot = new THREE.Group();
  const BULB_LEN = Z.landing.ceil - LIGHTS.bulb.pos[1];
  bulbPivot.position.set(LIGHTS.bulb.pos[0], Z.landing.ceil, LIGHTS.bulb.pos[2]);
  {
    const k = bd.group('black', 'landing', 'up', false);
    box(k, -0.006, -(BULB_LEN - 0.1), -0.006, 0.006, 0, 0.006, { skip: 'py ny', bld: bd });
    box(k, -0.028, -(BULB_LEN - 0.04), -0.028, 0.028, -(BULB_LEN - 0.1), 0.028, { skip: '', bld: bd });
    const g = bd.group('bulbGlow', 'landing', 'up', false);
    box(g, -0.04, -(BULB_LEN + 0.05), -0.04, 0.04, -(BULB_LEN - 0.04), 0.04, { skip: 'py', bld: bd });
  }

  // ======================================================================
  // СБОРКА МЕШЕЙ
  // ======================================================================
  const group = new THREE.Group();
  group.name = 'level';
  flush(b, group);
  flush(bd, bulbPivot);
  group.add(bulbPivot);

  // ======================================================================
  // ЖИВОЕ: дверь ванной и красная щель под ней
  // ======================================================================
  // петли на южном косяке, полотно открывается внутрь ванной
  const bathDoor = new THREE.Group();
  bathDoor.position.set((D.bath.minX + D.bath.maxX) / 2, 0, D.bath.maxZ);
  {
    const w = D.bath.maxZ - D.bath.minZ - 0.02;
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.04, 2.0, w), material('doorWood'));
    leaf.position.set(0, 1.03, -w / 2 - 0.01);
    leaf.userData = { zone: 'hall', upper: true };
    bathDoor.add(leaf);
    tagged.push(leaf);
  }
  group.add(bathDoor);
  const redStrip = new THREE.Mesh(new THREE.PlaneGeometry(D.bath.maxZ - D.bath.minZ, 0.03).rotateY(Math.PI / 2), material('redGlow'));
  redStrip.position.set(D.bath.maxX - 0.07, 0.015, (D.bath.minZ + D.bath.maxZ) / 2);
  redStrip.userData = { zone: 'hall', upper: false };
  group.add(redStrip);
  tagged.push(redStrip);

  // ======================================================================
  // СВЕТ
  // ======================================================================
  const lights = {};
  for (const [name, L] of Object.entries(LIGHTS)) {
    lights[name] = ps1.addLight({
      position: new THREE.Vector3(L.pos[0], L.pos[1], L.pos[2]),
      color: L.color,
      intensity: L.intensity,
      range: L.range,
    });
  }
  const base = Object.fromEntries(Object.entries(LIGHTS).map(([k, L]) => [k, L.intensity]));
  const bulbBaseColor = new THREE.Color(MATS.bulbGlow.color);
  const tvBaseColor = new THREE.Color(MATS.tvStatic.color);
  const redBaseColor = new THREE.Color(MATS.redGlow.color);
  const dyn = { tvGain: 1, red: true, door: 0 };      // телевизор (0 выключен), красный свет, дверь ванной 0..1
  lights.dark.enabled = false;

  // цвет unlit-материала через униформу uColor (у заглушек её может не быть)
  function setGlow(mat, color, k) {
    const u = mat && mat.uniforms && mat.uniforms.uColor;
    if (u && u.value && u.value.copy) u.value.copy(color).multiplyScalar(k);
  }

  function update(dt, t, player) {
    // лампочка: провалы яркости и лёгкое качание на шнуре
    const kb = bulbLevel(t);
    lights.bulb.intensity = base.bulb * kb;
    setGlow(matCache.get('bulbGlow'), bulbBaseColor, Math.min(1, 0.25 + 0.75 * kb));
    const rz = 0.03 * Math.sin(t * 1.31) + 0.008 * Math.sin(t * 3.7 + 1.0);
    const rx = 0.022 * Math.sin(t * 0.93 + 2.0);
    bulbPivot.rotation.set(rx, 0, rz);
    const p = bulbPivot.position;
    const cz = Math.cos(rz);
    lights.bulb.position.set(
      p.x + BULB_LEN * Math.sin(rz),
      p.y - BULB_LEN * cz * Math.cos(rx),
      p.z - BULB_LEN * cz * Math.sin(rx),
    );
    // телевизор: свет скачет вместе с шумом
    lights.tv.intensity = base.tv * tvLevel(t) * dyn.tvGain;
    setGlow(matCache.get('tvStatic'), tvBaseColor, Math.min(1.25, dyn.tvGain));
  }

  // Телевизор: 1 обычный, 0 выключен, больше 1 разгорается (игра дёргает его вместе с вниманием фигуры)
  function setTv(k) { dyn.tvGain = Math.max(0, k); }

  // Красный свет аномалии: щель под дверью, фонарь в ванной и оба источника
  function applyRed() {
    const open = dyn.door > 0.05;
    lights.red.enabled = dyn.red && !open;
    lights.dark.enabled = dyn.red && open;
    redStrip.visible = dyn.red && !open && redStripShown;
    setGlow(matCache.get('redGlow'), redBaseColor, dyn.red ? 1 : 0.06);
  }
  let redStripShown = true;
  function setRed(on) { dyn.red = !!on; applyRed(); }
  // Дверь ванной: 0 закрыта, 1 распахнута внутрь
  function setBathDoor(k) {
    dyn.door = Math.min(1, Math.max(0, k));
    bathDoor.rotation.y = dyn.door * (86 * Math.PI) / 180;
    applyRed();
  }

  // Разрез для изометрии: без потолков, чужие стены и декор обрезаны по 0.45 м. Свет не трогаем.
  function setCutaway(on, zoneId) {
    for (const m of tagged) {
      const u = m.userData;
      m.visible = !(on && (u.ceiling || (u.upper && u.zone !== zoneId)));
    }
    redStripShown = redStrip.visible;
    applyRed();
  }

  applyRed();
  update(0, 0, PLAN.spawn);

  return {
    group,
    update,
    setCutaway,
    lights,              // {bulb, tv, fridge, red, dark}: для настройки
    setTv, setRed, setBathDoor,
    material,            // материалы уровня по имени, чтобы живые вещи выглядели так же
    lightBase: base,     // исходные яркости, от них считается мерцание
    footprints,          // габариты вещей в плане, сверяются с PLAN.colliders
    focus,               // голова фигуры в мире
    zoneAt,
  };
}
