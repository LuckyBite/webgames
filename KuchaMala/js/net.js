/* Куча Мала: транспорты. Ведущий считает игру, остальные шлют ввод.
   Ведущий получает link { code, toOne(id,obj), toAll(obj), close(), onjoin(id), onleave(id), onmsg(id,obj), onclose() }
   Гость получает    link { send(obj), close(), onmsg(obj), onclose() }
   Три варианта: WebRTC через PeerJS (интернет), свой WebSocket-ретранслятор (Wi-Fi), петля (тесты). */
(function (G) {
  'use strict';
  const PG = G.PG = G.PG || {};
  const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  PG.mkCode = () => { let s = ''; for (let i = 0; i < 4; i++) s += ABC[Math.random() * ABC.length | 0]; return s; };
  PG.PEER_URL = 'vendor/peerjs.min.js';   // PeerJS 1.5.5 лежит рядом с игрой, чужой CDN не нужен
  PG.PEER_PFX = 'kucha-mala-v1-';

  const hostLink = () => ({ code: '', onjoin() {}, onleave() {}, onmsg() {}, onclose() {} });
  const guestLink = () => ({ onmsg() {}, onclose() {} });

  /* ── без сети: один игрок с ботами ── */
  PG.nullLink = () => Object.assign(hostLink(), { code: '', toOne() {}, toAll() {}, close() {} });

  /* ── WebSocket-ретранслятор (server/server.js) ── */
  PG.wsHost = url => new Promise((res, rej) => {
    const ws = new WebSocket(url), L = hostLink();
    let ok = false;
    const tx = o => { if (ws.readyState === 1) ws.send(JSON.stringify(o)); };
    ws.onopen = () => tx({ t: 'host' });
    ws.onmessage = e => {
      let m; try { m = JSON.parse(e.data); } catch (x) { return; }
      if (m.t === 'hosted') { L.code = m.code; ok = true; res(L); }
      else if (m.t === 'join') L.onjoin(m.id);
      else if (m.t === 'leave') L.onleave(m.id);
      else if (m.t === 'm') L.onmsg(m.from, m.d);
    };
    ws.onerror = () => { if (!ok) rej(new Error('ws')); };
    ws.onclose = () => { if (!ok) rej(new Error('ws')); else L.onclose(); };
    L.toOne = (id, d) => tx({ t: 'm', to: id, d });
    L.toAll = d => tx({ t: 'm', to: 0, d });
    L.close = () => { ws.onclose = null; ws.close(); };
  });

  PG.wsJoin = (url, code) => new Promise((res, rej) => {
    const ws = new WebSocket(url), L = guestLink();
    let ok = false;
    const tx = o => { if (ws.readyState === 1) ws.send(JSON.stringify(o)); };
    ws.onopen = () => tx({ t: 'join', code: String(code).toUpperCase() });
    ws.onmessage = e => {
      let m; try { m = JSON.parse(e.data); } catch (x) { return; }
      if (m.t === 'joined') { ok = true; res(L); }
      else if (m.t === 'err') { rej(new Error('noroom')); ws.close(); }
      else if (m.t === 'm') L.onmsg(m.d);
      else if (m.t === 'closed') { L.onclose(); ws.onclose = null; ws.close(); }
    };
    ws.onerror = () => { if (!ok) rej(new Error('ws')); };
    ws.onclose = () => { if (!ok) rej(new Error('ws')); else L.onclose(); };
    L.send = d => tx({ t: 'm', d });
    L.close = () => { ws.onclose = null; ws.close(); };
  });

  /* ── WebRTC через PeerJS ── */
  const loadPeer = () => G.Peer ? Promise.resolve() : new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = PG.PEER_URL; s.onload = () => res(); s.onerror = () => rej(new Error('lib'));
    document.head.appendChild(s);
  });

  PG.peerHost = async () => {
    await loadPeer();
    for (let attempt = 0; attempt < 4; attempt++) {
      try { return await peerHostOnce(PG.mkCode()); }
      catch (e) { if (e.message !== 'taken') throw e; }
    }
    throw new Error('taken');
  };
  function peerHostOnce(code) {
    return new Promise((res, rej) => {
      const peer = new G.Peer(PG.PEER_PFX + code), L = hostLink(), conns = {};
      let n = 0, ok = false;
      const to = setTimeout(() => { if (!ok) { rej(new Error('timeout')); peer.destroy(); } }, 15000);
      peer.on('open', () => { ok = true; clearTimeout(to); L.code = code; res(L); });
      peer.on('error', e => {
        if (!ok) { clearTimeout(to); rej(new Error(e && e.type === 'unavailable-id' ? 'taken' : 'peer')); peer.destroy(); }
      });
      peer.on('disconnected', () => { try { peer.reconnect(); } catch (e) {} });
      peer.on('connection', c => {
        const id = ++n;
        const gone = () => { if (conns[id]) { delete conns[id]; L.onleave(id); } };
        c.on('open', () => { conns[id] = c; L.onjoin(id); });
        c.on('data', d => L.onmsg(id, d));
        c.on('close', gone); c.on('error', gone);
      });
      L.toOne = (id, d) => { const c = conns[id]; if (c && c.open) c.send(d); };
      L.toAll = d => { for (const id in conns) if (conns[id].open) conns[id].send(d); };
      L.close = () => peer.destroy();
    });
  }

  PG.peerJoin = async code => {
    await loadPeer();
    return new Promise((res, rej) => {
      const peer = new G.Peer(), L = guestLink();
      let ok = false;
      const fail = why => { if (!ok) { ok = true; clearTimeout(to); rej(new Error(why)); peer.destroy(); } };
      const to = setTimeout(() => fail('timeout'), 20000);
      peer.on('error', e => fail(e && e.type === 'peer-unavailable' ? 'noroom' : 'peer'));
      peer.on('open', () => {
        const c = peer.connect(PG.PEER_PFX + String(code).toUpperCase(), { reliable: true, serialization: 'json' });
        c.on('open', () => { if (ok) return; ok = true; clearTimeout(to); res(L); });
        c.on('data', d => L.onmsg(d));
        c.on('close', () => L.onclose());
        c.on('error', () => L.onclose());
        L.send = d => { if (c.open) c.send(d); };
      });
      L.send = () => {};
      L.close = () => peer.destroy();
    });
  };

  /* ── петля для тестов: всё в одном процессе, сообщения проходят через JSON ── */
  PG.loopHub = () => {
    const L = Object.assign(hostLink(), { code: 'TEST' }), guests = {};
    let n = 0;
    const cp = o => JSON.parse(JSON.stringify(o));
    L.toOne = (id, d) => { if (guests[id]) guests[id].onmsg(cp(d)); };
    L.toAll = d => { for (const id in guests) guests[id].onmsg(cp(d)); };
    L.close = () => { for (const id in guests) guests[id].onclose(); };
    return {
      host: L,
      join() {
        const id = ++n, g = guestLink();
        g.send = d => L.onmsg(id, cp(d));
        g.close = () => { delete guests[id]; L.onleave(id); };
        guests[id] = g; L.onjoin(id);
        return g;
      },
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);
