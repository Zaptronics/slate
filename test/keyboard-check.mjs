// Keyboard and writing (0.35.0, Obsidian release C). Serves this folder under the
// Content-Security-Policy Core sends with its pages, mounts Slate and checks, in Edit and Source:
// slash commands (Slate's own, the host's, Escape, not inside code or words), folding (keys,
// foldAll/unfoldAll, the text untouched), the word count (front matter left out, the selection,
// slate:stats), insertText and replaceRanges (one undo, slate:change, refused while read only).
// Run: npm run build, then node test/keyboard-check.mjs.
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
    window.changes = 0;
    window.stats = [];
    window.host = { suggest: async query => [{ name: 'Garden plan', detail: 'projects', kind: 'name' }].filter(row => row.name.toLowerCase().includes(query.toLowerCase())) };
    window.editor = await window.SlateMarkdownEditor.mount(document.getElementById('host'), {
      persist: false, persistSettings: false, workspaceMode: 'edit', showReadyToast: false, wikiHost: window.host,
    });
    window.editor.host.addEventListener('slate:change', () => { window.changes += 1; });
    window.editor.host.addEventListener('slate:stats', event => window.stats.push(event.detail));
  });
  assert.equal(await page.evaluate(() => window.editor.version), '0.38.0');

  const options = () => page.locator('.cm-tooltip-autocomplete li');
  const labels = () => options().evaluateAll(items => items.map(li => li.querySelector('.cm-completionLabel')?.textContent));
  const text = async () => (await page.evaluate(() => window.editor.getMarkdown())).replace(/\n+$/, '');
  async function fresh(markdown, mode) {
    await page.evaluate(async ([markdown, mode]) => {
      await window.editor.setReadOnly(false);
      await window.editor.setMarkdown(markdown);
      await window.editor.setWorkspaceMode(mode);
    }, [markdown, mode]);
    await page.locator('.cm-content').click();
    await page.keyboard.press('Control+End');
    if ((await page.evaluate(() => window.editor.getMarkdown())).endsWith('\n')) await page.keyboard.press('Backspace');
  }
  async function firstIs(label) {
    await page.waitForFunction(label => document.querySelector('.cm-tooltip-autocomplete li .cm-completionLabel')?.textContent === label, label);
    await page.waitForTimeout(40);
  }

  for (const mode of ['edit', 'source']) {
    // / at the start of a line lists Slate's commands; typing narrows; Enter puts it in.
    await fresh('# Note\n\n', mode);
    await page.keyboard.type('/');
    await options().first().waitFor();
    const all = await labels();
    for (const label of ['Heading 1', 'To-do', 'Callout', 'Table', 'Diagram', 'Dashboard card', 'Form field', 'Today', 'Link to note', 'Embed file']) {
      assert.ok(all.includes(label), `${mode}: / lists ${label} (${all})`);
    }
    await page.keyboard.type('tab');
    await firstIs('Table');
    await page.keyboard.press('Enter');
    assert.equal(await text(), '# Note\n\n| Column 1 | Column 2 |\n| --- | --- |\n|  |  |', `${mode}: /table`);
    await page.keyboard.type('Name');
    assert.ok((await text()).includes('| NameColumn 1 |'), `${mode}: the cursor lands in the first cell`);

    await fresh('', mode);
    await page.keyboard.type('/todo');
    await firstIs('To-do');
    await page.keyboard.press('Enter');
    await page.keyboard.type('Buy milk');
    assert.equal(await text(), '- [ ] Buy milk', `${mode}: /todo`);

    // A line command typed after words starts its own line.
    await fresh('Shopping ', mode);
    await page.keyboard.type('/h2');
    await firstIs('Heading 2');
    await page.keyboard.press('Enter');
    assert.equal(await text(), 'Shopping \n## ', `${mode}: /h2 after text`);

    // Inline: today's date, a highlight with the cursor inside.
    await fresh('Due ', mode);
    await page.keyboard.type('/today');
    await firstIs('Today');
    await page.keyboard.press('Enter');
    assert.match(await text(), /^Due \d{4}-\d{2}-\d{2}$/, `${mode}: /today`);
    await fresh('A ', mode);
    await page.keyboard.type('/highl');
    await firstIs('Highlight');
    await page.keyboard.press('Enter');
    await page.keyboard.type('key');
    assert.equal(await text(), 'A ==key==', `${mode}: /highlight`);

    // Link to note writes [[]] and opens the note suggestions.
    await fresh('See ', mode);
    await page.keyboard.type('/link');
    await firstIs('Link to note');
    await page.keyboard.press('Enter');
    await firstIs('Garden plan');
    await page.keyboard.press('Enter');
    assert.equal(await text(), 'See [[Garden plan]]', `${mode}: /link then a note`);

    // Not in a word, a path or code; Escape keeps what was typed.
    await fresh('and', mode);
    await page.keyboard.type('/or');
    await page.waitForTimeout(150);
    assert.equal(await options().count(), 0, `${mode}: and/or asks nothing`);
    await fresh('```\n', mode);
    await page.keyboard.type('/tab');
    await page.waitForTimeout(150);
    assert.equal(await options().count(), 0, `${mode}: no slash commands in code`);
    await fresh('', mode);
    await page.keyboard.type('/ta');
    await options().first().waitFor();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(80);
    assert.equal(await options().count(), 0);
    assert.equal(await text(), '/ta', `${mode}: Escape leaves /ta`);
    await fresh('', mode);
    await page.keyboard.type('/zzzz');
    await page.waitForTimeout(150);
    assert.equal(await options().count(), 0, `${mode}: no match, no list`);

    // The host's rows: a template whose text arrives later.
    await page.evaluate(() => window.editor.setSlashHost({
      commands: async query => [{ label: 'Template: Meeting', keywords: 'template', detail: 'Templates/Meeting.md', text: async () => { await new Promise(r => setTimeout(r, 30)); return '## Meeting\n\n- Who:\n'; }, block: true }],
    }));
    await fresh('Notes\n\n', mode);
    await page.keyboard.type('/meet');
    await firstIs('Template: Meeting');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.editor.getMarkdown().includes('## Meeting'));
    assert.equal(await text(), 'Notes\n\n## Meeting\n\n- Who:', `${mode}: a host row`);
    await page.evaluate(() => window.editor.setSlashHost(null));
  }

  // Folding: keys fold at the cursor; foldAll/unfoldAll; the text never changes.
  const folded = '# One\n\nText one.\n\n## One A\n\nMore.\n\n# Two\n\n- item\n  - child\n  - child 2\n- next\n\n```\n# not a heading\n```\n';
  for (const mode of ['edit', 'source']) {
    await page.evaluate(async ([markdown, mode]) => {
      await window.editor.setMarkdown(markdown);
      await window.editor.setWorkspaceMode(mode);
      window.editor.selectSourceRange(2, 2);
    }, [folded, mode]);
    await page.keyboard.press('Control+Shift+BracketLeft');
    await page.waitForTimeout(60);
    assert.equal(await page.locator('.cm-foldPlaceholder').count(), 1, `${mode}: Ctrl+Shift+[ folds # One`);
    assert.ok(!(await page.locator('.cm-content').innerText()).includes('Text one.'), `${mode}: the section is hidden`);
    assert.equal(await page.evaluate(() => window.editor.getMarkdown()), folded, `${mode}: folding leaves the text alone`);
    await page.keyboard.press('Control+Shift+BracketRight');
    await page.waitForTimeout(60);
    assert.equal(await page.locator('.cm-foldPlaceholder').count(), 0, `${mode}: Ctrl+Shift+] unfolds`);
    assert.equal(await page.evaluate(() => window.editor.foldAll()), true);
    await page.waitForTimeout(60);
    // # One, # Two and "- item" (its children); ## One A sits inside # One.
    const placeholders = await page.locator('.cm-foldPlaceholder').count();
    assert.ok(placeholders >= 2, `${mode}: foldAll folds the top sections (${placeholders})`);
    assert.equal(await page.evaluate(() => window.editor.unfoldAll()), true);
    await page.waitForTimeout(60);
    assert.equal(await page.locator('.cm-foldPlaceholder').count(), 0, `${mode}: unfoldAll`);
    // The list item alone.
    await page.evaluate(markdown => window.editor.selectSourceRange(markdown.indexOf('- item') + 2, markdown.indexOf('- item') + 2), folded);
    await page.keyboard.press('Control+Shift+BracketLeft');
    await page.waitForTimeout(60);
    const visible = await page.locator('.cm-content').innerText();
    assert.ok(!visible.includes('child 2') && visible.includes('next'), `${mode}: a list item folds its children only`);
    await page.evaluate(() => window.editor.unfoldAll());
  }
  await page.evaluate(() => window.editor.setPlainText(true, { fileName: 'notes.txt' }));
  assert.equal(await page.evaluate(() => window.editor.foldAll()), false, 'plain text does not fold');
  await page.evaluate(() => window.editor.setPlainText(false));

  // Word count: front matter left out; the selection; slate:stats.
  await page.evaluate(async () => {
    await window.editor.setMarkdown('---\ntitle: Many words here\ntags: [a, b]\n---\nHello brave new world, it’s 2026.\n');
    await window.editor.setWorkspaceMode('edit');
    window.stats = [];
  });
  let stats = await page.evaluate(() => window.editor.getStats());
  assert.equal(stats.words, 6, `words after front matter: ${JSON.stringify(stats)}`);
  assert.equal(stats.characters, 33);
  assert.equal(stats.selection, null);
  await page.evaluate(() => { const t = window.editor.getMarkdown(); const at = t.indexOf('brave'); window.editor.selectSourceRange(at, at + 'brave new'.length); });
  await page.waitForFunction(() => window.stats.some(s => s.selection?.words === 2));
  assert.match(await page.locator('#documentStats').innerText(), /^2 of 6 words · 9 of 33 characters$/);

  // insertText and replaceRanges are the person's edits: slate:change, one undo each.
  await page.evaluate(async () => {
    await window.editor.setMarkdown('Hello world\n');
    await window.editor.setWorkspaceMode('edit');
    window.editor.selectSourceRange(5, 5);
    window.changes = 0;
  });
  assert.equal(await page.evaluate(() => window.editor.insertText(', dear', { cursor: 1 })), true);
  await page.waitForFunction(() => window.changes > 0);
  assert.equal(await text(), 'Hello, dear world');
  assert.deepEqual(await page.evaluate(() => window.editor.getSourceSelection()), [6, 6], 'cursor placed');
  assert.equal(await page.evaluate(() => window.editor.replaceRanges([[0, 5, 'Howdy'], [12, 17, 'planet']])), true);
  assert.equal(await text(), 'Howdy, dear planet');
  assert.equal(await page.evaluate(() => window.editor.replaceRanges([[0, 5, 'a'], [3, 6, 'b']])), false, 'overlapping ranges refused');
  await page.locator('.cm-content').click();
  await page.keyboard.press('Control+z');
  assert.equal(await text(), 'Hello, dear world', 'one undo takes back a whole replace');
  await page.evaluate(() => window.editor.setReadOnly(true));
  assert.equal(await page.evaluate(() => window.editor.insertText('x')), false, 'read only refuses insertText');
  assert.equal(await page.evaluate(() => window.editor.replaceRanges([[0, 1, 'x']])), false, 'read only refuses replaceRanges');
  await page.evaluate(() => window.editor.setReadOnly(false));
  await page.evaluate(() => window.editor.setWorkspaceMode('preview'));
  assert.equal(await page.evaluate(() => window.editor.insertText('x')), false, 'Preview refuses insertText');

  assert.deepEqual(errors, []);
  assert.deepEqual(missing.filter(p => !p.startsWith('/maths/') && !p.startsWith('/languages/')), []);
  console.log('keyboard-check: all checks passed');
} finally {
  await browser?.close();
  server.close();
}
