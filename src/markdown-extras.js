// Obsidian Markdown (Slate 0.33.0): the syntax all of Slate's Markdown readers share, so Edit,
// Source, Preview and the HTML renderer (quotes, tables, cards, callouts) agree on what is a
// callout, a highlight, a comment, a footnote, maths, a heading or block link, an embed and a tag.
//
// Plain functions over raw text, used by Preview and the HTML renderer (slate.js), plus the Lezer
// extensions that teach the editor (Edit and Source) the same syntax. Slate keeps its own names and
// look: callouts get Slate's own colours and icons (slate.css, slate.js).

import { Strikethrough } from '@lezer/markdown';
import { Tag, tags } from '@lezer/highlight';
import { closesFence, openFence } from './fences.js';

// ---- Callouts -------------------------------------------------------------------------------

/**
 * The callout kinds Slate draws, each with the names that draw it. GitHub's five alerts (note,
 * tip, important, warning, caution) and Obsidian's callouts both work.
 */
export const CALLOUT_KINDS = Object.freeze({
  note: ['note'],
  abstract: ['abstract', 'summary', 'tldr'],
  info: ['info'],
  todo: ['todo'],
  tip: ['tip', 'hint'],
  important: ['important'],
  success: ['success', 'check', 'done'],
  question: ['question', 'help', 'faq'],
  warning: ['warning', 'attention'],
  caution: ['caution'],
  failure: ['failure', 'fail', 'missing'],
  danger: ['danger', 'error'],
  bug: ['bug'],
  example: ['example'],
  quote: ['quote', 'cite'],
});

const calloutKindOf = new Map(Object.entries(CALLOUT_KINDS).flatMap(([kind, names]) => names.map(name => [name, kind])));
const calloutHeader = /^\[!([A-Za-z][\w-]*)\]([+-]?)(?:[ \t]+(.*?))?[ \t]*$/;

/**
 * The callout that a quote's first line (its > taken off) starts, or null: `[!type]`, then `+`
 * (folds, starts open) or `-` (folds, starts closed), then an optional title. A type Slate doesn't
 * know draws as a note titled with its name, as in Obsidian.
 */
export function parseCallout(line) {
  const match = calloutHeader.exec(String(line ?? '').trim());
  if (!match) return null;
  const type = match[1].toLowerCase();
  const custom = (match[3] || '').trim();
  return {
    type,
    kind: calloutKindOf.get(type) || 'note',
    fold: match[2] === '+' ? 'open' : match[2] === '-' ? 'closed' : '',
    title: custom || type.charAt(0).toUpperCase() + type.slice(1),
    customTitle: Boolean(custom),
  };
}

/** True when a Markdown line is the first line of a callout (`> [!type]`); a callout inside a quote is found when its quote is drawn. */
export function isCalloutStart(line) {
  const match = /^ {0,3}>[ \t]?(.*)$/.exec(String(line ?? ''));
  return Boolean(match && parseCallout(match[1]));
}

// ---- Highlights and strikethrough -----------------------------------------------------------

/** Delimited formats every reader draws: [delimiter, HTML tag, toolbar format]. */
export const INLINE_FORMATS = Object.freeze([
  Object.freeze(['~~', 'del', 'strike']),
  Object.freeze(['==', 'mark', 'highlight']),
]);

// ---- Comments (%%…%%) -----------------------------------------------------------------------

/**
 * A `%%comment%%` starting at `index`, closed on the same line: { end, text } or null. Comments are
 * notes for whoever edits the file: Preview and print hide them; Edit and Source show them dimmed.
 */
export function commentAt(source, index) {
  if (source[index] !== '%' || source[index + 1] !== '%') return null;
  const close = source.indexOf('%%', index + 2);
  if (close === -1) return null;
  const lineEnd = source.indexOf('\n', index);
  if (lineEnd !== -1 && close > lineEnd) return null;
  return { end: close + 2, text: source.slice(index + 2, close) };
}

/** True when a line opens a %% comment over several lines: it starts with %% and nothing closes it on the line. */
export function opensCommentBlock(line) {
  const match = /^ {0,3}%%(.*)$/.exec(String(line ?? ''));
  return Boolean(match) && !match[1].includes('%%');
}

/** The last line of the %% comment that lines[index] opens: the next line holding %%, else the end of the document. */
export function commentBlockEnd(lines, index) {
  for (let at = index + 1; at < lines.length; at += 1) if (lines[at].includes('%%')) return at;
  return lines.length - 1;
}

/** The text without its %% comments (one-line ones, and an unclosed one to the end). */
export function stripTextComments(text) {
  return String(text ?? '').replace(/%%[\s\S]*?(?:%%|$)/g, '');
}

// ---- Maths ($…$ and $$…$$) ------------------------------------------------------------------

const MATHS_BLOCK_OPEN = /^ {0,3}\$\$(.*)$/;

function escapedAt(source, index) {
  let slashes = 0;
  for (let at = index - 1; at >= 0 && source[at] === '\\'; at -= 1) slashes += 1;
  return slashes % 2 === 1;
}

/**
 * Maths starting at `index`, by Pandoc's rules, on one line: `$…$` inline, where the opening $ has
 * no space after it and the closing $ no space before it and no digit after it (so "$5 and $10" is
 * money, not maths); `$$…$$` displayed. A backslash keeps a $ as text. { end, tex, display } or null.
 */
export function mathsAt(source, index) {
  if (source[index] !== '$' || escapedAt(source, index) || source[index - 1] === '$') return null;
  const lineEnd = source.indexOf('\n', index);
  const limit = lineEnd === -1 ? source.length : lineEnd;
  if (source[index + 1] === '$') {
    const close = source.indexOf('$$', index + 2);
    if (close === -1 || close + 2 > limit) return null;
    const tex = source.slice(index + 2, close).trim();
    return tex ? { end: close + 2, tex, display: true } : null;
  }
  const first = source[index + 1];
  if (first === undefined || /\s/.test(first)) return null;
  for (let at = index + 1; at < limit; at += 1) {
    const char = source[at];
    if (char === '\\') {
      at += 1;
      continue;
    }
    if (char !== '$') continue;
    if (/\s/.test(source[at - 1]) || /[0-9]/.test(source[at + 1] ?? '')) continue;
    if (source[at + 1] === '$') return null;
    return { end: at + 1, tex: source.slice(index + 1, at), display: false };
  }
  return null;
}

/**
 * The $$ block a line opens: { closed } (closed: `$$ … $$` on that one line), or null. A line with
 * text after its closing $$ is a paragraph with maths in it, not a block.
 */
export function opensMathsBlock(line) {
  const match = MATHS_BLOCK_OPEN.exec(String(line ?? ''));
  if (!match) return null;
  const rest = match[1];
  const close = rest.indexOf('$$');
  if (close === -1) return { closed: false };
  if (rest.slice(close + 2).trim()) return null;
  return rest.slice(0, close).trim() ? { closed: true } : null;
}

/** True when a line inside a $$ block closes it (ends with $$). */
export function closesMathsBlock(line) {
  return /\$\$[ \t]*$/.test(String(line ?? ''));
}

/** The last line of the $$ block lines[index] opens (the end of the document if nothing closes it), or -1. */
export function mathsBlockEnd(lines, index) {
  const open = opensMathsBlock(lines[index]);
  if (!open) return -1;
  if (open.closed) return index;
  for (let at = index + 1; at < lines.length; at += 1) if (closesMathsBlock(lines[at])) return at;
  return lines.length - 1;
}

/** The TeX of a $$ block's source lines, delimiters taken off. */
export function mathsBlockTex(source) {
  return String(source ?? '').trim().replace(/^\$\$/, '').replace(/\$\$\s*$/, '').trim();
}

// ---- Footnotes ------------------------------------------------------------------------------

const FOOTNOTE_REF = /^\[\^([^\]\s^]+)\]/;
const FOOTNOTE_DEFINITION = /^\[\^([^\]\s^]+)\]:[ \t]?(.*)$/;

/** A footnote label as references and definitions are matched (case doesn't matter). */
export function footnoteKey(label) {
  return String(label ?? '').trim().toLowerCase();
}

/** A footnote reference `[^label]` at `index`: { end, label } or null. */
export function footnoteRefAt(source, index) {
  if (source[index] !== '[' || source[index + 1] !== '^') return null;
  const match = FOOTNOTE_REF.exec(source.slice(index, index + 260));
  return match ? { end: index + match[0].length, label: match[1] } : null;
}

/** An inline footnote `^[text]` at `index`, on one line (brackets inside must balance): { end, text } or null. */
export function inlineFootnoteAt(source, index) {
  if (source[index] !== '^' || source[index + 1] !== '[') return null;
  let depth = 0;
  for (let at = index + 1; at < source.length; at += 1) {
    const char = source[at];
    if (char === '\\') {
      at += 1;
      continue;
    }
    if (char === '\n') return null;
    if (char === '[') depth += 1;
    else if (char === ']') {
      depth -= 1;
      if (depth === 0) {
        const text = source.slice(index + 2, at);
        return text.trim() ? { end: at + 1, text } : null;
      }
    }
  }
  return null;
}

/** A footnote definition's first line, `[^label]: text`, at the start of a line: { label, text, markerLength } or null. */
export function footnoteDefinition(line) {
  const text = String(line ?? '');
  const match = FOOTNOTE_DEFINITION.exec(text);
  return match ? { label: match[1], text: match[2], markerLength: text.length - match[2].length } : null;
}

const BLOCK_STARTS = [
  /^ {0,3}#{1,6}(?:[ \t]|$)/, // heading
  /^ {0,3}>/, // quote
  /^ {0,3}(?:[-+*]|\d{1,9}[.)])(?:[ \t]|$)/, // list item
  /^ {0,3}(?:`{3,}|~{3,})/, // fence
  /^ {0,3}(?:(?:\*[ \t]*){3,}|(?:-[ \t]*){3,}|(?:_[ \t]*){3,})$/, // rule
  /^ {0,3}<!--/, // comment
];

/** True when a line starts a block of its own (so it can't carry on the paragraph before it). */
export function startsBlock(line) {
  const text = String(line ?? '');
  return BLOCK_STARTS.some(pattern => pattern.test(text))
    || Boolean(opensMathsBlock(text)) || opensCommentBlock(text) || Boolean(footnoteDefinition(text));
}

/**
 * True when the line after part of a footnote definition carries it on: indented, or text that
 * carries on its paragraph (not a blank line and not the start of another block).
 */
export function continuesFootnote(line) {
  const text = String(line ?? '');
  if (!text.trim()) return false;
  return /^(?: {2,}|\t)/.test(text) || !startsBlock(text);
}

/** The last line of the footnote definition that starts at lines[index]. */
export function footnoteDefinitionEnd(lines, index) {
  let last = index;
  while (last + 1 < lines.length && continuesFootnote(lines[last + 1])) last += 1;
  return last;
}

/**
 * Calls visit(line, index) for each line whose text Slate reads as Markdown: not front matter,
 * fenced code, a %% or HTML comment block, or a $$ maths block. Footnote definitions are visited
 * (their text is Markdown too).
 */
export function forEachTextLine(markdown, visit) {
  const lines = Array.isArray(markdown) ? markdown : String(markdown ?? '').replace(/\r\n?/g, '\n').split('\n');
  let index = 0;
  if (lines[0]?.trimEnd() === '---') {
    const end = lines.findIndex((line, at) => at > 0 && (line.trimEnd() === '---' || line.trimEnd() === '...'));
    if (end > 0) index = end + 1;
  }
  while (index < lines.length) {
    const line = lines[index];
    const fence = openFence(line);
    if (fence) {
      index += 1;
      while (index < lines.length && !closesFence(lines[index], fence)) index += 1;
      index += 1;
      continue;
    }
    if (opensCommentBlock(line)) {
      index = commentBlockEnd(lines, index) + 1;
      continue;
    }
    if (/^\s*<!--/.test(line) && !/^\s*<!--[\s\S]*?-->/.test(line)) {
      index += 1;
      while (index < lines.length && !lines[index].includes('-->')) index += 1;
      index += 1;
      continue;
    }
    if (opensMathsBlock(line)) {
      index = mathsBlockEnd(lines, index) + 1;
      continue;
    }
    visit(line, index);
    index += 1;
  }
  return lines;
}

/**
 * Inline syntax in one line, left to right, skipping code spans, comments, maths and wiki links:
 * calls visit(kind, start, end, match) for each footnote reference ('ref', match.label) and inline
 * footnote ('inline', match.text).
 */
function scanLineFootnotes(line, visit) {
  for (let index = 0; index < line.length;) {
    const char = line[index];
    if (char === '`') {
      let run = 1;
      while (line[index + run] === '`') run += 1;
      let close = -1;
      for (let at = line.indexOf('`', index + run); at !== -1;) {
        let length = 1;
        while (line[at + length] === '`') length += 1;
        if (length === run) {
          close = at;
          break;
        }
        at = line.indexOf('`', at + length);
      }
      index = close === -1 ? index + run : close + run;
      continue;
    }
    if (char === '\\') {
      index += 2;
      continue;
    }
    if (char === '<' && line.startsWith('<!--', index)) {
      const close = line.indexOf('-->', index + 4);
      index = close === -1 ? line.length : close + 3;
      continue;
    }
    const comment = commentAt(line, index);
    if (comment) {
      index = comment.end;
      continue;
    }
    const maths = mathsAt(line, index);
    if (maths) {
      index = maths.end;
      continue;
    }
    if (char === '[' && line[index + 1] === '[') {
      const close = line.indexOf(']]', index + 2);
      index = close === -1 ? index + 2 : close + 2;
      continue;
    }
    const ref = footnoteRefAt(line, index);
    if (ref) {
      visit('ref', index, ref.end, ref);
      index = ref.end;
      continue;
    }
    const inline = inlineFootnoteAt(line, index);
    if (inline) {
      visit('inline', index, inline.end, inline);
      index = inline.end;
      continue;
    }
    index += 1;
  }
}

/**
 * The line with each footnote reference and inline footnote replaced by `replace(kind, match)`
 * ('ref' with match.label, 'inline' with match.text); null or undefined from it leaves the text as
 * it is. Code spans, comments, maths and wiki links are skipped, as scanFootnotes skips them.
 */
export function replaceLineFootnotes(line, replace) {
  let out = '';
  let last = 0;
  scanLineFootnotes(line, (kind, start, end, match) => {
    const replacement = replace(kind, match);
    if (replacement === null || replacement === undefined) return;
    out += line.slice(last, start) + replacement;
    last = end;
  });
  return out + line.slice(last);
}

/**
 * The footnotes of a document. Definitions (`[^label]: text`) say what a note says; notes are
 * numbered in the order the text first refers to them, as on GitHub and in Obsidian, and an inline
 * footnote (`^[text]`) takes the next number where it stands. A definition nobody refers to is
 * left out, and a reference with no definition stays text.
 *
 * Returns { definitions: Map(key -> {label, text, line, endLine}), notes: [{number, label, text,
 * line, inline}], numbers: Map(key -> number), inlineAt: Map(offset -> note), inlineByText:
 * Map(text -> number), firstDefinitionLine }.
 */
export function scanFootnotes(markdown) {
  const lines = String(markdown ?? '').replace(/\r\n?/g, '\n').split('\n');
  const definitions = new Map();
  const definitionLines = new Map();
  let firstDefinitionLine = -1;
  forEachTextLine(lines, (line, index) => {
    const definition = footnoteDefinition(line);
    if (!definition || definitionLines.has(index)) return;
    const endLine = footnoteDefinitionEnd(lines, index);
    for (let at = index; at <= endLine; at += 1) definitionLines.set(at, index);
    const key = footnoteKey(definition.label);
    if (definitions.has(key)) return;
    const rest = lines.slice(index + 1, endLine + 1).map(text => text.replace(/^(?: {1,4}|\t)/, ''));
    definitions.set(key, { label: definition.label, text: [definition.text, ...rest].join('\n'), line: index, endLine });
    if (firstDefinitionLine === -1) firstDefinitionLine = index;
  });

  // Offsets of each line's start, for the inline footnotes Edit draws.
  const starts = [];
  for (let index = 0, offset = 0; index < lines.length; index += 1) {
    starts.push(offset);
    offset += lines[index].length + 1;
  }

  const notes = [];
  const numbers = new Map();
  const inlineAt = new Map();
  const inlineByText = new Map();
  const refer = (kind, start, end, match, lineIndex, column) => {
    if (kind === 'ref') {
      const key = footnoteKey(match.label);
      if (numbers.has(key) || !definitions.has(key)) return;
      const definition = definitions.get(key);
      const note = { number: notes.length + 1, label: definition.label, text: definition.text, line: definition.line, inline: false };
      numbers.set(key, note.number);
      notes.push(note);
      return;
    }
    const note = { number: notes.length + 1, label: '', text: match.text, line: lineIndex, inline: true };
    notes.push(note);
    inlineAt.set(starts[lineIndex] + column + start, note);
    if (!inlineByText.has(match.text)) inlineByText.set(match.text, note.number);
  };
  // Body text first, in order; then the definitions' own text (a note may refer to another).
  forEachTextLine(lines, (line, index) => {
    if (definitionLines.has(index)) return;
    scanLineFootnotes(line, (kind, start, end, match) => refer(kind, start, end, match, index, 0));
  });
  for (let position = 0; position < notes.length; position += 1) {
    const note = notes[position];
    if (note.inline) continue;
    const definition = definitions.get(footnoteKey(note.label));
    for (let index = definition.line; index <= definition.endLine; index += 1) {
      const line = lines[index];
      const column = index === definition.line ? footnoteDefinition(line).markerLength : 0;
      scanLineFootnotes(line.slice(column), (kind, start, end, match) => refer(kind, start, end, match, index, column));
    }
  }
  return { definitions, notes, numbers, inlineAt, inlineByText, firstDefinitionLine };
}

// ---- Tags and block IDs ---------------------------------------------------------------------

const TAG_BODY = /^[\p{L}\p{N}_\-/]+/u;

/**
 * A #tag at `index`: { end, tag } or null. It starts the text or follows a space or "(", and is
 * letters, digits, _, - and /, with at least one that isn't a digit (so #1 isn't a tag).
 */
export function tagAt(source, index) {
  if (source[index] !== '#') return null;
  if (index > 0 && !/[\s(]/.test(source[index - 1])) return null;
  const match = TAG_BODY.exec(source.slice(index + 1, index + 256));
  if (!match || /^\d+$/.test(match[0]) || match[0].startsWith('/')) return null;
  const tag = match[0].replace(/\/+$/, '');
  return tag ? { end: index + 1 + tag.length, tag } : null;
}

const BLOCK_ID = /(^|[ \t])\^([A-Za-z0-9-]+)[ \t]*$/;

/** A block ID (` ^id`) ending a line: { id, start } (start: where its space or ^ begins) or null. */
export function blockIdOf(line) {
  const match = BLOCK_ID.exec(String(line ?? ''));
  return match ? { id: match[2], start: match.index, caret: match.index + match[1].length } : null;
}

// ---- Wiki links and embeds ------------------------------------------------------------------

/**
 * A wiki link's inside ([[ and ]] taken off). The note's name, the heading path or block ID after
 * #, the anchor (`#heading` or `#^id`, for revealAnchor) and the text to show: the alias after the
 * first | (written \| in a table), else "note › heading". `[[#heading]]` links into the same note.
 */
export function parseWikiTarget(inner) {
  const raw = String(inner ?? '');
  const pipe = raw.indexOf('|');
  let target = pipe === -1 ? raw : raw.slice(0, pipe);
  if (target.endsWith('\\')) target = target.slice(0, -1);
  const alias = pipe === -1 ? '' : raw.slice(pipe + 1);
  const hash = target.indexOf('#');
  const name = (hash === -1 ? target : target.slice(0, hash)).trim();
  const after = hash === -1 ? '' : target.slice(hash + 1).trim();
  let heading = '';
  let block = '';
  if (after.startsWith('^')) block = after.slice(1).trim();
  else heading = after.split('#').map(part => part.trim()).filter(Boolean).join('#');
  const anchor = block ? `#^${block}` : heading ? `#${heading}` : '';
  const shown = block ? `^${block}` : heading.split('#').join(' › ');
  const display = alias.trim() ? alias : name && shown ? `${name} › ${shown}` : name || shown || raw;
  return { name, heading, block, anchor, alias, display, target: target.trim() };
}

const IMAGE_TYPES = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'avif', 'ico']);
const VIDEO_TYPES = new Set(['mp4', 'webm', 'ogv', 'mov', 'm4v', 'mkv']);
const AUDIO_TYPES = new Set(['mp3', 'wav', 'ogg', 'oga', 'm4a', 'flac', 'aac', 'opus', '3gp']);

/**
 * An embed's inside (![[ and ]] taken off): the link as parseWikiTarget reads it, the kind of file
 * its name ends with (image, video, audio, pdf, canvas, base, drawing, note or file), and a size (|300 or |300x200).
 */
export function parseEmbed(inner) {
  const link = parseWikiTarget(inner);
  const extension = /\.([A-Za-z0-9]{1,8})$/.exec(link.name)?.[1]?.toLowerCase() || '';
  let kind = 'note';
  // Excalidraw drawings (0.42.0): Excalidraw's .excalidraw and Obsidian's .excalidraw.md (a link
  // may leave the .md off, as Obsidian writes it), drawn in the note by the host.
  if (/\.excalidraw(\.md)?$/i.test(link.name)) kind = 'drawing';
  else if (IMAGE_TYPES.has(extension)) kind = 'image';
  else if (VIDEO_TYPES.has(extension)) kind = 'video';
  else if (AUDIO_TYPES.has(extension)) kind = 'audio';
  else if (extension === 'pdf') kind = 'pdf';
  // Obsidian's own files (0.39.0): a board and a base, drawn in the note by the host and by Slate.
  else if (extension === 'canvas') kind = 'canvas';
  else if (extension === 'base') kind = 'base';
  else if (extension && extension !== 'md' && /[a-z]/.test(extension) && extension.length <= 5) kind = 'file';
  const size = /^\s*(\d{1,5})(?:\s*x\s*(\d{1,5}))?\s*$/.exec(link.alias);
  return {
    ...link,
    kind,
    extension,
    width: size ? Number(size[1]) : 0,
    height: size?.[2] ? Number(size[2]) : 0,
    caption: size ? '' : link.alias.trim(),
  };
}

/** The embed a whole line is (`![[…]]` and nothing else), or null. */
export function standaloneEmbed(line) {
  const match = /^[ \t]*!\[\[([^\]\n]+)\]\][ \t]*$/.exec(String(line ?? ''));
  return match ? parseEmbed(match[1]) : null;
}

/** A heading's text as links name it: lower case, spaces squeezed, so "My  Heading" is "my heading". */
export function headingKey(text) {
  return String(text ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
}

/** A heading's slug as GitHub writes it: lower case, punctuation dropped, spaces as hyphens. */
export function headingSlug(text) {
  return String(text ?? '').trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-');
}

// ---- The editor's parser (Lezer) ------------------------------------------------------------

/** Highlighting tags for the syntax above (styled by EXTRA_HIGHLIGHTS). */
export const markdownTags = Object.freeze({
  highlight: Tag.define(),
  maths: Tag.define(),
  footnote: Tag.define(),
  hashtag: Tag.define(),
  blockId: Tag.define(),
  callout: Tag.define(),
});

const PUNCTUATION = /[\p{S}\p{P}]/u;

/** A delimiter run of two characters (like GFM's ~~), for ==highlights==. */
function pairDelimiter(code, delimiter) {
  return (cx, next, pos) => {
    if (next !== code || cx.char(pos + 1) !== code || cx.char(pos + 2) === code || cx.char(pos - 1) === code) return -1;
    const before = cx.slice(pos - 1, pos);
    const after = cx.slice(pos + 2, pos + 3);
    const spaceBefore = /\s|^$/.test(before);
    const spaceAfter = /\s|^$/.test(after);
    const punctBefore = PUNCTUATION.test(before);
    const punctAfter = PUNCTUATION.test(after);
    return cx.addDelimiter(
      delimiter,
      pos,
      pos + 2,
      !spaceAfter && (!punctAfter || spaceBefore || punctBefore),
      !spaceBefore && (!punctBefore || spaceAfter || punctAfter),
    );
  };
}

/** The text of the line around `pos` inside an inline section, with pos's index in it. */
function lineAround(cx, pos) {
  let from = pos;
  while (from > cx.offset && cx.char(from - 1) !== 10) from -= 1;
  let to = pos;
  while (to < cx.end && cx.char(to) !== 10) to += 1;
  return { text: cx.slice(from, to), from, index: pos - from };
}

const HighlightDelimiter = { resolve: 'Highlight', mark: 'HighlightMark' };

function indentOk(line) {
  return line.indent - line.baseIndent < 4;
}

/** Parses a block from its first line to the line that `closes` (inclusive), or the end of its container. */
function parseRunBlock(cx, line, node, mark, markLength, closes) {
  const from = cx.lineStart + line.pos;
  const marks = [cx.elt(mark, from, from + markLength)];
  let to = cx.lineStart + line.text.length;
  while (cx.nextLine()) {
    if (line.depth < cx.depth) break;
    for (const marker of line.markers) marks.push(marker);
    to = cx.lineStart + line.text.length;
    const at = closes(line.text.slice(line.pos));
    if (at >= 0) {
      marks.push(cx.elt(mark, cx.lineStart + line.pos + at, cx.lineStart + line.pos + at + markLength));
      cx.nextLine();
      break;
    }
  }
  cx.addElement(cx.elt(node, from, to, marks));
  return true;
}

const footnoteLine = line => FOOTNOTE_DEFINITION.test(line.text.slice(line.pos));

/**
 * Lezer extensions for Edit and Source: strikethrough (GFM), ==highlights==, %%comments%%, maths,
 * footnotes, #tags, block IDs and the [!type] that starts a callout.
 */
export const markdownExtensions = [Strikethrough, {
  defineNodes: [
    { name: 'Highlight', style: { 'Highlight/...': markdownTags.highlight } },
    { name: 'HighlightMark', style: tags.processingInstruction },
    { name: 'TextComment', style: tags.comment },
    { name: 'TextCommentBlock', block: true, style: tags.comment },
    { name: 'TextCommentMark', style: tags.comment },
    { name: 'InlineMath', style: markdownTags.maths },
    { name: 'MathBlock', block: true, style: markdownTags.maths },
    { name: 'MathMark', style: tags.processingInstruction },
    { name: 'FootnoteRef', style: markdownTags.footnote },
    { name: 'InlineFootnote' },
    { name: 'InlineFootnoteMark', style: markdownTags.footnote },
    { name: 'FootnoteDefinition', block: true },
    { name: 'FootnoteLabel', style: markdownTags.footnote },
    { name: 'HashTag', style: markdownTags.hashtag },
    { name: 'BlockId', style: markdownTags.blockId },
    { name: 'CalloutMark', style: markdownTags.callout },
  ],
  parseInline: [
    {
      name: 'Highlight',
      parse: pairDelimiter(61 /* = */, HighlightDelimiter),
      after: 'Emphasis',
    },
    {
      name: 'TextComment',
      parse(cx, next, pos) {
        if (next !== 37 /* % */ || cx.char(pos + 1) !== 37) return -1;
        const { text, index } = lineAround(cx, pos);
        const comment = commentAt(text, index);
        if (!comment) return -1;
        const end = pos + comment.end - index;
        return cx.addElement(cx.elt('TextComment', pos, end, [
          cx.elt('TextCommentMark', pos, pos + 2),
          cx.elt('TextCommentMark', end - 2, end),
        ]));
      },
      before: 'Emphasis',
    },
    {
      name: 'InlineMath',
      parse(cx, next, pos) {
        if (next !== 36 /* $ */) return -1;
        const { text, index } = lineAround(cx, pos);
        const maths = mathsAt(text, index);
        if (!maths) return -1;
        const end = pos + maths.end - index;
        const markLength = maths.display ? 2 : 1;
        return cx.addElement(cx.elt('InlineMath', pos, end, [
          cx.elt('MathMark', pos, pos + markLength),
          cx.elt('MathMark', end - markLength, end),
        ]));
      },
      before: 'Emphasis',
    },
    {
      name: 'CalloutMark',
      parse(cx, next, pos) {
        if (next !== 91 /* [ */ || cx.char(pos + 1) !== 33 /* ! */ || pos !== cx.offset) return -1;
        const match = /^\[![A-Za-z][\w-]*\][+-]?/.exec(cx.slice(pos, Math.min(cx.end, pos + 80)));
        return match ? cx.addElement(cx.elt('CalloutMark', pos, pos + match[0].length)) : -1;
      },
      before: 'Link',
    },
    {
      name: 'FootnoteRef',
      parse(cx, next, pos) {
        if (next !== 91 /* [ */ || cx.char(pos + 1) !== 94 /* ^ */) return -1;
        const ref = footnoteRefAt(cx.slice(pos, Math.min(cx.end, pos + 260)), 0);
        return ref ? cx.addElement(cx.elt('FootnoteRef', pos, pos + ref.end)) : -1;
      },
      before: 'Link',
    },
    {
      name: 'InlineFootnote',
      parse(cx, next, pos) {
        if (next !== 94 /* ^ */ || cx.char(pos + 1) !== 91 /* [ */) return -1;
        const { text, index } = lineAround(cx, pos);
        const note = inlineFootnoteAt(text, index);
        if (!note) return -1;
        const end = pos + note.end - index;
        return cx.addElement(cx.elt('InlineFootnote', pos, end, [
          cx.elt('InlineFootnoteMark', pos, pos + 2),
          ...cx.parser.parseInline(cx.slice(pos + 2, end - 1), pos + 2),
          cx.elt('InlineFootnoteMark', end - 1, end),
        ]));
      },
      before: 'Link',
    },
    {
      name: 'BlockId',
      parse(cx, next, pos) {
        if (next !== 94 /* ^ */ || cx.char(pos + 1) === 91) return -1;
        const before = pos > cx.offset ? cx.char(pos - 1) : 10;
        if (before !== 32 && before !== 9 && before !== 10) return -1;
        const { text, index } = lineAround(cx, pos);
        const id = blockIdOf(text);
        if (!id || id.caret !== index) return -1;
        return cx.addElement(cx.elt('BlockId', pos, pos + 1 + id.id.length));
      },
      before: 'Link',
    },
    {
      name: 'HashTag',
      parse(cx, next, pos) {
        if (next !== 35 /* # */) return -1;
        const { text, index } = lineAround(cx, pos);
        const tag = tagAt(text, index);
        return tag ? cx.addElement(cx.elt('HashTag', pos, pos + tag.end - index)) : -1;
      },
      before: 'Emphasis',
    },
  ],
  parseBlock: [
    {
      name: 'MathBlock',
      parse(cx, line) {
        if (line.next !== 36 || !indentOk(line)) return false;
        const text = line.text.slice(line.pos);
        const open = opensMathsBlock(text);
        if (!open) return false;
        if (open.closed) {
          const from = cx.lineStart + line.pos;
          const to = cx.lineStart + line.text.trimEnd().length;
          cx.nextLine();
          cx.addElement(cx.elt('MathBlock', from, to, [cx.elt('MathMark', from, from + 2), cx.elt('MathMark', to - 2, to)]));
          return true;
        }
        return parseRunBlock(cx, line, 'MathBlock', 'MathMark', 2, rest => {
          if (!closesMathsBlock(rest)) return -1;
          return rest.trimEnd().length - 2;
        });
      },
      endLeaf: (cx, line) => line.next === 36 && indentOk(line) && Boolean(opensMathsBlock(line.text.slice(line.pos))),
      before: 'LinkReference',
    },
    {
      name: 'TextCommentBlock',
      parse(cx, line) {
        if (line.next !== 37 || !indentOk(line) || !opensCommentBlock(line.text.slice(line.pos))) return false;
        return parseRunBlock(cx, line, 'TextCommentBlock', 'TextCommentMark', 2, rest => rest.indexOf('%%'));
      },
      endLeaf: (cx, line) => line.next === 37 && indentOk(line) && opensCommentBlock(line.text.slice(line.pos)),
      before: 'LinkReference',
    },
    {
      name: 'FootnoteDefinition',
      parse(cx, line) {
        if (line.next !== 91 || line.pos !== 0 || cx.parentType().name !== 'Document' || !footnoteLine(line)) return false;
        const definition = footnoteDefinition(line.text);
        const from = cx.lineStart;
        const contentFrom = from + definition.markerLength;
        let to = from + line.text.length;
        // Top level only, so the lines follow one another with nothing between them.
        let content = definition.text;
        while (cx.nextLine()) {
          if (line.depth < cx.depth || !continuesFootnote(line.text)) break;
          content += `\n${line.text}`;
          to = cx.lineStart + line.text.length;
        }
        const children = [cx.elt('FootnoteLabel', from, from + definition.markerLength)];
        if (to > contentFrom) children.push(...cx.parser.parseInline(content, contentFrom));
        cx.addElement(cx.elt('FootnoteDefinition', from, to, children));
        return true;
      },
      endLeaf: (cx, line) => line.next === 91 && line.pos === 0 && footnoteLine(line),
      before: 'LinkReference',
    },
  ],
}];

/** Which inline nodes have marks Edit hides when the cursor is away: node -> mark node. */
export const INLINE_NODES = Object.freeze({ Strikethrough: 'StrikethroughMark', Highlight: 'HighlightMark' });

/** Highlighting for the syntax above, for both Edit's and Source's styles. */
export const EXTRA_HIGHLIGHTS = [
  { tag: tags.strikethrough, textDecoration: 'line-through' },
  { tag: markdownTags.highlight, backgroundColor: 'var(--slate-highlight)', borderRadius: '2px' },
  { tag: tags.comment, color: 'var(--text-muted)' },
  { tag: markdownTags.maths, fontFamily: 'var(--font-editor)', fontSize: '.92em' },
  { tag: markdownTags.footnote, color: 'var(--accent-strong)' },
  { tag: markdownTags.hashtag, color: 'var(--accent-strong)' },
  { tag: markdownTags.blockId, color: 'var(--text-muted)', fontSize: '.88em' },
  { tag: markdownTags.callout, color: 'var(--accent-strong)', fontWeight: '650' },
];
