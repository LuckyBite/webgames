// «Лаборатория»: инспектор значений для любой игры, как панель Inspector в Unity. Один файл, без зависимостей.
// Как подключить к игре:
//   1) в игре есть объект настроек TUNE (плоский: ключ -> число, цвет, строка или bool) и список SCHEMA описаний;
//   2) в конце файла настроек: `await loadOverrides('имя-игры', TUNE)`, чтобы подмешать tune.json и локальные правки;
//   3) в главном файле: `if (location.search.includes('lab')) openLab({ game, tune: TUNE, defaults: DEFAULTS, schema: SCHEMA, onChange, watch, actions })`.
// Панель открывается по адресу игры с ?lab=1. Правки действуют сразу, хранятся в браузере,
// кнопка «Скачать tune.json» сохраняет файл: положите его рядом с игрой, и значения станут для всех игроков.

const LS = (game) => `lab.${game}`;

// Подмешивает значения: умолчания < tune.json рядом с игрой < локальные правки (только в режиме ?lab).
export async function loadOverrides(game, tune, base = import.meta.url) {
  try {
    const r = await fetch(new URL('tune.json', base), { cache: 'no-cache' });
    if (r.ok) merge(tune, await r.json());
  } catch (e) { /* файла нет: так и задумано */ }
  if (typeof location !== 'undefined' && /[?&]lab\b/.test(location.search)) {
    try { merge(tune, JSON.parse(localStorage.getItem(LS(game)) || '{}')); } catch (e) { /* битые данные игнорируем */ }
  }
  return tune;
}
function merge(tune, src) {
  for (const k of Object.keys(src || {})) if (k in tune && typeof src[k] === typeof tune[k]) tune[k] = src[k];
}

const CSS = `
#lab{position:fixed;top:0;right:0;bottom:0;width:340px;max-width:92vw;z-index:9999;background:#151a21;color:#dfe6ee;font:13px/1.35 system-ui,Segoe UI,Arial,sans-serif;
  display:flex;flex-direction:column;box-shadow:-6px 0 24px rgba(0,0,0,.4);transform:translateX(0);transition:transform .2s}
#lab.closed{transform:translateX(100%)} #lab *{box-sizing:border-box}
#labTab{position:fixed;top:12px;right:0;z-index:9998;background:#151a21;color:#dfe6ee;border:0;border-radius:8px 0 0 8px;padding:8px 10px;cursor:pointer;font:700 13px system-ui;box-shadow:-3px 3px 10px rgba(0,0,0,.3)}
#lab.closed + #labTab{display:block} #lab:not(.closed) + #labTab{display:none}
#lab header{display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid #2a323d}
#lab header b{flex:1;font-size:14px} #lab header button{background:#2a323d;color:#dfe6ee;border:0;border-radius:6px;padding:4px 9px;cursor:pointer}
#lab .search{margin:8px 12px 4px;padding:7px 9px;border-radius:6px;border:1px solid #2a323d;background:#0f1319;color:#dfe6ee;width:calc(100% - 24px)}
#lab .body{flex:1;overflow:auto;padding:4px 0 12px}
#lab details{border-bottom:1px solid #202833} #lab summary{cursor:pointer;padding:9px 12px;font-weight:700;color:#9fc8ff;user-select:none}
#lab .row{display:grid;grid-template-columns:1fr auto;gap:2px 8px;padding:5px 12px;align-items:center}
#lab .row label{color:#c5ced9} #lab .row.ch label{color:#ffd24a} #lab .row small{grid-column:1/3;color:#76808c;font-size:11px}
#lab .row .ctl{display:flex;gap:6px;align-items:center;grid-column:1/3}
#lab input[type=range]{flex:1;accent-color:#4aa3ff;min-width:0} #lab input[type=number]{width:74px}
#lab input[type=number],#lab input[type=text],#lab textarea{background:#0f1319;color:#dfe6ee;border:1px solid #2a323d;border-radius:5px;padding:4px 6px;font:inherit}
#lab textarea{width:100%;resize:vertical;min-height:40px} #lab input[type=color]{width:44px;height:26px;border:0;background:none;padding:0}
#lab .rst{background:none;border:0;color:#76808c;cursor:pointer;font-size:14px;padding:0 2px} #lab .row.ch .rst{color:#ffd24a}
#lab .watch div{display:flex;justify-content:space-between;padding:2px 12px;color:#c5ced9} #lab .watch span{color:#7ee0a6;font-variant-numeric:tabular-nums}
#lab footer{display:flex;flex-wrap:wrap;gap:6px;padding:10px 12px;border-top:1px solid #2a323d}
#lab footer button,#lab .act button{background:#2d6cdf;color:#fff;border:0;border-radius:6px;padding:6px 9px;cursor:pointer;font:inherit}
#lab footer button.sec{background:#2a323d} #lab .act{display:flex;flex-wrap:wrap;gap:6px;padding:8px 12px}
#lab .toast{position:absolute;left:12px;bottom:56px;background:#2a323d;border-radius:6px;padding:5px 9px;opacity:0;transition:opacity .2s;pointer-events:none}
#lab .toast.on{opacity:1}`;

export function openLab({ game, tune, defaults, schema, onChange = () => {}, watch = [], actions = [] }) {
  const style = document.createElement('style'); style.textContent = CSS; document.head.append(style);
  const root = document.createElement('div'); root.id = 'lab';
  root.innerHTML = `<header><b>Лаборатория · ${game}</b><button id="labX" title="Свернуть (клавиша \`)">⟩</button></header>
    <input class="search" placeholder="Поиск по названию или ключу">
    <div class="body"></div>
    <footer><button id="labSave">Сохранить</button><button id="labCopy" class="sec">Копировать JSON</button><button id="labDl" class="sec">Скачать tune.json</button><button id="labImp" class="sec">Вставить JSON</button><button id="labRst" class="sec">Сбросить всё</button></footer>
    <div class="toast"></div>`;
  const tab = document.createElement('button'); tab.id = 'labTab'; tab.textContent = '⚙ Лаборатория';
  document.body.append(root, tab);
  const body = root.querySelector('.body'), toast = root.querySelector('.toast');
  // игровой ввод не должен срабатывать от кликов и набора текста в панели
  for (const ev of ['keydown', 'keyup', 'pointerdown', 'mousedown', 'touchstart', 'touchend', 'wheel']) root.addEventListener(ev, (e) => e.stopPropagation());
  const say = (m) => { toast.textContent = m; toast.classList.add('on'); setTimeout(() => toast.classList.remove('on'), 1400); };
  const save = () => { try { localStorage.setItem(LS(game), JSON.stringify(changed())); } catch (e) { /* без хранилища правки живут до перезагрузки */ } };
  const changed = () => { const o = {}; for (const k of Object.keys(defaults)) if (tune[k] !== defaults[k]) o[k] = tune[k]; return o; };

  const rows = new Map();
  function set(k, v, fromUi) {
    tune[k] = v; const r = rows.get(k);
    r.el.classList.toggle('ch', tune[k] !== defaults[k]);
    if (!fromUi) for (const inp of r.inputs) { if (inp.type === 'checkbox') inp.checked = v; else inp.value = v; }
    save(); onChange(k, v);
  }
  const groups = new Map();
  for (const f of schema) {
    if (!groups.has(f.group)) {
      const d = document.createElement('details'); d.open = f.group === schema[0].group;
      d.innerHTML = `<summary>${f.group}</summary>`; body.append(d); groups.set(f.group, d);
    }
    const el = document.createElement('div'); el.className = 'row';
    const id = `lab_${f.key}`; const inputs = [];
    const type = f.type || (typeof defaults[f.key] === 'number' ? 'number' : typeof defaults[f.key] === 'boolean' ? 'bool' : String(defaults[f.key]).startsWith('#') && f.type !== 'text' ? 'color' : 'text');
    el.innerHTML = `<label for="${id}">${f.label}</label><button class="rst" title="Вернуть умолчание">↺</button>${f.hint ? `<small>${f.hint}</small>` : ''}<div class="ctl"></div>`;
    const ctl = el.querySelector('.ctl');
    const val = tune[f.key];
    if (type === 'number') {
      const rg = Object.assign(document.createElement('input'), { type: 'range', min: f.min, max: f.max, step: f.step || 'any', value: val });
      const nb = Object.assign(document.createElement('input'), { type: 'number', id, min: f.min, max: f.max, step: f.step || 'any', value: val });
      rg.oninput = () => { nb.value = rg.value; set(f.key, +rg.value, true); };
      nb.oninput = () => { if (nb.value !== '') { rg.value = nb.value; set(f.key, +nb.value, true); } };
      ctl.append(rg, nb); inputs.push(rg, nb);
    } else if (type === 'color') {
      const c = Object.assign(document.createElement('input'), { type: 'color', id, value: val });
      const t = Object.assign(document.createElement('input'), { type: 'text', value: val, size: 8 });
      c.oninput = () => { t.value = c.value; set(f.key, c.value, true); };
      t.onchange = () => { if (/^#[0-9a-f]{6}$/i.test(t.value)) { c.value = t.value; set(f.key, t.value, true); } };
      ctl.append(c, t); inputs.push(c, t);
    } else if (type === 'bool') {
      const c = Object.assign(document.createElement('input'), { type: 'checkbox', id, checked: val });
      c.onchange = () => set(f.key, c.checked, true); ctl.append(c); inputs.push(c);
    } else {
      const long = String(val).length > 34 || f.long;
      const t = long ? Object.assign(document.createElement('textarea'), { id, value: val, rows: 2 }) : Object.assign(document.createElement('input'), { type: 'text', id, value: val });
      t.oninput = () => set(f.key, t.value, true); ctl.append(t); inputs.push(t); t.style.width = '100%';
    }
    el.querySelector('.rst').onclick = () => set(f.key, defaults[f.key], false);
    el.classList.toggle('ch', tune[f.key] !== defaults[f.key]);
    el._text = (f.label + ' ' + f.key + ' ' + f.group).toLowerCase();
    rows.set(f.key, { el, inputs }); groups.get(f.group).append(el);
  }
  // живые значения игры (только чтение)
  let upd = () => {};
  if (watch.length) {
    const d = document.createElement('details'); d.open = true; d.innerHTML = '<summary>Сейчас в игре</summary><div class="watch"></div>'; body.prepend(d);
    const box = d.querySelector('.watch'); const els = watch.map((w) => { const r = document.createElement('div'); r.innerHTML = `${w.label}<span></span>`; box.append(r); return r.lastChild; });
    upd = () => watch.forEach((w, i) => { try { els[i].textContent = w.get(); } catch (e) { els[i].textContent = '—'; } });
    setInterval(upd, 250); upd();
  }
  if (actions.length) {
    const d = document.createElement('div'); d.className = 'act'; for (const a of actions) { const b = document.createElement('button'); b.textContent = a.label; b.onclick = () => a.run(); d.append(b); } body.prepend(d);
  }
  root.querySelector('.search').oninput = (e) => {
    const q = e.target.value.trim().toLowerCase();
    for (const [, r] of rows) r.el.style.display = !q || r.el._text.includes(q) ? '' : 'none';
    for (const d of groups.values()) { if (q) d.open = true; }
  };
  const toggle = () => root.classList.toggle('closed');
  root.querySelector('#labX').onclick = toggle; tab.onclick = toggle;
  addEventListener('keydown', (e) => { if (e.key === '`' || e.key === 'ё' && e.ctrlKey) toggle(); });
  // «Сохранить»: пишет tune.json рядом с игрой (работает на локальном сервере разработки), иначе скачивает файл
  const download = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(changed(), null, 2)], { type: 'application/json' })); a.download = 'tune.json'; a.click(); };
  root.querySelector('#labSave').onclick = async () => {
    try {
      const r = await fetch(new URL('tune.json', import.meta.url), { method: 'POST', body: JSON.stringify(changed(), null, 2) });
      if (r.ok) { say('Сохранено в tune.json'); return; }
    } catch (e) { /* нет сервера записи */ }
    download(); say('Сервер не принимает запись: файл скачан');
  };
  root.querySelector('#labCopy').onclick = async () => { const s = JSON.stringify(changed(), null, 2); try { await navigator.clipboard.writeText(s); say('Скопировано'); } catch (e) { prompt('Скопируйте', s); } };
  root.querySelector('#labDl').onclick = () => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(changed(), null, 2)], { type: 'application/json' })); a.download = 'tune.json'; a.click(); say('tune.json скачан: положите рядом с игрой');
  };
  root.querySelector('#labImp').onclick = () => {
    const s = prompt('Вставьте JSON с настройками'); if (!s) return;
    try { const o = JSON.parse(s); for (const k of Object.keys(o)) if (rows.has(k) && typeof o[k] === typeof defaults[k]) set(k, o[k], false); say('Применено'); } catch (e) { say('Не получилось прочитать JSON'); }
  };
  root.querySelector('#labRst').onclick = () => { if (confirm('Вернуть все значения по умолчанию?')) { for (const k of rows.keys()) set(k, defaults[k], false); say('Сброшено'); } };
  // применяем уже сохранённые правки к игре (она могла стартовать с умолчаниями до панели)
  for (const k of Object.keys(changed())) onChange(k, tune[k]);
  return { set, refresh: upd };
}
