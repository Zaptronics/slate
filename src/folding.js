// Folding (0.35.0, Obsidian release C): in Edit and Source mode a heading folds everything up to
// the next heading of the same or a higher level, and a list item folds the lines indented under
// it. A small arrow beside the line (shown while the pointer is over the editor) folds and
// unfolds; Ctrl+Shift+[ and Ctrl+Shift+] fold and unfold where the cursor is; foldAll() and
// unfoldAll() do every one. Folds are not saved: the text is unchanged and the next open shows
// everything. Only Markdown folds: plain text and code files don't get this extension.

import { codeFolding, foldAll, foldGutter, foldKeymap, foldService, syntaxTree, unfoldAll } from '@codemirror/language';
import { EditorView, keymap } from '@codemirror/view';

const HEADING = /^ {0,3}(#{1,6})(?:[ \t]|$)/;
const LIST_ITEM = /^([ \t]*)(?:[-*+]|\d{1,9}[.)])(?:[ \t]|$)/;
const FENCE = /^ {0,3}(`{3,}|~{3,})/;

const indentOf = text => text.match(/^[ \t]*/)[0].replace(/\t/g, '    ').length;

/** Whether the line starting at `from` is inside fenced code or an HTML block (from the parse). */
function inCode(state, from) {
  for (let node = syntaxTree(state).resolveInner(from, 1); node; node = node.parent) {
    if (node.name === 'FencedCode' || node.name === 'CodeBlock' || node.name === 'HTMLBlock') return true;
  }
  return false;
}

/** The last line of `from`'s section, or of its list item's children, with trailing blank lines left out. */
function lastNonBlank(doc, from, to) {
  while (to > from && doc.line(to).text.trim() === '') to -= 1;
  return to;
}

/** What folds at the line starting at `lineStart`: { from, to } offsets, or null. */
export function markdownFoldRange(state, lineStart) {
  const doc = state.doc;
  const line = doc.lineAt(lineStart);
  const heading = HEADING.exec(line.text);
  const item = heading ? null : LIST_ITEM.exec(line.text);
  if (!heading && !item) return null;
  if (inCode(state, line.from)) return null;
  let end = line.number;
  if (heading) {
    const level = heading[1].length;
    let fence = '';
    for (let n = line.number + 1; n <= doc.lines; n++) {
      const text = doc.line(n).text;
      const f = FENCE.exec(text);
      if (f) {
        if (!fence) fence = f[1];
        else if (f[1][0] === fence[0] && f[1].length >= fence.length) fence = '';
      } else if (!fence) {
        const h = HEADING.exec(text);
        if (h && h[1].length <= level) break;
      }
      end = n;
    }
  } else {
    const indent = indentOf(line.text);
    for (let n = line.number + 1; n <= doc.lines; n++) {
      const text = doc.line(n).text;
      if (text.trim() === '') {
        end = n;
        continue;
      }
      if (indentOf(text) <= indent) break;
      end = n;
    }
  }
  end = lastNonBlank(doc, line.number, end);
  if (end <= line.number) return null;
  return { from: line.to, to: doc.line(end).to };
}

/** The extension: the fold service, the arrows, the keys, and the folded-text placeholder. */
export function markdownFolding() {
  return [
    foldService.of((state, lineStart) => markdownFoldRange(state, lineStart)),
    codeFolding({
      placeholderDOM(_view, onclick) {
        const button = document.createElement('span');
        button.className = 'cm-foldPlaceholder';
        button.textContent = '…';
        button.title = 'Folded: click to show';
        button.setAttribute('aria-label', 'Folded text: click to show');
        button.onclick = onclick;
        return button;
      },
    }),
    foldGutter({
      markerDOM(open) {
        const marker = document.createElement('span');
        marker.className = `cm-slate-fold ${open ? 'is-open' : 'is-folded'}`;
        marker.textContent = open ? '▾' : '▸';
        marker.title = open ? 'Fold' : 'Unfold';
        return marker;
      },
    }),
    keymap.of(foldKeymap),
    EditorView.theme({
      '.cm-gutters': { background: 'transparent', border: 'none', color: 'var(--text-muted, #888)' },
      '.cm-foldGutter .cm-gutterElement': { cursor: 'pointer', padding: '0 2px', lineHeight: 'inherit' },
      '.cm-slate-fold': { display: 'inline-block', width: '12px', textAlign: 'center', fontSize: '11px', opacity: '0', transition: 'opacity 120ms' },
      '&:hover .cm-slate-fold, .cm-slate-fold.is-folded, &.cm-focused .cm-activeLineGutter .cm-slate-fold': { opacity: '0.7' },
      '.cm-foldPlaceholder': {
        display: 'inline-block', margin: '0 4px', padding: '0 6px', border: '1px solid var(--border, #d0d4da)', borderRadius: '4px',
        background: 'var(--panel-muted, #f3f4f6)', color: 'var(--text-muted, #777)', cursor: 'pointer', fontSize: '0.85em',
      },
    }),
  ];
}

export { foldAll, unfoldAll };
