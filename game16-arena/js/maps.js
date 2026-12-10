/* Треш-Арена: карты. Данные одинаковы у ведущего и у гостей: гость строит сцену по номеру карты.
   Коробка: x0..x1, y0..y1, z0..z1, c = номер цвета в theme.pal. Игрок ходит по верхним граням, под картой пустота. */
(function (G) {
  'use strict';
  const AR = G.AR = G.AR || {};
  const GR = 26; // гравитация, нужна для расчёта батутов
  const rng = s => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const mk = (id, name) => ({ id, name, theme: {}, boxes: [], pads: [], tele: [], grav: [], spawns: [], wspots: [], ispots: [], props: [], decor: [], mobs: [], kill: -26 });
  const box = (m, x, y, z, w, h, d, c) => { m.boxes.push({ x0: x - w / 2, x1: x + w / 2, y0: y, y1: y + h, z0: z - d / 2, z1: z + d / 2, c: c | 0 }); };
  /* sk: последняя коробка рисуется моделью [набор, имя], столкновения остаются коробкой. solid: предмет со столкновением. */
  const sk = (m, kind, name, ry) => { const b = m.boxes[m.boxes.length - 1]; b.sk = [kind, name]; if (ry != null) b.ry = ry; };
  const solid = (m, kind, name, x, y, z, w, h, d, ry) => { box(m, x, y, z, w, h, d, 6); sk(m, kind, name, ry); };
  /* decor: [набор, имя, x, y, z, поворот, размер, наклон x, наклон z], без столкновений */
  const deco = (m, kind, name, x, y, z, ry, size, rx, rz) => m.decor.push([kind, name, x, y, z, ry || 0, size, rx || 0, rz || 0]);
  const topAt = (m, x, z, maxY) => { let y = -1e9; for (const b of m.boxes) if (x > b.x0 - 0.3 && x < b.x1 + 0.3 && z > b.z0 - 0.3 && z < b.z1 + 0.3) { if (b.sk && b.sk[0] === 'furn') return -1e9; if (x > b.x0 + 0.3 && x < b.x1 - 0.3 && z > b.z0 + 0.3 && z < b.z1 - 0.3) { if (b.y1 > maxY) return -1e9; if (b.y1 > y) y = b.y1; } else return -1e9; } return y; };
  const TRASH = ['pizza-box', 'soda-can-crushed', 'fish-bones', 'bag', 'banana', 'carton', 'styrofoam', 'plate-broken', 'bottle-ketchup', 'can-open', 'soda-can', 'soda-bottle', 'pizza', 'burger'];
  const SWEET = ['donut-sprinkles', 'cake-birthday', 'soda-can', 'fries', 'hot-dog', 'banana', 'burger', 'pizza-box', 'soda-bottle', 'carton'];
  function litter(m, r, n, R, maxY, names, s0, s1) {
    for (let i = 0, got = 0; i < n * 12 && got < n; i++) { const x = (r() * 2 - 1) * R, z = (r() * 2 - 1) * R, y = topAt(m, x, z, maxY); if (y < -50) continue;
      if (m.pads.some(p => Math.hypot(p.x - x, p.z - z) < 2.2) || m.spawns.some(p => Math.hypot(p.x - x, p.z - z) < 1.5)) continue;
      deco(m, 'food', names[(r() * names.length) | 0], x, y, z, r() * 6.283, s0 + r() * (s1 - s0)); got++; }
  }
  function pile(m, r, cx, cz, n, rad, maxY, names, s0, s1) { for (let i = 0; i < n; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * rad, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, y = topAt(m, x, z, maxY); if (y < -50 || m.pads.some(p => Math.hypot(p.x - x, p.z - z) < 2.2)) continue; deco(m, 'food', names[(r() * names.length) | 0], x, y, z, r() * 6.283, s0 + r() * (s1 - s0)); } }
  const pad = (m, x, y, z, p, hx, hz) => m.pads.push({ x, y, z, r: 1.5, p, hx: hx || 0, hz: hz || 0 });
  // батут, который кидает ровно на точку (tx,ty,tz)
  const padTo = (m, x, y, z, tx, ty, tz, p) => {
    const disc = p * p - 2 * GR * (ty - y);
    const T = (p + Math.sqrt(Math.max(disc, 1))) / GR;
    const dx = tx - x, dz = tz - z;
    m.pads.push({ x, y, z, r: 1.5, p, hx: dx / T, hz: dz / T });
  };
  const spawn = (m, x, y, z) => m.spawns.push({ x, y, z });
  const ws = (m, x, y, z) => m.wspots.push({ x, y, z });
  const is = (m, x, y, z) => m.ispots.push({ x, y, z });

  function scatterProps(m, r, n, R0, R1, y) {
    for (let i = 0; i < n; i++) {
      const a = r() * 6.283, d = R0 + r() * (R1 - R0);
      m.props.push({ x: Math.cos(a) * d, y: y + 1, z: Math.sin(a) * d, t: (r() * 7) | 0 });
    }
  }

  /* ───────── 1. Свалка ───────── */
  function junk() {
    const m = mk(0, 'Свалка'), r = rng(11);
    m.theme = { sky: [0x12b5d6, 0xfff0a8], dot: 0xffffff, shade: 0xb08fd6, fog: 0xfff0a8, fogN: 70, fogF: 240, space: 0,
      pal: [0xffd447, 0xff9a3d, 0xff4f93, 0x8a5cff, 0xfff6e2, 0x27e0b0, 0xb98a5a] };
    box(m, 0, -6, 0, 76, 6, 76, 0);
    [[18, 0], [14, .6], [10, 1.2], [6, 1.8]].forEach(([s, y], i) => box(m, 0, y, 0, s, .6, s, i % 2 ? 4 : 1)); // зиккурат
    [[-15, 11, 9, 3, 3, 2], [13, -12, 3, 8, 3, 3], [-9, -19, 3, 7, 3, 4], [20, 14, 8, 3, 3, 2], [-25, -8, 3, 9, 3, 3], [26, 2, 3, 6, 3, 4]]
      .forEach((a, i) => { box(m, a[0], 0, a[1], a[2], a[4], a[3], a[5]); sk(m, 'city', 'shipping-container-' + 'abc'[i % 3]); }); // контейнеры
    [[-6, 14], [8, 18], [-18, -2], [17, -4], [4, -22], [-4, 25], [30, -20], [-31, 18], [23, 26], [-22, -27]]
      .forEach(([x, z], i) => { box(m, x, 0, z, 2.2, 2.2, 2.2, 2); sk(m, 'furn', ['washer', 'kitchenStove', 'cardboardBoxClosed', 'speaker'][i % 4]); box(m, x + 2.3, 0, z + .4, 2.2, 1.6, 2.2, 4); sk(m, 'furn', ['cardboardBoxOpen', 'televisionVintage', 'cardboardBoxClosed'][i % 3]); if (r() > .4) { box(m, x + 1, 2.2, z + .2, 2, 1.6, 2, 5); sk(m, i % 2 ? 'food' : 'furn', i % 2 ? 'barrel' : 'cardboardBoxClosed'); } });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { // угловые башни
      box(m, sx * 27, 0, sz * 27, 9, 5, 9, 3);
      padTo(m, sx * 20, 0, sz * 20, sx * 27, 5, sz * 27, 18);
      ws(m, sx * 27, 5, sz * 27); spawn(m, sx * 31, 0, sz * 14); spawn(m, sx * 14, 0, sz * 31);
    }
    // стены по периметру, чтобы арена была закрытой
    box(m, 0, 0, -39, 82, 13, 2, 5); box(m, 0, 0, 39, 82, 13, 2, 5); box(m, -39, 0, 0, 2, 13, 78, 5); box(m, 39, 0, 0, 2, 13, 78, 5);
    // мостки между башнями и стены для бега по стенам
    box(m, 27, 4.6, 0, 3, .4, 44, 4); box(m, -27, 4.6, 0, 3, .4, 44, 4); box(m, 0, 4.6, 27, 44, .4, 3, 1); box(m, 0, 4.6, -27, 44, .4, 3, 1);
    box(m, -14, 0, 0, 1.4, 9, 15, 3); box(m, 14, 0, 0, 1.4, 9, 15, 3); box(m, 0, 0, -14, 15, 7, 1.4, 5); box(m, 0, 0, 14, 15, 7, 1.4, 5);
    box(m, -22, 0, 12, 5, 3.2, 5, 0); box(m, 22, 0, -12, 5, 3.2, 5, 0); box(m, 22, 3.2, -12, 2.6, 2.2, 2.6, 4); box(m, -22, 3.2, 12, 2.6, 2.2, 2.6, 4);
    ws(m, 0, 2.4, 0); ws(m, -12, 0, 0); ws(m, 12, 0, 0); ws(m, 0, 0, -13); ws(m, 0, 0, 13);
    [[-10, 4], [10, -4], [4, 10], [-4, -10], [18, 18], [-18, -18], [18, -18], [-18, 18]].forEach(([x, z]) => is(m, x, 0, z));
    m.grav.push({ x: 0, z: -22, r: 3.2, y0: 0, y1: 17 }, { x: 0, z: 22, r: 3.2, y0: 0, y1: 17 });
    m.tele.push([-33, 0, 0, 33, 0, 0], [27, 5, 27, -27, 5, -27]);
    spawn(m, 0, 0, 34); spawn(m, 0, 0, -34);
    scatterProps(m, r, 26, 8, 32, 0);
    // хлам у стен: по нему можно прыгать
    solid(m, 'furn', 'loungeSofa', -21, 0, 36.9, 3.4, 1.6, 1.5); solid(m, 'furn', 'televisionVintage', -17.6, 0, 37, 1.5, 1, 1); solid(m, 'furn', 'kitchenFridge', 20.5, 0, 37.2, 1.5, 3.2, 1, 0); solid(m, 'furn', 'washer', 22.5, 0, 37.1, 1.4, 1.7, 1.4);
    solid(m, 'furn', 'bathtub', 36.9, 0, -20.5, 1.7, 1.3, 3.6); solid(m, 'furn', 'toilet', 37, 0, -16.6, 1, 1.5, 1.5); solid(m, 'furn', 'bear', -36, 0, 21, 3.4, 6, 5.2, Math.PI / 2);
    solid(m, 'furn', 'bedSingle', -36.6, 0, -21, 2, 1.3, 3.8); solid(m, 'furn', 'kitchenStove', 21, 0, -37.1, 1.5, 1.6, 1.5); solid(m, 'furn', 'loungeChair', -20, 0, -37, 1.7, 1.6, 1.5); solid(m, 'furn', 'toilet', 7, 0, 37, 1, 1.5, 1.5, Math.PI);
    solid(m, 'city', 'detail-tank-large', -33.5, 0, 34.5, 5, 3.2, 5.4); solid(m, 'city', 'detail-tank', 34.5, 0, 34.2, 4.6, 2.3, 2.9);
    // гигантская еда на углах стен и трубы с башнями за забором
    deco(m, 'food', 'burger', 39, 13, 39, 0.6, 6); deco(m, 'food', 'donut-sprinkles', -39, 13, -39, 0, 6, 1.2); deco(m, 'food', 'watermelon', 39, 13, -39, 1, 5.5); deco(m, 'food', 'cake-birthday', -39, 13, 39, 0.4, 6);
    deco(m, 'city', 'water-tower', -53, 0, -24, 0.3, 30); deco(m, 'city', 'water-tower', 52, 0, 30, 1.1, 26); deco(m, 'city', 'chimney-large', 12, 0, -56, 0, 36); deco(m, 'city', 'chimney-medium', -28, 0, 57, 0, 30); deco(m, 'city', 'chimney-large', 58, 0, -18, 0, 30);
    litter(m, r, 150, 37, 4, TRASH, 0.6, 1.3);
    [[-15, 14], [13, -7], [-9, -14], [20, 17], [-25, -2], [26, 7], [-30, 30], [30, -30], [-8, 8], [9, -9], [0, 30], [0, -30]].forEach(([x, z]) => pile(m, r, x, z, 9, 2.6, 4, TRASH, 0.6, 1.4));
    m.mobs = [[0, 0, 33], [0, 0, -33], [33, 0, 0], [-33, 0, 0], [26, 0, 26], [-26, 0, -26], [26, 0, -26], [-26, 0, 26]];
    return m;
  }

  /* ───────── 2. Космокошатник ───────── */
  function space() {
    const m = mk(1, 'Космокошатник'), r = rng(5);
    m.theme = { sky: [0x1c0f52, 0x8a3cc8], dot: 0xff5fa8, shade: 0x8f7fd8, fog: 0x7a38b8, fogN: 90, fogF: 300, space: 1,
      pal: [0x6e5bff, 0x2fe3c8, 0xff4fa3, 0xffd23f, 0x35305e, 0xb8f2ff, 0xff8a3d] };
    box(m, 0, -2, 0, 24, 2, 24, 4); box(m, 0, 0, 0, 17, .5, 17, 0); box(m, 0, .5, 0, 7, .5, 7, 2);
    const H = [0, 2, 0, 3, 1, 2];
    for (let k = 0; k < 6; k++) {
      const a = k * Math.PI / 3, ix = Math.cos(a) * 40, iz = Math.sin(a) * 40, h = H[k];
      box(m, ix, h - 2.5, iz, 19, 2.5, 19, k % 2 ? 1 : 0);
      box(m, ix, h, iz, 5, 1.6, 5, 3 + (k % 2) * 3);
      padTo(m, Math.cos(a) * 9.5, 0.5, Math.sin(a) * 9.5, ix - Math.cos(a) * 3, h, iz - Math.sin(a) * 3, 20); // с центра на остров
      padTo(m, ix - Math.cos(a) * 6.2, h, iz - Math.sin(a) * 6.2, Math.cos(a) * 6, 0.5, Math.sin(a) * 6, 20); // обратно
      spawn(m, ix, h + 1.6, iz); ws(m, ix + Math.cos(a + 1.5) * 4.5, h, iz + Math.sin(a + 1.5) * 4);
      is(m, ix + Math.cos(a - 1.5) * 4, h, iz + Math.sin(a - 1.5) * 4);
      // стена для бега на краю острова
      if (k % 3 === 0) box(m, ix, h, iz + (k ? -8 : 8), 13, 7, 0.9, 2 + k % 4); else box(m, ix + (ix > 0 ? 8 : -8), h, iz, 0.9, 7, 13, 2 + k % 4);
      { const F = [['loungeSofa', 3.4, 1.6, 1.5], ['kitchenFridge', 1.5, 3.2, 1], ['bathtub', 3.6, 1.3, 1.7], ['washer', 1.5, 1.8, 1.5], ['televisionVintage', 1.8, 1.2, 1.2], ['toilet', 1.1, 1.6, 1.6]][k], b = a + 2.6; solid(m, 'furn', F[0], ix + Math.cos(b) * 6.6, h, iz + Math.sin(b) * 6.6, F[1], F[2], F[3]); }
    }
    box(m, 0, 15, 0, 8, 1, 8, 5); ws(m, 0, 16, 0); ws(m, 0, 1, 0);
    m.grav.push({ x: 9, z: 0, r: 2.6, y0: 0, y1: 19 }, { x: -9, z: 0, r: 2.6, y0: 0, y1: 19 });
    m.tele.push([Math.cos(0) * 40 + 4, 0, 0, -44, 0, 0], [0, 16, 3.5, 0, 0.5, -6]);
    for (let i = 0; i < 4; i++) is(m, Math.cos(i * 1.57 + .8) * 8, 0.5, Math.sin(i * 1.57 + .8) * 8);
    spawn(m, 6, .5, 6); spawn(m, -6, .5, -6);
    scatterProps(m, r, 16, 4, 9, 0.5);
    // космический мусор: летает вокруг, без столкновений
    [['burger', 7], ['donut-sprinkles', 6], ['pizza', 8], ['fish-bones', 7], ['soda-can', 6], ['watermelon', 5], ['cake-birthday', 6], ['hot-dog', 7], ['banana', 6], ['pizza-box', 7], ['bottle-ketchup', 7], ['fries', 6]]
      .forEach(([n, s], i) => { const a = i * 0.524 + 0.26, d = 60 + (i % 3) * 9; deco(m, 'food', n, Math.cos(a) * d, 6 + (i * 7) % 26, Math.sin(a) * d, i, s, 0.5 + i * 0.4, i * 0.7); });
    deco(m, 'city', 'shipping-container-a', 22, 14, -24, 0.7, 9, 0.4, 0.3); deco(m, 'city', 'shipping-container-c', -24, 20, 22, 2, 9, -0.5, 0.2); deco(m, 'city', 'detail-tank-large', 26, 22, 20, 1, 7, 0.6, 0.4); deco(m, 'city', 'water-tower', -30, 2, -26, 0, 16, 0.5, -0.4);
    litter(m, r, 110, 52, 4, TRASH, 0.6, 1.2);
    m.kill = -30;
    m.mobs = [0, 1, 2, 3, 4, 5].map(k => [Math.cos(k * Math.PI / 3) * 40 + 4, H[k], Math.sin(k * Math.PI / 3) * 40]);
    return m;
  }

  /* ───────── 3. Конфетные Крыши ───────── */
  function candy() {
    const m = mk(2, 'Конфетные Крыши'), r = rng(23);
    m.theme = { sky: [0x4f63ff, 0xffd3ec], dot: 0xffffff, shade: 0xb49ae0, fog: 0xffd3ec, fogN: 70, fogF: 240, space: 0,
      pal: [0xff7eb6, 0x7ee8fa, 0xfff275, 0xa78bfa, 0x7ef29d, 0xffb26b, 0xffffff] };
    const hs = [[3, 5, 2], [1, 7, 4], [4, 2, 6]]; // высоты крыш
    const P = 20, S = 14;
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      const cx = (i - 1) * P, cz = (j - 1) * P, h = hs[i][j];
      box(m, cx, -8, cz, S, 8 + h, S, (i + j) % 6);
      box(m, cx, h, cz, S + .8, .5, S + .8, 6);                   // белая глазурь
      spawn(m, cx, h + .5, cz + 3); ws(m, cx + 3, h + .5, cz - 3);
      if ((i + j) % 2 === 0) is(m, cx - 3, h + .5, cz);
      if (r() > .35) { box(m, cx + (r() - .5) * 6, h + .5, cz + (r() - .5) * 6, 2.4, 1.6, 2.4, (i * 2 + j) % 6); sk(m, (i + j) % 2 ? 'furn' : 'food', (i + j) % 2 ? ['cardboardBoxClosed', 'washer', 'speaker'][(i + 2 * j) % 3] : 'cake-birthday'); } // коробки и торты на крыше
      solid(m, 'city', (i + j) % 2 ? 'detail-tank' : 'chimney-medium', cx - 5, h + .5, cz - 5.2, (i + j) % 2 ? 2.8 : 1.5, (i + j) % 2 ? 1.4 : 3.4, (i + j) % 2 ? 1.7 : 1.5);
    }
    // мостики между крышами пониже
    for (const [x, z, w, d] of [[-10, -20, 6, 3], [10, 0, 6, 3], [0, 10, 3, 6], [-20, 10, 3, 6], [20, -10, 3, 6]]) box(m, x, 1, z, w, .8, d, 2);
    // щиты над провалами: по ним можно перебежать с крыши на крышу
    for (const [x, z, w, d, c] of [[-10, -27.2, 13, .8, 3], [10, 27.2, 13, .8, 1], [-27.2, -10, .8, 13, 4], [27.2, 10, .8, 13, 0], [-10, 12.8, 13, .8, 5], [10, -12.8, 13, .8, 3]]) box(m, x, 0, z, w, 13, d, c);
    // батуты на крыши повыше
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      const ni = (i + 1) % 3, h = hs[i][j], nh = hs[ni][j];
      if (nh > h) padTo(m, (i - 1) * P + 4, h + .5, (j - 1) * P, (ni - 1) * P - 3, nh + .5, (j - 1) * P, 17);
    }
    m.grav.push({ x: 0, z: 0, r: 3, y0: 6, y1: 26 });
    box(m, 0, 24, 0, 7, .8, 7, 2); ws(m, 0, 24.8, 0);
    m.tele.push([-20, 3.5, -20, 20, 5.5, 20]);
    for (const k of [[-20, 20], [20, -20]]) { is(m, k[0], 7.5, k[1]); }
    scatterProps(m, r, 14, 12, 26, 6);
    m.props = m.props.filter(p => m.boxes.some(b => p.x > b.x0 && p.x < b.x1 && p.z > b.z0 && p.z < b.z1 && b.y1 > 0.5));
    m.props.forEach(p => { const b = m.boxes.filter(q => p.x > q.x0 && p.x < q.x1 && p.z > q.z0 && p.z < q.z1).sort((a, c) => c.y1 - a.y1)[0]; p.y = b.y1 + 1; });
    // сладости великаны на щитах и мелочь на крышах
    deco(m, 'food', 'donut-sprinkles', -10, 13, -27.2, 0, 5, 1.35); deco(m, 'food', 'burger', 10, 13, 27.2, 0.4, 4.6); deco(m, 'food', 'cake-birthday', -27.2, 13, -10, 0, 4.6); deco(m, 'food', 'watermelon', 27.2, 13, 10, 0.8, 4.4); deco(m, 'food', 'soda-can', -10, 13, 12.8, 0, 4.6); deco(m, 'food', 'hot-dog', 10, 13, -12.8, 1.57, 5);
    deco(m, 'city', 'water-tower', -46, -8, 8, 0, 34); deco(m, 'city', 'water-tower', 44, -8, -30, 0, 30);
    litter(m, r, 110, 28, 9, SWEET, 0.6, 1.2);
    m.kill = -22;
    m.mobs = [[-10, 3, -30], [10, 3, 30], [30, 3, 0], [-30, 3, 0]].map(a => a);
    return m;
  }

  AR.MAPS = [junk, space, candy];
  AR.MAP_NAMES = ['Свалка', 'Космокошатник', 'Конфетные Крыши'];
  AR.makeMap = id => AR.MAPS[id % AR.MAPS.length]();
  AR.GR = GR;
  AR.rng = rng;
})(typeof window !== 'undefined' ? window : globalThis);
