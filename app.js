/* ===== Daily habits — v0.1 =====
   Data lives in this browser's localStorage (keys below).
   The whole app shows ONE month at a time (switch it in the header). */

const KEYS = { habits: 'habits.list', days: 'habits.days' };

const store = {
  load(key, fallback) {
    try { const v = JSON.parse(localStorage.getItem(key)); return v === null || v === undefined ? fallback : v; }
    catch (e) { console.error('Load failed', e); return fallback; }
  },
  save(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); }
    catch (e) { console.error('Save failed', e); alert('Could not save data in this browser.'); }
  }
};

let habits = store.load(KEYS.habits, []);   // { id, name, points }
let days   = store.load(KEYS.days, {});     // { 'YYYY-MM-DD': { date, done:[{id,name,points}], bed, wake, note, meals:[{id,type,text}] } }
if (!Array.isArray(habits)) habits = [];
if (!days || Array.isArray(days) || typeof days !== 'object') days = {};

/* ---------- Helpers ---------- */
const $ = (id) => document.getElementById(id);
const pad = (n) => String(n).padStart(2, '0');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
const ym = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
const dateOf = (month, day) => `${month}-${pad(day)}`;
const todayStr = () => { const d = new Date(); return dateOf(ym(d), d.getDate()); };
const daysInMonth = (m) => { const [y, mo] = m.split('-').map(Number); return new Date(y, mo, 0).getDate(); };
const monthLabel = (m) => { const [y, mo] = m.split('-').map(Number); return new Date(y, mo - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }); };
const fmtDay = (s) => new Date(s + 'T00:00').toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const fmtShort = (s) => new Date(s + 'T00:00').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
const toMin = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const fmtPts = (n) => (n > 0 ? `+${n}` : String(n));
function fmtHours(min) {
  const h = Math.floor(min / 60), m = min % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/* ---------- Entry helpers ---------- */
const newEntry = (date) => ({ date, done: [], bed: '', wake: '', note: '', meals: [] });
const entryOf = (date) => days[date] || null;
const pointsOf = (e) => (e ? e.done.reduce((s, h) => s + h.points, 0) : 0);
function sleepMinOf(e) {
  if (!e || !e.bed || !e.wake) return null;
  let d = toMin(e.wake) - toMin(e.bed);
  if (d < 0) d += 1440;          // went to bed before midnight
  return d === 0 ? null : d;
}
const isEmptyEntry = (e) => e.done.length === 0 && !e.bed && !e.wake && e.note.trim() === '' && e.meals.length === 0;
const monthEntries = () => Object.values(days).filter((e) => e.date.startsWith(viewMonth)).sort((a, b) => a.date.localeCompare(b.date));

let savedTimer = null;
function flashSaved() {
  $('d-saved').textContent = 'Saved';
  clearTimeout(savedTimer);
  savedTimer = setTimeout(() => ($('d-saved').textContent = ''), 1500);
}
// Change the selected day's entry; empty entries are not kept.
function mutate(fn) {
  const e = days[selectedDate] || newEntry(selectedDate);
  fn(e);
  if (isEmptyEntry(e)) delete days[selectedDate]; else days[selectedDate] = e;
  store.save(KEYS.days, days);
  flashSaved();
}

/* ---------- Month / day state ---------- */
let viewMonth = ym(new Date());
let selectedDate = todayStr();
let currentView = 'day';

function renderHeader() {
  $('month-label').textContent = monthLabel(viewMonth);
  $('month-today').hidden = selectedDate === todayStr();
}
function setDate(date) {
  selectedDate = date;
  viewMonth = date.slice(0, 7);
  renderHeader();
  renderView(currentView);
}
function shiftMonth(delta) {
  const [y, m] = viewMonth.split('-').map(Number);
  const day = Number(selectedDate.slice(8));
  const target = new Date(y, m - 1 + delta, 1);
  const month = ym(target);
  setDate(dateOf(month, Math.min(day, daysInMonth(month))));
}
$('month-prev').addEventListener('click', () => shiftMonth(-1));
$('month-next').addEventListener('click', () => shiftMonth(1));
$('month-today').addEventListener('click', () => setDate(todayStr()));

function stepDay(delta) {
  const d = new Date(selectedDate + 'T00:00');
  d.setDate(d.getDate() + delta);
  setDate(dateOf(ym(d), d.getDate()));
}
$('d-prev').addEventListener('click', () => stepDay(-1));
$('d-next').addEventListener('click', () => stepDay(1));
$('d-date').addEventListener('change', (e) => { if (e.target.value) setDate(e.target.value); });

/* ---------- Tabs ---------- */
document.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => showView(b.dataset.view)));
function showView(view) {
  currentView = view;
  document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('is-active', b.dataset.view === view));
  ['day', 'history', 'stats', 'sleep', 'habits'].forEach((v) => { $('view-' + v).hidden = v !== view; });
  renderHeader();
  renderView(view);
}
function renderView(view) {
  ({ day: renderDay, history: renderHistory, stats: renderStats, sleep: renderSleep, habits: renderHabits })[view]();
}

/* ================= DAY ================= */
function renderDay() {
  const input = $('d-date');
  input.min = `${viewMonth}-01`;
  input.max = dateOf(viewMonth, daysInMonth(viewMonth));
  input.value = selectedDate;
  const e = entryOf(selectedDate);
  $('d-bed').value = e ? e.bed : '';
  $('d-wake').value = e ? e.wake : '';
  $('d-note').value = e ? e.note : '';
  renderHabitChecks();
  renderMeals();
  renderDaySummary();
}

function renderDaySummary() {
  const e = entryOf(selectedDate);
  $('d-points').textContent = String(pointsOf(e));
  const min = sleepMinOf(e);
  $('d-sleep').textContent = min === null ? '–' : fmtHours(min);
  $('d-sleep-note').textContent = min === null
    ? 'Enter both times to count your sleep. Bed time is the night before; wake time is this morning.'
    : `Slept ${fmtHours(min)}.`;
}

function renderHabitChecks() {
  const ul = $('d-habits');
  ul.replaceChildren();
  const done = (entryOf(selectedDate) || newEntry(selectedDate)).done;
  const rows = habits.map((h) => ({ ...h, removed: false }));
  done.filter((d) => !habits.some((h) => h.id === d.id)).forEach((d) => rows.push({ ...d, removed: true }));

  if (rows.length === 0) {
    const li = el('li', 'empty', 'No habits yet. ');
    const b = el('button', 'link-btn', 'Add your first habit');
    b.type = 'button';
    b.addEventListener('click', () => showView('habits'));
    li.append(b, '.');
    ul.append(li);
    return;
  }

  rows.forEach((h) => {
    const snap = done.find((d) => d.id === h.id);
    const li = document.createElement('li');
    const label = el('label', 'check-row' + (snap ? ' is-done' : ''));
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = !!snap;
    const name = el('span', 'check-name', h.name);
    if (h.removed) name.append(' ', el('small', '', '(removed habit)'));
    const pts = el('span', 'check-pts', fmtPts(snap ? snap.points : h.points));
    label.append(box, name, pts);
    box.addEventListener('change', () => {
      mutate((e) => {
        const i = e.done.findIndex((d) => d.id === h.id);
        if (box.checked && i < 0) e.done.push({ id: h.id, name: h.name, points: h.points });
        else if (!box.checked && i >= 0) e.done.splice(i, 1);
      });
      label.classList.toggle('is-done', box.checked);
      pts.textContent = fmtPts(h.points);
      renderDaySummary();
    });
    li.append(label);
    ul.append(li);
  });
}

['d-bed', 'd-wake'].forEach((id) => $(id).addEventListener('change', () => {
  mutate((e) => { e.bed = $('d-bed').value; e.wake = $('d-wake').value; });
  renderDaySummary();
}));
$('d-note').addEventListener('input', () => mutate((e) => { e.note = $('d-note').value; }));

function renderMeals() {
  const ul = $('d-meals');
  ul.replaceChildren();
  const e = entryOf(selectedDate);
  const meals = e ? e.meals : [];
  if (meals.length === 0) { ul.append(el('li', 'empty', 'No meals added yet.')); return; }
  meals.forEach((m) => {
    const li = document.createElement('li');
    const text = el('span');
    text.append(el('span', 'meal-type', m.type), m.text);
    const x = el('button', 'x-btn', '×');
    x.type = 'button';
    x.setAttribute('aria-label', `Remove ${m.type}: ${m.text}`);
    x.addEventListener('click', () => {
      mutate((en) => { en.meals = en.meals.filter((k) => k.id !== m.id); });
      renderMeals();
    });
    li.append(text, x);
    ul.append(li);
  });
}
$('meal-form').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const text = $('m-text').value.trim();
  if (!text) return;
  mutate((e) => { e.meals.push({ id: uid(), type: $('m-type').value, text }); });
  $('m-text').value = '';
  renderMeals();
  $('m-text').focus();
});

/* ================= HISTORY ================= */
function renderHistory() {
  const ul = $('h-days');
  ul.replaceChildren();
  const n = daysInMonth(viewMonth);
  for (let d = 1; d <= n; d++) {
    const date = dateOf(viewMonth, d);
    const e = entryOf(date);
    const li = document.createElement('li');
    const btn = el('button', 'pick-btn' + (date === selectedDate ? ' is-selected' : '') + (e ? '' : ' is-empty'));
    btn.type = 'button';
    btn.setAttribute('aria-pressed', String(date === selectedDate));
    const min = sleepMinOf(e);
    const meta = e ? `${pointsOf(e)} pts${min !== null ? ' · ' + fmtHours(min) : ''}` : 'nothing logged';
    btn.append(el('span', '', fmtShort(date)), el('span', 'pick-meta', meta));
    btn.addEventListener('click', () => { selectedDate = date; renderHeader(); renderHistory(); });
    li.append(btn);
    ul.append(li);
  }
  renderHistoryDetail();
  $('export-hint').textContent = `Export the days logged in ${monthLabel(viewMonth)} (${plural(monthEntries().length, 'day')}).`;
}

function statBlock(num, cap) {
  const d = el('div');
  d.append(el('span', 'big', num), el('span', 'cap', cap));
  return d;
}
function renderHistoryDetail() {
  const box = $('h-detail');
  box.replaceChildren();
  const e = entryOf(selectedDate);
  const head = el('div', 'profile-head');
  head.append(el('h2', '', fmtDay(selectedDate)));
  const edit = el('button', 'btn primary', e ? 'Edit this day' : 'Log this day');
  edit.type = 'button';
  edit.addEventListener('click', () => showView('day'));
  head.append(edit);
  box.append(head);

  if (!e) { box.append(el('p', 'empty', 'Nothing logged for this day.')); return; }

  const min = sleepMinOf(e);
  const stats = el('div', 'detail-stats');
  stats.append(statBlock(String(pointsOf(e)), 'points'), statBlock(String(e.done.length), e.done.length === 1 ? 'habit done' : 'habits done'), statBlock(min === null ? '–' : fmtHours(min), 'sleep'));
  box.append(stats);

  box.append(el('h3', 'sub', 'Habits'));
  if (e.done.length === 0) box.append(el('p', 'empty', 'No habits ticked.'));
  else {
    const ul = el('ul', 'done-list');
    e.done.forEach((h) => {
      const li = document.createElement('li');
      li.append(el('span', '', h.name), el('span', 'pts', fmtPts(h.points)));
      ul.append(li);
    });
    box.append(ul);
  }

  box.append(el('h3', 'sub', 'Sleep'));
  box.append(el('p', '', e.bed || e.wake ? `Bed ${e.bed || '–'} → woke ${e.wake || '–'}${min !== null ? ` (${fmtHours(min)})` : ''}` : 'No sleep times logged.'));

  box.append(el('h3', 'sub', 'Meals'));
  if (e.meals.length === 0) box.append(el('p', 'empty', 'No meals logged.'));
  else {
    const ul = el('ul', 'done-list');
    e.meals.forEach((m) => {
      const li = document.createElement('li');
      const left = el('span');
      left.append(el('span', 'meal-type', m.type), m.text);
      li.append(left);
      ul.append(li);
    });
    box.append(ul);
  }

  if (e.note.trim()) {
    box.append(el('h3', 'sub', 'Note'));
    box.append(el('p', 'note-box', e.note));
  }
}

/* ---------- Export / import ---------- */
function download(filename, text, mime) {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function exportStatus(text) {
  $('export-status').textContent = text;
  setTimeout(() => ($('export-status').textContent = ''), 4000);
}
const csvCell = (v) => `"${String(v).replace(/"/g, '""')}"`;

$('btn-csv').addEventListener('click', () => {
  const list = monthEntries();
  if (list.length === 0) { exportStatus(`Nothing logged in ${monthLabel(viewMonth)} to export.`); return; }
  const rows = [['Date', 'Points', 'Habits done', 'Went to bed', 'Woke up', 'Sleep hours', 'Note', 'Meals']];
  list.forEach((e) => {
    const min = sleepMinOf(e);
    rows.push([
      e.date,
      pointsOf(e),
      e.done.map((h) => `${h.name} (${fmtPts(h.points)})`).join('; '),
      e.bed,
      e.wake,
      min === null ? '' : (min / 60).toFixed(2),
      e.note.replace(/\r?\n/g, ' '),
      e.meals.map((m) => `${m.type}: ${m.text}`).join('; ')
    ]);
  });
  const csv = '\ufeff' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
  download(`habits-${viewMonth}.csv`, csv, 'text/csv;charset=utf-8');
  exportStatus(`Exported ${plural(list.length, 'day')} as CSV`);
});
$('btn-json').addEventListener('click', () => {
  const list = monthEntries();
  if (list.length === 0) { exportStatus(`Nothing logged in ${monthLabel(viewMonth)} to export.`); return; }
  download(`habits-${viewMonth}.json`, JSON.stringify({ app: 'daily-habits', type: 'month', month: viewMonth, exportedAt: new Date().toISOString(), habits, days: list }, null, 2), 'application/json');
  exportStatus(`Exported ${plural(list.length, 'day')} as JSON`);
});
$('btn-backup').addEventListener('click', () => {
  download(`habits-backup-${todayStr()}.json`, JSON.stringify({ app: 'daily-habits', type: 'backup', version: 1, exportedAt: new Date().toISOString(), habits, days }, null, 2), 'application/json');
  exportStatus('Backup file downloaded');
});
$('btn-import').addEventListener('click', () => $('import-file').click());
$('import-file').addEventListener('change', async (ev) => {
  const file = ev.target.files[0];
  ev.target.value = '';
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!data || !Array.isArray(data.habits) || !data.days) throw new Error('bad format');
    const incoming = Array.isArray(data.days) ? data.days : Object.values(data.days);

    const idMap = new Map();
    let addedHabits = 0, addedDays = 0;
    data.habits.forEach((h) => {
      if (!h || !h.id || typeof h.name !== 'string' || !Number.isFinite(h.points)) return;
      const same = habits.find((x) => x.id === h.id) || habits.find((x) => x.name.toLowerCase() === h.name.toLowerCase());
      if (same) { idMap.set(h.id, same.id); return; }
      habits.push({ id: h.id, name: h.name, points: h.points });
      idMap.set(h.id, h.id);
      addedHabits++;
    });
    incoming.forEach((e) => {
      if (!e || !/^\d{4}-\d{2}-\d{2}$/.test(e.date) || days[e.date]) return;
      const entry = {
        date: e.date,
        done: (Array.isArray(e.done) ? e.done : []).filter((h) => h && typeof h.name === 'string' && Number.isFinite(h.points))
          .map((h) => ({ id: idMap.get(h.id) || h.id || uid(), name: h.name, points: h.points })),
        bed: typeof e.bed === 'string' ? e.bed : '',
        wake: typeof e.wake === 'string' ? e.wake : '',
        note: typeof e.note === 'string' ? e.note : '',
        meals: (Array.isArray(e.meals) ? e.meals : []).filter((m) => m && typeof m.text === 'string')
          .map((m) => ({ id: m.id || uid(), type: m.type || 'Snack', text: m.text }))
      };
      if (isEmptyEntry(entry)) return;
      days[e.date] = entry;
      addedDays++;
    });
    store.save(KEYS.habits, habits);
    store.save(KEYS.days, days);
    renderView(currentView);
    exportStatus(`Imported ${plural(addedDays, 'day')} and ${plural(addedHabits, 'habit')}`);
  } catch (err) {
    console.error(err);
    alert('This file could not be imported. Choose a file exported from this app.');
  }
});

/* ================= Charts ================= */
// valueFor(dateStr) returns a number, or null when nothing was logged that day.
function dayChart(container, valueFor, label, titleFor) {
  container.replaceChildren();
  const n = daysInMonth(viewMonth);
  const vals = [];
  for (let d = 1; d <= n; d++) vals.push(valueFor(dateOf(viewMonth, d)));
  const positives = vals.filter((v) => v !== null && v > 0);
  const max = Math.max(1, ...positives);
  const best = positives.length ? Math.max(...positives) : null;

  const wrap = el('div', 'vbars');
  wrap.style.setProperty('--n', String(n));
  vals.forEach((v, i) => {
    const date = dateOf(viewMonth, i + 1);
    const col = el('button', 'vcol' + (v !== null && v === best ? ' is-best' : '') + (date === selectedDate ? ' is-selected' : ''));
    col.type = 'button';
    const title = `${fmtShort(date)}: ${v === null ? 'nothing logged' : titleFor(v)}`;
    col.title = title;
    col.setAttribute('aria-label', title);
    const track = el('span', 'vtrack');
    const fill = el('span', 'vfill');
    fill.style.height = v !== null && v > 0 ? `${Math.max(4, (v / max) * 100)}%` : '0';
    track.append(fill);
    col.append(el('span', 'vval', v === null ? '' : label(v)), track, el('span', 'vlab', String(i + 1)));
    col.addEventListener('click', () => { selectedDate = date; showView('history'); });
    wrap.append(col);
  });
  container.append(wrap);
}

/* ================= MONTH STATS ================= */
function renderStats() {
  const list = monthEntries();
  const total = list.reduce((s, e) => s + pointsOf(e), 0);
  const avg = list.length ? total / list.length : 0;
  let bestEntry = null;
  list.forEach((e) => { if (!bestEntry || pointsOf(e) > pointsOf(bestEntry)) bestEntry = e; });

  $('st-total').textContent = String(total);
  $('st-total-label').textContent = `points in ${monthLabel(viewMonth)}`;
  $('st-days').textContent = String(list.length);
  $('st-avg').textContent = list.length ? String(Math.round(avg * 10) / 10) : '0';
  $('st-best').textContent = bestEntry ? String(pointsOf(bestEntry)) : '–';
  $('st-best-label').textContent = bestEntry ? `best day, ${fmtShort(bestEntry.date)}` : 'best day';

  dayChart($('chart-points'), (date) => (days[date] ? pointsOf(days[date]) : null), (v) => String(v), (v) => plural(v, 'point'));

  // Habits: how many days each one was done this month
  const map = new Map();
  habits.forEach((h) => map.set(h.id, { name: h.name, count: 0, points: 0 }));
  list.forEach((e) => e.done.forEach((h) => {
    if (!map.has(h.id)) map.set(h.id, { name: h.name, count: 0, points: 0 });
    const r = map.get(h.id);
    r.count++;
    r.points += h.points;
  }));
  const rows = [...map.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  const box = $('st-habits');
  box.replaceChildren();
  if (rows.length === 0) { box.append(el('p', 'empty', 'No habits yet. Add some in the Habits tab.')); return; }
  const max = Math.max(1, ...rows.map((r) => r.count));
  rows.forEach((r) => {
    const row = el('div', 'bar-row');
    const track = el('div', 'bar-track');
    const fill = el('div', 'bar-fill');
    fill.style.width = `${(r.count / max) * 100}%`;
    track.append(fill);
    const meta = el('span', 'bar-meta');
    const pct = list.length ? Math.round((r.count / list.length) * 100) : 0;
    const strong = el('strong', '', plural(r.count, 'time'));
    meta.append(strong, ` · ${pct}% · ${r.points} pts`);
    row.append(el('span', 'bar-label', r.name), track, meta);
    row.title = r.name;
    box.append(row);
  });
}

/* ================= SLEEP ================= */
function renderSleep() {
  const nights = monthEntries().map((e) => ({ e, min: sleepMinOf(e) })).filter((x) => x.min !== null);
  const mins = nights.map((x) => x.min);
  $('sl-count').textContent = String(nights.length);
  $('sl-avg').textContent = nights.length ? fmtHours(Math.round(mins.reduce((a, b) => a + b, 0) / mins.length)) : '–';
  $('sl-max').textContent = nights.length ? fmtHours(Math.max(...mins)) : '–';
  $('sl-min').textContent = nights.length ? fmtHours(Math.min(...mins)) : '–';

  dayChart($('chart-sleep'), (date) => { const m = sleepMinOf(days[date]); return m === null ? null : m / 60; },
    (v) => (Math.round(v * 10) / 10).toString(), (v) => fmtHours(Math.round(v * 60)));

  const box = $('sl-table');
  box.replaceChildren();
  if (nights.length === 0) { box.append(el('p', 'empty', `No sleep logged in ${monthLabel(viewMonth)}. Add bed and wake times in the Day tab.`)); return; }
  const table = document.createElement('table');
  const thead = document.createElement('thead');
  const hr = document.createElement('tr');
  ['Day', 'Went to bed', 'Woke up', 'Slept'].forEach((t) => hr.append(el('th', '', t)));
  thead.append(hr);
  const tbody = document.createElement('tbody');
  nights.forEach(({ e, min }) => {
    const tr = document.createElement('tr');
    const first = document.createElement('td');
    const link = el('button', 'link-btn', fmtShort(e.date));
    link.type = 'button';
    link.addEventListener('click', () => { selectedDate = e.date; showView('history'); });
    first.append(link);
    tr.append(first, el('td', '', e.bed), el('td', '', e.wake), el('td', '', fmtHours(min)));
    tbody.append(tr);
  });
  table.append(thead, tbody);
  box.append(table);
}

/* ================= HABITS ================= */
const parsePoints = (v) => { const n = Number(v); return Number.isInteger(n) && n >= -999 && n <= 999 && String(v).trim() !== '' ? n : null; };

function renderHabits() {
  const ul = $('h-list');
  ul.replaceChildren();
  if (habits.length === 0) {
    const li = el('li', 'empty', 'No habits yet. Add one above, or ');
    const b = el('button', 'link-btn', 'start with 3 examples');
    b.type = 'button';
    b.addEventListener('click', () => {
      [['Pray Fajr in the mosque', 20], ['Go to gym', 15], ['Work 4 hours', 10]].forEach(([name, points]) => habits.push({ id: uid(), name, points }));
      store.save(KEYS.habits, habits);
      renderHabits();
    });
    li.append(b, '.');
    ul.append(li);
    return;
  }
  habits.forEach((h) => {
    const li = document.createElement('li');
    const row = el('div', 'habit-row');
    const name = document.createElement('input');
    name.type = 'text'; name.value = h.name; name.maxLength = 50;
    name.setAttribute('aria-label', 'Habit name');
    const pts = document.createElement('input');
    pts.type = 'number'; pts.value = String(h.points); pts.step = '1'; pts.min = '-999'; pts.max = '999';
    pts.setAttribute('aria-label', `Points for ${h.name}`);
    const del = el('button', 'btn danger', 'Delete');
    del.type = 'button';

    name.addEventListener('change', () => {
      const v = name.value.trim().replace(/\s+/g, ' ');
      if (!v || habits.some((x) => x.id !== h.id && x.name.toLowerCase() === v.toLowerCase())) { name.value = h.name; return; }
      h.name = v;
      store.save(KEYS.habits, habits);
    });
    pts.addEventListener('change', () => {
      const n = parsePoints(pts.value);
      if (n === null) { pts.value = String(h.points); return; }
      h.points = n;
      store.save(KEYS.habits, habits);
    });
    del.addEventListener('click', () => {
      if (!confirm(`Delete "${h.name}"? Days you already logged keep it.`)) return;
      habits = habits.filter((x) => x.id !== h.id);
      store.save(KEYS.habits, habits);
      renderHabits();
    });
    row.append(name, pts, del);
    li.append(row);
    ul.append(li);
  });
}
$('habit-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('n-name').value.trim().replace(/\s+/g, ' ');
  const points = parsePoints($('n-points').value);
  const err = $('habit-error');
  if (!name) { err.textContent = 'Type a habit name first.'; return; }
  if (points === null) { err.textContent = 'Points must be a whole number between -999 and 999.'; return; }
  if (habits.some((h) => h.name.toLowerCase() === name.toLowerCase())) { err.textContent = 'You already have this habit.'; return; }
  err.textContent = '';
  habits.push({ id: uid(), name, points });
  store.save(KEYS.habits, habits);
  $('n-name').value = '';
  $('n-points').value = '';
  renderHabits();
  $('n-name').focus();
});

/* ---------- Init ---------- */
renderHeader();
renderDay();
