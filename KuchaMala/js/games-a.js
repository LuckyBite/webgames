/* Куча Мала: мини-игры на движение. У каждой игры:
   init(ids) -> состояние; step(st, inp, dt) считает ведущий; bot(st, id) -> ввод бота;
   draw(g, st, U) рисует поле 100x100; fin(st) довыставляет очки. Очки живут в st.sc[id]. */
(function (G) {
  'use strict';
  const PG = G.PG, h = PG.h, { clamp, dist, rand, pick, ev, walk, phys, bump, toward, out, alive } = h;
  const TAU = Math.PI * 2;

  /* ───────── Сумо на льдине ───────── */
  PG.games.push({
    id: 'sumo', name: 'Сумо на льдине', hint: 'Вытолкни остальных в воду. Льдина тает, рывок помогает толкаться.', btn: 'Рывок', time: 50, hs: 1,
    init(ids) {
      const st = { p: {}, R: 44 };
      h.ring(ids.length, ids.length > 1 ? 26 : 0).forEach((q, k) => st.p[ids[k]] = { x: q.x, y: q.y, vx: 0, vy: 0, dx: 0, dy: 1, cd: 0 });
      return st;
    },
    step(st, inp, dt) {
      st.R = Math.max(13, st.R - .64 * dt);
      const live = [];
      for (const id of st.ids) {
        const p = st.p[id]; if (p.out) continue; const i = inp[id];
        p.cd = Math.max(0, p.cd - dt);
        phys(p, i, 75, 1.6, dt);
        if (i.a && p.cd <= 0 && (i.x || i.y)) { p.vx += i.x * 45; p.vy += i.y * 45; p.cd = 1.4; ev(st, 'dash', p.x, p.y, id); }
        live.push(p);
      }
      bump(live, 4, 1.15, st);
      for (const id of st.ids) {
        const p = st.p[id];
        if (!p.out && dist(p.x, p.y, 50, 50) > st.R + 1.5) { out(st, id); ev(st, 'splash', p.x, p.y, id); }
      }
      if (alive(st).length <= (st.ids.length > 1 ? 1 : 0)) st.over = 1;
    },
    fin(st) { alive(st).forEach(id => st.sc[id] = 100); },
    bot(st, id) {
      const me = st.p[id]; if (me.out) return {};
      let t = null, bd = 1e9;
      for (const o of alive(st)) if (o !== id) { const d = dist(me.x, me.y, st.p[o].x, st.p[o].y); if (d < bd) { bd = d; t = st.p[o]; } }
      const dc = dist(me.x, me.y, 50, 50);
      const v = t && dc < st.R * .62 ? toward(me, t.x, t.y) : toward(me, 50, 50);
      return { x: v.x, y: v.y, a: !!t && bd < 12 && dc < st.R * .55 && Math.random() < .2 };
    },
    draw(g, st, U) {
      g.fillStyle = '#2a6fb0'; g.fillRect(0, 0, 100, 100);
      g.strokeStyle = 'rgba(255,255,255,.14)'; g.lineWidth = .6;
      for (let k = 0; k < 7; k++) { g.beginPath(); g.arc(12 + k * 14, 10 + (k * 37 % 80) + Math.sin(U.t + k) * 1.5, 4, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); }
      U.circ(50, 50, st.R + 1.2, '#a9d8f5'); U.circ(50, 50, st.R, '#e6f6ff');
      for (const id of st.ids) { const p = st.p[id]; if (!p.out) U.blob(p.x, p.y, 4, id, p); }
    },
  });

  /* ───────── Покрась поле ───────── */
  const PN = 16, PC = 100 / PN; let pMem = {};
  PG.games.push({
    id: 'paint', name: 'Покрась поле', hint: 'Крась клетки своим цветом. Чужие можно перекрашивать, ведро красит сразу много.', time: 35,
    init(ids) {
      pMem = {};
      const st = { p: {}, g: new Array(PN * PN).fill(0), bk: null, bt: 4 };
      h.ring(ids.length, 34).forEach((q, k) => st.p[ids[k]] = { x: q.x, y: q.y, dx: 0, dy: 1 });
      return st;
    },
    step(st, inp, dt) {
      for (const id of st.ids) {
        const p = st.p[id]; walk(p, inp[id], 40, dt);
        st.g[clamp(p.y / PC | 0, 0, PN - 1) * PN + clamp(p.x / PC | 0, 0, PN - 1)] = id;
        if (st.bk && dist(p.x, p.y, st.bk.x, st.bk.y) < 6) {
          const cx = st.bk.x / PC | 0, cy = st.bk.y / PC | 0;
          for (let y = cy - 2; y <= cy + 2; y++) for (let x = cx - 2; x <= cx + 2; x++)
            if (x >= 0 && y >= 0 && x < PN && y < PN && Math.abs(x - cx) + Math.abs(y - cy) < 4) st.g[y * PN + x] = id;
          ev(st, 'pick', st.bk.x, st.bk.y, id); st.bk = null; st.bt = 6;
        }
      }
      st.bt -= dt;
      if (!st.bk && st.bt <= 0) st.bk = { x: rand(10, 90), y: rand(10, 90) };
      for (const id of st.ids) st.sc[id] = 0;
      for (const v of st.g) if (v) st.sc[v]++;
    },
    bot(st, id) {
      const me = st.p[id], m = pMem[id] || (pMem[id] = { t: 0, x: 50, y: 50 });
      m.t -= PG.DT;
      if (st.bk && dist(me.x, me.y, st.bk.x, st.bk.y) < 30) { m.x = st.bk.x; m.y = st.bk.y; }
      else if (m.t <= 0 || dist(me.x, me.y, m.x, m.y) < 3) {
        let best = 1e9;
        for (let k = 0; k < 8; k++) {
          const c = Math.random() * PN * PN | 0; if (st.g[c] === id) continue;
          const x = (c % PN + .5) * PC, y = ((c / PN | 0) + .5) * PC, d = dist(me.x, me.y, x, y);
          if (d < best) { best = d; m.x = x; m.y = y; }
        }
        m.t = 1.2;
      }
      return toward(me, m.x, m.y);
    },
    draw(g, st, U) {
      g.fillStyle = '#f1ece0'; g.fillRect(0, 0, 100, 100);
      for (let k = 0; k < st.g.length; k++) if (st.g[k]) { g.fillStyle = U.P(st.g[k]).col; g.fillRect(k % PN * PC, (k / PN | 0) * PC, PC + .06, PC + .06); }
      g.strokeStyle = 'rgba(0,0,0,.07)'; g.lineWidth = .2; g.beginPath();
      for (let k = 1; k < PN; k++) { g.moveTo(k * PC, 0); g.lineTo(k * PC, 100); g.moveTo(0, k * PC); g.lineTo(100, k * PC); }
      g.stroke();
      if (st.bk) { U.circ(st.bk.x, st.bk.y, 3.4 + Math.sin(U.t * 6) * .4, '#fff', '#222', .6); U.txt('★', st.bk.x, st.bk.y + .2, 4, '#ffb300'); }
      for (const id of st.ids) { const p = st.p[id]; U.blob(p.x, p.y, 3.6, id, p); }
    },
  });

  /* ───────── Змейки ───────── */
  const SN = 28, SC = 100 / SN;
  const occ = st => { const s = new Set(); for (const id of st.ids) if (!st.p[id].out) for (const c of st.p[id].b) s.add(c[1] * SN + c[0]); return s; };
  PG.games.push({
    id: 'snake', name: 'Змейки', hint: 'Ешь яблоки и не врезайся. Стены и чужие хвосты смертельны.', time: 60, hs: 1,
    init(ids) {
      const st = { p: {}, f: [], acc: 0 };
      ids.forEach((id, k) => {
        const a = k / ids.length * TAU, hx = Math.round(SN / 2 + Math.cos(a) * 9), hy = Math.round(SN / 2 + Math.sin(a) * 9);
        // едем по касательной к кругу, чтобы на старте никто не столкнулся лбами
        const d = Math.abs(Math.sin(a)) >= Math.abs(Math.cos(a)) ? [Math.sin(a) > 0 ? -1 : 1, 0] : [0, Math.cos(a) > 0 ? 1 : -1];
        st.p[id] = { b: [[hx, hy], [hx - d[0], hy - d[1]], [hx - 2 * d[0], hy - 2 * d[1]]], d, nd: null };
      });
      return st;
    },
    step(st, inp, dt) {
      for (const id of st.ids) {
        const p = st.p[id]; if (p.out) continue; const i = inp[id]; let w = null;
        if (Math.abs(i.x) > Math.abs(i.y)) { if (Math.abs(i.x) > .3) w = [Math.sign(i.x), 0]; } else if (Math.abs(i.y) > .3) w = [0, Math.sign(i.y)];
        if (w && !(w[0] === -p.d[0] && w[1] === -p.d[1])) p.nd = w;
      }
      st.acc += dt;
      while (st.acc >= .11) {
        st.acc -= .11;
        const o = occ(st), heads = {}, cnt = {};
        for (const id of alive(st)) {
          const p = st.p[id]; if (p.nd) { p.d = p.nd; p.nd = null; }
          const nx = p.b[0][0] + p.d[0], ny = p.b[0][1] + p.d[1];
          heads[id] = [nx, ny]; cnt[ny * SN + nx] = (cnt[ny * SN + nx] || 0) + 1;
        }
        for (const id in heads) {
          const p = st.p[id], [nx, ny] = heads[id], key = ny * SN + nx;
          if (nx < 0 || ny < 0 || nx >= SN || ny >= SN || o.has(key) || cnt[key] > 1) {
            p.b.forEach((c, k) => { if (k % 2 === 0 && st.f.length < 40) st.f.push(c); });
            ev(st, 'out', p.b[0][0] * SC, p.b[0][1] * SC, +id); p.b = []; out(st, +id); continue;
          }
          p.b.unshift([nx, ny]);
          const fi = st.f.findIndex(c => c[0] === nx && c[1] === ny);
          if (fi >= 0) { st.f.splice(fi, 1); ev(st, 'pick', nx * SC, ny * SC, +id); } else p.b.pop();
        }
        let guard = 0;
        while (st.f.length < 5 && guard++ < 30) {
          const x = Math.random() * SN | 0, y = Math.random() * SN | 0;
          if (!o.has(y * SN + x) && !st.f.some(c => c[0] === x && c[1] === y)) st.f.push([x, y]);
        }
      }
      if (alive(st).length <= (st.ids.length > 1 ? 1 : 0)) st.over = 1;
    },
    fin(st) { alive(st).forEach(id => st.sc[id] = 100 + st.p[id].b.length); },
    bot(st, id) {
      const p = st.p[id]; if (p.out || !p.b.length) return {};
      const o = occ(st), hd = p.b[0], d = p.d;
      let best = null, bs = 1e9;
      for (const c of [d, [-d[1], d[0]], [d[1], -d[0]]]) {
        const x = hd[0] + c[0], y = hd[1] + c[1];
        if (x < 0 || y < 0 || x >= SN || y >= SN || o.has(y * SN + x)) continue;
        // не лезть в клетку, из которой дальше хода нет
        let free = 0;
        for (const e of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + e[0], yy = y + e[1]; if (xx >= 0 && yy >= 0 && xx < SN && yy < SN && !o.has(yy * SN + xx)) free++; }
        let s = free ? 0 : 500;
        let fd = 60; for (const f of st.f) fd = Math.min(fd, Math.abs(f[0] - x) + Math.abs(f[1] - y));
        s += fd + (c === d ? -.3 : 0);
        if (s < bs) { bs = s; best = c; }
      }
      return best ? { x: best[0], y: best[1] } : {};
    },
    draw(g, st, U) {
      g.fillStyle = '#1f2f29'; g.fillRect(0, 0, 100, 100);
      g.fillStyle = 'rgba(255,255,255,.035)';
      for (let y = 0; y < SN; y++) for (let x = y % 2; x < SN; x += 2) g.fillRect(x * SC, y * SC, SC, SC);
      for (const f of st.f) U.circ((f[0] + .5) * SC, (f[1] + .5) * SC, SC * .38, '#ff5a4f', '#8f1f1a', .3);
      for (const id of st.ids) {
        const p = st.p[id]; if (p.out || !p.b.length) continue; const P = U.P(id);
        g.fillStyle = P.col;
        for (let k = p.b.length - 1; k > 0; k--) g.fillRect(p.b[k][0] * SC + .25, p.b[k][1] * SC + .25, SC - .5, SC - .5);
        const hx = (p.b[0][0] + .5) * SC, hy = (p.b[0][1] + .5) * SC;
        U.circ(hx, hy, SC * .62, P.col, id === U.me ? '#fff' : P.dark, .5);
        U.circ(hx + p.d[0] * .8 - p.d[1] * .9, hy + p.d[1] * .8 + p.d[0] * .9, .6, '#fff');
        U.circ(hx + p.d[0] * .8 + p.d[1] * .9, hy + p.d[1] * .8 - p.d[0] * .9, .6, '#fff');
        U.txt(P.name, hx, hy - 4.2, 2.4);
      }
    },
  });

  /* ───────── Горячая бомба ───────── */
  PG.games.push({
    id: 'bomb', name: 'Горячая бомба', hint: 'Бомба передаётся касанием. У кого рванёт, тот выбыл.', time: 75, hs: 1,
    init(ids) {
      const st = { p: {}, hd: pick(ids), f: rand(8, 13), pc: 1, w: 0 };
      h.ring(ids.length, 30).forEach((q, k) => st.p[ids[k]] = { x: q.x, y: q.y, dx: 0, dy: 1 });
      return st;
    },
    step(st, inp, dt) {
      for (const id of st.ids) { const p = st.p[id]; if (!p.out) walk(p, inp[id], id === st.hd ? 45 : 38, dt); }
      if (st.w > 0) {
        st.w -= dt;
        if (st.w <= 0) { st.hd = pick(alive(st)); st.f = rand(5, 9); st.pc = .8; }
        return;
      }
      st.pc -= dt; st.f -= dt;
      const hp = st.p[st.hd];
      if (st.pc <= 0) for (const o of alive(st)) {
        if (o !== st.hd && dist(hp.x, hp.y, st.p[o].x, st.p[o].y) < 7.5) { st.hd = o; st.pc = .7; ev(st, 'pass', st.p[o].x, st.p[o].y, o); break; }
      }
      if (st.f <= 0) {
        const b = st.p[st.hd]; ev(st, 'boom', b.x, b.y, st.hd); out(st, st.hd); st.hd = 0; st.w = 1.6;
        if (alive(st).length <= 1) st.over = 1;
      }
    },
    fin(st) { alive(st).forEach(id => st.sc[id] = 100); },
    bot(st, id) {
      const me = st.p[id]; if (me.out || !st.hd) return {};
      if (id === st.hd) {
        let t = null, bd = 1e9;
        for (const o of alive(st)) if (o !== id) { const d = dist(me.x, me.y, st.p[o].x, st.p[o].y); if (d < bd) { bd = d; t = st.p[o]; } }
        return t ? toward(me, t.x, t.y) : {};
      }
      const b = st.p[st.hd], away = toward(b, me.x, me.y), c = toward(me, 50, 50), k = dist(me.x, me.y, 50, 50) / 45;
      return { x: away.x + c.x * k * 1.3, y: away.y + c.y * k * 1.3 };
    },
    draw(g, st, U) {
      g.fillStyle = '#3b3550'; g.fillRect(0, 0, 100, 100);
      g.fillStyle = 'rgba(255,255,255,.04)';
      for (let y = 0; y < 8; y++) for (let x = y % 2; x < 8; x += 2) g.fillRect(x * 12.5, y * 12.5, 12.5, 12.5);
      for (const id of st.ids) { const p = st.p[id]; if (!p.out) U.blob(p.x, p.y, 3.8, id, p); }
      const b = st.hd && st.p[st.hd];
      if (b) {
        const r = 2.8 * (1 + .14 * Math.sin(U.t * (7 + Math.max(0, 12 - st.f) * 1.6)));
        U.circ(b.x + 3.4, b.y - 3.4, r, '#18181d', '#000', .3);
        U.circ(b.x + 5.2, b.y - 5.6, .9 + Math.random() * .6, Math.random() < .5 ? '#ffd84a' : '#ff7a2f');
      }
    },
  });

  /* ───────── Фруктовый сад ───────── */
  const FV = [1, 2, 5, -2], FC = ['#e8413c', '#ffd23f', '#ffb300', '#6b5b2a'];
  PG.games.push({
    id: 'fruit', name: 'Фруктовый сад', hint: 'Собирай фрукты. Золотая груша даёт 5 очков, гнилушка отнимает 2.', time: 35,
    init(ids) {
      const st = { p: {}, e: [], sp: 0, n: 0 };
      h.ring(ids.length, 28).forEach((q, k) => st.p[ids[k]] = { x: q.x, y: q.y, dx: 0, dy: 1 });
      return st;
    },
    step(st, inp, dt) {
      st.sp -= dt;
      if (st.e.length < 9 && st.sp <= 0) {
        const r = Math.random();
        st.e.push({ id: ++st.n, x: rand(6, 94), y: rand(6, 94), k: r < .55 ? 0 : r < .8 ? 1 : r < .88 ? 2 : 3, l: 7 }); st.sp = .35;
      }
      for (const id of st.ids) {
        const p = st.p[id]; walk(p, inp[id], 42, dt);
        for (let k = st.e.length - 1; k >= 0; k--) {
          const e = st.e[k];
          if (dist(p.x, p.y, e.x, e.y) < 5.6) {
            st.sc[id] = Math.max(0, st.sc[id] + FV[e.k]); ev(st, e.k === 3 ? 'bad' : 'pick', e.x, e.y, id); st.e.splice(k, 1);
          }
        }
      }
      for (let k = st.e.length - 1; k >= 0; k--) { const e = st.e[k]; if (e.k >= 2 && (e.l -= dt) <= 0) st.e.splice(k, 1); }
    },
    bot(st, id) {
      const me = st.p[id]; let t = null, bs = 1e9;
      for (const e of st.e) if (e.k !== 3) { const s = dist(me.x, me.y, e.x, e.y) / FV[e.k]; if (s < bs) { bs = s; t = e; } }
      return t ? toward(me, t.x, t.y) : {};
    },
    draw(g, st, U) {
      g.fillStyle = '#8fd16a'; g.fillRect(0, 0, 100, 100);
      g.fillStyle = 'rgba(40,110,40,.16)';
      for (let k = 0; k < 14; k++) { g.beginPath(); g.ellipse((k * 37) % 100, (k * 61) % 100, 7, 4, k, 0, TAU); g.fill(); }
      for (const e of st.e) {
        if (e.k === 2) U.circ(e.x, e.y, 4 + Math.sin(U.t * 8) * .6, 'rgba(255,230,120,.45)');
        U.circ(e.x, e.y, 2.6, FC[e.k], 'rgba(0,0,0,.35)', .4);
        if (e.k === 3) U.txt('×', e.x, e.y, 3.4, '#c8f08a'); else { g.fillStyle = '#2e8b3a'; g.fillRect(e.x - .3, e.y - 3.8, .6, 1.4); }
      }
      for (const id of st.ids) { const p = st.p[id]; U.blob(p.x, p.y, 3.8, id, p); }
    },
  });

  /* ───────── Помой пол ───────── */
  const MN = 14, MC = 100 / MN;
  PG.games.push({
    id: 'mop', name: 'Помой пол', hint: 'Оттирай грязь. Поросёнок пачкает заново, а наступишь на него, поскользнёшься.', time: 40,
    init(ids) {
      const st = { p: {}, g: [], pig: { x: 50, y: 50, vx: 22, vy: 17, t: 2 } };
      for (let k = 0; k < MN * MN; k++) st.g.push(Math.random() < .8 ? 1 : 0);
      h.ring(ids.length, 36).forEach((q, k) => st.p[ids[k]] = { x: q.x, y: q.y, dx: 0, dy: 1, s: 0, im: 0 });
      return st;
    },
    step(st, inp, dt) {
      const pg = st.pig;
      pg.t -= dt;
      if (pg.t <= 0) { const a = rand(0, TAU); pg.vx = Math.cos(a) * 28; pg.vy = Math.sin(a) * 28; pg.t = rand(1.2, 2.6); }
      pg.x += pg.vx * dt; pg.y += pg.vy * dt;
      if (pg.x < 5 || pg.x > 95) { pg.vx *= -1; pg.x = clamp(pg.x, 5, 95); }
      if (pg.y < 5 || pg.y > 95) { pg.vy *= -1; pg.y = clamp(pg.y, 5, 95); }
      st.g[clamp(pg.y / MC | 0, 0, MN - 1) * MN + clamp(pg.x / MC | 0, 0, MN - 1)] = 1;
      for (const id of st.ids) {
        const p = st.p[id]; p.s = Math.max(0, p.s - dt); p.im = Math.max(0, p.im - dt);
        if (p.s <= 0) walk(p, inp[id], 40, dt);
        const cx = p.x / MC | 0, cy = p.y / MC | 0;
        for (let y = cy - 1; y <= cy + 1; y++) for (let x = cx - 1; x <= cx + 1; x++) {
          if (x < 0 || y < 0 || x >= MN || y >= MN || !st.g[y * MN + x]) continue;
          if (dist(p.x, p.y, (x + .5) * MC, (y + .5) * MC) < 6.2) { st.g[y * MN + x] = 0; st.sc[id]++; }
        }
        if (p.im <= 0 && dist(p.x, p.y, pg.x, pg.y) < 7.5) { p.s = 1.2; p.im = 2.6; ev(st, 'bad', p.x, p.y, id); }
      }
      // чем больше народу, тем быстрее пол пачкается сам, иначе раунд кончается за секунды
      if (Math.random() < st.ids.length * 1.3 * dt) st.g[Math.random() * MN * MN | 0] = 1;
      if (!st.g.some(v => v)) st.over = 1;
    },
    bot(st, id) {
      const me = st.p[id]; let bx = 50, by = 50, bd = 1e9;
      for (let k = 0; k < st.g.length; k++) if (st.g[k]) {
        const x = (k % MN + .5) * MC, y = ((k / MN | 0) + .5) * MC, d = dist(me.x, me.y, x, y) + (id * 7 + k) % 5;
        if (d < bd) { bd = d; bx = x; by = y; }
      }
      return toward(me, bx, by);
    },
    draw(g, st, U) {
      g.fillStyle = '#e9e4d8'; g.fillRect(0, 0, 100, 100);
      g.strokeStyle = 'rgba(0,0,0,.08)'; g.lineWidth = .25; g.beginPath();
      for (let k = 1; k < MN; k++) { g.moveTo(k * MC, 0); g.lineTo(k * MC, 100); g.moveTo(0, k * MC); g.lineTo(100, k * MC); }
      g.stroke();
      g.fillStyle = 'rgba(110,78,48,.85)';
      for (let k = 0; k < st.g.length; k++) if (st.g[k]) {
        const x = (k % MN + .5) * MC, y = ((k / MN | 0) + .5) * MC;
        g.beginPath(); g.ellipse(x + (k * 13 % 5 - 2) * .3, y + (k * 7 % 5 - 2) * .3, MC * .44, MC * .36, k, 0, TAU); g.fill();
      }
      const pg = st.pig;
      U.circ(pg.x, pg.y, 4.4, '#ff9fb5', '#c9607a', .6); U.circ(pg.x, pg.y + .8, 1.9, '#ff7f9c', '#c9607a', .3);
      U.circ(pg.x - .7, pg.y + .8, .35, '#7a2f42'); U.circ(pg.x + .7, pg.y + .8, .35, '#7a2f42');
      U.circ(pg.x - 1.6, pg.y - 1.4, .5, '#222'); U.circ(pg.x + 1.6, pg.y - 1.4, .5, '#222');
      for (const id of st.ids) {
        const p = st.p[id];
        U.blob(p.x, p.y, 3.8, id, { dx: p.dx, dy: p.dy, a: p.s > 0 ? .55 : 1 });
        if (p.s > 0) U.txt('✶', p.x + Math.cos(U.t * 9) * 3, p.y - 5, 3, '#ffd84a');
      }
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
