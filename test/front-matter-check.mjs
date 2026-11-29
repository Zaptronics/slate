// Front matter (0.28.0). Builds slate.js into a temporary folder and checks: Preview shows the
// front matter's title (else its subject) as the page heading when the document has no # heading,
// and Document Nav lists it; a document with its own # heading keeps it; Edit shows front matter
// as one "Properties" line that opens to its source on click; the file is never changed.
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

  // Edit: one quiet line; a click opens the source; the cursor leaving closes it.
  await page.evaluate(async markdown => {
    await window.editor.setMarkdown(markdown);
    await window.editor.setWorkspaceMode('edit');
  }, titled);
  await page.waitForTimeout(400);
  const line = page.locator('.cm-content .front-matter-line');
  assert.equal(await line.count(), 1, 'edit: a Properties line');
  assert.match(await line.textContent(), /^Properties ▸ 3 settings$/);
  assert.equal(await page.locator('.cm-content .cm-slate-front-matter .front-matter-title').textContent(), 'Quarterly <Review>');
  assert.ok(!(await page.locator('.cm-content').textContent()).includes('owner: dave'), 'edit: the keys are hidden');
  await line.click();
  await page.waitForTimeout(300);
  assert.ok((await page.locator('.cm-content').textContent()).includes('owner: dave'), 'edit: a click shows the source');
  assert.equal(await page.locator('.cm-content .front-matter-line').count(), 0, 'edit: open while the cursor is in it');
  await page.evaluate(() => window.editor.getMarkdown());
  assert.equal(await page.evaluate(() => window.editor.getMarkdown()), titled, 'edit: the file is unchanged');
  assert.deepEqual(errors, [], 'no page errors');
  console.log('Front matter check passed: title or subject as the heading in Preview and Nav, collapsed in Edit.');
} finally {
  await browser?.close();
  rmSync(directory, { recursive: true, force: true });
}
