# Changelog

## 0.43.1 - Lenses, not bases (2026-12-22)

Slate Viewer 0.110.1 takes it, with Metatrash 0.152.1. Tier: Core. Dave's decision of 2026-12-22: Collumii calls every view of notes a lens and says "base" only about Obsidian.

- **Wording** (`src/slate.js`, `src/base-view.js`, `src/bases.js`, `src/base-expr.js`): what Slate shows says "lens": the ✎ tooltip (Edit the lens), `aria-label="Lens"`, the reading and can't-save notes, the truncated-rows warning, the + New note tooltip, the Filter panel's line on the lens's own filters, and errors from unknown functions and summaries. The format is unchanged: Obsidian's `.base` YAML in `.base` files and ```` ```base ```` blocks. Code names (`bases`, `.slate-base`, `saveBase`) are unchanged. README's section is now "Lenses (Obsidian bases) and Kanban boards".
- Tests: `test/bases-check.mjs` expects the new error text.
- `APP_VERSION` 0.43.1 (`src/slate.js` and the built `slate.js`; it still said 0.43.0, which stops the release script); the page tests expect it.

## 0.43.0 - Changing data without changing the page (2026-12-20)

Slate Viewer 0.102.0 / Collumii 0.96.139 take it, with Metatrash 0.148.0. Tier: Core. Dave's decision of 2026-12-19: changing data (tick, drag, pick a status) is apart from changing the page (note text, forms, lens and base setup).

- **Data and the page** (`src/base-view.js`, `src/slate.js`): `cardHost.canWrite()` is about notes only: whether cells change, notes are added and cards move. The new optional `cardHost.canEditPage()` decides whether a change to the base itself (a sort, a filter, a column, a summary, a card's place within its column, a new column) is written into the base; when it says no, the change lasts until the page is opened again, with the reading hint. A host that has `canWrite()` decides about notes even while the note is read only (a website's reading mode); without it a read-only note changes nothing, as before. A base embedded where it can't be saved can now still change notes.
- `slate-editor.d.ts`: `SlateCardHost.canEditPage`. Tests: `test/bases-check.mjs` adds changing data while reading, a sort not written when the host says no to the page (reading and editing), and nothing to change when the host says no to data. `APP_VERSION` 0.43.0. See docs/release-0.43.0.md.

## 0.42.2 - Bases follow reading mode; fixes from Dave's 0.96.135 test (2026-12-18)

Slate Viewer 0.101.2 / Collumii 0.96.136 take it, with Metatrash 0.145.1 (unchanged). Tier: Core. Dave's notes from testing Collumii 0.96.135 on testserver.

- **Reading mode** (`src/base-view.js`, `src/slate.js`): a base asks whether it may change things at each paint: the card host's new `canWrite()` and, for a base in a note, whether the note is read only. While reading, no cell can be changed, no note added, no card moved, and a sort, filter or view change lasts until the page is opened again (no more red "Turn editing on to change this base" for each click). `setReadOnly` repaints the bases drawn; hosts call the new `bases.repaint(root)` after their own `canWrite()` changes. The view gets the `is-reading` class.
- **Cell editing** (`src/base-view.js`): the cell keeps its width while it is changed (the table no longer jumps), what is in it is selected so typing replaces it, and a status-like property (status, priority, stage, category..., a template choice, or few values used often) is picked from a list that opens at once, holding every value the view's notes use and "Other…" to type a new one. Before, a typed box offered only the values matching what was in it ("Done" offered Done and done). A value left unchanged puts the cell back without redrawing the view. The choices come from the notes the view shows, not every note the host read for the base.
- **Kanban** (`src/base-kanban.js`): a card stays where it is dropped (also within its column): the view keeps the order as `cardOrder` (note paths), written into the base when it can be saved. Columns no longer take values from notes outside the view.
- **Width** (`src/base-view.js`, `slate.css`): a view wider than the text (a board of many columns) widens its box into the page's margins, up to the page's width, then scrolls inside the box; before, the board spilled out of its box. Host views call `ctx.fitWidth()` after drawing late.
- **Drawings** (`src/slate.js`, `slate.css`): a drawing embed is at least 500px high (default 520px): lower, Excalidraw switches to its phone layout, with its menu in a bar along the bottom and no zoom buttons.
- `slate-editor.d.ts`: `SlateCardHost.canWrite`, `SlateBases.repaint`. Tests: `test/bases-check.mjs` adds the status list, the selected value, a card dropped within its column, and reading mode. `APP_VERSION` 0.42.2. Claude ran every check in `test/` (24); all passed. See docs/release-0.42.2.md.

## 0.42.1 - Links in base cells (2026-12-18)

Slate Viewer 0.101.1 / Collumii 0.96.135 take it, with Metatrash 0.145.1.

- **Links in base cells** (`src/base-view.js`): a property that is one `[[link]]` (or a list of them), as Obsidian writes `client: "[[Acme]]"`, shows as the note's name (or the link's alias) and opens the note: a note the base loaded by its path, any other as a wiki link for the host. Before, the cell showed the raw `[[...]]` text. Found while making samples for Collumii 0.96.134's checks.
- `APP_VERSION` 0.42.1. Claude ran every check in `test/` (24); all passed. See docs/released/release-0.42.1.md.

## 0.42.0 - Excalidraw drawings in notes, links between notes in bases (2026-12-17)

Collumii Obsidian release L (Dave's roadmap phases 3 to 8, thread "Build Excalidraw, calendar, tasks, Gantt and reporting"). Tier: Core. Vendored by Slate Viewer 0.101.0 and Collumii (Company 0.96.134) with Metatrash 0.145.0.

- **Excalidraw drawings embed** (`src/markdown-extras.js`, `src/slate.js`): `![[Plan.excalidraw]]` and `![[Plan.excalidraw.md]]` (Obsidian's Excalidraw plugin format) are a new embed kind, `drawing`, drawn by the host's new wiki host `drawing(element, name, { editable, height })` like canvas boards (a size after `|` sets the height; the host's drawing is taken away when the embed leaves the page). Without the host method the embed shows as a link. `.excalidraw` files colour as JSON. `slate.css` (the drawing box), `slate-editor.d.ts` (`SlateEmbedKind` "drawing", `SlateWikiHost.drawing`).
- **Links between notes in bases** (phase 7, reporting; `src/base-expr.js`, `src/bases.js`): `file("Acme")`, `file(note.client)` and Obsidian's `link.asFile()` find a linked note among the rows the base loaded, so `client.asFile().properties.region` reads the client's region; `file.backlinks` lists the notes whose properties link to a note (roll-ups such as `file.backlinks.map(value.properties.hours).sum()`), and `file.links` the links in its properties. A link to a note the base didn't load is empty, never an error; chains of links stay finite. Only rows inside the base's source are known: a Clients base sees the Jobs linking to it only when its source covers both folders.
- Host-registered view types (0.41.0's `bases.registerView`) are how Slate Viewer 0.101.0 adds its calendar, tasks, timeline, Gantt and chart views; nothing of them is in `slate.js`.
- Tests: `test/bases-check.mjs` adds relationships (asFile, file(), backlinks roll-up, a missing link, a cycle) and a drawing embed; `test/markdown-extras-check.mjs` the drawing embed kind. `APP_VERSION` 0.42.0. Claude ran every check in `test/` (24); all passed. See docs/release-0.42.0.md.

## 0.41.0 - Whole Obsidian bases, and Kanban boards (2026-12-17)

Collumii Obsidian releases J and K (Dave's roadmap phases 1 and 2, thread "Build Obsidian releases J and K"). Tier: Core. Vendored by Slate Viewer 0.100.0 and Collumii (Company 0.96.133) with Metatrash 0.144.0.

- **Bases worked out in full** (`src/bases.js`, new `src/base-expr.js`): a base no longer turns into grid cards that leave out what they can't say. Slate asks the card host for the notes once (`lists: true`, up to 2,000; `times: true` when a base uses `file.mtime` or `file.ctime`) and works out the base itself: `and`/`or`/`not` filters at any depth, formulas, sorting by several properties, grouping, `limit`, summaries (Obsidian's fourteen plus a base's own `summaries:`), display names. Obsidian's expression language: operators, `if()`, dates and durations, text, list, number, date and `file` functions and methods, `filter`/`map`/`reduce` with `value`, `index` and `acc`. Nothing runs as JavaScript; a cell that can't be worked out shows ⚠ and why. An older host that refuses `lists` is asked again without (500 rows, lists read from "a, b").
- **Views as tabs** (new `src/base-view.js`): table, cards (with a picture property through the new card host `pictureUrl`), list, and Kanban; other types draw as a table. `registerBaseView(type, { label, draw })` adds a view type.
- **A toolbar that writes the base**: Search, View (name, type, how many, picture, Kanban columns and swimlanes, delete), Sort, Filter (property, test and value rows written as Obsidian statements; expressions as text), Group, Properties (columns, their order, formulas), a Σ summary choice under each table column, "+" for a new view, and a click on a column head to sort. Changes are written into the base: the ```` ```base ```` block of the open note (Preview or Edit), a `.base` file through `renderInto(..., { saveBase })` or the wiki host's new `writeBase(name, text)`. The YAML is written as Obsidian writes it (comments are not kept).
- **Editing notes in a base**: a click on a note property edits it (ticks flip; dates, numbers and the template's choices get their own boxes) through `setProperties`; "+ New note" asks for a name in place and calls the card host's new `createNote(folder, name, properties)`, giving the view's plain `==` filters as properties.
- **Kanban boards** (new `src/base-kanban.js`, `src/base-kanban-model.js`; SortableJS 1.15.7, MIT, bundled): `type: kanban` with `groupBy` as the column property, `columns:` for their order, `swimlanes:` for rows. Dragging a card to another column or lane changes the note's property (a list property swaps the one value); column heads drag to reorder (kept in `columns:`); "+ Add column"; "+ New" in each column makes a note with that column's value. Mouse, pen and touch.
- `src/slate.js`: bases hydrate with the cards, refresh every minute unless someone is busy in one, keep the ✎ in Edit; `src/live-preview.js`: clicks inside a base in Edit stay in the base. `slate.css`, `slate-editor.d.ts` (query `lists`/`times`, row `lists`/`size`/`modified`/`created`, `createNote`, `pictureUrl`, `writeBase`, `saveBase`), README section "Bases and Kanban boards". Removed: `baseCards` (bases are no longer grid cards). `APP_VERSION` 0.41.0.
- Tests: `test/bases-check.mjs` rewritten: the YAML reader and writer, the host query, filters, formulas, sorting, grouping, summaries and expressions in Node; in Chromium a block's tabs and table, a column-head sort written into the note, a cell edit, a filter row, the Kanban board with a real drag to another column and "+ New", `![[x.base]]` and `![[x.canvas]]` embeds, and Edit. Claude ran every check in `test/` (24); all passed. See docs/release-0.41.0.md.
- **Hosts can add view types**: `SlateMarkdownEditor.bases.registerView(type, {label, draw(body, ctx)})`; a base view of that `type` then draws with the host's code (with `viewTypes()`, `BaseDate`, `parseDate`). Unregistered types still show as a table.

## 0.40.1 - The host's theme in Edit too; line and paragraph spacing (2026-12-17)

- **Edit follows the host's theme** (Collumii, Dave 2026-12-16: fonts, size and line length were ignored while editing): the live editor (`src/live-preview.js`) now takes `--font-body`, `--font-heading`, `--text-size` and `--reading-width` like Preview; before, only colours reached it. Tables and callouts in Edit follow the text size too.
- **Line and paragraph spacing** (Dave 2026-12-17: just these two): a host may set `--line-height` (a number, Slate's own is 1.7) and `--paragraph-spacing` (a multiple: each step above 1 adds .85em between paragraphs, below 1 takes it away). Preview applies them to paragraphs; Edit to its lines and to the blank lines between paragraphs (`cm-slate-gap`, never inside code blocks). Unset, nothing changes.
- `test/toolbar-theme-check.mjs` checks the variables in Edit as well, and both spacings. Claude ran every check in `test/` (24); all passed. See docs/release-0.40.1.md.

## 0.40.0 - Phone toolbar, and theme fonts and line length from the host (2026-12-16)

- **Phone toolbar** (Collumii small bugs, Dave 2026-12-14): only the formatting buttons scroll sideways now. Changes, Edit and Source stay put at the right instead of scrolling over the formatting buttons, and on a narrow screen (680 px or less) Edit and Source are icons (a pencil and `< >`), with their names as tooltips and labels.
- **Theme variables for hosts** (Collumii Obsidian release I, the theme editor): a host may set `--font-body` (reading text), `--font-heading` (headings), `--text-size` (reading text size) and `--reading-width` (the text keeps to that width, centred, while the pane and its scroll bar still fill the window) on the editor host, besides the colours it could already set. Unset, everything looks as before.
- New check `test/toolbar-theme-check.mjs` (in the release workflow). Claude ran every check in `test/` (24); all passed. See docs/released/release-0.40.0.md.

## 0.39.0 - Slides, properties in Preview, Obsidian bases and boards in notes, and Markdown drawn into a host's own views (2026-12-14)

- **Slides** (Collumii Obsidian release H): `present()` shows the note as slides over the whole window, one at a time, drawn like Preview (pictures, diagrams, maths, code colours, cards). A line of only `---` with a blank line before it starts the next slide; `---` straight under text stays a heading underline, front matter is never a slide, and nothing inside a fence splits. Opens at the slide holding the cursor (or the top line in Preview). → ↓ Space Page Down and a click on the right two thirds go on; ← ↑ Page Up and the left third go back; Home and End jump; F is full screen; Escape ends. A slide taller than the window shrinks to fit, down to half size. `slate:present` fires with `{ open, slide, slides, line? }`. Also `endPresent()`, `isPresenting()`, `getSlides()`. New `src/slides.js` (`splitSlides`, `slideAt`).
- **`renderInto(element, markdown, options)`**: draws Markdown into a host's own element as Preview does, hydrated (Slate Viewer's canvas cards use it). Nothing in the Markdown runs (the same filtering as Preview).
- A `.canvas` file (JSON Canvas) is coloured as JSON.
- **Obsidian bases** (Dave 2026-12-14: use Obsidian's own files, never a copy, so mtsync and Obsidian keep working together): a ```` ```base ```` block draws as Slate's grid cards, one per view (table, cards and list views; others as a table), with `edit: yes`, so a click on a cell changes that note. `file.inFolder`, `file.hasTag`, comparisons (`status != "done"`, `price >= 3`), `or` of one field's values, the column order, the first sort and `limit` carry over; formulas, summaries, `not`, grouping and file dates don't, and a line under the cards names them ("Shown in Obsidian only: ..."). The base's text is never changed. The card host's new `baseRoot` says where the vault starts in the space. New `src/bases.js` (`parseYaml`, `baseCards`, `baseCondition`, `baseField`, `EMPTY_CANVAS`).
- **Boards and bases in notes**: `![[Board.canvas]]` asks the wiki host's new `canvas(element, name, { editable })` to draw the board in the note (420 px high; `|300` sets the height), and takes it away again when it leaves the page; `![[Books.base]]` is read with `read(name)` and drawn as its cards. Embed kinds `canvas` and `base`.
- **Properties in Preview** (Dave 2026-12-13): a note's front matter shows as a read-only Properties box at the top of Preview (it only showed in Edit, so a note that is mostly properties, such as a filed form copy, looked blank to readers and to anyone signed out). A front-matter key `show-properties:` sets it per note: `open` (the default), `collapsed` (a closed "Properties" line that opens on a click) or `hidden`. A title shown as the page heading isn't repeated, and a template's `properties:` block and `newName` never show. `readingProperties()` in `src/properties.js`.
- `src/slate.js`, `src/slides.js`, `src/bases.js`, `src/markdown-extras.js`, `src/properties.js`, `src/code-languages.js`, `slate.css`, `slate-editor.d.ts`. `APP_VERSION` 0.39.0.
- Tests: new `test/slides-check.mjs` (in the release workflow): where notes break into slides, present() keys, bar, clicks, fit, Escape and the event, opening at the cursor's slide, renderInto (nothing runs); `test/front-matter-check.mjs` checks the Preview properties (open, collapsed, hidden, escaped values); new `test/bases-check.mjs` (in the release workflow): a base's YAML, its views as cards, ```` ```base ```` blocks, `![[x.base]]` and `![[x.canvas]]` embeds in Preview and Edit. Claude ran every check in `test/` (23); all passed. See docs/released/release-0.39.0.md.

## 0.38.0 - Headings and card buttons follow the page (2026-12-12)

- **Following headings and buttons** (Collumii Obsidian release G, Dave 2026-12-12): when a table, card, diagram, callout or code block is taller than the view and scrolled past its top, its heading row (tables) and the buttons at its top right (✎, Copy, the diagram zoom tools, Show source) move down with the view and stay at the top of the block until the block has gone. Preview, Edit and read-only views. New `src/follow.js` (`installFollowing`, a capture scroll listener with one frame per scroll); `slate.css` gives a following heading row the panel background and a shadow.
- `src/slate.js` (mount installs it), `slate.css`. `APP_VERSION` 0.38.0.
- Tests: new `test/follow-check.mjs` (in the release workflow): a heading row reaches the view top and goes back in place above the table, never leaves its table; Copy follows a long code block; the heading row follows in Edit; a callout's ✎ follows. Claude ran every check in `test/` (21); all passed. See docs/released/release-0.38.0.md.

## 0.37.1 - Outside pictures and videos wait for a click; KaTeX, Mermaid, DOMPurify updated (2026-12-12)

Security sweep 2026-12-10 (thread "Sweep source and infrastructure for security issues"). On top of 0.37.0.

- **Outside content loads only after a click** (security audit 2026-12-03 F-07, Dave chose 2026-12-12): a picture, video or video player from another website shows as "Show picture from <site>" / "Play video from <site>", and nothing is fetched from that site until it is clicked (in Preview, Edit and read-only views), so a document can't tell another site who read it and when. Pictures and videos on the page's own site load as before, and so do sites the host lists in the new mount option `trustedOrigins`. A clicked one stays shown for the session. The Markdown never changes.
- **Dependencies**: KaTeX 0.19.1 (was 0.16.47; trust-bypass advisory), Mermaid 12.4.1 (was 12.1.0), DOMPurify 3.5.1 through `overrides` (was 3.4.17; SAFE_FOR_TEMPLATES bypass). `npm audit`: 0 vulnerabilities. Bundles rebuilt.
- **CI**: GitHub actions pinned to commit SHAs.
- `src/slate.js` (`outsideHost`, `outsideBlocked`, placeholders, `createVideoPlayer`), `slate.css`, `slate-editor.d.ts` (`trustedOrigins`). `APP_VERSION` 0.37.1.
- Tests: new `outside-content-check.mjs`; `video-players-check.mjs` checks the click gate. Claude ran every check in `test/` (21); all passed. Files on this computer (`localhost`, `*.localhost`, such as Slate Viewer's `http://asset.localhost`) count as the page's own. See docs/released/release-0.37.1.md.

## 0.37.0 - Template field designer and lens fixes (2026-12-12)

- **Template field designer** (Collumii Obsidian release G, from Dave's testing of F on 2026-12-12): in Edit, a note with a `properties:` block shows "Template fields" instead of the plain property panel: each declared field with its type menu, its choices (`a | b | c`) for a choice, a read-only tick, a preview of the control notes get (trying it saves nothing) and ×; **+ Field** adds one as text. Every change rewrites only the `properties:` block (other keys, `newName`, the body and line endings stay) and is one undo; refused while read only. A switch to choice starts with `first | second` to rename. New `setTemplateProperties`, `templateSpecLine`, `hasTemplateBlock` in `src/properties.js` (`SlateMarkdownEditor.properties.setTemplate` / `isTemplate`).
- **Use for a Folder…** on the designer when the host gives the new optional `cardHost.useTemplate()` (Slate Viewer lets the person pick the folder whose new notes start from this template).
- **Lens fixes**: a cell edit shows its new value at once, so two quick ticks give true then false instead of two writes of the same value (Dave saw "changed on the server while you were editing"); a refused save puts the old value back. Typing in a grid's search box no longer loses focus when the grid redraws (the search row is kept, only the table and pager are replaced).
- `src/slate.js`, `src/live-preview.js`, `src/properties.js`, `slate.css`, `slate-editor.d.ts` (`SlateCardHost.useTemplate`, `SlateProperties.setTemplate`/`isTemplate`), README. `APP_VERSION` 0.37.0.
- Tests: `properties-check.mjs` (spec lines, template rewrites, quoted names), `front-matter-check.mjs` (the designer: type, choices, read-only, add, remove, previews save nothing, Use for a Folder), `cards-check.mjs` (search keeps focus while typing; two quick ticks while the first save is slow). Claude ran every check in `test/`; all passed. See docs/released/release-0.37.0.md.

## 0.36.0 - Typed properties and editable grids (2026-12-11)

- **Property panel** (release F of Collumii's Obsidian parity plan): Edit shows a note's front matter as a panel of typed rows (tick, date, number, choice, list, text) with remove, **+ Add** (names other notes use offered) and **Edit as text** (the YAML, as clicking the old "Properties ▸ N settings" line did). A change rewrites only its line, keeps the rest and the line endings, is one undo, and is refused while read only. New `src/properties.js` (spec parsing, minimal front matter rewrite, type guessing), shared with Slate Viewer through `SlateMarkdownEditor.properties`.
- **Declared types**: a template's `properties:` block (`name: type [a|b|c] [read-only]`); Metatrash answers the declared and used properties of a folder, which the host passes through the new optional `cardHost.properties(source)`.
- **Editable grids**: `edit: yes` on a folder `show: grid` card edits cells in place through the new optional `cardHost.setProperties(file, set, remove)`; ticks flip at once, choices are a list, Escape cancels, errors show as a toast. `edit` with `sql:` is a card error; `parseCard(...).grid.edit` is new.
- `src/slate.js`, `src/live-preview.js`, `src/cards.js`, `slate.css`, `slate-editor.d.ts` (`SlateCardHost.properties`/`setProperties`, `SlateProperty*` types, `SlateEditorFacade.properties`), README (**Properties and editable grids**). `APP_VERSION` 0.36.0.
- `test/properties-check.mjs` (new, fixture `test/fixtures/properties.json` shared with Metatrash and Slate Viewer), `test/front-matter-check.mjs` (panel edits and remove, now in the release workflow) and `test/cards-check.mjs` (an editable lens). Claude ran every check in `test/`; all passed. See docs/released/release-0.36.0.md.

## 0.35.0 - Keyboard: slash commands, folding, word count (2026-12-10)

- **Slash commands** (release C of Collumii's Obsidian parity plan): in Edit and Source, `/` at the start of a line or after a space lists headings 1 to 3, to-do, bulleted and numbered lists, quote, callout, table, diagram, dashboard card, form field, code block, maths, divider, highlight, footnote, today's date, the time, and (with `wikiHost.suggest`) link to note and embed file, narrowed as you type (`/todo` finds "To-do"). Nothing opens inside code. The host adds rows after Slate's through the new `slashHost` mount option or `setSlashHost()` (`{ commands(query) }` giving `{ label, detail?, keywords?, text, block? }`, `text` a string or a function called only when picked); Slate Viewer lists a folder's templates there. New `src/slash-commands.js`; `src/wiki-suggest.js` now builds one completion list for `[[` and `/` (`editorCompletions`).
- **Folding**: headings fold to the next heading of the same or a higher level, list items over their indented children, never inside code. A ▾ shows in the gutter on hover; Ctrl+Shift+[ and Ctrl+Shift+] fold and unfold at the cursor; new `foldAll()` and `unfoldAll()`. New `src/folding.js`.
- **Word count**: the status bar shows words and characters after the front matter, "2 of 6 words · 9 of 33 characters" with a selection; new `getStats()` and `slate:stats` event.
- **Host edits as the person's own**: new `insertText(text, { cursor })` (Slate Viewer's Insert Template) and `replaceRanges(ranges)` (its Replace in the Find bar), each one undo, `slate:change` fires; false in Preview, while read only, showing changes or filling in.
- The status bar no longer says "Host controlled" when the host saves the document (it is left blank).
- `src/source-editor.js`, `src/slate.js`, `slate-editor.d.ts` (`slashHost`, `SlateSlashHost`, `SlateSlashCommand`, `SlateStats`, the new methods), README (**Keyboard: slash commands, folding, word count**). `APP_VERSION` 0.35.0.
- `test/keyboard-check.mjs` (new, in the release workflow): slash lists, filtering, block commands on their own line, host rows (string, function and promise), nothing inside code, folding by heading and list with the keys and `foldAll`, word counts with front matter and a selection, `insertText` and `replaceRanges` with one undo, all under Core's page policy. Claude ran it and every other check in `test/`; all passed. See docs/released/release-0.35.0.md.

## 0.34.0 - [[ suggestions (2026-12-09)

- **Typing `[[` suggests notes** (release B of Collumii's Obsidian parity plan, small bug 42): in Edit and Source, `[[` (or `![[`) opens a completion list that the host fills through the new optional `wikiHost.suggest(query, { embed })`, which answers `{ name, label?, detail?, kind? }` rows (Slate Viewer asks Metatrash's finder: names, aliases, then text matches). Picking one writes `[[name]]` (an alias row `[[note|alias]]`), without doubling a `]]` already there; the last row always keeps what was typed (detail "new note", or "as typed" for an embed). Nothing is asked inside code, after `|` or after `#`. A host without `suggest` sees no change. New `src/wiki-suggest.js` (`@codemirror/autocomplete` ^6.20.4, MIT), `src/source-editor.js` (`getWikiSuggest` option), `src/slate.js` (passes `wikiHost.suggest`), `slate-editor.d.ts` (`SlateWikiHost.suggest`, `SlateWikiSuggestion`). `APP_VERSION` 0.34.0.
- `test/wiki-suggest-check.mjs` (new, in the release workflow): the list opens on `[[` with the host's rows and the "new note" row, Enter or a click writes the link (alias and text rows too), an existing `]]` isn't doubled, an embed keeps its `!`, code blocks, code spans and text after `|` ask nothing, and a host without `suggest` shows no list, all under Core's page policy. Claude ran it and every other check in `test/`; all passed. See docs/released/release-0.34.0.md.

## 0.33.0 - Obsidian Markdown (2026-12-07)

- **Obsidian Markdown** (release A of Collumii's Obsidian parity plan, Company repo docs/collumii-vs-obsidian.md; Dave 2026-12-07): Slate reads the Markdown Obsidian writes, in Edit, Source, Preview, cards, Show Changes, fill mode and print, all from one set of rules in the new `src/markdown-extras.js` (Edit's parser extensions, and the helpers Preview and the HTML pipeline use):
  - **Callouts**: `> [!type] Title`, GitHub's five kinds and Obsidian's with their other names, an unknown kind drawn as a note; `-` starts folded and `+` open but foldable; folded ones print open. Slate's own colours (`--slate-callout-<kind>`, per theme) and icons. A block in Edit, like a table.
  - **==Highlights==** and **~~strikethrough~~** with toolbar buttons (strikethrough was only in an edition until now; an edition that adds its own should drop it).
  - **%%Comments%%**, inline or over several lines: dimmed in Edit and Source, hidden in Preview and print.
  - **Footnotes** `[^1]`, `[^name]` with `[^name]: text` (indented or following lines belong to it) and inline `^[text]`, numbered by first mention; a mention with no definition stays text. Preview lists them at the end with ↩ links, a number's tooltip shows its note, Document Nav has a Footnotes entry and `getOutline().footnotes` gives `{ count, line }` (null with none). Edit draws the numbers.
  - **Maths** with KaTeX 0.16.47: `$…$` (Pandoc's rules, so `$5 and $10` is money) and `$$…$$`. KaTeX is in the new `maths/` (`maths.js` and `maths.css` with its fonts inside, built by `npm run build:maths` from `src/maths-entry.js`), loaded only when a note has maths, from beside `slate.js` or the new `mathsUrl`. `trust: false`, so `\href` and friends draw nothing that runs.
  - **#tags** drawn as tags; a click in Preview (Ctrl+click in Edit) fires the new `slate:tag` event.
  - **Links to headings and blocks**: `[[note#heading]]`, `[[note#a#b]]`, `[[note#^id]]` (a line ending ` ^id` names its block), shown as "note › heading" without an alias; `data-note-name` is the note alone and `data-anchor` the rest, for the host to open and then call the new `revealAnchor(anchor)`. `[[#heading]]` and `[[#^id]]` are links inside the note (`.slate-anchor-link`), followed by Slate.
  - **Embeds** `![[picture.png|300]]`, video, audio, PDFs and other files, and `![[note]]`, `![[note#heading]]`, `![[note#^id]]` shown in a box. The new `wikiHost` (`{ resolve(name, kind), read(name) }`, a mount option or `setWikiHost()`) finds them; without one, files are looked for by name beside the page and a note embed is a link. Embedded notes stop after three levels or a loop.
- **YouTube and Vimeo without their scripts** (Dave 2026-12-09, "Yes, players only, in release A"): Slate no longer loads YouTube's IFrame API or Vimeo's player.js into the page. Both players are plain frames (YouTube's `youtube-nocookie.com/embed/` with `enablejsapi=1`, Vimeo's `player.vimeo.com/video/`), and the new `src/video-bridge.js` follows them by postMessage, taking a message only from that frame's window and that player's site: YouTube's `listening`/`infoDelivery`/`onStateChange` (the time moved on between reports while playing) and Vimeo's `ping`/`ready`/`timeupdate`/`ended`. Locked `[>]` watch tasks complete exactly as before, so they now work on pages that allow no other site's script (Collumii's app page, whose policy lets in only these two players' frames from Core 0.127.0). A player that hasn't answered 30 s after loading says Slate can't tell when the video has been played. Slate speaks to a frame only once the player is in it, so a lazy frame further down the page (not loaded until scrolled to) puts no "target origin does not match" warnings in the console. Loom and generic embeds are unchanged (they still need the host to allow their frames).
- `src/slate.js`, `src/live-preview.js`, `src/source-editor.js`, `slate.css` (a section at the end), `slate-editor.d.ts` (`mathsUrl`, `wikiHost`, `SlateWikiHost`, `SlateEmbedKind`, `SlateTagEventDetail`, `SlateOutline.footnotes`, `setWikiHost`, `revealAnchor`), `package.json` (`katex` ^0.16.47, MIT; `build` also builds `maths/`), `scripts/build-maths.mjs`, README (**Obsidian Markdown**). `APP_VERSION` 0.33.0.
- `test/obsidian-check.mjs` (new, with `test/obsidian-sample.md`) checks the sample note in Preview, Edit, Source and print under the Content-Security-Policy Core gives its pages, with and without a `wikiHost`, and hostile input in Preview and Edit; `test/markdown-extras-check.mjs` (new) checks the rules on their own. `test/video-players-check.mjs` (new) runs YouTube and Vimeo stand-ins (served by Playwright as the players' own sites) under the policy Core 0.127.0 gives its pages: the watch task ticks at the end in Preview and Edit, skipping ahead leaves it locked with "% played without skipping", a message forged by the page is ignored, a player that never answers is reported, a player further down the page is sent nothing until it loads, and no other site's script loads. All three run in the release workflow, which also keeps `maths/`. Claude ran them and every other check in `test/`; all passed. See docs/released/release-0.33.0.md.

## 0.32.0 - Live editing (2026-12-07)

- **Live editing** (step 3 of Collumii's autosave and live editing design, Dave 2026-12-07 "clear the decks"): Slate takes part in CodeMirror's collaborative editing (`@codemirror/collab`). The host starts it with the authority's text and version (`startCollab`), sends what `getSendableUpdates()` gives after each change, and passes everyone's changes in order to `receiveUpdates()`; Slate moves its own unsent changes over the ones that came first. Other people's changes refresh Preview, stats and the outline, fire `slate:change` with `remote: true`, and are not undone by Undo. `setRemoteCursors()` draws the others' cursors and selections with their names, a colour each. `src/source-editor.js`, `src/slate.js`, `slate.css`, `slate-editor.d.ts`, `package.json` (`@codemirror/collab` ^6.1.1).
- `test/collab-check.mjs` checks two editors typing at once converge through an authority that refuses changes on an old version, remote changes are announced as remote and kept by Undo, and cursors draw under a strict Content-Security-Policy. See docs/released/release-0.32.0.md.

## 0.31.1 - Wide tables scroll inside their card (2026-12-06)

- **A table wider than its card scrolls inside it** (Dave's next small-bugs batch, item 35): a `show: table` card (or a Markdown card holding a wide table) next to other cards pushed past the card's edge and over its neighbour. The card's body now scrolls sideways (`.slate-card-body { overflow-x: auto }`), and in Edit a card in a side-by-side group can't grow wider than the group (`.cm-slate-cards > .live-block { max-width: 100% }`). `slate.css` only; `APP_VERSION` and the built `slate.js` say 0.31.1. See docs/released/release-0.31.1.md.

## 0.31.0 - Cards side by side in Edit (2026-12-05)

- **Cards side by side in Edit** (Dave's small bugs item 23d): ```card blocks next to each other (only blank lines between them) are drawn as one block in Edit, laid out like Preview: side by side, `size: wide` taking two places and `size: full` a whole row. Before, each card was its own row in Edit, so a dashboard looked different in each view. A card's ✎ (or a click on the card) opens the group's text with the cursor at that card. `src/slate.js` (`groupCards`, a `cards` block in `renderLiveWidget`), `src/live-preview.js` (the ✎ and click go to the card's line), `slate.css` (`.cm-slate-cards`).
- `test/cards-check.mjs` checks the group in Edit (one group, cards sharing a row, narrower than the page) and that a card's ✎ puts the cursor at that card. Claude ran it with `hostile-check`, `embeds-check`, `forms-flow-check`, `form-sections-check`, `blockquotes-check`, `code-blocks-check`, `front-matter-check` and `reveal-hold-check`; all passed. See docs/released/release-0.31.0.md.

## 0.30.0 — 2026-12-05

- **Grid cards**: `show: grid` is a table to browse, from a `source:` or `sql:`, with pages (`page-size`, 25 by default, at most 200), sorting by any column header, a search box (`search:` names the columns it looks in) and a choice of values per `filters:` column. A `sql:` grid asks the host for one page at a time (`SlateCardQuery.page`: size, offset, sort, desc, search, columns, filters; or `values` for a filter's choices) and shows the `total` it answers, so Metatrash 0.114.0 pages, sorts and filters large tables with SQL. A `source:` grid gets up to 500 rows once and pages them in the browser (`gridPage`, `gridValues` in `src/cards.js`), so it also works without SQL. The view (page, sort, search, filters) survives the card's refresh. First column of a folder's rows links to the file, as in a table. `search`, `filters` and `page-size` are refused on other cards; `group` and `measure` on a grid. New `slate.css` rules (`.slate-grid-*`), `slate-editor.d.ts` (`SlateCardPage`, `total`).
- `test/cards-check.mjs` checks the grid's parsing, `gridPage` and `gridValues`, a 60-row sql grid (pages, Last, sorting both ways, a filter, search, nothing matching, the page the host was asked for) and a source grid (pages, filter, file link). Claude ran it with `hostile-check`, `embeds-check`, `forms-flow-check`, `blockquotes-check` and `code-blocks-check`; all passed. See docs/released/release-0.30.0.md.

## 0.29.1 — 2026-12-05

- **MIT License**: Slate is now under the MIT License, in `LICENSE` at the root (Dave, 2026-12-04). No code change; `APP_VERSION` and the built `slate.js` say 0.29.1. See docs/released/release-0.29.1.md.

## 0.29.0 — 2026-12-04

- **SQL cards**: a dashboard card can read with `sql:` instead of `source:`, one SELECT on one line over the space's data sources (Metatrash 0.112.0 `execute_sql`): `show: bar` and `sql: SELECT type, sum(hours) FROM service_jobs GROUP BY type`. It works for count, list, table, pie, bar and line cards. A chart takes the first column as its label and the second as its number, a count shows the first value of a one-row answer (else the number of rows), and a table or list shows the rows with their column names (`columns` still picks some). `source` and `sql` can't both be given, and `where`, `group`, `measure`, `sort` and `limit` belong in the SELECT. The host runs it: `SlateCardQuery` gains `sql` and `source` becomes optional (`slate-editor.d.ts`). Slate Viewer 0.63.0 sends it to the website as a read-only query; the desktop app says SQL cards show on the website. `src/cards.js` (`parseCard`, new `sqlCardResult`), `src/slate.js` (`loadCard`).
- `test/cards-check.mjs` checks parsing, `sqlCardResult`, a bar chart and a table from SQL, and a failing query's message. Claude ran it with `hostile-check`, `embeds-check`, `forms-flow-check`, `blockquotes-check` and `code-blocks-check`; all passed. See docs/released/release-0.29.0.md.

## 0.28.2 — 2026-12-03

- **Security: image alt text stays inside its quotes** (security audit 2026-12-03, F-01): the inline renderer wrote `alt=""${...}"`, with a stray quote, so the alt text of an image in a table cell, heading, list item or card landed outside the attribute and every word became an attribute of its own. `![x onerror=... style=position:fixed;inset:0 ](...)` gave the picture an `onerror` handler and a full-page `style`. On the website the page's Content-Security-Policy stopped the handler but not the style (a full-screen picture over the page, a phishing risk); in Slate Viewer on the desktop, which had no policy, the handler ran. Now `alt="${...}"` (`inlineMarkdown` in `src/slate.js`). Paragraph and standalone images were never affected (they are built with the DOM).
- `test/hostile.md` gains the attack in a table cell, a linked image and a heading, and `test/hostile-check.mjs` now also fails when a Markdown image carries any attribute beyond `src`, `data-md-url`, `data-attachment-id`, `alt`, `title` and Slate's own `contenteditable` / `data-source-ignore`. Claude ran it against the 0.28.1 build (34 problems: the handler ran in every mode) and the fixed build (clean).

## 0.28.1 — 2026-12-01

- **Slate reports the right version**: 0.28.0 shipped with `APP_VERSION` still `'0.27.0'` in `src/slate.js`, so `slate.js` (and the Company 0.96.88 check script) named the old version. It now says 0.28.1. No other change. From now on the Company release helper refuses a Slate release whose `APP_VERSION` doesn't match `package.json`.

## 0.28.0 — 2026-11-30

- **Front matter's title as the page heading** (Dave, small bugs batch item 16): when a Markdown file starts with front matter holding `title:` (else `subject:`) and has no `# ` heading of its own, Preview shows that value as the page's top heading and Document Nav lists it, with the document's sections under it. Display only: nothing is written into the file. `frontMatterHeading`, `showFrontMatterTitle`, `parseDocumentOutline` in `src/slate.js`; `slate.css`.
- **Front matter collapsed in Edit**: the block shows as one quiet line, "Properties ▸ 3 settings" (with the title heading under it when it has one), and opens to its YAML when clicked or when the cursor goes into it; it closes again when the cursor leaves. Source is unchanged. A `frontmatter` block in `detectLiveBlocks` / `renderLiveWidget` (`src/slate.js`) and `src/live-preview.js`.
- `test/front-matter-check.mjs` (new) checks the heading in Preview and Nav, the subject fallback, a document's own heading winning, and the collapsed line opening on click with the file unchanged. Claude ran it and every other check in `test/` on Linux; all passed. `slate.js` is built on the laptop (`npm run build`).

## 0.27.0 — 2026-11-29

- **Form sections** (Collumii workflows, Metatrash 0.108.0): a line holding only `{{section id=manager title="Manager approval"}}` starts a section, and every field belongs to the section it follows. `parseForm` gives `sections` (`{ id, title, line }`) and each field its `section`, and refuses what the server refuses: a section line with anything else on it, one after the first field, a repeated or badly formed id, a section without fields, more than 20, any in a quiz. Fill mode and `fillMarkdown` never show the section lines. `src/forms.js` (`readSection`, `sectionHidden`).
- **Fill in one section**: `startFill({ template, section, earlier })` fills in `template` (the host's text, not the open document) showing only `section`'s questions; `earlier` holds the answers of the sections before it, which show-if questions may look at. Checks and the answers sent cover that section only. Slate Viewer uses it for a workflow step's task file. `src/slate.js`.
- `test/form-sections-check.mjs` checks the parsing, the refusals and the one-section view; Claude ran it with `forms-flow-check`, which passed. `slate.js` must be built on the laptop (`npm run build`): the VM has only the Windows esbuild.

## 0.26.2 — 2026-11-23

- **Diagrams fit at any page zoom**: a host that zooms the page with CSS `zoom` (Slate Viewer's Ctrl+wheel, Ctrl+= and Ctrl+− on the website set it on `<html>`) made Mermaid measure labels at the zoomed size, so at 90% every box was 10% too small and text was cut off, while the same page at 100% was fine. Mermaid's scratch element is now zoomed back to 1 while it measures (an adopted stylesheet, allowed under a strict CSP: `measureUnzoomed`), and diagrams are drawn again when the zoom on `<html>` or `<body>` changes (`watchPageZoom`; the cache is per theme and zoom). `src/slate.js`.
- `test/diagram-labels-check.mjs` also zooms the page to 90% and 130% and checks the diagram is drawn again and fits; 0.26.1 fails it. Claude ran it, `reveal-hold-check` and `diagram-zoom-check`, which passed. See docs/released/release-0.26.2.md.

## 0.26.1 — 2026-11-23

- **Diagram labels no longer get cut off** on pages with a strict Content-Security-Policy (Metatrash and Collumii pages, Slate Viewer): Mermaid sizes each label with a `style=""` attribute (width, line-height, wrapping) and measures it that way, but the policy dropped those attributes when the drawing went into the page, so labels took Preview's line-height 1.7 and `overflow-wrap: anywhere`, grew taller and wrapped differently, and their last line or end was clipped. The attributes are now applied through the CSSOM, which the policy allows (`applyDiagramStyles` in `src/slate.js`, in the page and the full-size copy), and the diagram box resets Preview's text settings (`slate.css`).
- **Diagrams wait for their font**: a diagram is drawn once the diagram font (`Inter`, then `Segoe UI`) has loaded, or after 3 seconds, so a web font that arrives late (the site's Inter) doesn't leave labels measured in the narrower fallback and too wide for their boxes (`diagramFontsReady`).
- **Outline clicks and #anchor links land on the heading**: the jump was worked out from where the heading was when it started, but diagrams (and pictures or embeds) above it could still be drawing and change height afterwards, leaving the heading part way down the page or above it; clicking again got closer each time. Now, after `revealLine` in Preview, each change of size puts the heading back at the top (instantly, ending a smooth scroll on its way to the old place) until the reader scrolls, clicks or types in the page, another document opens, the host restores a place, or 15 s pass (`holdPreviewLine` in `src/slate.js`). Slate Viewer's Document Nav and its #heading addresses on the site both use `revealLine`, so they need no change.
- `test/reveal-hold-check.mjs` checks a jump made while diagrams are drawing ends on the heading, jumps back and forth still scroll smoothly and end on the heading, and the reader's own scroll is left alone.
- `test/diagram-labels-check.mjs` checks every label fits its box under a strict policy with a late web font, in the page and full size. Claude ran both new checks (each fails on 0.26.0) and `diagram-zoom-check`, which passed. See docs/released/release-0.26.1.md.

## 0.26.0 — 2026-11-19

- **Zoom and pan diagrams**: a dense Mermaid diagram drawn to the page's width no longer has to stay too small to read. In the page (Preview, Edit and Show Changes), Ctrl+wheel (⌘ on a Mac) zooms a diagram where the pointer is and Ctrl+drag moves it; the plain wheel still scrolls the page, and a host's own Ctrl+wheel (Slate Viewer's page zoom) doesn't hear it. Zooming changes the SVG's `viewBox`, so the drawing stays sharp. Once zoomed, a ⟲ button at the diagram's top right shows the whole diagram again; printing always does.
- **Full-size diagrams**: the expand button at a diagram's top right (next to ✎ in Edit) opens a copy over the whole window, with the page faded behind it. There the plain wheel zooms, dragging moves it (two fingers pinch on a touch screen), double-click or 0 shows the whole diagram, + and − zoom, and Esc, ✕ or a click on the faded page closes it, returning focus to the button. The copy gets its own id, so its arrowheads and Mermaid's styles work as they do in the page. In Edit, the buttons and Ctrl+drag don't open the source; a plain click still does. `src/slate.js` (`bindDiagramZoom`, `openDiagramOverlay`), `slate.css` (`.slate-diagram-tools`, `.slate-diagram-overlay`).
- `test/diagram-zoom-check.mjs` (with `test/diagram-zoom-page.js`) checks all of it under a strict Content-Security-Policy. Claude ran it with `code-blocks-check`, `cards-check`, `embeds-check`, `hostile-check`, `forms-flow-check` and `blockquotes-check`, which all passed. See docs/released/release-0.26.0.md.
- **Coloured code files**: `setPlainText(true, { fileName })` colours a file that isn't Markdown by the language its extension names (or a whole name such as `Dockerfile`), with CodeMirror's language packs (`@codemirror/language-data`, about 140 languages); nobody names the language, and one CodeMirror doesn't know (`.txt`) stays plain. Edit and Source also get the language's indenting. `getCodeLanguage()` says which language it is. `src/code-languages.js`, `src/source-editor.js` (`setCodeLanguage`, `codeHtml`).
- **A code file's Preview is the editor, read only**, instead of a `<pre>` of the whole text: it keeps its colours and only draws what is on screen, so long files open quickly. Printing a code file prints all of it, coloured (`pre.slate-print-code`, made at `beforeprint`).
- **Coloured fenced code blocks** in Preview, cards, Show Changes and fill mode, by the fence's language: a name or alias (`python`, `js`, `C++`) or an extension (`py`, `ts`). No editor is made: the language's parser reads the block and Lezer's `highlightTree` wraps its text in spans, so the text, copying and the Copy button are unchanged. `<code>` gets `data-language` (the info string's first word). Unknown names and blocks over 200,000 characters stay plain.
- **One set of code colours** for both: classes `tok-keyword`, `tok-string`, `tok-comment`, `tok-function`, `tok-type`, `tok-tag` and so on, coloured per theme (light, dark, paper) through `--code-*` variables in `slate.css`.
- **languages/**: the language list (`languages/languages.js`) and a chunk per language (`languages/chunks/`), built by `npm run build:languages` (`scripts/build-languages.mjs`, part of `npm run build`) and loaded only when code shows, from next to `slate.js` or the new `languagesUrl` option. The chunks have no CodeMirror of their own: they use the one in `slate.js`, which leaves its CodeMirror modules on `globalThis[Symbol.for('slate.codemirror')]` (this keeps all of `@codemirror/language`, `@lezer/common` and `@lezer/highlight` in `slate.js`: about 67 KB more, 22 KB gzipped).
- **No Preview button**: the view switcher is Edit | Source. Preview is the host's read-only switch (Slate Viewer's Read Only, the site's editing switch off), Ctrl+E or `setWorkspaceMode('preview')`. `test/hostile-check.mjs` sets the mode through the API instead of clicking the button.
- `test/code-colour-check.mjs` (with `test/code-colour-page.js`) checks the colouring in a browser under a strict Content-Security-Policy. Claude ran it and all the other checks, which passed.

## 0.25.0 — 2026-11-19

- **Longer fences hold shorter ones**: a fenced block closes only on a line of the same character (backticks or tildes), at least as long as the one that opened it, with nothing else on it, as in CommonMark. So a block opened with four backticks can show a three-backtick `card` block as text, as the dashboards guide does; before, the first ``` inside it ended it. `~~~` fences now work too, and a block inside a list item loses the list item's indent. Preview, Edit's blocks and the outline use the new `src/fences.js`.
- **Code spans of any length**: ```` ```card ```` shows ```card. A code span opens with a run of backticks and closes at the next run exactly as long; one space just inside each end is padding. Both Preview renderers (`inlineMarkdown` and the source-mapped paragraphs) use it. A run with no closer stays as typed.
- **Copy button on code blocks**: every fenced block that shows text (any language, or none) has a faint copy icon at its top right, clearer on hover or keyboard focus and always faint on touch screens. It copies the block's text without the fences and shows "Copied" for a moment; cards, diagrams and embeds have none, and it doesn't print. `slate.css` `.slate-code`, `.slate-code-copy`.
- `test/code-blocks-check.mjs` checks all three. Claude ran it with `blockquotes-check`, `cards-check`, `embeds-check`, `forms-flow-check` and `hostile-check`, which all passed. See docs/released/release-0.25.0.md.

## 0.24.2 — 2026-11-18

- With the formatting buttons hidden (plain text, Show Changes, filling a form), Edit | Preview | Source stay at the right of the toolbar, as in Preview, instead of moving to the left. `slate.css`.
- `data-slate-version` and the one-editor error now say the real version (they said 0.24.0 in 0.24.1). `src/slate.js`.

## 0.24.1 — 2026-11-18

- **Plain text**: `setPlainText(true)` (and `isPlainText()`) is for a file that isn't Markdown, such as a .txt, a .csv or C source. Preview shows its text as it is, in the editor's font (`pre.slate-plain-text`), with no Markdown, cards or diagrams; Edit and Source edit it with no Markdown language, highlighting, live preview or spell check, and the formatting buttons are hidden. `src/slate.js`, `src/source-editor.js`, `slate.css`, `slate-editor.d.ts`. Slate Viewer 0.44.1 turns it on for every file that isn't Markdown, until there are renderers for CSV and other types.
- **No ligatures in code**: the editor and code in Preview turn off the font's ligatures, so `!=`, `->`, `>=` and `===` show as typed, not as `≠` or arrows (Cascadia Code draws them joined). `slate.css`.
- A form without `submitTo` now says to name a folder such as `done/` in this space or `/owner/hr-review/leave/` in another, matching Metatrash Core 0.99.1, where a path without a leading `/` is a folder of the form's own space and `/owner/space/folder/` another space. `test/cards-page.js`'s form uses `done/`. No other change.

## 0.24.0 — 2026-11-18

- Dashboard cards: a fenced block tagged `card` (`key: value` lines, and for a Markdown card its own text after `---`) is drawn as a card in Preview, Edit (a block like a diagram, ✎ for the source), Show Changes and print. `show` is count, list, table (headers sort), pie, bar, line, markdown or form; `size` normal, wide or full, side by side in a grid; `show-if` uses `@count`, `@time`, `@today`, `@weekday`, `@me` and `@done`. The data comes from the host (`cardHost` option, `setCardHost()`, `refreshCards()`), which answers with the viewer's own access; Slate Viewer 0.44.0 asks Metatrash Core 0.99.0. A card with a mistake shows the message above its source. New `src/cards.js`.
- Charts: pie, bar and line cards load `charts/charts.js` (Chart.js 4.5.1, built from `src/charts-entry.js` by `npm run build:charts`, part of `npm run build`) from next to `slate.js` or `chartsUrl`, only when a page has one. Colours are `--slate-chart-1` to `--slate-chart-8` per theme, in a fixed order checked for colour-blind separation against each theme's panel; a pie's slices take them in order (past eight, the smallest share one slice, Other), bars and lines are one colour, and a count is in the text colour. Charts draw on a canvas, so a page without `style-src 'unsafe-inline'` allows them.
- Form cards: a notice (a `.md` file with no fields) shows its text and an Acknowledge button; a form is filled in on the card and sent through the host, with the server's refusals shown by field. Fill mode's code now works on a fill object of its own, so the page's fill and any number of card fills don't share state; the page's fill behaves as before.
- `test/cards-check.mjs` (with `test/cards-page.js`, a pretend host) serves the folder over HTTP under a strict Content-Security-Policy and checks parsing, every card kind, sorting, links, a notice, a refused then accepted form, Edit, no host, the grid and that nothing but CodeMirror's own `<style>` is refused. Claude ran it, `embeds-check`, `hostile-check`, `forms-flow-check` and `blockquotes-check`, and a browser check of the page's fill mode; all passed. See docs/released/release-0.24.0.md.

## 0.23.1 — 2026-11-17

- The optional light theme is now `themes/green.css` (was `themes/bartco.css`, same rules); `index.html`, the README and an old CHANGELOG line follow it. No editor change. Released with Company 0.96.55; see docs/released/release-0.23.1.md.

## 0.23.0 — 2026-11-14

- Named embeds: an edition (`src/edition.js`) can offer `embeds`, `{ name: { label, mount(element) } }`, and a fenced block tagged `embed` whose only line is one of those names is drawn by it in Preview, Edit (as a block like a diagram, with a ✎ button for the source), Show Changes and fill mode. Any other name, a block of several lines or an embed that throws stays an ordinary code block, so documents still can't carry script or styles. The public edition has none. Collumii's site uses it for the support card on its home page (Company 0.96.46).
- `test/embeds-check.mjs` builds Slate with `test/embed-edition.js` and checks embeds in Preview and Edit (drawn, their own buttons work, other names stay code); `test/hostile.md` gains `embed` blocks naming markup and `__proto__`. Claude ran it, `hostile-check.mjs` and `blockquotes-check.mjs`; see docs/released/release-0.23.0.md.

## 0.22.0 — 2026-11-09

- Forms: fields take `default=` and `show-if=`, read as Metatrash Core 0.95.19 reads them (`src/forms.js`). Fill mode starts each field at its default; `startFill()` takes `person: { name, email }` for `@name` and `@email`, and a field whose person value isn't given stays blank with "Your name, added when sent", left out of the answers so the server fills it in. Questions whose `show-if` isn't met are hidden with their block and drawn again as answers change, keeping the person's place; Send checks and hands over only the questions asked. `getForm()` fields carry `default` and `showIf`.
- Forms: `autoFlow: true` in the front matter makes the headings steps. What comes before the first heading always shows; each later step appears once every question asked in the steps before it is answered, with "The next step appears when this one is done." below the last one shown.
- Forms: `{{photo name=… max=N required}}` (1 to 10 photos, default 1; 20 in a form; not in quizzes, not a default or show-if). Fill mode offers Take photo (phones: the camera) and Choose photo, scales each picture to at most 1600 pixels on its long side as a JPEG at 85% (which drops its Exif, including location), and shows thumbnails with a remove button. Send hands the answer over as a list of data URLs; `fillSnapshot()`, `slate:form-input` and `endFill()` leave photos out so hosts don't keep them in drafts. New styles in `slate.css`.
- `test/forms-flow-check.mjs` (run with Node) checks the parser, defaults, auto flow, photo fields and show-if against `test/guided-form.md`, the same template as Core's Go tests. Claude ran it and a browser check of fill mode; David runs the release. See docs/released/release-0.22.0.md.

## 0.21.2 — 2026-11-08

- Tables preserve whole words when allocating column widths, so short keys such as `name`, `when` and `every` are no longer squeezed into letter fragments beside long descriptions. Oversized words and URLs can still wrap. Applies to rendered editing, Preview and print. See docs/released/release-0.21.2.md. David runs builds and acceptance checks; none run by Codex.

## 0.21.1 — 2026-11-04

- Preview groups consecutive quoted lines into one blockquote. A bare `>` separates paragraphs inside that quote instead of creating an empty strip; ordinary wrapped lines form one paragraph. Nested quotes, headings, lists and code are rendered inside their quote container.
- Quote blocks keep their original source and line counts when switching modes. Quoted task checkboxes update their own source line without losing quote markers or modifying neighbouring tasks.
- Added `test/blockquotes-check.mjs` for browser regression coverage, including the Metatrash plans announcement and blocked script URLs. David runs builds and tests; none were run while preparing this release. Follow `docs/released/release-0.21.1.md`.

## 0.20.1 — 2026-10-31

- A link or image whose address holds a control character or tab, such as `[x](\u0001javascript:…)` with a real U+0001 before `javascript:`, is no longer made a link. Browsers drop those characters before reading the address's scheme, so such a link was a `javascript:` link that the check for `javascript:` missed. It shows as text, like other refused links. (Pages that forbid inline script, such as metatrash.com, never ran it.)
- `test/hostile.md` is a document full of attempts to run script (script and event-handler tags, `javascript:` links in many spellings, `data:` pages, table cells, tasks, wiki links, Mermaid), and `test/hostile-check.mjs` opens it in the built `slate.js` in Edit, Preview and Source, clicks every link, and fails if anything ran or any script-capable attribute or address is left in the page. It needs Playwright (see the file's first lines).

## 0.20.0 — 2026-10-30

- Preview and print show a few plain HTML tags written in the text: `<br>` (also `<br/>` and `<br />`) breaks the line, which is the only way to put several lines in one table cell, and `<b>`, `<strong>`, `<i>`, `<em>`, `<u>`, `<s>`, `<del>`, `<ins>`, `<mark>`, `<sub>`, `<sup>`, `<small>`, `<kbd>` and `<code>` work as their names say. Only the bare tags: a tag with attributes, any other tag, and HTML inside backticks stay as typed, so a document still can't run scripts or change the page.

## 0.19.5 — 2026-10-26

- Print: no blank last page. Blank lines at the end of the document and Preview's own top and bottom space are left out, so the page margins are the document's margins.
- Print: a paragraph that is only links is left out whatever separates the links, including invisible characters.

## 0.19.4 — 2026-10-26

- Print: a heading is never the last thing on a page. Before, the blank line after a heading let the page break there, leaving the heading at the bottom with its table or text on the next page.

## 0.19.3 — 2026-10-26

- Print flows better. Each `##` section that won't fit on what is left of a page starts on the next page (a `###` section within it does the same), so a heading is no longer left at the bottom of a page with its text or diagram on the next. Headings stay with what follows them, and table rows, code blocks and quotes are not split.
- Print leaves out paragraphs that are only links, such as a "Home" link at the top of a page: they're for finding your way on screen.

## 0.19.2 — 2026-10-26

- Print: a diagram taller than the page is scaled down to fit on one page. Before, the printer split its box over several pages and drew the diagram tiny at the end of it.

## 0.19.1 — 2026-10-23

- Preview: a document that starts with front matter or a comment no longer has extra space above its first heading.

## 0.19.0 — 2026-10-23

- Preview hides front matter (the `---` block at the top of a document), as it hides comments. Edit and Source still show it, and it stays out of the outline.
- `startFill({ inPreview: true })` makes the form the document's Preview: Slate switches to Preview, keeps the Edit / Preview / Source switch and has no Stop Filling In. Leaving Preview ends it with reason `'mode'`. The new `slate:mode-change` event (`{ mode, previous }`) tells the host when to start it again.
- `startFill({ readOnly: true })` shows the fields greyed out with no Send, for a page that can't send the form.
- Calling `startFill()` while filling in replaces the form without firing `slate:fill-end`.

## 0.18.0 — 2026-10-23

- Added **forms**: fill mode for form templates (Metatrash 0.49.0). A template's front matter has `form`, `title` and `submitTo`; its fields are `{{type name=… …}}` tokens: `text`, `textarea`, `number`, `date`, `time`, `email`, `phone`, `choice` (one, or several with `multi`), `select`, `yesno` and `sign`, with `required`, lengths, patterns, ranges, and a choice's options from the list below it. `src/forms.js` parses them as Metatrash does.
- `startFill({ answers })` draws the form as in Preview, in place of the document, with inputs for its fields and the template's `<!-- comments -->` shown as hints for the person filling it in. Send checks every answer, shows each problem under its field and fires `slate:form-submit`; the host sends the answers. Also `getForm()`, `isForm()`, `endFill()`, `isFilling()`, `getFillState()`, `getFormAnswers()`, `setFormAnswers()`, `checkForm()`, `setFormProblems()` (the server's, by field), `setFormStatus()`, and the `slate:form-input` and `slate:fill-end` events. The document is never changed.

## 0.17.1 — 2026-10-22

- Preview hides HTML comments (`<!-- … -->`), whole-line, over several lines or inside a line, as GitHub and Obsidian do. They are notes for whoever edits the file, such as a template's instructions; Edit and Source still show them. Headings inside a comment stay out of the outline, and Show Changes doesn't count a changed comment as a change.
- Preview shows a run of underscores, asterisks or tildes (a form's `______` blank) as text. Before, `____` was read as empty bold and disappeared. Emphasis also needs text inside it, not starting or ending with a space, so `a * b * c` stays as typed.

## 0.17.0 — 2026-10-22

- Added **Show Changes**, for reading what changed since another version: `showChanges(markdown, { label, to?, toLabel? })`, `hideChanges()`, `isShowingChanges()`, `getChangesState()` and the `slate:changes-end` event. It shows the changes read only, in place of the document, and works while the editor is read only.
- In Preview the document is drawn rendered, with removed words struck through in red and added words in green. Edited paragraphs, headings, list items, quotes, tables and code blocks are drawn once with the changed words marked; blocks added or removed outright are marked whole. In Edit and Source the Markdown is shown the same way in the merge view.
- The bar over it names the versions ("Changes since version 2", or "Changes from version 1 to version 2" with `to`), counts the changes, steps through them with ↑ and ↓, and has Hide Changes.
- `setChangesToggle(handler)` adds a **± Changes** toggle to the toolbar for hosts that keep versions: on calls the host, which picks the version and calls `showChanges()`; off hides the changes. The toolbar stays visible while read only when there is one, showing only the toggle.
- Compare and Show Changes find each change in long documents with many changes; before, past CodeMirror's default limit, they could show the whole middle of the document as one change.

## 0.16.0 — 2026-10-20

- Added a **paper** theme: a soft, warm page (not white) with near-black text and ink-blue links, for strong contrast without glare. Hosts set `data-theme="paper"` on the host, or mount with `theme: 'paper'`. It's only a set of colour variables in `slate.css`, like light and dark.
- Diagrams in the paper theme are drawn with Mermaid's `base` theme coloured to match the page.

## 0.15.0 — 2026-10-19

- Edit: a plain click on a link in a table (or in a block's caption) no longer opens the link; it places the cursor in that cell to edit it, like links in the text. Ctrl+click opens it. Before, the editor ignored clicks inside blocks, so the browser followed the link into a new window.
- Edit: Ctrl+click on a link in the text opens it reliably. Ctrl+click used to add a second cursor first, which showed the link's syntax and swallowed the click.
- Added `getSourceSelection()` (the cursor or selection as offsets into the Markdown, kept in every mode) and `restoreView({ selection, topLine, focus })`, which puts a saved place back: the selection without scrolling, then the given line at the top of the view, in any mode. Slate Viewer uses them to reopen a folder where you left off.

## 0.14.1 — 2026-10-19

- Diagrams work on pages whose Content-Security-Policy doesn't allow inline styles (Metatrash's website): Mermaid's CSS now goes into a constructed stylesheet (`document.adoptedStyleSheets`) instead of a `<style>` inside each SVG.
- A diagram can't set its own CSS with a `%%{init: {"themeCSS": …}}%%` directive any more; Slate adds `themeCSS` to Mermaid's `secure` keys, since sites show diagrams written by other people.

## 0.14.0 — 2026-10-19

- Diagrams: fenced code blocks tagged `mermaid` are drawn with Mermaid in Preview and Edit. In Edit they are blocks like tables: clicking one (or its ✎) shows the source with the diagram drawn under it as you type. Mistakes show Mermaid's message above the source. Diagrams follow the host's light or dark theme.
- Mermaid lives in the new `mermaid/` folder (`mermaid.js` plus a chunk per diagram type), loaded from next to `slate.js` only when a document has a diagram, so `slate.js` stays the same size. The new `diagramsUrl` mount option points elsewhere. `npm run build` now builds both (`build:slate`, `build:mermaid`).
- Edit re-measures block heights when a table, image or diagram finishes drawing.

## 0.13.0 — 2026-10-19

- Bare web addresses (`https://example.com`, `www.example.com`) and `<https://…>` autolinks are now links in Preview and Edit, as on GitHub. Trailing sentence punctuation stays out of the link.
- Web links show a small ↗ after them in Preview and Edit. In Edit a plain click on the ↗ opens the link without moving the cursor (Ctrl+click on the text still works too). The icon has the class `slate-external-icon` and carries `data-md-url`, so hosts can route it.

## 0.12.0 — 2026-10-17

- Added Compare: `compare(markdown, { label })` shows another version of the document inline with CodeMirror's merge view (red for text only in that version, green for text only in this document), with **Keep this** and **Use {label}** on each difference and **Use all of {label}** and **Done** in a bar above the editor. The document stays editable and saves as usual. Slate Viewer uses it for files that changed on disk while being edited and for sync conflict copies.
- Added `endCompare()`, `isComparing()`, `getCompareState()` and the `slate:compare-end` event.
- Bundles `@codemirror/merge`.

## 0.11.0 — 2026-10-17

- Edit (Live Preview) mode now runs on the same CodeMirror editor as Source, with the Markdown drawn in place: headings, bold, italic, strikethrough, inline code, links, wiki links, bullets, task checkboxes, quotes, rules and code blocks. The syntax shows only around the cursor (the line for headings and quotes, the element for inline formatting, the marker for lists and tasks).
- Tables, standalone images and videos are drawn as blocks in Edit. Putting the cursor on one (arrow keys, clicking a table cell, or a media block's ✎ button) shows its source in the editor font, with an image or video still drawn underneath.
- Undo and redo now work in Edit, and Edit and Source share one history, cursor and scroll position (the line at the top stays put when switching).
- Task checkboxes tick in Edit with a click; video tasks still tick themselves when watched through, in Edit and Preview.
- Enter continues lists, tasks and quotes in Edit, and ends the list on an empty item, as before.
- Ctrl+Click opens a link in Edit.
- `selectSourceRange()` and `setSourceHighlights()` now work in Edit as well as Source, so hosts can use the same find in both.
- Added `getTopLine()`: the zero-based Markdown line at the top of the view, in any mode, for hosts that track the current heading.
- Preview is drawn only while it shows, rather than after every edit.
- Removed Slate's old per-line Edit editor.

## 0.10.0 — 2026-10-16

- Source mode is now a CodeMirror 6 editor instead of a textarea: Markdown syntax colouring, real undo and redo (Ctrl+Z, Ctrl+Y / Ctrl+Shift+Z) including toolbar changes, Tab / Shift+Tab indent, and long documents stay fast. Spellcheck, the toolbar, Ctrl+B / Ctrl+I / Ctrl+K, paste and drop of files and the outline work as before.
- `setMarkdown()` applies only what changed, so in Source mode the cursor and scroll position survive a host reloading a file that changed on disk. It clears the undo history.
- Added `selectSourceRange(start, end, { focus })` and `setSourceHighlights(ranges, current)` so hosts can show find results in Source mode.
- `slate.js` is now built from `src/` with esbuild (`npm run build`), with CodeMirror bundled in. Hosts still load just `slate.js` and `slate.css` (about 385 KB minified, 120 KB gzipped).
- Edit (Live Preview) mode is unchanged in this release.

## 0.9.4 — 2026-10-16

- Added the `outlinePanel: false` mount option for hosts that draw their own document navigation: Slate's outline panel and gutter are hidden and the document takes the full width.
- Added `getOutline()` and the `slate:outline` event (the heading tree with checklist counts) and `revealLine(line)` (scrolls to a heading, or selects it in Source).
- Added the `slate:outline-toggle` event, fired when the outline is shown or hidden by Ctrl+Shift+O, `setOutlineOpen()` or the panel buttons.
- Ctrl+Shift+E no longer switches between Edit and Preview (only Ctrl+E does), leaving it free for hosts.

## 0.9.3 — 2026-10-16

- Added the `resolveUrl(url, { kind })` mount option so hosts can map relative image and link URLs to loadable URLs. The Markdown keeps the original URL, carried on rendered elements as `data-md-url`.
- With `persist: false`, Ctrl+S / Cmd+S now dispatches `slate:save-request` (with `markdown` and `saveAs`) instead of showing the "Saved locally" toast.
- Fixed read-only mode in a full-height host: with the toolbar hidden, the document area collapsed and the status bar took the spare height.
- Wiki links now show their target (`[[Note]]`) as a tooltip instead of a note saying they are document-local, since a host may make them navigable.

## 0.9.2-wire.1 — 2026-08-28

- Extracted the current Wire-bundled Slate 0.9.2 editor into a standalone reusable component project.
- Kept all editor markup, navigation, formatting controls and behaviour inside `slate.js`.
- Preserved direct host mounting, scoped CSS, host-controlled Markdown, attachment callbacks, outline navigation, document completion, read-only Preview and interactive checklist support.
- Split Wire's light-theme overrides into an optional theme file (now `themes/green.css`) so the editor can be reused without that branding while retaining the exact theme when desired.
- Added standalone and host-integration examples plus TypeScript declarations and attachment API documentation.
