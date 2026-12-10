/* Треш-Арена: боты. Заполняют p.in так же, как это делает живой игрок. */
(function (G) {
  'use strict';
  const AR = G.AR = G.AR || {};
  const rnd = (a, b) => a + Math.random() * (b - a);

  function los(S, ax, ay, az, bx, by, bz) {
    for (const b of S.map.boxes) if (AR.segBox(ax, ay, az, bx, by, bz, b)) return false;
    return true;
  }
  function floorAt(S, x, z, y) {
    let top = null;
    for (const b of S.map.boxes) if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && b.y1 <= y + 1.2 && (top === null || b.y1 > top)) top = b.y1;
    return top;
  }

  // можно ли дойти по прямой: пол под ногами на всём пути и без перепада
  function walkable(S, p, x, z) {
    const n = Math.ceil(Math.hypot(x - p.x, z - p.z) / 1.5);
    for (let i = 1; i <= n; i++) {
      const f = floorAt(S, p.x + (x - p.x) * i / n, p.z + (z - p.z) * i / n, p.y);
      if (f === null || Math.abs(f - p.y) > 1.3) return false;
    }
    return true;
  }
  AR.botThink = function (S, p, dt) {
    const I = p.in;
    let a = p.ai;
    if (!a) a = p.ai = { tgt: null, tT: 0, strafe: 1, sT: 0, jT: rnd(1, 3), wp: null, aim: rnd(0.05, 0.11), react: 0, stuck: 0, lx: p.x, lz: p.z, lT: 0, abT: rnd(3, 8) };
    a.tT -= dt; a.sT -= dt; a.jT -= dt; a.abT -= dt; a.lT += dt;
    // цель: ближайший враг в зоне видимости
    if (a.tT <= 0) {
      a.tT = 0.4; let best = null, bd = 1e9;
      const cand = [];
      for (const o of S.players.values()) if (o !== p && o.alive && (S.mode === 'dm' || o.team !== p.team)) cand.push({ x: o.x, y: o.y + 1, z: o.z, o });
      for (const m of S.mobs) if (m.hp > 0) cand.push({ x: m.x, y: m.y + m.r, z: m.z, o: m });
      for (const c of cand) {
        const d = Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z);
        if (d < bd && d < 55 && los(S, p.x, p.y + 1.5, p.z, c.x, c.y, c.z)) { bd = d; best = c; }
      }
      a.tgt = best;
    }
    let mx = 0, mz = 0, fire = 0;
    const T = a.tgt;
    if (T && (T.o.alive !== false) && (T.o.hp === undefined || T.o.hp > 0)) {
      const dx = T.o.x - p.x, dz = T.o.z - p.z, dy = (T.o.y + (T.o.r || 1)) - (p.y + 1.5), d = Math.hypot(dx, dz) || 1;
      const w = AR.W[p.cur];
      let want = Math.atan2(-dx, -dz), wp = Math.atan2(dy, d);
      // упреждение для медленных снарядов
      if (w.speed && w.speed < 35 && T.o.vx !== undefined) { const t = d / w.speed; const lx = T.o.x + T.o.vx * t - p.x, lz = T.o.z + T.o.vz * t - p.z; want = Math.atan2(-lx, -lz); wp += (w.grav ? 0.5 * w.grav * t * t / d : 0); }
      I.yaw += Math.atan2(Math.sin(want - I.yaw + rnd(-a.aim, a.aim)), Math.cos(want - I.yaw + rnd(-a.aim, a.aim))) * Math.min(1, dt * 9);
      I.pitch += (wp - I.pitch) * Math.min(1, dt * 9);
      const fwdx = -Math.sin(want), fwdz = -Math.cos(want);
      const keep = T.o.team === 2 || T.o.r ? 7 : 10;
      let f = d > keep + 4 ? 1 : d < keep - 3 ? -1 : 0;
      if (f > 0 && !walkable(S, p, T.o.x, T.o.z)) f = 0; // через пропасть не лезем, стреляем отсюда
      if (T.o.r && d < keep) f = -1;
      if (a.sT <= 0) { a.sT = rnd(0.8, 2); a.strafe = Math.random() < 0.5 ? -1 : 1; }
      mx = fwdx * f + -fwdz * a.strafe * 0.8; mz = fwdz * f + fwdx * a.strafe * 0.8;
      const aimed = Math.abs(Math.atan2(Math.sin(want - I.yaw), Math.cos(want - I.yaw)));
      if (d < (w.rng || 25) && aimed < 0.25 && p.dance <= 0) fire = 1;
      if (a.abT <= 0 && d < 16) { a.abT = rnd(1.5, 4); a.slT = rnd(0.5, 1.1); }
      I.sl = a.slT > 0 ? 1 : 0; a.slT -= dt; I.sp = I.sl || d > 12 ? 1 : 0; I.jt = !p.ground && p.vy < -3 && p.fuel > 20 && Math.random() < 0.03 ? 1 : (I.jt && p.fuel > 5 && p.vy < 4 ? 1 : 0);
      if (p.ground && Math.random() < 0.02) I.jc++; // прыгаем в бою
    } else {
      I.sp = 1; I.sl = 0;
      // идём к ближайшему оружию или предмету, до которого можно дойти, иначе бродим рядом; иногда ныряем на батут
      if (!a.wp || Math.hypot(a.wp.x - p.x, a.wp.z - p.z) < 1.5 || a.lT > 5) {
        a.lT = 0; a.wp = null; let bd = 1e9;
        for (const k of S.drops) if (k.fall <= 0 && (k.code < 100 && p.cur === 0 || k.code >= 100 && (k.code !== 100 || p.hp < p.maxhp * 0.8))) { const d = Math.hypot(k.x - p.x, k.z - p.z); if (d < bd && walkable(S, p, k.x, k.z)) { bd = d; a.wp = k; } }
        if (!a.wp && Math.random() < 0.25) for (const pd of S.map.pads) { if (Math.abs(pd.y - p.y) < 1 && Math.hypot(pd.x - p.x, pd.z - p.z) < 25 && walkable(S, p, pd.x, pd.z)) { a.wp = pd; break; } }
        for (let k = 0; k < 8 && !a.wp; k++) { const an = Math.random() * 6.28, dd = rnd(4, 12), x = p.x + Math.cos(an) * dd, z = p.z + Math.sin(an) * dd; if (walkable(S, p, x, z)) a.wp = { x, z }; }
        if (!a.wp) a.wp = { x: p.x - p.vx, z: p.z - p.vz };
      }
      const dx = a.wp.x - p.x, dz = a.wp.z - p.z, d = Math.hypot(dx, dz) || 1;
      mx = dx / d; mz = dz / d;
      const want = Math.atan2(-dx, -dz);
      I.yaw += Math.atan2(Math.sin(want - I.yaw), Math.cos(want - I.yaw)) * Math.min(1, dt * 6); I.pitch *= 0.9;
    }
    // не падаем с края: смотрим на землю впереди
    const ml = Math.hypot(mx, mz);
    let edge = false;
    if (ml > 0.1) {
      const nx = p.x + mx / ml * 2.2, nz = p.z + mz / ml * 2.2, fl = floorAt(S, nx, nz, p.y);
      if (fl === null || fl < p.y - (p.ground ? 3 : 5)) { mx = -mx; mz = -mz; a.wp = null; edge = true; }
    }
    // на скорости смотрим дальше, по настоящему движению: иначе слайд и банихоп уносят за край
    const vsp = Math.hypot(p.vx, p.vz);
    if (p.ground) p.padFly = false;
    if (p.padFly) { mx = mz = 0; edge = true; } // летим с батута: не рулим, он сам донесёт
    else if (vsp > 4) {
      const tt = p.ground ? 0.5 : 0.8, f2 = floorAt(S, p.x + p.vx * tt, p.z + p.vz * tt, p.y);
      if (f2 === null || f2 < p.y - 4) { mx = -p.vx / vsp; mz = -p.vz / vsp; I.sl = 0; a.slT = 0; a.wp = null; a.jT = Math.max(a.jT, 0.6); edge = true; }
    }
    // застряли: прыжок и смена стороны
    if (a.lT > 1.2 && Math.hypot(p.x - a.lx, p.z - a.lz) < 0.5 && ml > 0.3) { if (!edge) I.jc++; a.strafe = -a.strafe; a.lx = p.x; a.lz = p.z; a.lT = 0.4; }
    if (a.lT > 1.2) { a.lx = p.x; a.lz = p.z; }
    if (a.jT <= 0) { a.jT = rnd(1.5, 4); if (!edge && p.ground && ml > 0.1 && floorAt(S, p.x + mx / ml * 5, p.z + mz / ml * 5, p.y) !== null && floorAt(S, p.x + mx / ml * 8, p.z + mz / ml * 8, p.y) !== null) I.jc++; }
    
    // с робота: ранец держим кнопкой
    I.jh = !edge && (p.hoverT > 0 || (T && Math.random() < 0.6)) ? 1 : 0; // банихоп в бою
    
    const l = Math.hypot(mx, mz) || 1;
    I.mx = ml > 0.05 ? mx / Math.max(1, l) : 0; I.mz = ml > 0.05 ? mz / Math.max(1, l) : 0;
    I.fire = fire;
  };
})(typeof window !== 'undefined' ? window : globalThis);
