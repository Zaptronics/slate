# Slate 0.33.0: Obsidian Markdown

Prepared 2026-12-07 by Claude (thread "Plan Obsidian parity build": release A of the build plan, from the Company
repo's docs/collumii-vs-obsidian.md). Tier: Core (public Slate): one person running their own instance needs to read
and write their notes the way Obsidian writes them (callouts, footnotes, maths, links to headings, embeds), with
nothing organisational in it. Built on Slate 0.32.0 (live editing), which ships first or in the same release.

## What changed

- `src/markdown-extras.js` (new): the rules for callouts, `==highlights==`, `~~strikethrough~~`, `%%comments%%`,
  footnotes, `$maths$`, `#tags`, block IDs (` ^id`), wiki link targets (`note#heading`, `note#^id`, `|alias`) and
  `![[embeds]]`, plus the Lezer extensions Edit and Source parse them with. Preview and the HTML pipeline (quotes,
  tables, cards, Show Changes, fill mode) use the same helpers, so the three readers agree.
- `src/source-editor.js`: the parser takes the extensions; highlighting for them.
- `src/live-preview.js`: Edit draws maths, footnote numbers, tags, heading and block links ("note › heading"),
  picture embeds in a line, comment and footnote lines; a click reveals the source as for other blocks. Ctrl+click on
  a tag fires `slate:tag`; on a `[[#heading]]` link it goes there.
- `src/slate.js`:
  - Preview, cards, Show Changes and fill mode: callouts (`<details>` when foldable), highlights, comments hidden,
    footnotes numbered by first mention and listed at the end (an embedded note and a card list their own), maths
    drawn by KaTeX, tags, links to headings and blocks, embeds (pictures, video, audio, PDFs and files as links, notes
    in a box).
  - Edit: callout, `$$` maths and standalone embed blocks, each with a ✎ like tables.
  - Document Nav: a Footnotes entry; `getOutline().footnotes` is `{ count, line }` or null.
  - Print: folded callouts print open and fold again afterwards.
  - Toolbar: S (strikethrough) and H (highlight).
  - API: mount options `mathsUrl` and `wikiHost`; `setWikiHost(host)`, `revealAnchor(anchor)`; event `slate:tag`.
    `APP_VERSION` 0.33.0.
  - YouTube and Vimeo (Dave 2026-12-09): one plain frame each (`youtube-nocookie.com/embed/<id>?enablejsapi=1`,
    `player.vimeo.com/video/<id>`); `loadExternalScript`, `loadYouTubeApi` and `loadVimeoApi` are gone, so Slate never
    puts YouTube's or Vimeo's script into the page. Each player is followed once (`data-video-followed`).
- `src/video-bridge.js` (new): `watchPlayer(iframe, provider, { onTime, onEnd, onSilent })` follows a YouTube or Vimeo
  frame by postMessage and returns `stop()`. One `message` listener for the page; a message counts only when its
  `source` is that frame's window and its `origin` the player's site, and Slate posts only to that site. YouTube: says
  `listening` every 250 ms until the player answers, then `addEventListener onStateChange`; reads `infoDelivery`
  (time, duration, rate, state) and moves the time on between reports while playing, as YouTube's own
  `getCurrentTime()` does. Vimeo: `ping` until `ready`, then `addEventListener` for `timeupdate` and `ended`. A player
  that hasn't answered 30 s after it loaded calls `onSilent` once (the task says Slate can't tell when it was
  played). Nothing is posted until the player is in the frame (its window can no longer be read from the page): a
  lazy frame further down the page still holds the page's own empty window, and every message for the player's site
  sent there put a "target origin ... does not match" warning in the console, several a second. The locked `[>]` watch task logic (`tracker.observe`, `tracker.finish`) is unchanged.
- `src/maths-entry.js`, `scripts/build-maths.mjs` (new): `npm run build:maths` builds `maths/maths.js` (KaTeX 0.16.47,
  ESM, about 260 KB, with KaTeX's MIT notice) and `maths/maths.css` (KaTeX's styles with its 20 woff2 fonts inside as
  data: URLs, about 360 KB). `npm run build` builds it too. Loaded only when a note has maths.
- `slate.css`: an "Obsidian Markdown (0.33.0)" section at the end: per-theme colours (`--slate-highlight`,
  `--slate-callout-<kind>`), callouts, footnotes, maths, tags, embeds, print rules.
- `slate-editor.d.ts`: `mathsUrl`, `wikiHost`, `SlateWikiHost`, `SlateEmbedKind`, `SlateTagEventDetail`,
  `SlateOutline.footnotes`, `setWikiHost`, `revealAnchor`.
- `package.json`: `katex` ^0.16.47 (MIT). README: **Obsidian Markdown**. Release workflow: runs the two new checks and
  keeps `maths/`.
- Tests: `test/obsidian-sample.md` (a note with every feature), `test/obsidian-check.mjs` (new),
  `test/markdown-extras-check.mjs` (new), `test/video-players-check.mjs` (new).

## For hosts (the rest of release A, in the same Company release)

1. **Serve `maths/` beside `slate.js`** wherever `slate.js` is served: Core's `/assets/` (done in Core 0.127.0: the
   website bundle's `slate/maths/`, else its embedded copy), the website build (Company: copy `maths/` into the
   bundle's `slate/`) and Slate Viewer's desktop bundle (`public/slate/maths`, which Core's
   `scripts/build-frontends.ps1` now copies). Without it maths stays as its TeX source; nothing breaks.
2. **Content-Security-Policy**: KaTeX needs `font-src data:` (its fonts are inside `maths.css`), `style-src 'self'` for
   `maths.css` and `style-src-attr 'unsafe-inline'` for its sizes. Core's app page already allows all three; the desktop
   app's policy needs checking. `![[clip.mp4]]` and `![[song.mp3]]` need `media-src` for the file's address: Core's app
   page has `default-src 'none'` and no `media-src`, so video and audio embeds are refused there until one is added.
   Decided (Dave, 2026-12-09): Core's app page gains `media-src 'self' blob:` in the same release, so video and audio
   from the instance's own files and attachments play; other sites' video and audio stay refused. Core 0.127.0 does
   this, and its path?raw now sends clips (typed by name, in byte ranges for seeking). YouTube and Vimeo (with the
   watched checkbox of `[>]` tasks): the page needs only their frames now,
   `frame-src https://www.youtube-nocookie.com/embed/ https://player.vimeo.com/video/` (Core 0.127.0, Dave's "Yes,
   players only, in release A"); no `script-src` for either site. The desktop app's policy needs the same frames.
   Loom and generic embeds still need their own frames, which Core's page doesn't allow.
3. **An edition with its own strikethrough** (Lezer `Strikethrough`, a `~~` inline format, an S toolbar button) should
   drop it: Slate has it now, and the toolbar would show two S buttons.
4. **`wikiHost`** (`setWikiHost({ resolve, read })`): `resolve(name, kind)` gives an address for a file named in
   `![[name]]` (Obsidian finds a name anywhere in the vault: the nearest match), or '' when there is none;
   `read(name)` gives a note's Markdown, only for notes the reader may open, or null. Without a host, files are looked
   for by name beside the page and note embeds are links.
5. **Opening `[[note#heading]]`**: a `.wiki-link` keeps `data-note-name` (the note alone) and gains `data-anchor`
   (`#heading` or `#^id`). Open the note, then call `editor.revealAnchor(anchor)`. Same-note links
   (`.slate-anchor-link`) are Slate's; a host's `.wiki-link` handler never sees them.
6. **File embeds** (`![[report.pdf]]`, other files) are `.wiki-link.slate-file-embed` with `data-embed-kind`
   (`pdf`, `file`, `video`, `audio`): open the file itself, not a note of that name.
7. **`slate:tag`** (`event.detail.tag`, without the #): a host may search for it; ignoring it is fine.

## Tested

In the cloud (Chromium 158, Playwright): `npm run build` (mermaid/, charts/ and languages/ unchanged; maths/ builds the
same bytes twice); `test/obsidian-check.mjs` passes, serving the folder under Core's app-page policy with its nonce
step (callouts, highlights, comments, footnotes and their clicks, maths loaded only when needed, links, revealAnchor,
embeds with and without a `wikiHost`, embedded notes that loop, cards, Document Nav, print, Edit and Source, hostile
input in Preview and Edit); `test/markdown-extras-check.mjs` passes; `test/video-players-check.mjs` passes under Core
0.127.0's policy with stand-in YouTube and Vimeo players (Playwright serves them as the players' own sites; the
watched task ticks at the end in Preview and Edit, skipping ahead and a forged message don't tick it, a silent
player is reported after about 31 s, a player further down the page is sent nothing until it is scrolled to and
loads, no other site's script loads); blockquotes, cards, code-blocks, code-colour,
diagram-labels, diagram-zoom, embeds, form-sections, forms-flow, front-matter, hostile, reveal-hold and collab checks
pass. Light, dark and paper looked over by screenshot.

Not done here: the real YouTube and Vimeo players (the cloud can't reach either site; test on the laptop or
testserver, Core docs/release-0.127.0.md "Checks after release"); Slate Viewer changes above; `[[` suggestions and
the finder (release B).
