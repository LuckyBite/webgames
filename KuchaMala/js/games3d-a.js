/* Куча Мала: 3D-сцены игр из games-a.js. Каждая сцена: PG.scenes[id] = (S, st) => {...}, вызывается каждый кадр.
   S описан в js/view3d.js. Поле игры 100x100 лежит на земле: x игры = x сцены, y игры = z сцены, высота вверх. */
(function (G) {
  'use strict';
  const PG = G.PG; PG.scenes = PG.scenes || {};
  const sc = PG.scenes;
  const on = (S, map) => { for (const e of S.ev) { const f = map[e[1]]; if (f) f(e[2], e[3], e[4]); } };

  /* ───────── Сумо на льдине ───────── */
  sc.sumo = (S, st) => {
    S.sky('#4b9ad6'); S.ground('#2a6fb0', -2.5);
    S.cyl('ice', 50, -5, 50, st.R + 1.5, 5, '#bfe6fb');
    S.cyl('top', 50, -.02, 50, st.R, .06, '#f2fbff');
    for (let k = 0; k < 8; k++) {   // обломки льдины плавают вокруг
      const a = k / 8 * Math.PI * 2 + S.t * .05, r = 58 + (k % 3) * 9;
      S.box('floe' + k, 50 + Math.cos(a) * r, -2.9 + Math.sin(S.t + k) * .15, 50 + Math.sin(a) * r, 5 + k % 3, 1, 4, '#e6f6ff', { ry: k });
    }
    for (const id of st.ids) {
      const p = st.p[id];
      if (p.out) S.doll(id, p.x, p.y, { limp: 1, floor: -18, label: false, free: 1, noShadow: 1 });
      else S.doll(id, p.x, p.y, { dx: p.dx, dy: p.dy });
    }
    on(S, {
      hit(x, y) { S.joltNear(x, y, 30); S.burst(x, 4, y, '#ffffff', 6, 12); },
      dash(x, y, id) { const p = st.p[id]; if (p) S.jolt(id, p.dx * 45, 6, p.dy * 45); },
      splash(x, y, id) {
        const dx = x - 50, dz = y - 50, l = Math.hypot(dx, dz) || 1;
        S.fling(id, dx / l * 30, 40, dz / l * 30, 99); S.burst(x, -2, y, '#d8f1ff', 20, 26);
      },
    });
    S.cam({ pitch: 60 });
  };

  const tree = (S, k, x, z, h) => { S.cyl('tr' + k, x, 0, z, 1.3, h, '#7a5230'); S.ball('tc' + k, x, h + 4, z, 6.5, '#3f9a4a', { sy: .9 }); };

  /* ───────── Покрась поле ───────── */
  sc.paint = (S, st) => {
    S.sky('#bfe0ff'); S.ground('#8e9bb3', -1.6);
    S.box('base', 50, -1.6, 50, 104, .5, 104, '#5d6880');
    const cols = st.g.map(v => v ? S.P(v).col : 0);
    S.tiles('g', 16, cols, { h: 1.2, base: '#f1ece0' });
    if (st.bk) {
      const b = st.bk, y = 1 + Math.abs(Math.sin(S.t * 4)) * 1.5;
      S.cyl('bk', b.x, y, b.y, 2.8, 4, '#ffffff'); S.cyl('bk2', b.x, y + 3.6, b.y, 2.4, .6, '#ffb300');
    }
    for (const id of st.ids) { const p = st.p[id]; S.doll(id, p.x, p.y, { dx: p.dx, dy: p.dy }); }
    on(S, { pick(x, y, id) { S.burst(x, 3, y, S.P(id).col, 26, 26); } });
    S.cam({ pitch: 62 });
  };

  /* ───────── Змейки ───────── */
  sc.snake = (S, st) => {
    const C = 100 / 28;
    S.sky('#14201b'); S.ground('#101915', -2);
    S.box('board', 50, -1, 50, 100, 1, 100, '#1f2f29');
    S.box('w1', 50, 0, -1, 104, 3, 2, '#3c5a4d'); S.box('w2', 50, 0, 101, 104, 3, 2, '#3c5a4d');
    S.box('w3', -1, 0, 50, 2, 3, 104, '#3c5a4d'); S.box('w4', 101, 0, 50, 2, 3, 104, '#3c5a4d');
    const body = [], food = [];
    for (const f of st.f) food.push([(f[0] + .5) * C, 1.8 + Math.sin(S.t * 5 + f[0]) * .4, (f[1] + .5) * C, 1.35, '#ff5a4f']);
    for (const id of st.ids) {
      const p = st.p[id]; if (p.out || !p.b.length) continue; const P = S.P(id);
      for (let k = p.b.length - 1; k > 0; k--) body.push([(p.b[k][0] + .5) * C, 1.5, (p.b[k][1] + .5) * C, C * .46, P.col]);
      const hx = (p.b[0][0] + .5) * C, hz = (p.b[0][1] + .5) * C, d = p.d;
      S.ball('h' + id, hx, 2.4, hz, C * .78, P.col);
      for (const s of [-1, 1]) {
        const ex = hx + d[0] * 1.6 - d[1] * 1.2 * s, ez = hz + d[1] * 1.6 + d[0] * 1.2 * s;
        S.ball('e' + id + s, ex, 3.6, ez, .85, '#ffffff'); S.ball('u' + id + s, ex + d[0] * .5, 3.7, ez + d[1] * .5, .42, '#1b1b22');
      }
      if (id === S.me) S.disc('me', hx, .1, hz, 4.4, '#ffffff', .35);
      S.label(P.name, hx, 7, hz, { col: id === S.me ? '#fff' : '#e3e8f8', size: 12 });
    }
    S.dots('body', body, 'box'); S.dots('food', food, 'ball');
    on(S, { out(x, y, id) { S.burst(x, 2, y, S.P(id).col, 24, 22); }, pick(x, y) { S.burst(x, 2, y, '#ffd84a', 6, 10); } });
    S.cam({ pitch: 66 });
  };

  /* ───────── Горячая бомба ───────── */
  const BOMB_FLOOR = []; for (let k = 0; k < 64; k++) BOMB_FLOOR.push(((k % 8) + (k / 8 | 0)) % 2 ? '#5a5285' : '#6b6299');
  sc.bomb = (S, st) => {
    S.sky('#2b2640'); S.ground('#221d33', -2);
    S.tiles('f', 8, BOMB_FLOOR, { h: 1.5, gap: 1 });
    for (const id of st.ids) {
      const p = st.p[id];
      if (p.out) S.doll(id, p.x, p.y, { limp: 1, free: 1, label: false });
      else S.doll(id, p.x, p.y, { dx: p.dx, dy: p.dy, sub: id === st.hd ? 'бомба!' : '', subCol: '#ff6b6b' });
    }
    const b = st.hd && st.p[st.hd];
    if (b) {
      const r = 3 * (1 + .14 * Math.sin(S.t * (7 + Math.max(0, 12 - st.f) * 1.6)));
      S.ball('bomb', b.x, 19.5, b.y, r * 1.15, '#0f0f14'); S.disc('bglow', b.x, .9, b.y, 7 + r, '#ff4d4d', .28);
      S.cyl('fuse', b.x, 19.5 + r * .8, b.y, .35, 1.6, '#8a6a3b');
      S.ball('spark', b.x, 21.6 + r * .8, b.y, .7 + Math.random() * .6, Math.random() < .5 ? '#ffd84a' : '#ff7a2f');
    }
    on(S, {
      boom(x, y, id) { S.fling(id, (Math.random() - .5) * 50, 95, (Math.random() - .5) * 50, 99); S.burst(x, 6, y, '#ff7a2f', 40, 42); S.burst(x, 6, y, '#ffd84a', 20, 30); S.joltNear(x, y, 45); },
      pass(x, y, id) { S.jolt(id, 0, 22, 0); },
    });
    S.cam({ pitch: 60 });
  };

  /* ───────── Фруктовый сад ───────── */
  const FRUIT = ['#e8413c', '#ffd23f', '#ffb300', '#6b5b2a'];
  sc.fruit = (S, st) => {
    S.sky('#bfe6ff'); S.ground('#7cc45a', 0);
    S.box('lawn', 50, -.4, 50, 100, .5, 100, '#8fd16a');
    [[-9, 12], [-10, 55], [-8, 90], [110, 20], [109, 62], [111, 95], [25, -9], [70, -10]].forEach((q, k) => tree(S, k, q[0], q[1], 9 + k % 3 * 2));
    for (const e of st.e) {
      const y = 3 + Math.sin(S.t * 4 + e.id) * .7;
      if (e.k === 2) S.disc('gl' + e.id, e.x, .15, e.y, 5 + Math.sin(S.t * 8) * .6, '#fff3a0', .55);
      S.ball('f' + e.id, e.x, e.k === 3 ? 2 : y, e.y, e.k === 2 ? 3.2 : 2.7, FRUIT[e.k], e.k === 3 ? { sy: .6 } : e.k === 1 ? { sx: .7, sz: .7, sy: 1.3 } : null);
      if (e.k !== 3) S.cyl('s' + e.id, e.x, y + 2.4, e.y, .3, 1.2, '#2e8b3a');
    }
    for (const id of st.ids) { const p = st.p[id]; S.doll(id, p.x, p.y, { dx: p.dx, dy: p.dy }); }
    on(S, {
      pick(x, y) { S.burst(x, 4, y, '#ffd84a', 10, 16); },
      bad(x, y, id) { S.burst(x, 4, y, '#6b5b2a', 12, 16); S.fling(id, 0, 30, 0, .5); },
    });
    S.cam({ pitch: 60 });
  };

  /* ───────── Помой пол ───────── */
  sc.mop = (S, st) => {
    const C = 100 / 14;
    S.sky('#d9ecff'); S.ground('#9aa7bd', -1.6);
    S.tiles('f', 14, [], { h: 1.2, base: '#ece7db', gap: .97 });
    S.box('wall', 50, 0, -2, 104, 14, 2, '#c9d6ea');
    const dirt = [];
    for (let k = 0; k < st.g.length; k++) if (st.g[k]) dirt.push([(k % 14 + .5) * C + (k * 13 % 5 - 2) * .3, .25, ((k / 14 | 0) + .5) * C + (k * 7 % 5 - 2) * .3, C * .44, '#6e4e30']);
    S.dots('dirt', dirt, 'flat');
    const pg = st.pig, l = Math.hypot(pg.vx, pg.vy) || 1, fx = pg.vx / l, fz = pg.vy / l, hop = Math.abs(Math.sin(S.t * 11)) * .9;
    S.disc('pgs', pg.x, .2, pg.y, 4, '#000000', .2);
    S.ball('pig', pg.x, 3.6 + hop, pg.y, 4, '#ff9fb5', { sy: .9 });
    S.ball('snout', pg.x + fx * 3.6, 3.4 + hop, pg.y + fz * 3.6, 1.7, '#ff7f9c');
    for (const s of [-1, 1]) {
      S.ball('pe' + s, pg.x + fx * 2.6 - fz * 1.6 * s, 5.4 + hop, pg.y + fz * 2.6 + fx * 1.6 * s, .6, '#222222');
      S.ball('pr' + s, pg.x + fx * .6 - fz * 2.4 * s, 6.8 + hop, pg.y + fz * .6 + fx * 2.4 * s, 1.2, '#ff7f9c', { sy: 1.3 });
    }
    for (const id of st.ids) { const p = st.p[id]; S.doll(id, p.x, p.y, { dx: p.dx, dy: p.dy, limp: p.s > 0 }); }
    on(S, { bad(x, y, id) { S.fling(id, (Math.random() - .5) * 30, 38, (Math.random() - .5) * 30, .3); S.burst(x, 3, y, '#6e4e30', 12, 18); } });
    S.cam({ pitch: 62 });
  };
})(typeof window !== 'undefined' ? window : globalThis);
