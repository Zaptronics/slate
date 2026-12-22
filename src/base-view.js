// Drawing an Obsidian base (Slate 0.41.0, Obsidian release J; Kanban 0.41.0, release K): the
// views as tabs, a toolbar to search, sort, filter, group and pick properties, and each view drawn
// by its type (table, cards, list, kanban; registerBaseView adds more). Rows come from the card
// host (Metatrash answers the notes; bases.js works the view out), cell changes go back through
// host.setProperties, and changes to the view are written into the base through `save`.

import { BaseDate, displayValue, parseDate, parseExpression } from './base-expr.js';
import { BASE_VIEW_TYPES, SUMMARY_NAMES, baseQuery, cellOf, editableProperty, propertyId, propertyLabel, readBase, runView, stringifyBase } from './bases.js';

// ---- View types ---------------------------------------------------------------------------------

const viewTypes = new Map();

/**
 * Adds a view type: draw(element, ctx) fills `element` with the view. ctx: { base, view, result
 * (runView's answer), host, editable, setProperty(scope, id, value), createNote(properties),
 * openFile(path), cell(id, scope), label(id), saveView(change), redraw(), fitWidth() }.
 */
export function registerBaseView(type, definition) {
  viewTypes.set(String(type).toLowerCase(), definition);
}

// A view type the host registered (calendar, timeline...) draws as itself, not as a table.
function withHostViews(base) {
  for (const view of base.views) if (viewTypes.has(view.type)) view.drawAs = view.type;
  return base;
}

export function baseViewTypes() {
  return [...viewTypes.entries()].map(([type, d]) => ({ type, label: d.label || type }));
}

// ---- State --------------------------------------------------------------------------------------

// What a person chose while looking (the open tab, the search), kept by the base's place, so a
// redraw (the note saved, the page refreshed) keeps it.
const looks = new Map();

function lookOf(key) {
  if (!looks.has(key)) {
    if (looks.size > 200) looks.delete(looks.keys().next().value);
    looks.set(key, { tab: 0, search: '', panel: '' });
  }
  return looks.get(key);
}

const el = (tag, className = '', text = '') => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
};

function button(text, className, onClick, title = '') {
  const b = el('button', className, text);
  b.type = 'button';
  if (title) { b.title = title; b.setAttribute('aria-label', title); }
  b.addEventListener('click', event => { event.preventDefault(); onClick(event); });
  return b;
}

function select(options, value, onChange, label) {
  const s = el('select', 'slate-base-select');
  for (const [v, text] of options) {
    const o = el('option', '', text);
    o.value = v;
    s.append(o);
  }
  s.value = value;
  if (label) s.setAttribute('aria-label', label);
  s.addEventListener('change', () => onChange(s.value));
  return s;
}

// ---- Drawing ------------------------------------------------------------------------------------

/**
 * Draws a base into `element`. options: { text, title, key (where the base is, for the look kept),
 * host (the card host), root (the vault's start: "/" or "/Vault/"), save(text) or null when the base
 * can't be changed here, openFile(path), toast(message, isError), typedValue(type, raw), self }.
 */
export async function drawBase(element, options) {
  const base = withHostViews(readBase(options.text, { title: options.title || '' }));
  element.classList.add('slate-base-view');
  if (base.error) {
    element.replaceChildren(el('div', 'slate-card-message is-error', base.error));
    return;
  }
  const key = options.key || `${options.title || ''}|${base.views.map(v => v.name).join('|')}`;
  const look = lookOf(key);
  if (look.tab >= base.views.length) look.tab = 0;
  const host = options.host;
  const state = { base, look, options, rows: null, truncated: false, types: {}, choices: {}, info: null, loadedFor: '' };
  element.slateBase = state;
  await refresh(element, state);
}

/** Asks the host for the open view's rows again and draws it. */
export async function refreshBase(element) {
  const state = element.slateBase;
  if (!state) return;
  state.loadedFor = '';
  await refresh(element, state);
}

async function refresh(element, state) {
  const { base, look, options } = state;
  const host = options.host;
  const view = base.views[look.tab];
  if (!host || typeof host.query !== 'function') {
    paint(element, state, 'This lens shows its notes in Slate Viewer and on the website.');
    return;
  }
  const query = baseQuery(base, view, options.root || '/');
  const wanted = JSON.stringify(query);
  if (state.loadedFor !== wanted) {
    const generation = (state.generation = (state.generation || 0) + 1);
    if (!state.rows) paint(element, state, 'Loading…');
    let answer;
    try {
      answer = await askRows(host, query);
    } catch (error) {
      if (generation !== state.generation) return;
      paint(element, state, error?.message || String(error), true);
      return;
    }
    if (generation !== state.generation) return;
    state.rows = answer.rows || [];
    state.truncated = Boolean(answer.truncated);
    state.loadedFor = wanted;
    if (!state.info && typeof host.properties === 'function') {
      const folder = query.source.replace(/\*\*\/\*\.md$/, '') || '/';
      state.info = await Promise.resolve(host.properties(folder)).catch(() => null) || { declared: [], used: [] };
      for (const p of state.info.declared || []) state.types[p.name] = p.type;
      for (const p of state.info.declared || []) if (p.options?.length) state.choices[p.name] = p.options;
      for (const p of state.info.used || []) if (!state.types[p.name] && p.type) state.types[p.name] = p.type;
    }
  }
  paint(element, state);
}

/** The host's rows; an older Metatrash (before 0.144.0) doesn't know lists: and is asked without. */
async function askRows(host, query) {
  const today = new Date();
  const pad = n => String(n).padStart(2, '0');
  const withToday = { ...query, today: `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}` };
  try {
    return await host.query(withToday);
  } catch (error) {
    if (!/lists|times|unknown|limit must be/i.test(error?.message || '')) throw error;
    const { lists, times, ...older } = withToday;
    return host.query({ ...older, limit: 500 });
  }
}

/**
 * Whether this person may change things here now (0.42.2): the host's canWrite() (the website while
 * reading says no) and the editor's (a read-only note says no). Asked at every paint, so a switch
 * between reading and editing is followed.
 */
function writable(state) {
  const { options } = state;
  if (typeof options.canWrite === 'function' && options.canWrite() === false) return false;
  if (typeof options.host?.canWrite === 'function' && options.host.canWrite() === false) return false;
  return true;
}

/**
 * Whether the base itself may be saved now (0.43.0): what it shows, its columns, filters and card
 * order. That is the page, which only editors change with Editing on; changing notes (writable) is
 * data, which a website allows while reading too. The host's canEditPage() decides; a host
 * without one saves whenever it may write.
 */
function pageEditable(state) {
  if (!writable(state)) return false;
  const { options } = state;
  if (typeof options.canEditPage === 'function' && options.canEditPage() === false) return false;
  if (typeof options.host?.canEditPage === 'function' && options.host.canEditPage() === false) return false;
  return true;
}

/** Paints every base under `root` again (the editor switched between reading and editing). */
export function repaintBases(root) {
  for (const element of root?.querySelectorAll?.('.slate-base-view') ?? []) {
    const state = element.slateBase;
    if (state?.rows) paint(element, state);
  }
}

function paint(element, state, message = '', isError = false, keepTop = false) {
  const { base, look, options } = state;
  const view = base.views[look.tab];
  const canWrite = writable(state);
  const canSave = typeof options.save === 'function' && pageEditable(state);
  element.classList.toggle('is-reading', !canWrite);
  const parts = [];
  // Typing in the search box redraws only the notes, so the box keeps its focus.
  const top = keepTop ? [...element.children].filter(c => !c.matches('.slate-base-body, .slate-base-foot')) : [];
  if (top.length) parts.push(...top);
  else {
    parts.push(tabs(element, state, canSave));
    parts.push(toolbar(element, state, canSave));
    const panel = look.panel ? panelFor(element, state, look.panel, canSave) : null;
    if (panel) parts.push(panel);
  }
  const body = el('div', 'slate-base-body');
  body.dataset.view = view.drawAs;
  if (message || !state.rows) {
    body.append(el('div', `slate-card-message${isError ? ' is-error' : ''}`, message || 'Loading…'));
    parts.push(body);
    replace(element, parts);
    return;
  }
  let worked;
  try {
    worked = runView(base, view, state.rows, { types: state.types, search: look.search, self: options.self || null, truncated: state.truncated });
  } catch (error) {
    body.append(el('div', 'slate-card-message is-error', error?.message || String(error)));
    parts.push(body);
    replace(element, parts);
    return;
  }
  const ctx = viewContext(element, state, worked, canSave);
  const type = viewTypes.get(view.drawAs) || viewTypes.get('table');
  try {
    type.draw(body, ctx);
  } catch (error) {
    body.replaceChildren(el('div', 'slate-card-message is-error', error?.message || String(error)));
  }
  parts.push(body);
  const foot = el('div', 'slate-base-foot');
  const count = worked.shown === worked.total ? `${worked.total} ${worked.total === 1 ? 'note' : 'notes'}` : `${worked.shown} of ${worked.total} notes`;
  foot.append(el('span', 'slate-base-count', count));
  if (worked.truncated) foot.append(el('span', 'slate-base-warning', ` · only the first ${state.rows.length} notes were read; narrow the lens with a folder filter`));
  if (view.type !== view.drawAs) foot.append(el('span', 'slate-base-warning', ` · a ${view.type} view shows here as a table`));
  parts.push(foot);
  replace(element, parts);
  widenSoon(element);
}

// ---- Width --------------------------------------------------------------------------------------

/**
 * A view wider than the text (a board of many columns, a long timeline) widens its box into the
 * page's margins, up to the page's width, and scrolls inside past that (0.42.2). Only in the
 * reading pane; the edit view keeps the text's width.
 */
function widenSoon(element) {
  if (typeof requestAnimationFrame !== 'function') return;
  cancelAnimationFrame(element.slateWiden || 0);
  element.slateWiden = requestAnimationFrame(() => widen(element));
  if (!element.slateWidthWatch && typeof ResizeObserver === 'function') {
    const pane = element.closest('.preview-pane');
    if (!pane) return;
    let last = pane.clientWidth;
    element.slateWidthWatch = new ResizeObserver(() => {
      if (!element.isConnected) { element.slateWidthWatch.disconnect(); return; }
      if (pane.clientWidth === last) return;
      last = pane.clientWidth;
      widenSoon(element);
    });
    element.slateWidthWatch.observe(pane);
  }
}

function widen(element) {
  const box = element.closest('.slate-base') || element;
  const pane = box.closest('.preview-pane');
  box.style.marginInline = '';
  if (!pane || !element.isConnected) return;
  const body = element.querySelector(':scope > .slate-base-body');
  const inner = body?.firstElementChild;
  if (!body || !inner) return;
  const wanted = Math.max(inner.scrollWidth, ...[...body.querySelectorAll('.slate-base-board, .slate-grid-frame, .slate-base-wide')].map(n => n.scrollWidth)) - body.clientWidth;
  if (wanted <= 4) return;
  const gutter = 24;
  const paneBox = pane.getBoundingClientRect();
  const own = box.getBoundingClientRect();
  const room = Math.max(0, Math.min(own.left - paneBox.left - gutter, paneBox.right - gutter - own.right));
  const each = Math.min(room, Math.ceil(wanted / 2));
  if (each > 0) box.style.marginInline = `-${each}px`;
}

/** Puts the parts in, leaving in place those already there (the search box keeps its focus). */
function replace(element, parts) {
  for (const child of [...element.children]) if (!parts.includes(child)) child.remove();
  parts.forEach((part, i) => { if (element.children[i] !== part) element.insertBefore(part, element.children[i] || null); });
}

function viewContext(element, state, result, canSave) {
  const { base, look, options } = state;
  const view = base.views[look.tab];
  const host = options.host;
  const editable = typeof host?.setProperties === 'function' && writable(state);
  const redraw = () => paint(element, state);
  return {
    base,
    view,
    result,
    host,
    editable,
    canSave,
    types: state.types,
    choices: id => choicesFor(state, id, result),
    label: id => propertyLabel(id, base),
    cell: (id, scope) => cellOf(id, scope, result.context),
    openFile: path => options.openFile?.(path),
    toast: (text, isError) => options.toast?.(text, isError),
    typed: (id, raw) => typedFor(state, id, raw),
    async setProperty(scope, id, value) {
      if (!editable) throw new Error('Notes can’t be changed here.');
      const name = id.replace(/^note\./, '');
      const remove = value === null || value === '' || (Array.isArray(value) && !value.length);
      // Shown at once, saved after; a refusal puts the old value back.
      const before = scope.row.values[name];
      const beforeList = scope.row.lists?.[name];
      scope.row.values[name] = remove ? '' : displayValue(value instanceof BaseDate ? value.toString() : value);
      if (Array.isArray(value)) scope.row.lists = { ...(scope.row.lists || {}), [name]: value.map(v => displayValue(v)) };
      else if (scope.row.lists) delete scope.row.lists[name];
      redraw();
      try {
        await host.setProperties(scope.file.path, remove ? {} : { [name]: value instanceof BaseDate ? value.toString() : value }, remove ? [name] : []);
      } catch (error) {
        scope.row.values[name] = before;
        if (scope.row.lists) scope.row.lists[name] = beforeList;
        options.toast?.(error?.message || String(error), true);
        redraw();
        return false;
      }
      return true;
    },
    createNote: typeof host?.createNote === 'function' && editable ? (name, properties) => createNote(element, state, view, name, properties) : null,
    saveView: change => saveView(element, state, change),
    redraw,
    refresh: () => refreshBase(element),
    // A view drawn later (a host's, once its code loads) asks for the box's width again (0.42.2).
    fitWidth: () => widenSoon(element),
  };
}

/** A property's type: what the template declares, else guessed from the values. */
function typeOf(state, id) {
  const name = id.replace(/^note\./, '');
  if (!id.startsWith('note.')) return '';
  if (state.types[name]) return state.types[name];
  let number = 0, date = 0, tick = 0, list = 0, other = 0;
  for (const row of (state.rows || []).slice(0, 300)) {
    if (row.lists?.[name]) { list++; continue; }
    const v = String(row.values?.[name] ?? '').trim();
    if (!v) continue;
    if (/^(true|false)$/i.test(v)) tick++;
    else if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(v)) number++;
    else if (parseDate(v)) date++;
    else other++;
  }
  const most = Math.max(number, date, tick, list, other);
  if (!most) return 'text';
  if (list === most && list) return 'list';
  if (other === most) return 'text';
  return number === most ? 'number' : date === most ? 'date' : tick === most ? 'tick' : 'text';
}

function typedFor(state, id, raw) {
  const type = typeOf(state, id);
  const typed = state.options.typedValue || ((t, r) => r);
  if (type === 'date' || type === 'time' || type === 'choice' || type === 'text') return String(raw ?? '');
  return typed(type === 'choice' ? 'text' : type, raw);
}

/** The values a property can take: the template's choices, else those in use (up to 100). */
function choicesFor(state, id, result) {
  const name = id.replace(/^note\./, '');
  const out = [...(state.choices[name] || [])];
  let used = 0;
  // The notes this view shows (0.42.2): not every note the host read for the base, so a Kanban board
  // or a status list doesn't take values from notes in other folders.
  const rows = result?.groups ? result.groups.flatMap(g => g.rows.map(scope => scope.row)) : state.rows || [];
  for (const row of rows) {
    const values = row.lists?.[name] ?? [row.values?.[name]];
    for (const v of values) {
      const s = String(v ?? '').trim();
      if (s) used++;
      if (s && !out.includes(s) && out.length < 100) out.push(s);
    }
  }
  out.used = used;
  return out;
}

// ---- Changing the base --------------------------------------------------------------------------

/** Changes the open view (or the base) and writes the base back when it can be. */
async function saveView(element, state, change) {
  const { base, look, options } = state;
  const raw = base.views[look.tab].raw;
  change(raw, base.yaml);
  const text = stringifyBase(base.yaml);
  // Read again, so the view drawn is the one the text says.
  const again = withHostViews(readBase(text, { title: options.title || '' }));
  if (!again.error) state.base = again;
  paint(element, state);
  await refresh(element, state);
  if (typeof options.save === 'function' && pageEditable(state)) {
    try {
      await options.save(text);
    } catch (error) {
      options.toast?.(error?.message || String(error), true);
    }
  }
}

/** A new note in the base's folder with `properties`, named `name`; the view asks again for its rows. */
async function createNote(element, state, view, name, properties) {
  const { base, options } = state;
  const query = baseQuery(base, view, options.root || '/');
  const folder = query.source.replace(/\*\*\/\*\.md$/, '');
  // Plain "is" filters of the view are given too, so the note shows in it.
  const given = { ...equalities(base.filters), ...equalities(view.filters), ...properties };
  try {
    const path = await options.host.createNote(folder, name, given);
    if (path) {
      state.loadedFor = '';
      await refresh(element, state);
      return path;
    }
  } catch (error) {
    options.toast?.(error?.message || String(error), true);
  }
  return null;
}

/**
 * Asks for a new note's name in place of `trigger` (a button): Enter makes it, Escape or leaving
 * the box empty puts the button back.
 */
export function askName(trigger, make) {
  const input = el('input', 'slate-base-input slate-base-name');
  input.placeholder = 'New note’s name';
  input.setAttribute('aria-label', 'New note’s name');
  let done = false;
  const finish = async keep => {
    if (done) return;
    const name = input.value.trim().replace(/\.md$/i, '');
    if (keep && name && /[\\/:*?"<>|#^[\]]/.test(name)) { input.setCustomValidity('A name can’t hold \\ / : * ? " < > | # ^ [ ]'); input.reportValidity(); return; }
    done = true;
    input.replaceWith(trigger);
    if (keep && name) await make(name);
  };
  input.addEventListener('keydown', event => {
    if (event.key === 'Enter') { event.preventDefault(); void finish(true); }
    if (event.key === 'Escape') { event.preventDefault(); void finish(false); }
  });
  input.addEventListener('input', () => input.setCustomValidity(''));
  input.addEventListener('blur', () => { if (!input.value.trim()) void finish(false); });
  trigger.replaceWith(input);
  input.focus();
}

/** note = "x" tests of an and-chain, as properties a new note should have. */
function equalities(filters) {
  const out = {};
  const walk = f => {
    if (typeof f === 'string') {
      const m = f.trim().match(/^(?:note\.)?([A-Za-z][\w-]*)\s*==\s*(["'])(.*)\2$/);
      if (m) out[m[1]] = m[3];
      const n = f.trim().match(/^(?:note\.)?([A-Za-z][\w-]*)\s*==\s*([+-]?\d+(?:\.\d+)?|true|false)$/);
      if (n) out[n[1]] = /^(true|false)$/.test(n[2]) ? n[2] === 'true' : Number(n[2]);
    } else if (Array.isArray(f)) f.forEach(walk);
    else if (f && typeof f === 'object' && f.and !== undefined) walk(f.and);
  };
  walk(filters);
  return out;
}

// ---- Tabs and toolbar ---------------------------------------------------------------------------

function tabs(element, state, canSave) {
  const { base, look } = state;
  const bar = el('div', 'slate-base-tabs');
  bar.setAttribute('role', 'tablist');
  base.views.forEach((v, i) => {
    const tab = button(v.name, `slate-base-tab${i === look.tab ? ' is-active' : ''}`, () => {
      if (look.tab === i) { look.panel = look.panel === 'view' ? '' : 'view'; paint(element, state); return; }
      look.tab = i;
      look.panel = '';
      void refresh(element, state);
    });
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-selected', i === look.tab ? 'true' : 'false');
    tab.dataset.type = v.drawAs;
    tab.title = i === look.tab ? 'Click again to change this view' : `${v.name} (${v.type})`;
    bar.append(tab);
  });
  if (canSave) {
    bar.append(button('+', 'slate-base-tab slate-base-add-view', () => {
      look.panel = '';
      void saveView(element, state, (raw, yaml) => {
        const n = yaml.views.length + 1;
        yaml.views.push({ type: 'table', name: `View ${n}` });
        look.tab = yaml.views.length - 1;
      });
    }, 'Add a view'));
  }
  return bar;
}

const PANELS = [['view', 'View'], ['sort', 'Sort'], ['filter', 'Filter'], ['group', 'Group'], ['properties', 'Properties']];

function toolbar(element, state, canSave) {
  const { look, base } = state;
  const view = base.views[look.tab];
  const bar = el('div', 'slate-base-toolbar');
  const search = el('input', 'slate-base-search');
  search.type = 'search';
  search.placeholder = 'Search';
  search.value = look.search;
  search.setAttribute('aria-label', 'Search these notes');
  let timer = null;
  search.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      look.search = search.value;
      paint(element, state, '', false, true);
    }, 250);
  });
  bar.append(search);
  for (const [id, label] of PANELS) {
    const count = id === 'sort' ? view.sort.length : id === 'filter' ? countFilters(view.filters) : id === 'group' ? (view.groupBy ? 1 : 0) : 0;
    const b = button(count ? `${label} · ${count}` : label, `slate-base-tool${look.panel === id ? ' is-active' : ''}`, () => {
      look.panel = look.panel === id ? '' : id;
      paint(element, state);
    });
    b.setAttribute('aria-expanded', look.panel === id ? 'true' : 'false');
    bar.append(b);
  }
  const host = state.options.host;
  if (typeof host?.createNote === 'function' && writable(state)) {
    const add = button('+ New note', 'slate-base-tool slate-base-new', () => {
      askName(add, name => createNote(element, state, view, name, {}));
    }, 'A new note in this lens');
    bar.append(add);
  }
  if (!canSave) bar.title = typeof state.options.save === 'function' || !writable(state) ? 'Reading: changes to the view last until the page is opened again. Turn editing on to keep them.' : 'Changes to the view last until the page is opened again: this lens can’t be saved here.';
  return bar;
}

function countFilters(filters) {
  if (!filters) return 0;
  if (typeof filters === 'string') return 1;
  if (Array.isArray(filters)) return filters.reduce((n, f) => n + countFilters(f), 0);
  return ['and', 'or', 'not'].reduce((n, k) => n + (filters[k] !== undefined ? countFilters(filters[k]) : 0), 0);
}

/** The properties a person can pick: the rows' own, the file's facts and the formulas. */
function knownProperties(state) {
  const out = new Set(['file.name', 'file.folder', 'file.ext', 'file.size', 'file.mtime', 'file.ctime', 'file.tags']);
  for (const row of (state.rows || []).slice(0, 1000)) {
    for (const k of Object.keys(row.values || {})) if (k !== 'file' && k !== 'folder' && k !== 'name') out.add(`note.${k}`);
  }
  for (const p of state.info?.declared || []) out.add(`note.${p.name}`);
  for (const f of Object.keys(state.base.formulas)) out.add(`formula.${f}`);
  return [...out].sort((a, b) => {
    const rank = id => (id.startsWith('file.') ? 2 : id.startsWith('formula.') ? 1 : 0);
    return rank(a) - rank(b) || a.localeCompare(b);
  });
}

function propertyOptions(state, withNone = '') {
  const list = knownProperties(state).map(id => [id, propertyLabel(id, state.base)]);
  return withNone ? [['', withNone], ...list] : list;
}

function panelFor(element, state, which, canSave) {
  const { base, look } = state;
  const view = base.views[look.tab];
  const panel = el('div', 'slate-base-panel');
  panel.dataset.panel = which;
  const save = change => saveView(element, state, change);
  if (which === 'view') {
    const name = el('input', 'slate-base-input');
    name.value = view.name;
    name.setAttribute('aria-label', 'View name');
    name.addEventListener('change', () => save(raw => { raw.name = name.value.trim() || view.name; }));
    const typeChoice = select([...BASE_VIEW_TYPES.map(t => [t, t[0].toUpperCase() + t.slice(1)]), ...[...viewTypes.keys()].filter(t => !BASE_VIEW_TYPES.includes(t)).map(t => [t, viewTypes.get(t).label || t])], view.drawAs, v => save(raw => {
      raw.type = v;
      // A board needs a property for its columns: status, else the first choice in use.
      if (v === 'kanban' && !raw.groupBy) {
        const guess = knownProperties(state).find(id => /^note\.(status|state|stage)$/i.test(id)) || knownProperties(state).find(id => id.startsWith('note.'));
        if (guess) raw.groupBy = { property: guess, direction: 'ASC' };
      }
    }), 'View type');
    const limit = el('input', 'slate-base-input slate-base-limit');
    limit.type = 'number';
    limit.min = '0';
    limit.placeholder = 'All';
    limit.value = view.limit ? String(view.limit) : '';
    limit.setAttribute('aria-label', 'Most notes shown');
    limit.addEventListener('change', () => save(raw => { const n = Number(limit.value); if (Number.isInteger(n) && n > 0) raw.limit = n; else delete raw.limit; }));
    panel.append(labelled('Name', name), labelled('Type', typeChoice), labelled('Show at most', limit));
    if (view.drawAs === 'cards' || view.drawAs === 'kanban') {
      panel.append(labelled('Picture', select(propertyOptions(state, 'None'), view.image, v => save(raw => { if (v) raw.image = v; else delete raw.image; }), 'Picture property')));
    }
    if (view.drawAs === 'kanban') {
      panel.append(labelled('Columns by', select(propertyOptions(state, 'Choose…'), view.groupBy?.property || '', v => save(raw => { if (v) raw.groupBy = { property: v, direction: 'ASC' }; else delete raw.groupBy; delete raw.columns; }), 'Columns by property')));
      panel.append(labelled('Swimlanes by', select(propertyOptions(state, 'None'), view.swimlanes, v => save(raw => { if (v) raw.swimlanes = v; else delete raw.swimlanes; }), 'Swimlanes by property')));
    }
    if (base.views.length > 1 && canSave) {
      panel.append(button('Delete this view', 'slate-base-danger', () => {
        look.panel = '';
        void saveView(element, state, (raw, yaml) => {
          yaml.views = yaml.views.filter(v => v !== raw);
          look.tab = Math.max(0, look.tab - 1);
        });
      }));
    }
  } else if (which === 'sort') {
    view.sort.forEach((s, i) => {
      const row = el('div', 'slate-base-row');
      row.append(
        select(propertyOptions(state), s.property, v => save(raw => { raw.sort = view.sort.map((x, j) => ({ property: j === i ? v : x.property, direction: x.direction })); }), 'Sort by'),
        select([['ASC', 'A to Z, 1 to 9'], ['DESC', 'Z to A, 9 to 1']], s.direction, v => save(raw => { raw.sort = view.sort.map((x, j) => ({ property: x.property, direction: j === i ? v : x.direction })); }), 'Direction'),
        button('✕', 'slate-base-remove', () => save(raw => { raw.sort = view.sort.filter((x, j) => j !== i).map(x => ({ property: x.property, direction: x.direction })); }), 'Remove this sort'),
      );
      panel.append(row);
    });
    panel.append(button('+ Sort by', 'slate-base-add', () => save(raw => { raw.sort = [...view.sort.map(x => ({ property: x.property, direction: x.direction })), { property: 'file.name', direction: 'ASC' }]; })));
  } else if (which === 'filter') {
    filterPanel(panel, state, view, save);
  } else if (which === 'group') {
    panel.append(labelled('Group by', select(propertyOptions(state, 'No grouping'), view.groupBy?.property || '', v => save(raw => { if (v) raw.groupBy = { property: v, direction: view.groupBy?.direction || 'ASC' }; else delete raw.groupBy; }), 'Group by')));
    if (view.groupBy) panel.append(labelled('Order', select([['ASC', 'A to Z, 1 to 9'], ['DESC', 'Z to A, 9 to 1']], view.groupBy.direction, v => save(raw => { raw.groupBy = { property: view.groupBy.property, direction: v }; }), 'Group order')));
  } else if (which === 'properties') {
    propertiesPanel(panel, state, view, save);
  }
  if (!canSave) panel.append(el('p', 'slate-base-hint', typeof state.options.save === 'function' || !writable(state) ? 'Reading: changes last until it is opened again. Turn editing on to keep them.' : 'This lens can’t be saved here, so changes last until it is opened again.'));
  return panel;
}

function labelled(text, control) {
  const label = el('label', 'slate-base-field');
  label.append(el('span', '', text), control);
  return label;
}

// ---- Filters ------------------------------------------------------------------------------------

const OPERATORS = [
  ['==', 'is'], ['!=', 'is not'], ['contains', 'contains'], ['!contains', 'does not contain'],
  ['>', 'is more than / after'], ['<', 'is less than / before'], ['>=', 'is at least'], ['<=', 'is at most'],
  ['empty', 'is empty'], ['!empty', 'is not empty'], ['tag', 'has the tag'],
];

function quote(value) {
  const v = String(value);
  if (/^[+-]?\d+(\.\d+)?$/.test(v) || /^(true|false)$/.test(v)) return v;
  if (parseDate(v) && /^\d{4}-\d{2}-\d{2}/.test(v)) return `date(${JSON.stringify(v)})`;
  return JSON.stringify(v);
}

/** A filter row as a statement Obsidian reads. */
export function statementOf(id, op, value) {
  const p = id.startsWith('note.') ? id.slice(5) : id;
  switch (op) {
    case 'contains': return `${p}.contains(${JSON.stringify(String(value))})`;
    case '!contains': return `!${p}.contains(${JSON.stringify(String(value))})`;
    case 'empty': return `${p}.isEmpty()`;
    case '!empty': return `!${p}.isEmpty()`;
    case 'tag': return `file.hasTag(${JSON.stringify(String(value).replace(/^#/, ''))})`;
    default: return `${p} ${op} ${quote(value)}`;
  }
}

/** A statement as a filter row, { id, op, value }, or null when it is more than the rows say. */
export function rowOfStatement(statement) {
  const s = String(statement).trim();
  let m = s.match(/^file\.hasTag\((["'])(.*)\1\)$/);
  if (m) return { id: 'file.tags', op: 'tag', value: m[2] };
  m = s.match(/^(!?)([A-Za-z][\w.]*)\.contains\((["'])(.*)\3\)$/);
  if (m) return { id: propertyId(m[2]), op: m[1] ? '!contains' : 'contains', value: m[4] };
  m = s.match(/^(!?)([A-Za-z][\w.]*)\.isEmpty\(\)$/);
  if (m) return { id: propertyId(m[2]), op: m[1] ? '!empty' : 'empty', value: '' };
  m = s.match(/^([A-Za-z][\w.]*)\s*(==|!=|>=|<=|>|<)\s*(.+)$/);
  if (m) {
    const raw = m[3].trim();
    const str = raw.match(/^(["'])(.*)\1$/);
    const date = raw.match(/^date\((["'])(.*)\1\)$/);
    const value = str ? str[2] : date ? date[2] : /^[+-]?\d+(\.\d+)?$|^(true|false)$/.test(raw) ? raw : null;
    if (value === null) return null;
    return { id: propertyId(m[1]), op: m[2], value };
  }
  return null;
}

function filterPanel(panel, state, view, save) {
  // The view's own filters as a list joined by all (and) or any (or); anything else is kept as text.
  const f = view.filters;
  let mode = 'and';
  let items = [];
  if (typeof f === 'string') items = [f];
  else if (Array.isArray(f)) items = f;
  else if (f && typeof f === 'object') {
    if (f.or !== undefined && f.and === undefined && f.not === undefined) { mode = 'or'; items = [f.or].flat(); }
    else if (f.and !== undefined && f.or === undefined && f.not === undefined) items = [f.and].flat();
    else items = [f];
  }
  const write = (next, nextMode = mode) => save(raw => {
    const list = next.filter(x => x !== '' && x !== null && x !== undefined);
    if (!list.length) delete raw.filters;
    else raw.filters = { [nextMode]: list };
  });
  const top = el('div', 'slate-base-row');
  top.append(el('span', '', 'Show notes where'), select([['and', 'all of these hold'], ['or', 'any of these holds']], mode, v => write(items, v), 'All or any'));
  panel.append(top);
  items.forEach((item, i) => {
    const row = el('div', 'slate-base-row');
    const parsed = typeof item === 'string' ? rowOfStatement(item) : null;
    const remove = button('✕', 'slate-base-remove', () => write(items.filter((x, j) => j !== i)), 'Remove this filter');
    if (!parsed) {
      // An expression or a nested group: edited as text (Obsidian's own words).
      const text = el('input', 'slate-base-input slate-base-expression');
      text.value = typeof item === 'string' ? item : JSON.stringify(item);
      text.disabled = typeof item !== 'string';
      text.setAttribute('aria-label', 'Filter expression');
      text.addEventListener('change', () => {
        try { parseExpression(text.value); } catch (error) { state.options.toast?.(error.message, true); return; }
        write(items.map((x, j) => (j === i ? text.value : x)));
      });
      row.append(text, remove);
    } else {
      const value = el('input', 'slate-base-input');
      value.value = parsed.value;
      value.setAttribute('aria-label', 'Value');
      value.hidden = parsed.op === 'empty' || parsed.op === '!empty';
      const update = (id, op, v) => write(items.map((x, j) => (j === i ? statementOf(id, op, v) : x)));
      const listId = `slate-base-values-${Math.random().toString(36).slice(2)}`;
      const values = el('datalist');
      values.id = listId;
      for (const c of choicesFor(state, parsed.id, null).slice(0, 50)) { const o = el('option'); o.value = c; values.append(o); }
      value.setAttribute('list', listId);
      value.addEventListener('change', () => update(parsed.id, parsed.op, value.value));
      row.append(
        select(propertyOptions(state), parsed.id, v => update(v, parsed.op, parsed.value), 'Property'),
        select(OPERATORS, parsed.op, v => update(parsed.id, v, parsed.value), 'Test'),
        value, values, remove,
      );
    }
    panel.append(row);
  });
  const adds = el('div', 'slate-base-row');
  adds.append(
    button('+ Add filter', 'slate-base-add', () => {
      const first = knownProperties(state).find(id => id.startsWith('note.')) || 'file.name';
      write([...items, statementOf(first, '!empty', '')]);
    }),
    button('+ Add expression', 'slate-base-add', () => write([...items, 'true'])),
  );
  panel.append(adds);
  const top2 = state.base.filters;
  if (top2) panel.append(el('p', 'slate-base-hint', `Every view of this lens also keeps to: ${describeFilters(top2)}.`));
}

function describeFilters(f) {
  if (typeof f === 'string') return f;
  if (Array.isArray(f)) return f.map(describeFilters).join(' and ');
  if (f && typeof f === 'object') {
    const parts = [];
    if (f.and !== undefined) parts.push([f.and].flat().map(describeFilters).join(' and '));
    if (f.or !== undefined) parts.push(`(${[f.or].flat().map(describeFilters).join(' or ')})`);
    if (f.not !== undefined) parts.push(`not (${[f.not].flat().map(describeFilters).join(' or ')})`);
    return parts.join(' and ');
  }
  return String(f);
}

// ---- Properties (columns and formulas) ------------------------------------------------------------

function propertiesPanel(panel, state, view, save) {
  const shown = view.order.length ? view.order : viewColumnsGuess(state, view);
  const list = el('ol', 'slate-base-columns');
  shown.forEach((id, i) => {
    const item = el('li', 'slate-base-row');
    item.append(el('span', 'slate-base-column-name', propertyLabel(id, state.base)));
    item.append(
      button('↑', 'slate-base-move', () => save(raw => { const next = [...shown]; if (i > 0) [next[i - 1], next[i]] = [next[i], next[i - 1]]; raw.order = next; }), 'Move up'),
      button('↓', 'slate-base-move', () => save(raw => { const next = [...shown]; if (i < next.length - 1) [next[i + 1], next[i]] = [next[i], next[i + 1]]; raw.order = next; }), 'Move down'),
      button('✕', 'slate-base-remove', () => save(raw => { raw.order = shown.filter((x, j) => j !== i); }), 'Hide this property'),
    );
    list.append(item);
  });
  panel.append(list);
  const hidden = knownProperties(state).filter(id => !shown.includes(id));
  if (hidden.length) {
    panel.append(labelled('Show', select([['', 'Add a property…'], ...hidden.map(id => [id, propertyLabel(id, state.base)])], '', v => { if (v) save(raw => { raw.order = [...shown, v]; }); }, 'Add a property')));
  }
  // A formula: a name and what to work out, kept in the base's formulas.
  const name = el('input', 'slate-base-input');
  name.placeholder = 'Formula name';
  name.setAttribute('aria-label', 'Formula name');
  const formula = el('input', 'slate-base-input slate-base-expression');
  formula.placeholder = 'price * quantity';
  formula.setAttribute('aria-label', 'Formula');
  const add = button('+ Add formula', 'slate-base-add', () => {
    const n = name.value.trim();
    if (!/^[A-Za-z_][\w]*$/.test(n)) { state.options.toast?.('A formula name is letters, digits and _, starting with a letter.', true); return; }
    try { parseExpression(formula.value); } catch (error) { state.options.toast?.(error.message, true); return; }
    void save((raw, yaml) => {
      yaml.formulas = { ...(yaml.formulas || {}), [n]: formula.value };
      raw.order = [...shown, `formula.${n}`];
    });
  });
  const row = el('div', 'slate-base-row');
  row.append(name, formula, add);
  panel.append(row);
  for (const [n, text] of Object.entries(state.base.formulas)) {
    const line = el('div', 'slate-base-row slate-base-formula');
    const input = el('input', 'slate-base-input slate-base-expression');
    input.value = text;
    input.setAttribute('aria-label', `Formula ${n}`);
    input.addEventListener('change', () => {
      try { parseExpression(input.value); } catch (error) { state.options.toast?.(error.message, true); return; }
      void save((raw, yaml) => { yaml.formulas[n] = input.value; });
    });
    line.append(el('span', 'slate-base-column-name', `${n} =`), input, button('✕', 'slate-base-remove', () => save((raw, yaml) => {
      delete yaml.formulas[n];
      for (const v of yaml.views) if (Array.isArray(v.order)) v.order = v.order.filter(o => o !== `formula.${n}`);
    }), `Delete the formula ${n}`));
    panel.append(line);
  }
}

function viewColumnsGuess(state, view) {
  try {
    return runView(state.base, view, (state.rows || []).slice(0, 200), { types: state.types }).columns;
  } catch {
    return ['file.name'];
  }
}

// ---- Cells --------------------------------------------------------------------------------------

/** A cell's content: the value as text, a link for the note's name, ⚠ with the problem. */
export function cellContent(ctx, id, scope) {
  const cell = ctx.cell(id, scope);
  if (cell.error) {
    const warn = el('span', 'slate-base-cell-error', '⚠');
    warn.title = cell.error;
    return warn;
  }
  if (id === 'file.name' || id === 'file.basename') {
    const link = el('a', 'slate-card-link', scope.file.basename);
    link.href = '#';
    link.addEventListener('click', event => { event.preventDefault(); ctx.openFile(scope.file.path); });
    return link;
  }
  const value = cell.value;
  if (typeof value === 'boolean') {
    const tick = el('span', `slate-base-tick${value ? ' is-on' : ''}`, value ? '☑' : '☐');
    tick.setAttribute('aria-label', value ? 'yes' : 'no');
    return tick;
  }
  if (Array.isArray(value)) {
    const wrap = el('span', 'slate-base-pills');
    for (const v of value) {
      const pill = el('span', 'slate-base-pill');
      pill.append(linkOrText(ctx, v));
      wrap.append(pill);
    }
    return wrap;
  }
  return linkOrText(ctx, value);
}

/**
 * A value as text, or, when it is one [[link]] as Obsidian writes them in properties, the link
 * (its alias or name) that opens the note (0.42.0): a note the base loaded opens by its path, any
 * other is left to the host as a wiki link.
 */
function linkOrText(ctx, value) {
  const text = displayValue(value);
  const m = typeof value === 'string' ? value.trim().match(/^\[\[([^\]|#]+)(#[^\]|]*)?(?:\|([^\]]*))?\]\]$/) : null;
  if (!m) return document.createTextNode(text);
  const name = m[1].trim();
  const link = el('a', 'slate-card-link slate-base-link', (m[3] || name.split('/').pop()).trim());
  link.href = '#';
  link.title = name;
  const file = ctx.result?.context?.files?.find(name);
  if (file) {
    link.addEventListener('click', event => { event.preventDefault(); event.stopPropagation(); ctx.openFile(file.path); });
  } else {
    link.classList.add('wiki-link');
    link.dataset.noteName = name;
    link.addEventListener('click', event => event.preventDefault());
  }
  return link;
}

/** Opens an editor in `cell` for a note property; Enter or leaving saves, Escape doesn't. */
export function editCell(ctx, cell, id, scope) {
  if (!ctx.editable || !editableProperty(id) || cell.querySelector('.slate-base-editor')) return;
  const name = id.slice(5);
  const current = ctx.cell(id, scope).value;
  const type = typeForCell(ctx, id, current);
  if (type === 'tick') {
    void ctx.setProperty(scope, id, !(current === true));
    return;
  }
  // What the cell showed, put back when nothing changes (no redraw, so a click on another cell lands).
  const shown = [...cell.childNodes];
  const restore = () => {
    cell.style.width = '';
    cell.style.maxWidth = '';
    cell.replaceChildren(...shown);
  };
  // The cell keeps its size while it is changed (0.42.2): the table doesn't jump about.
  if (cell.tagName === 'TD') {
    const width = cell.getBoundingClientRect().width;
    if (width) { cell.style.width = `${width}px`; cell.style.maxWidth = `${width}px`; }
  }
  const choices = ctx.choices(id);
  const now = displayValue(current);
  const picked = type === 'choice' || (type === 'text' && pickFrom(name, choices, ctx));
  let input;
  if (picked) {
    // A status-like property is picked from a list that opens at once (0.42.2), with every value
    // the base uses; "Other…" types a new one.
    input = el('select', 'slate-base-editor');
    const options = ['', ...choices];
    if (now && !options.includes(now)) options.push(now);
    for (const o of options) { const opt = el('option', '', o || '—'); opt.value = o; input.append(opt); }
    const other = el('option', '', 'Other…');
    other.value = OTHER;
    input.append(other);
    input.value = now;
  } else {
    input = textEditor(type, current, choices, cell);
  }
  input.setAttribute('aria-label', `${name} of ${scope.file.basename}`);
  const before = input.value;
  let done = false;
  const finish = keep => {
    if (done) return;
    if (input.tagName === 'SELECT' && input.value === OTHER) {
      // Typing a value the list doesn't have.
      done = true;
      const typed = textEditor('text', '', [], cell);
      typed.setAttribute('aria-label', input.getAttribute('aria-label'));
      input.replaceWith(typed);
      typed.focus();
      const end = save => {
        if (done === 'ended') return;
        done = 'ended';
        if (!save || !typed.value.trim() || typed.value === before) { restore(); return; }
        void ctx.setProperty(scope, id, typed.value.trim());
      };
      typed.addEventListener('keydown', event => {
        if (event.key === 'Enter') { event.preventDefault(); end(true); }
        if (event.key === 'Escape') { event.preventDefault(); end(false); }
      });
      typed.addEventListener('blur', () => end(true));
      return;
    }
    done = true;
    if (!keep || input.value === before) { restore(); return; }
    let value = input.value;
    if (type === 'list') value = value.split(',').map(s => s.trim()).filter(Boolean);
    else if (type === 'number') value = value.trim() === '' ? '' : Number(value);
    else if (type === 'date' && input.type === 'datetime-local' && value) value = value.replace('T', ' ');
    void ctx.setProperty(scope, id, value);
  };
  input.addEventListener('keydown', event => {
    if (event.key === 'Enter') { event.preventDefault(); finish(true); }
    if (event.key === 'Escape') { event.preventDefault(); finish(false); }
  });
  input.addEventListener('blur', () => { if (input.isConnected) finish(true); });
  if (input.tagName === 'SELECT') input.addEventListener('change', () => finish(true));
  cell.replaceChildren(input, ...cell.querySelectorAll('datalist'));
  input.focus();
  // What is there is selected, so typing replaces it (0.42.2); a list opens at once.
  if (input.tagName === 'INPUT' && ['text', 'number', 'search'].includes(input.type)) input.select();
  if (input.tagName === 'SELECT' || input.type === 'date' || input.type === 'datetime-local') {
    try { input.showPicker?.(); } catch { /* not from a click, or the browser can't */ }
  }
}

const OTHER = '\u0000other';

// Names that are nearly always picked from a few values.
const STATUS_LIKE = /^(status|state|stage|phase|priority|category|kind|type|level|outcome|result)$/i;

/** Whether a text property is picked from a list: a status-like name, or few values used often. */
function pickFrom(name, choices, ctx) {
  if (!choices.length || choices.length > 30) return false;
  if (ctx.types[name] === 'choice' || STATUS_LIKE.test(name)) return true;
  const used = choices.used || 0;
  return choices.length <= 12 && used >= choices.length * 2;
}

/** A box to type a value in, with the values the base uses offered as it is typed. */
function textEditor(type, current, choices, cell) {
  const input = el('input', 'slate-base-editor');
  input.size = 1;
  if (type === 'date') {
    input.type = current instanceof BaseDate && current.hasTime ? 'datetime-local' : 'date';
    input.value = current instanceof BaseDate ? (current.hasTime ? current.toString().replace(' ', 'T') : current.toString()) : displayValue(current);
  } else if (type === 'number') {
    input.type = 'number';
    input.step = 'any';
    input.value = displayValue(current);
  } else {
    input.type = 'text';
    input.value = displayValue(current);
    if (choices.length) {
      const listId = `slate-base-edit-${Math.random().toString(36).slice(2)}`;
      const values = el('datalist');
      values.id = listId;
      for (const c of choices.slice(0, 100)) { const o = el('option'); o.value = c; values.append(o); }
      input.setAttribute('list', listId);
      cell.append(values);
    }
  }
  return input;
}

function typeForCell(ctx, id, value) {
  const declared = ctx.types[id.slice(5)];
  if (declared) return declared === 'time' ? 'text' : declared;
  if (typeof value === 'boolean') return 'tick';
  if (typeof value === 'number') return 'number';
  if (value instanceof BaseDate) return 'date';
  if (Array.isArray(value)) return 'list';
  return 'text';
}

function makeEditable(ctx, cell, id, scope) {
  if (!ctx.editable || !editableProperty(id)) return;
  cell.classList.add('is-editable');
  cell.tabIndex = 0;
  cell.title = 'Click to change';
  cell.addEventListener('click', event => { if (!event.target.closest('a, input, select')) editCell(ctx, cell, id, scope); });
  cell.addEventListener('keydown', event => {
    if ((event.key === 'Enter' || event.key === 'F2') && event.target === cell) { event.preventDefault(); editCell(ctx, cell, id, scope); }
  });
}

function summaryText(summary) {
  if (!summary) return '';
  if (summary.error) return `⚠ ${summary.error}`;
  return `${summary.name}: ${displayValue(summary.value)}`;
}

// ---- Table --------------------------------------------------------------------------------------

function drawTable(body, ctx) {
  const { result, view } = ctx;
  const frame = el('div', 'slate-grid-frame slate-base-table-frame');
  const table = el('table', 'slate-card-table slate-grid-table slate-base-table');
  const head = table.createTHead().insertRow();
  for (const id of result.columns) {
    const th = el('th');
    const sortedBy = view.sort[0]?.property === id ? view.sort[0].direction : '';
    if (sortedBy) th.setAttribute('aria-sort', sortedBy === 'DESC' ? 'descending' : 'ascending');
    const b = button(ctx.label(id), 'slate-card-sort', () => ctx.saveView(raw => {
      const direction = sortedBy === 'ASC' ? 'DESC' : 'ASC';
      raw.sort = [{ property: id, direction }, ...view.sort.filter(s => s.property !== id).map(s => ({ property: s.property, direction: s.direction }))];
    }));
    th.append(b);
    head.append(th);
  }
  const tbody = table.createTBody();
  const many = result.groups.length > 1 || view.groupBy;
  for (const group of result.groups) {
    if (many) {
      const tr = tbody.insertRow();
      tr.className = 'slate-base-group';
      const td = tr.insertCell();
      td.colSpan = result.columns.length;
      td.textContent = `${group.label || '(none)'} · ${group.rows.length}`;
    }
    for (const scope of group.rows) {
      const tr = tbody.insertRow();
      for (const id of result.columns) {
        const td = tr.insertCell();
        td.append(cellContent(ctx, id, scope));
        const v = ctx.cell(id, scope).value;
        if (typeof v === 'number') td.classList.add('is-number');
        makeEditable(ctx, td, id, scope);
      }
    }
    if (many && Object.keys(view.summaries).length) tbody.append(summaryRow(ctx, group.summaries, false));
  }
  if (!result.shown) {
    const tr = tbody.insertRow();
    const td = tr.insertCell();
    td.colSpan = result.columns.length;
    td.className = 'slate-base-empty';
    td.textContent = 'No notes match.';
  }
  const foot = table.createTFoot();
  foot.append(summaryRow(ctx, result.summaries, true));
  frame.append(table);
  body.append(frame);
}

function summaryRow(ctx, summaries, choosable) {
  const { result, view } = ctx;
  const tr = document.createElement('tr');
  tr.className = 'slate-base-summaries';
  for (const id of result.columns) {
    const td = document.createElement('td');
    const summary = summaries[id];
    if (choosable && ctx.canSave) {
      const names = [...SUMMARY_NAMES, ...Object.keys(ctx.base.summaries || {})];
      const s = select([['', summary ? '—' : 'Σ'], ...names.map(n => [n, n])], view.summaries[id] || '', v => ctx.saveView(raw => {
        const next = { ...(raw.summaries || {}) };
        for (const k of Object.keys(next)) if (propertyId(k) === id) delete next[k];
        if (v) next[id] = v;
        if (Object.keys(next).length) raw.summaries = next; else delete raw.summaries;
      }), `Summary of ${ctx.label(id)}`);
      s.classList.add('slate-base-summary-choice');
      td.append(s);
      if (summary) td.append(el('span', 'slate-base-summary', ` ${displayValue(summary.error ? '⚠' : summary.value)}`));
      if (summary?.error) td.title = summary.error;
    } else {
      td.textContent = summaryText(summary);
    }
    tr.append(td);
  }
  return tr;
}

// ---- Cards and list -----------------------------------------------------------------------------

function picture(ctx, scope) {
  const id = ctx.view.image;
  if (!id) return null;
  const cell = ctx.cell(id, scope);
  const value = Array.isArray(cell.value) ? cell.value[0] : cell.value;
  const text = displayValue(value).replace(/^!?\[\[|\]\]$/g, '').replace(/\|.*$/, '');
  if (!text) return null;
  // The host gives the address (the space's own pictures; outside ones only as its rules allow).
  const src = typeof ctx.host?.pictureUrl === 'function' ? ctx.host.pictureUrl(text, scope.file.path) : '';
  if (!src) return null;
  const img = el('img', 'slate-base-picture');
  img.alt = '';
  img.loading = 'lazy';
  img.referrerPolicy = 'no-referrer';
  img.src = src;
  return img;
}

function drawCards(body, ctx) {
  const { result } = ctx;
  for (const group of result.groups) {
    if (result.groups.length > 1 || ctx.view.groupBy) body.append(el('h4', 'slate-base-group-title', `${group.label || '(none)'} · ${group.rows.length}`));
    const grid = el('div', 'slate-base-cards');
    for (const scope of group.rows) grid.append(noteCard(ctx, scope, result.columns));
    body.append(grid);
  }
  if (!result.shown) body.append(el('div', 'slate-card-message', 'No notes match.'));
}

/** One note as a card: its picture, its name and its properties (each editable). */
export function noteCard(ctx, scope, columns, skip = []) {
  const card = el('div', 'slate-base-card');
  card.dataset.file = scope.file.path;
  const img = picture(ctx, scope);
  if (img) card.append(img);
  const title = el('div', 'slate-base-card-title');
  title.append(cellContent(ctx, 'file.name', scope));
  card.append(title);
  for (const id of columns) {
    if (id === 'file.name' || id === 'file.basename' || skip.includes(id) || id === ctx.view.image) continue;
    const cell = ctx.cell(id, scope);
    if (!cell.error && (cell.value === null || cell.value === '' || (Array.isArray(cell.value) && !cell.value.length)) && !ctx.editable) continue;
    const line = el('div', 'slate-base-card-line');
    line.append(el('span', 'slate-base-card-label', ctx.label(id)));
    const value = el('span', 'slate-base-card-value');
    value.append(cellContent(ctx, id, scope));
    makeEditable(ctx, value, id, scope);
    line.append(value);
    card.append(line);
  }
  return card;
}

function drawList(body, ctx) {
  const { result } = ctx;
  for (const group of result.groups) {
    if (result.groups.length > 1 || ctx.view.groupBy) body.append(el('h4', 'slate-base-group-title', `${group.label || '(none)'} · ${group.rows.length}`));
    const list = el('ul', 'slate-base-list');
    for (const scope of group.rows) {
      const li = el('li');
      li.append(cellContent(ctx, 'file.name', scope));
      const rest = result.columns.filter(id => id !== 'file.name' && id !== 'file.basename');
      const bits = rest.map(id => ctx.cell(id, scope)).filter(c => !c.error && displayValue(c.value) !== '').map(c => displayValue(c.value));
      if (bits.length) li.append(el('span', 'slate-base-list-rest', ` · ${bits.join(' · ')}`));
      list.append(li);
    }
    body.append(list);
  }
  if (!result.shown) body.append(el('div', 'slate-card-message', 'No notes match.'));
}

registerBaseView('table', { label: 'Table', draw: drawTable });
registerBaseView('cards', { label: 'Cards', draw: drawCards });
registerBaseView('list', { label: 'List', draw: drawList });
