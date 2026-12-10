/* Треш-Арена: вся игровая логика без DOM. Считает только ведущий, гости получают снимки.
   Два режима: 'dm' (каждый сам за себя) и 'pve' (вместе против волн слаймов).
   Ввод игрока: { mx, mz, yaw, pitch, fire, jh, jc, ac, dc, dv } (jc/ac/dc: счётчики нажатий, чтобы нажатие не терялось между пакетами). */
(function (G) {
  'use strict';
  const AR = G.AR = G.AR || {};
  const C = { G: 26, JUMP: 9.2, JUMP2: 9, SPEED: 7, SPRINT: 10.5, R: 0.45, H: 1.8, EYE: 1.55, RESPAWN: 1.8, INV: 2 };
  AR.C = C;

  /* Все игроки одинаковы: 100 здоровья, одни и те же способности. Герой = только внешний вид (скин). */
  /* Скины: все бойцы одинаковые, отличается только модель. model это файл models/chars/<model>.glb, col это цвет скина в меню. */
  AR.HEROES = [{ id: 'alien', name: 'Пришелец', model: 'character-alien', col: '#a06bff' }, { id: 'robot', name: 'Робот', model: 'character-robot', col: '#8f9bff' }, { id: 'zombie', name: 'Зомби', model: 'character-zombie', col: '#3fd07a' }, { id: 'knight', name: 'Рыцарь', model: 'character-knight', col: '#9aa0ff' },
    { id: 'pirate', name: 'Пират', model: 'character-male-g', col: '#7b6cff' }, { id: 'soldier', name: 'Солдат', model: 'character-soldier', col: '#2fbf8a' }, { id: 'red', name: 'Рыжая', model: 'character-female-b', col: '#ff8a3c' }, { id: 'cop', name: 'Коп', model: 'character-male-c', col: '#3d7bff' }];
  AR.AB = [{ name: 'Слайд', cd: 0.5, key: 'Ctrl' }, { name: 'Бег по стене', cd: 1.4, key: 'у стены' }, { name: 'Джетпак', cd: 10, key: 'Q' }];
  AR.PRICE = { 1: 40, 2: 70, 3: 55, 4: 35, 5: 45, 6: 30, 7: 75, 8: 25, hp: 20, ar: 30, jp: 45 };
  AR.MAXAMMO = { 1: 16, 2: 8, 3: 180, 4: 12, 5: 10, 6: 18, 7: 12, 8: 6 };

  // kind: pellet (летит прямо, урон при попадании), bounce (прыгает и взрывается), boom (взрыв при касании), beam (мгновенный луч)
  AR.W = [
    { id: 0, name: 'Пиу-пиу', kind: 'pellet', dmg: 11, rate: 5, ammo: 0, speed: 48, life: 1.2, grav: 0, rng: 40 },
    { id: 1, name: 'Кото-пушка', kind: 'bounce', dmg: 42, splash: 3.6, knock: 16, rate: 1.4, ammo: 8, speed: 26, life: 3, grav: 12, bounce: 2, rng: 24 },
    { id: 2, name: 'Унитаз-бомба', kind: 'boom', dmg: 75, splash: 5, knock: 22, rate: 0.9, ammo: 4, speed: 20, life: 3, grav: 16, rng: 20 },
    { id: 3, name: 'Лазер Зорга', kind: 'beam', dmg: 6, rate: 12, ammo: 90, range: 45, rng: 32 },
    { id: 4, name: 'Антигравитатор', kind: 'boom', fx: 'anti', dmg: 0, splash: 4, knock: 4, rate: 1.2, ammo: 6, speed: 30, life: 2, grav: 0, rng: 22 },
    { id: 5, name: 'Телепушка', kind: 'swap', dmg: 0, rate: 1, ammo: 5, speed: 40, life: 1.6, grav: 0, rng: 26 },
    { id: 6, name: 'Селёдкомёт', kind: 'pellet', pellets: 7, spread: 0.1, dmg: 9, knock: 4, rate: 1.3, ammo: 9, speed: 40, life: 0.5, grav: 6, rng: 14 },
    { id: 7, name: 'Арбузомёт', kind: 'boom', dmg: 58, splash: 4.2, knock: 20, rate: 1.1, ammo: 6, speed: 30, life: 4, grav: 0, rng: 30 },
    { id: 8, name: 'Диско-шар', kind: 'bounce', fx: 'dance', dmg: 0, splash: 6, knock: 2, rate: 0.7, ammo: 3, speed: 18, life: 1.3, grav: 18, bounce: 1, fuse: true, rng: 14 },
    { id: 9, name: 'Слизь', kind: 'boom', dmg: 12, splash: 1.8, knock: 6, rate: 1, ammo: 0, speed: 16, life: 3, grav: 6, rng: 20 },
  ];
  AR.ITEMS = ['Пицца', 'Энергетик', 'Прыгучие ботинки', 'Крышка от бака', 'Лунная гравитация', 'КВАД: двойной урон', 'Джетпак'];

  // типы слизней: hp, радиус, скорость прыжка, урон касанием
  AR.MOBS = [
    { name: 'Слизняк', hp: 34, r: 0.55, sp: 4.6, dmg: 9, pts: 1 },
    { name: 'Желейный', hp: 80, r: 0.9, sp: 3.8, dmg: 14, pts: 2, split: 2 },
    { name: 'Плевун', hp: 46, r: 0.6, sp: 3.6, dmg: 7, pts: 2, ranged: 1 },
    { name: 'Громила', hp: 260, r: 1.4, sp: 3.0, dmg: 24, pts: 5 },
    { name: 'Король слизи', hp: 1600, r: 2.5, sp: 2.6, dmg: 35, pts: 30, boss: 1 },
  ];

  const q = v => Math.round(v * 100) / 100;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = a => a[(Math.random() * a.length) | 0];
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  AR.clamp = clamp;

  /* ── геометрия ── */
  function segBox(ax, ay, az, bx, by, bz, b) {
    const o = [ax, ay, az], d = [bx - ax, by - ay, bz - az], mn = [b.x0, b.y0, b.z0], mx = [b.x1, b.y1, b.z1];
    let tmin = 0, tmax = 1, ni = -1, ns = 0;
    for (let i = 0; i < 3; i++) {
      if (Math.abs(d[i]) < 1e-9) { if (o[i] < mn[i] || o[i] > mx[i]) return null; continue; }
      let t1 = (mn[i] - o[i]) / d[i], t2 = (mx[i] - o[i]) / d[i], s = -1;
      if (t1 > t2) { const k = t1; t1 = t2; t2 = k; s = 1; }
      if (t1 > tmin) { tmin = t1; ni = i; ns = s; }
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return null;
    }
    return { t: tmin, ni, ns };
  }
  function segSph(ax, ay, az, bx, by, bz, cx, cy, cz, r) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, fx = ax - cx, fy = ay - cy, fz = az - cz;
    const A = dx * dx + dy * dy + dz * dz, Bq = 2 * (fx * dx + fy * dy + fz * dz), Cq = fx * fx + fy * fy + fz * fz - r * r;
    if (Cq <= 0) return 0;
    if (A < 1e-9) return -1;
    const disc = Bq * Bq - 4 * A * Cq;
    if (disc < 0) return -1;
    const t = (-Bq - Math.sqrt(disc)) / (2 * A);
    return t >= 0 && t <= 1 ? t : -1;
  }
  AR.segBox = segBox; AR.segSph = segSph;
  const ov = (b, o, r, h) => b.x + r > o.x0 && b.x - r < o.x1 && b.z + r > o.z0 && b.z - r < o.z1 && b.y + h > o.y0 && b.y < o.y1 - 1e-4;

  /* ── Мир ── */
  class Sim {
    constructor(mapId, opts) {
      this.map = AR.makeMap(mapId); this.mapId = mapId;
      this.opts = Object.assign({ mode: 'dm', limit: 20, time: 300 }, opts || {});
      this.mode = this.opts.mode;
      this.players = new Map(); this.proj = []; this.props = []; this.mobs = []; this.pk = []; this.ev = [];
      this.tick = 0; this.t = 0; this.nid = 1; this.phase = 'play';
      this.timeLeft = this.mode === 'dm' ? this.opts.time : 0;
      this.chaos = null; this.chaosT = 25 + Math.random() * 10; this.rainT = 0;
      this.endT = 0; this.board = null; this.result = '';
      this.wave = 0; this.queue = []; this.spawnT = 0; this.breakT = 4; this.inBreak = true; this.lives = 6; this.bossT = 0; this.lastWave = 0;
      this.map.props.forEach(p => this.addProp(p.x, p.y, p.z, p.t));
      this.drops = []; this.dropT = 0.5; this.firstDrops = 4;
    }
    emit(e) { this.ev.push(e); }
    /* ── ящики, падающие с неба в случайные места ── */
    spawnDrop(code, fall) {
      const bs = this.map.boxes.filter(b => (b.x1 - b.x0) * (b.z1 - b.z0) >= 12 && b.y1 > this.map.kill + 6);
      let tot = 0; bs.forEach(b => tot += (b.x1 - b.x0) * (b.z1 - b.z0));
      for (let t = 0; t < 14; t++) {
        let r = Math.random() * tot, b = bs[0]; for (const c of bs) { r -= (c.x1 - c.x0) * (c.z1 - c.z0); if (r <= 0) { b = c; break; } }
        const x = rnd(b.x0 + 1.2, b.x1 - 1.2), z = rnd(b.z0 + 1.2, b.z1 - 1.2);
        if (this.map.boxes.some(o => o !== b && x > o.x0 - 0.8 && x < o.x1 + 0.8 && z > o.z0 - 0.8 && z < o.z1 + 0.8 && o.y1 > b.y1 - 0.9)) continue;
        if (this.drops.some(d => Math.hypot(d.x - x, d.z - z) < 4)) continue;
        if (code == null) { const r2 = Math.random(); code = r2 < 0.36 ? pick([1, 1, 2, 2, 3, 3, 4, 5, 6, 6, 7, 7, 8, 8]) : r2 < 0.53 ? 100 : r2 < 0.64 ? 103 : r2 < 0.71 ? 101 : r2 < 0.78 ? 102 : r2 < 0.83 ? 104 : r2 < 0.91 ? 105 : 106; }
        const d = { id: this.nid++, x, y: b.y1, z, code, fall: fall == null ? 1.7 : fall, ttl: 45 };
        this.drops.push(d); return d;
      }
      return null;
    }
    stepDrops(dt) {
      for (const d of this.drops) { if (d.fall > 0) { d.fall -= dt; if (d.fall <= 0) this.emit({ e: 'drop', x: q(d.x), y: q(d.y), z: q(d.z), k: d.code }); } else d.ttl -= dt; }
      this.drops = this.drops.filter(d => d.ttl > 0 && d.y > this.map.kill);
      this.dropT -= dt;
      if (this.dropT <= 0) {
        if (this.firstDrops > 0) { this.firstDrops--; this.dropT = 0.15; this.spawnDrop(null, 0.4 + Math.random() * 0.6); return; }
        this.dropT = this.mode === 'pve' ? rnd(14, 20) : rnd(7, 11);
        if (this.drops.length < (this.mode === 'pve' ? 5 : 6)) this.spawnDrop();
      }
    }
    /* ── магазин ── */
    buy(id, key) {
      const p = this.players.get(id); if (!p || !p.alive || this.phase !== 'play') return false;
      const price = AR.PRICE[key]; if (price == null || p.coins < price) return false;
      if (key === 'jp') { if (p.fuel >= 95) return false; p.fuel = 100; }
      else if (key === 'hp') { if (p.hp >= p.maxhp) return false; p.hp = Math.min(p.maxhp, p.hp + 50); }
      else if (key === 'ar') { if (p.shield >= 100) return false; p.shield = Math.min(100, p.shield + 50); }
      else { const w = key | 0, W = AR.W[w]; if (!W || !AR.PRICE[w]) return false; this.giveWeapon(p, w, W.ammo); }
      p.coins -= price; this.emit({ e: 'buy', i: id, k: key }); return true;
    }
    giveWeapon(p, w, ammo) {
      const had = p.bag[w] > 0;
      p.bag[w] = Math.min(AR.MAXAMMO[w] || 99, (p.bag[w] || 0) + ammo);
      if (!had && (p.cur === 0 || AR.W[w].dmg > AR.W[p.cur].dmg)) p.cur = w;
    }
    addCoins(p, n) { if (p) p.coins = Math.min(999, p.coins + n); }
    /* ── игроки ── */
    addPlayer(id, name, skin, bot) {
      const p = { id, name, hero: skin | 0, bot: !!bot, team: this.mode === 'pve' ? 1 : id, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0,
        hp: 100, maxhp: 100, alive: false, respawnT: 0.2, inv: 0, ground: false, bag: { 0: 1 }, cur: 0, coins: 60, coinT: 0, cd: 0, cdA: [0, 0, 0], hoverT: 0, dashT: 0, quad: 0, slide: false, slideCd: 0, fuel: 0, wrT: 1.4, wall: null, wjCd: 0, mantle: 0, mtCd: 0, jet: false, wrun: false,
        anti: 0, speedT: 0, bootsT: 0, moonT: 0, shield: 0, dance: 0, emote: 0, forced: false, kills: 0, deaths: 0, last: null, padCd: 0, teleCd: 0, streak: 0, dmgDone: 0,
        in: { mx: 0, mz: 0, yaw: 0, pitch: 0, fire: 0, jh: 0, jc: 0, a1: 0, a2: 0, a3: 0, dc: 0, dv: 0, sc: 0, sv: 0 }, seen: { jc: 0, a1: 0, a2: 0, a3: 0, dc: 0, sc: 0 }, ai: null };
      this.players.set(id, p);
      return p;
    }
    removePlayer(id) { this.players.delete(id); }
    /* ввод гостя встаёт в очередь: один пакет на один шаг мира, чтобы предсказание у гостя совпадало с ведущим */
    pushInput(id, i) { const p = this.players.get(id); if (!p) return; const Q = p.inQ || (p.inQ = []); Q.push(i); if (Q.length > 10) Q.splice(0, Q.length - 4); }
    setInput(id, i) {
      const p = this.players.get(id); if (!p) return;
      const o = p.in;
      o.mx = clamp(+i.mx || 0, -1, 1); o.mz = clamp(+i.mz || 0, -1, 1); o.yaw = +i.yaw || 0; o.pitch = clamp(+i.pitch || 0, -1.5, 1.5);
      o.q = i.q | 0; o.sl = i.sl ? 1 : 0; o.sp = i.sp ? 1 : 0; o.jt = i.jt ? 1 : 0; o.fire = i.fire ? 1 : 0; o.jh = i.jh ? 1 : 0; o.jc = i.jc | 0; o.a1 = i.a1 | 0; o.a2 = i.a2 | 0; o.a3 = i.a3 | 0; o.dc = i.dc | 0; o.dv = i.dv | 0; o.sc = i.sc | 0; o.sv = i.sv | 0;
    }
    spawnPoint(p) {
      const sp = this.map.spawns; let best = null, bd = -1;
      for (let k = 0; k < 6; k++) {
        const s = pick(sp); let md = 1e9;
        for (const o of this.players.values()) if (o !== p && o.alive && (this.mode === 'dm' || o.team !== p.team ? true : false)) md = Math.min(md, Math.hypot(o.x - s.x, o.z - s.z, (o.y - s.y) * 0.5));
        for (const m of this.mobs) md = Math.min(md, Math.hypot(m.x - s.x, m.z - s.z));
        if (md > bd) { bd = md; best = s; }
      }
      return best;
    }
    respawn(p) {
      const s = this.spawnPoint(p);
      p.x = s.x + rnd(-1, 1); p.y = s.y + 0.1; p.z = s.z + rnd(-1, 1);
      p.vx = p.vy = p.vz = 0; p.maxhp = 100; p.hp = 100; p.alive = true; p.inv = C.INV; p.bag = { 0: 1 }; p.cur = 0; p.anti = 0; p.dance = 0; p.hoverT = 0; p.dashT = 0; p.cdA = [0, 0, 0]; p.slide = false; p.slideCd = 0; p.fuel = 0; p.wrT = 1.4; p.wall = null; p.wjCd = 0; p.mantle = 0; p.mtCd = 0; p.jet = false; p.wrun = false;
      p.shield = 0; p.speedT = p.bootsT = p.moonT = p.quad = 0; p.last = null; p.cd = 0.3;
      if (p.bot) for (let k = 0; k < 3; k++) { const w = 1 + ((Math.random() * 8) | 0); if (Math.random() < 0.6 && p.coins >= AR.PRICE[w]) { p.coins -= AR.PRICE[w]; this.giveWeapon(p, w, AR.W[w].ammo); } }
      if (p.bot && p.coins >= 110 && Math.random() < 0.3) { p.coins -= AR.PRICE.jp; p.fuel = 100; }
      this.emit({ e: 'spawn', i: p.id, x: q(p.x), y: q(p.y), z: q(p.z) });
    }
    /* ── пропы ── */
    addProp(x, y, z, t, hot) {
      const R = [0.55, 0.6, 0.62, 0.5, 0.42, 0.6, 0.5][t % 7];
      const pr = { id: this.nid++, t: t % 7, r: R, x, y, z, vx: 0, vy: 0, vz: 0, home: { x, y, z }, by: 0, hot: !!hot, hitCd: 0 };
      this.props.push(pr); return pr;
    }
    /* ── урон ── */
    hostile(a, b) { return a !== b; }
    hurt(v, dmg, byId, wid, dx, dy, dz, knock, isMob) {
      if (isMob) return this.hurtMob(v, dmg, byId, wid, dx, dy, dz, knock);
      if (!v.alive || v.inv > 0) return;
      const by = this.players.get(byId);
      if (v.dance > 0) dmg *= 1.5;
      if (by && by.quad > 0) dmg *= 2;
      if (v.shield > 0 && dmg > 0) { const a = Math.min(v.shield, dmg); v.shield -= a; dmg -= a; }
      if (knock) { v.vx += dx * knock; v.vy += dy * knock + knock * 0.15; v.vz += dz * knock; v.ground = false; }
      if (dmg <= 0) return;
      v.hp -= dmg; if (by && by !== v) { by.dmgDone += dmg; v.last = { by: byId, t: 4, w: wid }; }
      this.emit({ e: 'hit', i: v.id, by: byId, d: Math.round(dmg), x: q(v.x), y: q(v.y + 1.8), z: q(v.z) });
      if (v.hp <= 0) this.kill(v, byId, wid);
    }
    kill(v, byId, wid) {
      v.alive = false; v.hp = 0; v.deaths++; v.dance = 0; v.streak = 0; v.bag = { 0: 1 }; v.cur = 0; v.quad = 0;
      v.respawnT = this.mode === 'pve' ? 4 : C.RESPAWN;
      const k = this.players.get(byId);
      if (this.mode === 'pve') { this.lives = Math.max(0, this.lives - 1); }
      else if (k && k !== v) { k.kills++; k.streak++; this.addCoins(k, 25 + Math.min(4, k.streak) * 5); }
      this.emit({ e: 'kill', v: v.id, k: byId, w: wid, x: q(v.x), y: q(v.y + 1), z: q(v.z), vx: q(v.vx), vy: q(v.vy), vz: q(v.vz), st: k ? k.streak : 0 });
      if (this.mode === 'dm' && k && k.kills >= this.opts.limit) this.finish();
    }
    hurtMob(m, dmg, byId, wid, dx, dy, dz, knock) {
      if (m.hp <= 0) return;
      m.hp -= dmg; if (knock) { m.vx += dx * knock / (1 + m.r); m.vy += (dy * knock + knock * 0.2) / (1 + m.r); m.vz += dz * knock / (1 + m.r); m.ground = false; }
      m.flash = 0.12;
      const by = this.players.get(byId); if (by) by.dmgDone += dmg;
      this.emit({ e: 'hit', m: m.id, by: byId, d: Math.round(dmg), x: q(m.x), y: q(m.y + m.r * 2), z: q(m.z) });
      if (m.hp <= 0) {
        const T = AR.MOBS[m.t];
        if (by) { by.kills += T.pts; this.addCoins(by, T.pts * 6); }
        this.emit({ e: 'mobdie', m: m.id, t: m.t, x: q(m.x), y: q(m.y + m.r), z: q(m.z), r: m.r });
        if (T.split) for (let k = 0; k < T.split; k++) this.addMob(0, m.x + rnd(-.6, .6), m.y + .5, m.z + rnd(-.6, .6), 0.7, true);
      }
    }
    explode(x, y, z, r, dmg, knock, owner, wid, fx, team) {
      this.emit({ e: 'boom', x: q(x), y: q(y), z: q(z), r, w: wid, fx: fx || '' });
      const own = this.players.get(owner);
      for (const p of this.players.values()) {
        if (!p.alive) continue;
        const cx = p.x, cy = p.y + 0.9, cz = p.z, d = Math.hypot(cx - x, cy - y, cz - z);
        if (d > r + 0.5) continue;
        const f = clamp(1 - d / (r + 0.5), 0.15, 1), L = d || 1, ex = (cx - x) / L, ey = (cy - y) / L, ez = (cz - z) / L;
        const self = p.id === owner, foe = this.mode === 'dm' ? !self : p.team !== team;
        if (fx === 'anti') { if (foe || self) p.anti = 4; if (foe) this.emit({ e: 'fx', k: 'anti', i: p.id }); continue; }
        if (fx === 'dance') { if (!self || true) { p.dance = 4; p.forced = true; p.emote = 1 + ((Math.random() * 4) | 0); } continue; }
        if (foe) this.hurt(p, dmg * f, owner, wid, ex, ey, ez, knock * f);
        else if (self) this.hurt(p, dmg * f * 0.4, owner, wid, ex, ey, ez, knock * f * 1.1);
        else { p.vx += ex * knock * f * 0.5; p.vy += ey * knock * f * 0.5; p.vz += ez * knock * f * 0.5; p.ground = false; }
      }
      if (team !== 2) for (const m of this.mobs) {
        if (m.hp <= 0) continue;
        const d = Math.hypot(m.x - x, m.y + m.r - y, m.z - z) - m.r; if (d > r) continue;
        const f = clamp(1 - d / r, 0.2, 1), L = Math.hypot(m.x - x, m.y + m.r - y, m.z - z) || 1;
        if (fx === 'anti') { m.anti = 3; continue; } if (fx === 'dance') { m.stun = 3; continue; }
        this.hurtMob(m, dmg * f, owner, wid, (m.x - x) / L, (m.y + m.r - y) / L, (m.z - z) / L, knock * f);
      }
      for (const pr of this.props) {
        const d = Math.hypot(pr.x - x, pr.y - y, pr.z - z); if (d > r + 1) continue;
        const f = clamp(1 - d / (r + 1), 0.2, 1) * (fx === 'anti' ? 0.3 : 1), L = d || 1;
        pr.vx += (pr.x - x) / L * (knock + 6) * f; pr.vy += ((pr.y - y) / L * (knock + 6) + 6) * f; pr.vz += (pr.z - z) / L * (knock + 6) * f; pr.by = owner; pr.hot = true;
        if (fx === 'anti') pr.anti = 5;
      }
    }
    /* ── стрельба ── */
    aimDir(p) {
      const cp = Math.cos(p.in.pitch), dx = -Math.sin(p.in.yaw) * cp, dy = Math.sin(p.in.pitch), dz = -Math.cos(p.in.yaw) * cp;
      return [dx, dy, dz];
    }
    rayWorld(ax, ay, az, dx, dy, dz, len) {
      let best = len;
      for (const b of this.map.boxes) { const h = segBox(ax, ay, az, ax + dx * len, ay + dy * len, az + dz * len, b); if (h && h.t * len < best) best = h.t * len; }
      return best;
    }
    fire(p) {
      const w = AR.W[p.cur], turbo = this.chaos && this.chaos.id === 3;
      p.cd = 1 / (w.rate * (turbo ? 1.4 : 1));
      if (w.ammo) { p.bag[w.id]--; if (p.bag[w.id] <= 0) { delete p.bag[w.id]; this.bestWeapon(p); this.emit({ e: 'empty', i: p.id }); } }
      const [dx, dy, dz] = this.aimDir(p), ex = p.x, ey = p.y + C.EYE, ez = p.z;
      const rx = Math.cos(p.in.yaw), rz = -Math.sin(p.in.yaw); // вправо от взгляда
      const mx = ex + rx * 0.4 + dx * 0.8, my = ey - 0.2 + dy * 0.8, mz = ez + rz * 0.4 + dz * 0.8;
      const d = Math.min(60, this.rayWorld(ex, ey, ez, dx, dy, dz, 60) - 0.1);
      const tx = ex + dx * Math.max(d, 4), ty = ey + dy * Math.max(d, 4), tz = ez + dz * Math.max(d, 4);
      let sx = tx - mx, sy = ty - my, sz = tz - mz; const L = Math.hypot(sx, sy, sz) || 1; sx /= L; sy /= L; sz /= L;
      this.emit({ e: 'shot', i: p.id, w: w.id, x: q(mx), y: q(my), z: q(mz), dx: q(sx), dy: q(sy), dz: q(sz) });
      if (w.kind === 'beam') return this.beam(p, w, mx, my, mz, sx, sy, sz);
      const n = w.pellets || 1;
      for (let k = 0; k < n; k++) {
        let vx = sx, vy = sy, vz = sz;
        if (w.spread) { vx += rnd(-w.spread, w.spread); vy += rnd(-w.spread, w.spread); vz += rnd(-w.spread, w.spread); const l = Math.hypot(vx, vy, vz); vx /= l; vy /= l; vz /= l; }
        this.proj.push({ id: this.nid++, w: w.id, owner: p.id, team: p.team, x: mx, y: my, z: mz, vx: vx * w.speed, vy: vy * w.speed, vz: vz * w.speed, life: w.life, bn: w.bounce || 0, rage: p.abT > 0 && p.hero === 4 });
      }
    }
    bestWeapon(p) { let b = 0; for (const k in p.bag) if (p.bag[k] > 0 && AR.W[k].dmg >= AR.W[b].dmg && +k !== 0) b = +k; p.cur = b; }
    beam(p, w, mx, my, mz, dx, dy, dz) {
      const len = this.rayWorld(mx, my, mz, dx, dy, dz, w.range);
      let best = len, hit = null;
      const upd = (t, tgt, mob) => { if (t >= 0) { const d = best * t; if (d < best) { best = d; hit = { tgt, mob }; } } };
      const far = () => [mx + dx * best, my + dy * best, mz + dz * best];
      for (const o of this.players.values()) if (o.alive && o !== p && (this.mode === 'dm' || o.team !== p.team)) { const e = far(); upd(segSph(mx, my, mz, e[0], e[1], e[2], o.x, o.y + 1.2, o.z, 0.75), o, false); }
      for (const m of this.mobs) if (m.hp > 0) { const e = far(); upd(segSph(mx, my, mz, e[0], e[1], e[2], m.x, m.y + m.r, m.z, m.r + 0.2), m, true); }
      const ex = mx + dx * best, ey = my + dy * best, ez = mz + dz * best;
      this.emit({ e: 'beam', i: p.id, x: q(mx), y: q(my), z: q(mz), x2: q(ex), y2: q(ey), z2: q(ez), h: hit ? 1 : 0 });
      if (hit) this.hurt(hit.tgt, w.dmg, p.id, w.id, dx, dy, dz, 1.2, hit.mob);
      for (const pr of this.props) if (Math.hypot(pr.x - ex, pr.y - ey, pr.z - ez) < pr.r + 0.3) { pr.vx += dx * 4; pr.vy += 3; pr.vz += dz * 4; pr.by = p.id; }
    }
    ability() {}
    /* стена рядом (нормаль наружу) или null */
    wallProbe(p, h) {
      const R = C.R + 0.18;
      for (const o of this.map.boxes) {
        if (p.y + h <= o.y0 + 0.4 || p.y >= o.y1 - 0.9) continue; // стена должна быть высокой
        if (p.z > o.z0 - 0.1 && p.z < o.z1 + 0.1) { if (p.x > o.x0 - R && p.x < o.x0 + 0.05) return { nx: -1, nz: 0 }; if (p.x < o.x1 + R && p.x > o.x1 - 0.05) return { nx: 1, nz: 0 }; }
        if (p.x > o.x0 - 0.1 && p.x < o.x1 + 0.1) { if (p.z > o.z0 - R && p.z < o.z0 + 0.05) return { nx: 0, nz: -1 }; if (p.z < o.z1 + R && p.z > o.z1 - 0.05) return { nx: 0, nz: 1 }; }
      }
      return null;
    }
    /* уступ впереди: высота (0.7..2.2) или 0 */
    ledgeAhead(p, dx, dz) {
      let best = 0;
      for (const o of this.map.boxes) {
        const rise = o.y1 - p.y; if (rise < 0.7 || rise > 2.2) continue;
        const px = p.x + dx * 0.75, pz = p.z + dz * 0.75;
        if (px < o.x0 - 0.1 || px > o.x1 + 0.1 || pz < o.z0 - 0.1 || pz > o.z1 + 0.1) continue;
        if (this.map.boxes.some(b => b !== o && ov({ x: px, y: o.y1, z: pz }, b, 0.4, C.H))) continue;
        best = Math.max(best, rise);
      }
      return best;
    }
    /* ── физика тела ── */
    moveBody(b, dt, r, h, stepUp) {
      const bx = this.map.boxes; b.ground = false;
      b.x += b.vx * dt;
      for (const o of bx) if (ov(b, o, r, h)) {
        const rise = o.y1 - b.y;
        if (stepUp && rise > 0 && rise <= 0.62) { b.y = o.y1; }
        else { b.x = b.vx > 0 ? o.x0 - r - 1e-3 : o.x1 + r + 1e-3; b.vx = 0; }
      }
      b.z += b.vz * dt;
      for (const o of bx) if (ov(b, o, r, h)) {
        const rise = o.y1 - b.y;
        if (stepUp && rise > 0 && rise <= 0.62) { b.y = o.y1; }
        else { b.z = b.vz > 0 ? o.z0 - r - 1e-3 : o.z1 + r + 1e-3; b.vz = 0; }
      }
      b.y += b.vy * dt;
      for (const o of bx) if (ov(b, o, r, h)) {
        if (b.vy <= 0) { b.y = o.y1; b.ground = true; } else b.y = o.y0 - h - 1e-3;
        b.vy = 0;
      }
    }
    gmul() { return this.chaos && this.chaos.id === 0 ? 0.35 : 1; }
    stepPlayer(p, dt) {
      if (p.inQ && p.inQ.length) { this.setInput(p.id, p.inQ.shift()); if (p.inQ.length > 3) this.setInput(p.id, p.inQ.shift()); }
      const I = p.in;
      if (!p.alive) {
        if (this.ghost) return;
        p.respawnT -= dt;
        if (p.respawnT <= 0 && (this.mode === 'dm' || this.lives > 0)) this.respawn(p);
        return;
      }
      for (const k of ['inv', 'cd', 'hoverT', 'dashT', 'anti', 'speedT', 'bootsT', 'moonT', 'quad', 'padCd', 'teleCd']) if (p[k] > 0) p[k] -= dt;
      for (const k of ['slideCd', 'wjCd', 'mtCd']) if (p[k] > 0) p[k] -= dt;
      p.coinT += dt; if (p.coinT >= 3) { p.coinT = 0; this.addCoins(p, 1); }
      if (p.dance > 0) { p.dance -= dt; if (p.dance <= 0) p.forced = false; }
      if (p.last) { p.last.t -= dt; if (p.last.t <= 0) p.last = null; }
      const turbo = this.chaos && this.chaos.id === 3;
      // нажатия-счётчики
      const jumpPress = I.jc !== p.seen.jc, dPress = I.dc !== p.seen.dc;
      p.seen.jc = I.jc; p.seen.dc = I.dc;
      if (I.sc !== p.seen.sc) { p.seen.sc = I.sc; if (p.bag[I.sv] > 0) p.cur = I.sv; }
      const mv = Math.hypot(I.mx, I.mz);
      if (dPress && !(p.dance > 0 && p.forced)) { p.dance = 4; p.forced = false; p.emote = 1 + ((I.dv - 1 + 4) % 4); }
      if (p.dance > 0 && !p.forced && (mv > 0.3 || jumpPress || I.fire)) p.dance = 0;
      const locked = p.dance > 0;
      // ходьба и спринт: спринт на Shift, только вперёд и по диагонали
      const fwd = mv > 0.3 ? (I.mx * -Math.sin(I.yaw) + I.mz * -Math.cos(I.yaw)) / mv : 0;
      p.sprint = !!I.sp && fwd > 0.3 && !p.slide;
      let sp = (p.sprint ? C.SPRINT : C.SPEED) * (p.speedT > 0 ? 1.4 : 1) * (turbo ? 1.3 : 1);
      if (locked && p.forced) sp *= 0.25; else if (locked) sp = 0;
      const jv = p.bootsT > 0 ? 1.3 : 1, spd0 = Math.hypot(p.vx, p.vz);
      let jumped = false;
      // слайд на Ctrl: только с разбега (спринт или набранная скорость), катимся по инерции, прыжок из слайда сохраняет скорость
      if (!p.slide && I.sl && !locked && p.ground && p.slideCd <= 0 && spd0 > 8.4) { p.slide = true; const k = Math.min(17, spd0 * 1.12 + 2) / spd0; p.vx *= k; p.vz *= k; this.emit({ e: 'ab', i: p.id, h: 0, x: q(p.x), y: q(p.y), z: q(p.z) }); }
      if (p.slide && (!I.sl || !p.ground && false || spd0 < 3.2 || locked)) { if (!this.map.boxes.some(o => ov(p, o, C.R, C.H))) { p.slide = false; p.slideCd = 0.4; } }
      const hh = p.slide ? 1.0 : C.H;
      // стена: бег по стене и отскок
      p.wall = !p.ground ? this.wallProbe(p, hh) : null;
      const fwdIn = I.mz < -0.2 || Math.hypot(I.mx, I.mz) > 0.3;
      p.wrun = false;
      if (p.ground) { p.wrT = Math.min(1.4, p.wrT + dt * 2); }
      if (p.wall && fwdIn && p.wrT > 0 && p.vy > -9 && spd0 > 4.5 && p.anti <= 0 && !p.jet) { p.wrun = true; p.wrT -= dt; }
      if ((jumpPress || I.jh) && p.ground && !(locked && p.forced) && p.anti <= 0) {
        p.vy = C.JUMP * jv; p.ground = false; jumped = true; if (p.slide) { p.slide = false; p.slideCd = 0.2; const bump = 1.08; p.vx *= bump; p.vz *= bump; }
        this.emit({ e: 'jump', i: p.id, x: q(p.x), y: q(p.y), z: q(p.z), d: 0 });
      } else if (jumpPress && p.wall && !p.ground && p.wjCd <= 0 && !(locked && p.forced)) {
        // прыжок от стены
        const w = p.wall, sp2 = Math.max(9, spd0); p.vx = w.nx * 7 + p.vx * 0.55; p.vz = w.nz * 7 + p.vz * 0.55;
        const n = Math.hypot(p.vx, p.vz) || 1, ks = Math.max(sp2, 10) / n; p.vx *= ks; p.vz *= ks;
        p.vy = C.JUMP * 0.95 * jv; p.wjCd = 0.28; p.wrT = Math.min(1.4, p.wrT + 0.5); p.wrun = false; jumped = true;
        this.emit({ e: 'wjump', i: p.id, x: q(p.x), y: q(p.y + 1), z: q(p.z), nx: p.wall.nx, nz: p.wall.nz });
      } else if (!p.ground && (jumpPress || I.jh) && p.mtCd <= 0 && mv > 0.3 && p.mantle <= 0) {
        // залезть на уступ
        const fx = -Math.sin(I.yaw), fz = -Math.cos(I.yaw), dx = (fx * -I.mz + Math.cos(I.yaw) * I.mx), dz = (fz * -I.mz - Math.sin(I.yaw) * I.mx), dl = Math.hypot(dx, dz) || 1;
        const rise = this.ledgeAhead(p, dx / dl, dz / dl);
        if (rise > 0) { p.mantle = 0.3; p.mantleV = (rise + 0.55) / 0.3; p.mdx = dx / dl; p.mdz = dz / dl; p.mtCd = 0.5; this.emit({ e: 'mantle', i: p.id, x: q(p.x), y: q(p.y), z: q(p.z) }); }
      }
      if (p.mantle > 0) { p.mantle -= dt; p.vy = p.mantleV; p.vx = p.mdx * 3.2; p.vz = p.mdz * 3.2; if (p.mantle <= 0) { p.vy = 3; p.vx = p.mdx * 6; p.vz = p.mdz * 6; } }
      // движение в стиле Quake: трение на земле, ускорение вдоль желаемого направления, в воздухе почти не тормозим
      const wl = Math.max(1, mv), wx = I.mx / wl, wz = I.mz / wl, wish = mv > 0.05 ? sp * Math.min(1, mv) : 0;
      if (p.ground && !jumped) {
        const spd = Math.hypot(p.vx, p.vz);
        if (spd > 0.01 && p.dashT <= 0) { const drop = Math.max(spd, 3) * (p.slide ? 0.5 : 8) * dt, ns = Math.max(0, spd - drop) / spd; p.vx *= ns; p.vz *= ns; }
      }
      if (wish > 0) {
        const wd = Math.hypot(wx, wz) || 1, nx = wx / wd, nz = wz / wd;
        const onG = p.ground || jumped, cap = p.slide ? Math.min(wish, 3) : onG ? wish : Math.min(wish, 2.4), acc = p.slide ? 4 : onG ? 14 : 18;
        const add = cap - (p.vx * nx + p.vz * nz);
        if (add > 0) { const a = Math.min(acc * cap * dt, add); p.vx += nx * a; p.vz += nz * a; }
      }
      if (!p.ground && !jumped) { // воздушное управление: направление полёта плавно тянется к нужному, скорость не теряется
        const spd = Math.hypot(p.vx, p.vz);
        if (wish > 0 && spd > 1) { const t = Math.min(1, 2.6 * dt), dx = p.vx / spd * (1 - t) + wx * t, dz = p.vz / spd * (1 - t) + wz * t, l = Math.hypot(dx, dz) || 1; p.vx = dx / l * spd; p.vz = dz / l * spd; }
        const dr = 1 - 0.02 * dt; p.vx *= dr; p.vz *= dr;
      }
      // гравитация
      let g = C.G * this.gmul() * (p.moonT > 0 ? 0.4 : 1);
      if (p.anti > 0) { p.vy += (6 - p.vy) * Math.min(1, 2.2 * dt); }
      else if (p.mantle > 0) { /* лезем вверх */ }
      else if (I.jt && p.fuel > 0 && !locked) { p.jet = true; p.fuel = Math.max(0, p.fuel - 28 * dt); p.vy = Math.min(p.vy + (p.vy < 0 ? 70 : 40) * dt, 9.5); p.ground = false; }
      else if (p.wrun) { p.vy = Math.max(p.vy - g * 0.12 * dt, -2.2); const w = p.wall, dn = p.vx * w.nx + p.vz * w.nz; p.vx -= w.nx * dn; p.vz -= w.nz * dn; p.vx -= w.nx * 2 * dt; p.vz -= w.nz * 2 * dt; const sp3 = Math.hypot(p.vx, p.vz); if (sp3 < 9 && sp3 > 0.1) { p.vx *= 9 / sp3; p.vz *= 9 / sp3; } }
      else p.vy -= g * dt;
      if (!(I.jt && p.fuel > 0)) p.jet = false;
      if (p.vy < -40) p.vy = -40;
      for (const c of this.map.grav) {
        if (Math.hypot(p.x - c.x, p.z - c.z) < c.r && p.y > c.y0 - 1 && p.y < c.y1) { p.vy = Math.min(p.vy + 70 * dt, 9); if (Math.random() < 0.05) this.emit({ e: 'fx', k: 'up', x: q(p.x), y: q(p.y), z: q(p.z) }); }
      }
      const wasGround = p.ground;
      this.moveBody(p, dt, C.R, hh, true);
      if (p.ground && !wasGround && p.vy === 0) this.emit({ e: 'land', i: p.id, x: q(p.x), y: q(p.y), z: q(p.z) });
      // батуты и телепорты
      if (p.padCd <= 0) for (const pd of this.map.pads) {
        if (Math.hypot(p.x - pd.x, p.z - pd.z) < pd.r && p.y >= pd.y - 0.4 && p.y < pd.y + 1) {
          p.vy = pd.p; if (pd.hx || pd.hz) { p.vx = pd.hx; p.vz = pd.hz; } p.ground = false; p.padCd = 0.5;
          p.padFly = true; this.emit({ e: 'pad', x: q(pd.x), y: q(pd.y), z: q(pd.z), i: p.id }); break;
        }
      }
      if (p.teleCd <= 0) for (const t of this.map.tele) for (let s = 0; s < 2; s++) {
        const a = s ? 3 : 0, b = s ? 0 : 3;
        if (Math.hypot(p.x - t[a], p.z - t[a + 2]) < 1.3 && Math.abs(p.y - t[a + 1]) < 1.5) {
          this.emit({ e: 'tp', x: q(p.x), y: q(p.y + 1), z: q(p.z), x2: q(t[b]), y2: q(t[b + 1] + 1), z2: q(t[b + 2]), i: p.id });
          p.x = t[b]; p.y = t[b + 1] + 0.05; p.z = t[b + 2]; p.teleCd = 1.3; p.vx *= 0.3; p.vz *= 0.3;
        }
      }
      if (p.y < this.map.kill) { if (this.ghost) return; this.emit({ e: 'fall', i: p.id }); this.kill(p, p.last ? p.last.by : 0, p.last ? p.last.w : -3); return; }
      if (I.fire && p.cd <= 0 && !locked) this.fire(p);
      // подбор упавших ящиков
      for (const d of this.drops) {
        if (d.fall > 0) continue;
        if (Math.abs(p.x - d.x) < 1.4 && Math.abs(p.z - d.z) < 1.4 && p.y < d.y + 2.4 && p.y + 1.8 > d.y) {
          if (d.code < 100) this.giveWeapon(p, d.code, AR.W[d.code].ammo);
          else { const it = d.code - 100; if (it === 0) p.hp = Math.min(p.maxhp, p.hp + 50); else if (it === 1) p.speedT = 10; else if (it === 2) p.bootsT = 12; else if (it === 3) p.shield = Math.min(100, p.shield + 50); else if (it === 4) p.moonT = 10; else if (it === 5) p.quad = 12; else if (it === 6) p.fuel = 100; }
          this.emit({ e: 'pick', i: p.id, k: d.code, x: q(d.x), y: q(d.y), z: q(d.z) }); d.ttl = 0;
        }
      }
    }
    /* ── слизни ── */
    addMob(t, x, y, z, hpMul, noQueue) {
      const T = AR.MOBS[t], hp = T.hp * (hpMul || 1) * (1 + 0.1 * this.wave);
      const m = { id: this.nid++, t, x, y, z, vx: 0, vy: 0, vz: 0, hp, maxhp: hp, r: T.r, ground: false, cd: rnd(0.2, 1), hitCd: 0, flash: 0, stun: 0, anti: 0, shoot: rnd(1, 3), yaw: 0 };
      this.mobs.push(m); return m;
    }
    stepMob(m, dt) {
      const T = AR.MOBS[m.t];
      for (const k of ['cd', 'hitCd', 'flash', 'stun', 'anti', 'shoot']) if (m[k] > 0) m[k] -= dt;
      let tg = null, bd = 1e9;
      for (const p of this.players.values()) if (p.alive) { const d = Math.hypot(p.x - m.x, p.z - m.z) + Math.abs(p.y - m.y) * 0.5; if (d < bd) { bd = d; tg = p; } }
      if (m.anti > 0) m.vy += (4 - m.vy) * Math.min(1, 2 * dt); else m.vy -= C.G * 0.9 * this.gmul() * dt;
      if (tg && m.stun <= 0) {
        const dx = tg.x - m.x, dz = tg.z - m.z, L = Math.hypot(dx, dz) || 1; m.yaw = Math.atan2(-dx, -dz);
        if (m.ground && m.cd <= 0) {
          let dir = 1; if (T.ranged) dir = L < 8 ? -1 : L > 13 ? 1 : 0;
          const s = T.sp * (this.wave > 6 ? 1.15 : 1) * (this.chaos && this.chaos.id === 3 ? 1.25 : 1);
          m.vx = dx / L * s * dir * 1.5; m.vz = dz / L * s * dir * 1.5; m.vy = 6 + T.r * 2 + (m.t === 4 ? 3 : 0);
          m.cd = (T.boss ? 1.1 : 0.7) + Math.random() * 0.5; this.emit({ e: 'mobhop', m: m.id, x: q(m.x), y: q(m.y), z: q(m.z) });
        }
        if (T.ranged && m.shoot <= 0 && L < 22) {
          m.shoot = 2.2; const sy = tg.y + 1 - (m.y + m.r), sl = Math.hypot(L, sy) || 1;
          this.proj.push({ id: this.nid++, w: 9, owner: -1, team: 2, x: m.x, y: m.y + m.r * 1.5, z: m.z, vx: dx / sl * 16, vy: sy / sl * 16 + 3, vz: dz / sl * 16, life: 3, bn: 0 });
        }
        if (T.boss) { this.bossT -= dt; if (this.bossT <= 0) { this.bossT = 5; for (let k = 0; k < 2; k++) this.addMob(0, m.x + rnd(-2, 2), m.y + 1, m.z + rnd(-2, 2), 1); this.emit({ e: 'shake', x: q(m.x), y: q(m.y), z: q(m.z) }); } }
      }
      const pv = m.vy;
      this.moveBody(m, dt, m.r, m.r * 2, false);
      if (m.ground) { m.vx *= 0.85; m.vz *= 0.85; if (pv < -8) this.emit({ e: 'mobland', m: m.id, x: q(m.x), y: q(m.y), z: q(m.z), r: m.r }); }
      if (m.y < this.map.kill) { m.hp = 0; m.dead = true; }
      // касание игроков
      if (m.hitCd <= 0 && m.stun <= 0) for (const p of this.players.values()) {
        if (!p.alive || p.inv > 0) continue;
        if (Math.hypot(p.x - m.x, p.z - m.z) < m.r + C.R && p.y < m.y + m.r * 2 && p.y + C.H > m.y) {
          const dx = p.x - m.x, dz = p.z - m.z, L = Math.hypot(dx, dz) || 1; m.hitCd = 0.8;
          this.hurt(p, T.dmg, 0, 9, dx / L, 0.3, dz / L, 8 + m.r * 3); m.yaw = Math.atan2(-dx, -dz);
        }
      }
    }
    startWave() {
      this.wave++; const n = this.wave, Q = [];
      const small = 4 + n * 2; for (let i = 0; i < small; i++) Q.push(0);
      if (n >= 2) for (let i = 0; i < Math.floor(n / 2) + 1; i++) Q.push(1);
      if (n >= 3) for (let i = 0; i < Math.floor(n / 2); i++) Q.push(2);
      if (n >= 4) for (let i = 0; i < Math.floor(n / 3); i++) Q.push(3);
      if (n % 5 === 0) Q.push(4);
      for (let i = Q.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [Q[i], Q[j]] = [Q[j], Q[i]]; }
      if (n % 5 === 0) { const k = Q.indexOf(4); Q.splice(k, 1); Q.unshift(4); }
      this.queue = Q; this.spawnT = 1; this.emit({ e: 'wave', n, boss: n % 5 === 0 ? 1 : 0 });
    }
    stepPve(dt) {
      const alive = this.mobs.filter(m => m.hp > 0).length;
      if (this.queue.length === 0 && alive === 0) {
        if (!this.inBreak) {
          this.inBreak = true; this.breakT = 7; this.emit({ e: 'clear', n: this.wave });
          for (const p of this.players.values()) { if (!p.alive) p.respawnT = 0.5; else p.hp = Math.min(p.maxhp, p.hp + p.maxhp * 0.4); }
          this.lives = Math.min(9, this.lives + 1);
          for (let i = 0; i < 3; i++) this.spawnDrop(null, 0.5 + i * 0.4);
        } else { this.breakT -= dt; if (this.breakT <= 0) { this.inBreak = false; this.startWave(); } }
      } else if (this.queue.length) {
        this.spawnT -= dt;
        if (this.spawnT <= 0 && alive < 16 + this.wave) {
          this.spawnT = Math.max(0.35, 1.0 - this.wave * 0.05);
          const t = this.queue.shift(); let best = null, bd = -1;
          for (let k = 0; k < 5; k++) { const s = pick(this.map.spawns); let md = 1e9; for (const p of this.players.values()) if (p.alive) md = Math.min(md, Math.hypot(p.x - s.x, p.z - s.z)); if (md > bd) { bd = md; best = s; } }
          const m = this.addMob(t, best.x + rnd(-1.5, 1.5), best.y + 0.5, best.z + rnd(-1.5, 1.5), 1);
          this.emit({ e: 'mobspawn', m: m.id, x: q(m.x), y: q(m.y), z: q(m.z), t });
        }
      }
      const living = [...this.players.values()].filter(p => p.alive).length;
      if (this.lives <= 0 && living === 0 && this.phase === 'play') { this.result = 'lose'; this.finish(); }
    }
    finish() {
      if (this.phase !== 'play') return;
      this.phase = 'end'; this.endT = 9;
      const arr = [...this.players.values()].map(p => ({ id: p.id, name: p.name, hero: p.hero, kills: p.kills, deaths: p.deaths, dmg: Math.round(p.dmgDone), bot: p.bot }));
      arr.sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
      this.board = arr;
      this.emit({ e: 'end', mode: this.mode, win: arr[0] ? arr[0].id : 0, wave: this.wave, res: this.result });
    }
    /* ── пропы ── */
    stepProps(dt) {
      for (const pr of this.props) {
        if (pr.hitCd > 0) pr.hitCd -= dt;
        pr.vy -= C.G * 0.85 * this.gmul() * dt * (pr.anti > 0 ? -0.3 : 1); if (pr.anti > 0) pr.anti -= dt;
        for (let s = 0; s < 2; s++) {
          const h = dt / 2; pr.x += pr.vx * h; pr.y += pr.vy * h; pr.z += pr.vz * h;
          for (const b of this.map.boxes) {
            const cx = clamp(pr.x, b.x0, b.x1), cy = clamp(pr.y, b.y0, b.y1), cz = clamp(pr.z, b.z0, b.z1);
            let dx = pr.x - cx, dy = pr.y - cy, dz = pr.z - cz, d = Math.hypot(dx, dy, dz);
            if (d >= pr.r) continue;
            let nx, ny, nz;
            if (d < 1e-6) { nx = 0; ny = 1; nz = 0; d = 0; } else { nx = dx / d; ny = dy / d; nz = dz / d; }
            pr.x += nx * (pr.r - d); pr.y += ny * (pr.r - d); pr.z += nz * (pr.r - d);
            const vn = pr.vx * nx + pr.vy * ny + pr.vz * nz;
            if (vn < 0) { pr.vx -= 1.45 * vn * nx; pr.vy -= 1.45 * vn * ny; pr.vz -= 1.45 * vn * nz; }
            if (ny > 0.5) { pr.vx *= 0.985; pr.vz *= 0.985; if (Math.abs(pr.vy) < 1.2) pr.vy = 0; }
            if (vn < -9 && Math.random() < 0.5) this.emit({ e: 'thud', x: q(pr.x), y: q(pr.y - pr.r), z: q(pr.z), t: pr.t });
          }
        }
        const sp = Math.hypot(pr.vx, pr.vy, pr.vz);
        if (pr.hot && sp < 2.5) pr.hot = false;
        for (const p of this.players.values()) {
          if (!p.alive) continue;
          const dx = p.x - pr.x, dz = p.z - pr.z, dy = p.y + 0.9 - pr.y, d = Math.hypot(dx, dy * 0.7, dz);
          if (d < pr.r + C.R) {
            const L = d || 1;
            if (pr.hot && sp > 8 && pr.hitCd <= 0 && (this.mode === 'dm' ? pr.by !== p.id : true) && pr.by !== -9) {
              pr.hitCd = 0.6; this.hurt(p, Math.min(30, sp * 1.4), pr.by, -4, dx / L, 0.3, dz / L, Math.min(10, sp * 0.6));
              pr.vx *= -0.3; pr.vz *= -0.3;
            } else if (sp < 8) { pr.vx -= dx / L * 3 - p.vx * 0.02; pr.vz -= dz / L * 3 - p.vz * 0.02; p.vx += dx / L * 1.2; p.vz += dz / L * 1.2; pr.vx += p.vx * 0.06; pr.vz += p.vz * 0.06; }
          }
        }
        if (pr.y < this.map.kill - 6) { pr.x = pr.home.x; pr.y = pr.home.y + 6; pr.z = pr.home.z; pr.vx = pr.vy = pr.vz = 0; pr.hot = false; }
      }
      this.props = this.props.filter(p => !p.temp || p.y > this.map.kill - 5);
    }
    /* ── снаряды ── */
    stepProj(dt) {
      const out = [];
      for (const s of this.proj) {
        const w = AR.W[s.w], sub = Math.max(1, Math.ceil(Math.hypot(s.vx, s.vy, s.vz) * dt / 0.5));
        let dead = false; s.life -= dt;
        for (let i = 0; i < sub && !dead; i++) {
          const h = dt / sub;
          s.vy -= w.grav * h;
          const nx = s.x + s.vx * h, ny = s.y + s.vy * h, nz = s.z + s.vz * h;
          let bt = 2, bn = null, kind = '', tgt = null, mob = false;
          for (const b of this.map.boxes) { const r = segBox(s.x, s.y, s.z, nx, ny, nz, b); if (r && r.t < bt) { bt = r.t; bn = r; kind = 'box'; } }
          for (const p of this.players.values()) {
            if (!p.alive || p.id === s.owner && s.life > w.life - 0.15 || p.team === s.team || (p.inv > 0 && false)) continue;
            const t = segSph(s.x, s.y, s.z, nx, ny, nz, p.x, p.y + 1.0, p.z, 0.75); if (t >= 0 && t < bt) { bt = t; kind = 'pl'; tgt = p; }
          }
          if (s.team !== 2) for (const m of this.mobs) {
            if (m.hp <= 0) continue;
            const t = segSph(s.x, s.y, s.z, nx, ny, nz, m.x, m.y + m.r, m.z, m.r + 0.15); if (t >= 0 && t < bt) { bt = t; kind = 'mob'; tgt = m; mob = true; }
          }
          for (const pr of this.props) { const t = segSph(s.x, s.y, s.z, nx, ny, nz, pr.x, pr.y, pr.z, pr.r + 0.1); if (t >= 0 && t < bt) { bt = t; kind = 'prop'; tgt = pr; } }
          if (bt > 1) { s.x = nx; s.y = ny; s.z = nz; continue; }
          const hx = s.x + (nx - s.x) * bt, hy = s.y + (ny - s.y) * bt, hz = s.z + (nz - s.z) * bt;
          const sl = Math.hypot(s.vx, s.vy, s.vz) || 1, dx = s.vx / sl, dy = s.vy / sl, dz = s.vz / sl;
          if (w.kind === 'pellet') {
            if (kind === 'pl' || kind === 'mob') this.hurt(tgt, w.dmg * (s.rage ? 1.5 : 1), s.owner, w.id, dx, dy, dz, w.knock || 1.5, mob);
            else if (kind === 'prop') { tgt.vx += dx * 5; tgt.vy += 2.5; tgt.vz += dz * 5; tgt.by = s.owner; }
            this.emit({ e: 'puff', x: q(hx), y: q(hy), z: q(hz), w: w.id });
            dead = true;
          } else if (w.kind === 'swap') {
            const o = this.players.get(s.owner);
            if (kind === 'pl' && o && o.alive) {
              const t = tgt, ox = o.x, oy = o.y, oz = o.z;
              this.emit({ e: 'tp', x: q(ox), y: q(oy + 1), z: q(oz), x2: q(t.x), y2: q(t.y + 1), z2: q(t.z) }); this.emit({ e: 'tp', x: q(t.x), y: q(t.y + 1), z: q(t.z), x2: q(ox), y2: q(oy + 1), z2: q(oz) });
              o.x = t.x; o.y = t.y; o.z = t.z; t.x = ox; t.y = oy; t.z = oz; t.vx = t.vy = t.vz = 0; o.vy = 0; t.dance = 1.2; t.forced = true; t.emote = 2;
            } else if (kind === 'box' && o && o.alive) {
              const n = [0, 0, 0]; n[bn.ni] = bn.ns; const px = hx + n[0] * 0.6, py = hy + n[1] * 0.1, pz = hz + n[2] * 0.6;
              const t = { x: px, y: py, z: pz }; const sy = n[1] > 0 ? py : py - 0.9;
              t.y = Math.max(sy, hy - 0.9);
              if (!this.map.boxes.some(b => ov({ x: px, y: t.y + 0.02, z: pz }, b, C.R, C.H))) {
                this.emit({ e: 'tp', x: q(o.x), y: q(o.y + 1), z: q(o.z), x2: q(px), y2: q(t.y + 1), z2: q(pz) }); o.x = px; o.y = t.y + 0.02; o.z = pz; o.vx = o.vy = o.vz = 0;
              }
            } else if (kind === 'mob') { const o2 = this.players.get(s.owner); if (o2) { const ox = o2.x, oy = o2.y, oz = o2.z; o2.x = tgt.x; o2.y = tgt.y; o2.z = tgt.z; tgt.x = ox; tgt.y = oy; tgt.z = oz; } }
            this.emit({ e: 'puff', x: q(hx), y: q(hy), z: q(hz), w: w.id }); dead = true;
          } else if (w.kind === 'bounce' && kind === 'box' && s.bn > 0) {
            const n = [0, 0, 0]; n[bn.ni] = bn.ns; const dp = s.vx * n[0] + s.vy * n[1] + s.vz * n[2];
            s.vx = (s.vx - 1.7 * dp * n[0]) * 0.8; s.vy = (s.vy - 1.7 * dp * n[1]) * 0.8; s.vz = (s.vz - 1.7 * dp * n[2]) * 0.8;
            s.x = hx + n[0] * 0.12; s.y = hy + n[1] * 0.12; s.z = hz + n[2] * 0.12; s.bn--; this.emit({ e: 'bounce', x: q(s.x), y: q(s.y), z: q(s.z), w: w.id });
            if (s.fuse) { /* диско-шар не взрывается от касаний, ждёт */ }
            break;
          } else if (w.fuse && kind !== 'box') { s.x = hx; s.y = hy; s.z = hz; s.life = 0; dead = true; this.detonate(s, w); }
          else { s.x = hx; s.y = hy; s.z = hz; dead = true; this.detonate(s, w, kind === 'pl' || kind === 'mob' ? tgt : null); }
        }
        if (!dead && s.life <= 0) { dead = true; if (w.kind !== 'pellet' && w.kind !== 'swap') this.detonate(s, w); }
        if (!dead && s.y < this.map.kill - 10) dead = true;
        if (!dead) out.push(s);
      }
      this.proj = out;
    }
    detonate(s, w, direct) {
      const dmg = w.dmg * (s.rage ? 1.3 : 1), team = s.team;
      this.explode(s.x, s.y, s.z, w.splash || 3, dmg, w.knock || 8, s.owner, w.id, w.fx, team);
    }
    /* ── хаос ── */
    stepChaos(dt) {
      if (this.chaos) {
        this.chaos.t -= dt;
        if (this.chaos.id === 1) { this.rainT -= dt; if (this.rainT <= 0) { this.rainT = 0.3; const s = pick(this.map.spawns); const pr = this.addProp(s.x + rnd(-14, 14), 30, s.z + rnd(-14, 14), (Math.random() * 7) | 0, true); pr.temp = true; pr.by = 0; pr.vy = -6; if (this.props.length > 70) this.props.splice(this.map.props.length, 1); } }
        if (this.chaos.t <= 0) { this.chaos = null; this.chaosT = 35 + Math.random() * 20; this.emit({ e: 'chaosend' }); }
      } else {
        this.chaosT -= dt;
        if (this.chaosT <= 0) { this.chaos = { id: (Math.random() * 4) | 0, t: 15 }; this.emit({ e: 'chaos', id: this.chaos.id }); }
      }
    }
    /* ── шаг ── */
    step(dt) {
      this.tick++; this.t += dt;
      if (this.phase === 'play') {
        if (this.mode === 'dm') { this.timeLeft -= dt; if (this.timeLeft <= 0) this.finish(); }
        else this.stepPve(dt);
        this.stepChaos(dt);
      } else this.endT -= dt;
      for (const p of this.players.values()) { if (p.bot && p.alive && this.phase === 'play') AR.botThink(this, p, dt); this.stepPlayer(p, dt); }
      for (const m of this.mobs) this.stepMob(m, dt);
      this.mobs = this.mobs.filter(m => m.hp > 0);
      this.stepProj(dt); this.stepProps(dt);
      this.stepDrops(dt);
    }
    /* ── снимок для сети ── */
    snap(withScores) {
      const s = { t: 's', k: this.tick, ph: this.phase, tl: Math.ceil(this.timeLeft), md: this.mode,
        ch: this.chaos ? [this.chaos.id, Math.ceil(this.chaos.t)] : 0,
        p: [], j: [], pr: [], m: [], pk: this.drops.map(d => [d.id, d.code, q(d.x), q(d.y), q(d.z), q(Math.max(0, d.fall))]) };
      if (this.mode === 'pve') s.w = [this.wave, this.queue.length + this.mobs.length, this.inBreak ? Math.max(0, Math.ceil(this.breakT)) : 0, this.lives];
      for (const p of this.players.values()) {
        const st = (p.anti > 0 ? 1 : 0) | (p.speedT > 0 ? 2 : 0) | (p.bootsT > 0 ? 4 : 0) | (p.moonT > 0 ? 8 : 0) | (p.shield > 0 ? 16 : 0) | (p.inv > 0 ? 32 : 0) | (p.quad > 0 ? 64 : 0) | (p.jet ? 128 : 0) | (p.slide ? 512 : 0) | (p.wrun ? 1024 : 0) | (p.sprint ? 2048 : 0) | (p.forced && p.dance > 0 ? 256 : 0);
        s.p.push({ q: p.in.q | 0, i: p.id, x: q(p.x), y: q(p.y), z: q(p.z), a: q(p.in.yaw), b: q(p.in.pitch), h: Math.ceil(p.hp), H: p.maxhp, d: p.alive ? 0 : 1, w: p.cur, m: p.bag[p.cur] || 0, iv: Object.keys(p.bag).filter(x => x > 0).map(x => [+x, p.bag[x]]), co: p.coins, e: p.dance > 0 ? p.emote : 0, s: st, k: p.kills, D: p.deaths, g: p.ground ? 1 : 0, ca: [Math.max(0, q(p.slideCd * 2)), q((1 - p.wrT / 1.4) * 1.4), q((1 - p.fuel / 100) * 10)], vx: q(p.vx), vz: q(p.vz), vy: q(p.vy), sh: Math.ceil(p.shield) });
      }
      for (const j of this.proj) s.j.push([j.id, j.w, q(j.x), q(j.y), q(j.z), q(j.vx), q(j.vy), q(j.vz)]);
      for (const p of this.props) s.pr.push([p.id, p.t, q(p.x), q(p.y), q(p.z)]);
      for (const m of this.mobs) s.m.push([m.id, m.t, q(m.x), q(m.y), q(m.z), Math.ceil(m.hp / m.maxhp * 100), q(m.yaw), m.stun > 0 ? 1 : 0, m.ground ? 1 : 0, m.flash > 0 ? 1 : 0]);
      return s;
    }
    drain() { const e = this.ev; this.ev = []; return e; }
  }
  AR.Sim = Sim;
})(typeof window !== 'undefined' ? window : globalThis);
