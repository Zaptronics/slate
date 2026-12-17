// Obsidian Bases (0.39.0, Collumii Obsidian compatibility, Dave 2026-12-14; complete in 0.41.0,
// Obsidian release J): a `.base` file, or a ```base block in a note. This file reads and writes a
// base's YAML and works out a view's rows: filters (and, or, not), formulas, sorting by several
// properties, grouping and summaries (base-expr.js does the expressions). base-view.js draws the
// views. Imports only base-expr.js, so tests can load it on their own.

import { BaseDate, compareValues, displayValue, evaluate, fileIndex, passes, rowScope, truthy } from './base-expr.js';

/**
 * A small YAML reader for what Obsidian writes in a base: nested maps and lists by indentation,
 * `- ` items (maps inside items too), quoted or plain scalars, flow lists `[a, b]`, # comments.
 * Anchors, tags, multi-line scalars and flow maps are not read (their keys come back as text).
 */
export function parseYaml(text) {
  const lines = [];
  for (const raw of String(text ?? '').replace(/\r\n?/g, '\n').split('\n')) {
    const stripped = stripComment(raw);
    if (!stripped.trim() || stripped.trim() === '---') continue;
    lines.push({ indent: stripped.length - stripped.trimStart().length, text: stripped.trim() });
  }
  let index = 0;

  function block(indent) {
    const first = lines[index];
    if (!first || first.indent < indent) return null;
    if (first.text.startsWith('- ') || first.text === '-') return list(first.indent);
    return map(first.indent);
  }

  function list(indent) {
    const out = [];
    while (index < lines.length && lines[index].indent === indent && (lines[index].text.startsWith('- ') || lines[index].text === '-')) {
      const rest = lines[index].text === '-' ? '' : lines[index].text.slice(2).trim();
      index += 1;
      if (!rest) {
        out.push(block(indent + 1));
        continue;
      }
      const pair = keyValue(rest);
      if (pair) {
        // "- key: value" starts a map whose other keys sit under the first key's column.
        const item = {};
        const column = indent + 2;
        setPair(item, pair, column);
        while (index < lines.length && lines[index].indent === column && !lines[index].text.startsWith('- ')) {
          const next = keyValue(lines[index].text);
          index += 1;
          if (next) setPair(item, next, column);
        }
        out.push(item);
      } else {
        out.push(scalar(rest));
      }
    }
    return out;
  }

  function map(indent) {
    const out = {};
    while (index < lines.length && lines[index].indent === indent) {
      const pair = keyValue(lines[index].text);
      index += 1;
      if (pair) setPair(out, pair, indent);
    }
    return out;
  }

  function setPair(target, pair, indent) {
    if (pair.value !== '') {
      target[pair.key] = scalar(pair.value);
      return;
    }
    const next = lines[index];
    // A list may sit at the key's own column ("key:" then "- a").
    if (next && (next.indent > indent || (next.indent === indent && next.text.startsWith('- ')))) target[pair.key] = block(next.indent);
    else target[pair.key] = null;
  }

  return block(0) ?? {};
}

function stripComment(line) {
  let quote = '';
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quote) {
      if (c === quote && line[i - 1] !== '\\') quote = '';
    } else if (c === '"' || c === "'") {
      quote = c;
    } else if (c === '#' && (i === 0 || /\s/.test(line[i - 1]))) {
      return line.slice(0, i).trimEnd();
    }
  }
  return line.trimEnd();
}

/** "key: value" (the key may be quoted); null when the text isn't one. */
function keyValue(text) {
  const quoted = text.match(/^(["'])(.*?)\1\s*:(?:\s+(.*))?$/);
  if (quoted) return { key: quoted[2], value: (quoted[3] ?? '').trim() };
  const match = text.match(/^([^:"'[\]{}#,][^:]*?)\s*:(?:\s+(.*))?$/);
  if (!match) return null;
  return { key: match[1].trim(), value: (match[2] ?? '').trim() };
}

function scalar(text) {
  const t = String(text).trim();
  if (t.startsWith('[') && t.endsWith(']')) {
    return splitTop(t.slice(1, -1)).map(part => scalar(part)).filter(v => v !== '');
  }
  if (t.length >= 2 && ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'")))) {
    const inner = t.slice(1, -1);
    return t.startsWith('"') ? inner.replace(/\\(["\\])/g, '$1').replace(/\\n/g, '\n') : inner.replace(/''/g, "'");
  }
  if (/^(true|false)$/i.test(t)) return t.toLowerCase() === 'true';
  if (/^(null|~)$/i.test(t)) return null;
  if (/^[+-]?\d+(\.\d+)?$/.test(t)) return Number(t);
  return t;
}

/** Splits on commas outside quotes and brackets. */
function splitTop(text) {
  const out = [];
  let depth = 0, quote = '', start = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote) { if (c === quote) quote = ''; continue; }
    if (c === '"' || c === "'") quote = c;
    else if (c === '[' || c === '(') depth++;
    else if (c === ']' || c === ')') depth--;
    else if (c === ',' && depth === 0) { out.push(text.slice(start, i).trim()); start = i + 1; }
  }
  const last = text.slice(start).trim();
  if (last) out.push(last);
  return out;
}

/** A property as a card field: note.x and x are x; file.name is name; null for what a card can't show. */
export function baseField(property) {
  let p = String(property ?? '').trim();
  const bracket = p.match(/^note\[(["'])(.+)\1\]$/);
  if (bracket) p = bracket[2];
  else if (p.startsWith('note.')) p = p.slice(5);
  else if (p.startsWith('file.')) {
    const fileField = { name: 'name', basename: 'name', path: 'file', folder: 'folder' }[p.slice(5)];
    return fileField ?? null;
  } else if (p.startsWith('formula.') || p.startsWith('this.')) return null;
  // A card's field names: letters, digits, _ . - (as Metatrash reads where:), no commas.
  return /^[A-Za-z][A-Za-z0-9_.-]{0,63}$/.test(p) ? p : null;
}

const STRING = /^(["'])(.*)\1$/;

/** A value in a filter: a quoted string, number or true/false as text for where:. */
function filterValue(text) {
  const t = String(text).trim();
  const quoted = t.match(STRING);
  if (quoted) return quoted[2];
  if (/^[+-]?\d+(\.\d+)?$/.test(t) || /^(true|false)$/i.test(t)) return t.toLowerCase();
  return null;
}

/**
 * One filter statement as card parts: { folder } for file.inFolder("x"), { where } for a tag or a
 * comparison, {} for what changes nothing here (file.ext == "md"), or null when a card can't say it.
 */
export function baseCondition(statement) {
  const s = String(statement ?? '').trim();
  let m = s.match(/^file\.inFolder\(\s*(["'])(.*?)\1\s*\)$/);
  if (m) return { folder: m[2].replace(/^\/+|\/+$/g, '') };
  m = s.match(/^file\.(?:hasTag|tags\.contains)\(\s*(.+)\)$/);
  if (m) {
    const tags = splitTop(m[1]).map(t => t.match(STRING)?.[2]?.replace(/^#/, '')).filter(Boolean);
    if (!tags.length || tags.some(t => /[;|]/.test(t))) return null;
    return { where: `tags=${tags.join('|')}` };
  }
  if (/^file\.ext\s*==\s*(["'])md\1$/.test(s)) return {};
  m = s.match(/^(!?)\s*([A-Za-z][\w.[\]"'-]*)$/);
  if (m) {
    const field = baseField(m[2]);
    return field ? { where: `${m[1] ? '!' : ''}${field}` } : null;
  }
  m = s.match(/^([A-Za-z][\w.[\]"'-]*)\s*(==|!=|>=|<=|>|<)\s*(.+)$/);
  if (m) {
    const field = baseField(m[1]);
    const value = filterValue(m[3]);
    if (!field || value === null || /[;|]/.test(value)) return null;
    return { where: `${field}${m[2] === '==' ? '=' : m[2]}${value}` };
  }
  return null;
}

/** Filters (a statement, or { and | or | not: [...] }) as card parts plus what couldn't be said. */
function readFilters(filters, out) {
  if (filters === null || filters === undefined || filters === '') return;
  if (typeof filters === 'string') {
    const part = baseCondition(filters);
    if (!part) { out.skipped.push(`the filter ${filters}`); return; }
    if (part.folder !== undefined) {
      if (out.folder !== undefined && out.folder !== part.folder) out.skipped.push(`the filter ${filters}`);
      else out.folder = part.folder;
    }
    if (part.where) out.where.push(part.where);
    return;
  }
  if (Array.isArray(filters)) { for (const f of filters) readFilters(f, out); return; }
  if (typeof filters === 'object') {
    if (Array.isArray(filters.and)) for (const f of filters.and) readFilters(f, out);
    if (filters.or !== undefined) {
      const either = orAsWhere(filters.or);
      if (either) out.where.push(either);
      else out.skipped.push('an "or" filter');
    }
    if (filters.not !== undefined) out.skipped.push('a "not" filter');
  }
}

/** or: [a == "x", a == "y"] as a=x|y; null when its parts aren't all equal tests of one field. */
function orAsWhere(list) {
  if (!Array.isArray(list) || !list.length) return null;
  let field = null;
  const values = [];
  for (const item of list) {
    if (typeof item !== 'string') return null;
    const part = baseCondition(item);
    const m = part?.where?.match(/^([^=!<>]+)=([^|]*)$/);
    if (!m || (field && field !== m[1])) return null;
    field = m[1];
    values.push(m[2]);
  }
  return `${field}=${values.join('|')}`;
}

// ---- The base model (0.41.0) ----------------------------------------------------------------------

/** The view types Slate draws; others (Obsidian's map, a plugin's) draw as a table. */
export const BASE_VIEW_TYPES = ['table', 'cards', 'list', 'kanban'];

/** Summaries a base can name for a column (Obsidian's), and what each works out. */
export const SUMMARY_NAMES = ['Average', 'Min', 'Max', 'Sum', 'Range', 'Median', 'Stddev', 'Earliest', 'Latest', 'Checked', 'Unchecked', 'Empty', 'Filled', 'Unique'];

/** note.x, file.name, formula.x, this.x: a property as a base names it, from x or note.x or note["x y"]. */
export function propertyId(property) {
  const p = String(property ?? '').trim();
  const bracket = p.match(/^note\[(["'])(.+)\1\]$/);
  if (bracket) return `note.${bracket[2]}`;
  if (/^(note|file|formula|this)\./.test(p)) return p;
  return `note.${p}`;
}

/** What a column is called: the base's displayName, else the property's own name. */
export function propertyLabel(id, base) {
  const props = base?.properties || {};
  const bare = id.replace(/^note\./, '');
  const named = props[id] ?? props[bare];
  if (named && typeof named === 'object' && named.displayName) return String(named.displayName);
  if (id === 'file.name' || id === 'file.basename') return 'Name';
  if (id.startsWith('file.')) return `file ${id.slice(5)}`;
  return id.replace(/^(note|formula|this)\./, '');
}

function asList(value) {
  if (value === null || value === undefined || value === '') return [];
  return Array.isArray(value) ? value : [value];
}

function readSort(sort) {
  return asList(sort).map(item => {
    if (typeof item === 'string') return { property: propertyId(item.replace(/^-/, '')), direction: item.startsWith('-') ? 'DESC' : 'ASC' };
    if (!item || typeof item !== 'object' || !item.property) return null;
    return { property: propertyId(item.property), direction: String(item.direction || 'ASC').toUpperCase() === 'DESC' ? 'DESC' : 'ASC' };
  }).filter(Boolean);
}

function readGroup(group) {
  if (!group) return null;
  if (typeof group === 'string') return { property: propertyId(group), direction: 'ASC' };
  if (typeof group !== 'object' || !group.property) return null;
  return { property: propertyId(group.property), direction: String(group.direction || 'ASC').toUpperCase() === 'DESC' ? 'DESC' : 'ASC' };
}

/**
 * A base's text as { yaml (what was read, changed and written back), filters, formulas, properties,
 * summaries, views } with each view tidied: { type, name, filters, order, sort, groupBy,
 * summaries, limit, image, raw }. { error } when the text isn't a base.
 */
export function readBase(text, { title = '' } = {}) {
  let yaml;
  try {
    yaml = String(text ?? '').trim() ? parseYaml(text) : {};
  } catch {
    return { error: 'This base can’t be read.' };
  }
  if (!yaml || typeof yaml !== 'object' || Array.isArray(yaml)) return { error: 'This base can’t be read: it should be a list of keys such as filters: and views:.' };
  const formulas = {};
  if (yaml.formulas && typeof yaml.formulas === 'object' && !Array.isArray(yaml.formulas)) {
    for (const [name, value] of Object.entries(yaml.formulas)) formulas[name] = typeof value === 'string' ? value : JSON.stringify(value);
  }
  const summaries = yaml.summaries && typeof yaml.summaries === 'object' && !Array.isArray(yaml.summaries) ? yaml.summaries : {};
  const properties = yaml.properties && typeof yaml.properties === 'object' && !Array.isArray(yaml.properties) ? yaml.properties : {};
  if (!Array.isArray(yaml.views) || !yaml.views.some(v => v && typeof v === 'object')) yaml.views = [{ type: 'table', name: title || 'Table' }];
  yaml.views = yaml.views.filter(v => v && typeof v === 'object');
  const views = yaml.views.map(raw => {
    const type = String(raw.type || 'table').toLowerCase();
    const order = asList(raw.order).map(propertyId);
    const viewSummaries = {};
    if (raw.summaries && typeof raw.summaries === 'object') for (const [p, n] of Object.entries(raw.summaries)) viewSummaries[propertyId(p)] = String(n);
    const limit = Number(raw.limit);
    return {
      type,
      drawAs: BASE_VIEW_TYPES.includes(type) ? type : 'table',
      name: String(raw.name || title || type[0].toUpperCase() + type.slice(1)),
      filters: raw.filters ?? null,
      order,
      sort: readSort(raw.sort),
      groupBy: readGroup(raw.groupBy),
      summaries: viewSummaries,
      limit: Number.isInteger(limit) && limit > 0 ? limit : 0,
      image: raw.image ? propertyId(raw.image) : '',
      // Kanban (0.41.0, Collumii): the column order and optional swimlanes.
      columns: asList(raw.columns).map(c => displayValue(c)),
      swimlanes: raw.swimlanes ? propertyId(raw.swimlanes) : '',
      raw,
    };
  });
  return { yaml, filters: yaml.filters ?? null, formulas, properties, summaries, views };
}

// ---- Writing a base back --------------------------------------------------------------------------

function yamlScalar(value) {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  const s = String(value);
  const plain = s !== '' && !/^[\s'"[\]{}>|*&!%@`#,?:-]/.test(s) && !/[\s]$/.test(s) && !/: |\s#|[\r\n\t]/.test(s) && !s.endsWith(':')
    && !/^(true|false|null|~|yes|no)$/i.test(s) && !/^[+-]?(\d+(\.\d+)?|\.\d+)$/.test(s);
  if (plain) return s;
  if (!s.includes("'") && !/[\r\n\t]/.test(s)) return `'${s}'`;
  return `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n').replace(/\t/g, '\\t').replace(/\r/g, '')}"`;
}

function yamlKey(key) {
  const s = String(key);
  return /^[A-Za-z_][\w.$-]*$/.test(s) ? s : yamlScalar(s.includes("'") || s.includes('"') ? s : `${s}`).replace(/^([^'"].*)$/, "'$1'");
}

function isEmptyValue(v) {
  return v === undefined || (Array.isArray(v) && !v.length) || (v && typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length);
}

function writeYaml(value, indent, out) {
  const pad = ' '.repeat(indent);
  if (Array.isArray(value)) {
    for (const item of value) {
      if (item && typeof item === 'object' && !Array.isArray(item)) {
        const entries = Object.entries(item).filter(([, v]) => !isEmptyValue(v));
        if (!entries.length) { out.push(`${pad}- {}`); continue; }
        entries.forEach(([k, v], i) => {
          const lead = i === 0 ? `${pad}- ` : `${pad}  `;
          writePair(k, v, lead, indent + 2, out);
        });
      } else if (Array.isArray(item)) {
        out.push(`${pad}-`);
        writeYaml(item, indent + 2, out);
      } else {
        out.push(`${pad}- ${yamlScalar(item)}`);
      }
    }
    return;
  }
  for (const [k, v] of Object.entries(value)) {
    if (isEmptyValue(v)) continue;
    writePair(k, v, pad, indent, out);
  }
}

function writePair(key, value, lead, indent, out) {
  if (value && typeof value === 'object') {
    out.push(`${lead}${yamlKey(key)}:`);
    writeYaml(value, indent + 2, out);
  } else {
    out.push(`${lead}${yamlKey(key)}: ${yamlScalar(value)}`);
  }
}

/** A base's YAML object as text, the way Obsidian writes it (comments are not kept). */
export function stringifyBase(yaml) {
  const out = [];
  writeYaml(yaml, 0, out);
  return `${out.join('\n')}\n`;
}

// ---- What to ask the host for -------------------------------------------------------------------

/** Statements that must all hold (an and-chain from the top), for asking the host for fewer rows. */
function andStatements(filters, out = []) {
  if (typeof filters === 'string') out.push(filters);
  else if (Array.isArray(filters)) for (const f of filters) andStatements(f, out);
  else if (filters && typeof filters === 'object' && filters.and !== undefined) andStatements(filters.and, out);
  return out;
}

function usesTimes(base, view) {
  const text = JSON.stringify([base.yaml?.filters, base.formulas, view.raw]);
  return /file\.(mtime|ctime)/.test(text);
}

/**
 * The host query for a view's rows: the notes under the folder the filters keep it to (all of the
 * vault otherwise), narrowed by the plain and-tests Metatrash can check itself; the rest is worked
 * out here. `root` is where the vault starts in the space ("/" or "/Vault/").
 */
export function baseQuery(base, view, root = '/') {
  const statements = [...andStatements(base.filters), ...andStatements(view.filters)];
  const folders = new Set();
  const where = [];
  for (const statement of statements) {
    const part = baseCondition(statement);
    if (!part) continue;
    if (part.folder !== undefined) { folders.add(part.folder); continue; }
    // Only tests that can't keep out a row the base would show: tags, and comparisons with a
    // number or a date (Metatrash compares text without case, the base with it).
    if (!part.where || part.where.startsWith('!')) continue;
    const m = part.where.match(/^([^=!<>]+)(=|>=|<=|>|<)(.*)$/);
    if (m && m[1] === 'tags') where.push(part.where);
    else if (m && m[2] !== '=' && (/^[+-]?\d+(\.\d+)?$/.test(m[3]) || /^\d{4}-\d{2}-\d{2}$/.test(m[3]))) where.push(part.where);
    else if (m && m[2] === '=' && /^[+-]?\d+(\.\d+)?$/.test(m[3])) where.push(part.where);
  }
  const start = root.endsWith('/') ? root : `${root}/`;
  const folder = folders.size === 1 ? `${[...folders][0]}/` : '';
  const query = { source: `${start}${folder}**/*.md`, lists: true, limit: BASE_ROWS };
  if (where.length) query.where = where.join('; ');
  if (usesTimes(base, view)) query.times = true;
  return query;
}

/** The most rows a base asks for (Metatrash 0.144.0). */
export const BASE_ROWS = 2000;

// ---- Working out a view -------------------------------------------------------------------------

/** A property's value for a row (scope from rowScope); throws when a formula can't be worked out. */
export function propertyValue(id, scope, base) {
  if (id.startsWith('note.')) {
    const name = id.slice(5);
    return Object.hasOwn(scope.note, name) ? scope.note[name] : null;
  }
  return evaluate(id, scope, base);
}

/** The value or the problem: { value } or { error }. */
export function cellOf(id, scope, base) {
  try {
    return { value: propertyValue(id, scope, base) };
  } catch (error) {
    return { error: error?.message || String(error) };
  }
}

/** Two sort keys in order; empty values go last either way. */
function sortKeyCompare(a, b, descending = false) {
  const ea = a === null || a === undefined || a === '' || (Array.isArray(a) && !a.length);
  const eb = b === null || b === undefined || b === '' || (Array.isArray(b) && !b.length);
  if (ea !== eb) return ea ? 1 : -1;
  if (ea) return 0;
  const c = compareValues(Array.isArray(a) ? a[0] : a, Array.isArray(b) ? b[0] : b);
  return descending ? -c : c;
}

/** The columns a view shows: its order, else the name and what the rows hold most. */
export function viewColumns(view, scopes) {
  if (view.order.length) return view.order;
  const counts = new Map();
  for (const s of scopes.slice(0, 500)) for (const k of Object.keys(s.note)) counts.set(k, (counts.get(k) || 0) + 1);
  const skip = new Set(['properties', 'newname', 'form', 'submitto']);
  const most = [...counts.entries()].filter(([k]) => !skip.has(k.toLowerCase())).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 6).map(([k]) => `note.${k}`);
  return ['file.name', ...most];
}

/** A summary over a column's values: one of SUMMARY_NAMES, or a base's own (values.x()). */
export function summarise(name, values, base) {
  const filled = values.filter(v => !(v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length)));
  const nums = filled.map(v => (typeof v === 'number' ? v : typeof v === 'string' && /^[+-]?(\d+\.?\d*|\.\d+)$/.test(v.trim()) ? Number(v) : NaN)).filter(Number.isFinite);
  const dates = filled.filter(v => v instanceof BaseDate);
  const sum = nums.reduce((s, n) => s + n, 0);
  switch (name) {
    case 'Sum': return sum;
    case 'Average': return nums.length ? sum / nums.length : null;
    case 'Min': return dates.length ? dates.reduce((m, d) => (d.ms < m.ms ? d : m)) : nums.length ? Math.min(...nums) : null;
    case 'Max': return dates.length ? dates.reduce((m, d) => (d.ms > m.ms ? d : m)) : nums.length ? Math.max(...nums) : null;
    case 'Range': {
      if (dates.length) {
        const ms = dates.map(d => d.ms);
        return `${Math.round((Math.max(...ms) - Math.min(...ms)) / 86400000)} days`;
      }
      return nums.length ? Math.max(...nums) - Math.min(...nums) : null;
    }
    case 'Median': {
      const sorted = [...nums].sort((a, b) => a - b);
      if (!sorted.length) return null;
      const mid = Math.floor(sorted.length / 2);
      return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
    }
    case 'Stddev': {
      if (!nums.length) return null;
      const mean = sum / nums.length;
      return Math.sqrt(nums.reduce((s, n) => s + (n - mean) ** 2, 0) / nums.length);
    }
    case 'Earliest': return dates.length ? dates.reduce((m, d) => (d.ms < m.ms ? d : m)) : null;
    case 'Latest': return dates.length ? dates.reduce((m, d) => (d.ms > m.ms ? d : m)) : null;
    case 'Checked': return values.filter(v => v === true).length;
    case 'Unchecked': return values.filter(v => v === false || v === null || v === undefined).length;
    case 'Empty': return values.length - filled.length;
    case 'Filled': return filled.length;
    case 'Unique': return new Set(filled.map(v => displayValue(v))).size;
    default: {
      const text = base?.summaries?.[name];
      if (typeof text !== 'string') throw new Error(`${name} is not a summary this base has.`);
      return evaluate(text, rowScope({ file: '', values: {} }), base, { values });
    }
  }
}

/**
 * A view worked out over the host's rows: { columns, groups: [{ key, label, rows, summaries }],
 * summaries (over all), shown, total, truncated }. Each row is { scope, file, row }. `types` maps
 * property names to the types the folder's templates declare; `search` keeps rows whose shown
 * values hold the text; `self` is the note holding the base (a rowScope) for `this`.
 */
export function runView(base, view, rows, { types = {}, search = '', self = null, truncated = false } = {}) {
  const context = { formulas: base.formulas, summaries: base.summaries, this: self };
  const scopes = rows.filter(r => r && r.file && /\.md$/i.test(r.file)).map(r => rowScope(r, types));
  // Links between the notes (0.42.0): file("Name"), link.asFile(), file.backlinks.
  context.files = fileIndex(scopes);
  let kept = scopes.filter(s => passes(base.filters, s, context) && passes(view.filters, s, context));
  const columns = viewColumns(view, kept);
  const text = String(search || '').trim().toLowerCase();
  if (text) {
    kept = kept.filter(s => columns.some(c => {
      const cell = cellOf(c, s, context);
      return !cell.error && displayValue(cell.value).toLowerCase().includes(text);
    }));
  }
  const sort = view.sort.length ? view.sort : [{ property: 'file.name', direction: 'ASC' }];
  const keyed = kept.map(s => ({ s, keys: sort.map(k => cellOf(k.property, s, context).value) }));
  keyed.sort((a, b) => {
    for (let i = 0; i < sort.length; i++) {
      const c = sortKeyCompare(a.keys[i], b.keys[i], sort[i].direction === 'DESC');
      if (c) return c;
    }
    return a.s.file.path.localeCompare(b.s.file.path);
  });
  let ordered = keyed.map(k => k.s);
  const total = ordered.length;
  if (view.limit) ordered = ordered.slice(0, view.limit);
  const groups = [];
  if (view.groupBy) {
    const byKey = new Map();
    for (const s of ordered) {
      const value = cellOf(view.groupBy.property, s, context).value;
      // A list puts the note in each of its values' groups, as Obsidian does.
      const keys = Array.isArray(value) ? (value.length ? value : [null]) : [value];
      for (const v of keys) {
        const label = displayValue(v);
        if (!byKey.has(label)) byKey.set(label, { key: v, label, rows: [] });
        byKey.get(label).rows.push(s);
      }
    }
    const list = [...byKey.values()].sort((a, b) => sortKeyCompare(a.key, b.key, view.groupBy.direction === 'DESC'));
    groups.push(...list);
  } else {
    groups.push({ key: null, label: '', rows: ordered });
  }
  const summariesOf = list => {
    const out = {};
    for (const [id, name] of Object.entries(view.summaries)) {
      try {
        out[id] = { name, value: summarise(name, list.map(s => cellOf(id, s, context).value), context) };
      } catch (error) {
        out[id] = { name, error: error?.message || String(error) };
      }
    }
    return out;
  };
  for (const g of groups) g.summaries = summariesOf(g.rows);
  return { columns, groups, summaries: summariesOf(ordered), shown: ordered.length, total, truncated, context };
}

/** Whether a property is one a person can change in the note (front matter), not a file fact or formula. */
export const editableProperty = id => id.startsWith('note.') && !['note.file', 'note.folder'].includes(id);

/** A view's property values as the host should write them: list, number, tick or text. */
export { truthy };

/** A new, empty JSON Canvas board, as Obsidian writes one. */
export const EMPTY_CANVAS = '{\n\t"nodes":[],\n\t"edges":[]\n}\n';
