/* Куча Мала: страница. Меню, комната, ввод с клавиатуры и пальцев, звук, цикл кадра. */
(function () {
  'use strict';
  const PG = window.PG, $ = id => document.getElementById(id);
  const q = new URLSearchParams(location.search);
  const ls = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };

  /* ── звук: ?mute=1 вообще не грузит библиотеку ── */
  const HARD_MUTE = q.get('mute') === '1';
  let muted = HARD_MUTE || ls.get('kmMute') === '1';
  if (!HARD_MUTE) { const s = document.createElement('script'); s.src = 'vendor/sfx.js'; document.head.appendChild(s); }
  const snd = n => { if (muted || typeof SFX === 'undefined') return; try { SFX.play(n); } catch (e) {} };
  const EVS = { hit: 'thud', dash: 'whoosh', splash: 'water', pick: 'pickup', bad: 'error', boom: 'explode', pass: 'tap',
                good: 'star', bell: 'bell', shot: 'clang', jump: 'step', egg: 'cluck', cut: 'chop', out: 'fail' };
  const setMute = m => { muted = m; ls.set('kmMute', m ? '1' : '0'); $('bMute').textContent = m ? 'Звук выкл' : 'Звук вкл'; if (typeof SFX !== 'undefined') try { SFX.setMuted(m); } catch (e) {} };

  /* ── сеть ── */
  let mode = 'peer', wsUrl = q.get('ws') || '';
  async function detect() {
    if (q.get('net') === 'peer') return;
    if (wsUrl) { mode = 'ws'; return; }
    if (!/^http/.test(location.protocol)) return;
    try {
      const r = await fetch('/relay', { cache: 'no-store' });
      const j = r.ok ? await r.json() : null;
      if (j && j.kuchaRelay) { mode = 'ws'; wsUrl = (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws'; }
    } catch (e) {}
  }

  let H = null, link = null, C = PG.Client(), stopTick = () => {}, pingTimer = 0, busy = false;
  // Таймер ведущего живёт в фоновом потоке: обычный setInterval браузер душит до раза в секунду,
  // стоит ведущему уйти на другую вкладку, и игра замедляется у всех.
  function ticker(fn, ms) {
    try {
      const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),' + ms + ')'], { type: 'text/javascript' })));
      w.onmessage = fn; return () => w.terminate();
    } catch (e) { const id = setInterval(fn, ms); return () => clearInterval(id); }
  }
  const myName = () => { const n = $('name').value.trim().slice(0, 12) || 'Игрок'; ls.set('kmName', n); return n; };
  const err = s => { $('err').textContent = s || ''; };
  const show = name => { for (const s of ['menu', 'room', 'game']) $(s).classList.toggle('hid', s !== name); };

  function newClient() {
    C = PG.Client();
    C.onroom = onRoom;
    C.onev = e => snd(EVS[e[1]]);
    C.onbye = () => leave('Ведущий закрыл комнату.');
  }
  // вежливо сообщаем об уходе, иначе другая сторона ждёт таймаута 12 секунд
  function sayBye() { try { if (H) H.close(); else if (link) link.send({ t: 'bye' }); } catch (e) {} }
  addEventListener('pagehide', sayBye);
  function leave(msg) {
    sayBye();
    stopTick(); stopTick = () => {}; clearInterval(pingTimer);
    if (link) {   // закрываем чуть позже, чтобы прощальное сообщение успело уйти
      const l = link; l.onmsg = l.onclose = l.onjoin = l.onleave = () => {};
      setTimeout(() => { try { l.close(); } catch (e) {} }, 200);
    }
    H = null; link = null; C = PG.Client(); busy = false;
    show('menu'); err(msg || '');
  }
  const WHY = { noroom: 'Комнаты с таким кодом нет.', lib: 'Не загрузилась библиотека связи. Проверь интернет.', timeout: 'Не дождались ответа. Проверь интернет.' };

  async function host(solo) {
    if (busy) return; busy = true; err(solo ? '' : 'Создаём комнату...');
    try { link = solo ? PG.nullLink() : mode === 'ws' ? await PG.wsHost(wsUrl) : await PG.peerHost(); }
    catch (e) { busy = false; err(WHY[e.message] || 'Не получилось создать комнату.'); return; }
    err(''); newClient(); C.me = 1;
    H = PG.Host(link, myName()); H.local = m => C.onmsg(m);
    link.onclose = () => leave('Связь с сервером пропала.');
    if (solo) { H.addBot(); H.addBot(); H.addBot(); }
    stopTick = ticker(() => H && H.tick(Date.now()), 33);
    H.sync(); busy = false;
  }
  async function join() {
    const code = $('code').value.trim().toUpperCase();
    if (code.length !== 4) { err('Введи код из четырёх букв.'); return; }
    if (busy) return; busy = true; err('Подключаемся...');
    try { link = mode === 'ws' ? await PG.wsJoin(wsUrl, code) : await PG.peerJoin(code); }
    catch (e) { busy = false; err(WHY[e.message] || 'Не получилось подключиться.'); return; }
    err(''); newClient(); C.rx = Date.now();
    link.onmsg = m => C.onmsg(m);
    link.onclose = () => leave('Комната закрылась.');
    link.send({ t: 'hello', name: myName() });
    pingTimer = setInterval(() => {
      if (!link) return;
      link.send({ t: 'p' });
      if (Date.now() - C.rx > 12000) leave('Связь с комнатой потеряна.');
    }, 2000);
    busy = false;
  }

  /* ── комната ── */
  function onRoom(old) {
    if (C.full) { leave('В комнате нет свободных мест.'); return; }
    const r = C.room; if (!r) return;
    if (r.phase === 'lobby') { show('room'); drawRoom(r); } else show('game');
    $('bBack').classList.toggle('hid', !(H && r.phase === 'final'));
    if (old && old.phase !== r.phase) {
      if (r.phase === 'intro') snd('open'); else if (r.phase === 'play') snd('bell');
      else if (r.phase === 'result') snd('levelup'); else if (r.phase === 'final') snd('fanfare');
      resetInput();
    }
  }
  function drawRoom(r) {
    $('rCode').textContent = r.code || 'без сети';
    $('bCopy').classList.toggle('hid', !r.code);
    const ul = $('plist'); ul.textContent = '';
    for (const p of r.players) {
      const li = document.createElement('li'), dot = document.createElement('i'), nm = document.createElement('span');
      dot.style.background = PG.COL[p.c % 8].c;
      nm.textContent = p.name + (p.id === C.me ? ' (ты)' : '') + (p.id === 1 ? ' · ведущий' : '');
      li.append(dot, nm); ul.append(li);
    }
    $('hostCtl').classList.toggle('hid', !H); $('wait').classList.toggle('hid', !!H);
    if (!H) return;
    $('rounds').value = String(r.rounds);
    const gl = $('glist'); gl.textContent = '';
    for (const g of PG.games) {
      const b = document.createElement('button');
      b.textContent = g.name; b.className = 'chip' + (r.off.includes(g.id) ? ' off' : '');
      b.onclick = () => H && H.toggleGame(g.id);
      gl.append(b);
    }
  }

  /* ── ввод ── */
  const inp = { x: 0, y: 0, a: false, n: 0, tx: -1, ty: -1 }, keys = {}, ui = { stick: { on: false, ox: 0, oy: 0, x: 0, y: 0 }, a: false };
  let stickId = null, btnId = null, lastS = '', lastT = 0, W = 0, Hh = 0;
  const r2 = v => Math.round(v * 100) / 100;
  function flush(force) {
    if (!link && !H) return;
    const cur = { x: r2(inp.x), y: r2(inp.y), a: inp.a, n: inp.n, tx: r2(inp.tx), ty: r2(inp.ty) }, s = JSON.stringify(cur), now = Date.now();
    if (!force && s === lastS && now - lastT < 500) return;
    lastS = s; lastT = now;
    if (H) H.setInput(cur); else link.send(Object.assign({ t: 'i' }, cur));
  }
  function resetInput() { inp.x = inp.y = 0; inp.a = false; ui.a = false; ui.stick.on = false; stickId = btnId = null; for (const k in keys) delete keys[k]; flush(true); }
  const curGame = () => { const r = C.room; return r && r.phase === 'play' ? PG.games.find(g => g.id === r.game) : null; };
  function keyVec() {
    if (ui.stick.on) return;
    inp.x = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0);
    inp.y = (keys.ArrowDown || keys.KeyS ? 1 : 0) - (keys.ArrowUp || keys.KeyW ? 1 : 0);
  }
  addEventListener('keydown', e => {
    if (e.target && e.target.tagName === 'INPUT') return;
    if (!curGame()) return;
    if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); if (!e.repeat) { inp.a = ui.a = true; inp.n++; inp.tx = inp.ty = -1; flush(true); } return; }
    if (/^Arrow|^Key[WASD]$/.test(e.code)) { e.preventDefault(); keys[e.code] = 1; keyVec(); flush(); }
  });
  addEventListener('keyup', e => {
    if (e.code === 'Space' || e.code === 'Enter') { inp.a = ui.a = false; flush(true); return; }
    if (keys[e.code]) { delete keys[e.code]; keyVec(); flush(); }
  });
  const cv = $('cv'), g = cv.getContext('2d');
  cv.addEventListener('pointerdown', e => {
    const game = curGame(); if (!game) return;
    e.preventDefault();
    try { cv.setPointerCapture(e.pointerId); } catch (x) {}
    const L = PG.layout(W, Hh), x = e.clientX, y = e.clientY;
    if (game.tap) {
      // в 3D место нажатия ищем лучом из камеры, в 2D просто пересчитываем пиксели в поле
      const pk = PG.v3 && PG.v3.on ? PG.v3.pick(x, y) : null;
      inp.n++;
      inp.tx = PG.h.clamp(pk ? pk.x : (x - L.ax) / L.S * 100, 0, 100);
      inp.ty = PG.h.clamp(pk ? pk.y : (y - L.ay) / L.S * 100, 0, 100);
      flush(true);
    } else if (game.btn && Math.hypot(x - L.bx, y - L.by) < L.br + 16) { btnId = e.pointerId; inp.a = ui.a = true; flush(true); }
    else if (stickId == null) { stickId = e.pointerId; Object.assign(ui.stick, { on: true, ox: x, oy: y, x: 0, y: 0 }); }
  });
  cv.addEventListener('pointermove', e => {
    if (e.pointerId !== stickId) return;
    let dx = (e.clientX - ui.stick.ox) / 46, dy = (e.clientY - ui.stick.oy) / 46; const l = Math.hypot(dx, dy);
    if (l > 1) { dx /= l; dy /= l; }
    ui.stick.x = dx; ui.stick.y = dy;
    if (l < .18) { inp.x = inp.y = 0; } else { inp.x = dx; inp.y = dy; }
  });
  const up = e => {
    if (e.pointerId === stickId) { stickId = null; ui.stick.on = false; inp.x = inp.y = 0; keyVec(); flush(true); }
    if (e.pointerId === btnId) { btnId = null; inp.a = ui.a = false; flush(true); }
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('contextmenu', e => e.preventDefault());
  setInterval(() => { if (C.room && C.room.phase === 'play') flush(); }, 50);

  /* ── кадр ── */
  function frame() { requestAnimationFrame(frame); draw(); }
  function draw() {
    if ($('game').classList.contains('hid')) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    W = w; Hh = h;
    if (PG.v3 && PG.v3.ok) PG.v3.size(w, h, Math.min(dpr, 1.75));
    try { PG.frame(g, w, h, dpr, C, Date.now(), ui); } catch (e) { console.error('frame', e); }
  }

  /* ── кнопки ── */
  $('name').value = ls.get('kmName') || '';
  $('code').value = (q.get('room') || '').toUpperCase().slice(0, 4);
  $('code').addEventListener('input', () => { $('code').value = $('code').value.toUpperCase().replace(/[^A-Z]/g, ''); });
  $('bHost').onclick = () => host(false);
  $('bSolo').onclick = () => host(true);
  $('bJoin').onclick = join;
  $('bLeave').onclick = () => leave('');
  $('bExit').onclick = () => { if (confirm(H ? 'Выйти? Комната закроется для всех.' : 'Выйти из комнаты?')) leave(''); };
  $('bBot').onclick = () => H && H.addBot();
  $('bBotX').onclick = () => H && H.removeBot();
  $('rounds').onchange = () => H && H.setRounds(+$('rounds').value);
  $('bStart').onclick = () => H && H.start();
  $('bBack').onclick = () => H && H.toLobby();
  $('bMute').onclick = () => setMute(!muted);
  $('bCopy').onclick = () => {
    const url = location.origin + location.pathname + '?room=' + (C.room ? C.room.code : '');
    const done = () => { $('bCopy').textContent = 'Ссылка скопирована'; setTimeout(() => $('bCopy').textContent = 'Скопировать ссылку', 1500); };
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(done, () => prompt('Ссылка на комнату', url)); else prompt('Ссылка на комнату', url);
  };
  setMute(muted);
  if (HARD_MUTE) $('bMute').classList.add('hid');
  detect().then(() => {
    $('mode').textContent = mode === 'ws' ? 'Связь идёт через этот сервер. Подходит для игры по Wi-Fi.' : 'Связь идёт напрямую между браузерами. Нужен интернет.';
  });
  requestAnimationFrame(frame);
  window.__km = { get H() { return H; }, get C() { return C; }, inp, draw };
})();
