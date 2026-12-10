// [[ suggestions (0.34.0, Obsidian release B, small bug 42): typing [[ or ![[ in Source or Edit
// mode asks the host (wikiHost.suggest) for notes and files, as you type, and puts the chosen
// name in with the closing ]]. The host decides what to offer (the Collumii website asks the
// server's finder: names, then aliases, then notes whose text holds what was typed). Without a
// suggest hook nothing pops up. The last row writes what was typed as it is, so a note that
// doesn't exist yet can be linked (opening the link creates it).

import { autocompletion, startCompletion } from '@codemirror/autocomplete';
import { syntaxTree } from '@codemirror/language';
import { EditorView } from '@codemirror/view';

const CODE_NODES = new Set(['FencedCode', 'CodeBlock', 'InlineCode', 'CodeText', 'HTMLBlock', 'Comment', 'TextComment', 'TextCommentBlock']);

/** The [[ being typed before `pos`: { from, typed, embed, closes } or null. */
export function openWikiLink(state, pos) {
  const line = state.doc.lineAt(pos);
  const before = line.text.slice(0, pos - line.from);
  const open = before.lastIndexOf('[[');
  if (open === -1) return null;
  const typed = before.slice(open + 2);
  // Past the name (an alias, a heading or block, or a closed link), or a very long run: not ours.
  if (/[\]|#]/.test(typed) || typed.length > 200) return null;
  for (let node = syntaxTree(state).resolveInner(pos, -1); node; node = node.parent) {
    if (CODE_NODES.has(node.name)) return null;
  }
  const after = line.text.slice(pos - line.from);
  return { from: line.from + open + 2, typed, embed: before[open - 1] === '!', closes: after.startsWith(']]') };
}

function applyName(name, link) {
  return (view, _completion, from, to) => {
    const insert = link.closes ? name : `${name}]]`;
    view.dispatch({
      changes: { from, to, insert },
      selection: { anchor: from + name.length + 2 },
      userEvent: 'input.complete',
      scrollIntoView: true,
    });
  };
}

/**
 * The completion source. `getSuggest` returns the host's suggest (query, { embed }) → rows of
 * { name, label?, detail?, kind? } (or a promise of them), or null when there is none.
 */
export function wikiCompletionSource(getSuggest) {
  return async context => {
    const suggest = getSuggest();
    if (!suggest) return null;
    const link = openWikiLink(context.state, context.pos);
    if (!link) return null;
    let rows;
    try {
      rows = await suggest(link.typed, { embed: link.embed });
    } catch {
      return null;
    }
    if (context.aborted) return null;
    const options = [];
    const seen = new Set();
    for (const row of Array.isArray(rows) ? rows.slice(0, 60) : []) {
      const name = String(row?.name ?? '').trim();
      if (!name || seen.has(`${name}\u0000${row.detail ?? ''}`)) continue;
      seen.add(`${name}\u0000${row.detail ?? ''}`);
      options.push({
        label: String(row.label ?? name),
        detail: row.detail ? String(row.detail) : undefined,
        type: row.kind === 'text' ? 'text' : row.kind === 'alias' ? 'alias' : 'note',
        apply: applyName(name, link),
        boost: -options.length,
      });
    }
    const typed = link.typed.trim();
    if (typed && !options.some(option => option.label.toLowerCase() === typed.toLowerCase())) {
      options.push({ label: typed, detail: link.embed ? 'as typed' : 'new note', type: 'create', apply: applyName(typed, link), boost: -999 });
    }
    if (options.length === 0) return null;
    return { from: link.from, to: context.pos, options, filter: false };
  };
}

/**
 * The editor extension: one completion list fed by `sources` ([[ suggestions and, from 0.35.0,
 * slash commands), opened as soon as [[ is typed or `opens(state, pos)` says so.
 */
export function editorCompletions(sources, opens = () => false) {
  return [
    autocompletion({
      override: sources,
      activateOnTyping: true,
      icons: false,
      closeOnBlur: true,
      maxRenderedOptions: 60,
      // The list is asked for again on every key, so it "appears" again each time: wait no extra
      // time before Enter may choose (the default 75 ms let a quick Enter start a new line).
      interactionDelay: 0,
    }),
    EditorView.updateListener.of(update => {
      if (!update.docChanged) return;
      if (!update.transactions.some(tr => tr.isUserEvent('input.type'))) return;
      const pos = update.state.selection.main.head;
      if (update.state.sliceDoc(Math.max(0, pos - 2), pos) === '[[' || opens(update.state, pos)) {
        // After the host's own reaction to the keystroke (Slate keeps a blank last line, a change
        // at the cursor that would close a list started any sooner).
        setTimeout(() => startCompletion(update.view), 0);
      }
    }),
    completionTheme,
  ];
}

/** [[ suggestions alone (0.34.0). */
export function wikiSuggestions(getSuggest) {
  return editorCompletions([wikiCompletionSource(getSuggest)]);
}

const completionTheme = EditorView.theme({
  '.cm-tooltip.cm-tooltip-autocomplete': {
    background: 'var(--panel, #fff)',
    color: 'var(--text, #222)',
    border: '1px solid var(--border, #d0d4da)',
    borderRadius: '6px',
    boxShadow: 'var(--shadow, 0 8px 24px rgb(0 0 0 / .18))',
    fontFamily: 'var(--font-ui, Inter, "Segoe UI", system-ui, sans-serif)',
    fontSize: '13px',
  },
  '.cm-tooltip.cm-tooltip-autocomplete > ul': { maxHeight: '18em', maxWidth: 'min(560px, 90vw)' },
  '.cm-tooltip.cm-tooltip-autocomplete > ul > li': { padding: '3px 10px', lineHeight: '1.5' },
  '.cm-tooltip.cm-tooltip-autocomplete > ul > li[aria-selected]': { background: 'var(--accent-soft, #e6eefc)', color: 'inherit' },
  '.cm-completionDetail': { marginLeft: '10px', color: 'var(--text-muted, #777)', fontStyle: 'normal', fontSize: '12px' },
  '.cm-completionLabel': { whiteSpace: 'nowrap' },
});
