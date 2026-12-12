// Outside pictures wait for a click (0.37.1, security sweep 2026-12-10 F-07). A picture on the
// page's own site, or on a site the host trusts (trustedOrigins), shows at once; any other site's
// shows as "Show picture from <site>" and nothing is fetched from that site until it is clicked,
// in Preview and in Edit. The Markdown never changes.
// Run: npm run build, then node test/outside-content-check.mjs.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const types = { '.js': 'text/javascript', '.css': 'text/css' };
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (path === '/favicon.ico') return void res.writeHead(204).end();
  if (path === '/own.png') return void res.writeHead(200, { 'content-type': 'image/png' }).end(png);
  if (path === '/page.html') {
    return void res.writeHead(200, { 'content-type': 'text/html' })
      .end('<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/slate.css"><div id="host" style="height:900px"></div><script src="/slate.js"></script>');
  }
  const file = normalize(join(root, path));
  try {
    if (!file.startsWith(root)) throw new Error('outside');
    res.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' }).end(await readFile(file));
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;

const markdown = '# Pictures\n\n![own](/own.png)\n\n![desktop](http://asset.localhost:1/x.png)\n\nText ![tracker](https://tracker.example/pixel.png "Pixel") after.\n\n![friend](https://friend.example/a.png)\n';

const browser = await chromium.launch();
try {
  const context = await browser.newContext();
  const outside = [];
  await context.route(/^https:\/\//, route => {
    outside.push(route.request().url());
    route.fulfill({ status: 200, contentType: 'image/png', body: png });
  });
  const errors = [];
  async function open(mode) {
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`${base}/page.html`);
    await page.evaluate(async ([markdown, mode]) => {
      window.editor = await window.SlateMarkdownEditor.mount(document.getElementById('host'), {
        persist: false, persistSettings: false, workspaceMode: mode, showReadyToast: false,
        trustedOrigins: ['https://friend.example'],
      });
      await window.editor.setMarkdown(markdown);
      await window.editor.setWorkspaceMode(mode);
    }, [markdown, mode]);
    await page.waitForTimeout(300);
    return page;
  }

  for (const [mode, scope] of [['preview', '#previewPane'], ['edit', '.cm-content']]) {
    outside.length = 0;
    const page = await open(mode);
    assert.equal(await page.locator(`${scope} img[src$="/own.png"]`).count(), 1, `${mode}: own picture`);
    assert.equal(await page.locator(`${scope} img[src="https://friend.example/a.png"]`).count(), 1, `${mode}: trusted site`);
    assert.equal(await page.locator(`${scope} img[src*="tracker.example"]`).count(), 0, `${mode}: outside picture drawn`);
    assert.deepEqual(outside.filter(url => url.includes('tracker.example')), [], `${mode}: outside picture fetched`);
    const show = page.locator(`${scope} .slate-outside-show`);
    assert.equal(await page.locator(`${scope} img[src="http://asset.localhost:1/x.png"]`).count(), 1, `${mode}: this computer's file`);
    assert.equal(await show.count(), 1);
    assert.equal(await show.innerText(), 'Show picture from tracker.example');
    await show.click();
    await page.waitForSelector(`${scope} img[src="https://tracker.example/pixel.png"]`);
    assert.ok(outside.includes('https://tracker.example/pixel.png'), `${mode}: not fetched after the click`);
    assert.equal(await page.evaluate(() => window.editor.getMarkdown()), markdown, `${mode}: Markdown changed`);
    await page.close();
  }
  assert.deepEqual(errors, []);
  console.log('Outside content check passed.');
} finally {
  await browser.close();
  server.close();
}
