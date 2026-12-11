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
  assert.deepEqual(errors, [], 'no page errors');
  console.log('Front matter check passed: title or subject as the heading in Preview and Nav, property panel in Edit.');
} finally {
  await browser?.close();
  rmSync(directory, { recursive: true, force: true });
}
