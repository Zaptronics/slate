// The shared Obsidian Markdown syntax (src/markdown-extras.js, 0.33.0) on its own: the rules every
// reader (Edit's parser, Preview and the HTML pipeline) takes from it. Bundled with esbuild into a
// temporary folder, then imported. Run: node test/markdown-extras-check.mjs.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const directory = mkdtempSync(join(tmpdir(), 'slate-extras-'));
try {
  const outfile = join(directory, 'extras.mjs');
  await build({
    stdin: {
      contents: "export * from './src/markdown-extras.js'; export { parser } from '@lezer/markdown';",
      resolveDir: root,
    },
    bundle: true, format: 'esm', platform: 'neutral', outfile, logLevel: 'silent',
  });
  const x = await import(pathToFileURL(outfile).href);

  // Callouts.
  assert.deepEqual(x.parseCallout('[!tip] Keep **this**'), { type: 'tip', kind: 'tip', fold: '', title: 'Keep **this**', customTitle: true });
  assert.deepEqual(x.parseCallout('[!FAQ]-'), { type: 'faq', kind: 'question', fold: 'closed', title: 'Faq', customTitle: false });
  assert.equal(x.parseCallout('[!made-up]+ ').kind, 'note');
  assert.equal(x.parseCallout('[!made-up]+ ').fold, 'open');
  for (const [type, kind] of [['summary', 'abstract'], ['tldr', 'abstract'], ['hint', 'tip'], ['check', 'success'], ['done', 'success'],
    ['help', 'question'], ['attention', 'warning'], ['fail', 'failure'], ['missing', 'failure'], ['error', 'danger'], ['cite', 'quote'],
    ['caution', 'caution'], ['important', 'important'], ['bug', 'bug'], ['example', 'example'], ['todo', 'todo'], ['info', 'info']]) {
    assert.equal(x.parseCallout(`[!${type}]`).kind, kind, type);
  }
  assert.equal(x.parseCallout('[!]'), null);
  assert.equal(x.parseCallout('[!tip]joined'), null);
  assert.equal(x.parseCallout('[link](x)'), null);
  assert.equal(x.isCalloutStart('> [!note] Title'), true);
  assert.equal(x.isCalloutStart('>[!note]'), true);
  assert.equal(x.isCalloutStart('> plain'), false);
  assert.equal(x.isCalloutStart('    > [!note]'), false, 'four spaces make code');

  // Comments.
  assert.deepEqual(x.commentAt('a %%b%% c', 2), { end: 7, text: 'b' });
  assert.equal(x.commentAt('a %%b\nc%%', 2), null, 'an inline comment stays on its line');
  assert.equal(x.opensCommentBlock('%%'), true);
  assert.equal(x.opensCommentBlock('%% starts here'), true);
  assert.equal(x.opensCommentBlock('%% closed %%'), false);
  assert.equal(x.opensCommentBlock('    %%'), false);
  assert.equal(x.commentBlockEnd(['%%', 'a', '%%', 'b'], 0), 2);
  assert.equal(x.commentBlockEnd(['%%', 'a', 'b'], 0), 2, 'an unclosed comment runs to the end');
  assert.equal(x.stripTextComments('a %%b%% c %%d'), 'a  c ');

  // Maths, by Pandoc's rules.
  assert.deepEqual(x.mathsAt('$x^2$', 0), { end: 5, tex: 'x^2', display: false });
  assert.deepEqual(x.mathsAt('$$x$$', 0), { end: 5, tex: 'x', display: true });
  assert.equal(x.mathsAt('$5 and $10', 0), null, 'money is not maths');
  assert.equal(x.mathsAt('$ x$', 0), null);
  assert.equal(x.mathsAt('$x $', 0), null);
  assert.equal(x.mathsAt('\\$x$', 1), null, 'a backslash keeps $ as text');
  assert.equal(x.mathsAt('$x$5', 0), null, 'a digit after the closing $ means money');
  assert.equal(x.mathsAt('$x\ny$', 0), null, 'inline maths stays on one line');
  assert.deepEqual(x.mathsAt('$a\\$b$', 0), { end: 6, tex: 'a\\$b', display: false });
  assert.deepEqual(x.opensMathsBlock('$$'), { closed: false });
  assert.deepEqual(x.opensMathsBlock('$$ x = 1 $$'), { closed: true });
  assert.equal(x.opensMathsBlock('$$x$$ and more'), null);
  assert.equal(x.opensMathsBlock('$$ $$'), null);
  assert.equal(x.mathsBlockEnd(['$$', 'x', '$$', 'y'], 0), 2);
  assert.equal(x.mathsBlockEnd(['$$', 'x', 'y'], 0), 2);
  assert.equal(x.mathsBlockTex('$$\nx = 1\n$$'), 'x = 1');

  // Footnotes.
  assert.deepEqual(x.footnoteRefAt('[^a-1]', 0), { end: 6, label: 'a-1' });
  assert.equal(x.footnoteRefAt('[^a b]', 0), null);
  assert.deepEqual(x.inlineFootnoteAt('^[a [b] c] d', 0), { end: 10, text: 'a [b] c' });
  assert.equal(x.inlineFootnoteAt('^[open\n]', 0), null);
  assert.deepEqual(x.footnoteDefinition('[^1]: text'), { label: '1', text: 'text', markerLength: 6 });
  assert.equal(x.footnoteDefinition(' [^1]: text'), null);
  assert.equal(x.footnoteDefinitionEnd(['[^1]: a', '    b', 'c', '', 'd'], 0), 2);
  assert.equal(x.footnoteDefinitionEnd(['[^1]: a', '- list', 'c'], 0), 0, 'a new block ends it');
  assert.equal(x.footnoteDefinitionEnd(['[^1]: a', '[^2]: b'], 0), 0);
  const document = [
    '---', 'note: "[^1] in front matter"', '---',
    'Text[^b] and[^A] and ^[inline [x]] and `[^code]` and [[Page#^b]] and $[^m]$ and %%[^c]%%.',
    '```', '[^fenced]', '```',
    '[^a]: First, which mentions[^c].',
    '[^b]: Second',
    '  carried on.',
    '[^c]: Third.',
    '[^unused]: Nobody refers to it.',
  ].join('\n');
  const scan = x.scanFootnotes(document);
  assert.deepEqual(scan.notes.map(note => [note.number, note.label, note.text, note.inline]), [
    [1, 'b', 'Second\ncarried on.', false],
    [2, 'a', 'First, which mentions[^c].', false],
    [3, '', 'inline [x]', true],
    [4, 'c', 'Third.', false],
  ]);
  assert.equal(scan.numbers.get('a'), 2, 'labels match in any case');
  assert.equal(scan.firstDefinitionLine, 7);
  assert.equal(scan.inlineAt.get(document.indexOf('^[inline')).number, 3);
  assert.equal(x.replaceLineFootnotes('a[^1] `[^1]` ^[n]', (kind, match) => `<${kind}:${match.label ?? match.text}>`), 'a<ref:1> `[^1]` <inline:n>');
  assert.equal(x.replaceLineFootnotes('a[^1]', () => null), 'a[^1]');

  // Lines Slate reads as Markdown.
  const seen = [];
  x.forEachTextLine(['---', 'a: 1', '---', 'one', '```', 'code', '```', '%%', 'hidden', '%%', '<!--', 'html', '-->', '$$', 'x', '$$', 'two'], (line, index) => seen.push([line, index]));
  assert.deepEqual(seen, [['one', 3], ['two', 16]]);

  // Tags and block IDs.
  assert.deepEqual(x.tagAt('#area/home', 0), { end: 10, tag: 'area/home' });
  assert.deepEqual(x.tagAt('(#a)', 1), { end: 3, tag: 'a' });
  assert.deepEqual(x.tagAt('#tag/', 0), { end: 4, tag: 'tag' });
  assert.deepEqual(x.tagAt('#café_2-x', 0), { end: 9, tag: 'café_2-x' });
  assert.equal(x.tagAt('#123', 0), null, 'all digits is not a tag');
  assert.equal(x.tagAt('a#b', 1), null);
  assert.equal(x.tagAt('#/x', 0), null);
  assert.equal(x.tagAt('# heading', 0), null);
  assert.deepEqual(x.blockIdOf('Some text ^abc-1'), { id: 'abc-1', start: 9, caret: 10 });
  assert.deepEqual(x.blockIdOf('^abc'), { id: 'abc', start: 0, caret: 0 });
  assert.equal(x.blockIdOf('a^abc'), null);
  assert.equal(x.blockIdOf('^ab_c'), null);

  // Wiki links and embeds.
  assert.deepEqual(x.parseWikiTarget('Note#Heading|Alias'),
    { name: 'Note', heading: 'Heading', block: '', anchor: '#Heading', alias: 'Alias', display: 'Alias', target: 'Note#Heading' });
  assert.equal(x.parseWikiTarget('Note#A#B').display, 'Note › A › B');
  assert.equal(x.parseWikiTarget('Note#A#B').anchor, '#A#B');
  assert.deepEqual([x.parseWikiTarget('#^id').name, x.parseWikiTarget('#^id').anchor, x.parseWikiTarget('#^id').display], ['', '#^id', '^id']);
  assert.equal(x.parseWikiTarget('Folder/Note').name, 'Folder/Note');
  assert.equal(x.parseWikiTarget('Note\\|alias').name, 'Note', 'a table writes the pipe as \\|');
  assert.equal(x.parseWikiTarget('Note\\|alias').display, 'alias');
  for (const [inner, kind] of [['a.png', 'image'], ['a.JPG', 'image'], ['a.svg', 'image'], ['a.mp4', 'video'], ['a.mp3', 'audio'],
    ['a.pdf', 'pdf'], ['Note', 'note'], ['Note.md', 'note'], ['data.xlsx', 'file'], ['Version 2.0', 'note'], ['a.zip', 'file'],
    ['Sketch.excalidraw', 'drawing'], ['Sketch.excalidraw.md', 'drawing'], ['Plan.Excalidraw', 'drawing']]) {
    assert.equal(x.parseEmbed(inner).kind, kind, inner);
  }
  assert.deepEqual([x.parseEmbed('a.png|300').width, x.parseEmbed('a.png|300').height], [300, 0]);
  assert.deepEqual([x.parseEmbed('a.png|300x200').width, x.parseEmbed('a.png|300x200').height], [300, 200]);
  assert.equal(x.parseEmbed('a.png|A caption').caption, 'A caption');
  assert.equal(x.standaloneEmbed('  ![[Note#Part]] ').anchor, '#Part');
  assert.equal(x.standaloneEmbed('Text ![[Note]]'), null);
  assert.equal(x.headingKey('  My   Heading '), 'my heading');
  assert.equal(x.headingSlug('Hello, World: 2!'), 'hello-world-2');

  // Edit's parser: each node where it belongs, and nothing where it doesn't.
  const parser = x.parser.configure(x.markdownExtensions);
  function nodes(text) {
    const found = [];
    parser.parse(text).iterate({ enter: node => { found.push([node.name, text.slice(node.from, node.to)]); } });
    return found;
  }
  const names = text => nodes(text).map(([name]) => name);
  const pick = (text, name) => nodes(text).filter(([found]) => found === name).map(([, slice]) => slice);
  assert.deepEqual(pick('a ==b== c ~~d~~', 'Highlight'), ['==b==']);
  assert.deepEqual(pick('a ==b== c ~~d~~', 'Strikethrough'), ['~~d~~']);
  assert.deepEqual(pick('a %%b%% c', 'TextComment'), ['%%b%%']);
  assert.deepEqual(pick('%%\na\n%%\nb', 'TextCommentBlock'), ['%%\na\n%%']);
  assert.deepEqual(pick('x $a+b$ y and $5 and $10', 'InlineMath'), ['$a+b$']);
  assert.deepEqual(pick('$$\nx\n$$\ntext', 'MathBlock'), ['$$\nx\n$$']);
  assert.deepEqual(pick('a[^1] b^[c]', 'FootnoteRef'), ['[^1]']);
  assert.deepEqual(pick('a[^1] b^[c]', 'InlineFootnote'), ['^[c]']);
  assert.deepEqual(pick('[^1]: a **b**\n  more\n\nafter', 'FootnoteDefinition'), ['[^1]: a **b**\n  more']);
  assert.deepEqual(pick('[^1]: a **b**\n  more\n\nafter', 'StrongEmphasis'), ['**b**']);
  assert.deepEqual(pick('#tag and #123 and a#b and `#c`', 'HashTag'), ['#tag']);
  assert.deepEqual(pick('text ^abc', 'BlockId'), ['^abc']);
  assert.deepEqual(pick('> [!tip] Title\n> body', 'CalloutMark'), ['[!tip]']);
  assert.equal(names('> plain [!tip] text').includes('CalloutMark'), false, 'only the first thing in a quote');
  assert.equal(names('- [^1]: item').includes('FootnoteDefinition'), false, 'definitions only at the top level');
  assert.equal(names('    $$\n    x\n    $$').includes('MathBlock'), false, 'indented code stays code');
  console.log('Markdown extras check passed.');
} finally {
  rmSync(directory, { recursive: true, force: true });
}
