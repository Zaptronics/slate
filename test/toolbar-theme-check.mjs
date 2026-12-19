// Phone toolbar and host theme variables (0.40.0, Collumii small bugs + Obsidian release I).
// On a phone-sized window only the formatting buttons scroll: Edit and Source stay at the right,
// as icons, and never cover a formatting button. A host may set --font-body, --font-heading,
// --text-size, --reading-width, --line-height and --paragraph-spacing on the editor host (Preview and Edit). Run: npm run build, then
// node test/toolbar-theme-check.mjs.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html' };
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (path === '/page.html') {
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="/slate.css"><div id="host" style="height:700px"></div><script src="/slate.js"></script>');
    return;
  }
  const file = normalize(join(root, path));
  if (!file.startsWith(root)) return void res.writeHead(404).end();
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;

let browser;
try {
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 800 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(`${base}/page.html`);
  await page.evaluate(async () => {
    window.editor = await window.SlateMarkdownEditor.mount(document.getElementById('host'), {
      persist: false, persistSettings: false, workspaceMode: 'edit', showReadyToast: false,
      markdown: '# Heading\n\nSome reading text that runs on for a while so the line is long enough to wrap in a wide window.\n\nA second paragraph.\n',
    });
  });
  assert.equal(await page.evaluate(() => window.editor.version), '0.43.0');

  // The switch stays in view at the right while the formatting buttons scroll under nothing.
  const before = await page.evaluate(() => {
    const bar = document.querySelector('.format-toolbar').getBoundingClientRect();
    const sw = document.querySelector('.view-switcher').getBoundingClientRect();
    const controls = document.querySelector('.format-controls');
    const label = getComputedStyle(document.querySelector('.view-button .view-label')).display;
    const icon = getComputedStyle(document.querySelector('.view-button .view-icon')).display;
    return { barRight: bar.right, swRight: sw.right, swLeft: sw.left, swWidth: sw.width, scrolls: controls.scrollWidth > controls.clientWidth, controlsRight: controls.getBoundingClientRect().right, label, icon };
  });
  assert.ok(before.scrolls, 'the formatting buttons scroll on a phone');
  assert.ok(before.swRight <= before.barRight && before.swRight > before.barRight - 20, `the switch sits at the right: ${JSON.stringify(before)}`);
  assert.ok(before.controlsRight <= before.swLeft, 'the buttons end before the switch');
  assert.equal(before.label, 'none');
  assert.equal(before.icon, 'block');
  assert.ok(before.swWidth < 100, `the switch is small: ${before.swWidth}`);
  await page.evaluate(() => { document.querySelector('.format-controls').scrollLeft = 9999; });
  const after = await page.evaluate(() => {
    const sw = document.querySelector('.view-switcher').getBoundingClientRect();
    const last = [...document.querySelectorAll('.format-controls > button')].at(-1).getBoundingClientRect();
    return { swLeft: sw.left, swRight: sw.right, lastRight: last.right };
  });
  assert.equal(after.swLeft, before.swLeft, 'the switch does not move when the buttons scroll');
  assert.ok(after.lastRight <= after.swLeft + 1, `the last button is not under the switch: ${JSON.stringify(after)}`);
  await page.click('.view-button[data-workspace-mode="source"]');
  assert.equal(await page.evaluate(() => window.editor.getWorkspaceMode()), 'source');
  await page.click('.view-button[data-workspace-mode="edit"]');

  // Wide: the words show again.
  await page.setViewportSize({ width: 1200, height: 800 });
  assert.notEqual(await page.evaluate(() => getComputedStyle(document.querySelector('.view-button .view-label')).display), 'none');
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.view-button .view-icon')).display), 'none');

  // The host's theme variables.
  await page.evaluate(() => window.editor.setWorkspaceMode('preview'));
  const themed = await page.evaluate(() => {
    const host = document.querySelector('.slate-editor-host');
    host.style.setProperty('--font-body', 'Georgia, serif');
    host.style.setProperty('--font-heading', '"Courier New", monospace');
    host.style.setProperty('--text-size', '20px');
    host.style.setProperty('--reading-width', '600px');
    const pane = document.querySelector('#previewPane');
    const p = pane.querySelector('p');
    const h = pane.querySelector('h1');
    const style = getComputedStyle(pane);
    return { body: getComputedStyle(p).fontFamily, size: getComputedStyle(p).fontSize, heading: getComputedStyle(h).fontFamily, left: parseFloat(style.paddingLeft), width: pane.clientWidth, textWidth: p.getBoundingClientRect().width };
  });
  assert.match(themed.body, /Georgia/);
  assert.equal(themed.size, '20px');
  assert.match(themed.heading, /Courier New/);
  assert.ok(themed.textWidth <= 601 && themed.textWidth >= 560, `reading width: ${JSON.stringify(themed)}`);
  // The same in Edit (0.40.1: the live editor kept Slate's own), with line and paragraph spacing.
  await page.evaluate(() => window.editor.setWorkspaceMode('edit'));
  await page.waitForTimeout(300);
  const edited = await page.evaluate(() => {
    const host = document.querySelector('.slate-editor-host');
    host.style.setProperty('--line-height', '2');
    host.style.setProperty('--paragraph-spacing', '2');
    const lines = [...document.querySelectorAll('.cm-slate-live .cm-line')];
    const text = lines.find(l => l.textContent.trim() && !l.classList.contains('cm-slate-heading'));
    const heading = lines.find(l => l.classList.contains('cm-slate-heading'));
    const gap = lines.find(l => l.classList.contains('cm-slate-gap'));
    const content = document.querySelector('.cm-slate-live .cm-content');
    const cs = getComputedStyle(text);
    return { body: cs.fontFamily, size: cs.fontSize, lh: cs.lineHeight, heading: heading && getComputedStyle(heading).fontFamily, gap: gap && gap.getBoundingClientRect().height, textWidth: content.clientWidth - parseFloat(getComputedStyle(content).paddingLeft) - parseFloat(getComputedStyle(content).paddingRight) };
  });
  assert.match(edited.body, /Georgia/, JSON.stringify(edited));
  assert.equal(edited.size, '20px');
  assert.equal(edited.lh, '40px');
  assert.match(edited.heading, /Courier New/);
  assert.ok(edited.gap > 50 && edited.gap < 65, `paragraph gap: ${JSON.stringify(edited)}`);
  assert.ok(edited.textWidth <= 601 && edited.textWidth >= 560, `edit width: ${JSON.stringify(edited)}`);
  await page.evaluate(() => window.editor.setWorkspaceMode('preview'));
  const spaced = await page.evaluate(() => getComputedStyle(document.querySelector('#previewPane p')).marginTop);
  assert.equal(spaced, '22.6px', 'paragraph spacing 2 adds .85em to the gap');
  const unthemed = await page.evaluate(() => {
    const host = document.querySelector('.slate-editor-host');
    for (const name of ['--line-height', '--paragraph-spacing']) host.style.removeProperty(name);
    for (const name of ['--font-body', '--font-heading', '--text-size', '--reading-width']) host.style.removeProperty(name);
    const p = document.querySelector('#previewPane p');
    return { size: getComputedStyle(p).fontSize, textWidth: p.getBoundingClientRect().width };
  });
  assert.equal(unthemed.size, '16px');
  assert.ok(unthemed.textWidth > 700, `fills the pane without a theme: ${unthemed.textWidth}`);
  assert.deepEqual(errors, []);
  console.log('toolbar-theme-check: all passed');
} finally {
  await browser?.close();
  server.close();
}
