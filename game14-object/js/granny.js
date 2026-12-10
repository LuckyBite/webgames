// Аномалия квартиры 41: фигура. Сидит в кресле перед телевизором, стоит в прихожей, приходит за сотрудником.
// Старуха в платке и вязаной кофте поверх выцветшего халата. Локальная ось +X у фигуры: вперёд (куда смотрит лицо).
// Геометрия собирается из колец и труб (сборщик в js/people.js), каждая жёсткая часть: один меш на материал.
import * as THREE from 'three';
import {
  Geo, Paint, uvRect, inR, egg, tube, wrapUV, handGeo, torsoGeo, skullRings, faceUV, noseGeo,
  paintFace, paintKnit, paintHand, mulc, HEAD_HI, SKULL, BODY, ANG8, vec,
} from './people.js';

const DEG = Math.PI / 180;
const SIT = { x: 4.75, z: -3.9, deg: 10 };      // кресло из js/level.js
const LEAN_SIT = -14 * DEG, LEAN_STAND = -10 * DEG;
const HS = 1.18;                                // голова чуть крупнее, чем положено
const SKIN = [166, 158, 146];

// ---------- текстуры ----------
// халат под кофтой: выцветший, в мелкий цветок
function dressAt(x, y) {
  let c = mulc([98, 102, 108], ((x + y) & 1) ? 1.03 : 0.94);
  for (const [ox, oy, kind] of [[4, 4, 0], [12, 12, 1]]) {
    const dx = (((x - ox) % 16) + 16) % 16, dy = (((y - oy) % 16) + 16) % 16;
    const ax = dx > 8 ? dx - 16 : dx, ay = dy > 8 ? dy - 16 : dy;
    const m = Math.abs(ax) + Math.abs(ay);
    if (m === 0) c = [148, 136, 106];
    else if (m === 1) c = kind ? [158, 150, 146] : [168, 162, 152];
    else if (kind === 0 && Math.abs(ax) === 1 && Math.abs(ay) === 1) c = [138, 132, 132];
    else if ((ax === 2 && ay === 1) || (ax === -2 && ay === -1) || (ax === 3 && ay === 2)) c = [70, 80, 72];
  }
  return c;
}
// платок: тёмный, в мелкий ромб
function scarfAt(x, y) {
  let c = mulc([82, 76, 70], ((x + y) & 1) ? 1.05 : 0.92);
  const sx = x + (((y >> 3) & 1) ? 4 : 0);
  const ax = (((sx % 8) + 8) % 8) - 4, ay = (((y % 8) + 8) % 8) - 4;
  const m = Math.abs(ax) + Math.abs(ay);
  if (m <= 1) c = m === 0 ? [112, 96, 90] : [150, 142, 124];
  else if (m === 4 && (ax === 0 || ay === 0)) c = [108, 100, 90];
  return c;
}

const LIMB = { hand: uvRect(32, 32, 0, 0, 16, 24), stock: uvRect(32, 32, 16, 0, 16, 24), slip: uvRect(32, 32, 0, 24, 32, 8) };
const FACE_R = uvRect(32, 40, 0, 0, 32, 40);

function drawTextures() {
  const face = (scream) => {
    const P = new Paint(32, 40, scream ? 512 : 511);
    paintFace(P, {
      skin: SKIN, age: 1, eyes: scream ? 'scream' : 'sunken', mouth: scream ? 'scream' : 'thin',
      brow: scream ? null : mulc(SKIN, 0.6),
    });
    P.rect(0, 0, 32, 6, mulc(SKIN, 0.45), 0.6);            // тень от платка на лбу
    P.rect(0, 6, 32, 2, mulc(SKIN, 0.45), 0.3);
    return P.canvas();
  };
  const card = new Paint(64, 64, 521);
  paintKnit(card, {
    base: [100, 104, 90], innerAt: (x, y) => mulc(dressAt(x + 2, y), 0.9), vEnd: 21, pockets: true, sag: [27, 31],
    button: [58, 54, 48], skin: SKIN, oldHands: true, wear: 6,
  });
  const dress = new Paint(32, 32, 522);
  dress.each(dressAt);
  for (let i = 0; i < 5; i++) dress.rectMul(Math.floor(dress.rnd() * 32), 0, 1, 32, 0.9);     // заломы
  dress.grain(3);
  const scarf = new Paint(32, 32, 523);
  scarf.each(scarfAt);
  scarf.grain(3);
  const limb = new Paint(32, 32, 524);
  limb.win(0, 0, 16, 24); paintHand(limb, mulc(SKIN, 0.86), 1);
  limb.win(16, 0, 16, 24);                                // чулки в резинку, сползли гармошкой
  limb.each((x, y) => mulc([112, 100, 86], ((x & 1) ? 1.08 : 0.86) * (y > 15 && y % 3 === 0 ? 0.72 : 1)));
  limb.rectMul(0, 0, 1, 24, 0.75); limb.rectMul(8, 0, 1, 24, 0.8);
  limb.grain(2.5);
  limb.win(0, 24, 32, 8);                                 // тапок в клетку, подошва по краям
  limb.each((x, y) => mulc([92, 84, 74], (x % 5 === 0 ? 0.7 : 1) * (y === 2 || y === 5 ? 0.72 : 1) * (x % 5 === 2 && (y === 3 || y === 4) ? 1.2 : 1)));
  limb.rect(0, 0, 32, 1, [34, 32, 30]); limb.rect(0, 7, 32, 1, [34, 32, 30]);
  limb.rect(26, 1, 6, 6, [76, 70, 62], 0.5);
  limb.grain(2.5);
  limb.win(0, 0, 32, 32);
  return { faceCalm: face(false), faceScream: face(true), card: card.canvas(), dress: dress.canvas(), scarf: scarf.canvas(), limb: limb.canvas() };
}

// ---------- голова в платке ----------
// Профиль платка поверх черепа: [y, вперёд, назад, полуширина]
const SCARF = [
  [-0.172, 0.058, 0.135, 0.108],     // края лежат на плечах и спине
  [-0.124, 0.08, 0.1, 0.088],        // под подбородком
  [-0.078, 0.096, 0.108, 0.088],
  [-0.036, 0.102, 0.116, 0.094],
  [0.02, 0.1, 0.122, 0.098],
  [0.064, 0.114, 0.123, 0.097],      // складка надо лбом
  [0.1, 0.1, 0.114, 0.088],
  [0.128, 0.052, 0.068, 0.056],
];

// jaw: 0 спокойное лицо, 1 челюсть отвалена. Возвращает геометрии лица и платка
function headGeos(jaw) {
  const S = new THREE.Matrix4().makeScale(HS, HS, HS);
  const n = HEAD_HI.length;
  const face = new Geo(), scarf = new Geo();
  const calm = skullRings(HEAD_HI, SKULL.slice(0, 6));
  const drop = [0.042, 0.022, 0.004], back = [0.014, 0.005, 0];
  const rings = calm.map((r, k) => r.map((p) => [p[0] - (back[k] || 0) * jaw, p[1] - (drop[k] || 0) * jaw, p[2] * (k === 0 && jaw ? 0.92 : 1)]));
  const fuv = faceUV(FACE_R);
  face.at(S, () => {
    // рисунок привязан к спокойному черепу: при крике рот растягивается вместе с челюстью
    face.loft(rings, { uv: (p, k, j) => fuv(calm[k][j % n]), skip: (k, j) => !(j >= 2 && j < 7), cap0: true });
    noseGeo(face, FACE_R, 1.5);
  });

  scarf.at(S, () => {
    const sr = SCARF.map(([y, xf, xb, hw]) => egg(y, xf, xb, hw, HEAD_HI, 0.75));
    for (let j = 3; j <= 6; j++) { sr[1][j][1] -= 0.036 * jaw; sr[0][j][1] -= 0.014 * jaw; }
    const suv = (p, k, j) => [j / n * 3, p[1] / 0.11];
    scarf.loft(sr, { uv: suv, cap1: true, skip: (k, j) => k >= 1 && k <= 4 && j >= 3 && j < 6 });
    // угол платка на спине
    const tip = [-0.15, -0.262, 0], tu = [1.5, -2.4];
    scarf.tri(sr[0][8], sr[0][0], tip, suv(sr[0][8], 0, 8), suv(sr[0][0], 0, 9), tu);
    scarf.tri(sr[0][0], sr[0][1], tip, suv(sr[0][0], 0, 0), suv(sr[0][1], 0, 1), tu);
    // узел под подбородком и два конца
    const ky = -0.146 - 0.034 * jaw, kx = 0.088 - 0.006 * jaw;
    const kc = [kx, ky, 0], kr = [[kx, ky + 0.017, 0], [kx + 0.018, ky - 0.011, 0], [kx - 0.014, ky - 0.011, 0]];
    for (const sg of [-1, 1]) {
      const e = [kx, ky, sg * 0.026];
      for (let i = 0; i < 3; i++) scarf.tri(e, kr[i], kr[(i + 1) % 3], [0.5, 0.5], [0.3 + i * 0.1, 0.3], [0.4 + i * 0.1, 0.3], kc);
      const a = [kx + 0.008, ky - 0.004, sg * 0.002], b = [kx + 0.004, ky - 0.006, sg * 0.024];
      const c = [kx + 0.03, ky - 0.09, sg * 0.07], d = [kx + 0.026, ky - 0.108, sg * 0.03];
      scarf.quad(a, b, c, d, [0.1, 0.9], [0.4, 0.9], [0.4, 0.1], [0.1, 0.1]);
    }
  });
  return { face: face.build(0.6), scarf: scarf.build(0.35) };
}

// ---------- части тела ----------
const pivot = (parent, x, y, z) => {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
};
const add = (parent, geo, mat, smooth = 0) => {
  const m = new THREE.Mesh(geo.build ? geo.build(smooth) : geo, mat);
  parent.add(m);
  return m;
};

// рукав: скруглённое плечо, локоть, запястье
function sleeve(g, pts, radii, n = 5) {
  const top = vec.add3(pts[0], vec.mul3(vec.norm3(vec.sub3(pts[0], pts[1])), radii[0] * 0.6));
  g.loft(tube([top, ...pts], [radii[0] * 0.2, ...radii], n), { uv: wrapUV(BODY.sleeve, n, [1, 0.95, 0.5, 0]) });
}
// тапок от пятки x0 носком вперёд
function slipper(g, x0, z) {
  const S = [[0, 0.055, 0.04], [0.1, 0.076, 0.049], [0.235, 0.042, 0.044]];
  const rings = S.map(([dx, h, hw]) => [[x0 + dx, 0, z - hw], [x0 + dx, 0, z + hw], [x0 + dx, h, z + hw], [x0 + dx, h, z - hw]]);
  const tt = [0, 0, 0.3, 0.7, 1];
  g.loft(rings, { uv: (p, k, j) => inR(LIMB.slip, (p[0] - x0) / 0.235, tt[j]), cap0: true, cap1: true, skip: (k, j) => j === 0 });
}
// голень в чулке
function shin(g, top, bottom) {
  g.loft(tube([top, bottom], [0.043, 0.033], 4, [0, 0, 1], Math.PI / 4), { uv: wrapUV(LIMB.stock, 4, [1, 0]) });
}

export function createGranny(ps1, tex) {
  const canvases = drawTextures();
  const T = (k, repeat = false) => ps1.texture(canvases[k], { repeat });
  const faceCalm = T('faceCalm'), faceScream = T('faceScream');
  // лицо чуть светится само: в темноте видно бледное пятно, которое поворачивается к сотруднику
  const mFace = ps1.material({ map: faceCalm, color: 0xd8d2c6, emissive: 0x38342f });
  const mScarf = ps1.material({ map: T('scarf', true), side: THREE.DoubleSide });
  const mCard = ps1.material({ map: T('card') });
  const mDress = ps1.material({ map: T('dress', true) });
  const mLimb = ps1.material({ map: T('limb') });

  const hCalm = headGeos(0), hScream = headGeos(1);
  const heads = [];
  // голова: центр вращения в середине черепа, платок и лицо отдельными мешами
  const headOn = (parent, x, y, z) => {
    const h = pivot(parent, x, y, z);
    heads.push({ scarf: add(h, hCalm.scarf, mScarf), face: add(h, hCalm.face, mFace) });
    return h;
  };

  // ===== сидит: сутулая, локти на подлокотниках, пальцы свисают с их края =====
  const sit = new THREE.Group();
  sit.position.set(SIT.x, 0, SIT.z);
  sit.rotation.y = SIT.deg * DEG;
  const sitLean = pivot(sit, -0.12, 0.58, 0);
  sitLean.rotation.z = LEAN_SIT;
  const leanM = new THREE.Matrix4().makeRotationZ(LEAN_SIT).setPosition(-0.12, 0.58, 0);
  const lp = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(leanM).toArray();
  {
    // торс: живот, провисшая грудь, круглая спина
    const torso = new Geo();
    torsoGeo(torso, [
      [-0.13, 0.12, 0.13, 0.2], [0.1, 0.15, 0.128, 0.195], [0.27, 0.132, 0.136, 0.18],
      [0.38, 0.088, 0.152, 0.165], [0.455, 0.058, 0.126, 0.105], [0.505, 0.045, 0.076, 0.06],
    ], { front: BODY.front, back: BODY.back });
    add(sitLean, torso, mCard);

    const arms = new Geo(), limbs = new Geo();
    for (const sg of [-1, 1]) {
      sleeve(arms, [lp(-0.035, 0.385, sg * 0.15), [-0.1, 0.684, sg * 0.362], [0.25, 0.674, sg * 0.37]], [0.06, 0.056, 0.04]);
      handGeo(limbs, [0.245, 0.676, sg * 0.37], [1, -0.02, 0], [0, 1, 0], -sg, { rect: LIMB.hand, len: 0.185, wid: 0.08, thick: 0.026, curl: 0.3 });
      shin(limbs, [0.45, 0.5, sg * 0.09], [0.455, 0.07, sg * 0.09]);
      slipper(limbs, 0.405, sg * 0.094);
    }
    add(sit, arms, mCard);
    add(sit, limbs, mLimb);

    // подол: колени буграми, с них ткань падает до середины голени
    const lap = new Geo();
    const R = (top, mid, side, hw, v, dip) => {
      const r = [[side[0], side[1], -hw], [mid[0], mid[1], -hw], [top[0], top[1], -0.092], [top[0] - dip[0], top[1] - dip[1], 0],
        [top[0], top[1], 0.092], [mid[0], mid[1], hw], [side[0], side[1], hw]];
      r.v = v;
      return r;
    };
    const rings = [
      R([-0.16, 0.6], [-0.16, 0.565], [-0.16, 0.44], 0.215, 0, [0, 0.02]),
      R([0.2, 0.6], [0.2, 0.552], [0.2, 0.44], 0.19, 1.2, [0, 0.042]),
      R([0.445, 0.596], [0.43, 0.54], [0.4, 0.44], 0.165, 2, [0.012, 0.056]),
      R([0.506, 0.5], [0.47, 0.486], [0.4, 0.46], 0.163, 2.34, [0.045, 0]),
      R([0.5, 0.3], [0.474, 0.3], [0.4, 0.3], 0.178, 3, [0.036, 0]),
    ];
    const us = [-0.9, -0.66, -0.3, 0, 0.3, 0.66, 0.9];
    lap.loft(rings, { closed: false, uv: (p, k, j) => [us[j], rings[k].v], inside: [0.2, 0.3, 0] });
    add(sit, lap, mDress);
  }
  const sitHead = headOn(sitLean, 0.02, 0.65, 0);

  // ===== стоит: сгорблена, руки висят до колен =====
  const stand = new THREE.Group();
  const standLean = pivot(stand, 0, 0.95, 0);
  standLean.rotation.z = LEAN_STAND;
  {
    const torso = new Geo();
    torsoGeo(torso, [
      [-0.14, 0.136, 0.146, 0.205], [0.06, 0.146, 0.126, 0.19], [0.22, 0.126, 0.138, 0.186],
      [0.335, 0.084, 0.158, 0.19], [0.4, 0.058, 0.128, 0.115], [0.445, 0.045, 0.076, 0.06],
    ], { front: BODY.front, back: BODY.back });
    const hands = new Geo();
    const d = [Math.sin(-LEAN_STAND), -Math.cos(-LEAN_STAND), 0];     // «вниз» в осях наклонённого торса
    for (const sg of [-1, 1]) {
      const sh = [-0.025, 0.33, sg * 0.182];
      const el = [sh[0] + d[0] * 0.3 - 0.01, sh[1] + d[1] * 0.3, sg * 0.228];
      const wr = [sh[0] + d[0] * 0.6 + 0.025, sh[1] + d[1] * 0.6, sg * 0.238];
      sleeve(torso, [sh, el, wr], [0.06, 0.05, 0.038]);
      handGeo(hands, wr, [d[0] + 0.12, d[1], 0], [0, 0, sg], -sg, { rect: LIMB.hand, len: 0.195, wid: 0.078, thick: 0.026, curl: 0.16 });
    }
    add(standLean, torso, mCard);
    add(standLean, hands, mLimb);

    // подол до середины голени, ниже тонкие ноги в чулках и тапки
    const skirt = new Geo();
    const sk = [[0.94, 0.118, 0.13, 0.178], [0.8, 0.14, 0.15, 0.205], [0.55, 0.142, 0.146, 0.2], [0.3, 0.14, 0.158, 0.216]]
      .map(([y, xf, xb, hw]) => egg(y, xf, xb, hw, ANG8, 0.8));
    skirt.loft(sk, { uv: (p, k, j) => [j / 8 * 4, p[1] / 0.3] });
    add(stand, skirt, mDress);
    const legs = new Geo();
    for (const sg of [-1, 1]) {
      shin(legs, [-0.01, 0.36, sg * 0.085], [-0.005, 0.07, sg * 0.085]);
      slipper(legs, -0.09, sg * 0.09);
    }
    add(stand, legs, mLimb);
  }
  const standHead = headOn(standLean, 0.04, 0.56, 0);

  const group = new THREE.Group();
  group.name = 'granny';
  group.add(sit, stand);
  stand.visible = false;

  let pose = 'sit';
  const chest = new THREE.Vector3();

  function setPose(p) {
    pose = p;
    sit.visible = p === 'sit';
    stand.visible = p === 'stand';
  }

  // поставить стоячую фигуру в точку лицом к другой точке
  function placeStand(x, z, toX, toZ) {
    stand.position.set(x, 0, z);
    const dx = toX - x, dz = toZ - z;
    if (dx * dx + dz * dz > 1e-6) stand.rotation.y = Math.atan2(-dz, dx);
  }

  // Повернуть голову к точке. k от 0 (смотрит прямо) до 1 (смотрит на точку, хоть за спину).
  function lookAt(px, pz, k, t = 0) {
    const body = pose === 'sit' ? sit : stand;
    const head = pose === 'sit' ? sitHead : standHead;
    const th = body.rotation.y;
    const dx = px - body.position.x, dz = pz - body.position.z;
    const lx = dx * Math.cos(th) - dz * Math.sin(th);
    const lz = dx * Math.sin(th) + dz * Math.cos(th);
    const want = Math.atan2(-lz, lx);
    const kk = Math.min(1, Math.max(0, k));
    // мелкая дрожь головы, когда она почти довернулась
    const twitch = k > 0.45 ? Math.sin(t * 37) * 0.035 * (k - 0.45) : 0;
    head.rotation.y = want * kk + twitch;
    head.rotation.z = pose === 'sit' ? 0.25 * k : 0.12 * k;         // голова запрокидывается
  }

  // точка груди в мире: по ней считается, попал ли на неё луч фонарика
  function chestPoint() {
    if (pose === 'sit') chest.set(SIT.x - 0.03, 0.95, SIT.z);
    else chest.set(stand.position.x, 1.2, stand.position.z);
    return chest;
  }

  // лицо: спокойное или то, что сотрудник видит последним (вместе с рисунком отвисает и челюсть)
  function setScream(on) {
    mFace.uniforms.uMap.value = on ? faceScream : faceCalm;
    const h = on ? hScream : hCalm;
    for (const m of heads) { m.face.geometry = h.face; m.scarf.geometry = h.scarf; }
  }
  // где сейчас её лицо в мире
  const facePos = new THREE.Vector3();
  function facePoint() {
    group.updateMatrixWorld(true);
    (pose === 'sit' ? sitHead : standHead).getWorldPosition(facePos);
    return facePos;
  }

  // покой: едва заметное дыхание
  function idle(t) {
    sitLean.rotation.z = LEAN_SIT + Math.sin(t * 0.9) * 0.006;
    standLean.rotation.z = LEAN_STAND + Math.sin(t * 0.8) * 0.01;
  }

  return {
    group, sit, stand,
    seat: SIT,
    faceHeight: 1.5,
    get pose() { return pose; },
    setPose, placeStand, lookAt, chestPoint, idle, setScream, facePoint,
    canvases,                                   // холсты текстур, для стенда tools/people-lab.html
  };
}
