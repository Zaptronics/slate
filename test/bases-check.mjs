// Obsidian bases and boards in notes (0.39.0, Dave 2026-12-14). Checks src/bases.js on its own (the
// YAML a base holds, its views as grid cards, what only Obsidian shows), then in Chromium: a ```base
// block draws one grid card per view; ![[Books.base]] is read through the wiki host and drawn as
// cards; ![[Board.canvas]] asks the wiki host to draw the board and to take it away again.
// Run: npm ci, then node test/bases-check.mjs (Playwright's Chromium). No server is required.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { baseCards, baseCondition, baseField, parseYaml, EMPTY_CANVAS } from '../src/bases.js';

const books = `filters:
  and:
    - file.inFolder("Reading/Books")
    - file.hasTag("book")
    - 'status != "done"'
formulas:
  pages_left: "pages - read"
properties:
  note.author:
    displayName: Author
views:
  - type: table
    name: To read # the list
    order:
      - file.name
      - note.author
      - status
      - formula.pages_left
    sort:
      - property: note.year
        direction: DESC
    limit: 20
  - type: cards
    name: By shelf
    filters:
      or:
        - shelf == "A"
        - shelf == "B"
    order: [file.name, shelf]
`;

// The YAML reader.
const y = parseYaml(books);
assert.equal(y.filters.and.length, 3);
assert.equal(y.filters.and[2], 'status != "done"');
assert.equal(y.views[0].name, 'To read');
assert.deepEqual(y.views[0].order, ['file.name', 'note.author', 'status', 'formula.pages_left']);
assert.deepEqual(y.views[0].sort, [{ property: 'note.year', direction: 'DESC' }]);
assert.equal(y.views[0].limit, 20);
assert.deepEqual(y.views[1].order, ['file.name', 'shelf']);
assert.deepEqual(parseYaml('a: "x: y" # no\nb: [1, \'two\']\nc:\n- d\n- e\n'), { a: 'x: y', b: [1, 'two'], c: ['d', 'e'] });

// Fields and filters.
assert.equal(baseField('file.name'), 'name');
assert.equal(baseField('note["due date"]'), null, 'a field with a space is not a card field');
assert.equal(baseField('formula.x'), null);
assert.deepEqual(baseCondition('file.inFolder("Jobs/")'), { folder: 'Jobs' });
assert.deepEqual(baseCondition('file.hasTag("a", "b")'), { where: 'tags=a|b' });
assert.deepEqual(baseCondition('price >= 3'), { where: 'price>=3' });
assert.deepEqual(baseCondition('!done'), { where: '!done' });
assert.deepEqual(baseCondition('file.ext == "md"'), {});
assert.equal(baseCondition('file.mtime > now() - "1 week"'), null);

// The views as cards.
const got = baseCards(books, { root: '/Vault/' });
assert.equal(got.cards.length, 2);
assert.deepEqual(got.cards[0].lines, [
  'title: To read', 'size: full', 'show: grid', 'source: /Vault/Reading/Books/**/*.md',
  'columns: name, author, status', 'where: tags=book; status!=done', 'sort: -year', 'limit: 20', 'search: name', 'edit: yes',
]);
assert.ok(got.cards[1].lines.includes('where: tags=book; status!=done; shelf=A|B'), got.cards[1].lines.join('\n'));
assert.deepEqual(got.skipped, ['formulas', 'the column formula.pages_left']);
const bare = baseCards('', { title: 'Everything' });
assert.deepEqual(bare.cards[0].lines.slice(0, 5), ['title: Everything', 'size: full', 'show: grid', 'source: /**/*.md', 'columns: name']);
assert.deepEqual(JSON.parse(EMPTY_CANVAS), { nodes: [], edges: [] });

// In the browser.
const root = dirname(dirname(fileURLToPath(import.meta.url)));
const directory = mkdtempSync(join(tmpdir(), 'slate-bases-'));
const bundle = join(directory, 'slate.js');
await build({ entryPoints: [join(root, 'src/slate.js')], bundle: true, format: 'iife', target: 'es2020', outfile: bundle, logLevel: 'error' });
const html = join(directory, 'page.html');
writeFileSync(html, `<!doctype html><meta charset="utf-8">
<link rel="stylesheet" href="${pathToFileURL(join(root, 'slate.css')).href}">
<div id="host" style="height:900px"></div>
<script src="${pathToFileURL(bundle).href}"></script>`);

let browser;
try {
  browser = await chromium.launch(process.env.SLATE_CHROMIUM ? { executablePath: process.env.SLATE_CHROMIUM } : {});
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(pathToFileURL(html).href);
  await page.evaluate(async books => {
    window.queries = [];
    window.boards = { drawn: [], stopped: 0 };
    window.editor = await window.SlateMarkdownEditor.mount(document.getElementById('host'), {
      persist: false, persistSettings: false, workspaceMode: 'preview', showReadyToast: false,
    });
    window.editor.setCardHost({
      baseRoot: () => '/Vault/',
      async query(query) { window.queries.push(query); return { columns: ['name'], rows: [{ name: 'Dune', file: 'Vault/Reading/Books/Dune.md' }] }; },
    });
    window.editor.setWikiHost({
      async read(name) { return name === 'Books.base' ? books : null; },
      async canvas(element, name, options) {
        window.boards.drawn.push({ name, editable: options.editable });
        element.innerHTML = '<div class="test-board">board</div>';
        return () => { window.boards.stopped += 1; };
      },
    });
  }, books);
  const show = async markdown => {
    await page.evaluate(async markdown => { await window.editor.setMarkdown(markdown); }, markdown);
    await page.waitForTimeout(500);
  };

  await show(['# Reading', '', '```base', books.trimEnd(), '```', ''].join('\n'));
  const block = await page.evaluate(() => ({
    cards: [...document.querySelectorAll('#previewPane .slate-base .slate-card')].map(c => c.dataset.cardSource.split('\n').find(l => l.startsWith('source:'))),
    titles: [...document.querySelectorAll('#previewPane .slate-base .slate-card-title')].map(t => t.textContent),
    note: document.querySelector('#previewPane .slate-base-note')?.textContent,
  }));
  assert.deepEqual(block.cards, ['source: /Vault/Reading/Books/**/*.md', 'source: /Vault/Reading/Books/**/*.md'], 'a ```base block: one grid card per view');
  assert.deepEqual(block.titles, ['To read', 'By shelf']);
  assert.match(block.note || '', /Shown in Obsidian only: formulas/);
  assert.ok((await page.evaluate(() => window.queries.length)) >= 1, 'the cards asked the host for rows');

  await show(['# Shelf', '', '![[Books.base]]', '', '![[Board.canvas|300]]', ''].join('\n'));
  const embeds = await page.evaluate(() => ({
    base: document.querySelectorAll('#previewPane .slate-base-embed .slate-card').length,
    board: document.querySelector('#previewPane .slate-canvas-embed .test-board')?.textContent,
    height: document.querySelector('#previewPane .slate-canvas-embed-content')?.style.height,
    drawn: window.boards.drawn,
  }));
  assert.equal(embeds.base, 2, '![[Books.base]] drawn as its cards');
  assert.equal(embeds.board, 'board', '![[Board.canvas]] drawn by the host');
  assert.equal(embeds.height, '300px', 'a size after | sets the board height');
  assert.deepEqual(embeds.drawn, [{ name: 'Board.canvas', editable: true }]);
  await show('# Other\n');
  await page.waitForTimeout(200);
  assert.equal(await page.evaluate(() => window.boards.stopped), 1, 'a board that leaves the page is taken away');

  // Edit draws the embed too (a widget), and the base block.
  await page.evaluate(async () => {
    await window.editor.setMarkdown('# Shelf\n\n![[Board.canvas]]\n\ntext\n');
    await window.editor.setWorkspaceMode('edit');
  });
  await page.waitForTimeout(500);
  assert.equal(await page.locator('.cm-content .slate-canvas-embed .test-board').count(), 1, 'edit: the board is drawn in the note');
  assert.deepEqual(errors, [], 'no page errors');
  console.log('Bases check passed: base YAML read, views as grid cards, ```base blocks, ![[x.base]] and ![[x.canvas]] embeds.');
} finally {
  await browser?.close();
  rmSync(directory, { recursive: true, force: true });
}
