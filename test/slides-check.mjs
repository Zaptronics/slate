// Slides (0.39.0, Obsidian release H). Checks splitSlides (where a note breaks into slides) and,
// in Chromium, present(): it opens at the cursor's slide, shows one slide at a time drawn like
// Preview, moves with the keys and the bar, fits a long slide, and Escape ends it with the event.
// Run: npm ci, then node test/slides-check.mjs (Playwright's Chromium, or SLATE_CHROMIUM=path).
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { slideAt, splitSlides } from '../src/slides.js';

const root = dirname(dirname(fileURLToPath(import.meta.url)));

// ---- Where a note breaks --------------------------------------------------------------------
const note = [
  '---', 'title: Talk', '---',          // 0-2 front matter: never a slide
  '', '# One', '', 'Hello',            // 3-6
  '', '---', '',                       // 7-9 a break
  '## Two', 'Setext under text', '---', // 10-12: --- under text is a heading underline, not a break
  '', '```', '', '---', '', '```',     // 13-18: --- in a fence never splits
  '', '---', '', '---', '',            // 19-23: two breaks in a row leave no empty slide
  '# Three', '',                       // 24-25
].join('\n');
const slides = splitSlides(note);
assert.deepEqual(slides.map(s => s.line), [4, 10, 24], 'slides start after front matter, breaks need a blank line before');
assert.equal(slides[0].source, '# One\n\nHello');
assert.ok(slides[1].source.includes('Setext under text\n---') && slides[1].source.includes('```\n\n---\n\n```'), 'setext and fenced --- stay in the slide');
assert.equal(slideAt(slides, 0), 0);
assert.equal(slideAt(slides, 12), 1);
assert.equal(slideAt(slides, 30), 2);
assert.deepEqual(splitSlides('Just text').map(s => s.source), ['Just text'], 'no break: one slide');
assert.deepEqual(splitSlides('---\n\nA\n\n---\n\nB').map(s => s.source), ['B'], '--- at the very top with a closing --- is front matter, as Preview reads it');
assert.deepEqual(splitSlides('---\n\nA').map(s => s.source), ['A'], 'an unclosed --- at the top is just a break');
assert.deepEqual(splitSlides(''), [], 'nothing to show');

// ---- present() in Chromium ------------------------------------------------------------------
const directory = mkdtempSync(join(tmpdir(), 'slate-slides-'));
const bundle = join(directory, 'slate.js');
await build({ entryPoints: [join(root, 'src/slate.js')], bundle: true, format: 'iife', target: 'es2020', outfile: bundle, logLevel: 'error' });
const html = join(directory, 'page.html');
writeFileSync(html, `<!doctype html><meta charset="utf-8">
<link rel="stylesheet" href="${pathToFileURL(join(root, 'slate.css')).href}">
<div id="host" style="height:700px"></div>
<script src="${pathToFileURL(bundle).href}"></script>`);

const talk = ['# Welcome', '', 'Intro **bold**', '', '---', '', '## Second', '', '- a', '- b', '', '---', '', '## Long', '',
  ...Array.from({ length: 60 }, (_, i) => `Line ${i + 1}\n`), ''].join('\n');

let browser;
try {
  browser = await chromium.launch(process.env.SLATE_CHROMIUM ? { executablePath: process.env.SLATE_CHROMIUM } : {});
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(pathToFileURL(html).href);
  await page.evaluate(async talk => {
    window.events = [];
    document.getElementById('host').addEventListener('slate:present', e => window.events.push(e.detail));
    window.editor = await window.SlateMarkdownEditor.mount(document.getElementById('host'), {
      persist: false, persistSettings: false, workspaceMode: 'preview', showReadyToast: false,
    });
    await window.editor.setMarkdown(talk);
  }, talk);
  assert.equal(await page.evaluate(() => window.editor.version), '0.42.0');
  assert.deepEqual(await page.evaluate(() => window.editor.getSlides()), [{ line: 0 }, { line: 6 }, { line: 13 }]);

  const state = () => page.evaluate(() => {
    const shown = [...document.querySelectorAll('.slate-slides .slate-slide')].filter(s => !s.hidden);
    return {
      open: !!document.querySelector('.slate-slides'),
      shown: shown.length,
      heading: shown[0]?.querySelector('h1, h2')?.textContent.replace(/^#+\s*/, '') ?? '',
      count: document.querySelector('.slate-slides-count')?.textContent ?? '',
      scale: shown[0]?.style.getPropertyValue('--slide-scale') ?? '',
      bold: !!shown[0]?.querySelector('strong'),
      presenting: window.editor.isPresenting(),
    };
  });

  assert.equal(await page.evaluate(() => window.editor.present({ slide: 0 })), true);
  let s = await state();
  assert.deepEqual([s.open, s.shown, s.heading, s.count, s.bold, s.presenting], [true, 1, 'Welcome', '1 / 3', true, true], 'first slide, drawn like Preview');
  await page.keyboard.press('ArrowRight');
  s = await state();
  assert.deepEqual([s.heading, s.count], ['Second', '2 / 3'], 'arrow goes on');
  await page.keyboard.press('Space');
  s = await state();
  assert.equal(s.heading, 'Long');
  assert.ok(Number(s.scale) < 1 && Number(s.scale) >= 0.5, `a long slide shrinks to fit (scale ${s.scale})`);
  await page.keyboard.press('ArrowRight');
  assert.equal((await state()).count, '3 / 3', 'stays on the last slide');
  await page.click('.slate-slides-bar [data-go="-1"]');
  assert.equal((await state()).heading, 'Second', 'the bar goes back');
  await page.keyboard.press('Home');
  assert.equal((await state()).heading, 'Welcome');
  await page.mouse.click(1100, 300);
  assert.equal((await state()).heading, 'Second', 'a click on the right goes on');
  await page.mouse.click(100, 300);
  assert.equal((await state()).heading, 'Welcome', 'a click on the left goes back');
  await page.keyboard.press('Escape');
  s = await state();
  assert.deepEqual([s.open, s.presenting], [false, false], 'Escape ends');
  const events = await page.evaluate(() => window.events);
  assert.deepEqual(events.at(-1), { open: false, slide: 0, slides: 3, line: 0 }, 'slate:present on ending');
  assert.ok(events.some(e => e.open && e.slide === 2), 'slate:present as it moves');

  // Opens where the person is: Edit with the cursor in the second slide.
  await page.evaluate(async () => {
    await window.editor.setWorkspaceMode('edit');
    window.editor.selectSourceRange?.(window.editor.getMarkdown().indexOf('- a'), window.editor.getMarkdown().indexOf('- a'));
  });
  await page.evaluate(() => window.editor.present());
  assert.equal((await state()).heading, 'Second', 'opens at the cursor\'s slide');
  assert.equal(await page.evaluate(() => window.editor.endPresent()), true);
  assert.equal(await page.evaluate(() => window.editor.endPresent()), false);
  assert.equal(await page.evaluate(() => window.editor.getMarkdown()), talk, 'the note is unchanged');
  // renderInto: a host's own element drawn like Preview (the canvas cards use it).
  const drawn = await page.evaluate(async () => {
    const outer = document.createElement('div');
    outer.className = 'slate-editor-host';
    const card = document.createElement('div');
    card.className = 'preview-pane view-only';
    outer.appendChild(card);
    document.body.appendChild(outer);
    await window.editor.renderInto(card, '# Card\n\nSome **bold** and [[Other note]] and $x^2$.\n\n<script>window.ran = 1</script>');
    return { h1: card.querySelector('h1')?.textContent.replace(/^#\s*/, ''), bold: !!card.querySelector('strong'), wiki: !!card.querySelector('.wiki-link'), ran: !!window.ran };
  });
  assert.deepEqual(drawn, { h1: 'Card', bold: true, wiki: true, ran: false }, 'renderInto draws Markdown, nothing runs');
  assert.deepEqual(errors, []);
  console.log('slides-check: all passed');
} finally {
  await browser?.close();
  rmSync(directory, { recursive: true, force: true });
}
