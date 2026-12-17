// Obsidian base expressions (Slate 0.41.0, Obsidian release J): the filters, formulas and summaries
// of a `.base` file or a ```base block, read and worked out here over the rows the host answers.
// The language is Obsidian's: `status == "done" && due < today()`, `price * quantity`,
// `if(done, "✓", "")`, `file.hasTag("job")`, `tags.contains("urgent")`, `(due - today()) / 86400000`,
// `list.filter(value > 2)`. Nothing here runs JavaScript: a small parser reads the text and the
// evaluator only knows the functions below. No imports, so tests can load it on its own.

// ---- Values -------------------------------------------------------------------------------------

/** A date (with or without a time of day). `ms` is the moment; dates without a time are midnight UTC. */
export class BaseDate {
  constructor(ms, hasTime = false) {
    this.ms = ms;
    this.hasTime = hasTime;
  }
  toString() {
    const d = new Date(this.ms);
    const pad = n => String(n).padStart(2, '0');
    if (!this.hasTime) return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
}

const DATE_TEXT = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/;
const NUMBER_TEXT = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;

/** A date from text such as 2026-12-17 or 2026-12-17T09:30, or null. */
export function parseDate(text) {
  if (text instanceof BaseDate) return text;
  if (text instanceof Date) return new BaseDate(text.getTime(), true);
  const m = String(text ?? '').trim().match(DATE_TEXT);
  if (!m) return null;
  const [, y, mo, d, h, mi, s, frac, zone] = m;
  if (h === undefined) {
    const ms = Date.UTC(+y, +mo - 1, +d);
    return Number.isNaN(ms) ? null : new BaseDate(ms, false);
  }
  const iso = `${y}-${mo}-${d}T${h}:${mi}:${s || '00'}${frac || ''}${zone ? (zone === 'Z' ? 'Z' : zone.replace(/^([+-]\d{2})(\d{2})$/, '$1:$2')) : ''}`;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? null : new BaseDate(ms, true);
}

/**
 * A property's text as a value: a number, true/false, a date, or the text. `type` (from the folder's
 * template: number, date, tick, list, ...) wins over guessing.
 */
export function typedProperty(raw, type = '') {
  if (Array.isArray(raw)) return raw.map(v => typedProperty(v, type === 'list' ? '' : type));
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== 'string') return raw;
  const t = raw.trim();
  if (t === '') return null;
  if (type === 'text' || type === 'choice') return t;
  if (type === 'tick') return /^(true|yes)$/i.test(t);
  if (/^(true|false)$/i.test(t)) return t.toLowerCase() === 'true';
  if (NUMBER_TEXT.test(t) && type !== 'date') return Number(t);
  const date = parseDate(t);
  if (date) return date;
  return t;
}

/** A value as a cell shows it. */
export function displayValue(value) {
  if (value === null || value === undefined) return '';
  if (Array.isArray(value)) return value.map(displayValue).filter(v => v !== '').join(', ');
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return '';
    return Number.isInteger(value) ? String(value) : String(Math.round(value * 1e6) / 1e6);
  }
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (value instanceof BaseDate) return value.toString();
  if (value && typeof value === 'object' && value.kind === 'file') return value.name;
  return String(value);
}

/** Whether a value counts as true (Obsidian's isTruthy): empty text and empty lists don't. */
export function truthy(value) {
  if (Array.isArray(value)) return value.length > 0;
  if (value instanceof BaseDate) return true;
  if (value && typeof value === 'object') return true;
  return Boolean(value) && !(typeof value === 'number' && Number.isNaN(value));
}

function isEmpty(value) {
  if (value === null || value === undefined || value === '') return true;
  if (Array.isArray(value)) return value.length === 0;
  if (typeof value === 'number') return Number.isNaN(value);
  return false;
}

function typeName(value) {
  if (value === null || value === undefined) return 'null';
  if (Array.isArray(value)) return 'list';
  if (value instanceof BaseDate) return 'date';
  if (value instanceof RegExp) return 'regexp';
  if (value && typeof value === 'object') return value.kind === 'file' ? 'file' : 'object';
  return typeof value;
}

// ---- Durations ----------------------------------------------------------------------------------

const UNITS = {
  y: 'year', yr: 'year', yrs: 'year', year: 'year', years: 'year',
  M: 'month', mo: 'month', month: 'month', months: 'month',
  w: 'week', wk: 'week', wks: 'week', week: 'week', weeks: 'week',
  d: 'day', day: 'day', days: 'day',
  h: 'hour', hr: 'hour', hrs: 'hour', hour: 'hour', hours: 'hour',
  m: 'minute', min: 'minute', mins: 'minute', minute: 'minute', minutes: 'minute',
  s: 'second', sec: 'second', secs: 'second', second: 'second', seconds: 'second',
  ms: 'ms', millisecond: 'ms', milliseconds: 'ms',
};
const UNIT_MS = { week: 604800000, day: 86400000, hour: 3600000, minute: 60000, second: 1000, ms: 1 };

/** "1d", "2 weeks", "-3h 30m" as parts { year, month, ms }, or null. */
export function parseDuration(text) {
  const s = String(text ?? '').trim();
  if (!s) return null;
  let sign = 1;
  let rest = s;
  if (rest.startsWith('-')) { sign = -1; rest = rest.slice(1).trim(); } else if (rest.startsWith('+')) rest = rest.slice(1).trim();
  const out = { year: 0, month: 0, ms: 0 };
  const re = /(\d+(?:\.\d+)?)\s*([A-Za-z]+)\s*,?\s*/y;
  let found = false;
  while (rest.length && re.lastIndex < rest.length) {
    const at = re.lastIndex;
    const m = re.exec(rest);
    if (!m || m.index !== at) return null;
    const unit = UNITS[m[2]] ?? UNITS[m[2].toLowerCase()];
    if (!unit) return null;
    const n = Number(m[1]) * sign;
    if (unit === 'year') out.year += n;
    else if (unit === 'month') out.month += n;
    else out.ms += n * UNIT_MS[unit];
    found = true;
  }
  return found ? out : null;
}

function addDuration(date, d, sign) {
  const t = new Date(date.ms);
  if (d.year || d.month) {
    // Calendar months in the date's own reckoning: UTC for a plain date, local with a time.
    const months = Math.trunc((d.year * 12 + d.month) * sign);
    if (date.hasTime) t.setMonth(t.getMonth() + months);
    else t.setUTCMonth(t.getUTCMonth() + months);
  }
  const ms = t.getTime() + d.ms * sign;
  // A whole number of days keeps a date a date.
  return new BaseDate(ms, date.hasTime || d.ms % 86400000 !== 0);
}

// ---- Parsing ------------------------------------------------------------------------------------

const PUNCT = ['&&', '||', '==', '!=', '<=', '>=', '(', ')', '[', ']', ',', '.', '!', '+', '-', '*', '/', '%', '<', '>', '?', ':'];

function tokenize(text) {
  const tokens = [];
  const s = String(text);
  let i = 0;
  const lastValue = () => {
    const t = tokens[tokens.length - 1];
    return t && (t.type === 'num' || t.type === 'str' || t.type === 'id' || t.value === ')' || t.value === ']');
  };
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(s[i + 1] || '') && !lastValue())) {
      const m = s.slice(i).match(/^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/);
      tokens.push({ type: 'num', value: Number(m[0]) });
      i += m[0].length;
      continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1;
      let out = '';
      while (j < s.length && s[j] !== c) {
        if (s[j] === '\\' && j + 1 < s.length) {
          const n = s[j + 1];
          out += n === 'n' ? '\n' : n === 't' ? '\t' : n;
          j += 2;
        } else out += s[j++];
      }
      if (j >= s.length) throw new Error('A quote is not closed.');
      tokens.push({ type: 'str', value: out });
      i = j + 1;
      continue;
    }
    if (c === '/' && !lastValue()) {
      // A regular expression: /pattern/flags.
      let j = i + 1;
      let inClass = false;
      while (j < s.length && (s[j] !== '/' || inClass)) {
        if (s[j] === '\\') j++;
        else if (s[j] === '[') inClass = true;
        else if (s[j] === ']') inClass = false;
        j++;
      }
      if (j >= s.length) throw new Error('A /pattern/ is not closed.');
      const flags = s.slice(j + 1).match(/^[gimsuy]*/)[0];
      let re;
      try { re = new RegExp(s.slice(i + 1, j), flags.replace('g', '')); } catch { throw new Error('That /pattern/ can’t be read.'); }
      tokens.push({ type: 'regex', value: re });
      i = j + 1 + flags.length;
      continue;
    }
    if (/[A-Za-z_$\u00C0-\uFFFF]/.test(c)) {
      const m = s.slice(i).match(/^[A-Za-z_$\u00C0-\uFFFF][\w$\u00C0-\uFFFF]*/);
      tokens.push({ type: 'id', value: m[0] });
      i += m[0].length;
      continue;
    }
    const p = PUNCT.find(op => s.startsWith(op, i));
    if (!p) throw new Error(`“${c}” can’t be read here.`);
    tokens.push({ type: 'op', value: p });
    i += p.length;
  }
  return tokens;
}

const BINARY = {
  '||': 1, '&&': 2,
  '==': 3, '!=': 3,
  '<': 4, '>': 4, '<=': 4, '>=': 4,
  '+': 5, '-': 5,
  '*': 6, '/': 6, '%': 6,
};

const parsed = new Map();

/** An expression's tree (cached), or throws with a readable message. */
export function parseExpression(text) {
  const key = String(text ?? '');
  if (parsed.has(key)) {
    const hit = parsed.get(key);
    if (hit instanceof Error) throw hit;
    return hit;
  }
  let result;
  try {
    const tokens = tokenize(key);
    let at = 0;
    const peek = () => tokens[at];
    const next = () => tokens[at++];
    const isOp = v => peek()?.type === 'op' && peek().value === v;
    const expect = v => {
      if (!isOp(v)) throw new Error(`“${v}” is missing.`);
      at++;
    };
    const expr = (min = 0) => {
      let left = unary();
      for (;;) {
        const t = peek();
        if (t?.type === 'op' && t.value === '?' && min === 0) {
          at++;
          const then = expr(0);
          expect(':');
          const otherwise = expr(0);
          left = { t: 'if', args: [left, then, otherwise] };
          continue;
        }
        const prec = t?.type === 'op' ? BINARY[t.value] : t?.type === 'id' && (t.value === 'and' || t.value === 'or') ? BINARY[t.value === 'and' ? '&&' : '||'] : undefined;
        if (prec === undefined || prec < min) break;
        at++;
        const op = t.type === 'id' ? (t.value === 'and' ? '&&' : '||') : t.value;
        const right = expr(prec + 1);
        left = { t: 'bin', op, left, right };
      }
      return left;
    };
    const unary = () => {
      if (isOp('!') || (peek()?.type === 'id' && peek().value === 'not' && tokens[at + 1] && !(tokens[at + 1].type === 'op' && ['.', '(', ')', ',', '==', '!='].includes(tokens[at + 1].value)))) {
        at++;
        return { t: 'not', arg: unary() };
      }
      if (isOp('-')) { at++; return { t: 'neg', arg: unary() }; }
      if (isOp('+')) { at++; return unary(); }
      return postfix(primary());
    };
    const args = () => {
      const out = [];
      expect('(');
      if (!isOp(')')) {
        out.push(expr());
        while (isOp(',')) { at++; out.push(expr()); }
      }
      expect(')');
      return out;
    };
    const postfix = node => {
      for (;;) {
        if (isOp('.')) {
          at++;
          const name = next();
          if (name?.type !== 'id') throw new Error('A name should follow the dot.');
          if (isOp('(')) node = { t: 'call', target: node, name: name.value, args: args() };
          else node = { t: 'get', target: node, name: name.value };
        } else if (isOp('[')) {
          at++;
          const index = expr();
          expect(']');
          node = { t: 'index', target: node, index };
        } else return node;
      }
    };
    const primary = () => {
      const t = next();
      if (!t) throw new Error('Something is missing at the end.');
      if (t.type === 'num') return { t: 'lit', value: t.value };
      if (t.type === 'str') return { t: 'lit', value: t.value };
      if (t.type === 'regex') return { t: 'lit', value: t.value };
      if (t.type === 'op' && t.value === '(') {
        const inner = expr();
        expect(')');
        return inner;
      }
      if (t.type === 'op' && t.value === '[') {
        const items = [];
        if (!isOp(']')) {
          items.push(expr());
          while (isOp(',')) { at++; if (isOp(']')) break; items.push(expr()); }
        }
        expect(']');
        return { t: 'list', items };
      }
      if (t.type === 'id') {
        if (t.value === 'true' || t.value === 'false') return { t: 'lit', value: t.value === 'true' };
        if (t.value === 'null') return { t: 'lit', value: null };
        if (isOp('(')) return { t: 'fn', name: t.value, args: args() };
        return { t: 'name', name: t.value };
      }
      throw new Error(`“${t.value}” can’t be read here.`);
    };
    result = expr();
    if (at < tokens.length) throw new Error(`“${tokens[at].value}” can’t be read here.`);
  } catch (error) {
    result = error instanceof Error ? error : new Error(String(error));
  }
  if (parsed.size > 2000) parsed.clear();
  parsed.set(key, result);
  if (result instanceof Error) throw result;
  return result;
}

// ---- Rows ---------------------------------------------------------------------------------------

/**
 * A row as expressions see it: `note` (front matter, typed), `file` (name, basename, path, folder,
 * ext, size, mtime, ctime, tags) and the formulas. `row` is the host's answer for one note:
 * { file, values, lists?, size?, modified?, created? }. `types` maps property names to the types
 * the folder's templates declare.
 */
export function rowScope(row, types = {}) {
  const note = {};
  const lists = row.lists || {};
  for (const [key, raw] of Object.entries(row.values || {})) {
    if (key === 'file') continue;
    const type = types[key] || '';
    note[key] = Object.hasOwn(lists, key) ? typedProperty(lists[key], type) : typedProperty(raw, type);
    if (type === 'list' && !Array.isArray(note[key])) note[key] = note[key] === null ? [] : [note[key]];
  }
  const path = String(row.file || '');
  const slash = path.lastIndexOf('/');
  const fileName = path.slice(slash + 1);
  const dot = fileName.lastIndexOf('.');
  const basename = dot > 0 ? fileName.slice(0, dot) : fileName;
  // The row's folder from the host is the note's folder; a name answered by the host may be the
  // front matter's own name.
  if (note.name === basename) delete note.name;
  delete note.folder;
  const tagList = note.tags === undefined || note.tags === null ? [] : (Array.isArray(note.tags) ? note.tags : String(note.tags).split(/[,\s]+/));
  const file = {
    kind: 'file',
    name: fileName,
    basename,
    path,
    folder: slash < 0 ? '' : path.slice(0, slash),
    ext: dot > 0 ? fileName.slice(dot + 1) : '',
    size: row.size ?? null,
    mtime: row.modified ? parseDate(row.modified) : null,
    ctime: row.created ? parseDate(row.created) : null,
    tags: tagList.map(t => String(t).replace(/^#/, '')).filter(Boolean),
    links: [],
    properties: note,
  };
  return { note, file, formulas: {}, formulaCache: new Map(), row };
}

// ---- Relationships (0.42.0) ------------------------------------------------------------------------

/** The note name or path a link or text points at: "[[Jobs/Fix pump#Parts|the pump]]" -> "Jobs/Fix pump". */
export function linkTarget(text) {
  const t = String(text ?? '').trim();
  const m = t.match(/^\[\[([^\]|#]*)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]$/);
  return (m ? m[1] : t).trim().replace(/\.md$/i, '').replace(/^\/+/, '');
}

/**
 * The rows a base loaded, found by name or path, and the notes linking to each (built once, when
 * first asked). Only these rows are known: a link to a note outside the base's source finds nothing.
 */
export function fileIndex(scopes) {
  const byName = new Map();
  const byPath = new Map();
  for (const s of scopes) {
    byPath.set(s.file.path.replace(/^\/+/, '').replace(/\.md$/i, '').toLowerCase(), s.file);
    const name = s.file.basename.toLowerCase();
    if (!byName.has(name)) byName.set(name, s.file);
  }
  const find = target => {
    const t = linkTarget(target).toLowerCase();
    if (!t) return null;
    return byName.get(t) || byPath.get(t) || null;
  };
  let back = null;
  const backlinks = file => {
    if (!back) {
      back = new Map();
      for (const s of scopes) {
        const links = [];
        const texts = [...Object.values(s.row?.values || {}), ...Object.values(s.row?.lists || {}).flat()];
        for (const text of texts) {
          for (const m of String(text ?? '').matchAll(/\[\[([^\]|#]+)[^\]]*\]\]/g)) {
            links.push(`[[${m[1].trim()}]]`);
            const to = find(m[1]);
            if (!to || to === s.file) continue;
            if (!back.has(to)) back.set(to, []);
            if (!back.get(to).includes(s.file)) back.get(to).push(s.file);
          }
        }
        s.file.links = [...new Set(links)];
      }
    }
    return back.get(file) || [];
  };
  return { find, backlinks };
}

function fileFor(value, env) {
  if (value && value.kind === 'file') return value;
  const v = Array.isArray(value) ? value[0] : value;
  if (v === null || v === undefined || v === '') return null;
  return env.base.files ? env.base.files.find(displayValue(v)) : null;
}

// ---- Evaluating ---------------------------------------------------------------------------------

/**
 * Works out `expression` (text or a parsed tree) for one row. `scope` comes from rowScope; `base`
 * carries the base's formulas ({ name: text }) and `this` (the note holding the base: a scope or
 * null). `extra` adds names (value, index, acc, values).
 */
export function evaluate(expression, scope, base = {}, extra = null) {
  const tree = typeof expression === 'string' ? parseExpression(expression) : expression;
  return run(tree, { scope, base, extra, depth: 0 });
}

function run(node, env) {
  switch (node.t) {
    case 'lit': return node.value;
    case 'list': return node.items.map(item => run(item, env));
    case 'name': return lookup(node.name, env);
    case 'not': return !truthy(run(node.arg, env));
    case 'neg': {
      const v = run(node.arg, env);
      return typeof v === 'number' ? -v : -Number(v);
    }
    case 'if': return truthy(run(node.args[0], env)) ? run(node.args[1], env) : node.args[2] ? run(node.args[2], env) : null;
    case 'bin': return binary(node, env);
    case 'get': return member(run(node.target, env), node.name, node.target, env);
    case 'index': {
      const target = run(node.target, env);
      const index = run(node.index, env);
      if (Array.isArray(target)) {
        const i = Number(index);
        return Number.isInteger(i) ? target[i < 0 ? target.length + i : i] ?? null : null;
      }
      if (target && typeof target === 'object' && !(target instanceof BaseDate)) return target[String(index)] ?? null;
      if (typeof target === 'string') return target[Number(index)] ?? null;
      return null;
    }
    case 'fn': return callFunction(node, env);
    case 'call': return callMethod(node, env);
    default: throw new Error('That can’t be worked out.');
  }
}

function lookup(name, env) {
  if (env.extra && Object.hasOwn(env.extra, name)) return env.extra[name];
  const { scope } = env;
  if (name === 'note') return scope.note;
  if (name === 'file') return scope.file;
  if (name === 'formula') return { kind: 'formulas' };
  if (name === 'this') return env.base.this ? { kind: 'this' } : null;
  return Object.hasOwn(scope.note, name) ? scope.note[name] : null;
}

function member(target, name, targetNode, env) {
  if (target && target.kind === 'formulas') return formula(name, env);
  if (target && target.kind === 'this') {
    const self = env.base.this;
    if (name === 'file') return self.file;
    if (name === 'note') return self.note;
    return Object.hasOwn(self.note, name) ? self.note[name] : null;
  }
  if (target === null || target === undefined) return null;
  if (Array.isArray(target)) {
    if (name === 'length') return target.length;
    return null;
  }
  if (target instanceof BaseDate) {
    const d = new Date(target.ms);
    const utc = !target.hasTime;
    const parts = {
      year: utc ? d.getUTCFullYear() : d.getFullYear(),
      month: (utc ? d.getUTCMonth() : d.getMonth()) + 1,
      day: utc ? d.getUTCDate() : d.getDate(),
      hour: utc ? 0 : d.getHours(),
      minute: utc ? 0 : d.getMinutes(),
      second: utc ? 0 : d.getSeconds(),
      millisecond: utc ? 0 : d.getMilliseconds(),
    };
    return Object.hasOwn(parts, name) ? parts[name] : null;
  }
  if (typeof target === 'string') return name === 'length' ? target.length : null;
  if (typeof target === 'object') {
    if (target.kind === 'file' && name === 'file') return target;
    // The notes whose properties link to this one (0.42.0), among the rows the base loaded.
    if (target.kind === 'file' && name === 'backlinks') return env.base.files ? env.base.files.backlinks(target) : [];
    if (target.kind === 'file' && name === 'links' && env.base.files) env.base.files.backlinks(target);
    return Object.hasOwn(target, name) ? target[name] : null;
  }
  return null;
}

function formula(name, env) {
  const { scope, base } = env;
  const text = base.formulas?.[name];
  if (text === undefined) return null;
  if (scope.formulaCache.has(name)) {
    const hit = scope.formulaCache.get(name);
    if (hit === CYCLE) throw new Error(`The formula ${name} uses itself.`);
    return hit;
  }
  if (env.depth > 32) throw new Error('Formulas use each other too deeply.');
  scope.formulaCache.set(name, CYCLE);
  try {
    const value = run(parseExpression(String(text)), { scope, base, extra: null, depth: env.depth + 1 });
    scope.formulaCache.set(name, value);
    return value;
  } catch (error) {
    scope.formulaCache.delete(name);
    throw error;
  }
}
const CYCLE = Symbol('cycle');

function asNumber(v) {
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (v instanceof BaseDate) return v.ms;
  if (typeof v === 'string' && NUMBER_TEXT.test(v.trim())) return Number(v);
  return NaN;
}

/** Compares two values: dates by time, numbers by size, text as text; -1, 0 or 1. */
export function compareValues(a, b) {
  if (a instanceof BaseDate || b instanceof BaseDate) {
    const x = a instanceof BaseDate ? a : parseDate(a);
    const y = b instanceof BaseDate ? b : parseDate(b);
    if (x && y) return Math.sign(x.ms - y.ms);
  }
  const x = asNumber(a);
  const y = asNumber(b);
  if (!Number.isNaN(x) && !Number.isNaN(y) && typeof a !== 'string' && typeof b !== 'string') return Math.sign(x - y);
  if (!Number.isNaN(x) && !Number.isNaN(y) && (typeof a === 'number' || typeof b === 'number')) return Math.sign(x - y);
  return String(displayValue(a)).localeCompare(String(displayValue(b)), undefined, { numeric: true, sensitivity: 'base' });
}

function equal(a, b) {
  if (a === null || a === undefined) return b === null || b === undefined || b === '' ;
  if (b === null || b === undefined) return a === '';
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((x, i) => equal(x, b[i]));
  }
  if (a instanceof BaseDate || b instanceof BaseDate) {
    const x = a instanceof BaseDate ? a : parseDate(a);
    const y = b instanceof BaseDate ? b : parseDate(b);
    return Boolean(x && y && x.ms === y.ms);
  }
  if (typeof a === 'number' || typeof b === 'number') return asNumber(a) === asNumber(b);
  if (typeof a === 'boolean' || typeof b === 'boolean') return truthy(a) === truthy(b) && (typeof a === typeof b || String(a) === String(b));
  if (typeof a === 'object' && a.kind === 'file') return a.path === (b?.path ?? b);
  return String(a) === String(b);
}

function binary(node, env) {
  const { op } = node;
  if (op === '&&') {
    const left = run(node.left, env);
    return truthy(left) ? run(node.right, env) : left;
  }
  if (op === '||') {
    const left = run(node.left, env);
    return truthy(left) ? left : run(node.right, env);
  }
  const a = run(node.left, env);
  const b = run(node.right, env);
  switch (op) {
    case '==': return equal(a, b);
    case '!=': return !equal(a, b);
    case '<': return a !== null && b !== null && compareValues(a, b) < 0;
    case '>': return a !== null && b !== null && compareValues(a, b) > 0;
    case '<=': return a !== null && b !== null && compareValues(a, b) <= 0;
    case '>=': return a !== null && b !== null && compareValues(a, b) >= 0;
    case '+': {
      if (a instanceof BaseDate) {
        const d = typeof b === 'number' ? { year: 0, month: 0, ms: b } : parseDuration(b);
        return d ? addDuration(a, d, 1) : null;
      }
      if (Array.isArray(a)) return a.concat(Array.isArray(b) ? b : [b]);
      if (typeof a === 'string' || typeof b === 'string') return `${displayValue(a)}${displayValue(b)}`;
      if (a === null || b === null) return null;
      return asNumber(a) + asNumber(b);
    }
    case '-': {
      if (a instanceof BaseDate) {
        if (b instanceof BaseDate) return a.ms - b.ms;
        const date = typeof b === 'string' ? parseDate(b) : null;
        if (date) return a.ms - date.ms;
        const d = typeof b === 'number' ? { year: 0, month: 0, ms: b } : parseDuration(b);
        return d ? addDuration(a, d, -1) : null;
      }
      if (a === null || b === null) return null;
      return asNumber(a) - asNumber(b);
    }
    case '*': return a === null || b === null ? null : asNumber(a) * asNumber(b);
    case '/': return a === null || b === null ? null : asNumber(a) / asNumber(b);
    case '%': return a === null || b === null ? null : asNumber(a) % asNumber(b);
    default: throw new Error(`${op} can’t be worked out.`);
  }
}

function today() {
  const now = new Date();
  return new BaseDate(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()), false);
}

function callFunction(node, env) {
  const name = node.name;
  const values = () => node.args.map(a => run(a, env));
  switch (name) {
    case 'if': return truthy(run(node.args[0], env)) ? (node.args[1] ? run(node.args[1], env) : null) : node.args[2] ? run(node.args[2], env) : null;
    case 'today': return today();
    case 'now': return new BaseDate(Date.now(), true);
    case 'date': {
      const [v] = values();
      return parseDate(v);
    }
    case 'duration': {
      const d = parseDuration(values()[0]);
      return d ? d.ms + (d.month + d.year * 12) * 30 * 86400000 : null;
    }
    case 'number': {
      const v = values()[0];
      if (v instanceof BaseDate) return v.ms;
      const n = asNumber(typeof v === 'string' ? v.replace(/,/g, '') : v);
      return Number.isNaN(n) ? null : n;
    }
    case 'list': {
      const v = values()[0];
      return v === null || v === undefined ? [] : Array.isArray(v) ? v : [v];
    }
    case 'min': case 'max': {
      const vs = values().flat().filter(v => v !== null && v !== undefined && v !== '');
      if (!vs.length) return null;
      return vs.reduce((m, v) => (name === 'min' ? compareValues(v, m) < 0 : compareValues(v, m) > 0) ? v : m);
    }
    case 'link': case 'image': case 'icon': case 'escapeHTML': {
      const [v, label] = values();
      if (name === 'link' && label !== undefined && label !== null) return `[[${displayValue(v)}|${displayValue(label)}]]`;
      return displayValue(v);
    }
    // A note by name, path or [[link]] among the rows the base loaded (0.42.0), or null.
    case 'file': return fileFor(values()[0], env);
    default: throw new Error(`${name}() is not a function a base knows.`);
  }
}

const LAMBDA_METHODS = new Set(['map', 'filter', 'reduce', 'any', 'all', 'find', 'sortBy', 'every', 'some']);

function callMethod(node, env) {
  const target = run(node.target, env);
  const name = node.name;
  if (Array.isArray(target) && LAMBDA_METHODS.has(name)) return listLambda(target, node, env);
  const args = node.args.map(a => run(a, env));
  // Methods every value has.
  switch (name) {
    case 'isEmpty': return isEmpty(target);
    case 'isTruthy': return truthy(target);
    case 'isType': return typeName(target) === String(args[0] ?? '').toLowerCase();
    case 'toString': return displayValue(target);
    // A link's note (0.42.0, Obsidian's link.asFile()): note.client.asFile().properties.region.
    case 'asFile': return fileFor(target, env);
    default: break;
  }
  if (target && target.kind === 'file') return fileMethod(target, name, args);
  if (target === null || target === undefined) {
    if (['contains', 'containsAll', 'containsAny', 'startsWith', 'endsWith', 'hasTag', 'matches'].includes(name)) return false;
    return null;
  }
  if (Array.isArray(target)) return listMethod(target, name, args);
  if (target instanceof BaseDate) return dateMethod(target, name, args);
  if (target instanceof RegExp) {
    if (name === 'matches') return target.test(displayValue(args[0]));
    throw new Error(`A pattern has no ${name}().`);
  }
  if (typeof target === 'number') return numberMethod(target, name, args);
  if (typeof target === 'boolean') throw new Error(`true/false has no ${name}().`);
  return stringMethod(String(target), name, args);
}

function fileMethod(file, name, args) {
  switch (name) {
    case 'hasTag': {
      const tags = file.tags.map(t => t.toLowerCase());
      return args.some(a => {
        const want = displayValue(a).replace(/^#/, '').toLowerCase();
        return tags.some(t => t === want || t.startsWith(`${want}/`));
      });
    }
    case 'inFolder': {
      const folder = displayValue(args[0]).replace(/^\/+|\/+$/g, '');
      if (!folder) return true;
      return file.folder === folder || file.folder.startsWith(`${folder}/`) || file.folder.endsWith(`/${folder}`) || file.folder.includes(`/${folder}/`);
    }
    case 'hasProperty': return Object.hasOwn(file.properties, displayValue(args[0]));
    case 'hasLink': return false;
    case 'asLink': return file.basename;
    default: throw new Error(`file.${name}() is not something a base knows.`);
  }
}

function listMethod(list, name, args) {
  switch (name) {
    case 'contains': return list.some(v => equal(v, args[0]));
    case 'containsAll': return args.every(a => list.some(v => equal(v, a)));
    case 'containsAny': return args.some(a => list.some(v => equal(v, a)));
    case 'join': return list.map(displayValue).join(args[0] === undefined ? ', ' : displayValue(args[0]));
    case 'reverse': return [...list].reverse();
    case 'sort': return [...list].sort(compareValues);
    case 'unique': {
      const out = [];
      for (const v of list) if (!out.some(o => equal(o, v))) out.push(v);
      return out;
    }
    case 'flat': return list.flat(Infinity);
    case 'slice': return list.slice(args[0] ?? 0, args[1] ?? undefined);
    case 'first': return list[0] ?? null;
    case 'last': return list[list.length - 1] ?? null;
    // Numbers in a list (summaries: values.sum(), values.mean()).
    case 'sum': return numbers(list).reduce((s, n) => s + n, 0);
    case 'mean': case 'average': {
      const ns = numbers(list);
      return ns.length ? ns.reduce((s, n) => s + n, 0) / ns.length : null;
    }
    case 'median': {
      const ns = numbers(list).sort((a, b) => a - b);
      if (!ns.length) return null;
      const mid = Math.floor(ns.length / 2);
      return ns.length % 2 ? ns[mid] : (ns[mid - 1] + ns[mid]) / 2;
    }
    case 'min': case 'max': {
      const vs = list.filter(v => !isEmpty(v));
      if (!vs.length) return null;
      return vs.reduce((m, v) => (name === 'min' ? compareValues(v, m) < 0 : compareValues(v, m) > 0) ? v : m);
    }
    default: throw new Error(`A list has no ${name}().`);
  }
}

function numbers(list) {
  return list.map(v => (v instanceof BaseDate ? NaN : asNumber(v))).filter(n => Number.isFinite(n));
}

function listLambda(list, node, env) {
  const name = node.name;
  const body = node.args[0];
  if (!body) throw new Error(`${name}() needs something to work out for each value.`);
  const each = (value, index, more = {}) => run(body, { ...env, extra: { ...(env.extra || {}), value, index, ...more } });
  switch (name) {
    case 'map': return list.map((v, i) => each(v, i));
    case 'filter': return list.filter((v, i) => truthy(each(v, i)));
    case 'find': return list.find((v, i) => truthy(each(v, i))) ?? null;
    case 'any': case 'some': return list.some((v, i) => truthy(each(v, i)));
    case 'all': case 'every': return list.every((v, i) => truthy(each(v, i)));
    case 'sortBy': return [...list].map((v, i) => ({ v, k: each(v, i) })).sort((a, b) => compareValues(a.k, b.k)).map(x => x.v);
    case 'reduce': {
      let acc = node.args[1] ? run(node.args[1], env) : null;
      list.forEach((v, i) => { acc = each(v, i, { acc }); });
      return acc;
    }
    default: return null;
  }
}

function numberMethod(n, name, args) {
  switch (name) {
    case 'abs': return Math.abs(n);
    case 'ceil': return Math.ceil(n);
    case 'floor': return Math.floor(n);
    case 'round': {
      const digits = Number(args[0] ?? 0);
      const f = 10 ** (Number.isInteger(digits) ? Math.min(Math.max(digits, 0), 10) : 0);
      return Math.round(n * f) / f;
    }
    case 'toFixed': return n.toFixed(Math.min(Math.max(Number(args[0] ?? 0) || 0, 0), 20));
    default: throw new Error(`A number has no ${name}().`);
  }
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** A date in a Moment-style pattern (YYYY-MM-DD, D MMM YYYY, dddd, HH:mm, [text]). */
export function formatDate(date, pattern) {
  const d = new Date(date.ms);
  const u = !date.hasTime;
  const y = u ? d.getUTCFullYear() : d.getFullYear();
  const mo = u ? d.getUTCMonth() : d.getMonth();
  const day = u ? d.getUTCDate() : d.getDate();
  const wd = u ? d.getUTCDay() : d.getDay();
  const h = u ? 0 : d.getHours();
  const mi = u ? 0 : d.getMinutes();
  const s = u ? 0 : d.getSeconds();
  const pad = (n, w = 2) => String(n).padStart(w, '0');
  const tokens = {
    YYYY: String(y), YY: pad(y % 100), MMMM: MONTHS[mo], MMM: MONTHS[mo].slice(0, 3), MM: pad(mo + 1), M: String(mo + 1),
    DD: pad(day), D: String(day), dddd: DAYS[wd], ddd: DAYS[wd].slice(0, 3), HH: pad(h), H: String(h),
    hh: pad(((h + 11) % 12) + 1), h: String(((h + 11) % 12) + 1), mm: pad(mi), m: String(mi), ss: pad(s), s: String(s), A: h < 12 ? 'AM' : 'PM', a: h < 12 ? 'am' : 'pm',
  };
  return String(pattern).replace(/\[([^\]]*)\]|YYYY|YY|MMMM|MMM|MM|M|DD|D|dddd|ddd|HH|H|hh|h|mm|m|ss|s|A|a/g, (m, literal) => (literal !== undefined ? literal : tokens[m]));
}

function relative(date) {
  const diff = date.ms - (date.hasTime ? Date.now() : today().ms);
  const abs = Math.abs(diff);
  const steps = [[31536000000, 'year'], [2592000000, 'month'], [604800000, 'week'], [86400000, 'day'], [3600000, 'hour'], [60000, 'minute']];
  if (!date.hasTime && abs < 86400000) return 'today';
  for (const [ms, unit] of steps) {
    if (abs >= ms) {
      const n = Math.round(abs / ms);
      const words = `${n} ${unit}${n === 1 ? '' : 's'}`;
      return diff < 0 ? `${words} ago` : `in ${words}`;
    }
  }
  return 'now';
}

function dateMethod(date, name, args) {
  switch (name) {
    case 'format': return formatDate(date, args[0] === undefined ? 'YYYY-MM-DD' : displayValue(args[0]));
    case 'date': {
      const d = new Date(date.ms);
      return date.hasTime ? new BaseDate(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()), false) : date;
    }
    case 'time': return date.hasTime ? formatDate(date, 'HH:mm:ss') : '00:00:00';
    case 'relative': return relative(date);
    default: throw new Error(`A date has no ${name}().`);
  }
}

function stringMethod(s, name, args) {
  const a = args.map(v => displayValue(v));
  switch (name) {
    case 'contains': return s.includes(a[0] ?? '');
    case 'containsAll': return a.every(x => s.includes(x));
    case 'containsAny': return a.some(x => s.includes(x));
    case 'startsWith': return s.startsWith(a[0] ?? '');
    case 'endsWith': return s.endsWith(a[0] ?? '');
    case 'lower': return s.toLowerCase();
    case 'upper': return s.toUpperCase();
    case 'title': return s.replace(/\b\p{L}/gu, c => c.toUpperCase());
    case 'trim': return s.trim();
    case 'reverse': return [...s].reverse().join('');
    case 'repeat': return s.repeat(Math.min(Math.max(Number(args[0]) || 0, 0), 1000));
    case 'slice': return s.slice(args[0] ?? 0, args[1] ?? undefined);
    case 'split': {
      const sep = args[0] instanceof RegExp ? new RegExp(args[0].source, args[0].flags) : a[0] ?? '';
      const parts = s.split(sep);
      return args[1] === undefined ? parts : parts.slice(0, Number(args[1]));
    }
    case 'replace': {
      if (args[0] instanceof RegExp) return s.replace(new RegExp(args[0].source, `${args[0].flags}g`), a[1] ?? '');
      return s.split(a[0] ?? '').join(a[1] ?? '');
    }
    case 'matches': return args[0] instanceof RegExp ? args[0].test(s) : s === a[0];
    case 'length': return s.length;
    default: throw new Error(`Text has no ${name}().`);
  }
}

// ---- Filters ------------------------------------------------------------------------------------

/**
 * Whether a row passes a base's filters: a statement (text), a list (all of them) or
 * { and | or | not: [...] }. A statement that can't be worked out counts as not passing.
 */
export function passes(filters, scope, base) {
  if (filters === null || filters === undefined || filters === '') return true;
  if (typeof filters === 'string' || typeof filters === 'boolean') {
    if (typeof filters === 'boolean') return filters;
    try {
      return truthy(evaluate(filters, scope, base));
    } catch {
      return false;
    }
  }
  if (Array.isArray(filters)) return filters.every(f => passes(f, scope, base));
  if (typeof filters === 'object') {
    let ok = true;
    if (filters.and !== undefined) ok = ok && (Array.isArray(filters.and) ? filters.and : [filters.and]).every(f => passes(f, scope, base));
    if (filters.or !== undefined) ok = ok && (Array.isArray(filters.or) ? filters.or : [filters.or]).some(f => passes(f, scope, base));
    if (filters.not !== undefined) ok = ok && !(Array.isArray(filters.not) ? filters.not : [filters.not]).some(f => passes(f, scope, base));
    return ok;
  }
  return true;
}

/** The first statement of a filter tree that can't be read, as a message, or ''. */
export function filterProblem(filters) {
  if (filters === null || filters === undefined || filters === '' || typeof filters === 'boolean') return '';
  if (typeof filters === 'string') {
    try {
      parseExpression(filters);
      return '';
    } catch (error) {
      return `${filters}: ${error.message}`;
    }
  }
  const parts = Array.isArray(filters) ? filters : typeof filters === 'object' ? [filters.and, filters.or, filters.not].flat().filter(v => v !== undefined) : [];
  for (const part of parts) {
    const problem = filterProblem(part);
    if (problem) return problem;
  }
  return '';
}
