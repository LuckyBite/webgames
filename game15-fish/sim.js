// Рыбий бег: вся логика игры, без DOM и без three.js. Запускается и в браузере, и в Node (tools/bot.mjs).
// Мир: рыба плывёт вперёд по оси -Z, три полосы по X, высота по Y. Пол y=0, поверхность y=9.

import { TUNE as K } from './tune.js';

export const LANES = [-3.4, 0, 3.4];
export const BASE_Y = 2.6;      // обычная высота рыбы
export const DIVE_Y = 1.0;      // высота при нырке
export const GAP_MAX = 8;       // максимальная дистанция до акулы
export const AHEAD = 150;       // на сколько вперёд генерируем мир

// Размеры препятствий по высоте. Низкие перепрыгиваем, высокие проныриваем, колонны объезжаем.
export const LOW_TOP = 3.5;
export const HIGH_BOTTOM = 3.0;
const FISH_R = 0.55;            // вертикальный размер рыбы

export const KIND = {
  coral:  { type: 'low' },
  rock:   { type: 'low' },
  jelly:  { type: 'high' },
  pillar: { type: 'full' },
  anemone: { type: 'low', hint: 'blink' },    // временная: то прячется, то выглядывает
  crab:    { type: 'low', hint: 'move' },     // двигается вбок в пределах своей полосы
  swinger: { type: 'high', hint: 'swing' },   // раскачивающаяся медуза
  mine:    { type: 'low', hint: 'mine' },     // мина на цепи: перепрыгнуть
};

// Зона по пройденной дистанции: 0..4. Границы лежат в TUNE и правятся в «Лаборатории».
export function zoneAt(dist) {
  return dist >= K['biome.d4'] ? 4 : dist >= K['biome.d3'] ? 3 : dist >= K['biome.d2'] ? 2 : dist >= K['biome.d1'] ? 1 : 0;
}

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createSim(seed = Date.now()) {
  const R = rng(seed);
  const pick = (a) => a[(R() * a.length) | 0];
  const s = {};

  function reset() {
    Object.assign(s, {
      t: 0, dist: 0, speed: 14, pz: 0,
      lane: 1, x: 0, y: BASE_Y, vy: 0, dive: 0, inv: 0, slow: 0,
      gap: GAP_MAX, hitTimes: [], eaten: 0, hits: 0, over: false, overT: 0,
      obstacles: [], food: [], seen: new Set(), nextId: 1, nextRow: 135, lastWall: false, lastDebut: -9999,
      events: [],
    });
  }
  reset();

  // Сложность растёт со временем забега t (секунды).
  const baseSpeed = () => K['diff.speedStart'] + Math.min(K['diff.speedExtra'], s.t * K['diff.speedGain']);
  const interval = () => Math.max(K['diff.intervalMin'], K['diff.intervalStart'] - s.t * K['diff.intervalDrop']);   // секунд между рядами препятствий
  const gapByHits = (n) => [GAP_MAX, K['hit.gap1'], K['hit.gap2'], 0][Math.min(3, n)];                 // где акула при 0, 1, 2 активных ошибках

  function addObs(kind, lane, d) {
    s.seen.add(kind);
    const o = { id: s.nextId++, kind, lane, z: -d, x: LANES[lane], ph: R() * 6.28 };
    if (kind === 'anemone') o.open = 1;
    s.obstacles.push(o);
  }
  function addFood(lane, d, y) {
    s.food.push({ id: s.nextId++, lane, z: -d, y, taken: false });
  }

  // Виды открываются по дистанции ряда и строго по одному: первый раз новинка стоит одна, чтобы подсказка успела сработать.
  const ORDER = [['jelly', 'obs.jellyAt', 0], ['pillar', 'obs.pillarAt', 0], ['rock', 'obs.rockAt', 0], ['mine', 'obs.mineAt', 1], ['anemone', 'obs.anemoneAt', 1], ['crab', 'obs.crabAt', 1], ['swinger', 'obs.swingerAt', 1]];
  function spawnRow(d) {
    const t = s.t;
    const base = ['coral'], fresh = [];
    let debut = null;
    for (const [k, key, isFresh] of ORDER) {
      if (d < K[key]) continue;
      if (!s.seen.has(k)) { if (!debut) debut = k; continue; }
      (isFresh ? fresh : base).push(k);
    }
    if (debut && d - s.lastDebut < K['obs.debutGap']) debut = null;
    const lows = base.filter((k) => KIND[k].type === 'low');
    const randKind = () => (fresh.length && R() < K['obs.newShare'] ? pick(fresh) : pick(base));
    let safe = (R() * 3) | 0;
    let wall = false;

    if (debut) {
      const l = (R() * 3) | 0;
      addObs(debut, l, d); s.lastDebut = d;
      safe = (l + 1 + ((R() * 2) | 0)) % 3;
    } else if (t > K['diff.wallsAfter'] && !s.lastWall && R() < 0.22) {
      // стена: все три полосы одного типа, выход только прыжком или нырком
      wall = true;
      const jel = base.includes('jelly') && R() < 0.5;
      for (let l = 0; l < 3; l++) addObs(jel ? 'jelly' : pick(lows), l, d);
      safe = 1;
    } else if (t < K['diff.tutorialSec']) {
      // обучение: одно препятствие
      const k = randKind();
      const l = (R() * 3) | 0;
      addObs(k, l, d);
      safe = (l + 1 + ((R() * 2) | 0)) % 3;
    } else {
      // обычный ряд: свободна полоса safe, остальные заняты с растущей вероятностью
      const p = Math.min(1, K['diff.densityStart'] + t / K['diff.densityRamp']);
      let placed = 0;
      for (let l = 0; l < 3; l++) {
        if (l === safe) continue;
        if (R() < p) { addObs(randKind(), l, d); placed++; }
      }
      if (!placed) addObs(randKind(), (safe + 1 + ((R() * 2) | 0)) % 3, d);
    }
    s.lastWall = wall;

    // Червячки: цепочка на свободной полосе между рядами, иногда дугой для прыжка.
    const mid = d + s.speed * interval() * 0.5;
    if (!wall && R() < 0.8) {
      const arc = R() < 0.25;
      const n = arc ? 7 : 5;
      for (let k = 0; k < n; k++) {
        const y = arc ? BASE_Y + 2.3 * Math.sin(Math.PI * k / (n - 1)) : BASE_Y;
        addFood(safe, mid - (n * 1.1) + k * 2.2, y);
      }
    }
  }

  function hitTest(o) {
    if (Math.abs(o.z - s.pz) > 1.5) return false;
    if (Math.abs(o.x - s.x) > 1.9) return false;
    if (o.kind === 'anemone' && o.open < 0.6) return false;   // спряталась: не опасна
    const type = KIND[o.kind].type;
    if (type === 'full') return true;
    if (type === 'low') return s.y - FISH_R < LOW_TOP;
    return s.y + FISH_R > HIGH_BOTTOM;
  }

  const api = {
    state: s,
    reset,
    left()  { if (!s.over && s.lane > 0) { s.lane--; s.events.push({ type: 'move' }); } },
    right() { if (!s.over && s.lane < 2) { s.lane++; s.events.push({ type: 'move' }); } },
    jump() {
      if (s.over) return;
      if (s.dive <= 0 && s.y <= BASE_Y + 0.05) { s.vy = K['fish.jump']; s.events.push({ type: 'jump' }); }
    },
    dive() {
      if (s.over) return;
      if (s.y > BASE_Y + 0.05) s.vy = -16;   // в воздухе: быстро вниз
      if (s.dive <= 0) s.events.push({ type: 'dive' });
      s.dive = K['fish.diveTime'];
    },
    update(dt) {
      if (s.over) { s.overT += dt; return; }
      s.t += dt;
      s.slow = Math.max(0, s.slow - dt / 0.7);
      s.speed = baseSpeed() * (1 - K['hit.slow'] * s.slow);
      s.dist += s.speed * dt;
      s.pz = -s.dist;
      s.inv = Math.max(0, s.inv - dt);

      // полоса
      s.x += (LANES[s.lane] - s.x) * Math.min(1, dt * K['fish.laneSpeed']);

      // высота
      if (s.dive > 0) {
        s.dive -= dt;
        s.vy = 0;
        s.y += (DIVE_Y - s.y) * Math.min(1, dt * 18);
      } else if (s.y > BASE_Y + 0.001 || s.vy !== 0) {
        s.vy -= K['fish.gravity'] * dt;
        s.y += s.vy * dt;
        if (s.y <= BASE_Y) { s.y = BASE_Y; s.vy = 0; }
      } else if (s.y < BASE_Y) {
        s.y += (BASE_Y - s.y) * Math.min(1, dt * 10);
      }

      // ошибки «забываются» только по таймеру, а не плавно; акула подтягивается по числу активных ошибок
      s.hitTimes = s.hitTimes.filter((ts) => s.t - ts < K['hit.window']);
      s.gap += (gapByHits(s.hitTimes.length) - s.gap) * Math.min(1, dt * 2.5);

      // генерация вперёд
      while (s.nextRow < s.dist + AHEAD) {
        spawnRow(s.nextRow);
        s.nextRow += s.speed * interval() * (s.t < K['diff.tutorialSec'] ? 1.5 : 1);
      }

      // движение препятствий: краб бегает, медуза качается, актиния прячется и выглядывает
      for (const o of s.obstacles) {
        if (o.kind === 'crab') o.x = LANES[o.lane] + Math.sin(s.t * K['obs.crabSpeed'] + o.ph) * K['obs.crabAmp'];
        else if (o.kind === 'swinger') o.x = LANES[o.lane] + Math.sin(s.t * 1.6 + o.ph) * K['obs.crabAmp'];
        else if (o.kind === 'anemone') {
          const per = K['obs.anemonePeriod'], u = ((s.t + o.ph) % per) / per;   // 0..1: спит, дрожит, открыта
          o.open = u < 0.35 ? 0 : u < 0.5 ? 0.3 + 0.3 * Math.sin((u - 0.35) * 80) : 1;
          o.warn = u >= 0.35 && u < 0.5;
        }
      }

      // столкновения и рыбки
      for (const o of s.obstacles) {
        if (!o.hit && s.inv <= 0 && !K['dev.god'] && hitTest(o)) {
          o.hit = true;
          s.hits++;
          s.hitTimes.push(s.t);
          s.inv = K['hit.invTime'];
          s.slow = 1;
          s.events.push({ type: 'hit', kind: o.kind, id: o.id, left: K['hit.max'] - s.hitTimes.length });
          if (s.hitTimes.length >= K['hit.max']) {
            s.gap = Math.min(s.gap, 1.2); s.over = true; s.overT = 0;
            s.events.push({ type: 'over' });
            break;
          }
        }
      }
      for (const f of s.food) {
        if (f.taken) continue;
        if (Math.abs(f.z - s.pz) < 1.4 && Math.abs(LANES[f.lane] - s.x) < 1.5 && Math.abs(f.y - s.y) < 1.6) {
          f.taken = true;
          s.eaten++;
          s.events.push({ type: 'eat', id: f.id });
          if (s.eaten % K['hit.wormsPerHeal'] === 0 && s.hitTimes.length > 0) {
            s.hitTimes.shift();     // сытая рыба быстрее оправляется: прощается самая давняя ошибка
            s.events.push({ type: 'heal' });
          }
        }
      }

      // уборка пройденного
      s.obstacles = s.obstacles.filter((o) => o.z < s.pz + 12);
      s.food = s.food.filter((f) => f.z < s.pz + 12 && !f.taken);
    },
    score() { return Math.floor(s.dist) + s.eaten * K['score.worm']; },
  };
  return api;
}
