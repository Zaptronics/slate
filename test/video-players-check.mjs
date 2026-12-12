// YouTube and Vimeo without their scripts (0.33.0). Serves this folder over HTTP under the
// Content-Security-Policy Core 0.127.0 gives its app page (release A: frames only from the two
// players, video and audio only from the page's own files), and stands in for the two players:
// Playwright answers https://www.youtube-nocookie.com/embed/… and https://player.vimeo.com/video/…
// with small pages that speak the players' postMessage protocols. Checks that no script from
// YouTube or Vimeo is asked for, that locked video tasks tick once played through (in Preview and
// Edit), that skipping ahead doesn't tick them, that messages from anywhere but the player's own
// frame and origin are ignored, and that a player that never answers is reported.
// The real players are checked by hand (docs/release-0.33.0.md): this cloud can't reach them.
// Run: npm run build, then node test/video-players-check.mjs.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const nonce = 'videocheck0123456789abcdef';
const policy = `default-src 'none'; style-src 'self' 'nonce-${nonce}'; style-src-attr 'unsafe-inline'; script-src 'self'; connect-src 'self'; img-src 'self' https: data: blob:; media-src 'self' blob:; frame-src https://www.youtube-nocookie.com/embed/ https://player.vimeo.com/video/; font-src 'self' data:; base-uri 'none'; frame-ancestors 'none'; form-action 'self'`;
const start = `(() => {
  const nonce = document.currentScript && document.currentScript.nonce;
  const create = Document.prototype.createElement;
  Document.prototype.createElement = function (name, options) {
    const element = create.call(this, name, options);
    if (String(name).toLowerCase() === 'style') element.nonce = nonce;
    return element;
  };
})();`;
const types = { '.js': 'text/javascript', '.css': 'text/css' };
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (path === '/favicon.ico') return void res.writeHead(204).end();
  if (path === '/start.js') return void res.writeHead(200, { 'content-type': 'text/javascript' }).end(start);
  if (path === '/page.html') {
    res.writeHead(200, { 'content-type': 'text/html', 'content-security-policy': policy });
    res.end(`<!doctype html><meta charset="utf-8"><script src="/start.js" nonce="${nonce}"></script><link rel="stylesheet" href="/slate.css"><div id="host" style="height:1500px"></div><script src="/slate.js"></script>`);
    return;
  }
  const file = normalize(join(root, path));
  let body;
  try {
    if (!file.startsWith(root)) throw new Error('outside');
    body = await readFile(file);
  } catch {
    return void res.writeHead(404).end();
  }
  res.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' }).end(body);
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;

// Stand-in players. play(seconds per step, seekFrom, seekTo) runs a video of `duration` seconds,
// one step every 40 ms, and reports as the real player does.
const youtubePage = `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#000;color:#fff">stand-in YouTube player<script>
const parentOrigin = new URLSearchParams(location.search).get('origin');
const video = location.pathname.split('/').pop();
const duration = video.startsWith('long') ? 60 : 20;
let id = null; window.heard = []; window.answering = !video.startsWith('silent');
function send(event, info) { parent.postMessage(JSON.stringify({ event, info, id, channel: 'widget' }), parentOrigin); }
addEventListener('message', event => {
  if (event.origin !== parentOrigin || !window.answering) return;
  let data; try { data = JSON.parse(event.data); } catch { return; }
  window.heard.push(data.event === 'command' ? data.func + ':' + (data.args || []).join(',') : data.event);
  if (data.event === 'listening' && id === null) {
    id = data.id;
    send('initialDelivery', { currentTime: 0, duration, playerState: -1, playbackRate: 1 });
    send('onReady', null);
  }
});
window.play = (step = 0.5, seekFrom = -1, seekTo = -1) => new Promise(done => {
  let time = 0;
  send('infoDelivery', { playerState: 1, currentTime: 0 });
  send('onStateChange', 1);
  const timer = setInterval(() => {
    time = Math.min(duration, time + step);
    if (seekFrom >= 0 && time >= seekFrom && time < seekTo) time = seekTo;
    if (time >= duration) {
      clearInterval(timer);
      send('infoDelivery', { currentTime: duration, playerState: 0 });
      send('onStateChange', 0);
      done();
      return;
    }
    send('infoDelivery', { currentTime: time });
  }, 40);
});
</script>`;
const vimeoPage = `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#123;color:#fff">stand-in Vimeo player<script>
const duration = 12;
let parentOrigin = null; const listeners = new Set(); window.heard = [];
function send(event, data) { if (parentOrigin) parent.postMessage({ event, data }, parentOrigin); }
addEventListener('message', event => {
  const data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
  window.heard.push(data.method + (data.value ? ':' + data.value : ''));
  if (data.method === 'ping') { parentOrigin = event.origin; parent.postMessage({ event: 'ready', data: {} }, event.origin); }
  if (data.method === 'addEventListener') listeners.add(data.value);
});
window.play = () => new Promise(done => {
  let seconds = 0;
  const timer = setInterval(() => {
    seconds = Math.min(duration, seconds + 0.5);
    if (listeners.has('timeupdate')) send('timeupdate', { seconds, percent: seconds / duration, duration });
    if (seconds >= duration) {
      clearInterval(timer);
      if (listeners.has('ended')) send('ended', { seconds, percent: 1, duration });
      done();
    }
  }, 40);
});
</script>`;

let browser;
try {
  browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1100, height: 1500 } });
  const requests = [];
  context.on('request', request => requests.push(request.url()));
  await context.route('https://www.youtube-nocookie.com/**', route => route.fulfill({ status: 200, contentType: 'text/html', body: youtubePage }));
  await context.route('https://player.vimeo.com/**', route => route.fulfill({ status: 200, contentType: 'text/html', body: vimeoPage }));
  await context.route(/^https:\/\/(?!www\.youtube-nocookie\.com|player\.vimeo\.com)/, route => route.abort());

  const errors = [];
  // The players' sites are trusted here; the click-to-load gate for outside videos is checked below.
  async function open(markdown, mode = 'preview', trustedOrigins = ['https://www.youtube-nocookie.com', 'https://player.vimeo.com']) {
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => {
      if (message.type() === 'error' || /Content.Security.Policy/i.test(message.text())) errors.push(message.text());
    });
    await page.goto(`${base}/page.html`);
    await page.evaluate(async ([markdown, mode, trustedOrigins]) => {
      window.editor = await window.SlateMarkdownEditor.mount(document.getElementById('host'), {
        persist: false, persistSettings: false, workspaceMode: mode, showReadyToast: false, interactiveTasks: true, trustedOrigins,
      });
      await window.editor.setMarkdown(markdown);
      await window.editor.setWorkspaceMode(mode);
    }, [markdown, mode, trustedOrigins]);
    return page;
  }
  const playerFrame = async (page, prefix) => {
    for (let tries = 0; tries < 100; tries += 1) {
      const frame = page.frames().find(candidate => candidate.url().startsWith(prefix));
      if (frame && await frame.evaluate(() => typeof window.play === 'function').catch(() => false)) return frame;
      await page.waitForTimeout(100);
    }
    throw new Error(`no frame at ${prefix}`);
  };
  // The stand-in plays a 20-second video, 60 seconds when its id starts with "long", and never
  // answers when it starts with "silent".
  const youtubeTask = (id = 'aqz-KE-bpKQ') => `# Videos\n\n- [>] !video[Safety briefing](https://www.youtube.com/watch?v=${id})\n`;

  // A player that never answers is reported after 30 seconds; it runs while the rest is checked.
  const silent = await open(youtubeTask('silentVideo1'));
  const silentSince = Date.now();

  // ---- Outside videos wait for a click (0.37.1): no frame until "Play video from ..." ----
  const gated = await open(youtubeTask('gatedVideo1'), 'preview', []);
  assert.equal(await gated.locator('#previewPane iframe').count(), 0);
  assert.equal(gated.frames().filter(frame => frame.url().includes('gatedVideo1')).length, 0);
  const play = gated.locator('#previewPane .slate-outside-show');
  assert.equal(await play.innerText(), 'Play video from youtube-nocookie.com');
  await play.click();
  await gated.waitForSelector('#previewPane iframe[data-video-provider="youtube"]');
  await playerFrame(gated, 'https://www.youtube-nocookie.com/embed/gatedVideo1');
  await gated.close();

  // ---- YouTube in Preview: the privacy-enhanced player, followed by its messages ----
  const page = await open(youtubeTask());
  const iframe = page.locator('#previewPane iframe[data-video-provider="youtube"]');
  assert.equal(await iframe.count(), 1);
  const src = new URL(await iframe.getAttribute('src'));
  assert.equal(src.origin + src.pathname, 'https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ');
  assert.equal(src.searchParams.get('enablejsapi'), '1');
  assert.equal(src.searchParams.get('origin'), base);
  const youtube = await playerFrame(page, 'https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ');
  await youtube.waitForFunction(() => window.heard.includes('addEventListener:onStateChange'));
  assert.equal((await youtube.evaluate(() => window.heard))[0], 'listening');
  assert.match(await page.locator('#previewPane .video-completion-note').innerText(), /Locked · completes at the end/);
  // Another window pretending the video ended changes nothing.
  await page.evaluate(() => {
    window.postMessage(JSON.stringify({ event: 'infoDelivery', info: { currentTime: 20, duration: 20, playerState: 0 } }), '*');
  });
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => window.editor.getMarkdown()), youtubeTask());
  await youtube.evaluate(() => window.play(0.5));
  await page.waitForFunction(() => window.editor.getMarkdown().includes('- [x] !video'));
  await page.waitForFunction(() => /Completed/.test(document.querySelector('#previewPane .video-completion-note')?.textContent || ''));

  // Skipping ahead doesn't count: the task stays locked and says how much was played.
  const skip = await open(youtubeTask('longVideo01'));
  const skipFrame = await playerFrame(skip, 'https://www.youtube-nocookie.com/embed/longVideo01');
  await skipFrame.waitForFunction(() => window.heard.includes('addEventListener:onStateChange'));
  await skipFrame.evaluate(() => window.play(0.5, 3, 58));
  await skip.waitForFunction(() => /% played without skipping/.test(document.querySelector('#previewPane .video-completion-note')?.textContent || ''));
  assert.match(await skip.evaluate(() => window.editor.getMarkdown()), /- \[>\] !video/);

  // ---- Vimeo in Preview ----
  const vimeoMarkdown = '- [>] !video[Induction](https://vimeo.com/76979871)\n';
  const vimeoPageTab = await open(vimeoMarkdown);
  const vimeoSrc = await vimeoPageTab.locator('#previewPane iframe[data-video-provider="vimeo"]').getAttribute('src');
  assert.equal(vimeoSrc, 'https://player.vimeo.com/video/76979871?dnt=1');
  const vimeo = await playerFrame(vimeoPageTab, 'https://player.vimeo.com/video/76979871');
  await vimeo.waitForFunction(() => window.heard.includes('addEventListener:ended'));
  assert.deepEqual((await vimeo.evaluate(() => window.heard)).filter(item => item !== 'ping'), ['addEventListener:timeupdate', 'addEventListener:ended']);
  await vimeo.evaluate(() => window.play());
  await vimeoPageTab.waitForFunction(() => window.editor.getMarkdown().includes('- [x] !video'));

  // ---- YouTube in Edit: the line is ticked in the editor ----
  const edit = await open(youtubeTask('editVideo01'), 'edit');
  await edit.waitForSelector('.cm-content iframe[data-video-provider="youtube"]');
  const editFrame = await playerFrame(edit, 'https://www.youtube-nocookie.com/embed/editVideo01');
  await editFrame.waitForFunction(() => window.heard.includes('addEventListener:onStateChange'));
  await editFrame.evaluate(() => window.play(0.5));
  await edit.waitForFunction(() => window.editor.getMarkdown().includes('- [x] !video'));

  // A video that isn't a task plays without a checkbox.
  const plain = await open('!video[Tour](https://youtu.be/plainVideo1)\n');
  assert.equal(await plain.locator('#previewPane iframe[data-video-provider="youtube"]').count(), 1);
  assert.equal(await plain.locator('#previewPane .video-completion-status').count(), 0);

  // Nothing from YouTube or Vimeo but their players' pages was asked for, and no outside script is in the page.
  const outside = requests.filter(url => !url.startsWith(base));
  assert.ok(outside.length > 0);
  for (const url of outside) {
    assert.ok(url.startsWith('https://www.youtube-nocookie.com/embed/') || url.startsWith('https://player.vimeo.com/video/'), url);
  }
  for (const tab of [page, skip, vimeoPageTab, edit, plain]) {
    assert.deepEqual(await tab.evaluate(() => [...document.scripts].map(script => new URL(script.src || location.href).pathname)), ['/start.js', '/slate.js']);
  }

  // A player further down the page loads only when scrolled to (a lazy frame): until then nothing is
  // sent to its frame, which would only put "target origin ... does not match" warnings in the console.
  const farMarkdown = `# Far\n\n${Array.from({ length: 300 }, (_, i) => `Line ${i}.`).join('\n\n')}\n\n- [>] !video[Far](https://www.youtube.com/watch?v=farVideo01)\n`;
  const far = await open(farMarkdown);
  const mismatched = [];
  far.on('console', message => { if (/does not match the recipient window's origin/.test(message.text())) mismatched.push(message.text()); });
  await far.waitForTimeout(2000);
  assert.equal(page.frames().filter(frame => frame.url().includes('farVideo01')).length, 0);
  assert.deepEqual(mismatched, []);
  await far.locator('#previewPane iframe[data-video-provider="youtube"]').scrollIntoViewIfNeeded();
  const farFrame = await playerFrame(far, 'https://www.youtube-nocookie.com/embed/farVideo01');
  await farFrame.waitForFunction(() => window.heard.includes('addEventListener:onStateChange'));
  assert.deepEqual(mismatched, []);

  // The silent player.
  await silent.waitForTimeout(Math.max(0, 31500 - (Date.now() - silentSince)));
  assert.match(await silent.locator('#previewPane .video-completion-note').innerText(), /completion tracking unavailable/);
  assert.match(await silent.locator('#previewPane .video-completion-status').getAttribute('title'), /YouTube player didn't answer/);

  assert.deepEqual(errors, []);
  console.log('Video players check passed.');
} finally {
  await browser?.close();
  server.close();
}
