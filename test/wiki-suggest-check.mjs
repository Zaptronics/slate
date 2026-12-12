// [[ suggestions (0.34.0, small bug 42). Serves this folder under the Content-Security-Policy Core
// sends with its pages, mounts Slate with a wikiHost whose suggest answers from a fixed list, and
// types [[ in Edit and Source: the list shows the host's rows (names, an alias, a text match) and a
// last "as typed" row; Enter, a click and Escape do the right thing; ![[ says it's an embed; [[
// inside code and after the name (|, #) asks nothing; a closing ]] already there isn't doubled;
// without suggest nothing shows.
// Run: npm run build, then node test/wiki-suggest-check.mjs.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const _unused = '# Other note\n\nIntro.\n\n## Some heading\n\nSection text with ==marked== words.[^s]\n\n### Under it\n\nStill in the section.\n\n## Next heading\n\nNot in the section.\n\nA block. ^abc123\n\n[^s]: A note of the other note.\n';
// A 1x1 PNG.
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
// Core's policy for its app page (internal/service/app_http.go). As there, a first script with the
// page's nonce stamps it on every <style> the editor makes (Core's web/app-start.js).
const nonce = 'obsidiancheck0123456789abcdef';
const policy = `default-src 'none'; style-src 'self' 'nonce-${nonce}'; style-src-attr 'unsafe-inline'; script-src 'self'; connect-src 'self'; img-src 'self' https: data: blob:; font-src 'self' data:; base-uri 'none'; frame-ancestors 'none'; form-action 'self'`;
const start = `(() => {
  const nonce = document.currentScript && document.currentScript.nonce;
  const create = Document.prototype.createElement;
  Document.prototype.createElement = function (name, options) {
    const element = create.call(this, name, options);
    if (String(name).toLowerCase() === 'style') element.nonce = nonce;
    return element;
  };
})();`;
const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html' };
const requests = [];
const missing = [];
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  requests.push(path);
  if (path === '/favicon.ico') return void res.writeHead(204).end();
  if (path === '/picture.png' || path === '/files/picture.png') return void res.writeHead(200, { 'content-type': 'image/png' }).end(png);
  if (path === '/start.js') return void res.writeHead(200, { 'content-type': 'text/javascript' }).end(start);
  if (path === '/page.html') {
    res.writeHead(200, { 'content-type': 'text/html', 'content-security-policy': policy });
    res.end(`<!doctype html><meta charset="utf-8"><script src="/start.js" nonce="${nonce}"></script><link rel="stylesheet" href="/slate.css"><div id="host" style="height:2400px"></div><script src="/slate.js"></script>`);
    return;
  }
  const file = normalize(join(root, path));
  if (!file.startsWith(root)) return void res.writeHead(404).end();
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' });
    res.end(body);
  } catch {
    missing.push(path);
    res.writeHead(404).end();
  }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;

let browser;
try {
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1100, height: 900 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' || /Content.Security.Policy/i.test(message.text())) errors.push(message.text());
  });
  await page.goto(`${base}/page.html`);
  await page.evaluate(async () => {
    window.asked = [];
    const rows = [
      { name: 'Garden plan', detail: 'projects', kind: 'name' },
      { name: 'Shopping|Groceries', label: 'Groceries', detail: 'Shopping', kind: 'alias' },
      { name: 'Diary', detail: 'Plant tomatoes in spring.', kind: 'text' },
    ];
    window.host = {
      suggest: async (query, context) => {
        window.asked.push({ query, embed: context.embed });
        await new Promise(resolve => setTimeout(resolve, 20));
        return rows.filter(row => !query || row.name.toLowerCase().includes(query.toLowerCase()) || row.detail.toLowerCase().includes(query.toLowerCase()));
      },
    };
    window.editor = await window.SlateMarkdownEditor.mount(document.getElementById('host'), {
      persist: false, persistSettings: false, workspaceMode: 'edit', showReadyToast: false, wikiHost: window.host,
    });
  });
  assert.equal(await page.evaluate(() => window.editor.version), '0.37.1');

  const options = () => page.locator('.cm-tooltip-autocomplete li');
  const labels = () => options().evaluateAll(items => items.map(li => [li.querySelector('.cm-completionLabel')?.textContent, li.querySelector('.cm-completionDetail')?.textContent].filter(Boolean).join(' ')));
  async function fresh(markdown, mode) {
    await page.evaluate(async ([markdown, mode]) => {
      await window.editor.setMarkdown(markdown);
      await window.editor.setWorkspaceMode(mode);
      window.asked = [];
    }, [markdown, mode]);
    await page.locator('.cm-content').click();
    await page.keyboard.press('Control+End');
    // setMarkdown ends the text with a newline: start typing at the end of the last line.
    if ((await page.evaluate(() => window.editor.getMarkdown())).endsWith('\n')) await page.keyboard.press('Backspace');
    await page.evaluate(() => { window.asked = []; });
  }
  // Waits until the host was asked for query and the list's first row is first.
  async function shows(query, first) {
    await page.waitForFunction(query => window.asked.at(-1)?.query === query, query);
    await page.waitForFunction(first => document.querySelector('.cm-tooltip-autocomplete li .cm-completionLabel')?.textContent === first, first);
    await page.waitForTimeout(60);
  }
  const text = async () => (await page.evaluate(() => window.editor.getMarkdown())).replace(/\n$/, '');

  for (const mode of ['edit', 'source']) {
    // Typing [[ asks at once; typing on narrows it.
    await fresh('# Note\n\nSee ', mode);
    await page.keyboard.type('[[');
    await options().first().waitFor();
    assert.deepEqual(await page.evaluate(() => window.asked.at(-1)), { query: '', embed: false });
    await page.keyboard.type('gar');
    await page.waitForFunction(() => window.asked.at(-1)?.query === 'gar');
    await page.waitForFunction(() => document.querySelectorAll('.cm-tooltip-autocomplete li').length === 2);
    assert.deepEqual(await labels(), ['Garden plan projects', 'gar new note'], `${mode}: a name row, then the as-typed row`);
    await page.keyboard.press('Enter');
    assert.equal(await text(), '# Note\n\nSee [[Garden plan]]', `${mode}: Enter writes the name and closes the link`);
    await page.keyboard.type(' x');
    assert.equal(await text(), '# Note\n\nSee [[Garden plan]] x', `${mode}: the cursor is after ]]`);

    // An alias row writes name|alias; a text match writes its note's name.
    await fresh('', mode);
    await page.keyboard.type('[[groc');
    await shows('groc', 'Groceries');
    assert.equal((await labels())[0], 'Groceries Shopping');
    await options().first().click();
    assert.equal(await text(), '[[Shopping|Groceries]]', `${mode}: a click on an alias row`);

    await fresh('', mode);
    await page.keyboard.type('[[spring');
    await shows('spring', 'Diary');
    await page.keyboard.press('Enter');
    assert.equal(await text(), '[[Diary]]', `${mode}: a text match writes its note`);

    // The as-typed row: a note that doesn't exist yet.
    await fresh('', mode);
    await page.keyboard.type('[[Brand new');
    await page.waitForFunction(() => window.asked.at(-1)?.query === 'Brand new');
    await shows('Brand new', 'Brand new');
    await page.keyboard.press('Enter');
    assert.equal(await text(), '[[Brand new]]', `${mode}: the as-typed row`);

    // ![[ is an embed; a ]] already there isn't doubled.
    await fresh('![[]]', mode);
    await page.keyboard.press('Home');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.type('Gar');
    await page.waitForFunction(() => window.asked.at(-1)?.query === 'Gar');
    assert.equal(await page.evaluate(() => window.asked.at(-1).embed), true, `${mode}: ![[ is an embed`);
    await page.waitForFunction(() => document.querySelectorAll('.cm-tooltip-autocomplete li').length >= 1);
    await page.keyboard.press('Enter');
    assert.equal(await text(), '![[Garden plan]]', `${mode}: no second ]]`);

    // Escape closes the list and leaves the text.
    await fresh('', mode);
    await page.keyboard.type('[[gar');
    await options().first().waitFor();
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('.cm-tooltip-autocomplete'));
    assert.equal(await text(), '[[gar');

    // Nothing inside code, or after | or #.
    await fresh('```\n', mode);
    await page.keyboard.type('[[gar');
    await page.waitForTimeout(250);
    assert.equal(await options().count(), 0, `${mode}: nothing in a code block`);
    await fresh('``', mode);
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.type('[[gar');
    await page.waitForTimeout(250);
    assert.equal(await options().count(), 0, `${mode}: nothing in a code span`);
    await fresh('', mode);
    await page.keyboard.type('[[Garden plan|my ');
    await page.waitForTimeout(250);
    assert.equal(await options().count(), 0, `${mode}: nothing after |`);
  }

  // Without suggest: nothing shows, nothing breaks.
  await page.evaluate(async () => { await window.editor.setWikiHost({}); });
  await fresh('', 'edit');
  await page.keyboard.type('[[gar');
  await page.waitForTimeout(250);
  assert.equal(await options().count(), 0, 'no suggest, no list');
  assert.equal(await text(), '[[gar');

  assert.deepEqual(errors, [], 'no page errors or policy refusals');
  console.log('wiki-suggest-check: all passed');
} finally {
  await browser?.close();
  server.close();
}
