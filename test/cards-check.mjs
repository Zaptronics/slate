// Dashboard cards (0.24.0). Serves this folder over HTTP, mounts the built slate.js with a
// pretend card host, and checks Preview and Edit: counts, lists, tables (sorting), pie/bar/line
// charts from charts/, Markdown cards, show-if, a notice to acknowledge, a form to send, refused
// answers, cards that can't be read, and the grid. Run: npm run build, then node test/cards-check.mjs.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { conditionsHold, cardContext, gridPage, gridValues, parseCard, parseConditions, sqlCardResult } from '../src/cards.js';

// Parsing first.
assert.equal(parseCard(['show: pie', 'source: jobs/']).error, 'A pie chart needs group: the field to split by.');
assert.match(parseCard(['shape: round']).error, /not a card key/);
assert.match(parseCard(['show: count', 'source: a/', 'source: b/']).error, /twice/);
assert.equal(parseCard(['title: Hi', '---', 'Body *text*']).show, 'markdown');
assert.equal(parseCard(['show: line', 'source: s.csv', 'group: month']).query.sort, 'group');
assert.deepEqual(parseCard(['show: bar', 'sql: SELECT type, sum(hours) FROM jobs GROUP BY 1']).query, { sql: 'SELECT type, sum(hours) FROM jobs GROUP BY 1' });
assert.match(parseCard(['show: bar', 'sql: SELECT 1', 'source: jobs/']).error, /not both/);
assert.match(parseCard(['show: bar', 'sql: SELECT 1', 'group: type']).error, /put it in the SELECT/);
assert.match(parseCard(['show: markdown', 'sql: SELECT 1']).error, /sql is for/);
assert.match(parseCard(['show: table', 'sql:']).error, /missing/);
{
  const rows = [{ values: { t: 'A', n: '2' } }, { values: { t: 'B', n: '3.5' } }];
  assert.deepEqual(sqlCardResult({ show: 'pie' }, { fields: ['t', 'n'], rows }).groups.map(g => [g.group, g.value]), [['A', 2], ['B', 3.5]]);
  assert.equal(sqlCardResult({ show: 'count' }, { fields: ['n'], rows: [{ values: { n: '42' } }] }).value, 42);
  assert.equal(sqlCardResult({ show: 'count' }, { fields: ['t', 'n'], rows }).value, 2);
  assert.throws(() => sqlCardResult({ show: 'bar' }, { fields: ['t'], rows }), /two columns/);
  assert.equal(sqlCardResult({ show: 'table' }, { fields: ['t', 'n'], rows }).groups.length, 0);
}
// Grids (0.30.0).
assert.deepEqual(parseCard(['show: grid', 'sql: SELECT * FROM visits', 'page-size: 10', 'search: day, place', 'filters: place']).grid, { pageSize: 10, search: ['day', 'place'], filters: ['place'], edit: false });
assert.equal(parseCard(['show: grid', 'source: jobs/']).query.limit, 500);
assert.equal(parseCard(['show: grid', 'source: jobs/']).grid.pageSize, 25);
assert.match(parseCard(['show: grid', 'source: jobs/', 'page-size: 500']).error, /page-size/);
assert.match(parseCard(['show: table', 'source: jobs/', 'filters: type']).error, /for a grid/);
assert.match(parseCard(['show: grid', 'source: jobs/', 'group: type']).error, /grid shows rows/);
assert.match(parseCard(['show: grid']).error, /source is missing/);
{
  const rows = [{ values: { a: 'Bob', n: '3' } }, { values: { a: 'alice', n: '10' } }, { values: { a: 'Carl', n: '2' } }];
  assert.deepEqual(gridPage(rows, { search: 'L', searchColumns: ['a'], sort: 'n', desc: true, size: 1, offset: 0 }), { rows: [rows[1]], total: 2 });
  assert.deepEqual(gridPage(rows, { filters: { a: 'Bob' }, size: 5 }).rows, [rows[0]]);
  assert.deepEqual(gridPage(rows, { size: 2, offset: 2 }), { rows: [rows[2]], total: 3 });
  assert.deepEqual(gridValues(rows, 'n'), ['2', '3', '10']);
}
assert.match(parseConditions('@time >= ').error, /compares with nothing/);
assert.match(parseConditions('@colour=red').error, /not something a card knows/);
const ctx = { ...cardContext(new Date(2026, 10, 18, 17, 5), 'pat'), '@count': 3, '@done': false };
assert.equal(ctx['@weekday'], 'Wed');
for (const [text, want] of [['@count>0', true], ['@count', true], ['!@done', true], ['@done', false], ['@time>=17:00; @time<18:00', true],
  ['@weekday=Mon|Wed', true], ['@me=PAT', true], ['@today>=2026-11-18', true], ['@today<today', false]]) {
  assert.equal(conditionsHold(parseConditions(text).conditions, ctx), want, text);
}

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html' };
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (path === '/favicon.ico') return void res.writeHead(204).end();
  if (path === '/page.html') {
    res.writeHead(200, { 'content-type': 'text/html', 'content-security-policy': "script-src 'self'; style-src 'self'" });
    res.end('<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/slate.css"><div id="host"></div><script src="/slate.js"></script><script src="/test/cards-page.js"></script>');
    return;
  }
  try {
    const body = await readFile(join(root, path));
    res.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

const markdown = [
  '# Service desk', '', 'Good morning.', '',
  '```card', 'title: Open jobs', 'show: count', 'source: jobs/', 'where: state!=done', '```', '',
  '```card', 'title: Overdue', 'show: count', 'source: jobs/', 'where: due<today', 'show-if: @count>0', '```', '',
  '```card', 'title: By type', 'size: wide', 'show: pie', 'source: jobs/', 'group: type', '```', '',
  '```card', 'title: Bars', 'show: bar', 'source: jobs/', 'group: type', '```', '',
  '```card', 'title: Sales', 'show: line', 'source: sales.csv', 'group: month', 'measure: sum amount', '```', '',
  '```card', 'title: My jobs', 'size: full', 'show: table', 'source: jobs/', 'columns: title, hours', '```', '',
  '```card', 'title: List', 'show: list', 'source: jobs/', 'columns: title', '```', '',
  '```card', 'title: Note', 'show: markdown', '---', '**Bold** words', '```', '',
  '```card', 'title: Lunch', 'show: form', 'source: lunch.md', '```', '',
  '```card', 'title: Lock up', 'show: form', 'source: lock-up.md', 'show-if: !@done', '```', '',
  '```card', 'show: pie', 'source: jobs/', '```', '',
  '```card', 'title: Hours by type', 'show: bar', 'sql: SELECT type, sum(hours) AS hours FROM service_jobs GROUP BY type', '```', '',
  '```card', 'title: Hours table', 'show: table', 'sql: SELECT type, sum(hours) AS hours FROM service_jobs GROUP BY type', '```', '',
  '```card', 'title: Broken SQL', 'show: table', 'sql: SELECT * FROM fail', '```', '',
  '```card', 'title: Visits grid', 'size: full', 'show: grid', 'sql: SELECT day, people, place FROM visits', 'page-size: 25', 'search: day', 'filters: place', '```', '',
  '```card', 'title: Jobs grid', 'show: grid', 'source: jobs/', 'columns: title, type, hours', 'page-size: 2', 'search: title', 'filters: type', '```', '',
  '```card', 'title: Jobs lens', 'show: grid', 'source: jobs/', 'columns: title, state, hours, urgent', 'edit: yes', '```', '',
  'After the cards.', '',
].join('\n');

let browser;
try {
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 1600 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  // CodeMirror adds its own <style> elements, which this strict policy refuses on any page;
  // anything else refused (a chart's inline style, say) fails the check.
  await page.addInitScript(() => document.addEventListener('securitypolicyviolation', e => {
    if (e.target?.nodeName !== 'STYLE') console.error(`CSP ${e.violatedDirective}: ${e.sample} ${e.sourceFile}:${e.lineNumber}`);
  }));
  page.on('console', m => { if (m.type() === 'error' && !/Content Security Policy/.test(m.text())) errors.push(m.text()); });
  await page.goto(`${base}/page.html`);
  await page.waitForFunction(() => window.ready === true);
  await page.evaluate(async markdown => { await window.editor.setMarkdown(markdown); }, markdown);
  await page.waitForFunction(() => document.querySelectorAll('#previewPane canvas').length === 4, null, { timeout: 10000 });
  await page.waitForTimeout(300);
  const seen = await page.evaluate(() => {
    const pane = document.querySelector('#previewPane');
    const card = title => [...pane.querySelectorAll('.slate-card')].find(c => c.getAttribute('aria-label') === title);
    return {
      open: card('Open jobs').querySelector('.slate-card-number').textContent,
      overdueHidden: card('Overdue').hidden && card('Overdue').closest('.live-block').classList.contains('slate-card-hidden'),
      table: [...card('My jobs').querySelectorAll('tbody tr')].map(tr => tr.textContent),
      list: [...card('List').querySelectorAll('li')].map(li => li.textContent),
      note: card('Note').querySelector('strong')?.textContent,
      lunch: card('Lunch').querySelector('.slate-card-button').textContent,
      lockFields: card('Lock up').querySelectorAll('.form-field').length,
      bad: pane.querySelector('.slate-card.has-error .slate-card-error')?.textContent,
      widths: ['Open jobs', 'By type', 'My jobs'].map(t => Math.round(card(t).getBoundingClientRect().width)),
      tops: ['Open jobs', 'By type'].map(t => Math.round(card(t).getBoundingClientRect().top)),
      queries: window.queries.length,
      sqlTable: [...card('Hours table').querySelectorAll('tbody tr')].map(tr => tr.textContent),
      sqlError: card('Broken SQL').querySelector('.slate-card-message.is-error')?.textContent,
      sqlQuery: window.queries.find(q => q.sql)?.sql,
    };
  });
  assert.equal(seen.open, '3');
  assert.ok(seen.overdueHidden, 'an empty overdue card hides');
  assert.deepEqual(seen.table, ['Fix pump3', 'Paint2', 'Service boiler1.5']);
  assert.deepEqual(seen.list, ['Fix pump', 'Paint', 'Service boiler']);
  assert.equal(seen.note, 'Bold');
  assert.equal(seen.lunch, 'Acknowledge');
  assert.equal(seen.lockFields, 1);
  assert.match(seen.bad, /needs group/);
  assert.deepEqual(seen.sqlTable, ['Repair5', 'Service1.5']);
  assert.match(seen.sqlError, /no such table/);
  assert.equal(seen.sqlQuery, 'SELECT type, sum(hours) AS hours FROM service_jobs GROUP BY type');
  assert.equal(seen.tops[0], seen.tops[1], 'cards share a row');
  assert.ok(seen.widths[1] > seen.widths[0] * 1.5, `wide is wider ${seen.widths}`);
  assert.ok(seen.widths[2] > seen.widths[1], 'full is widest');

  // The sql grid: pages of 25 from Metatrash, sorting, search and a filter.
  const vg = page.locator('.slate-card[aria-label="Visits grid"]');
  await vg.locator('.slate-grid-pager').waitFor();
  assert.equal(await vg.locator('tbody tr').count(), 25);
  assert.match(await vg.locator('.slate-grid-pager span').textContent(), /^1 to 25 of 60$/);
  assert.deepEqual(await vg.locator('.slate-grid-filter option').allTextContents(), ['place: any', 'North', 'South']);
  await vg.locator('.slate-grid-page', { hasText: 'Last' }).click();
  await page.waitForFunction(() => /51 to 60 of 60/.test(document.querySelector('.slate-card[aria-label="Visits grid"] .slate-grid-pager span').textContent));
  await vg.locator('.slate-card-sort', { hasText: 'people' }).click();
  await page.waitForFunction(() => /^1 to 25/.test(document.querySelector('.slate-card[aria-label="Visits grid"] .slate-grid-pager span').textContent));
  await vg.locator('.slate-card-sort', { hasText: 'people' }).click();
  await page.waitForFunction(() => document.querySelector('.slate-card[aria-label="Visits grid"] tbody td:nth-child(2)')?.textContent === '60');
  assert.equal(await vg.locator('th[aria-sort="descending"]').count(), 1);
  await vg.locator('.slate-grid-filter').selectOption('South');
  await page.waitForFunction(() => document.querySelectorAll('.slate-card[aria-label="Visits grid"] tbody tr').length === 20);
  assert.equal(await vg.locator('.slate-grid-pager').count(), 0, 'one page needs no pager');
  await vg.locator('.slate-grid-search').fill('2026-10-01');
  await page.waitForFunction(() => document.querySelectorAll('.slate-card[aria-label="Visits grid"] tbody tr').length === 2);
  const lastPage = await page.evaluate(() => window.queries.filter(q => q.page && !q.page.values).at(-1).page);
  assert.deepEqual(lastPage, { size: 25, offset: 0, sort: 'people', desc: true, search: '2026-10-01', columns: ['day'], filters: { place: 'South' } });
  // Typing in the search box keeps it focused while the grid redraws (0.37.0).
  await vg.locator('.slate-grid-search').fill('');
  await page.waitForFunction(() => document.querySelectorAll('.slate-card[aria-label="Visits grid"] tbody tr').length === 20);
  await vg.locator('.slate-grid-search').focus();
  for (const key of '2026-10-0') { await page.keyboard.type(key); await page.waitForTimeout(80); }
  await page.waitForTimeout(500);
  await page.keyboard.type('1');
  await page.waitForFunction(() => document.querySelectorAll('.slate-card[aria-label="Visits grid"] tbody tr').length === 2);
  assert.equal(await vg.locator('.slate-grid-search').inputValue(), '2026-10-01', 'search: every key landed');
  assert.ok(await page.evaluate(() => document.activeElement?.classList.contains('slate-grid-search')), 'search: the box keeps focus');
  await vg.locator('.slate-grid-search').fill('nobody');
  await page.waitForFunction(() => document.querySelector('.slate-card[aria-label="Visits grid"] .slate-card-message')?.textContent === 'Nothing matches.');

  // The source grid pages its rows itself.
  const jg = page.locator('.slate-card[aria-label="Jobs grid"]');
  assert.deepEqual(await jg.locator('tbody tr').allTextContents(), ['Fix pumpRepair3', 'PaintRepair2']);
  await jg.locator('.slate-grid-page', { hasText: 'Next' }).click();
  await page.waitForFunction(() => document.querySelector('.slate-card[aria-label="Jobs grid"] .slate-grid-pager span')?.textContent === '3 to 3 of 3');
  await jg.locator('.slate-grid-filter').selectOption('Service');
  await page.waitForFunction(() => document.querySelectorAll('.slate-card[aria-label="Jobs grid"] tbody tr').length === 1);
  assert.equal(await jg.locator('.slate-card-link').textContent(), 'Service boiler');

  // An editable grid (0.36.0): a click edits a cell; saving writes through host.setProperties.
  const lens = page.locator('.slate-card[aria-label="Jobs lens"]');
  await lens.locator('td.is-editable').first().waitFor();
  assert.equal(await lens.locator('tbody tr:first-child td.is-editable').count(), 3, 'lens: state, hours, urgent editable; title (the link) is not');
  await lens.locator('tbody tr:first-child td:nth-child(3)').click();
  const hours = lens.locator('.slate-grid-cell-editor');
  assert.equal(await hours.getAttribute('type'), 'number', 'lens: a number property edits as a number');
  await hours.fill('4.5');
  await hours.press('Enter');
  await page.waitForFunction(() => window.propertyWrites?.length === 1);
  assert.deepEqual(await page.evaluate(() => window.propertyWrites), [['jobs/fix-pump.md', { hours: 4.5 }]]);
  await page.waitForFunction(() => document.querySelector('.slate-card[aria-label="Jobs lens"] tbody tr:first-child td:nth-child(3)')?.textContent === '4.5');
  await lens.locator('tbody tr:first-child td:nth-child(2)').click();
  assert.deepEqual(await lens.locator('select.slate-grid-cell-editor option').allTextContents(), ['—', 'open', 'closed'], 'lens: a choice edits as a list');
  await lens.locator('select.slate-grid-cell-editor').selectOption('closed');
  await page.waitForFunction(() => window.propertyWrites?.length === 2);
  await lens.locator('tbody tr:nth-child(2) td:nth-child(4)').click();
  await page.waitForFunction(() => window.propertyWrites?.length === 3);
  assert.deepEqual(await page.evaluate(() => window.propertyWrites.slice(1)), [['jobs/fix-pump.md', { state: 'closed' }], ['jobs/paint.md', { urgent: true }]], 'lens: choice and tick saved');
  await lens.locator('tbody tr:nth-child(3) td:nth-child(3)').click();
  await lens.locator('.slate-grid-cell-editor').fill('2');
  await lens.locator('.slate-grid-cell-editor').press('Escape');
  assert.equal(await page.evaluate(() => window.propertyWrites.length), 3, 'lens: Escape saves nothing');
  // Two quick ticks while the first save is still on its way (0.37.0): the second starts from
  // the new value, so the note ends as it was instead of both writes saying the same thing.
  await page.evaluate(() => { window.writeDelay = 400; });
  const tick = lens.locator('tbody tr:nth-child(2) td:nth-child(4)');
  await tick.click();
  assert.equal(await tick.textContent(), 'false', 'lens: a tick shows its new value at once');
  await tick.click();
  await page.waitForFunction(() => window.propertyWrites?.length === 5);
  assert.deepEqual(await page.evaluate(() => window.propertyWrites.slice(3)), [['jobs/paint.md', { urgent: false }], ['jobs/paint.md', { urgent: true }]], 'lens: quick ticks flip back and forth');
  await page.evaluate(() => { window.writeDelay = 0; });
  await page.waitForFunction(() => document.querySelector('.slate-card[aria-label="Jobs lens"] tbody tr:nth-child(2) td:nth-child(4)')?.textContent === 'true');
  // (The lens above set fix-pump's hours to 4.5.)

  await page.locator('.slate-card[aria-label="My jobs"] .slate-card-sort', { hasText: 'hours' }).click();
  assert.deepEqual(await page.locator('.slate-card[aria-label="My jobs"] tbody tr td:nth-child(2)').allTextContents(), ['1.5', '2', '4.5']);
  // A row's link asks the host to open the file.
  await page.locator('.slate-card[aria-label="My jobs"] .slate-card-link').first().click();
  assert.equal(await page.evaluate(() => window.opened), 'jobs/service-boiler.md');

  // The notice.
  await page.locator('.slate-card[aria-label="Lunch"] .slate-card-button').click();
  await page.waitForFunction(() => document.querySelector('.slate-card[aria-label="Lunch"] .slate-card-status').textContent.includes('Acknowledged'));
  assert.deepEqual(await page.evaluate(() => window.acked), ['lunch.md', 'blob-lunch']);

  // The form: a missing answer is caught here, the server's refusal shows, then it sends and hides.
  const lock = page.locator('.slate-card[aria-label="Lock up"]');
  await lock.locator('.slate-card-button').click();
  assert.match(await lock.locator('.slate-card-status').textContent(), /needs fixing/);
  await lock.locator('input[value="No"]').check();
  await lock.locator('.slate-card-button').click();
  await page.waitForFunction(() => document.querySelector('.slate-card[aria-label="Lock up"] .form-error:not([hidden])'));
  assert.match(await lock.locator('.form-error').first().textContent(), /Lock it first/);
  await lock.locator('input[value="Yes"]').check();
  await lock.locator('.slate-card-button').click();
  await page.waitForFunction(() => document.querySelector('.slate-card[aria-label="Lock up"]').hidden);
  assert.deepEqual(await page.evaluate(() => window.sent), [['lock-up.md', { locked: 'No' }], ['lock-up.md', { locked: 'Yes' }]]);

  // Edit draws cards as blocks too.
  await page.evaluate(async () => { await window.editor.setWorkspaceMode('edit'); });
  await page.waitForTimeout(600);
  assert.ok(await page.locator('.cm-content .slate-card[aria-label="Open jobs"] .slate-card-number').count() === 1, 'edit: count card drawn');
  // Neighbouring cards are one group in Edit, side by side as in Preview (0.31.0).
  assert.equal(await page.locator('.cm-content .cm-slate-cards').count(), 1, 'edit: one group of cards');
  const sideBySide = await page.evaluate(() => {
    const cells = [...document.querySelectorAll('.cm-content .cm-slate-cards > .live-block')];
    const open = cells.find(c => c.querySelector('.slate-card[aria-label="Open jobs"]')).getBoundingClientRect();
    const tops = cells.map(c => c.getBoundingClientRect()).filter(r => r.height > 0).map(r => Math.round(r.top));
    return { cells: cells.length, row: tops.some((top, i) => tops.indexOf(top) !== i), narrower: open.width < document.querySelector('.cm-content').clientWidth * 0.75 };
  });
  assert.ok(sideBySide.cells >= 15 && sideBySide.row && sideBySide.narrower, `edit: cards side by side ${JSON.stringify(sideBySide)}`);
  // A card's ✎ opens the text at that card.
  await page.locator('.cm-content .slate-card[aria-label="Bars"] .card-source-toggle').dispatchEvent('mousedown', { button: 0 });
  await page.waitForTimeout(300);
  const cursorLine = await page.evaluate(() => {
    // The text from the cursor on: the Bars card's fence and title.
    const [at] = window.editor.getSourceSelection();
    return window.editor.getMarkdown().slice(at).split('\n').slice(0, 2);
  });
  assert.deepEqual(cursorLine, ['', 'title: Bars'], 'edit: the card ✎ puts the cursor at the end of its fence');
  assert.ok(await page.locator('.cm-content .cm-slate-block-source').count() > 0, 'edit: the group shows its text');

  // Without a host a card says where its data shows.
  await page.evaluate(async () => { window.editor.setCardHost(null); await window.editor.setWorkspaceMode('preview'); });
  await page.waitForTimeout(400);
  assert.match(await page.locator('#previewPane .slate-card[aria-label="Open jobs"] .slate-card-message').textContent(), /Slate Viewer/);
  assert.deepEqual(errors, []);
  await page.evaluate(() => window.editor.setCardHost(window.host));
  await page.waitForTimeout(800);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT, fullPage: true });
  console.log('cards: all checks passed');
} finally {
  await browser?.close();
  server.close();
}
