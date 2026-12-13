// Note properties (Slate 0.36.0, Obsidian parity release F). A note's properties are its front
// matter keys. This file reads them, changes them in a note's text without touching the rest
// (other keys, comments, the body), reads the types a template declares in its `properties:`
// block, and guesses a type from values. Metatrash (properties.go) and Slate Viewer's desktop app
// (properties.rs) answer the same cases: test/fixtures/properties.json is shared.
//
//   properties:
//     status: choice open | doing | done
//     due: date
//     owner: text read-only

export const PROPERTY_TYPES = ['text', 'number', 'date', 'time', 'tick', 'list', 'choice'];

const TYPE_NAMES = {
  text: 'text', number: 'number', date: 'date', time: 'time',
  tick: 'tick', checkbox: 'tick', boolean: 'tick',
  list: 'list', tags: 'list', multitext: 'list',
  choice: 'choice', select: 'choice',
};
const MAX_OPTIONS = 50;
const DATE = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:?\d{2})?)?$/;
const TIME = /^\d{1,2}:\d{2}(:\d{2})?$/;
const NUMBER = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;

/** A front matter value without its quotes. */
export function unquote(value) {
  const v = String(value);
  if (v.length >= 2 && v[0] === '"' && v[v.length - 1] === '"') {
    try { return String(JSON.parse(v)); } catch { /* as written */ }
  }
  if (v.length >= 2 && v[0] === "'" && v[v.length - 1] === "'") return v.slice(1, -1).replace(/''/g, "'");
  return v;
}

/** One line of a properties: block, or null when its name or type can't be used. */
export function parsePropertySpec(name, spec) {
  name = unquote(String(name).trim());
  if (!name || /[\r\n]/.test(name)) return null;
  let text = String(spec).trim();
  const space = text.indexOf(' ');
  const word = (space < 0 ? text : text.slice(0, space)).replace(/,$/, '').toLowerCase();
  const type = Object.prototype.hasOwnProperty.call(TYPE_NAMES, word) ? TYPE_NAMES[word] : null;
  if (!type) return null;
  const out = { name, type };
  let rest = space < 0 ? '' : text.slice(space + 1).trim();
  for (const flag of ['read-only', 'readonly']) {
    if (rest.toLowerCase().endsWith(flag)) {
      out.readOnly = true;
      rest = rest.slice(0, rest.length - flag.length).trim().replace(/[,\s]+$/, '');
      break;
    }
  }
  if (type === 'choice') {
    const options = rest.split('|').map(o => unquote(o.trim())).filter(Boolean).slice(0, MAX_OPTIONS);
    if (!options.length) return null;
    // Keys in the same order as Metatrash's answer.
    return out.readOnly ? { name, type, options, readOnly: true } : { name, type, options };
  }
  return out;
}

/** The lines of text's front matter: { lines, start, end, nl } (end is the closing ---), or null. */
function frontMatterLines(text) {
  const nl = text.includes('\r\n') ? '\r\n' : '\n';
  const bom = text.startsWith('\ufeff') ? '\ufeff' : '';
  const lines = text.slice(bom.length).split(/\r?\n/);
  if (lines.length < 2 || lines[0].trimEnd() !== '---') return { lines, end: -1, nl, bom };
  const end = lines.findIndex((line, i) => i > 0 && (line.trimEnd() === '---' || line.trimEnd() === '...'));
  return { lines, end, nl, bom };
}

const topLevel = line => line !== '' && line[0] !== ' ' && line[0] !== '\t' && line[0] !== '#';

/** "name: value" with a name that may be quoted and hold a colon; null when it isn't one. */
function cutKey(line) {
  const t = line.trim();
  if (t[0] === '"' || t[0] === "'") {
    const close = t.indexOf(t[0], 1);
    if (close < 0) return null;
    const rest = t.slice(close + 1).trimStart();
    if (!rest.startsWith(':')) return null;
    return { name: unquote(t.slice(0, close + 1)), value: rest.slice(1).trim() };
  }
  const colon = t.indexOf(':');
  if (colon < 0) return null;
  return { name: t.slice(0, colon).trim(), value: t.slice(colon + 1).trim() };
}

/** The types a template's front matter declares in its properties: block. */
export function templateProperties(text) {
  const { lines, end } = frontMatterLines(String(text));
  const out = [];
  if (end < 0) return out;
  let inBlock = false;
  for (const line of lines.slice(1, end)) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    if (line[0] !== ' ' && line[0] !== '\t') {
      const key = cutKey(line);
      inBlock = Boolean(key && key.name === 'properties' && key.value === '');
      continue;
    }
    if (!inBlock) continue;
    const key = cutKey(line);
    if (!key) continue;
    const spec = parsePropertySpec(key.name, key.value);
    if (spec) out.push(spec);
  }
  return out;
}

/** A flow list [a, b] as its items, or a value as one item. */
function valueList(value) {
  const v = value.trim();
  if (v.length >= 2 && v[0] === '[' && v[v.length - 1] === ']') {
    return v.slice(1, -1).split(',').map(item => unquote(item.trim())).filter(Boolean);
  }
  return [unquote(v)];
}

/**
 * A note's properties in order: [{ name, value, list }] where value is a string, or an array for
 * a list ([a, b], or "key:" followed by "  - item" lines).
 */
export function readProperties(text) {
  const { lines, end } = frontMatterLines(String(text));
  const out = [];
  if (end < 0) return out;
  let current = null;
  for (const line of lines.slice(1, end)) {
    if (topLevel(line)) {
      const key = cutKey(line);
      current = null;
      if (!key || !key.name || key.name.startsWith('-')) continue;
      const flow = key.value.startsWith('[') && key.value.endsWith(']');
      current = { name: key.name, value: flow ? valueList(key.value) : unquote(key.value), list: flow };
      out.push(current);
      continue;
    }
    const t = line.trim();
    if (current && t.startsWith('- ') && (current.list || current.value === '')) {
      if (!current.list) { current.list = true; current.value = []; }
      current.value.push(unquote(t.slice(2).trim()));
    }
  }
  return out;
}

/** The type values suggest (each note's values in turn), as Metatrash describes a data field. */
export function inferPropertyType(values) {
  let number = true, date = true, clock = true, tick = true, list = false, filled = 0;
  for (const noteValues of values) {
    const vs = Array.isArray(noteValues) ? noteValues : [noteValues];
    if (vs.length > 1) list = true;
    let any = false;
    for (const raw of vs) {
      const v = String(raw ?? '').trim();
      if (!v) continue;
      any = true;
      const n = v.replace(/,/g, '');
      if (!(NUMBER.test(n) && Number.isFinite(Number(n))) && !validDate(v) && !/^\d{2}:\d{2}$/.test(v)) number = false;
      if (!DATE.test(v)) date = false;
      if (!TIME.test(v)) clock = false;
      if (!['true', 'false', 'yes', 'no'].includes(v.toLowerCase())) tick = false;
    }
    if (any) filled += 1;
  }
  if (!filled) return 'text';
  if (list) return 'list';
  if (date) return 'date';
  if (clock) return 'time';
  if (number) return 'number';
  if (tick) return 'tick';
  return 'text';
}

function validDate(v) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

const PLAIN_KEY = /^[A-Za-z0-9_][A-Za-z0-9_ .-]*$/;
const SPECIAL_START = /^[\s[\]{},&*!|>'"%@`#?:-]/;
const RESERVED = /^(true|false|yes|no|on|off|null|~)$/i;

function scalar(value, inList) {
  const s = String(value);
  if (s === '') return inList ? '""' : '';
  if (RESERVED.test(s) || SPECIAL_START.test(s) || /\s$/.test(s) || /: |\s#|:$|[\r\n]/.test(s) || (inList && /[,[\]]/.test(s))) {
    return JSON.stringify(s);
  }
  return s;
}

/** A property's front matter line (or lines, for a list with commas) for a value: a string, number, true/false, a list, or null/'' for none. */
export function propertyLine(name, value) {
  const key = PLAIN_KEY.test(name) && !/\s$/.test(name) ? name : JSON.stringify(name);
  if (value === null || value === undefined || value === '') return `${key}:`;
  if (typeof value === 'boolean') return `${key}: ${value}`;
  if (typeof value === 'number') return Number.isFinite(value) ? `${key}: ${value}` : `${key}:`;
  if (Array.isArray(value)) {
    // Items holding a comma or a bracket go one per line, which every reader splits the same way.
    if (value.some(v => /[,[\]]/.test(String(v)))) return [`${key}:`, ...value.map(v => `  - ${scalar(v, false) || '""'}`)].join('\n');
    return `${key}: [${value.map(v => scalar(v, true)).join(', ')}]`;
  }
  return `${key}: ${scalar(value, false)}`;
}

/**
 * text with its front matter changed: `set` ({ name: value }) replaces or adds keys (added at
 * the end, in order), `remove` ([names]) takes keys out with any lines under them. Other lines,
 * comments and the body stay as they are; a front matter left empty goes, with one blank line
 * after it. The text's line endings are kept.
 */
export function setProperties(text, set = {}, remove = []) {
  text = String(text);
  const { lines, end, nl, bom } = frontMatterLines(text);
  const names = Object.keys(set);
  if (end < 0) {
    if (!names.length) return text;
    const block = ['---', ...names.flatMap(n => propertyLine(n, set[n]).split('\n')), '---'];
    return bom + block.join(nl) + nl + lines.join(nl);
  }
  const body = lines.slice(1, end);
  // Each top-level key's span of lines.
  const spans = [];
  body.forEach((line, i) => {
    if (topLevel(line)) {
      const key = cutKey(line);
      spans.push({ name: key ? key.name : null, from: i, to: i + 1 });
    } else if (spans.length && (line.startsWith(' ') || line.startsWith('\t'))) {
      spans[spans.length - 1].to = i + 1;
    }
  });
  const gone = new Set(remove);
  const replaced = new Set();
  const out = [];
  let index = 0;
  for (const span of spans) {
    while (index < span.from) out.push(body[index++]);
    if (span.name !== null && gone.has(span.name)) {
      index = span.to;
      continue;
    }
    if (span.name !== null && Object.prototype.hasOwnProperty.call(set, span.name) && !replaced.has(span.name)) {
      out.push(...propertyLine(span.name, set[span.name]).split('\n'));
      replaced.add(span.name);
      index = span.to;
      continue;
    }
    while (index < span.to) out.push(body[index++]);
  }
  while (index < body.length) out.push(body[index++]);
  for (const name of names) if (!replaced.has(name) && !gone.has(name)) out.push(...propertyLine(name, set[name]).split('\n'));
  let rest = lines.slice(end + 1);
  if (!out.some(line => line.trim() !== '')) {
    if (rest.length > 1 && rest[0].trim() === '') rest = rest.slice(1);
    return bom + rest.join(nl);
  }
  return bom + ['---', ...out, lines[end], ...rest].join(nl);
}

/**
 * The properties to show for a note: its own, typed by what the template declares, else what
 * the space's notes suggest (used), else its own value. Declared properties the note lacks come
 * after, empty. info is Metatrash's answer ({ declared, used }) or null.
 */
export function propertyRows(text, info) {
  const declared = new Map((info?.declared || []).map(p => [p.name, p]));
  const used = new Map((info?.used || []).map(p => [p.name, p]));
  const rows = readProperties(text).filter(p => p.name !== 'properties' && p.name !== 'newName').map(p => {
    const d = declared.get(p.name);
    const type = d ? d.type : p.list ? 'list' : used.get(p.name)?.type || inferPropertyType([p.value]);
    return { ...p, type, options: d?.options, readOnly: Boolean(d?.readOnly), declared: Boolean(d) };
  });
  const have = new Set(rows.map(r => r.name));
  for (const d of declared.values()) {
    if (!have.has(d.name)) rows.push({ name: d.name, value: d.type === 'list' ? [] : '', list: d.type === 'list', type: d.type, options: d.options, readOnly: Boolean(d.readOnly), declared: true, missing: true });
  }
  return rows;
}

/** A value typed in an editor as the value written: tick -> true/false, number -> a number, list -> items. */
export function typedValue(type, raw) {
  if (type === 'tick') return raw === true || raw === 'true';
  if (type === 'number') {
    const s = String(raw ?? '').trim();
    if (s === '') return '';
    const n = Number(s.replace(/,/g, ''));
    return Number.isFinite(n) ? n : s;
  }
  if (type === 'list') {
    if (Array.isArray(raw)) return raw.map(String).map(s => s.trim()).filter(Boolean);
    return String(raw ?? '').split(',').map(s => s.trim()).filter(Boolean);
  }
  return String(raw ?? '');
}

// ---- Templates (0.37.0) -----------------------------------------------------------------------
// In a template, the panel shows the fields its `properties:` block declares and lets you design
// them: name, type, a choice's options, read-only. These write the block back.

/** Whether text's front matter has a `properties:` block, that is, it is a template that types its notes. */
export function hasTemplateBlock(text) {
  return readProperties(text).some(p => p.name === 'properties');
}

/** One field's line in a `properties:` block, without its indent: "status: choice open | doing | done read-only". */
export function templateSpecLine(spec) {
  let line = spec.type;
  if (spec.type === 'choice') line += ` ${(spec.options || []).join(' | ')}`;
  if (spec.readOnly) line += ' read-only';
  const name = /^[A-Za-z0-9_][A-Za-z0-9_ .-]*$/.test(spec.name) && !/\s$/.test(spec.name) ? spec.name : JSON.stringify(spec.name);
  return `${name}: ${line}`;
}

/**
 * text with its `properties:` block written from `specs` ([{ name, type, options?, readOnly? }]),
 * where the block was (or at the end of the front matter); none left takes the block out. Other
 * keys, comments and the body stay as they are.
 */
export function setTemplateProperties(text, specs) {
  text = String(text);
  const kept = specs.filter(s => s && s.name && PROPERTY_TYPES.includes(s.type) && (s.type !== 'choice' || (s.options || []).length));
  if (!kept.length) return setProperties(text, {}, ['properties']);
  const marker = '\u0000slate-properties\u0000';
  const withMarker = setProperties(text, { properties: marker });
  const { nl } = frontMatterLines(withMarker);
  const block = ['properties:', ...kept.map(s => `  ${templateSpecLine(s)}`)].join(nl);
  return withMarker.replace(`properties: ${JSON.stringify(marker)}`, block).replace(`properties: ${marker}`, block);
}

/** The front-matter key that says how Preview shows a note's properties (0.39.0, Dave 2026-12-13). */
export const READING_KEY = 'show-properties';

/**
 * Preview's read-only properties (0.39.0): how to show them and which rows. `show-properties:`
 * open (the default), collapsed (a closed "Properties" line to open) or hidden. The key itself,
 * a template's `properties:` block and newName are never rows; a title shown as the page's
 * heading isn't either (pass it as skip).
 */
export function readingProperties(text, skip = []) {
  const all = readProperties(text);
  const asked = all.find(p => p.name === READING_KEY);
  const word = String(asked && !asked.list ? asked.value : '').trim().toLowerCase();
  const mode = ['hidden', 'hide', 'none', 'false', 'off', 'no'].includes(word) ? 'hidden'
    : ['collapsed', 'collapse', 'closed', 'close'].includes(word) ? 'collapsed' : 'open';
  const leave = new Set([READING_KEY, 'properties', 'newName', ...skip]);
  const rows = all.filter(p => !leave.has(p.name)).map(p => ({
    name: p.name,
    value: Array.isArray(p.value) ? p.value.filter(v => String(v).trim() !== '').join(', ') : String(p.value ?? '').trim(),
  }));
  return { mode, rows };
}
