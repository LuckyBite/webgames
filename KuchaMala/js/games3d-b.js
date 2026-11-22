/* Куча Мала: 3D-сцены игр из games-b.js. Устройство как в games3d-a.js. */
(function (G) {
  'use strict';
  const PG = G.PG; PG.scenes = PG.scenes || {};
  const sc = PG.scenes;
  const on = (S, map) => { for (const e of S.ev) { const f = map[e[1]]; if (f) f(e[2], e[3], e[4]); } };
  const laneZ = (k, n, w) => 50 + (k - (n - 1) / 2) * w;

  /* ───────── Забег зверят ───────── */
  sc.dash = (S, st) => {
    const n = st.ids.length, w = Math.min(12, 84 / n), half = n * w / 2;
    S.sky('#bfe6ff'); S.ground('#7ec850', 0);
    st.ids.forEach((id, k) => {
      const z = laneZ(k, n, w), p = st.p[id], x = 6 + p.x * .86;
      S.box('lane' + k, 50, 0, z, 96, .4, w - .8, k % 2 ? '#c98f58' : '#d9a066');
      S.doll(id, x, z, { dx: 1, dy: 0, ph: p.fin ? S.t * 9 : p.x * .9, pose: p.fin ? 'cheer' : 'run', sub: p.fin ? p.fin + ' место' : '' });
    });
    S.box('fin', 93, .1, 50, 2, .4, half * 2, '#ffffff');
    S.cyl('fp1', 93, 0, 50 - half - 1, .6, 16, '#444444'); S.cyl('fp2', 93, 0, 50 + half + 1, .6, 16, '#444444');
    const c = st.ph === 'go' ? '#35c46a' : st.ph === 'warn' ? '#ffc93c' : '#ff4d4d';
    S.cyl('pole', 50, 0, 50 - half - 5, .8, 20, '#555555'); S.ball('lamp', 50, 23, 50 - half - 5, 4, c);
    S.banner(st.ph === 'go' ? 'БЕГИ' : st.ph === 'warn' ? 'ВНИМАНИЕ' : 'СТОП', c);
    on(S, { bad(x, y, id) { S.fling(id, -32, 26, 0, .6); }, good(x, y, id) { const k = st.ids.indexOf(id); S.burst(93, 8, laneZ(k, n, w), '#ffd84a', 20, 24); } });
    S.cam({ pitch: 44, fit: [[0, 0, 50 - half], [100, 0, 50 - half], [0, 0, 50 + half + 4], [100, 0, 50 + half + 4], [50, 26, 50 - half - 5]] });
  };

  /* ───────── Перетягивание каната ───────── */
  sc.tug = (S, st) => {
    const cx = 50 + st.x, won = st.win >= 0;
    S.sky('#bfe6ff'); S.ground('#7ec850', 0);
    S.box('mud', 50, 0, 50, 14, .3, 22, '#7a5a3a');
    S.box('l0', 30, 0, 50, .8, .5, 26, '#ffffff'); S.box('l1', 70, 0, 50, .8, .5, 26, '#ffffff');
    S.rope('rope', cx - 47, 7.6, 50, cx + 47, 7.6, 50, .55, '#8a6a3b');
    S.box('flag', cx, 3.8, 50, .8, 3.6, 2.6, '#ff4d4d');
    for (const id of st.ids) {
      const p = st.p[id], s = p.tm ? 1 : -1, x = cx + s * (9 + p.k * 8), lost = won && st.win !== p.tm;
      S.doll(id, x, 50 + (p.k % 2 ? 2.5 : -2.5), { dx: -s, dy: 0, pose: won && !lost ? 'cheer' : 'pull', limp: lost, ph: S.t * 11 + p.k * 2 });
    }
    if (st.gh) { S.ball('gh', cx + 12, 8, 50, 8, '#9aa3b5', { sy: 1.1 }); S.ball('ghh', cx + 12, 18, 50, 4, '#b4bccb'); S.label('Силач', cx + 12, 25, 50, { size: 13 }); }
    const me = st.p[S.me];
    S.banner(st.win === 0 ? 'Победа левых' : st.win === 1 ? 'Победа правых' : 'ЖМИ!', '#ffd84a', me ? (me.tm ? 'Твоя команда справа' : 'Твоя команда слева') : '');
    on(S, { good() { for (const id of st.ids) if (st.p[id].tm !== st.win) S.fling(id, (st.win ? 1 : -1) * 40, 22, 0, 9); } });
    S.cam({ y: 6, pitch: 26, fit: [[4, 0, 40], [96, 0, 40], [4, 0, 62], [96, 0, 62], [4, 20, 50], [96, 20, 50]] });
  };

  /* ───────── Ковбойская дуэль ───────── */
  sc.duel = (S, st) => {
    const n = st.ids.length;
    S.sky('#f6d28c'); S.ground('#e2a85a', 0);
    S.ball('sun', 84, 46, -40, 9, '#fff1b8');
    [[8, 30], [93, 24], [60, 14]].forEach((q, k) => {
      S.cyl('ca' + k, q[0], 0, q[1], 1.8, 13, '#3f8f4a'); S.cyl('cb' + k, q[0] + 3, 6, q[1], 1.1, 5, '#3f8f4a'); S.box('cc' + k, q[0] + 1.5, 6, q[1], 3, 1.6, 1.6, '#3f8f4a');
    });
    st.ids.forEach((id, k) => {
      const p = st.p[id], x = 100 * (k + .5) / n, z = n > 5 && k % 2 ? 64 : 56;
      S.doll(id, x, z, { dx: 0, dy: 1, acc: 'hat', limp: !!p.mf, pose: p.r >= 0 ? 'aim' : 'run',
        sub: p.mf ? 'рано!' : p.r >= 0 ? p.r + ' мс' : '', subCol: p.mf ? '#ff5a5a' : p.w ? '#ffd84a' : '#fff' });
    });
    if (st.ph === 'wait') S.banner(st.dc || 'ЖДИ' + '...'.slice(0, 1 + (S.t * 2 | 0) % 3), st.dc ? '#ff4d4d' : '#fff');
    else if (st.ph === 'fire') S.banner('ОГОНЬ!', '#ff4d4d');
    else S.banner(st.rd >= 3 ? 'Дуэль окончена' : 'Раунд ' + (st.rd + 1) + ' из 4', '#fff');
    on(S, {
      bad(x, y, id) { S.fling(id, 0, 30, -22, 9); },
      shot(x, y, id) { const k = st.ids.indexOf(id); S.burst(100 * (k + .5) / n, 11, 62, '#ffd84a', 8, 14); S.jolt(id, 0, 8, -26); },
    });
    S.cam({ y: 8, z: 58, pitch: 20, fit: [[0, 0, 56], [100, 0, 56], [0, 0, 68], [100, 0, 68], [0, 24, 56], [100, 24, 56]] });
  };

  /* ───────── Наседки ───────── */
  sc.hen = (S, st) => {
    S.sky('#bfe6ff'); S.ground('#93cc5c', 0);
    S.box('yard', 50, -.4, 50, 100, .5, 100, '#a5d86a');
    for (let k = 0; k < 10; k++) { S.box('fa' + k, 5 + k * 10, 0, -1.5, 1.6, 9, 1.2, '#b98b55'); }
    S.box('rail', 50, 5.5, -1.5, 100, 1.2, .8, '#a67a48');
    const blink = st.mv < 1.5 && (S.t * 8 | 0) % 2;
    st.n.forEach((q, k) => {
      S.cyl('n' + k, q.x, 0, q.y, 6.6, 1.6, blink ? '#d9b27a' : '#8a5a2b'); S.cyl('s' + k, q.x, 1.6, q.y, 5, .3, '#e3c16f');
    });
    for (const id of st.ids) {
      const p = st.p[id], sit = st.n.some(q => q.o === id);
      S.doll(id, p.x, p.y, { dx: p.dx, dy: p.dy, acc: 'hen', pose: sit ? 'sit' : 'run', y: sit ? 1.6 : 0 });
    }
    on(S, {
      egg(x, y) { S.burst(x, 4, y, '#fff8e0', 5, 13); },
      hit(x, y) { S.joltNear(x, y, 34); S.burst(x, 6, y, '#ffffff', 8, 14); },
      dash(x, y, id) { const p = st.p[id]; if (p) S.jolt(id, p.dx * 45, 6, p.dy * 45); },
    });
    S.cam({ pitch: 60 });
  };

  /* ───────── Канаты ───────── */
  sc.rope = (S, st) => {
    const n = st.ids.length, TOP = 66, me = st.p[S.me];
    S.sky('#cfe8ff'); S.ground('#86c06a', 0);
    S.box('beam', 50, TOP, 50, 104, 3, 3, '#7a5230');
    S.cyl('pl', -2, 0, 50, 1.6, TOP, '#7a5230'); S.cyl('pr', 102, 0, 50, 1.6, TOP, '#7a5230');
    st.ids.forEach((id, k) => {
      const p = st.p[id], x = (k + .5) * 100 / n;
      S.rope('r' + k, x, 0, 50, x, TOP, 50, .45, p.pr > 0 ? '#3fae5a' : '#8a6a3b');
      S.ball('bell' + k, x, TOP - 1.5, 50, 1.8, '#ffd84a');
      if (p.c > .2) S.ball('cut' + k, x, 30, 50, .8 + p.c * .35, '#ff4d4d');
      if (me && me.sel === k) S.disc('sel', x, .15, 52, Math.min(7, 44 / n), '#ffffff', .55);
      S.doll(id, x, 52.5, { dx: 0, dy: -1, y: p.h * .52, pose: p.fin ? 'cheer' : 'climb', ph: p.fin ? S.t * 9 : p.h * .4, limp: p.s > 0,
        sub: p.fin ? p.fin + ' место' : '' });
    });
    if (me && !me.fin) S.banner(st.ids[me.sel] === S.me ? 'Лезешь вверх' : 'Пилишь чужой канат', st.ids[me.sel] === S.me ? '#fff' : '#ff8080');
    on(S, {
      cut(x, y, id) { S.fling(id, (Math.random() - .5) * 24, 14, 20, 1); const p = st.p[id]; if (p) S.burst(x, 30, 50, '#8a6a3b', 14, 16); },
      good(x) { S.burst(x, TOP, 50, '#ffd84a', 22, 22); },
    });
    S.pick('wall', 50);
    S.cam({ y: 36, pitch: 6, fit: [[-4, 0, 50], [104, 0, 50], [-4, TOP + 16, 50], [104, TOP + 16, 50]] });
  };

  /* ───────── Бег с барьерами ───────── */
  sc.hurdle = (S, st) => {
    const n = st.ids.length, w = Math.min(10, 64 / n), half = n * w / 2, L = 400;
    const lead = st.ids.slice().sort((a, b) => st.p[b].x - st.p[a].x)[0];
    const f = st.p[S.me] || st.p[lead], fx = f ? f.x : 0;
    S.sky('#bfe6ff'); S.ground('#7ec850', 0);
    S.box('track', fx + 30, 0, 50, 320, .4, half * 2 + 2, '#d9a066');
    for (let k = 1; k < n; k++) S.box('ln' + k, fx + 30, .1, 50 - half + k * w, 320, .4, .4, '#f0d3ae');
    for (let q = Math.floor((fx - 100) / 40) * 40; q < fx + 200; q += 40) S.box('mk' + ((q / 40 % 12) + 12) % 12, q, .12, 50, .8, .4, half * 2, '#c98f58');
    st.o.forEach((ob, i) => {
      if (ob < fx - 90 || ob > fx + 180) return;
      S.box('h' + i, ob, 3.6, 50, .8, .9, half * 2 + 1, '#e8413c'); S.box('hb' + i, ob, 0, 50 - half - .8, .8, 3.6, .8, '#ffffff'); S.box('hc' + i, ob, 0, 50 + half + .8, .8, 3.6, .8, '#ffffff');
    });
    if (L < fx + 200) { S.cyl('fa', L, 0, 50 - half - 2, .8, 20, '#444444'); S.cyl('fb', L, 0, 50 + half + 2, .8, 20, '#444444'); S.box('fc', L, 17, 50, 1, 3.4, half * 2 + 4, '#ffffff'); }
    st.ids.forEach((id, k) => {
      const p = st.p[id];
      S.doll(id, p.x, laneZ(k, n, w), { dx: 1, dy: 0, y: p.y * 1.5, ph: p.fin ? S.t * 9 : p.x * .45, pose: p.fin ? 'cheer' : 'run', limp: p.hit > 0,
        sub: p.fin ? p.fin + ' место' : '' });
    });
    on(S, { bad(x, y, id) { S.fling(id, 30, 16, 0, .15); } });
    S.cam({ x: fx + 22, y: 5, z: 50, pitch: 24, dist: 105 + half * 2.2 });
  };

  /* ───────── На вершину ───────── */
  sc.hill = (S, st) => {
    const L = 300, lead = st.ids.slice().sort((a, b) => st.p[a].y - st.p[b].y)[0];
    const f = st.p[S.me] || st.p[lead], fy = f ? f.y : L;
    S.sky('#a9d4ff'); S.tilt(.42); S.ground('#8d7a63', -1);
    for (let z = Math.floor((fy - 160) / 20) * 20; z < fy + 100; z += 20) {
      if (z < -20 || z > L) continue;
      const i = z / 20 | 0;
      S.box('st' + ((i % 16) + 16) % 16, 50, -.6, z + 10, 100, .6, 20, z < 40 ? (i & 1 ? '#f4f8ff' : '#e6eefb') : (i & 1 ? '#b9a58a' : '#ae997d'));
    }
    S.box('wl', -3, 0, fy - 30, 6, 5, 300, '#7d6b55'); S.box('wr', 103, 0, fy - 30, 6, 5, 300, '#7d6b55');
    S.cyl('pole', 50, 0, 3, .7, 18, '#ffffff'); S.box('flag', 54, 12, 3, 8, 5, .5, '#e8413c');
    S.box('base', 50, -.5, L + 14, 100, .6, 28, '#86c06a');
    for (const e of st.e) S.ball('rk' + e.id % 24, e.x, 3.8, e.y, 3.9, '#7d7f88', { ry: S.t * 3 + e.id });
    for (const id of st.ids) {
      const p = st.p[id];
      S.doll(id, p.x, p.y, { dx: p.dx, dy: p.dy, limp: p.s > 0, pose: p.fin ? 'cheer' : 'run', ph: p.fin ? S.t * 9 : null, sub: p.fin ? p.fin + ' место' : '' });
    }
    on(S, {
      hit(x, y, id) { if (id) S.fling(id, 0, 26, 42, .2); else S.joltNear(x, y, 30); },
      dash(x, y, id) { const p = st.p[id]; if (p) S.jolt(id, p.dx * 45, 6, p.dy * 45); },
    });
    S.cam({ x: 50, y: 0, z: fy - 26, pitch: 34, dist: 190 });
  };
})(typeof window !== 'undefined' ? window : globalThis);
