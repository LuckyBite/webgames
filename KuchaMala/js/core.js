/* Куча Мала: ядро без DOM. Ведущий (Host) считает мини-игры, клиент (Client) хранит
   снимки и сглаживает их. Всё, что здесь, запускается и в Node (см. test/headless.js). */
(function (G) {
  'use strict';
  const PG = G.PG = G.PG || {};
  PG.games = [];
  PG.COL = [
    { c: '#ff5a5f', d: '#b8323a' }, { c: '#3d9bff', d: '#2267b8' }, { c: '#3ecf6b', d: '#23904a' },
    { c: '#ffc93c', d: '#c08f12' }, { c: '#b06cff', d: '#7440b8' }, { c: '#ff8f3c', d: '#c05f18' },
    { c: '#35d6d0', d: '#1c918d' }, { c: '#ff7ac8', d: '#c04890' }];
  PG.PTS = [5, 3, 2, 1];
  PG.DT = 1 / 30;
  PG.MAXP = 8;
  const BOTS = ['Бот Жора', 'Бот Зина', 'Бот Гоша', 'Бот Люся', 'Бот Тузик', 'Бот Муся', 'Бот Кеша'];

  /* ── помощники для мини-игр ── */
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const h = PG.h = {
    clamp,
    dist: (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by),
    rand: (a, b) => a + Math.random() * (b - a),
    pick: arr => arr[Math.random() * arr.length | 0],
    shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; },
    // точки по кругу вокруг центра поля
    ring(n, r) { const o = []; for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2 - Math.PI / 2; o.push({ x: 50 + Math.cos(a) * r, y: 50 + Math.sin(a) * r }); } return o; },
    ev(st, type, x, y, id) { st.ev.push([++st.es, type, Math.round(x || 0), Math.round(y || 0), id || 0]); if (st.ev.length > 14) st.ev.shift(); },
    // прямое движение без инерции
    walk(p, i, spd, dt, r) {
      r = r == null ? 3.5 : r;
      p.x = clamp(p.x + i.x * spd * dt, r, 100 - r); p.y = clamp(p.y + i.y * spd * dt, r, 100 - r);
      if (i.x || i.y) { p.dx = i.x; p.dy = i.y; }
    },
    // движение с инерцией; r задаёт стены, без r стен нет
    phys(p, i, acc, fr, dt, r) {
      p.vx += i.x * acc * dt; p.vy += i.y * acc * dt;
      const k = Math.exp(-fr * dt); p.vx *= k; p.vy *= k;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (r != null) {
        if (p.x < r) { p.x = r; p.vx = Math.abs(p.vx) * .4; } if (p.x > 100 - r) { p.x = 100 - r; p.vx = -Math.abs(p.vx) * .4; }
        if (p.y < r) { p.y = r; p.vy = Math.abs(p.vy) * .4; } if (p.y > 100 - r) { p.y = 100 - r; p.vy = -Math.abs(p.vy) * .4; }
      }
      if (i.x || i.y) { p.dx = i.x; p.dy = i.y; }
    },
    // попарные столкновения кругов с обменом скоростью
    bump(list, r, k, st) {
      for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) {
        const A = list[a], B = list[b];
        let nx = B.x - A.x, ny = B.y - A.y; const d = Math.hypot(nx, ny);
        if (d >= r * 2) continue;
        if (d < 1e-4) { nx = 1; ny = 0; } else { nx /= d; ny /= d; }
        const ov = (r * 2 - d) / 2;
        A.x -= nx * ov; A.y -= ny * ov; B.x += nx * ov; B.y += ny * ov;
        const rv = (A.vx - B.vx) * nx + (A.vy - B.vy) * ny;
        if (rv > 0) {
          const j = rv * k;
          A.vx -= nx * j; A.vy -= ny * j; B.vx += nx * j; B.vy += ny * j;
          if (st && rv > 14) h.ev(st, 'hit', (A.x + B.x) / 2, (A.y + B.y) / 2);
        }
      }
    },
    toward(p, tx, ty) { const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy); return d < .5 ? { x: 0, y: 0 } : { x: dx / d, y: dy / d }; },
    out(st, id) { st.sc[id] = ++st.on; st.p[id].out = 1; },
    alive: st => st.ids.filter(id => !st.p[id].out),
    // бот-кликер: возвращает 1, когда пора нажать
    tapper(mem, id, lo, hi) {
      mem[id] = (mem[id] == null ? h.rand(0, hi) : mem[id]) - PG.DT;
      if (mem[id] > 0) return 0;
      mem[id] = h.rand(lo, hi); return 1;
    },
  };

  const cleanName = s => (String(s == null ? '' : s).replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 12)) || 'Игрок';
  const num = (v, d) => { v = +v; return v === v ? v : d; };
  const rounder = (k, v) => typeof v === 'number' ? Math.round(v * 100) / 100 : v;

  /* ══════════════ Ведущий ══════════════ */
  PG.Host = function (link, name) {
    const H = { players: [], phase: 'lobby', rounds: 6, round: 0, game: null, st: null, res: null, snap: null,
                tEnd: 0, off: {}, queue: [], lastGame: '', local() {}, now: Date.now(), last: 0, acc: 0, tickN: 0, nBot: 0, tPing: 0 };
    const byId = id => H.players.find(p => p.id === id);
    const freeCol = () => { for (let c = 0; c < 8; c++) if (!H.players.some(p => p.c === c)) return c; return 0; };
    const mk = (id, nm, bot) => ({ id, name: nm, c: freeCol(), bot: !!bot, score: 0,
      inp: { x: 0, y: 0, a: false, n: 0, tx: -1, ty: -1 }, lastN: 0, seen: H.now });
    const send = m => { link.toAll(m); H.local(m); };
    const setInp = (p, m) => {
      p.inp = { x: clamp(num(m.x, 0), -1, 1), y: clamp(num(m.y, 0), -1, 1), a: !!m.a, n: num(m.n, 0) | 0,
                tx: num(m.tx, -1), ty: num(m.ty, -1) };
    };
    H.players.push(mk(1, cleanName(name), false));

    H.roomMsg = () => ({ t: 'room', code: link.code, phase: H.phase, rounds: H.rounds, round: H.round,
      game: H.game ? H.game.id : '', tl: Math.max(0, (H.tEnd - H.now) / 1000), res: H.res, off: Object.keys(H.off),
      players: H.players.map(p => ({ id: p.id, name: p.name, c: p.c, bot: p.bot, score: p.score })) });
    H.sync = () => send(H.roomMsg());

    const drop = id => {
      const k = H.players.findIndex(p => p.id === id);
      if (k > 0) { H.players.splice(k, 1); H.sync(); }
    };
    const lastBot = () => { for (let k = H.players.length - 1; k >= 0; k--) if (H.players[k].bot) return k; return -1; };

    link.onleave = cid => drop(cid + 1);
    link.onmsg = (cid, m) => {
      if (!m || typeof m !== 'object') return;
      const id = cid + 1; let p = byId(id);
      if (m.t === 'hello' && !p) {
        if (H.players.length >= PG.MAXP) {
          const b = H.phase === 'lobby' ? lastBot() : -1;
          if (b < 0) { link.toOne(cid, { t: 'full' }); return; }
          H.players.splice(b, 1);
        }
        p = mk(id, cleanName(m.name), false); H.players.push(p);
        link.toOne(cid, { t: 'welcome', id }); H.sync();
        if (H.snap && H.phase !== 'lobby') link.toOne(cid, H.snap);
      } else if (p) {
        p.seen = H.now;
        if (m.t === 'i') setInp(p, m);
        else if (m.t === 'bye') drop(id);   // гость сам сказал, что уходит: не ждём таймаута
      }
    };

    H.setInput = m => setInp(H.players[0], m);
    H.addBot = () => {
      if (H.phase !== 'lobby' || H.players.length >= PG.MAXP) return;
      H.players.push(mk(100 + (++H.nBot), BOTS[(H.nBot - 1) % BOTS.length], true)); H.sync();
    };
    H.removeBot = () => { const b = lastBot(); if (H.phase === 'lobby' && b >= 0) { H.players.splice(b, 1); H.sync(); } };
    H.setRounds = n => { H.rounds = clamp(n | 0, 1, 30); H.sync(); };
    H.toggleGame = id => { if (H.off[id]) delete H.off[id]; else H.off[id] = 1; H.queue = []; H.sync(); };
    H.start = only => {
      if (H.phase !== 'lobby' && H.phase !== 'final') return;
      H.players.forEach(p => p.score = 0); H.round = 0; H.queue = only ? [only] : [];
      nextRound();
    };
    H.close = () => link.toAll({ t: 'bye' });   // ведущий уходит: гости узнают сразу
    H.toLobby = () => { H.phase = 'lobby'; H.game = null; H.st = null; H.snap = null; H.res = null; H.sync(); };

    function pushSnap() {
      H.snap = { t: 's', g: H.game.id, r: H.round, st: JSON.parse(JSON.stringify(H.st, rounder)) };
      send(H.snap);
    }
    function nextRound() {
      let pool = PG.games.filter(g => !H.off[g.id]); if (!pool.length) pool = PG.games;
      if (!H.queue.length) {
        H.queue = h.shuffle(pool.map(g => g.id));
        if (H.queue.length > 1 && H.queue[0] === H.lastGame) H.queue.push(H.queue.shift());
      }
      const gid = H.queue.shift();
      H.game = PG.games.find(g => g.id === gid) || pool[0]; H.lastGame = H.game.id;
      H.round++;
      const ids = H.players.map(p => p.id);
      const st = H.game.init(ids);
      st.ids = ids; st.t = H.game.time; st.T = H.game.time; st.sc = st.sc || {}; st.ev = []; st.es = 0; st.on = st.on || 0;
      ids.forEach(id => { if (st.sc[id] == null) st.sc[id] = 0; });
      H.players.forEach(p => p.lastN = p.inp.n);
      H.st = st; H.res = null; H.phase = 'intro'; H.tEnd = H.now + 4500; H.acc = 0; H.tickN = 0;
      H.sync(); pushSnap();
    }
    function step() {
      const st = H.st, g = H.game, inp = {};
      for (const id of st.ids) {
        const p = byId(id); let i;
        if (!p) i = { x: 0, y: 0, a: false, taps: 0, tx: -1, ty: -1 };
        else if (p.bot) {
          const b = g.bot(st, id) || {};
          i = { x: b.x || 0, y: b.y || 0, a: !!b.a, taps: b.tap || 0, tx: b.tx == null ? -1 : b.tx, ty: b.ty == null ? -1 : b.ty };
        } else {
          const q = p.inp, taps = clamp(q.n - p.lastN, 0, 10); p.lastN = q.n;
          i = { x: q.x, y: q.y, a: q.a, taps, tx: q.tx, ty: q.ty };
        }
        const l = Math.hypot(i.x, i.y); if (l > 1) { i.x /= l; i.y /= l; }
        inp[id] = i;
      }
      st.t -= PG.DT; g.step(st, inp, PG.DT); H.tickN++;
      if (st.over || st.t <= 0) finish(); else if (H.tickN % 2 === 0) pushSnap();
    }
    function finish() {
      const st = H.st;
      if (H.game.fin) H.game.fin(st);
      st.t = Math.max(0, st.t); pushSnap();
      const rows = st.ids.map(id => ({ id, sc: st.sc[id] || 0 })).sort((a, b) => b.sc - a.sc);
      rows.forEach((r, k) => {
        r.place = k && rows[k - 1].sc === r.sc ? rows[k - 1].place : k + 1;
        r.pts = PG.PTS[r.place - 1] || 0;
        const p = byId(r.id); if (p) p.score += r.pts;
      });
      H.res = { rows }; H.phase = 'result'; H.tEnd = H.now + 6500; H.sync();
    }

    H.tick = now => {
      H.now = now;
      const el = Math.min(.25, (now - (H.last || now)) / 1000); H.last = now;
      if (now - H.tPing > 2000) {
        H.tPing = now; link.toAll({ t: 'p' });
        H.players.filter(p => p.id > 1 && !p.bot && now - p.seen > 12000).forEach(p => drop(p.id));
      }
      if (H.phase === 'intro') { if (now >= H.tEnd) { H.phase = 'play'; H.acc = 0; H.sync(); } }
      else if (H.phase === 'play') {
        H.acc += el; let n = 0;
        while (H.acc >= PG.DT && n++ < 8) { H.acc -= PG.DT; step(); if (H.phase !== 'play') break; }
      } else if (H.phase === 'result') {
        if (now >= H.tEnd) { if (H.round >= H.rounds) { H.phase = 'final'; H.sync(); } else nextRound(); }
      }
    };
    return H;
  };

  /* ══════════════ Клиент ══════════════ */
  function lp(a, b, t) {
    if (!a || typeof b !== 'object' || typeof b.x !== 'number' || typeof a.x !== 'number') return b;
    if (Math.abs(b.x - a.x) > 25 || Math.abs(b.y - a.y) > 25) return b;
    const r = Object.assign({}, b);
    r.x = a.x + (b.x - a.x) * t;
    if (typeof b.y === 'number' && typeof a.y === 'number') r.y = a.y + (b.y - a.y) * t;
    return r;
  }
  function lerpSt(a, b, t) {
    const o = Object.assign({}, b);
    if (b.p && a.p) { o.p = {}; for (const id in b.p) o.p[id] = lp(a.p[id], b.p[id], t); }
    if (Array.isArray(b.e) && Array.isArray(a.e)) {
      const m = {}; a.e.forEach(x => m[x.id] = x);
      o.e = b.e.map(q => lp(m[q.id], q, t));
    }
    if (b.pig && a.pig) o.pig = lp(a.pig, b.pig, t);
    if (typeof b.x === 'number' && typeof a.x === 'number') o.x = a.x + (b.x - a.x) * t;
    return o;
  }

  PG.Client = function () {
    const C = { me: 0, room: null, cur: null, prev: null, known: {}, tEnd: 0, rx: Date.now(), evSeq: 0, fx: [], full: false,
                onroom() {}, onev() {}, onbye() {} };
    C.onmsg = (m, now) => {
      if (!m) return;
      now = now || Date.now(); C.rx = now;
      if (m.t === 'welcome') C.me = m.id;
      else if (m.t === 'full') { C.full = true; C.onroom(null); }
      else if (m.t === 'bye') C.onbye();
      else if (m.t === 'room') {
        const old = C.room; C.room = m; C.tEnd = now + m.tl * 1000;
        m.players.forEach(p => C.known[p.id] = p);
        if (m.phase === 'intro' && (!old || old.phase !== 'intro' || old.round !== m.round)) { C.cur = C.prev = null; C.evSeq = 0; C.fx = []; }
        if (m.phase === 'lobby') { C.cur = C.prev = null; }
        C.onroom(old);
      } else if (m.t === 's') {
        if (C.cur && (C.cur.g !== m.g || C.cur.r !== m.r)) C.cur = null;
        C.prev = C.cur; C.cur = { g: m.g, r: m.r, st: m.st, at: now };
        for (const e of m.st.ev || []) if (e[0] > C.evSeq) { C.evSeq = e[0]; C.fx.push({ e, at: now }); C.onev(e); }
        if (C.fx.length > 30) C.fx.splice(0, C.fx.length - 30);
      }
    };
    C.view = now => {
      const c = C.cur; if (!c) return null;
      const p = C.prev; if (!p) return c.st;
      const span = clamp(c.at - p.at, 30, 200), a = (now - c.at) / span;
      return a >= 1 ? c.st : lerpSt(p.st, c.st, Math.max(0, a));
    };
    C.player = id => C.known[id] || { id, name: '?', c: 7, score: 0 };
    return C;
  };
})(typeof window !== 'undefined' ? window : globalThis);
