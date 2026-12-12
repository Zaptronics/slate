// Headings and buttons that follow the page (0.38.0). Builds slate.js into a temporary folder and
// checks, in Preview and Edit: once a long table or code block is partly scrolled past, its head
// row and its top-right button sit at the top of the view; past the block they go back.
// Run: npm ci, then node test/follow-check.mjs (Playwright's Chromium). No server is required.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const directory = mkdtempSync(join(tmpdir(), 'slate-follow-'));
const bundle = join(directory, 'slate.js');
await build({ entryPoints: [join(root, 'src/slate.js')], bundle: true, format: 'iife', target: 'es2020', outfile: bundle, logLevel: 'error' });
const html = join(directory, 'page.html');
writeFileSync(html, `<!doctype html><meta charset="utf-8">
<link rel="stylesheet" href="${pathToFileURL(join(root, 'slate.css')).href}">
<div id="host" style="height:700px"></div>
<script src="${pathToFileURL(bundle).href}"></script>`);

const rows = Array.from({ length: 80 }, (_, i) => `| row ${i + 1} | ${i * 3} |`).join('\n');
const code = Array.from({ length: 80 }, (_, i) => `line ${i + 1}`).join('\n');
const markdown = ['# Long', '', 'Intro.', '', '| name | value |', '| --- | --- |', rows, '', 'Between.', '', '> [!note] A long callout', ...Array.from({ length: 50 }, (_, i) => `> Callout line ${i}.\n>`), '', 'Then.', '', '```text', code, '```', '', 'After.', '',  ...Array.from({ length: 60 }, (_, i) => `Filler ${i}.\n`)].join('\n');

let browser;
try {
  browser = await chromium.launch(process.env.SLATE_CHROMIUM ? { executablePath: process.env.SLATE_CHROMIUM } : {});
  const page = await browser.newPage({ viewport: { width: 1100, height: 760 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(pathToFileURL(html).href);
  await page.evaluate(async markdown => {
    window.editor = await window.SlateMarkdownEditor.mount(document.getElementById('host'), {
      persist: false, persistSettings: false, workspaceMode: 'preview', showReadyToast: false,
    });
    await window.editor.setMarkdown(markdown);
  }, markdown);
  await page.waitForTimeout(500);

  const measure = (scroller, block, follower) => page.evaluate(([scroller, block, follower]) => {
    const pane = document.querySelector(scroller);
    const box = document.querySelector(block);
    const el = box.querySelector(follower);
    return { paneTop: pane.getBoundingClientRect().top, boxTop: box.getBoundingClientRect().top, top: el.getBoundingClientRect().top, following: el.classList.contains('is-following') };
  }, [scroller, block, follower]);
  const scrollTo = async (scroller, block, into) => {
    // Edit draws only what is near the view: scroll on until the block is there.
    for (let i = 0; i < 30 && !(await page.evaluate(block => !!document.querySelector(block), block)); i++) {
      await page.evaluate(scroller => { document.querySelector(scroller).scrollTop += 600; }, scroller);
      await page.waitForTimeout(100);
    }
    await page.evaluate(([scroller, block, into]) => {
      const pane = document.querySelector(scroller);
      const box = document.querySelector(block);
      pane.scrollTop += box.getBoundingClientRect().top - pane.getBoundingClientRect().top + into;
    }, [scroller, block, into]);
    await page.waitForTimeout(150);
  };

  // Preview: the table's head row.
  await scrollTo('.preview-pane', '.preview-pane table', 600);
  let at = await measure('.preview-pane', '.preview-pane table', 'thead');
  assert.ok(at.following && Math.abs(at.top - at.paneTop) < 2, `preview: the head row is at the top of the view ${JSON.stringify(at)}`);
  await scrollTo('.preview-pane', '.preview-pane table', -200);
  at = await measure('.preview-pane', '.preview-pane table', 'thead');
  assert.ok(!at.following && Math.abs(at.top - at.boxTop) < 2, `preview: back in place above the table ${JSON.stringify(at)}`);
  // Past the table's end it stays inside the table.
  await scrollTo('.preview-pane', '.preview-pane table', 5000);
  at = await page.evaluate(() => {
    const t = document.querySelector('.preview-pane table');
    return { head: t.querySelector('thead').getBoundingClientRect().bottom, bottom: t.getBoundingClientRect().bottom };
  });
  assert.ok(at.head <= at.bottom + 1, `preview: the head row never leaves its table ${JSON.stringify(at)}`);

  // Preview: the code block's Copy button.
  await scrollTo('.preview-pane', '.preview-pane .slate-code', 500);
  at = await measure('.preview-pane', '.preview-pane .slate-code', '.slate-code-copy');
  assert.ok(at.following && at.top - at.paneTop >= 0 && at.top - at.paneTop < 20, `preview: Copy follows ${JSON.stringify(at)}`);

  // Edit: the table block's head row and its ✎ button.
  await page.evaluate(async () => { await window.editor.setWorkspaceMode('edit'); });
  await page.waitForTimeout(600);
  await page.evaluate(() => { document.querySelector('.cm-scroller').scrollTop = 0; });
  await page.waitForTimeout(300);
  await scrollTo('.cm-scroller', '.cm-content .live-block:has(table)', 600);
  at = await measure('.cm-scroller', '.cm-content .live-block:has(table)', 'thead');
  assert.ok(at.following && Math.abs(at.top - at.paneTop) < 2, `edit: the head row follows ${JSON.stringify(at)}`);
  await scrollTo('.cm-scroller', '.cm-content .live-block.cm-slate-callout', 500);
  at = await measure('.cm-scroller', '.cm-content .live-block.cm-slate-callout', '.media-source-toggle');
  assert.ok(at.following && at.top - at.paneTop >= 0 && at.top - at.paneTop < 20, `edit: a callout's ✎ follows ${JSON.stringify(at)}`);
  assert.deepEqual(errors, [], 'no page errors');
  console.log('follow-check: all passed');
} finally {
  await browser?.close();
  rmSync(directory, { recursive: true, force: true });
}
