/* Куча Мала: мини-игры на нажатия и на толкотню. Устройство то же, что в games-a.js. */
(function (G) {
  'use strict';
  const PG = G.PG, h = PG.h, { clamp, dist, rand, pick, ev, phys, bump, toward } = h;
  const TAU = Math.PI * 2;

  /* ───────── Забег зверят ───────── */
  let dMem = {};
  PG.games.push({
    id: 'dash', name: 'Забег зверят', hint: 'Жми как можно чаще. Когда горит СТОП, замри, иначе откатишься назад.', tap: 1, time: 35, hs: 1,
    init(ids) { dMem = {}; const st = { p: {}, ph: 'go', pt: rand(3, 5), gr: 0, fn: 0 }; ids.forEach(id => st.p[id] = { x: 0, fin: 0 }); return st; },
    step(st, inp, dt) {
      st.pt -= dt; st.gr -= dt;
      if (st.pt <= 0) {
        if (st.ph === 'go') { st.ph = 'warn'; st.pt = .6; }
        else if (st.ph === 'warn') { st.ph = 'stop'; st.pt = rand(1.2, 2.2); st.gr = .3; ev(st, 'bell'); }
        else { st.ph = 'go'; st.pt = rand(2.5, 5); }
      }
      let all = true;
      for (const id of st.ids) {
        const p = st.p[id]; if (p.fin) continue;
        const t = inp[id].taps;
        if (t) {
          if (st.ph !== 'stop') p.x += t * 1.6;
          else if (st.gr <= 0) { p.x = Math.max(0, p.x - 7); ev(st, 'bad', 0, 0, id); }
        }
        if (p.x >= 100) { p.x = 100; p.fin = ++st.fn; st.sc[id] = 1000 - p.fin; ev(st, 'good', 0, 0, id); }
        else { st.sc[id] = p.x; all = false; }
      }
      if (all) st.over = 1;
    },
    bot(st, id) {
      if (st.p[id].fin) return {};
      if (st.ph === 'go') return { tap: h.tapper(dMem, id, .12, .21) };
      if (st.ph === 'warn') return { tap: Math.random() < .5 ? h.tapper(dMem, id, .12, .21) : 0 };
      return { tap: Math.random() < .004 ? 1 : 0 };
    },
    draw(g, st, U) {
      g.fillStyle = '#7ec850'; g.fillRect(0, 0, 100, 100);
      const n = st.ids.length, lh = Math.min(14, 84 / n), y0 = 14 + (84 - lh * n) / 2;
      st.ids.forEach((id, k) => {
        const ly = y0 + k * lh, p = st.p[id];
        g.fillStyle = k % 2 ? '#c98f58' : '#d9a066'; g.fillRect(3, ly + .4, 94, lh - .8);
        g.fillStyle = '#fff'; for (let q = 0; q < 4; q++) g.fillRect(92 + (q % 2) * 1.2, ly + .4 + q * (lh - .8) / 4, 1.2, (lh - .8) / 4);
        const r = Math.min(4, lh * .3), hop = p.fin ? 0 : Math.abs(Math.sin(p.x * .9)) * r * .35;
        U.blob(8 + p.x * .84, ly + lh * .58 - hop, r, id, { dx: 1, dy: 0, ns: Math.min(2.5, lh * .24) });
        if (p.fin) U.txt(p.fin, 97, ly + lh / 2, 3, '#ffd84a');
      });
      const c = st.ph === 'go' ? '#35c46a' : st.ph === 'warn' ? '#ffc93c' : '#ff4d4d';
      PG.rr(g, 28, 2, 44, 9.5, 3); g.fillStyle = c; g.fill();
      U.txt(st.ph === 'go' ? 'БЕГИ' : st.ph === 'warn' ? 'ВНИМАНИЕ' : 'СТОП', 50, 6.9, 5.2);
    },
  });

  /* ───────── Перетягивание каната ───────── */
  let tMem = {};
  PG.games.push({
    id: 'tug', name: 'Перетягивание каната', hint: 'Жми как можно чаще и тяни канат на сторону своей команды.', tap: 1, time: 25, hs: 1,
    init(ids) {
      tMem = {};
      const st = { p: {}, x: 0, win: -1, n: [0, 0], gh: 0 };
      ids.forEach((id, k) => { const tm = k % 2; st.p[id] = { tm, k: st.n[tm]++ }; });
      if (!st.n[1]) st.gh = 1;
      return st;
    },
    step(st, inp, dt) {
      for (const id of st.ids) { const t = inp[id].taps, p = st.p[id]; if (t) st.x += (p.tm ? 1 : -1) * t * .75 / st.n[p.tm]; }
      if (st.gh) st.x += .75 * 5.2 * dt;
      if (Math.abs(st.x) >= 20) { st.win = st.x < 0 ? 0 : 1; st.over = 1; ev(st, 'good'); }
    },
    fin(st) {
      if (st.win < 0) st.win = st.x < -.5 ? 0 : st.x > .5 ? 1 : -1;
      for (const id of st.ids) st.sc[id] = st.p[id].tm === st.win ? 2 : 1;
    },
    bot(st, id) { return { tap: h.tapper(tMem, id, .13, .2) }; },
    draw(g, st, U) {
      g.fillStyle = '#bfe6ff'; g.fillRect(0, 0, 100, 56); g.fillStyle = '#7ec850'; g.fillRect(0, 56, 100, 44);
      g.fillStyle = '#6ab344'; g.fillRect(0, 56, 100, 2);
      g.fillStyle = 'rgba(255,255,255,.75)'; g.fillRect(29.6, 40, .8, 30); g.fillRect(69.6, 40, .8, 30);
      g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(49.7, 44, .6, 22);
      const cx = 50 + st.x;
      g.strokeStyle = '#8a6a3b'; g.lineWidth = 1.1; g.beginPath(); g.moveTo(cx - 44, 53); g.lineTo(cx + 44, 53); g.stroke();
      g.fillStyle = '#ff4d4d'; g.beginPath(); g.moveTo(cx, 53); g.lineTo(cx - 2, 60); g.lineTo(cx + 2, 60); g.fill();
      for (const id of st.ids) {
        const p = st.p[id], x = cx + (p.tm ? 1 : -1) * (8 + p.k * 6.2), lean = Math.sin(U.t * 12 + p.k) * .5;
        U.blob(x + lean, 51, 3.4, id, { dx: p.tm ? -1 : 1, dy: 0, name: false });
        U.txt(U.P(id).name, x, p.k % 2 ? 57.8 : 45.2, 2.3);   // имена через одного сверху и снизу, иначе слипаются
      }
      if (st.gh) { U.circ(cx + 9, 50, 4.4, '#9aa3b5', '#5f6778', .7); U.txt('Силач', cx + 9, 43.6, 2.5); }
      const me = st.p[U.me];
      if (me) U.txt(me.tm ? 'Твоя команда справа' : 'Твоя команда слева', 50, 14, 4.4);
      U.txt(st.win === 0 ? 'Победа левых' : st.win === 1 ? 'Победа правых' : 'ЖМИ!', 50, 82, 6, '#ffd84a');
    },
  });

  /* ───────── Ковбойская дуэль ───────── */
  const DEC = ['ОГУРЕЦ!', 'ОГОРОД!', 'ОКУНЬ!', 'ОГО!', 'ОЛЕНЬ!', 'ОГОНЁК?'];
  let cMem = {};
  PG.games.push({
    id: 'duel', name: 'Ковбойская дуэль', hint: 'Жди слово ОГОНЬ и жми первым. Нажмёшь раньше, получишь штраф.', tap: 1, time: 60,
    init(ids) {
      cMem = {};
      const st = { p: {}, rd: 0, ph: 'wait', pt: rand(2, 4.5), dc: '', dl: 0, dn: rand(.7, 1.6), ft: 0 };
      ids.forEach(id => st.p[id] = { r: -1, mf: 0, w: 0 });
      return st;
    },
    step(st, inp, dt) {
      if (st.ph === 'wait') {
        st.pt -= dt;
        if (st.dc) { st.dl -= dt; if (st.dl <= 0) { st.dc = ''; st.dn = rand(.8, 1.8); } }
        else { st.dn -= dt; if (st.dn <= 0 && st.pt > 1) { st.dc = pick(DEC); st.dl = .65; } }
        for (const id of st.ids) { const p = st.p[id]; if (inp[id].taps && !p.mf) { p.mf = 1; st.sc[id] -= 1; ev(st, 'bad', 0, 0, id); } }
        if (st.pt <= 0) { st.ph = 'fire'; st.ft = 0; st.dc = ''; ev(st, 'bell'); }
      } else if (st.ph === 'fire') {
        st.ft += dt; let all = true;
        for (const id of st.ids) {
          const p = st.p[id]; if (p.mf || p.r >= 0) continue;
          if (inp[id].taps) { p.r = Math.round(st.ft * 1000); ev(st, 'shot', 0, 0, id); } else all = false;
        }
        if (all || st.ft > 2) {
          st.ids.filter(id => st.p[id].r >= 0).sort((a, b) => st.p[a].r - st.p[b].r)
            .forEach((id, k) => { st.sc[id] += [3, 2, 1][k] || 0; if (!k) st.p[id].w = 1; });
          st.ph = 'show'; st.pt = 2.6;
        }
      } else {
        st.pt -= dt;
        if (st.pt <= 0) {
          if (++st.rd >= 4) { st.over = 1; return; }
          for (const id of st.ids) { const p = st.p[id]; p.r = -1; p.mf = 0; p.w = 0; }
          st.ph = 'wait'; st.pt = rand(2, 4.5); st.dc = ''; st.dn = rand(.7, 1.6);
        }
      }
    },
    bot(st, id) {
      const m = cMem[id] || (cMem[id] = { rd: -1, d: 0, dc: '' });
      if (st.ph === 'fire') { if (m.rd !== st.rd) { m.rd = st.rd; m.d = rand(.22, .55); } return { tap: st.ft >= m.d ? 1 : 0 }; }
      if (st.ph === 'wait' && st.dc && m.dc !== st.dc + st.rd) { m.dc = st.dc + st.rd; return { tap: Math.random() < .07 ? 1 : 0 }; }
      return {};
    },
    draw(g, st, U) {
      g.fillStyle = '#f6d28c'; g.fillRect(0, 0, 100, 100); g.fillStyle = '#e2a85a'; g.fillRect(0, 62, 100, 38);
      U.circ(82, 16, 7, '#fff1b8');
      g.fillStyle = '#3f8f4a'; g.fillRect(9, 44, 3, 18); g.fillRect(5, 50, 4, 2.4); g.fillRect(12, 47, 4, 2.4);
      const n = st.ids.length, r = Math.min(5, 34 / n);
      st.ids.forEach((id, k) => {
        const p = st.p[id], x = 100 * (k + .5) / n, y = 72;
        U.blob(x, y, r, id, { name: false, dy: -.4 });
        g.fillStyle = '#6b4423'; g.fillRect(x - r * 1.25, y - r * 1.05, r * 2.5, r * .32); g.fillRect(x - r * .65, y - r * 1.75, r * 1.3, r * .75);
        const zig = n > 4 && k % 2 ? 3.4 : 0;   // при толпе подписи идут лесенкой
        U.txt(U.P(id).name, x, y + r + 3 + zig, Math.min(2.6, 20 / n + .6));
        if (p.mf) U.txt('рано!', x, y - r * 2.4 - 1 - zig, Math.min(3.2, 26 / n), '#ff5a5a');
        else if (p.r >= 0) U.txt(p.r + ' мс', x, y - r * 2.4 - 1 - zig, Math.min(3.2, 26 / n), p.w ? '#ffd84a' : '#fff');
      });
      if (st.ph === 'wait') U.txt(st.dc || 'ЖДИ' + '...'.slice(0, 1 + (U.t * 2 | 0) % 3), 50, 30, st.dc ? 12 : 9, st.dc ? '#ff4d4d' : '#fff');
      else if (st.ph === 'fire') U.txt('ОГОНЬ!', 50, 30, 13, '#ff4d4d');
      else U.txt(st.rd >= 3 ? 'Дуэль окончена' : 'Раунд ' + (st.rd + 1) + ' из 4', 50, 30, 6.5);
    },
  });

  /* ───────── Наседки ───────── */
  function nests(st, cnt) {
    st.n = []; let guard = 0;
    while (st.n.length < cnt && guard++ < 300) {
      const x = rand(14, 86), y = rand(14, 86);
      if (st.n.every(q => dist(x, y, q.x, q.y) > 22)) st.n.push({ x, y, o: 0 });
    }
  }
  PG.games.push({
    id: 'hen', name: 'Наседки', hint: 'Сядь в гнездо и неси яйца. Гнёзд меньше, чем кур, чужую можно выбить рывком.', btn: 'Рывок', time: 40,
    init(ids) {
      const st = { p: {}, n: [], mv: 7 };
      h.ring(ids.length, 40).forEach((q, k) => st.p[ids[k]] = { x: q.x, y: q.y, vx: 0, vy: 0, dx: 0, dy: 1, cd: 0, e: 0 });
      nests(st, clamp(ids.length - 1, 1, 5));
      return st;
    },
    step(st, inp, dt) {
      const live = [];
      for (const id of st.ids) {
        const p = st.p[id], i = inp[id]; p.cd = Math.max(0, p.cd - dt);
        phys(p, i, 125, 3, dt, 4);
        if (i.a && p.cd <= 0 && (i.x || i.y)) { p.vx += i.x * 52; p.vy += i.y * 52; p.cd = 1.2; ev(st, 'dash', p.x, p.y, id); }
        live.push(p);
      }
      bump(live, 4.2, 1.3, st);
      for (const q of st.n) {
        if (q.o && dist(st.p[q.o].x, st.p[q.o].y, q.x, q.y) > 6.5) q.o = 0;
        if (!q.o) {
          let bd = 5;
          for (const id of st.ids) {
            const p = st.p[id], d = dist(p.x, p.y, q.x, q.y);
            if (d < bd && !st.n.some(z => z.o === id)) { bd = d; q.o = id; }
          }
          if (q.o) st.p[q.o].e = 0;
        }
        if (q.o) { const p = st.p[q.o]; p.e += dt; if (p.e >= .9) { p.e = 0; st.sc[q.o]++; ev(st, 'egg', q.x, q.y, q.o); } }
      }
      st.mv -= dt;
      if (st.mv <= 0) { nests(st, st.n.length); st.mv = 7; ev(st, 'bell'); }
    },
    bot(st, id) {
      const me = st.p[id], own = st.n.find(q => q.o === id);
      if (own) return toward(me, own.x, own.y);
      let t = null, bd = 1e9, anyT = null, ad = 1e9;
      for (const q of st.n) {
        const d = dist(me.x, me.y, q.x, q.y);
        if (!q.o && d < bd) { bd = d; t = q; }
        if (d < ad) { ad = d; anyT = q; }
      }
      if (t) return toward(me, t.x, t.y);
      if (!anyT) return {};
      const v = toward(me, anyT.x, anyT.y);
      return { x: v.x, y: v.y, a: ad < 13 && Math.random() < .25 };
    },
    draw(g, st, U) {
      g.fillStyle = '#a5d86a'; g.fillRect(0, 0, 100, 100);
      g.fillStyle = 'rgba(60,130,50,.15)';
      for (let k = 0; k < 12; k++) { g.beginPath(); g.ellipse((k * 43) % 100, (k * 29) % 100, 8, 4, k, 0, TAU); g.fill(); }
      const blink = st.mv < 1.5 && (U.t * 8 | 0) % 2;
      for (const q of st.n) {
        g.globalAlpha = blink ? .4 : 1;
        U.circ(q.x, q.y, 6.2, '#8a5a2b', '#5e3b18', .6); U.circ(q.x, q.y, 4.4, '#e3c16f');
        g.globalAlpha = 1;
      }
      for (const id of st.ids) {
        const p = st.p[id];
        U.circ(p.x, p.y - 3.9, 1.3, '#e8413c');
        U.blob(p.x, p.y, 3.8, id, { dx: p.dx, dy: p.dy });
        const l = Math.hypot(p.dx, p.dy) || 1;
        U.circ(p.x + p.dx / l * 3.6, p.y + p.dy / l * 3.6 + .6, .9, '#ff9a2e');
      }
    },
  });

  /* ───────── Канаты ───────── */
  let rMem = {};
  PG.games.push({
    id: 'rope', name: 'Канаты', hint: 'Жми на свой канат, чтобы лезть вверх. Жми на чужой, чтобы его подпилить.', tap: 1, time: 45, hs: 1,
    init(ids) {
      rMem = {};
      const st = { p: {}, fn: 0 };
      ids.forEach((id, k) => st.p[id] = { k, h: 0, sel: k, c: 0, pr: 0, s: 0, lx: 0, fin: 0 });
      return st;
    },
    step(st, inp, dt) {
      const n = st.ids.length; let all = true;
      for (const id of st.ids) {
        const p = st.p[id], i = inp[id];
        p.s = Math.max(0, p.s - dt); p.pr = Math.max(0, p.pr - dt); p.c = Math.max(0, p.c - .8 * dt);
        if (Math.abs(i.x) > .5) { if (!p.lx) { p.sel = (p.sel + (i.x > 0 ? 1 : -1) + n) % n; p.lx = 1; } } else p.lx = 0;
        if (p.fin) continue;
        if (i.taps) {
          if (i.tx >= 0) p.sel = clamp(Math.floor(i.tx / 100 * n), 0, n - 1);
          if (p.s <= 0) for (let k = 0; k < i.taps; k++) {
            const tid = st.ids[p.sel], t = st.p[tid];
            if (tid === id) p.h += 2.6;
            else if (!t.fin && t.pr <= 0 && t.h > 0) {
              t.c += 1;
              if (t.c >= 6) { t.c = 0; t.h = Math.max(0, t.h - 45); t.s = 1; t.pr = 3; ev(st, 'cut', (t.k + .5) * 100 / n, 50, tid); }
            }
          }
        }
        if (p.h >= 100) { p.h = 100; p.fin = ++st.fn; st.sc[id] = 1000 - p.fin; ev(st, 'good', (p.k + .5) * 100 / n, 10, id); }
        else all = false;
      }
      for (const id of st.ids) if (!st.p[id].fin) st.sc[id] = st.p[id].h;
      if (all) st.over = 1;
    },
    bot(st, id) {
      const me = st.p[id], n = st.ids.length; if (me.fin || !h.tapper(rMem, id, .14, .24)) return {};
      let lead = null;
      for (const o of st.ids) { const q = st.p[o]; if (o !== id && !q.fin && q.pr <= 0 && (!lead || q.h > lead.h)) lead = q; }
      const t = lead && lead.h > me.h + 12 && lead.h > 30 && Math.random() < .45 ? lead : me;
      return { tap: 1, tx: (t.k + .5) * 100 / n };
    },
    draw(g, st, U) {
      g.fillStyle = '#cfe8ff'; g.fillRect(0, 0, 100, 100); g.fillStyle = '#86c06a'; g.fillRect(0, 94, 100, 6);
      g.fillStyle = '#7a5230'; g.fillRect(0, 5, 100, 3);
      const n = st.ids.length, r = Math.min(4.4, 30 / n), me = st.p[U.me];
      st.ids.forEach((id, k) => {
        const p = st.p[id], x = (k + .5) * 100 / n, y = 90 - p.h * .78;
        if (me && me.sel === k) { g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(x - 50 / n + .5, 8, 100 / n - 1, 86); }
        g.strokeStyle = p.pr > 0 ? '#3fae5a' : '#8a6a3b'; g.lineWidth = .9; g.beginPath(); g.moveTo(x, 8); g.lineTo(x, 94); g.stroke();
        U.circ(x, 8, 1.6, '#ffd84a', '#b8860b', .3);
        if (p.c > .2) { g.fillStyle = '#ff4d4d'; g.fillRect(x - 1 - p.c * .45, 49, 2 + p.c * .9, 1.6); }
        U.blob(x + (p.s > 0 ? Math.sin(U.t * 30) : 0), y, r, id, { dy: -1, a: p.s > 0 ? .6 : 1, ns: Math.min(2.5, 18 / n + .5) });
        if (p.fin) U.txt(p.fin, x, 3, 3.2, '#ffd84a');
      });
      if (me && !me.fin) U.txt(st.ids[me.sel] === U.me ? 'Лезешь вверх' : 'Пилишь чужой канат', 50, 97.2, 3, '#fff');
    },
  });

  /* ───────── Бег с барьерами ───────── */
  const HL = 400; let uMem = {};
  PG.games.push({
    id: 'hurdle', name: 'Бег с барьерами', hint: 'Бежишь сам, твоё дело прыгать. Заденешь барьер, потеряешь скорость.', tap: 1, time: 40, hs: 1,
    init(ids) {
      uMem = {};
      const st = { p: {}, o: [], fn: 0 };
      for (let x = 34; x < HL - 20; x += rand(24, 38)) st.o.push(Math.round(x));
      ids.forEach(id => st.p[id] = { x: 0, y: 0, vy: 0, v: 0, ni: 0, fin: 0, hit: 0 });
      return st;
    },
    step(st, inp, dt) {
      let all = true;
      for (const id of st.ids) {
        const p = st.p[id]; if (p.fin) continue;
        p.hit = Math.max(0, p.hit - dt);
        p.v = Math.min(34, p.v + 22 * dt);
        if (inp[id].taps && p.y <= 0) { p.vy = 40; ev(st, 'jump', 0, 0, id); }
        p.vy -= 115 * dt; p.y += p.vy * dt; if (p.y <= 0) { p.y = 0; p.vy = 0; }
        p.x += p.v * dt;
        const ob = st.o[p.ni];
        if (ob != null) {
          if (p.x > ob + 2) p.ni++;
          else if (p.x > ob - 1.5 && p.y < 3.4) { p.v = 6; p.ni++; p.hit = .5; ev(st, 'bad', 0, 0, id); }
        }
        if (p.x >= HL) { p.x = HL; p.fin = ++st.fn; st.sc[id] = 1000 - p.fin; ev(st, 'good', 0, 0, id); }
        else { st.sc[id] = p.x; all = false; }
      }
      if (all) st.over = 1;
    },
    bot(st, id) {
      const p = st.p[id], ob = st.o[p.ni]; if (p.fin || ob == null || p.y > 0) return {};
      const m = uMem[id] || (uMem[id] = { ni: -1, skip: 0 });
      if (m.ni !== p.ni) { m.ni = p.ni; m.skip = Math.random() < .08; }
      const d = ob - p.x;
      return { tap: !m.skip && d > 0 && d < p.v * .33 + 1 ? 1 : 0 };
    },
    draw(g, st, U) {
      g.fillStyle = '#bfe6ff'; g.fillRect(0, 0, 100, 100);
      const n = st.ids.length, lh = Math.min(24, 96 / n), y0 = 2 + (96 - lh * n) / 2, s = Math.min(1, lh / 14);
      st.ids.forEach((id, k) => {
        const p = st.p[id], base = y0 + (k + 1) * lh - 2.4, cam = p.x - 15, r = Math.min(3.5, lh * .22);
        g.fillStyle = k % 2 ? '#c98f58' : '#d9a066'; g.fillRect(0, base, 100, 2.4);
        g.fillStyle = 'rgba(0,0,0,.1)'; for (let q = Math.ceil(cam / 10) * 10; q < cam + 100; q += 10) g.fillRect(q - cam, base, .5, 2.4);
        for (const ob of st.o) {
          const sx = ob - cam; if (sx < -2 || sx > 102) continue;
          g.fillStyle = '#fff'; g.fillRect(sx - .7, base - 3.2 * s, 1.4, 3.2 * s); g.fillStyle = '#e8413c'; g.fillRect(sx - .7, base - 3.2 * s, 1.4, 1 * s);
        }
        const fx = HL - cam; if (fx < 102) { g.fillStyle = '#fff'; g.fillRect(fx, base - lh + 3, .8, lh - 3); g.fillStyle = '#222'; g.fillRect(fx + .8, base - lh + 3, 4, 2.6); }
        U.blob(15, base - r - p.y * s, r, id, { dx: 1, dy: 0, a: p.hit > 0 ? .6 : 1, ns: Math.min(2.5, lh * .16) });
        U.txt(p.fin ? 'Финиш ' + p.fin : Math.round(p.x / HL * 100) + '%', 96, base - lh * .5, Math.min(3, lh * .2), '#fff', 'right');
      });
    },
  });

  /* ───────── На вершину ───────── */
  const ML = 300;
  PG.games.push({
    id: 'hill', name: 'На вершину', hint: 'Лезь на гору первым. Уворачивайся от камней и сталкивай соперников рывком.', btn: 'Рывок', time: 50, hs: 1,
    init(ids) {
      const st = { p: {}, e: [], n: 0, sp: 1, fn: 0 };
      ids.forEach((id, k) => st.p[id] = { x: 100 * (k + .5) / ids.length, y: ML - 4, vx: 0, vy: 0, dx: 0, dy: -1, cd: 0, s: 0, fin: 0 });
      return st;
    },
    step(st, inp, dt) {
      const live = []; let top = ML, low = 0, all = true;
      for (const id of st.ids) {
        const p = st.p[id]; if (p.fin) continue;
        const i = p.s > 0 ? { x: 0, y: 0 } : inp[id];
        p.s = Math.max(0, p.s - dt); p.cd = Math.max(0, p.cd - dt);
        p.vy += 14 * dt;
        phys(p, i, 105, 3.2, dt);
        if (inp[id].a && p.s <= 0 && p.cd <= 0 && (i.x || i.y)) { p.vx += i.x * 48; p.vy += i.y * 48; p.cd = 1.4; ev(st, 'dash', p.x, 0, id); }
        live.push(p);
      }
      bump(live, 4, 1.25, st);
      for (const id of st.ids) {
        const p = st.p[id]; if (p.fin) continue;
        if (p.x < 4) { p.x = 4; p.vx = Math.abs(p.vx) * .4; } if (p.x > 96) { p.x = 96; p.vx = -Math.abs(p.vx) * .4; }
        if (p.y > ML - 4) { p.y = ML - 4; p.vy = 0; }
        for (const e of st.e) if (p.s <= 0 && dist(p.x, p.y, e.x, e.y) < 6.5) { p.vy += 55; p.vx += (p.x - e.x) * 4; p.s = .6; ev(st, 'hit', p.x, 0, id); }
        if (p.y <= 6) { p.fin = ++st.fn; st.sc[id] = 1000 - p.fin; p.y = 6; p.vx = p.vy = 0; ev(st, 'good', 0, 0, id); }
        else { st.sc[id] = Math.round(ML - p.y); all = false; top = Math.min(top, p.y); low = Math.max(low, p.y); }
      }
      st.sp -= dt;
      if (st.sp <= 0 && st.e.length < 10 && !all) { st.e.push({ id: ++st.n, x: rand(6, 94), y: top - 75, vx: rand(-6, 6), vy: rand(30, 42) }); st.sp = rand(.5, 1); }
      for (let k = st.e.length - 1; k >= 0; k--) {
        const e = st.e[k]; e.x += e.vx * dt; e.y += e.vy * dt;
        if (e.x < 3 || e.x > 97) e.vx *= -1;
        if (e.y > low + 45 || e.y > ML + 5) st.e.splice(k, 1);
      }
      if (all) st.over = 1;
    },
    bot(st, id) {
      const me = st.p[id]; if (me.fin) return {};
      let x = 0;
      for (const e of st.e) if (e.y < me.y && me.y - e.y < 26 && Math.abs(e.x - me.x) < 9) x += me.x > e.x ? 1 : -1;
      if (!x) x = me.x < 12 ? .5 : me.x > 88 ? -.5 : 0;
      let a = false;
      for (const o of st.ids) { const q = st.p[o]; if (o !== id && !q.fin && q.y < me.y && dist(me.x, me.y, q.x, q.y) < 10) { x = Math.sign(q.x - me.x) * .6; a = Math.random() < .15; } }
      return { x, y: -1, a };
    },
    draw(g, st, U) {
      const f = st.p[U.me] || st.p[st.ids.slice().sort((a, b) => st.p[a].y - st.p[b].y)[0]];
      const cam = clamp((f ? f.y : ML) - 68, -12, ML - 96);
      g.save(); g.translate(0, -cam);
      for (let y = Math.floor(cam / 20) * 20; y < cam + 100; y += 20) {
        g.fillStyle = y < 40 ? ((y / 20 & 1) ? '#f4f8ff' : '#e6eefb') : ((y / 20 & 1) ? '#b9a58a' : '#ae997d'); g.fillRect(0, y, 100, 20.1);
        if (y >= 40) U.txt(Math.round(ML - y) + ' м', 97, y + 2.6, 2.2, 'rgba(255,255,255,.75)', 'right');
      }
      g.fillStyle = '#fff'; g.fillRect(0, 5.6, 100, .8); g.fillStyle = '#e8413c'; g.fillRect(50, -6, .8, 12); g.fillRect(50.8, -6, 6, 4);
      g.fillStyle = '#86c06a'; g.fillRect(0, ML, 100, 30);
      for (const e of st.e) { U.circ(e.x, e.y, 3.6, '#7d7f88', '#4c4e57', .6); U.circ(e.x - 1, e.y - 1, 1, '#9a9ca6'); }
      for (const id of st.ids) {
        const p = st.p[id];
        U.blob(p.x + (p.s > 0 ? Math.sin(U.t * 30) * .6 : 0), p.y, 4, id, { dx: p.dx, dy: p.dy, a: p.s > 0 ? .6 : 1 });
        if (p.fin) U.txt(p.fin, p.x, p.y + 6.5, 3, '#ffd84a');
      }
      g.restore();
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
