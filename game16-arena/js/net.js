/* Треш-Арена: сеть. Ведущий считает игру, гости шлют ввод. Транспорты: WebRTC через PeerJS (интернет) и петля для тестов.
   Ведущий получает link { code, toOne(id,obj), toAll(obj), close(), onjoin(id), onleave(id), onmsg(id,obj), onclose() }
   Гость получает    link { send(obj), close(), onmsg(obj), onclose() } */
(function (G) {
  'use strict';
  const AR = G.AR = G.AR || {};
  const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  AR.mkCode = () => { let s = ''; for (let i = 0; i < 4; i++) s += ABC[Math.random() * ABC.length | 0]; return s; };
  AR.PEER_URL = 'vendor/peerjs.min.js';
  AR.PEER_PFX = 'trash-arena-v1-';
  const hostLink = () => ({ code: '', onjoin() {}, onleave() {}, onmsg() {}, onclose() {} });
  const guestLink = () => ({ onmsg() {}, onclose() {} });
  AR.nullLink = () => Object.assign(hostLink(), { code: '', toOne() {}, toAll() {}, close() {} });

  const loadPeer = () => G.Peer ? Promise.resolve() : new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = AR.PEER_URL; s.onload = () => res(); s.onerror = () => rej(new Error('lib')); document.head.appendChild(s);
  });
  AR.peerHost = async () => {
    await loadPeer();
    for (let a = 0; a < 4; a++) { try { return await hostOnce(AR.mkCode()); } catch (e) { if (e.message !== 'taken') throw e; } }
    throw new Error('taken');
  };
  function hostOnce(code) {
    return new Promise((res, rej) => {
      const peer = new G.Peer(AR.PEER_PFX + code), L = hostLink(), conns = {};
      let n = 0, ok = false;
      const to = setTimeout(() => { if (!ok) { rej(new Error('timeout')); peer.destroy(); } }, 15000);
      peer.on('open', () => { ok = true; clearTimeout(to); L.code = code; res(L); });
      peer.on('error', e => { if (!ok) { clearTimeout(to); rej(new Error(e && e.type === 'unavailable-id' ? 'taken' : 'peer')); peer.destroy(); } });
      peer.on('disconnected', () => { try { peer.reconnect(); } catch (e) {} });
      peer.on('connection', c => {
        const id = ++n;
        const gone = () => { if (conns[id]) { delete conns[id]; L.onleave(id); } };
        c.on('open', () => { conns[id] = c; L.onjoin(id); });
        c.on('data', d => L.onmsg(id, d)); c.on('close', gone); c.on('error', gone);
      });
      L.toOne = (id, d) => { const c = conns[id]; if (c && c.open) c.send(d); };
      L.toAll = d => { for (const id in conns) if (conns[id].open) conns[id].send(d); };
      L.close = () => peer.destroy();
    });
  }
  AR.peerJoin = async code => {
    await loadPeer();
    return new Promise((res, rej) => {
      const peer = new G.Peer(), L = guestLink();
      let ok = false;
      const fail = why => { if (!ok) { ok = true; clearTimeout(to); rej(new Error(why)); peer.destroy(); } };
      const to = setTimeout(() => fail('timeout'), 20000);
      peer.on('error', e => fail(e && e.type === 'peer-unavailable' ? 'noroom' : 'peer'));
      peer.on('open', () => {
        const c = peer.connect(AR.PEER_PFX + String(code).toUpperCase(), { reliable: true, serialization: 'json' });
        c.on('open', () => { if (ok) return; ok = true; clearTimeout(to); res(L); });
        c.on('data', d => L.onmsg(d)); c.on('close', () => L.onclose()); c.on('error', () => L.onclose());
        L.send = d => { if (c.open) c.send(d); };
      });
      L.send = () => {}; L.close = () => peer.destroy();
    });
  };
  /* петля для тестов: сообщения проходят через JSON */
  AR.loopHub = () => {
    const L = Object.assign(hostLink(), { code: 'TEST' }), guests = {}; let n = 0;
    const cp = o => JSON.parse(JSON.stringify(o));
    L.toOne = (id, d) => { if (guests[id]) guests[id].onmsg(cp(d)); };
    L.toAll = d => { for (const id in guests) guests[id].onmsg(cp(d)); };
    L.close = () => { for (const id in guests) guests[id].onclose(); };
    return { host: L, join() { const id = ++n, g = guestLink(); g.send = d => L.onmsg(id, cp(d)); g.close = () => { delete guests[id]; L.onleave(id); }; guests[id] = g; L.onjoin(id); return g; } };
  };
})(typeof window !== 'undefined' ? window : globalThis);
