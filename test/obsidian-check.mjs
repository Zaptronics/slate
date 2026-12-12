// Obsidian Markdown (0.33.0). Serves this folder over HTTP under the Content-Security-Policy Core
// sends with its pages, opens test/obsidian-sample.md and checks it in Preview, Edit, Source and
// print: callouts (kinds, titles, folding), ==highlights==, ~~strikethrough~~, %%comments%%,
// footnotes (numbers, the list at the end, Document Nav), maths drawn by KaTeX from maths/ (fetched
// only once a note has maths), heading and block links, embeds (with and without a wikiHost) and
// #tags. Then hostile input: nothing it writes may run or reach a page attribute unescaped.
// Run: npm run build, then node test/obsidian-check.mjs.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const sample = (await readFile(join(root, 'test/obsidian-sample.md'), 'utf8')).replace(/\r\n?/g, '\n');
const otherNote = '# Other note\n\nIntro.\n\n## Some heading\n\nSection text with ==marked== words.[^s]\n\n### Under it\n\nStill in the section.\n\n## Next heading\n\nNot in the section.\n\nA block. ^abc123\n\n[^s]: A note of the other note.\n';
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
  page.on('dialog', dialog => { errors.push(`dialog: ${dialog.message()}`); void dialog.dismiss(); });
  await page.goto(`${base}/page.html`);
  await page.evaluate(async () => {
    window.tags = [];
    document.getElementById('host').addEventListener('slate:tag', event => window.tags.push(event.detail.tag));
    window.editor = await window.SlateMarkdownEditor.mount(document.getElementById('host'), {
      persist: false, persistSettings: false, workspaceMode: 'preview', showReadyToast: false, interactiveTasks: true,
    });
  });
  assert.equal(await page.evaluate(() => window.editor.version), '0.38.0');

  const pane = '#previewPane';
  async function render(markdown, mode = 'preview') {
    await page.evaluate(async ([markdown, mode]) => {
      await window.editor.setMarkdown(markdown);
      await window.editor.setWorkspaceMode(mode);
    }, [markdown, mode]);
  }

  // A note with no maths fetches nothing from maths/.
  await render('# Plain\n\nNo maths here, $5 and $10.\n');
  assert.equal(requests.filter(path => path.startsWith('/maths/')).length, 0, 'maths/ is fetched only for a note with maths');

  // ---- Preview, without a wikiHost ----
  await render(sample);
  // Preview keeps spaces next to inline elements as no-break spaces.
  const visible = async selector => (await page.locator(selector).innerText()).replace(/\u00a0/g, ' ');
  const text = await visible(pane);

  // Highlights, strikethrough, comments.
  assert.deepEqual(await page.locator(`${pane} mark`).allInnerTexts(), ['highlighted text', 'highlighted', 'marked']);
  assert.deepEqual(await page.locator(`${pane} del`).allInnerTexts(), ['struck text']);
  assert.doesNotMatch(text, /hidden comment|whole comment block|%%/, 'comments never show in Preview');
  assert.doesNotMatch(text, /ID\.\s*\^para1|\[\^1\]|\[\^named\]|\^\[/, 'block IDs and footnote markup never show');

  // Tags.
  assert.deepEqual(await page.locator(`${pane} .slate-tag`).evaluateAll(tags => tags.map(tag => tag.dataset.tag)), ['project', 'area/home']);
  assert.match(text, /Not tags: #123, a link with a hash, #code and a heading-like word#inside\./);

  // Callouts: kinds, titles, folding. An ordinary quote stays a quote.
  const callouts = page.locator(`${pane} .slate-callout`);
  assert.deepEqual(await callouts.evaluateAll(list => list.map(callout => [
    callout.tagName, callout.dataset.callout, callout.dataset.calloutType, callout.dataset.calloutFold ?? '',
    callout.tagName === 'DETAILS' ? callout.open : null,
    callout.querySelector('.slate-callout-title').textContent.trim(),
  ])), [
    ['DIV', 'note', 'note', '', null, 'Note'],
    ['DIV', 'tip', 'tip', '', null, 'Keep this in mind'],
    ['DETAILS', 'warning', 'warning', 'closed', false, 'Folded until opened'],
    ['DETAILS', 'question', 'faq', 'open', true, 'Open but foldable'],
    ['DIV', 'note', 'unheardof', '', null, 'An unknown kind looks like a note'],
    ['DIV', 'important', 'important', '', null, 'Important'],
  ]);
  assert.equal(await page.locator(`${pane} .slate-callout[data-callout="tip"] .slate-callout-title strong`).textContent(), 'this');
  assert.equal(await page.locator(`${pane} .slate-callout[data-callout="question"] li`).count(), 2);
  assert.equal(await page.locator(`${pane} blockquote`).count(), 1, 'the ordinary quote');
  assert.equal(await page.locator(`${pane} .slate-callout .slate-callout-icon`).count(), 6);
  const folded = page.locator(`${pane} details.slate-callout[data-callout="warning"]`);
  assert.equal(await folded.locator('.slate-callout-content').isVisible(), false, 'a folded callout hides its body');
  await folded.locator('summary').click();
  assert.equal(await folded.evaluate(details => details.open), true, 'clicking the title opens it');
  assert.equal(await folded.locator('.slate-callout-content').isVisible(), true);
  const colours = await callouts.evaluateAll(list => list.map(callout => getComputedStyle(callout).borderLeftColor));
  assert.equal(new Set(colours).size, 5, 'each kind has its own colour (the unknown kind takes the note colour)');

  // Footnotes: numbered by first mention, a missing one stays text, the list at the end.
  assert.deepEqual(await page.locator(`${pane} .slate-footnote-ref`).allTextContents(), ['1', '2', '3', '1', '2']);
  assert.match(text, /and \[\^missing\] has no definition/);
  const notes = page.locator(`${pane} > .slate-footnotes li`);
  assert.equal(await notes.count(), 3);
  assert.deepEqual((await notes.allInnerTexts()).map(note => note.replace(/\s+/g, ' ').trim()),
    ['The first footnote. ↩', 'A named footnote that carries on here. ↩', 'Inline notes are numbered too. ↩']);
  assert.equal(await page.locator(`${pane} .live-block.is-footnote-definition`).evaluateAll(blocks => blocks.every(block => getComputedStyle(block).display === 'none')), true);
  assert.equal(await page.locator(`${pane} .slate-footnote-ref a`).first().getAttribute('title'), 'The first footnote.');
  await page.locator(`${pane} .slate-footnote-ref a`).nth(1).click();
  await page.waitForFunction(() => document.querySelector('#previewPane > .slate-footnotes li[data-footnote="2"]')?.classList.contains('slate-flash'));
  await page.locator(`${pane} > .slate-footnotes li[data-footnote="2"] .slate-footnote-back`).click();
  await page.waitForFunction(() => document.querySelectorAll('#previewPane .slate-footnote-ref')[1]?.classList.contains('slate-flash')
    || document.querySelectorAll('#previewPane .slate-footnote-ref a')[1]?.classList.contains('slate-flash'));

  // Maths: drawn by KaTeX; prices stay text.
  await page.waitForFunction(() => document.querySelectorAll('#previewPane .slate-maths[data-maths-drawn="true"] .katex').length === 2, null, { timeout: 15000 });
  assert.equal(await page.locator(`${pane} .slate-maths .katex-display`).count(), 1, 'one display equation');
  assert.match(text, /prices like \$5 and \$10 stay text/);
  assert.equal(requests.filter(path => path === '/maths/maths.js').length, 1);
  assert.equal(requests.filter(path => path === '/maths/maths.css').length, 1);
  assert.equal(await page.locator('link[data-slate-maths]').count(), 1, 'the maths stylesheet is added once');
  const mathsFont = await page.evaluate(() => getComputedStyle(document.querySelector('#previewPane .katex .mathnormal')).fontFamily);
  assert.match(mathsFont, /KaTeX_Math/);
  await page.waitForFunction(() => document.fonts.check('italic 16px KaTeX_Math'));

  // Links: other notes keep .wiki-link (the host opens them); same-note anchors are Slate's.
  const wiki = page.locator(`${pane} .wiki-link`);
  assert.deepEqual(await wiki.evaluateAll(links => links.map(link => [link.dataset.noteName, link.dataset.anchor ?? '', link.innerText])), [
    ['Other note', '', 'Other note'],
    ['Other note', '#Some heading', 'Other note › Some heading'],
    ['Other note', '#^abc123', 'Aliased block link'],
    ['Other note', '#Some heading', 'Other note › Some heading'],
    ['report.pdf', '', 'report.pdf'],
  ]);
  const anchors = page.locator(`${pane} .slate-anchor-link`);
  assert.deepEqual(await anchors.evaluateAll(links => links.map(link => [link.dataset.anchor, link.innerText, link.classList.contains('wiki-link')])),
    [['#Links', 'Links', false], ['#^para1', '^para1', false]]);
  assert.equal(await page.locator(`${pane} [data-block-id="para1"]`).count(), 1);
  assert.match(await page.locator(`${pane} [data-block-id="para1"]`).innerText(), /^A paragraph with a block ID\.\s*$/);
  await anchors.nth(1).click();
  // Like Document Nav, the block it names scrolls into view and is marked for a moment.
  await page.waitForFunction(() => document.querySelector('#previewPane [data-block-id="para1"]')?.closest('.live-block')?.classList.contains('outline-target'));
  assert.equal(await page.evaluate(() => window.editor.revealAnchor('#links')), true, 'headings match in any case');
  assert.equal(await page.evaluate(() => window.editor.revealAnchor('#Nowhere')), false);

  // Embeds without a host: the picture's own relative address, a note embed is a link only.
  await page.waitForFunction(() => document.querySelector('#previewPane img.slate-wiki-image')?.complete);
  const picture = page.locator(`${pane} img.slate-wiki-image`);
  assert.equal(await picture.getAttribute('src'), 'picture.png');
  assert.equal(await picture.getAttribute('width'), '200');
  assert.equal(await picture.evaluate(img => img.naturalWidth), 1);
  assert.equal(await page.locator(`${pane} .slate-note-embed.is-link-only`).count(), 1);
  assert.equal(await page.locator(`${pane} .slate-file-embed[data-embed-kind="pdf"]`).count(), 1);

  // Tags tell the host (slate:tag).
  await page.locator(`${pane} .slate-tag`).first().click();
  assert.deepEqual(await page.evaluate(() => window.tags), ['project']);

  // A table keeps its footnote number and highlight.
  assert.equal(await page.locator(`${pane} table mark`).textContent(), 'marked');
  assert.equal(await page.locator(`${pane} table .slate-footnote-ref`).textContent(), '2');

  // Document Nav: a Footnotes entry and getOutline().footnotes.
  const outline = await page.evaluate(() => window.editor.getOutline());
  assert.deepEqual(outline.footnotes, { count: 3, line: sample.split('\n').indexOf('[^1]: The first footnote.') });
  const titles = nodes => nodes.flatMap(node => [node.title, ...titles(node.children)]);
  assert.deepEqual(titles(outline.headings), ['Obsidian sample', 'Links']);
  assert.equal(await page.locator('.outline-footnotes button[data-footnotes]').count(), 1, 'Document Nav lists the footnotes');

  // ---- Preview, with a wikiHost ----
  await page.evaluate(async otherNote => {
    window.reads = [];
    await window.editor.setWikiHost({
      resolve: async (name, kind) => (name === 'picture.png' ? `/files/${encodeURIComponent(name)}` : ''),
      read: async name => {
        window.reads.push(name);
        return name === 'Other note' ? otherNote : null;
      },
    });
  }, otherNote);
  await page.waitForFunction(() => document.querySelector('#previewPane img.slate-wiki-image')?.getAttribute('src') === '/files/picture.png');
  const embed = page.locator(`${pane} .slate-note-embed`);
  await page.waitForFunction(() => /Section text/.test(document.querySelector('#previewPane .slate-note-embed-content')?.textContent || ''));
  const embedText = await embed.locator('.slate-note-embed-content').innerText();
  assert.match(embedText, /Some heading[\s\S]*Section text with marked words\.[\s\S]*Under it[\s\S]*Still in the section\./);
  assert.doesNotMatch(embedText, /Intro|Next heading|Not in the section/);
  assert.equal(await embed.locator('mark').textContent(), 'marked');
  assert.deepEqual(await page.evaluate(() => window.reads), ['Other note']);
  // The embedded part numbers its own footnotes and lists them in its box.
  assert.deepEqual(await embed.locator('.slate-footnote-ref').allInnerTexts(), ['1']);
  assert.deepEqual((await embed.locator('.slate-footnotes li').allInnerTexts()).map(note => note.replace(/\s+/g, ' ').trim()), ['A note of the other note. ↩']);
  await embed.locator('.slate-footnote-ref a').click();
  await page.waitForFunction(() => document.querySelector('#previewPane .slate-note-embed .slate-footnotes li[data-footnote="1"]')?.classList.contains('slate-flash'));
  assert.equal(await page.locator(`${pane} > .slate-footnotes li[data-footnote="1"]`).evaluate(note => note.classList.contains('slate-flash')), false, 'not the page’s own footnote 1');

  // A note that embeds itself stops.
  await page.evaluate(() => window.editor.setWikiHost({
    resolve: async () => '',
    read: async name => (name === 'Loop' ? '# Loop\n\n![[Loop]]\n' : null),
  }));
  await render('![[Loop]]\n\n![[Gone]]\n\n![[Loop#Nowhere]]\n');
  await page.waitForFunction(() => document.querySelectorAll('#previewPane .slate-note-embed-note').length >= 3);
  const embedNotes = await page.locator(`${pane} .slate-note-embed-note`).allTextContents();
  assert.ok(embedNotes.includes('Not shown here: the notes embed each other.'), embedNotes.join(' | '));
  assert.ok(embedNotes.includes('This note can’t be shown.'));
  assert.ok(embedNotes.includes('That heading or block isn’t in the note.'));
  await page.evaluate(() => window.editor.setWikiHost(null));

  // A Markdown card's text: callouts, maths and highlights, and footnotes of its own.
  await page.evaluate(() => window.editor.setCardHost({ async query() { return { rows: [] }; }, async read() { return { text: '' }; } }));
  await render("# Board\n\n```card\ntitle: Notes\n---\n> [!tip] In a card\n> With $x^2$, ==this== and a note[^1].\n\n[^1]: The card's note.\n```\n\nText[^1].\n\n[^1]: The page's note.\n");
  const card = page.locator(`${pane} .slate-card`);
  await page.waitForFunction(() => document.querySelector('#previewPane .slate-card .slate-callout .katex'), null, { timeout: 15000 });
  assert.equal(await card.locator('.slate-callout[data-callout="tip"] mark').innerText(), 'this');
  assert.deepEqual((await card.locator('.slate-footnotes li').allInnerTexts()).map(note => note.replace(/\s+/g, ' ').trim()), ['The card’s note. ↩'.replace('’', "'")]);
  assert.deepEqual((await page.locator(`${pane} > .slate-footnotes li`).allInnerTexts()).map(note => note.replace(/\s+/g, ' ').trim()), ["The page's note. ↩"]);
  await page.evaluate(() => window.editor.setCardHost(null));

  // ---- Print: folded callouts open, comments stay hidden, the footnotes print ----
  await render(sample);
  await page.emulateMedia({ media: 'print' });
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
  assert.equal(await page.locator(`${pane} details.slate-callout:not([open])`).count(), 0, 'every callout prints open');
  assert.equal(await page.locator(`${pane} .slate-footnotes`).isVisible(), true);
  assert.doesNotMatch(await page.locator(pane).innerText(), /hidden comment|whole comment block/);
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await page.emulateMedia({ media: 'screen' });
  assert.equal(await page.locator(`${pane} details.slate-callout[data-callout="warning"]`).evaluate(details => details.open), false, 'it folds again after printing');

  // ---- Edit ----
  await render(sample, 'edit');
  await page.waitForTimeout(300);
  const content = '.cm-content';
  assert.equal(await page.locator(`${content} .cm-slate-block.cm-slate-callout`).count(), 6, 'six callouts drawn in Edit');
  assert.equal(await page.locator(`${content} .cm-slate-block.cm-slate-callout details.slate-callout`).count(), 2);
  assert.deepEqual(await page.locator(`${content} .cm-line .cm-slate-footnote-ref`).allTextContents(), ['1', '2', '3', '1']);
  assert.deepEqual(await page.locator(`${content} .cm-slate-tag`).evaluateAll(tags => tags.map(tag => tag.dataset.tag)), ['project', 'area/home']);
  assert.equal(await page.locator(`${content} .cm-slate-wiki`).count(), 5);
  assert.equal(await page.locator(`${content} .cm-slate-wiki.slate-anchor-link`).count(), 2);
  assert.equal(await page.locator(`${content} .cm-slate-comment-line`).count(), 4);
  assert.equal(await page.locator(`${content} .cm-slate-footnote-def`).count(), 3);
  await page.waitForFunction(() => document.querySelectorAll('.cm-content .slate-maths[data-maths-drawn="true"] .katex').length === 2, null, { timeout: 15000 });
  const marked = await page.evaluate(() => {
    const walker = document.createTreeWalker(document.querySelector('.cm-content'), NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.textContent === 'highlighted text') return getComputedStyle(node.parentElement).backgroundColor;
    }
    return null;
  });
  assert.ok(marked && marked !== 'rgba(0, 0, 0, 0)', `a highlight has a background in Edit (${marked})`);
  assert.equal(await page.locator(`${content} .cm-slate-block.cm-slate-table .slate-footnote-ref`).textContent(), '2', 'a table in Edit keeps the document numbers');
  // Clicking into a callout shows its source.
  await page.locator(`${content} .cm-slate-block.cm-slate-callout`).first().click({ position: { x: 200, y: 40 } });
  await page.waitForFunction(() => [...document.querySelectorAll('.cm-content .cm-line')].some(line => line.textContent.includes('[!note]')));
  // Ctrl+click on a tag tells the host; the text stays as it is.
  await page.evaluate(() => { window.tags = []; });
  await page.locator(`${content} .cm-slate-tag`).first().click({ modifiers: ['Control'] });
  assert.deepEqual(await page.evaluate(() => window.tags), ['project']);
  assert.equal(await page.evaluate(() => window.editor.getMarkdown()), sample, 'Edit changes nothing by drawing');

  // ---- Source ----
  await render(sample, 'source');
  assert.equal(await page.locator(`${content} .cm-slate-block`).count(), 0, 'Source draws no blocks');
  assert.equal(await page.evaluate(() => window.editor.getMarkdown()), sample);

  // ---- Hostile input ----
  const hostile = [
    '==<img src=x onerror="window.hit=1">== and ~~<script>window.hit=2</script>~~',
    '$<img src=x onerror="window.hit=3">$ and $\\href{javascript:window.hit=4}{click}$ and $\\url{javascript:x}$',
    '[[x" onmouseover="window.hit=5]] [[a<b>c|d<i>e</i>]] [[#"><img src=x onerror=window.hit=6>]]',
    '![[javascript:window.hit=7]] ![[pic.png|"><img src=x onerror=window.hit=8>]] ![[" onerror="window.hit=9.png]]',
    '#tag"onmouseover=x [^x"y]: and ^[<img src=x onerror="window.hit=10">]',
    '',
    '> [!note"><img src=x onerror=window.hit=11>] title <img src=x onerror="window.hit=12">',
    '> body',
    '',
    '> [!tip] <script>window.hit=13</script>',
    '',
    '[^x"y]: <img src=x onerror="window.hit=14">',
    '',
    '$$',
    '\\href{javascript:window.hit=15}{x} </div><img src=x onerror=window.hit=16>',
    '$$',
    '',
  ].join('\n');
  for (const mode of ['preview', 'edit']) {
    await render(hostile, mode);
    await page.waitForTimeout(800);
    const scope = mode === 'preview' ? pane : content;
    assert.equal(await page.evaluate(() => window.hit), undefined, `${mode}: nothing ran`);
    assert.equal(await page.locator(`${scope} img[onerror], ${scope} script, ${scope} [onmouseover]`).count(), 0, `${mode}: no live attributes`);
    assert.equal(await page.locator(`${scope} a[href^="javascript" i], ${scope} img[src^="javascript" i]`).count(), 0, `${mode}: no javascript: addresses`);
  }

  // The hostile note's pictures don't exist: their names arrive as addresses, never as markup.
  assert.deepEqual([...new Set(missing)], ['/pic.png', '/" onerror="window.hit=9.png']);
  assert.deepEqual(errors.filter(error => !/^Failed to load resource: .* 404/.test(error)), []);
  console.log('Obsidian Markdown check passed.');
} finally {
  await browser?.close();
  server.close();
}
