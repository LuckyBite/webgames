// Отдел № 14 между выездами: опыт, категория, склад.
// Сотрудники меняются, а опыт и снаряжение числятся за отделом и переживают каждого из них.

// Категория отдела растёт от числа закрытых объектов. slots: сколько вещей можно взять на выезд.
export const CATS = [
  { need: 0, name: 'третья', title: 'стажёр-исследователь', slots: 2 },
  { need: 1, name: 'вторая', title: 'младший научный сотрудник', slots: 2 },
  { need: 3, name: 'первая', title: 'научный сотрудник', slots: 3 },
  { need: 6, name: 'высшая', title: 'старший научный сотрудник', slots: 4 },
];

// cat: с какой категории вещь выдают. Купленное остаётся за отделом навсегда.
export const ITEMS = [
  { id: 'recorder', name: 'Диктофон «Электроника»', cost: 20, cat: 0,
    text: 'Если сотрудник не вернётся, его последние слова придут в журнал сами. Блокнот искать не придётся.' },
  { id: 'boots', name: 'Войлочные бахилы', cost: 25, cat: 0,
    text: 'Шагов не слышно. В комнате можно бежать.' },
  { id: 'filter', name: 'Красный светофильтр', cost: 35, cat: 0,
    text: 'Фонарь светит красным. Красный свет она замечает вчетверо хуже.' },
  { id: 'gauge', name: 'Индикатор ИВ-2', cost: 40, cat: 1,
    text: 'Стрелка показывает, насколько она вас заметила.' },
  { id: 'salts', name: 'Нашатырь', cost: 50, cat: 1,
    text: 'Один раз за выезд сбивает её взгляд, когда уже поздно.' },
  { id: 'camera', name: 'Фотоаппарат «Смена»', cost: 60, cat: 2,
    text: 'Снимок аномалии приносит отделу 15 опыта. Вспышку она замечает.' },
];

// за что отделу идёт опыт
export const AWARD = { death: 10, book: 10, paper: 5, close: 50, photo: 15 };

// Объекты на доске отдела. Открыт пока один.
export const OBJECTS = [
  { id: 'flat41', no: '14', name: 'Жилой дом, квартира 41', cat: 0, ready: true },
  { id: 'garage', no: '22', name: 'Гаражный кооператив «Маяк»', cat: 1, ready: false },
  { id: 'resort', no: '31', name: 'Санаторий «Сосновый бор», корпус 3', cat: 2, ready: false },
];

export function createMeta(save, persist) {
  // старые сохранения без этих полей
  if (!Number.isFinite(save.exp)) save.exp = 0;
  if (!Number.isFinite(save.closed)) save.closed = 0;
  if (!Array.isArray(save.owned)) save.owned = [];
  if (!Array.isArray(save.equipped)) save.equipped = [];
  save.seen = save.seen || {};
  save.equipped = save.equipped.filter((id) => save.owned.includes(id));

  const item = (id) => ITEMS.find((i) => i.id === id);
  const catIndex = () => {
    let k = 0;
    for (let i = 0; i < CATS.length; i++) if (save.closed >= CATS[i].need) k = i;
    return k;
  };
  const cat = () => CATS[catIndex()];
  const next = () => CATS[catIndex() + 1] || null;
  const slots = () => cat().slots;

  // Почему вещь нельзя купить. null: можно.
  function whyNotBuy(id) {
    const it = item(id);
    if (!it) return 'Такого на складе нет.';
    if (save.owned.includes(id)) return 'Уже числится за отделом.';
    if (catIndex() < it.cat) return 'Выдают с категории «' + CATS[it.cat].name + '».';
    if (save.exp < it.cost) return 'Не хватает опыта: нужно ' + it.cost + '.';
    return null;
  }
  function buy(id) {
    const why = whyNotBuy(id);
    if (why) return why;
    save.exp -= item(id).cost;
    save.owned.push(id);
    if (save.equipped.length < slots()) save.equipped.push(id);
    persist();
    return null;
  }
  // взять с собой или оставить на складе
  function toggle(id) {
    if (!save.owned.includes(id)) return 'Сначала получите на складе.';
    const i = save.equipped.indexOf(id);
    if (i >= 0) save.equipped.splice(i, 1);
    else if (save.equipped.length >= slots()) return 'Больше ' + slots() + ' вещей на выезд не выдают.';
    else save.equipped.push(id);
    persist();
    return null;
  }
  // категория могла упасть при сбросе дела: лишнее остаётся на складе
  function trim() {
    while (save.equipped.length > slots()) save.equipped.pop();
  }
  trim();

  return {
    get exp() { return save.exp; },
    get closed() { return save.closed; },
    item, cat, catIndex, next, slots,
    owns: (id) => save.owned.includes(id),
    has: (id) => save.equipped.includes(id),
    used: () => save.equipped.length,
    whyNotBuy, buy, toggle,
    // опыт отделу. Возвращает, сколько начислено
    add(n) { save.exp += n; persist(); return n; },
    close() { save.closed += 1; trim(); persist(); },
    // объект привыкает: с каждым закрытием она замечает быстрее, но не более чем в 1.6 раза
    hard: () => Math.min(1.6, 1 + 0.12 * save.closed),
    reset() { save.exp = 0; save.closed = 0; save.owned = []; save.equipped = []; save.seen = {}; persist(); },
  };
}
