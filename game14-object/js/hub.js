// Офис НИИ между выездами: вахта, отдел кадров, склад, доска объектов, выезд.
// Ходьба, прицел и подсказки действия общие с выездом (js/game.js), здесь только что есть в офисе и что оно делает.
import { OFFICE } from './office-plan.js';
import { ITEMS, CATS, OBJECTS, AWARD } from './meta.js';

const GUARD_LINES = [
  'Пропуск. Проходите.',
  'Распишитесь, когда вернётесь.',
  'Четырнадцатый отдел дальше по коридору, справа.',
  'Склад до шести. Потом Палыч уходит.',
];
const GUARD_AFTER_DEATH = [
  'Ваш предшественник пропуск так и не сдал.',
  'Опять новенький. Фамилию на доску уже повесили.',
  'Там, говорят, телевизор. Вы его не трогайте.',
  'Прошлый с фонарём ходил. Досветился.',
];

export function createHub(deps) {
  const { rig, office, game, meta, audio, world } = deps;
  const ui = game.ui;
  const save = game.save;
  const P = OFFICE.points;

  let assigned = false;        // задание принято, можно выезжать
  let guardN = 0;
  let cardOpen = null;         // какая карточка сейчас на экране

  function closeCard() {
    if (!cardOpen) return;
    cardOpen = null;
    ui.hideCard();
    rig.setLocked(false);
  }
  function openCard(name, build) {
    cardOpen = name;
    rig.setLocked(true);
    audio.event('paper');
    ui.showCard(build);
  }
  const closeBtn = (text = 'Закрыть') => ui.button(text, closeCard, 'quiet');

  // ----- отдел кадров: личное дело и категория -----
  function showHr() {
    openCard('hr', (s) => {
      const cat = meta.cat(), next = meta.next();
      s.append(ui.node('div', 'org', 'НИИ «КОНТУР». ОТДЕЛ КАДРОВ'));
      s.append(ui.node('h1', '', 'ЛИЧНОЕ ДЕЛО № ' + game.fileNo(save.n)));
      s.append(ui.row('Сотрудник', game.nameOf(save.n)));
      s.append(ui.row('Должность', cat.title));
      s.append(ui.node('h2', '', 'ОТДЕЛ № 14'));
      s.append(ui.row('Категория отдела', cat.name));
      s.append(ui.row('Объектов закрыто', String(meta.closed)));
      s.append(ui.row('Сотрудников выбыло', String(save.dead.length)));
      s.append(ui.row('Опыт отдела', String(meta.exp)));
      s.append(ui.row('Вещей на выезд', String(meta.slots())));
      s.append(ui.node('p', 'small', next
        ? 'До категории «' + next.name + '»: закрыть ещё объектов: ' + (next.need - meta.closed) + '. С ней новая должность, новые вещи на складе' + (next.slots > cat.slots ? ' и ещё одно место в сумке.' : '.')
        : 'Выше категории нет.'));
      s.append(ui.node('p', 'small', 'Опыт идёт отделу, а не сотруднику: за закрытый объект ' + AWARD.close + ', за найденный блокнот ' + AWARD.book + ', за каждого выбывшего ' + AWARD.death + '.'));
      const bar = ui.node('div', 'bar');
      bar.append(closeBtn());
      bar.append(ui.button('Начать дело заново', () => { cardOpen = null; game.resetAll(); }, 'quiet'));
      s.append(bar);
    });
  }

  // ----- склад: получить и взять с собой -----
  function showStore(note) {
    openCard('store', (s) => {
      s.append(ui.node('div', 'org', 'НИИ «КОНТУР». СКЛАД'));
      s.append(ui.node('h1', '', 'ВЕДОМОСТЬ ВЫДАЧИ'));
      s.append(ui.row('Опыт отдела', String(meta.exp)));
      s.append(ui.row('С собой', meta.used() + ' из ' + meta.slots()));
      if (note) s.append(ui.node('p', 'warn', note));
      const list = ui.node('div', 'items');
      for (const it of ITEMS) {
        const box = ui.node('div', 'item' + (meta.has(it.id) ? ' on' : ''));
        const head = ui.node('div', 'row');
        const owned = meta.owns(it.id);
        const locked = meta.catIndex() < it.cat;
        head.append(ui.node('span', 'v name', it.name), ui.node('span', 'k', owned ? (meta.has(it.id) ? 'с собой' : 'на складе') : locked ? 'категория «' + CATS[it.cat].name + '»' : 'опыт: ' + it.cost));
        box.append(head, ui.node('p', 'small', it.text));
        let btn;
        if (owned) {
          btn = ui.button(meta.has(it.id) ? 'Оставить на складе' : 'Взять с собой', () => showStore(meta.toggle(it.id)), 'quiet');
        } else {
          const why = meta.whyNotBuy(it.id);
          btn = ui.button('Получить за ' + it.cost, () => {
            const err = meta.buy(it.id);
            if (!err) audio.event('key');
            showStore(err);
          }, 'quiet');
          if (why) { btn.disabled = true; btn.title = why; }
        }
        box.append(btn);
        list.append(box);
      }
      s.append(list);
      const bar = ui.node('div', 'bar');
      bar.append(closeBtn());
      s.append(bar);
    });
  }

  // ----- доска объектов: задание -----
  function showBoard() {
    openCard('board', (s) => {
      s.append(ui.node('div', 'org', 'НИИ «КОНТУР». ОТДЕЛ ВЫЕЗДНЫХ ОБСЛЕДОВАНИЙ'));
      s.append(ui.node('h1', '', 'ОБЪЕКТЫ ОТДЕЛА'));
      for (const o of OBJECTS) {
        const box = ui.node('div', 'item');
        const head = ui.node('div', 'row');
        let status;
        if (!o.ready) status = meta.catIndex() < o.cat ? 'категория «' + CATS[o.cat].name + '»' : 'пропуск не оформлен';
        else status = meta.closed ? 'закрыт ' + meta.closed + ' раз, открылся снова' : 'открыт';
        head.append(ui.node('span', 'v name', 'Объект ' + o.no + '. ' + o.name), ui.node('span', 'k', status));
        box.append(head);
        if (o.ready) {
          box.append(ui.node('p', 'small', 'Жильцы жалуются: из-под двери ванной идёт красный свет, телевизор работает круглые сутки, хозяйка с марта не открывает. Найти источник. Обесточить. Вернуться на лестничную площадку.'));
          if (meta.closed) box.append(ui.node('p', 'small', 'Объект привыкает к нам. С каждым разом она замечает быстрее.'));
          if (save.dead.length) box.append(ui.node('p', 'small', 'Тела прежних сотрудников с объекта не вывезены. При каждом был блокнот.'));
          box.append(ui.button(assigned ? 'Задание принято' : 'Принять задание', () => {
            assigned = true;
            closeCard();
            ui.say('Задание принято. Выезд в конце коридора.', 4.5);
          }));
        } else {
          box.append(ui.node('p', 'small', meta.catIndex() < o.cat ? 'Отделу третьей категории такие объекты не дают.' : 'Материалы у начальника отдела. Ждите.'));
        }
        s.append(box);
      }
      const bar = ui.node('div', 'bar');
      bar.append(closeBtn());
      s.append(bar);
    });
  }

  function readMemorial() {
    const list = save.dead.slice(-12);
    const text = list.length
      ? list.map((d) => '№ ' + d.n + '  ' + d.name).join('\n\n') + '\n\nФотографий на карточках нет. Не успели сделать.'
      : 'Доска пустая. Гвоздики под карточки уже вбиты.';
    ui.showRead('ВЫБЫЛИ ПРИ ИСПОЛНЕНИИ', text);
  }
  function guardTalk() {
    const pool = save.dead.length ? GUARD_LINES.concat(GUARD_AFTER_DEATH) : GUARD_LINES;
    ui.say('Вахтёр: «' + pool[guardN++ % pool.length] + '»', 4.5);
  }
  function tryLeave() {
    if (!assigned) { ui.say('Без задания не выпустят. Доска объектов в отделе № 14.', 4.5); audio.event('locked'); return; }
    audio.event('unlock');
    game.startRun();
  }

  // что в офисе можно тронуть
  function things() {
    return [
      { id: 'memorial', p: P.memorial, label: 'Доска выбывших', act: readMemorial, reach: 1.9 },
      { id: 'guard', p: P.guard, label: 'Вахтёр', act: guardTalk, reach: 1.9 },
      { id: 'hr', p: P.hr, label: 'Отдел кадров', act: showHr, reach: 1.7 },
      { id: 'store', p: P.store, label: 'Склад', act: () => showStore(), reach: 1.7 },
      { id: 'board', p: P.board, label: 'Доска объектов', act: showBoard, reach: 2.0 },
      { id: 'garage', p: P.garage, label: assigned ? 'Выехать на объект' : 'Выезд', act: tryLeave, reach: 1.7 },
      { id: 'street', p: P.street, label: 'Выход на улицу', act: () => ui.say('Рабочий день не окончен.'), reach: 1.6 },
    ];
  }

  // Войти в офис. kind: 'boot' первый вход, 'dead' пришёл новый сотрудник, 'won' вернулся с объекта.
  function enter(kind) {
    world.go('office');
    office.setMemorial(save.dead);
    assigned = false;
    cardOpen = null;
    const sp = OFFICE.spawn;
    rig.teleport(sp.x, sp.z, 0, 0);
    rig.setLight(false);
    rig.setLocked(false);
    if (kind === 'dead') ui.say('Сотрудник № ' + save.n + '. Первый день. На доске в вестибюле новая фамилия.', 5.5);
    else if (kind === 'won') ui.say('Объект закрыт. Опыт отдела: ' + meta.exp + '. Загляните в отдел кадров и на склад.', 6);
    else ui.say('Отдел № 14 дальше по коридору, справа. Задание на доске объектов.', 6);
  }

  return {
    plan: OFFICE,
    things, enter, closeCard,
    get cardOpen() { return cardOpen; },
    get assigned() { return assigned; },
    // для проверок и снимков
    open(name) { if (name === 'hr') showHr(); else if (name === 'store') showStore(); else if (name === 'board') showBoard(); },
    accept() { assigned = true; },
  };
}
