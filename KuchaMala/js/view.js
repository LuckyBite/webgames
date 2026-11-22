/* Куча Мала: отрисовка кадра на canvas. DOM не трогает, поэтому гоняется и в Node с заглушкой контекста.
   Поле любой мини-игры: квадрат 100 на 100 единиц. Его рисует сама игра, всё вокруг рисуется здесь. */
(function (G) {
  'use strict';
  const PG = G.PG = G.PG || {};
  const FONT = '"Trebuchet MS","Segoe UI",system-ui,sans-serif';
  const TAU = Math.PI * 2;

  PG.layout = (W, H) => {
    const land = W > H * 1.2; let S, ax, ay, side = 0;
    if (land) { side = Math.max(96, Math.min(190, (W - H) / 2)); S = Math.max(50, Math.min(H - 12, W - 2 * side - 12)); ax = (W - S) / 2; ay = (H - S) / 2; }
    else { S = Math.max(50, Math.min(W - 12, H - 84 - 12)); ax = (W - S) / 2; ay = 84; }
    return { land, S, ax, ay, side, W, H, bx: W - 60, by: H - 60, br: 42 };
  };

  function rr(g, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  PG.rr = rr;
  function T(g, s, x, y, size, col, align) {
    g.font = 'bold ' + size + 'px ' + FONT; g.textAlign = align || 'left'; g.textBaseline = 'middle';
    g.fillStyle = col || '#fff'; g.fillText(String(s), x, y);
  }
  function wrap(g, s, maxW) {
    const out = []; let cur = '';
    for (const w of String(s).split(' ')) {
      const t = cur ? cur + ' ' + w : w;
      if (cur && g.measureText(t).width > maxW) { out.push(cur); cur = w; } else cur = t;
    }
    if (cur) out.push(cur); return out;
  }

  /* помощники, которые получает draw() каждой игры; координаты в единицах поля */
  function mkU(g, C, now) {
    const U = {
      g, me: C.me, t: now / 1000,
      P(id) { const p = C.player(id), k = PG.COL[p.c % 8]; return { name: p.name, col: k.c, dark: k.d }; },
      circ(x, y, r, fill, stroke, lw) {
        g.beginPath(); g.arc(x, y, Math.max(0, r), 0, TAU);
        if (fill) { g.fillStyle = fill; g.fill(); }
        if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw || .5; g.stroke(); }
      },
      txt(s, x, y, size, col, align) {
        g.font = 'bold ' + size + 'px ' + FONT; g.textAlign = align || 'center'; g.textBaseline = 'middle';
        g.lineJoin = 'round'; g.lineWidth = size * .24; g.strokeStyle = 'rgba(0,0,0,.6)'; g.strokeText(String(s), x, y);
        g.fillStyle = col || '#fff'; g.fillText(String(s), x, y);
      },
      // человечек-кругляш: o = { dx, dy взгляд, a прозрачность, name:false, ns размер имени, col }
      blob(x, y, r, id, o) {
        o = o || {}; const P = U.P(id);
        g.save(); g.translate(x, y); if (o.a != null) g.globalAlpha = o.a;
        g.fillStyle = 'rgba(0,0,0,.18)'; g.beginPath(); g.ellipse(0, r * .8, r * .9, r * .32, 0, 0, TAU); g.fill();
        U.circ(0, 0, r, o.col || P.col, P.dark, r * .16);
        let lx = o.dx || 0, ly = o.dy || 0; const l = Math.hypot(lx, ly); if (l > .01) { lx /= l; ly /= l; } else { lx = 0; ly = .4; }
        for (const s of [-1, 1]) {
          U.circ(s * r * .36 + lx * r * .22, -r * .12 + ly * r * .22, r * .27, '#fff');
          U.circ(s * r * .36 + lx * r * .36, -r * .12 + ly * r * .36, r * .13, '#1b1b22');
        }
        if (id === U.me) U.circ(0, 0, r + 1, null, '#fff', .55);
        if (o.name !== false) U.txt(P.name, 0, -r - 2, o.ns || 2.5, id === U.me ? '#fff' : '#e6e9f5');
        g.restore();
      },
    };
    return U;
  }

  function chipText(game, st, id) {
    if (st.p && st.p[id] && st.p[id].out) return '✖';
    if (game.hs) return '';
    return String(Math.round(st.sc[id] || 0));
  }

  function hud(g, L, C, game, st, r) {
    const ids = st.ids, n = ids.length, tm = Math.max(0, Math.ceil(st.t));
    if (!L.land) {
      T(g, game.name, 12, 24, 18, '#fff');
      T(g, 'Раунд ' + r.round + ' из ' + r.rounds, 12, 44, 12, '#93a0c4');
      T(g, tm, L.W - 12, 30, 28, tm <= 5 ? '#ff6b6b' : '#ffd84a', 'right');
      const w = Math.min(84, (L.W - 16 - (n - 1) * 4) / n); let x = (L.W - (w * n + (n - 1) * 4)) / 2;
      for (const id of ids) {
        const p = C.player(id), k = PG.COL[p.c % 8], outp = st.p && st.p[id] && st.p[id].out;
        g.globalAlpha = outp ? .4 : 1; rr(g, x, 56, w, 22, 7); g.fillStyle = k.c; g.fill();
        if (id === C.me) { g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); }
        T(g, chipText(game, st, id) || p.name.replace(/^Бот /, '').slice(0, Math.max(1, w / 9 | 0)), x + w / 2, 67.5, 13, '#14161f', 'center');
        g.globalAlpha = 1; x += w + 4;
      }
    } else {
      const pw = L.ax - 16, ch = Math.min(34, (L.H - 16) / n - 4); let y = 8;
      for (const id of ids) {
        const p = C.player(id), k = PG.COL[p.c % 8], outp = st.p && st.p[id] && st.p[id].out;
        g.globalAlpha = outp ? .4 : 1; rr(g, 8, y, pw, ch, 8); g.fillStyle = k.c; g.fill();
        if (id === C.me) { g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); }
        T(g, p.name.slice(0, Math.max(2, (pw - 34) / 8 | 0)), 16, y + ch / 2, 12, '#14161f');
        T(g, chipText(game, st, id), 8 + pw - 8, y + ch / 2, 14, '#14161f', 'right');
        g.globalAlpha = 1; y += ch + 4;
      }
      const x0 = L.ax + L.S + 10, rw = L.W - x0 - 8;
      g.font = 'bold 16px ' + FONT; let yy = 22;
      for (const ln of wrap(g, game.name, rw)) { T(g, ln, x0, yy, 16, '#fff'); yy += 20; }
      T(g, 'Раунд ' + r.round + ' из ' + r.rounds, x0, yy + 4, 12, '#93a0c4');
      T(g, tm, x0, yy + 40, 34, tm <= 5 ? '#ff6b6b' : '#ffd84a');
    }
  }

  function controls(g, L, game, ui) {
    if (game.tap) return;
    const s = ui.stick;
    if (s && s.on) {
      g.beginPath(); g.arc(s.ox, s.oy, 46, 0, TAU); g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = 3; g.stroke();
      g.beginPath(); g.arc(s.ox + s.x * 46, s.oy + s.y * 46, 20, 0, TAU); g.fillStyle = 'rgba(255,255,255,.4)'; g.fill();
    }
    if (game.btn) {
      g.beginPath(); g.arc(L.bx, L.by, L.br, 0, TAU);
      g.fillStyle = ui.a ? 'rgba(255,216,74,.75)' : 'rgba(255,255,255,.2)'; g.fill();
      g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 2; g.stroke();
      T(g, game.btn, L.bx, L.by, 13, '#fff', 'center');
    }
  }

  function stroked(g, s, x, y, size, col) {
    g.font = 'bold ' + size + 'px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineJoin = 'round'; g.lineWidth = Math.max(3, size * .28); g.strokeStyle = 'rgba(0,0,0,.65)'; g.strokeText(s, x, y);
    g.fillStyle = col; g.fillText(s, x, y);
  }
  function over3d(g, V, L) {
    const R = V.rect(L);
    g.clearRect(R.x, R.y, R.w, R.h);
    g.save(); g.beginPath(); g.rect(R.x, R.y, R.w, R.h); g.clip();
    for (const q of V.labels) stroked(g, q.t, q.x, q.y, q.size, q.col);
    const b = V.banner;
    if (b) {
      const size = Math.min(44, R.w / Math.max(4, b.t.length * .62));
      stroked(g, b.t, R.x + R.w / 2, R.y + Math.max(30, R.h * .14), size, b.col);
      if (b.sub) stroked(g, b.sub, R.x + R.w / 2, R.y + Math.max(30, R.h * .14) + size * .9, Math.min(18, size * .5), '#fff');
    }
    g.restore();
  }

  function dim(g, W, H, a) { g.fillStyle = 'rgba(10,12,24,' + a + ')'; g.fillRect(0, 0, W, H); }

  function intro(g, W, H, game, r, tl) {
    dim(g, W, H, .84);
    const cx = W / 2; let y = Math.max(40, H / 2 - 120);
    T(g, 'Раунд ' + r.round + ' из ' + r.rounds, cx, y, 14, '#8fe3b0', 'center'); y += 40;
    const size = Math.max(18, Math.min(34, (W - 32) / (game.name.length * .6)));
    T(g, game.name, cx, y, size, '#fff', 'center'); y += 40;
    g.font = 'bold 16px ' + FONT;
    for (const ln of wrap(g, game.hint, Math.min(W - 40, 440))) { T(g, ln, cx, y, 16, '#dfe4f7', 'center'); y += 22; }
    y += 8;
    const ctl = game.tap ? 'Жми на экран или пробел' : 'Веди пальцем по экрану или жми стрелки' + (game.btn ? '. ' + game.btn + ': кнопка в углу или пробел' : '');
    g.font = 'bold 13px ' + FONT;
    for (const ln of wrap(g, ctl, Math.min(W - 40, 440))) { T(g, ln, cx, y, 13, '#93a0c4', 'center'); y += 18; }
    const n = Math.ceil(tl);
    T(g, n > 3 ? '' : n > 0 ? n : 'Старт', cx, Math.min(H - 50, y + 54), 60, '#ffd84a', 'center');
  }

  function table(g, W, H, C, title, rows, foot) {
    dim(g, W, H, .86);
    const cx = W / 2, w = Math.min(W - 24, 380), rh = Math.min(34, (H - 130) / Math.max(1, rows.length));
    let y = Math.max(30, H / 2 - (rows.length * rh) / 2 - 40);
    T(g, title, cx, y, Math.min(24, (W - 24) / (title.length * .58)), '#fff', 'center'); y += 34;
    for (const row of rows) {
      const p = C.player(row.id), k = PG.COL[p.c % 8], x = cx - w / 2;
      rr(g, x, y, w, rh - 4, 8); g.fillStyle = row.id === C.me ? 'rgba(255,255,255,.2)' : 'rgba(255,255,255,.09)'; g.fill();
      const my = y + (rh - 4) / 2;
      T(g, row.place, x + 14, my, 15, '#ffd84a', 'center');
      g.beginPath(); g.arc(x + 38, my, 8, 0, TAU); g.fillStyle = k.c; g.fill();
      T(g, p.name, x + 54, my, 15, '#fff');
      if (row.pts != null) T(g, '+' + row.pts, x + w - 64, my, 15, '#8fe3b0', 'right');
      T(g, row.total, x + w - 12, my, 16, '#fff', 'right');
      y += rh;
    }
    T(g, foot, cx, Math.min(H - 20, y + 22), 13, '#93a0c4', 'center');
  }

  PG.frame = function (g, W, H, dpr, C, now, ui) {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = '#171b2b'; g.fillRect(0, 0, W, H);
    const r = C.room; if (!r) return;
    const game = PG.games.find(x => x.id === r.game), st = C.view(now), L = PG.layout(W, H);
    const tl = (C.tEnd - now) / 1000;
    // 3D-слой лежит под этим холстом; если у игры есть 3D-сцена, поле здесь только вырезаем
    const V = PG.v3, d3 = !!(V && V.ok && V.render(C, now, L));
    if (game && st && C.cur.g === game.id) {
      if (d3) over3d(g, V, L);
      else {
      const U = mkU(g, C, now);
      g.save(); g.translate(L.ax, L.ay); g.scale(L.S / 100, L.S / 100);
      rr(g, 0, 0, 100, 100, 2.5); g.clip();
      game.draw(g, st, U);
      for (let k = C.fx.length - 1; k >= 0; k--) {
        const f = C.fx[k], age = (now - f.at) / 1000;
        if (age > .5) { C.fx.splice(k, 1); continue; }
        const e = f.e; if (!e[2] && !e[3]) continue;
        const col = e[1] === 'bad' || e[1] === 'boom' ? '255,90,90' : e[1] === 'pick' || e[1] === 'egg' || e[1] === 'good' ? '255,216,74' : '255,255,255';
        g.beginPath(); g.arc(e[2], e[3], 2 + age * (e[1] === 'boom' ? 40 : 14), 0, TAU);
        g.strokeStyle = 'rgba(' + col + ',' + (1 - age * 2) + ')'; g.lineWidth = 1; g.stroke();
      }
      g.restore();
      }
      hud(g, L, C, game, st, r);
      if (r.phase === 'play') controls(g, L, game, ui || {});
    }
    if (r.phase === 'intro' && game) intro(g, W, H, game, r, tl);
    else if (r.phase === 'result' && r.res) {
      const tot = {}; r.players.forEach(p => tot[p.id] = p.score);
      table(g, W, H, C, 'Итоги: ' + (game ? game.name : ''), r.res.rows.map(x => ({ id: x.id, place: x.place, pts: x.pts, total: tot[x.id] || 0 })),
        r.round >= r.rounds ? 'Сейчас подведём общий итог' : 'Следующая игра через ' + Math.max(0, Math.ceil(tl)));
    } else if (r.phase === 'final') {
      const ps = r.players.slice().sort((a, b) => b.score - a.score);
      const rows = ps.map((p, k) => ({ id: p.id, total: p.score, place: 0 }));
      rows.forEach((x, k) => x.place = k && rows[k - 1].total === x.total ? rows[k - 1].place : k + 1);
      const tie = rows.length > 1 && rows[1].place === 1;
      table(g, W, H, C, tie ? 'Ничья' : 'Победа: ' + (ps[0] ? ps[0].name : ''), rows, 'Ведущий может вернуть всех в лобби');
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
