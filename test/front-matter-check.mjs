// Front matter (0.28.0). Builds slate.js into a temporary folder and checks: Preview shows the
// front matter's title (else its subject) as the page heading when the document has no # heading,
// and Document Nav lists it; a document with its own # heading keeps it; Edit shows front matter
// as a typed Properties panel (0.36.0): changing a value or removing a key changes only that line,
// and "Edit as text" opens the source.
// Run: npm ci, then node test/front-matter-check.mjs (Playwright's Chromium). No server is required.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const directory = mkdtempSync(join(tmpdir(), 'slate-front-matter-'));
const bundle = join(directory, 'slate.js');
await build({ entryPoints: [join(root, 'src/slate.js')], bundle: true, format: 'iife', target: 'es2020', outfile: bundle, logLevel: 'error' });
const html = join(directory, 'page.html');
writeFileSync(html, `<!doctype html><meta charset="utf-8">
<link rel="stylesheet" href="${pathToFileURL(join(root, 'slate.css')).href}">
<div id="host" style="height:900px"></div>
<script src="${pathToFileURL(bundle).href}"></script>`);

const titled = ['---', 'title: Quarterly <Review>', 'subject: Not this', 'owner: dave', '---', '', '## Findings', '', 'Text.', ''].join('\n');
const subject = ['---', 'subject: Board meeting', '---', '', 'Minutes.', ''].join('\n');
const ownHeading = ['---', 'title: Hidden', '---', '', '# Real heading', '', 'Text.', ''].join('\n');

let browser;
try {
  browser = await chromium.launch(process.env.SLATE_CHROMIUM ? { executablePath: process.env.SLATE_CHROMIUM } : {});
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(pathToFileURL(html).href);
  await page.evaluate(async () => {
    window.editor = await window.SlateMarkdownEditor.mount(document.getElementById('host'), {
      persist: false, persistSettings: false, workspaceMode: 'preview', showReadyToast: false,
    });
  });
  const preview = async markdown => {
    await page.evaluate(async markdown => {
      await window.editor.setWorkspaceMode('preview');
      await window.editor.setMarkdown(markdown);
    }, markdown);
    await page.waitForTimeout(300);
    return page.evaluate(() => ({
      h1: [...document.querySelectorAll('#previewPane h1')].map(h => h.textContent.replace(/^#\s*/, '')),
      outline: window.editor.getOutline().headings.map(h => [h.title, h.children.map(c => c.title)]),
      text: window.editor.getMarkdown(),
    }));
  };

  let got = await preview(titled);
  assert.deepEqual(got.h1, ['Quarterly <Review>'], 'preview: title as the heading, escaped');
  assert.deepEqual(got.outline, [['Quarterly <Review>', ['Findings']]], 'outline: title over the sections');
  assert.equal(got.text, titled, 'the file is unchanged');
  got = await preview(subject);
  assert.deepEqual(got.h1, ['Board meeting'], 'preview: subject when there is no title');
  got = await preview(ownHeading);
  assert.deepEqual(got.h1, ['Real heading'], 'preview: a document with its own heading keeps it');

  // Preview's read-only properties (0.39.0): open by default, `show-properties: collapsed` closes
  // them, `hidden` leaves them out; a title shown as the heading isn't repeated as a row.
  const reading = () => page.evaluate(() => {
    const panel = document.querySelector('#previewPane .slate-properties.is-reading');
    return panel && { open: panel.open, rows: [...panel.querySelectorAll('.slate-property')].map(r => [r.querySelector('dt').textContent, r.querySelector('dd').textContent]), visible: panel.getBoundingClientRect().height > 0 };
  });
  await preview(titled);
  assert.deepEqual(await reading(), { open: true, rows: [['owner', 'dave']], visible: true }, 'preview: properties shown, title and subject not repeated');
  const form = ['---', 'Name: Ann <b>Smith</b>', 'Phone: ""', 'Tags: [a, b]', '---', ''].join('\n');
  await preview(form);
  assert.deepEqual(await reading(), { open: true, rows: [['Name', 'Ann <b>Smith</b>'], ['Phone', '—'], ['Tags', 'a, b']], visible: true }, 'preview: a properties-only note is not blank; values escaped');
  await preview(form.replace('---\n', '---\nshow-properties: collapsed\n'));
  assert.equal((await reading()).open, false, 'preview: show-properties collapsed starts closed');
  assert.deepEqual((await reading()).rows.map(r => r[0]), ['Name', 'Phone', 'Tags'], 'preview: the key itself is not a row');
  await preview(form.replace('---\n', '---\nshow-properties: hidden\n'));
  assert.equal(await reading(), null, 'preview: show-properties hidden leaves them out');
  got = await preview(ownHeading);
  assert.deepEqual((await reading()).rows, [['title', 'Hidden']], 'preview: a title not used as the heading is a row');

  // Edit (0.36.0): a typed property panel; "Edit as text" opens the source; edits change only their line.
  await page.evaluate(async markdown => {
    await window.editor.setMarkdown(markdown);
    await window.editor.setWorkspaceMode('edit');
  }, titled);
  await page.waitForTimeout(400);
  assert.equal(await page.locator('.cm-content .slate-properties').count(), 1, 'edit: a Properties panel');
  assert.equal(await page.locator('.cm-content .cm-slate-front-matter .front-matter-title').textContent(), 'Quarterly <Review>');
  assert.equal(await page.locator('.cm-content .slate-property').count(), 3, 'edit: one row per key');
  const owner = page.locator('.cm-content .slate-property-value[data-property="owner"]');
  assert.equal(await owner.inputValue(), 'dave', 'edit: owner value shown');
  assert.equal(await page.evaluate(() => window.editor.getMarkdown()), titled, 'edit: showing the panel changes nothing');
  await owner.fill('erin');
  await owner.press('Enter');
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => window.editor.getMarkdown()), titled.replace('owner: dave', 'owner: erin'), 'edit: one line changed');
  await page.locator('.cm-content .slate-property[data-property="subject"] .slate-property-remove').click();
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => window.editor.getMarkdown()), titled.replace('owner: dave', 'owner: erin').replace('subject: Not this\n', ''), 'edit: remove drops the line');
  // A declared read-only row (no ×) keeps the rows below it in their columns.
  await page.evaluate(async markdown => {
    window.editor.setCardHost({ async query() { return { rows: [] }; }, async properties() {
      return { declared: [{ name: 'owner', type: 'text', readOnly: true }, { name: 'done', type: 'tick' }], used: [] };
    } });
    await window.editor.setMarkdown(markdown);
  }, titled.replace('owner: dave', 'owner: erin').replace('subject: Not this\n', ''));
  await page.waitForTimeout(500);
  const columns = await page.evaluate(() => {
    const left = sel => document.querySelector(sel)?.getBoundingClientRect().left;
    return { owner: left('.cm-content .slate-property[data-property="owner"] .slate-property-name'), done: left('.cm-content .slate-property[data-property="done"] .slate-property-name') };
  });
  assert.ok(columns.owner !== undefined && columns.owner === columns.done, `edit: names line up after a read-only row ${JSON.stringify(columns)}`);
  await page.locator('.cm-content .slate-properties-text').click();
  await page.waitForTimeout(300);
  assert.ok((await page.locator('.cm-content').textContent()).includes('owner: erin'), 'edit: Edit as text shows the source');
  // A template (0.37.0): the panel designs its fields; previews save nothing; "Use for a Folder…"
  // asks the host.
  const template = ['---', 'newName: Job', 'properties:', '  status: choice open|doing|done', '  due: date', '---', '', '# Job', ''].join('\n');
  await page.evaluate(async markdown => {
    window.used = 0;
    window.editor.setCardHost({ async query() { return { rows: [] }; }, async properties() { return { declared: [], used: [] }; }, useTemplate() { window.used++; } });
    await window.editor.setWorkspaceMode('preview');
    await window.editor.setMarkdown(markdown);
    await window.editor.setWorkspaceMode('edit');
  }, template);
  await page.waitForTimeout(300);
  await page.locator('.cm-content').focus();
  await page.keyboard.press('Control+End');
  await page.waitForTimeout(300);
  const md = () => page.evaluate(() => window.editor.getMarkdown());
  assert.equal(await page.locator('.cm-content .slate-properties-title').textContent(), 'Template fields', 'template: designer panel');
  assert.deepEqual(await page.locator('.cm-content .slate-template-field .slate-property-name').allTextContents(), ['status', 'due']);
  assert.equal(await page.locator('.cm-content .slate-template-options').inputValue(), 'open | doing | done');
  assert.deepEqual(await page.locator('.cm-content .slate-template-field[data-property="status"] select.slate-template-preview option').allTextContents().then(o => o.filter(Boolean).slice(-3)), ['open', 'doing', 'done'], 'template: a choice previews as a list');
  await page.locator('.cm-content input.slate-template-preview[type="date"]').fill('2026-12-25');
  await page.waitForTimeout(300);
  assert.equal(await md(), template, 'template: trying a preview saves nothing');
  await page.locator('.cm-content .slate-template-type[data-property="due"]').selectOption('tick');
  await page.waitForTimeout(300);
  assert.match(await md(), /\n  due: tick\n/, 'template: type changed');
  await page.locator('.cm-content .slate-template-options').fill('new | old');
  await page.locator('.cm-content .slate-template-options').press('Enter');
  await page.waitForTimeout(300);
  assert.match(await md(), /\n  status: choice new \| old\n/, 'template: choices changed');
  await page.locator('.cm-content .slate-template-field[data-property="status"] .slate-template-readonly input').check();
  await page.waitForTimeout(300);
  assert.match(await md(), /\n  status: choice new \| old read-only\n/, 'template: read-only');
  await page.locator('.cm-content .slate-template-add').click();
  await page.locator('.cm-content .slate-property-new').fill('hours');
  await page.locator('.cm-content .slate-property-new').press('Enter');
  await page.waitForTimeout(300);
  assert.match(await md(), /\n  hours: text\n---/, 'template: field added');
  await page.locator('.cm-content .slate-template-remove[data-property="due"]').click();
  await page.waitForTimeout(300);
  assert.equal(await md(), ['---', 'newName: Job', 'properties:', '  status: choice new | old read-only', '  hours: text', '---', '', '# Job', ''].join('\n'), 'template: field removed, newName kept');
  await page.locator('.cm-content .slate-template-use').click();
  assert.equal(await page.evaluate(() => window.used), 1, 'template: Use for a Folder asks the host');
  assert.deepEqual(errors, [], 'no page errors');
  console.log('Front matter check passed: title or subject as the heading in Preview and Nav, property panel in Edit.');
} finally {
  await browser?.close();
  rmSync(directory, { recursive: true, force: true });
}
