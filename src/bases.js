// Obsidian Bases (0.39.0, Collumii Obsidian compatibility, Dave 2026-12-14): a `.base` file, or a
// ```base block in a note, drawn as Slate's own grid cards, one card per view. The file is never
// rewritten here: what Slate can't draw (formulas, summaries, or-filters, grouping) stays in the
// file for Obsidian and is listed under the cards. No imports, so tests can load it on its own.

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

const MAX_LIMIT = 500;
const VIEW_TYPES = new Set(['table', 'cards', 'list']);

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

/**
 * The cards a base draws: one per view (table, cards and list views; others drawn as a table),
 * each as a ```card block's lines, plus `skipped`: what Obsidian has that the cards leave out.
 * `root` is where the vault starts in the space ("/" or "/Vault/"), so file.inFolder("Jobs") reads
 * the vault's Jobs folder. `title` names a card whose view has no name.
 */
export function baseCards(text, { root = '/', title = '' } = {}) {
  let yaml;
  try {
    yaml = parseYaml(text);
  } catch {
    return { error: 'This base can’t be read.', cards: [], skipped: [] };
  }
  if (!yaml || typeof yaml !== 'object' || Array.isArray(yaml)) return { error: 'This base can’t be read.', cards: [], skipped: [] };
  const skipped = [];
  if (yaml.formulas && typeof yaml.formulas === 'object' && Object.keys(yaml.formulas).length) skipped.push('formulas');
  if (yaml.summaries && Object.keys(yaml.summaries).length) skipped.push('summaries');
  const top = { where: [], skipped: [] };
  readFilters(yaml.filters, top);
  const base = root.endsWith('/') ? root : `${root}/`;
  let views = Array.isArray(yaml.views) ? yaml.views.filter(v => v && typeof v === 'object') : [];
  if (!views.length) views = [{ type: 'table', name: title || 'Table' }];
  const cards = [];
  for (const view of views) {
    const own = { where: [...top.where], skipped: [], folder: top.folder };
    readFilters(view.filters, own);
    const type = String(view.type || 'table').toLowerCase();
    const viewName = String(view.name || title || 'Table');
    if (!VIEW_TYPES.has(type)) own.skipped.push(`the ${type} view's own look`);
    const columns = [];
    const seen = new Set();
    for (const p of Array.isArray(view.order) ? view.order : []) {
      const field = baseField(p);
      if (!field) { own.skipped.push(`the column ${p}`); continue; }
      if (seen.has(field.toLowerCase())) continue;
      seen.add(field.toLowerCase());
      columns.push(field);
    }
    if (!seen.has('name')) columns.unshift('name');
    // Metatrash answers at most 30 columns.
    if (columns.length > 30) { own.skipped.push('columns after the 30th'); columns.length = 30; }
    let sort = '';
    const sorts = Array.isArray(view.sort) ? view.sort : [];
    if (sorts.length) {
      const first = sorts[0] || {};
      const field = baseField(typeof first === 'string' ? first : first.property);
      if (field) sort = `${String(first.direction || 'ASC').toUpperCase() === 'DESC' ? '-' : ''}${field}`;
      else own.skipped.push(`sorting by ${typeof first === 'string' ? first : first.property}`);
      if (sorts.length > 1) own.skipped.push('sorting by more than one property');
    }
    if (view.groupBy) own.skipped.push('grouping');
    const folder = own.folder ? `${own.folder}/` : '';
    const lines = [
      `title: ${viewName.replace(/[\r\n]+/g, ' ')}`,
      'size: full',
      'show: grid',
      `source: ${base}${folder}**/*.md`,
      `columns: ${columns.join(', ')}`,
    ];
    if (own.where.length) lines.push(`where: ${own.where.join('; ')}`);
    if (sort) lines.push(`sort: ${sort}`);
    const limit = Number(view.limit);
    if (Number.isInteger(limit) && limit >= 1) lines.push(`limit: ${Math.min(limit, MAX_LIMIT)}`);
    lines.push('search: name', 'edit: yes');
    cards.push({ name: viewName, lines, skipped: [...own.skipped] });
    for (const s of own.skipped) if (!skipped.includes(s)) skipped.push(s);
  }
  for (const s of top.skipped) if (!skipped.includes(s)) skipped.push(s);
  return { cards, skipped };
}

/** A new, empty JSON Canvas board, as Obsidian writes one. */
export const EMPTY_CANVAS = '{\n\t"nodes":[],\n\t"edges":[]\n}\n';
