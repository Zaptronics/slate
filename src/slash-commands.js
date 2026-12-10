// Slash commands (0.35.0, Obsidian release C): typing / at the start of a line, or after a space,
// in Edit or Source mode lists things to put in the note: headings, lists, a to-do, a quote or
// callout, a table, a diagram, a card, a form field, maths, a divider, today's date, a link to a
// note, an embed. Typing more narrows the list; Enter or a click puts the chosen thing where the /
// was; Escape (or a space with no match) leaves the / as typed. "Do something" commands live in
// the host's command palette, not here.
//
// The host may add its own rows (setSlashHost): Slate Viewer lists the folder's templates, which
// put the template's text at the cursor.

import { startCompletion } from '@codemirror/autocomplete';
import { syntaxTree } from '@codemirror/language';

const CODE_NODES = new Set(['FencedCode', 'CodeBlock', 'InlineCode', 'CodeText', 'HTMLBlock', 'Comment', 'TextComment', 'TextCommentBlock']);

/** Where the cursor goes in a command's text; removed before it is inserted. */
export const CURSOR = '\u0000';

const two = n => String(n).padStart(2, '0');
const localDay = (at = new Date()) => `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`;
const localTime = (at = new Date()) => `${two(at.getHours())}:${two(at.getMinutes())}`;

/**
 * Slate's own commands. `text` is what replaces the /query (CURSOR marks where the cursor ends
 * up; without it, the end), or a function of the context giving that. `block: true` commands
 * start on a line of their own: typed after other text, they go on the next line.
 * `then: 'wiki'` opens the [[ suggestions afterwards.
 */
export const SLASH_COMMANDS = [
  { id: 'heading-1', label: 'Heading 1', keywords: 'h1 title', text: '# ', line: true },
  { id: 'heading-2', label: 'Heading 2', keywords: 'h2 subtitle', text: '## ', line: true },
  { id: 'heading-3', label: 'Heading 3', keywords: 'h3', text: '### ', line: true },
  { id: 'todo', label: 'To-do', keywords: 'task checkbox tick', text: '- [ ] ', line: true },
  { id: 'bullets', label: 'Bulleted list', keywords: 'list bullet unordered', text: '- ', line: true },
  { id: 'numbers', label: 'Numbered list', keywords: 'list ordered number', text: '1. ', line: true },
  { id: 'quote', label: 'Quote', keywords: 'blockquote', text: '> ', line: true },
  { id: 'callout', label: 'Callout', keywords: 'note tip warning admonition', text: `> [!note] ${CURSOR}\n> `, block: true },
  { id: 'table', label: 'Table', keywords: 'grid columns', text: `| ${CURSOR}Column 1 | Column 2 |\n| --- | --- |\n|  |  |\n`, block: true },
  { id: 'diagram', label: 'Diagram', keywords: 'mermaid flowchart chart', text: `\`\`\`mermaid\nflowchart LR\n  A[${CURSOR}Start] --> B[Finish]\n\`\`\`\n`, block: true },
  { id: 'card', label: 'Dashboard card', keywords: 'card dashboard count list', text: `\`\`\`card\ntitle: ${CURSOR}Open items\nshow: list\nsource: ./\n\`\`\`\n`, block: true },
  { id: 'form-field', label: 'Form field', keywords: 'form question input text field', text: `{{text name=${CURSOR}}}` },
  { id: 'code', label: 'Code block', keywords: 'fence pre source', text: `\`\`\`\n${CURSOR}\n\`\`\`\n`, block: true },
  { id: 'maths', label: 'Maths', keywords: 'math formula equation katex latex', text: `$$\n${CURSOR}\n$$\n`, block: true },
  { id: 'divider', label: 'Divider', keywords: 'rule line hr separator', text: '---\n', block: true },
  { id: 'highlight', label: 'Highlight', keywords: 'mark marker', text: `==${CURSOR}==` },
  { id: 'footnote', label: 'Footnote', keywords: 'note reference', text: `[^${CURSOR}]` },
  { id: 'today', label: 'Today', keywords: 'date day', detail: () => localDay(), text: () => localDay() },
  { id: 'now', label: 'Time now', keywords: 'time clock', detail: () => localTime(), text: () => localTime() },
  { id: 'link', label: 'Link to note', keywords: 'wiki link note [[', text: `[[${CURSOR}]]`, then: 'wiki', needsHost: 'suggest' },
  { id: 'embed', label: 'Embed file', keywords: 'embed picture image file note ![[', text: `![[${CURSOR}]]`, then: 'wiki', needsHost: 'suggest' },
];

/** The / being typed before `pos`: { from, query } (from is the /'s offset) or null. */
export function openSlash(state, pos) {
  const line = state.doc.lineAt(pos);
  const before = line.text.slice(0, pos - line.from);
  const m = /(?:^|[\s(])\/([\p{L}\p{N}][\p{L}\p{N} -]{0,30})?$/u.exec(before);
  if (!m) return null;
  const query = m[1] ?? '';
  // Two spaces, or a space at the end with nothing matched, ends it (see source()).
  if (/ {2}/.test(query)) return null;
  for (let node = syntaxTree(state).resolveInner(pos, -1); node; node = node.parent) {
    if (CODE_NODES.has(node.name)) return null;
  }
  return { from: pos - query.length - 1, query };
}

/** How well `query` fits a row: 3 the label starts with it, 2 a word starts with it, 1 inside; 0 no. */
export function slashScore(query, label, keywords = '') {
  const q = query.trim().toLowerCase();
  if (!q) return 1;
  const l = label.toLowerCase();
  const squash = t => t.replace(/[\s-]+/g, '');
  if (l.startsWith(q) || squash(l).startsWith(squash(q))) return 3;
  const words = `${l} ${keywords.toLowerCase()}`;
  if (q.split(/\s+/).every(part => words.split(/[\s-]+/).some(word => word.startsWith(part)))) return 2;
  return words.includes(q) ? 1 : 0;
}

/** The text a row puts in, and where the cursor ends up in it. */
function resolveText(text) {
  const at = text.indexOf(CURSOR);
  return at < 0 ? { insert: text, cursor: text.length } : { insert: text.replace(CURSOR, ''), cursor: at };
}

function applyRow(row, onApplied) {
  return async (view, _completion, from, to) => {
    let text = typeof row.text === 'function' ? row.text() : row.text;
    if (text && typeof text.then === 'function') {
      try {
        text = await text;
      } catch {
        return;
      }
    }
    if (typeof text !== 'string') return;
    // The document may have changed while a host's text was on its way: the / must still be there.
    if (to > view.state.doc.length || view.state.sliceDoc(from, from + 1) !== '/') return;
    const line = view.state.doc.lineAt(from);
    const before = view.state.sliceDoc(line.from, from);
    let prefix = '';
    if ((row.block || row.line) && before.trim() !== '') prefix = '\n';
    if (row.block && prefix === '' && line.number > 1 && view.state.doc.line(line.number - 1).text.trim() !== '' && before === '') prefix = '\n';
    const { insert, cursor } = resolveText(text);
    let full = prefix + insert;
    let anchor = from + prefix.length + cursor;
    // A block ends its line: what followed the / goes after it.
    const after = view.state.sliceDoc(to, line.to);
    if (row.block && after.trim() !== '' && !full.endsWith('\n')) full += '\n';
    view.dispatch({
      changes: { from, to, insert: full },
      selection: { anchor },
      userEvent: 'input.complete',
      scrollIntoView: true,
    });
    if (row.then === 'wiki') queueMicrotask(() => startCompletion(view));
    onApplied?.(row);
  };
}

/**
 * The completion source. `getHost` returns { commands?(query) → rows, suggest? } or null, where a
 * host row is { label, detail?, keywords?, text (string, or a function giving a string or a
 * promise of one), block? }.
 */
export function slashCompletionSource(getHost) {
  return async context => {
    const slash = openSlash(context.state, context.pos);
    if (!slash) return null;
    const host = getHost?.() || null;
    const rows = SLASH_COMMANDS.filter(row => !row.needsHost || typeof host?.[row.needsHost] === 'function');
    let hostRows = [];
    if (typeof host?.commands === 'function') {
      try {
        const answer = await host.commands(slash.query);
        if (context.aborted) return null;
        hostRows = (Array.isArray(answer) ? answer : []).filter(row => row && typeof row.label === 'string' && row.text !== undefined).slice(0, 40);
      } catch {
        hostRows = [];
      }
    }
    const scored = [...rows, ...hostRows]
      .map((row, index) => ({ row, index, score: slashScore(slash.query, row.label, row.keywords) }))
      .filter(item => item.score > 0)
      .sort((a, b) => b.score - a.score || a.index - b.index);
    if (scored.length === 0) return null;
    return {
      from: slash.from,
      to: context.pos,
      filter: false,
      options: scored.map(({ row }, index) => ({
        label: row.label,
        detail: typeof row.detail === 'function' ? row.detail() : row.detail,
        type: 'slash',
        apply: applyRow(row),
        boost: -index,
      })),
    };
  };
}

/** True when the typed character opened a slash command: a / at line start or after a space. */
export function typedSlash(state, pos) {
  return state.sliceDoc(pos - 1, pos) === '/' && openSlash(state, pos) !== null;
}
