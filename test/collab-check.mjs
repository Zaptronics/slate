// Live editing (0.32.0): two editors (two pages; Slate mounts one per page) share a document through an authority that
// takes changes only on its current version, as Metatrash's live documents do. Checks: both
// start from the authority's text exactly; changes made at the same time in both converge
// once each sends, is refused, receives the other's and sends again; remote changes don't
// count as the person's own input (slate:change says remote) and can't be undone by them;
// other people's cursors draw with their names; stopCollab ends it.
// Run: npm run build, then node test/collab-check.mjs (CHROME=/path/to/chrome to pick a browser).
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html' };
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (path === '/favicon.ico') return void res.writeHead(204).end();
  if (path === '/page.css') return void res.writeHead(200, { 'content-type': 'text/css' }).end('html, body { margin: 0; } #host { height: 100vh; }');
  if (path === '/page.html') {
    res.writeHead(200, { 'content-type': 'text/html', 'content-security-policy': "script-src 'self'; style-src 'self'" });
    res.end('<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/slate.css"><link rel="stylesheet" href="/page.css"><div id="host"></div><script src="/slate.js"></script><script src="/test/collab-page.js"></script>');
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

let browser;
try {
  browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const errors = [];
  const open = async () => {
    const page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error' && !/style-src|inline style/i.test(message.text())) errors.push(message.text()); });
    await page.goto(`${base}/page.html`);
    await page.evaluate(() => window.ready);
    return page;
  };
  const alice = await open();
  const bob = await open();

  // The authority, as Metatrash keeps it: changes in order, taken only on the current version.
  const authority = { version: 0, updates: [] };
  const send = async page => {
    const { version, updates } = await page.evaluate(() => window.editor.getSendableUpdates());
    if (!updates.length) return 'nothing';
    if (version !== authority.version) return 'refused';
    authority.updates.push(...updates);
    authority.version += updates.length;
    return 'taken';
  };
  const receive = page => page.evaluate(async updates => {
    const { version } = window.editor.getSendableUpdates();
    return window.editor.receiveUpdates(updates.slice(version));
  }, authority.updates);

  // Slate takes the authority's text exactly (setMarkdown would add a blank line at the end).
  const start = '# Plan\n\nOne\nTwo\nThree';
  for (const [page, id] of [[alice, 'alice'], [bob, 'bob']]) {
    const got = await page.evaluate(async ([start, id]) => {
      const clientID = await window.editor.startCollab({ text: start, version: 0, clientID: id });
      return [clientID, window.editor.getMarkdown(), window.editor.isCollab()];
    }, [start, id]);
    assert.deepEqual(got, [id, start, true]);
  }

  // Both type at once: Alice at the end of "One", Bob at the end of "Three".
  const type = async (page, at, text) => {
    await page.click('.cm-content');
    await page.evaluate(at => window.editor.selectSourceRange(at, at), at);
    await page.keyboard.type(text);
  };
  await type(alice, start.indexOf('One') + 3, ' (Alice)');
  await type(bob, start.length, ' (Bob)');
  // Typing adds Slate's blank line at the end; that is a change of Bob's like any other.

  assert.equal(await send(alice), 'taken');
  assert.equal(await send(bob), 'refused');
  await receive(bob);
  assert.equal(await send(bob), 'taken');
  await receive(alice);
  await receive(bob);

  const texts = [];
  for (const page of [alice, bob]) {
    const got = await page.evaluate(() => [window.editor.getMarkdown(), window.editor.getSendableUpdates()]);
    texts.push(got[0]);
    assert.deepEqual([got[1].version, got[1].updates.length], [authority.version, 0], 'everything sent and received');
  }
  assert.equal(texts[0], texts[1], 'both editors converge');
  assert.ok(texts[0].includes('One (Alice)\nTwo\nThree') && texts[0].includes(' (Bob)'), texts[0]);

  // Remote changes are announced as remote, and Undo in Bob's editor takes back only Bob's typing.
  const events = await bob.evaluate(() => window.events);
  assert.ok(events.includes(true) && events.includes(false), `Bob heard both kinds: ${JSON.stringify(events)}`);
  await bob.click('.cm-content');
  await bob.keyboard.press('Control+z');
  const afterUndo = await bob.evaluate(() => window.editor.getMarkdown());
  assert.ok(afterUndo.includes('(Alice)') && !afterUndo.includes('(Bob)'), `undo: ${afterUndo}`);

  // Other people's cursors show with their names.
  await alice.evaluate(() => window.editor.setRemoteCursors([{ clientID: 'bob', name: 'Bob', anchor: 2, head: 6 }]));
  const caret = await alice.evaluate(() => {
    const label = document.querySelector('.cm-slate-remote-name');
    const selection = document.querySelector('.cm-slate-remote-selection');
    return [label?.textContent, selection?.textContent, getComputedStyle(selection).backgroundColor !== 'rgba(0, 0, 0, 0)', getComputedStyle(label).position];
  });
  assert.deepEqual(caret, ['Bob', 'Plan', true, 'absolute']);

  // stopCollab ends it: nothing more is collected and the cursors go.
  await alice.evaluate(() => window.editor.stopCollab());
  assert.equal(await alice.evaluate(() => [window.editor.isCollab(), window.editor.getSendableUpdates().updates.length, document.querySelectorAll('.cm-slate-remote-name').length].join()), 'false,0,0');

  assert.deepEqual(errors, []);
  console.log('collab-check: all passed');
} finally {
  await browser?.close();
  server.close();
}
