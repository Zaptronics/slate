// Obsidian bases and boards in notes (0.39.0, Dave 2026-12-14; whole bases and Kanban 0.41.0,
// Obsidian releases J and K). Checks src/bases.js and src/base-expr.js on their own (the YAML a
// base holds and writes, filters, formulas, sorting, grouping, summaries, the host query), then in
// Chromium: a ```base block draws its views as tabs; a click on a column head sorts and writes the
// sort into the note; a cell edit goes to the host; a Kanban card dragged to another column changes
// the note's property; ![[Books.base]] is read through the wiki host; ![[Board.canvas]] asks the
// wiki host to draw the board and to take it away again.
// Run: npm ci, then node test/bases-check.mjs (Playwright's Chromium). No server is required.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { BASE_ROWS, baseCondition, baseField, baseQuery, parseYaml, readBase, runView, cellOf, stringifyBase, summarise, EMPTY_CANVAS } from '../src/bases.js';
import { displayValue, evaluate, parseDate, rowScope } from '../src/base-expr.js';
import { boardColumns, movedValue } from '../src/base-kanban-model.js';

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

// Fields and filters (what the host can check itself).
assert.equal(baseField('file.name'), 'name');
assert.equal(baseField('note["due date"]'), null, 'a field with a space is not a card field');
assert.equal(baseField('formula.x'), null);
assert.deepEqual(baseCondition('file.inFolder("Jobs/")'), { folder: 'Jobs' });
assert.deepEqual(baseCondition('file.hasTag("a", "b")'), { where: 'tags=a|b' });
assert.deepEqual(baseCondition('price >= 3'), { where: 'price>=3' });
assert.deepEqual(baseCondition('!done'), { where: '!done' });
assert.deepEqual(baseCondition('file.ext == "md"'), {});
assert.equal(baseCondition('file.mtime > now() - "1 week"'), null);

// The base model: views read and tidied.
const base = readBase(books);
assert.equal(base.views.length, 2);
assert.deepEqual(base.views[0].order, ['file.name', 'note.author', 'note.status', 'formula.pages_left']);
assert.deepEqual(base.views[0].sort, [{ property: 'note.year', direction: 'DESC' }]);
assert.equal(base.views[1].drawAs, 'cards');
assert.equal(readBase('views:\n  - type: map\n').views[0].drawAs, 'table', 'an unknown view type draws as a table');
assert.equal(readBase('', { title: 'Everything' }).views[0].name, 'Everything');
assert.ok(readBase('- a\n- b\n').error, 'a list is not a base');

// What the host is asked: the folder, plain tests it can check, lists and up to 2000 rows.
assert.deepEqual(baseQuery(base, base.views[0], '/Vault/'), { source: '/Vault/Reading/Books/**/*.md', lists: true, limit: BASE_ROWS, where: 'tags=book' });
assert.deepEqual(baseQuery(readBase('filters: \'pages > 100\'\n'), readBase('').views[0], '/'), { source: '/**/*.md', lists: true, limit: BASE_ROWS, where: 'pages>100' });
assert.equal(baseQuery(readBase('filters: \'file.mtime > now() - "1d"\'\n'), readBase('').views[0]).times, true, 'file.mtime asks for change times');

// Rows worked out: and/or/not filters, formulas, sorting by two properties, grouping, summaries.
const rows = [
  { file: 'Vault/Reading/Books/Dune.md', values: { author: 'Herbert', status: 'reading', year: '1965', pages: '412', read: '100', shelf: 'A', tags: 'book, sf' }, lists: { tags: ['book', 'sf'] } },
  { file: 'Vault/Reading/Books/Emma.md', values: { author: 'Austen', status: 'to read', year: '1815', pages: '474', read: '0', shelf: 'B', tags: 'book' } },
  { file: 'Vault/Reading/Books/Done.md', values: { author: 'Ada', status: 'done', year: '2000', pages: '10', read: '10', shelf: 'A', tags: 'book' } },
  { file: 'Vault/Reading/Books/Notes.md', values: { status: 'to read', year: '1999' } },
  { file: 'Vault/Elsewhere/Book.md', values: { status: 'to read', tags: 'book', year: '1990' } },
];
let worked = runView(base, base.views[0], rows);
assert.deepEqual(worked.groups[0].rows.map(s => s.file.basename), ['Dune', 'Emma'], 'kept to the folder and the tag, done left out, newest year first');
assert.equal(displayValue(evaluate('formula.pages_left', worked.groups[0].rows[0], worked.context)), '312');
const grouped = readBase(`filters: file.hasTag("book")
formulas:
  left: "pages - read"
views:
  - type: table
    groupBy:
      property: note.shelf
      direction: DESC
    sort:
      - property: author
        direction: ASC
    summaries:
      note.pages: Sum
      formula.left: Average
`);
worked = runView(grouped, grouped.views[0], rows);
assert.deepEqual(worked.groups.map(g => g.label), ['B', 'A', ''], 'groups by shelf, Z to A, empty last');
assert.deepEqual(worked.groups[1].rows.map(s => s.file.basename), ['Done', 'Dune']);
assert.equal(worked.summaries['note.pages'].value, 896);
assert.equal(worked.groups[1].summaries['note.pages'].value, 422);
assert.equal(Math.round(worked.summaries['formula.left'].value), 262);
const either = readBase(`filters:
  or:
    - status == "done"
    - and:
        - year < 1900
        - author.contains("Aus")
  not:
    - file.inFolder("Elsewhere")
views:
  - type: list
`);
assert.deepEqual(runView(either, either.views[0], rows).groups[0].rows.map(s => s.file.basename), ['Done', 'Emma']);
assert.equal(runView(either, either.views[0], rows, { search: 'aus' }).shown, 1, 'the search box keeps matching rows');
// Relationships (0.42.0): file("Name"), link.asFile(), file.backlinks; a missing link is empty; a
// cycle (Acme <-> Fix pump) stays finite.
const crm = [
  { file: 'Work/Acme.md', values: { region: 'North', partner: '[[Fix pump]]' } },
  { file: 'Work/Bolt Ltd.md', values: { region: 'South' } },
  { file: 'Work/Fix pump.md', values: { client: '[[Acme]]', hours: '3' } },
  { file: 'Work/Gate.md', values: { client: '[[Acme|Acme Ltd]]', hours: '2' } },
  { file: 'Work/Fence.md', values: { client: '[[Bolt Ltd]]', hours: '5' } },
  { file: 'Work/Roof.md', values: { client: '[[Nobody]]', hours: '1' } },
];
const related = readBase(`formulas:
  region: client.asFile().properties.region
  same: file(client).properties.region
  booked: file.backlinks.map(value.properties.hours).sum()
  loop: partner.asFile().properties.client.asFile().properties.partner.asFile().basename
views:
  - type: table
`);
worked = runView(related, related.views[0], crm);
const cellsOf = id => Object.fromEntries(worked.groups[0].rows.map(s => [s.file.basename, displayValue(cellOf(id, s, worked.context).value ?? '')]));
assert.deepEqual(cellsOf('formula.region'), { Acme: '', 'Bolt Ltd': '', Fence: 'South', 'Fix pump': 'North', Gate: 'North', Roof: '' }, 'a link reaches its note; a missing link is empty');
assert.deepEqual(cellsOf('formula.same'), cellsOf('formula.region'), 'file(link) is the same note');
assert.deepEqual(cellsOf('formula.booked'), { Acme: '5', 'Bolt Ltd': '5', Fence: '0', 'Fix pump': '0', Gate: '0', Roof: '0' }, 'backlinks roll up the hours booked against a client');
assert.equal(cellsOf('formula.loop').Acme, 'Fix pump', 'a cycle of links stays finite');
assert.equal(displayValue(evaluate('file("Work/Gate").basename', worked.groups[0].rows[0], worked.context)), 'Gate', 'by path too');
assert.equal(evaluate('file("Nobody")', worked.groups[0].rows[0], worked.context), null);
assert.equal(summarise('Unique', ['a', 'b', 'a', null]), 2);
assert.equal(summarise('Empty', ['a', '', null]), 2);
assert.equal(displayValue(summarise('Earliest', [parseDate('2026-01-02'), parseDate('2025-05-05')])), '2025-05-05');
assert.equal(summarise('Checked', [true, false, true]), 2);
assert.equal(summarise('total', [1, 2, 3], { summaries: { total: 'values.sum() * 2' } }), 12, 'a summary of the base\'s own');

// Expressions on their own.
const scope = rowScope({ file: 'Jobs/fix.md', values: { due: '2026-11-10', hours: '3', done: 'false', title: 'Fix pump' } });
const ask = text => displayValue(evaluate(text, scope, { formulas: { twice: 'hours * 2' } }));
assert.equal(ask('due + "1 week"'), '2026-11-17');
assert.equal(ask('(date("2026-11-12") - due) / 86400000'), '2');
assert.equal(ask('if(!done, "open", "done")'), 'open');
assert.equal(ask('formula.twice + 1'), '7');
assert.equal(ask('[1, 2, 3].filter(value > 1).map(value * 10).join("+")'), '20+30');
assert.equal(ask('title.lower().replace("pump", "gate")'), 'fix gate');
assert.equal(ask('due.format("ddd D MMM")'), 'Tue 10 Nov');
assert.throws(() => evaluate('alert(1)', scope, {}), /not a function a lens knows/);
assert.throws(() => evaluate('hours ==', scope, {}), /missing/);

// Writing a base back: Obsidian's shape, read again the same.
const written = stringifyBase(base.yaml);
assert.match(written, /^filters:\n  and:\n    - file\.inFolder\("Reading\/Books"\)\n/);
assert.match(written, /    - status != "done"\n/);
assert.match(stringifyBase({ filters: { and: ['!done', 'a: b', 'x #y'] } }), /- '!done'\n.*- 'a: b'\n.*- 'x #y'\n/s, 'quoted where YAML needs it');
assert.deepEqual(parseYaml(written), base.yaml, 'what is written reads back the same');
assert.deepEqual(parseYaml(stringifyBase({ views: [{ type: 'kanban', name: 'Board: jobs', columns: ['To do', 'true', '12'], groupBy: { property: 'note.status' } }] })), { views: [{ type: 'kanban', name: 'Board: jobs', columns: ['To do', 'true', '12'], groupBy: { property: 'note.status' } }] });

// Kanban columns and moves.
assert.deepEqual(boardColumns(['Done', 'To do'], ['To do', 'Doing'], ['Blocked', 'Done']), ['Done', 'To do', 'Doing', 'Blocked']);
assert.equal(movedValue('To do', 'To do', 'Done'), 'Done');
assert.deepEqual(movedValue(['a', 'b'], 'a', 'c'), ['b', 'c'], 'a list swaps the one value');
assert.equal(movedValue('x', 'x', '\u0000none'), null);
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

const jobs = `filters: file.inFolder("Jobs")
formulas:
  cost: hours * rate
views:
  - type: table
    name: All jobs
    order: [file.name, note.status, note.hours, formula.cost]
    summaries:
      note.hours: Sum
  - type: kanban
    name: Board
    groupBy:
      property: note.status
    columns: [To do, Doing, Done]
`;

let browser;
try {
  browser = await chromium.launch(process.env.SLATE_CHROMIUM ? { executablePath: process.env.SLATE_CHROMIUM } : {});
  const page = await browser.newPage({ viewport: { width: 1300, height: 900 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(pathToFileURL(html).href);
  await page.evaluate(async books => {
    window.queries = [];
    window.changes = [];
    window.created = [];
    window.boards = { drawn: [], stopped: 0 };
    window.rows = [
      { file: 'Jobs/Fix pump.md', values: { name: 'Fix pump', status: 'To do', hours: '3', rate: '40' } },
      { file: 'Jobs/Paint fence.md', values: { name: 'Paint fence', status: 'Doing', hours: '5', rate: '30' } },
      { file: 'Jobs/Gate.md', values: { name: 'Gate', status: 'To do', hours: '1', rate: '50' } },
    ];
    window.editor = await window.SlateMarkdownEditor.mount(document.getElementById('host'), {
      persist: false, persistSettings: false, workspaceMode: 'preview', showReadyToast: false,
    });
    window.editor.setCardHost({
      baseRoot: () => '/',
      async query(query) {
        window.queries.push(query);
        if (query.source.startsWith('/Vault/')) return { fields: ['name'], rows: [{ file: 'Vault/Reading/Books/Dune.md', values: { name: 'Dune', tags: 'book' }, lists: { tags: ['book'] } }] };
        return { fields: ['name', 'status'], rows: JSON.parse(JSON.stringify(window.rows)) };
      },
      async properties() { return { declared: [{ name: 'status', type: 'choice', options: ['To do', 'Doing', 'Done'] }], used: [] }; },
      async setProperties(file, set, remove) { window.changes.push({ file, set, remove }); const row = window.rows.find(r => r.file === file); Object.assign(row.values, set); },
      async createNote(folder, name, properties) { window.created.push({ folder, name, properties }); return `${folder}${name}.md`; },
      // Data and the page apart (0.43.0): undefined leaves both to the editor.
      canWrite() { return window.hostData === undefined ? true : window.hostData; },
      canEditPage() { return window.hostPage === undefined ? true : window.hostPage; },
      open(file) { window.opened = file; },
    });
    window.editor.setWikiHost({
      async read(name) { return name === 'Books.base' ? books : null; },
      async canvas(element, name, options) {
        window.boards.drawn.push({ name, editable: options.editable });
        element.innerHTML = '<div class="test-board">board</div>';
        return () => { window.boards.stopped += 1; };
      },
      async drawing(element, name, options) {
        window.boards.drawn.push({ name, editable: options.editable, drawing: true });
        element.innerHTML = '<div class="test-drawing">drawing</div>';
        return () => { window.boards.stopped += 1; };
      },
    });
  }, books);
  const show = async markdown => {
    await page.evaluate(async markdown => { await window.editor.setMarkdown(markdown); }, markdown);
    await page.waitForTimeout(500);
  };
  const pane = '#previewPane .slate-base';

  // A ```base block: its views as tabs, the table with a formula and a summary.
  await show(['# Jobs', '', '```base', jobs.trimEnd(), '```', ''].join('\n'));
  const table = await page.evaluate(pane => ({
    tabs: [...document.querySelectorAll(`${pane} .slate-base-tab[role=tab]`)].map(t => t.textContent),
    heads: [...document.querySelectorAll(`${pane} thead th`)].map(t => t.textContent),
    rows: [...document.querySelectorAll(`${pane} tbody tr`)].map(r => [...r.cells].map(c => c.textContent)),
    foot: document.querySelector(`${pane} tfoot`)?.textContent,
  }), pane);
  assert.deepEqual(table.tabs, ['All jobs', 'Board']);
  assert.deepEqual(table.heads, ['Name', 'status', 'hours', 'cost']);
  assert.deepEqual(table.rows, [['Fix pump', 'To do', '3', '120'], ['Gate', 'To do', '1', '50'], ['Paint fence', 'Doing', '5', '150']]);
  assert.match(table.foot, /9/, 'the hours summed');
  const asked = await page.evaluate(() => window.queries.at(-1));
  assert.equal(asked.source, '/Jobs/**/*.md');
  assert.equal(asked.lists, true);

  // A click on a column head sorts and writes the sort into the note's block.
  await page.click(`${pane} thead th:nth-child(3) button`);
  await page.waitForTimeout(400);
  assert.match(await page.evaluate(() => window.editor.getMarkdown()), /    sort:\n      - property: note\.hours\n        direction: ASC\n/);
  assert.deepEqual(await page.evaluate(pane => [...document.querySelectorAll(`${pane} tbody tr td:first-child`)].map(c => c.textContent), pane), ['Gate', 'Fix pump', 'Paint fence'], 'sorted by hours');

  // A cell edit goes to the host.
  await page.click(`${pane} tbody tr:nth-child(1) td:nth-child(3)`);
  await page.fill(`${pane} .slate-base-editor`, '2');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  assert.deepEqual(await page.evaluate(() => window.changes.at(-1)), { file: 'Jobs/Gate.md', set: { hours: 2 }, remove: [] });

  // A status-like cell is picked from a list (0.42.2): the template's choices and Other…, not typed.
  await page.click(`${pane} tbody tr:nth-child(1) td:nth-child(2)`);
  const picker = await page.evaluate(pane => { const s = document.querySelector(`${pane} select.slate-base-editor`); return s ? [...s.options].map(o => o.textContent) : null; }, pane);
  assert.deepEqual(picker, ['—', 'To do', 'Doing', 'Done', 'Other…'], 'status picked from its choices');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  // A number cell: what is there is selected, so typing replaces it.
  await page.click(`${pane} tbody tr:nth-child(2) td:nth-child(3)`);
  await page.keyboard.type('7');
  assert.equal(await page.evaluate(() => document.activeElement.value), '7', 'the value was selected: typing replaced it');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);

  // The filter panel: a plain filter row is written as an Obsidian statement.
  await page.click(`${pane} .slate-base-tool:has-text("Filter")`);
  await page.click(`${pane} .slate-base-panel .slate-base-add:has-text("Add filter")`);
  await page.waitForTimeout(400);
  assert.match(await page.evaluate(() => window.editor.getMarkdown()), /    filters:\n      and:\n        - '!\w+\.isEmpty\(\)'\n/);
  await page.click(`${pane} .slate-base-tool:has-text("Filter")`);

  // The board: columns from the view and the template, a card dragged to Done changes its status.
  await page.click(`${pane} .slate-base-tab:has-text("Board")`);
  await page.waitForTimeout(400);
  const board = await page.evaluate(pane => [...document.querySelectorAll(`${pane} .slate-base-board-column[data-column]`)].map(c => [c.dataset.column, c.querySelectorAll('.slate-base-board-card').length]), pane);
  assert.deepEqual(board, [['To do', 2], ['Doing', 1], ['Done', 0]]);
  await page.dragAndDrop(`${pane} .slate-base-board-card[data-file="Jobs/Paint fence.md"]`, `${pane} .slate-base-board-column[data-column="Done"] .slate-base-board-cards`);
  await page.waitForTimeout(500);
  assert.deepEqual(await page.evaluate(() => window.changes.at(-1)), { file: 'Jobs/Paint fence.md', set: { status: 'Done' }, remove: [] });
  assert.equal(await page.locator(`${pane} .slate-base-board-column[data-column="Done"] .slate-base-board-card`).count(), 1, 'the card shows in Done');
  await page.click(`${pane} .slate-base-board-column[data-column="Doing"] .slate-base-board-new`);
  await page.fill(`${pane} .slate-base-board-column[data-column="Doing"] .slate-base-name`, 'Fix roof');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  assert.deepEqual(await page.evaluate(() => window.created.at(-1)), { folder: '/Jobs/', name: 'Fix roof', properties: { status: 'Doing' } }, '+ New in a column: named in place, with that column\'s value');

  // A card dropped under another in its column stays there (0.42.2), kept in the view as cardOrder.
  const todo = `${pane} .slate-base-board-column[data-column="To do"] .slate-base-board-cards`;
  const firstCard = await page.evaluate(todo => document.querySelector(`${todo} .slate-base-board-card`).dataset.file, todo);
  const box = await page.locator(todo).boundingBox();
  await page.dragAndDrop(`${todo} .slate-base-board-card[data-file="${firstCard}"]`, todo, { targetPosition: { x: box.width / 2, y: box.height - 4 } });
  await page.waitForTimeout(600);
  const order = await page.evaluate(todo => [...document.querySelectorAll(`${todo} .slate-base-board-card`)].map(c => c.dataset.file), todo);
  assert.equal(order.at(-1), firstCard, 'the card stays where it was dropped');
  assert.match(await page.evaluate(() => window.editor.getMarkdown()), /cardOrder:/, 'the order is kept in the view');

  // ![[Books.base]] is read through the wiki host and drawn; boards as before.
  await show(['# Shelf', '', '![[Books.base]]', '', '![[Board.canvas|300]]', '', '![[Sketch.excalidraw|250]]', ''].join('\n'));
  const embeds = await page.evaluate(() => ({
    tabs: [...document.querySelectorAll('#previewPane .slate-base-embed .slate-base-tab[role=tab]')].map(t => t.textContent),
    rows: document.querySelectorAll('#previewPane .slate-base-embed tbody tr').length,
    board: document.querySelector('#previewPane .slate-canvas-embed .test-board')?.textContent,
    height: document.querySelector('#previewPane .slate-canvas-embed-content')?.style.height,
    drawing: document.querySelector('#previewPane .slate-drawing-embed .test-drawing')?.textContent,
    drawingHeight: document.querySelector('#previewPane .slate-drawing-embed-content')?.style.height,
    drawn: window.boards.drawn,
  }));
  assert.deepEqual(embeds.tabs, ['To read', 'By shelf'], '![[Books.base]] drawn with its views');
  assert.equal(embeds.rows, 1);
  assert.equal(embeds.board, 'board', '![[Board.canvas]] drawn by the host');
  assert.equal(embeds.height, '300px', 'a size after | sets the board height');
  assert.equal(embeds.drawing, 'drawing', '![[Sketch.excalidraw]] drawn by the host (0.42.0)');
  assert.equal(embeds.drawingHeight, '500px', 'a size after | sets the drawing height, at least 500px (0.42.2: lower, Excalidraw takes its phone layout)');
  assert.deepEqual(embeds.drawn, [{ name: 'Board.canvas', editable: true }, { name: 'Sketch.excalidraw', editable: true, drawing: true }]);
  await show('# Other\n');
  await page.waitForTimeout(200);
  assert.equal(await page.evaluate(() => window.boards.stopped), 2, 'a board or drawing that leaves the page is taken away');

  // Edit draws the embed too (a widget), and the base block with its ✎.
  await page.evaluate(async jobs => {
    await window.editor.setMarkdown(`# Shelf\n\n![[Board.canvas]]\n\n\`\`\`base\n${jobs}\`\`\`\n\ntext\n`);
    await window.editor.setWorkspaceMode('edit');
  }, jobs);
  await page.waitForTimeout(700);
  assert.equal(await page.locator('.cm-content .slate-canvas-embed .test-board').count(), 1, 'edit: the board is drawn in the note');
  assert.equal(await page.locator('.cm-content .slate-base .slate-base-tab[role=tab]').count(), 2, 'edit: the base is drawn');
  assert.equal(await page.locator('.cm-content .slate-base .card-source-toggle').count(), 1, 'edit: the base has its ✎');
  await page.click('.cm-content .slate-base .slate-base-tab:has-text("Board")');
  await page.waitForTimeout(300);
  assert.equal(await page.locator('.cm-content .slate-base .slate-base-board').count(), 1, 'edit: a tab click shows the board, not the text');
  // A view type the host registers draws as itself.
  const hosted = await page.evaluate(async jobs => {
    window.SlateMarkdownEditor.bases.registerView('calendar', { label: 'Calendar', draw(body, ctx) { body.textContent = `calendar of ${ctx.result.shown}`; } });
    await window.editor.setWorkspaceMode('preview');
    await window.editor.setMarkdown(`\`\`\`base\n${jobs.replace(/type: table\n    name: All jobs/, 'type: calendar\n    name: Dates')}\`\`\`\n`);
    await new Promise(r => setTimeout(r, 600));
    [...document.querySelectorAll('#previewPane .slate-base-tab')].find(t => t.textContent.includes('Dates'))?.click();
    await new Promise(r => setTimeout(r, 300));
    return { text: document.querySelector('#previewPane .slate-base-body')?.textContent, types: window.SlateMarkdownEditor.bases.viewTypes().map(t => t.type) };
  }, jobs);
  assert.match(hosted.text || '', /^calendar of \d+$/, 'a host view draws as itself');
  assert.ok(hosted.types.includes('calendar'));
  // Reading (0.42.2): no cell can be changed, no note added, and a change to the view isn't saved.
  await show(['# Jobs', '', '```base', jobs.trimEnd(), '```', ''].join('\n'));
  await page.evaluate(() => { window.hostData = false; window.editor.setReadOnly(true); });
  await page.waitForTimeout(500);
  await page.click(`${pane} .slate-base-tab:has-text("All jobs")`);
  await page.waitForTimeout(400);
  const before = await page.evaluate(() => window.editor.getMarkdown());
  const reading = await page.evaluate(pane => ({
    editable: document.querySelectorAll(`${pane} .is-editable`).length,
    add: document.querySelectorAll(`${pane} .slate-base-new`).length,
    marked: document.querySelectorAll(`${pane} .slate-base-view.is-reading`).length,
  }), pane);
  assert.deepEqual(reading, { editable: 0, add: 0, marked: 1 }, 'reading: nothing to change');
  await page.click(`${pane} thead th:nth-child(2) button`);
  await page.waitForTimeout(400);
  assert.equal(await page.evaluate(() => window.editor.getMarkdown()), before, 'reading: a sort isn\'t written');
  // Changing data while reading (0.43.0): a host that lets this person change notes but not the
  // page: cells change and notes can be added, a sort still isn't written into the base.
  await page.evaluate(() => { window.hostData = true; window.hostPage = false; window.SlateMarkdownEditor.bases.repaint(document); });
  await page.waitForTimeout(400);
  const dataOnly = await page.evaluate(pane => ({
    editable: document.querySelectorAll(`${pane} .is-editable`).length > 0,
    add: document.querySelectorAll(`${pane} .slate-base-new`).length > 0,
    reading: document.querySelectorAll(`${pane} .slate-base-view.is-reading`).length,
  }), pane);
  assert.deepEqual(dataOnly, { editable: true, add: true, reading: 0 }, 'data only: cells and new notes, while reading');
  await page.click(`${pane} thead th:nth-child(3) button`);
  await page.waitForTimeout(400);
  assert.equal(await page.evaluate(() => window.editor.getMarkdown()), before, 'data only: a sort isn\'t written');
  // Editing on with a host that says no to the page (someone who changes data only): still not written.
  await page.evaluate(() => window.editor.setReadOnly(false));
  await page.waitForTimeout(400);
  await page.evaluate(() => window.editor.setWorkspaceMode('preview'));
  await page.waitForTimeout(800);
  await page.click(`${pane} thead th:nth-child(2) button`);
  await page.waitForTimeout(400);
  assert.equal(await page.evaluate(() => window.editor.getMarkdown()), before, 'data only, editing: a sort isn\'t written');
  // The host saying no to data: nothing to change, even with the note editable.
  await page.evaluate(() => { window.hostData = false; window.SlateMarkdownEditor.bases.repaint(document); });
  await page.waitForTimeout(400);
  assert.equal(await page.locator(`${pane} .is-editable`).count(), 0, 'no data: nothing to change');
  await page.evaluate(() => { window.hostData = undefined; window.hostPage = undefined; });
  await page.evaluate(() => window.editor.setReadOnly(false));
  await page.waitForTimeout(500);
  await page.evaluate(() => window.editor.setWorkspaceMode('preview'));
  await page.waitForTimeout(800);
  assert.ok(await page.locator(`${pane} .is-editable`).count() > 0, 'editing again: cells can be changed');

  assert.deepEqual(errors, [], 'no page errors');
  console.log('Bases check passed: the model (filters, formulas, sorting, grouping, summaries, writing back), tabs, table edits, filters, the Kanban board (and where cards are dropped), embeds (bases, boards, drawings), reading mode, changing data without changing the page.');
} finally {
  await browser?.close();
  rmSync(directory, { recursive: true, force: true });
}
