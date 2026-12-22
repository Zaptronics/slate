# Slate Markdown Editor Components — 0.43.1

This project is the reusable Slate Markdown editor extracted from the current Wire integration.

The functional editor remains deliberately simple to reuse: **all editor markup, navigation, formatting controls, modes, outline logic, Markdown rendering, checklist logic, media handling, persistence and public API live in `slate.js`**. A host application only needs `slate.js` and `slate.css`.

Edit and Source are one [CodeMirror 6](https://codemirror.net/) editor: Source shows the raw Markdown, Edit draws it in place (Live Preview). Preview is Slate's own read-only rendering. `slate.js` is built from `src/` with CodeMirror bundled in, so hosts still load one script and one stylesheet with no other dependency (see **Building** below).

## What is included

- `slate.js` — complete Slate editor/component (0.43.1), built from `src/` (don't edit it by hand).
- `src/slate.js` — the editor source; `src/source-editor.js` — the CodeMirror editor behind Edit and Source; `src/live-preview.js` — Edit mode's Live Preview drawing; `src/changes.js` — the block and word comparison behind Show Changes; `src/forms.js` — form templates: fields, answer checks and fill mode's text.
- `slate.css` — generic scoped component styling.
- `mermaid/` — [Mermaid](https://mermaid.js.org/) for diagrams, built from `src/mermaid-entry.js`: `mermaid.js` plus a chunk per diagram type. Hosts copy the folder next to `slate.js`; it is loaded only when a document has a diagram (see **Diagrams**).
- `charts/charts.js` — [Chart.js](https://www.chartjs.org/) 4.5.1 for dashboard cards, built from `src/charts-entry.js`. Hosts copy the folder next to `slate.js`; it is loaded only when a page has a pie, bar or line card (see **Dashboard cards**).
- `src/cards.js` — dashboard cards: reading a ```` ```card ```` block, its `show-if` conditions, number formats and table sorting.
- `src/markdown-extras.js` — Obsidian Markdown (0.33.0): the rules for callouts, highlights, comments, footnotes, maths, tags, block IDs, wiki links and embeds, shared by Edit's parser, Preview and the HTML Slate makes for cards and quotes.
- `maths/` — [KaTeX](https://katex.org/) 0.16 for maths, built from `src/maths-entry.js`: `maths.js` and `maths.css` (its fonts inside it). Hosts copy the folder next to `slate.js`; it is loaded only when a document has maths (see **Obsidian Markdown**).
- `themes/green.css` — the current Wire light-theme overrides (green and gold), kept separately so the component can be reused elsewhere without forcing that branding.
- `slate-editor.d.ts` — TypeScript declarations for the host API.
- `index.html` — standalone persistent editor using the green theme.
- `examples/host-controlled.html` — embed Slate in another application while the host owns the Markdown.
- `examples/read-only-checklist.html` — read-only instructions with interactive task checkboxes, matching Wire's published-instructions use case.
- `examples/attachment-handler.html` — host attachment callback example.
- `docs/attachment-api.md` — attachment callback contract.

## Building

`slate.js` is generated. Edit the files in `src/`, then rebuild (Node.js 20 or newer):

```powershell
npm install
npm run build        # minified slate.js, mermaid/, charts/, languages/ and maths/, as committed and shipped
npm run build:dev    # readable slate.js with an inline source map, for debugging
npm run watch        # rebuild on every change while developing
```

Commit the rebuilt `slate.js` (and `mermaid/`, `languages/` or `maths/` when they change) with the source change, so hosts can keep copying the files.
`npm run build:slate`, `npm run build:mermaid`, `npm run build:charts`, `npm run build:languages` and `npm run build:maths` build one of them.

## Run the standalone editor

The simplest option is:

```powershell
python -m http.server 8080
```

Then open `http://localhost:8080/`.

On Windows you can also run:

```powershell
.\start_slate_editor.bat
```

The standalone page uses Slate's local IndexedDB document and attachment storage.

## Minimal host integration

```html
<link rel="stylesheet" href="slate.css">
<div id="assemblyInstructions" style="height:680px"></div>
<script src="slate.js"></script>
<script>
(async () => {
  const host = document.querySelector('#assemblyInstructions');

  const editor = await window.SlateMarkdownEditor.mount(host, {
    markdown: '# Assembly instructions\n\n- [ ] Fit bracket\n',
    persist: false,
    persistSettings: false,
    workspaceMode: 'edit',
    showReadyToast: false,
  });

  host.addEventListener('slate:change', event => {
    saveIntoApplication(event.detail.markdown);
  });
})();
</script>
```

Slate adds `.slate-editor-host` to the supplied host element. All component styles are scoped below that class, so Slate can live directly inside another application without an iframe.

## Optional green (Wire) theme

Load the theme after the base stylesheet:

```html
<link rel="stylesheet" href="slate.css">
<link rel="stylesheet" href="themes/green.css">
```

The optional theme contains the green/gold document styling currently used by Wire. Removing it leaves Slate's original neutral/purple component theme intact.

## Mount options

```javascript
const editor = await window.SlateMarkdownEditor.mount(host, {
  markdown: initialMarkdown,
  persist: false,
  persistSettings: false,
  workspaceMode: 'edit',        // edit | preview | source
  outlineOpen: true,
  readOnly: false,
  interactiveTasks: false,
  theme: 'auto',                // auto | light | dark | paper
  showReadyToast: false,
  attachmentHandler: null,
  resolveUrl: null,
  outlinePanel: true,
  diagramsUrl: '',              // where mermaid/mermaid.js is; default: next to slate.js
  chartsUrl: '',                // where charts/charts.js is; default: next to slate.js
  languagesUrl: '',             // where languages/languages.js is; default: next to slate.js
  mathsUrl: '',                 // where maths/maths.js is; default: next to slate.js (0.33.0)
  wikiHost: null,               // finds and reads other notes for embeds (see Obsidian Markdown)
  slashHost: null,              // the host's own slash commands (see Keyboard, 0.35.0)
  cardHost: null,               // answers dashboard cards (see Dashboard cards)
});
```

### Diagrams and `diagramsUrl`

A fenced code block tagged `mermaid` is drawn as a diagram in Preview and Edit (flowcharts, sequence, state, class and Gantt diagrams, mind maps, pie charts and the rest of [Mermaid](https://mermaid.js.org/)):

````markdown
```mermaid
flowchart LR
  A[Start] --> B{Ok?}
  B -- yes --> C[Done]
```
````

Mermaid is large, so it isn't in `slate.js`. The first diagram in a page loads `mermaid/mermaid.js` (an ES module) from the folder `slate.js` was loaded from, and that loads only the chunks its diagram types need (a flowchart is about 2.3 MB, read once). Pass `diagramsUrl` with the full URL of `mermaid.js` if it lives elsewhere. Until it loads, or if it can't, the block shows its source. A diagram with a mistake shows Mermaid's message above its source.

In Edit a diagram is a block like a table: clicking it, or its ✎ button, shows the source with the diagram drawn underneath as you type. A dense diagram can be zoomed where it is: Ctrl+wheel (⌘ on a Mac) zooms where the pointer is and Ctrl+drag moves it, while the plain wheel keeps scrolling the page; ⟲ shows the whole diagram again. The expand button at its top right opens it over the whole window, where the plain wheel and drag zoom and move it and Esc closes it. Diagrams follow the host's theme (`data-theme` on the host: light, dark or paper). Mermaid runs with `securityLevel: 'strict'`, so diagram text can't run script or load anything.

### Code colouring (0.26.0)

Code is coloured with [CodeMirror's language packs](https://github.com/codemirror/language-data), about 140 languages:

- **Code files.** A host calls `setPlainText(true, { fileName })` for a file that isn't Markdown. The language comes from the file name's extension (or a whole name such as `Dockerfile`), so nobody names it; a name CodeMirror doesn't know (`.txt`, `.log`) stays plain. Edit and Source edit the file with colours and the language's indenting; Preview shows the same editor, read only, so a long file stays quick and keeps its colours. Printing prints the whole file, coloured.
- **Fenced code blocks** in Preview (and cards, Show Changes and fill mode) are coloured by the fence's language: a name or alias (```` ```python ````, ```` ```js ````, ```` ```C++ ````) or an extension (```` ```py ````, ```` ```ts ````). No editor is made: the block is parsed by the language's parser and its text wrapped in spans. Unknown names and blocks over 200,000 characters stay plain.

Both use one set of colours, classes `tok-keyword`, `tok-string`, `tok-comment` and so on, coloured in `slate.css` per theme through `--code-keyword`, `--code-string`, `--code-comment` and the like, which a host's stylesheet can override. The packs live in `languages/` (`languages/languages.js`, the list, and a chunk per language in `languages/chunks/`), built by `npm run build:languages` from `src/languages-entry.js`. `slate.js` loads the list the first time a code file or a fenced block with a language shows, then only the languages used, from next to `slate.js` or from `languagesUrl`. The chunks use the CodeMirror inside `slate.js` (`src/code-languages.js` leaves it on `globalThis[Symbol.for('slate.codemirror')]`), so serve `languages/` from the same Slate build. `test/code-colour-check.mjs` checks it in a browser.

### Named embeds (`embed`)

Since 0.23.0 a build's edition (`src/edition.js`, swapped at build time by hosts such as Collumii) can offer named embeds: vetted content, compiled into the build, that a document places by name. A fenced block tagged `embed` holding one line, the name, is drawn by that embed in Preview, Edit, Show Changes and fill mode:

````markdown
```embed
support-card
```
````

Only names the edition lists are drawn. Any other name, a block with more than one line, or an embed that fails stays an ordinary code block, so a document still can't carry script or styles of its own. The public edition has no embeds, so there every `embed` block is code. In Edit an embed is a block like a diagram: its ✎ button shows the source; clicks on the embed's own controls stay with it.

An edition gives `embeds` as `{ name: { label, mount(element) } }`. Names are lower case letters, digits and hyphens. `mount` fills the element it is given (the label is its accessible name) and must stop its own work (animation frames, listeners) once the element has left the document, because Slate draws a block again whenever the document is drawn again. Its styles belong in the host's stylesheet. `test/embeds-check.mjs` builds Slate with a test edition and checks all of this.

### Dashboard cards (`card`)

Since 0.24.0 a fenced block tagged `card` is a dashboard card. It holds `key: value` lines and, for a Markdown card, its own text after a line `---`. The rest of the document stays ordinary Markdown, so a dashboard is a normal `.md` file:

````markdown
```card
title: Open jobs
size: wide
show: pie
source: jobs/
where: state!=done
group: type
```
````

| Key | Meaning |
| --- | --- |
| `title` | The card's heading (120 characters at most). |
| `size` | `normal`, `wide` or `full`. Cards sit side by side and wrap; `full` takes the row. |
| `show` | `count`, `list`, `table`, `pie`, `bar`, `line`, `markdown` or `form`. |
| `source` | A folder of `.md` files (their front matter, or a filed form copy's answers, are the fields) or a `.csv` file; for `markdown` and `form`, a `.md` file. Relative to the dashboard. |
| `where` | Conditions on fields, as in forms' `show-if`, separated by `;`. `@me` is the viewer and `today` today's date. |
| `group` | The field to split by (needed by pie, bar and line). |
| `measure` | `count` (default), or `sum`, `avg`, `min` or `max` of a field, such as `sum hours`. |
| `edit` | `yes` makes a folder grid's cells editable (0.36.0, see **Properties and editable grids**). |
| `sort`, `limit`, `columns` | Rows by `field` (`-field` largest first); groups by `value` or `group` (`-` first for descending; default largest value first, and a line's groups in order). `limit` is 1 to 500; `columns` the fields a list or table shows. |
| `show-if` | When the card shows, from `@count`, `@time`, `@today`, `@weekday`, `@me` and `@done`, such as `@count>0` or `@weekday=Mon|Fri; @time>=16:00`. |

The data comes from the host, never from the document: Slate passes `{ source, where, group, measure, sort, limit, columns, today }` to the host, which answers with the viewer's own access (Slate Viewer asks the Metatrash server). Give the host with `cardHost` or `setCardHost()`:

```javascript
editor.setCardHost({
  person: { name: 'pat', email: 'pat@example.com' },
  async query(q) { /* { kind: 'rows'|'groups'|'count', fields, rows: [{ file, values }], groups: [{ group, count, value }], count, value, measure, truncated } */ },
  async read(path) { /* { text } */ },
  async notices(paths) { /* [{ path, blob, kind: 'notice'|'form'|'missing', done }] */ },
  async acknowledge(path, blob) {},
  async submit(path, answers) { /* a receipt, or { problems: [{ name, message }] } */ },
  open(path) {},          // optional: a row's link or a card title was pressed
});
```

Paths Slate gives `read`, `notices`, `acknowledge` and `submit` are the card's `source`, relative to the dashboard, so the host resolves them (and sends the dashboard's path as the query's `base` to Metatrash); `open` gets a row's file as the query answered it, relative to the space. Without a host a card says that its data shows in Slate Viewer. A `form` card shows a notice (a `.md` file with no fields) with an Acknowledge button, or a form filled in on the card and sent with `submit`; `@done` is true once the viewer has done it. Cards refresh every minute while the page is visible and when the window regains focus; `refreshCards()` asks again now. Pie, bar and line charts load `charts/charts.js` (Chart.js, about 180 KB) from next to `slate.js`, or from `chartsUrl`. Chart colours are `--slate-chart-1` to `--slate-chart-8`, which a host's stylesheet can override. A card with a mistake shows the message above its source. `test/cards-check.mjs` checks all of this in a browser.

### Lenses (Obsidian bases) and Kanban boards (0.41.0)

A ```` ```base ```` block in a note, a `.base` file the host draws with `renderInto`, or `![[Books.base]]` is a lens, saved in Obsidian's base format: the notes it keeps to, drawn as views. Slate reads Obsidian's own YAML and writes it back the same way, so the base still opens in Obsidian.

- **Rows**: the card host's `query({ source, where?, lists: true, times?, limit: 2000 })` answers the notes (Metatrash 0.144.0 adds `lists`, `size`, `modified` and `created` to each row; an older host is asked again without them). The source is the folder the filters keep to (`file.inFolder`), else the whole vault (`baseRoot`); `where` carries only tests that can't leave out a row the base would show (tags, number and date comparisons).
- **Worked out in Slate** (`src/bases.js`, `src/base-expr.js`): filters as `and`, `or` and `not` lists, nested; formulas (`formulas:`, used as `formula.name`); sorting by several properties; `groupBy` with group headings; `limit`; summaries per column (Average, Min, Max, Sum, Range, Median, Stddev, Earliest, Latest, Checked, Unchecked, Empty, Filled, Unique, or a base's own `summaries:` over `values`); `properties:` display names. Expressions are Obsidian's: `&&`, `||`, `!`, comparisons, `+ - * / %`, `if()`, `today()`, `now()`, `date()`, `number()`, `list()`, `min()`, `max()`, `link()`; text, list, number and date methods (`contains`, `startsWith`, `lower`, `replace`, `split`, `join`, `filter(value > 1)`, `map`, `reduce`, `round`, `format("D MMM YYYY")`, `relative()`, `year`...); `file.name`, `basename`, `path`, `folder`, `ext`, `size`, `mtime`, `ctime`, `tags`, `hasTag()`, `inFolder()`, `hasProperty()`; dates plus or minus durations (`due + "1 week"`). Nothing runs as JavaScript: unknown functions are refused and a cell that can't be worked out shows ⚠ with the reason.
- **Views** as tabs: `table` (click a column head to sort; a Σ under each column picks its summary), `cards` (with `image:` a picture property, through the host's `pictureUrl`), `list` and `kanban`. Other types draw as a table. `registerBaseView(type, { label, draw })` in `src/base-view.js` adds one.
- **Toolbar**: Search; View (name, type, most shown, picture, Kanban columns and swimlanes, delete); Sort; Filter (rows of property, test and value written as Obsidian statements, or an expression); Group; Properties (columns shown and their order, formulas). Each change is written into the base: a block in the open note (Preview and Edit), a `.base` file through `renderInto`'s `saveBase` or the wiki host's `writeBase`. Comments in the YAML are not kept. Where it can't be written, the change lasts until the base is drawn again.
- **Editing notes**: with `setProperties`, a click on a note property (a table cell, a card line) edits it: ticks flip, dates get a date box, numbers a number box, choices a list (the template's choices, else the values in use). `createNote(folder, name, properties)` gives "+ New note", named in place; the view's plain `==` filters are given as properties so the note shows in it.
- **Kanban** (`src/base-kanban.js`, SortableJS 1.15.7, MIT): `type: kanban`, `groupBy` names the property whose values are the columns; `columns: [To do, Doing, Done]` keeps their order (then the template's choices, then the values in use; notes without one in "No status"); `swimlanes: note.assignee` adds rows. Dragging a card to another column (or lane) sets that property through `setProperties` (a list property swaps the one value); dragging a column head reorders the columns; "+ Add column" and "+ New" in a column. Works with a mouse, pen or finger.
- **Links between notes** (0.42.0): `file("Acme")`, `file(note.client)` and `client.asFile()` find a linked note among the rows the base loaded (by name, then by path; `[[Name|alias]]` and `#heading` are ignored), so `client.asFile().properties.region` reads its property. `file.backlinks` lists the notes whose properties link to this one (`file.backlinks.map(value.properties.hours).sum()`), `file.links` the links in its own properties. Only notes in the base's source are known; a link to another note is empty.
- **Views a host adds** (0.41.0): `SlateMarkdownEditor.bases.registerView(type, { label, draw(body, ctx) })`. Slate Viewer adds `calendar`, `tasks`, `timeline`, `gantt` and `chart` this way.

### Live editing, slides, properties while reading, themes (0.32.0 to 0.43.0)

- **Live editing** (0.32.0): `startCollab({ text, version, clientID })`, `getSendableUpdates()`, `receiveUpdates(updates)`, `setRemoteCursors(cursors)`, `stopCollab()` and `isCollab()` (CodeMirror's collab protocol); the host carries the changes to and from its authority (Metatrash's live documents).
- **Slides** (0.39.0): `present({ slide?, line? })` shows the note over the whole window, a slide per `---` line with a blank line before it; `slate:present` fires as it opens, moves and ends.
- **Properties while reading** (0.39.0): Preview shows the front matter as a read-only Properties box at the top; `show-properties: open | collapsed | hidden` per note (`src/properties.js`).
- **Theme variables** (0.40.0, Edit too since 0.40.1): fonts, text size, line length, line spacing and paragraph spacing come from CSS variables a host sets (Slate Viewer's Your Own Theme).
- **Outside pictures and videos** (0.37.1): pictures, videos and players from another site show a button and load only after a click.
- **Changing data without changing the page** (0.43.0, after 0.42.2's reading-mode lock): the card host's `canWrite()` means "may change data" (tick, move a card, edit a property) and `canEditPage()` decides whether the base itself is saved; without it, sorts and view changes last until the page is drawn again, and Kanban order within a column isn't kept.

The [CHANGELOG](CHANGELOG.md) has every release; the newest release guide is in `docs/`, older ones in `docs/released/`.

### Drawings (0.42.0)

`![[Plan.excalidraw]]` and `![[Plan.excalidraw.md]]` (Obsidian's Excalidraw plugin format) are drawn by the host's wiki host `drawing(element, name, { editable, height })`, which returns a function that takes the drawing away; `![[Plan.excalidraw|300]]` sets the height. Without the method the embed is a link.

`test/bases-check.mjs` checks the model and the views in a browser.

### Obsidian Markdown (0.33.0)

Slate reads the Markdown Obsidian writes, so notes from an Obsidian vault look the same here. Preview, Edit, Source and printing all follow one set of rules (`src/markdown-extras.js`); the look is Slate's own.

- **Callouts**: a quote whose first line is `[!type]`, with an optional title after it. `note`, `abstract` (`summary`, `tldr`), `info`, `todo`, `tip` (`hint`), `important`, `success` (`check`, `done`), `question` (`help`, `faq`), `warning` (`attention`), `caution`, `failure` (`fail`, `missing`), `danger` (`error`), `bug`, `example` and `quote` (`cite`), in any case, so GitHub's `> [!NOTE]` works too. An unknown type looks like a note. `[!tip]-` starts folded and `[!tip]+` starts open but can be folded; folded callouts print open. Each kind has one colour (`--slate-callout-<kind>`, per theme, which a host can override) and an icon. In Edit a callout is a block like a table: click it, or its ✎, for its text.
- **Highlights** `==text==` and **strikethrough** `~~text~~`, with toolbar buttons.
- **Comments** `%%like this%%`, or `%%` lines around several lines: shown dimmed in Edit and Source, never in Preview or print.
- **Footnotes**: `[^1]` or `[^name]` with a definition line `[^name]: text` (lines indented under it, or carrying on its paragraph, belong to it), and inline `^[text]`. They are numbered in the order the text mentions them, as in Obsidian and on GitHub; a mention with no definition stays text. Preview lists them at the end, each with ↩ back to the text; clicking a number goes to its note. Document Nav has a Footnotes entry, and `getOutline().footnotes` is `{ count, line }` (`line`: where the first definition is written, or the first inline note when all are inline), or `null` when there are none.
- **Maths** with [KaTeX](https://katex.org/): `$…$` in a line and `$$…$$` displayed, by Pandoc's rules, so `$5 and $10` stays money. KaTeX is not in `slate.js`: the first note with maths loads `maths/maths.js` and `maths/maths.css` from next to `slate.js` (or `mathsUrl`); the fonts are inside the stylesheet, so a page needs `font-src data:` in its Content-Security-Policy and `style-src-attr 'unsafe-inline'` for KaTeX's sizes. KaTeX runs with `trust: false`, so `\href` and the like draw nothing that runs.
- **Tags** `#tag` and `#area/home` (letters, digits, `_`, `-` and `/`, not only digits) are drawn as tags. Clicking one in Preview, or Ctrl+clicking one in Edit, fires `slate:tag`.
- **Links to a heading or block**: `[[note#heading]]`, `[[note#heading#subheading]]` and `[[note#^id]]`, where a line ending in ` ^id` names its block. Without an alias they show as "note › heading". They stay `.wiki-link` elements with `data-note-name` (the note's name, without the anchor) and `data-anchor` (`#heading` or `#^id`), so the host opens the note and then calls `revealAnchor(anchor)`. `[[#heading]]` and `[[#^id]]` link inside the note: they are `.slate-anchor-link` elements, and Slate follows them itself.
- **Embeds**: `![[picture.png|300]]` (or `|300x200`) shows a picture, `![[clip.mp4]]` a video, `![[song.mp3]]` audio, `![[file.pdf]]` and other files a link, and `![[note]]`, `![[note#heading]]` or `![[note#^id]]` that note or part of it in a box. Slate asks the host's `wikiHost` for them (below). Without one a picture or file is looked for at its name, relative to the page (through `resolveUrl`), and a note embed is a link to the note. Notes embedded in each other stop after three levels or when one comes round again.

`wikiHost` (a mount option, or `setWikiHost(host)` later) finds other notes and files for embeds, and (0.34.0) suggests notes when `[[` is typed. Every function is optional and may return a promise:

```javascript
editor.setWikiHost({
  resolve(name, kind) { /* kind: image | video | audio | pdf | file | note -> an address Slate can load, or '' when there is none */ },
  read(name) { /* the note's Markdown, or null when the reader can't open it */ },
  suggest(query, { embed }) { /* rows for the [[ list: [{ name, label?, detail?, kind? }] */ },
});
```

With `suggest`, typing `[[` (or `![[`) in Edit or Source opens a list of the rows it returns for what follows the brackets, then a row that keeps what was typed. Picking one writes `[[name]]` (an alias row gives `name: 'note|alias'`). Nothing is asked inside code, or after `|` or `#`.

Give `read` only notes the reader may open: an embed shows whatever it returns. Slate shows "Can't show" for a file without an address and "This note can't be shown." when `read` gives nothing.

### Keyboard: slash commands, folding, word count (0.35.0)

**Slash commands.** In Edit and Source, `/` at the start of a line or after a space opens a list: headings 1 to 3, to-do, bulleted and numbered lists, quote, callout, table, diagram, dashboard card, form field, code block, maths, divider, highlight, footnote, today's date, the time, and (with `wikiHost.suggest`) link to note and embed file. Typing narrows it (`/todo` finds "To-do"); Enter or a click puts the block in place of the `/word`, block commands on a line of their own. Nothing opens inside code. A host adds its own rows after Slate's with `slashHost` (or `setSlashHost()`):

```javascript
editor.setSlashHost({
  commands: query => [{ label: 'Template: Meeting', detail: 'Templates/Meeting.md', block: true, text: () => fetchTemplateText() }],
});
```

`text` may be a string, or a function giving one (or a promise of one), called only when the row is picked.

**Folding.** Headings fold down to the next heading of the same or a higher level, list items over their indented children (never inside code). A ▾ in the gutter shows on hover; Ctrl+Shift+[ folds where the cursor is and Ctrl+Shift+] unfolds; `foldAll()` and `unfoldAll()` do the whole note.

**Word count.** The status bar shows words and characters of the note after its front matter, and "2 of 6 words · 9 of 33 characters" while text is selected. `getStats()` gives the same and `slate:stats` fires when they change.

### Properties and editable grids (0.36.0)

**Typed properties.** In Edit, a note's front matter is a panel of its properties: one row per key with a control that fits its type (a tick box, a date, a number, a list of choices, or text), a × to remove it, **+ Add** to add one (names other notes use are offered) and **Edit as text** for the YAML itself. A change rewrites only that key's line, keeps the others and their line endings, and is one undo. Types come from the host (`cardHost.properties`, below); without one, Slate guesses from the value.

A template declares types in a `properties:` block of its front matter, one line per property, `name: type [options] [read-only]`:

```yaml
---
properties:
  status: choice open|waiting|done
  due: date
  hours: number
  done: tick
  tags: list
  owner: text read-only
---
```

Types are `text`, `number`, `date`, `time`, `tick`, `list` and `choice` (`checkbox` and `boolean` mean `tick`, `tags` and `multitext` mean `list`, `select` means `choice`). A read-only property shows its value but can't be changed or removed in the panel or a grid. `properties` belongs to the template: a file made from it doesn't get the block.

**Editable grids.** A `show: grid` card over a folder (`source:`, not `sql:`) with `edit: yes` is a lens on its notes: clicking a cell (or Enter or F2 on it) edits that property, a tick flips at once, Enter or leaving the cell saves and Escape cancels. The first column (the note's link) and `file`, `folder`, `name` and `line` never edit.

The host supplies both through two optional `cardHost` functions:

```javascript
editor.setCardHost({
  ...host,
  async properties(source) { /* { declared: [{ name, type, options?, readOnly? }], used: [{ name, type, count }] } for the folder */ },
  async setProperties(file, set, remove) { /* change the front matter of file (a space path, as the query answered it) */ },
  useTemplate() { /* optional (0.37.0): the open note is a template; let the person pick a folder for it */ },
});
```

**Designing a template's fields (0.37.0).** In a note with a `properties:` block (a template), the panel is a field designer instead: one row per declared field with its type, its choices (for a choice, `a | b | c`), a read-only tick and a preview of the control a note shows, which can be tried without saving anything; × removes a field and **+ Field** adds one (as text, to change). Each change rewrites the `properties:` block and keeps the template's other keys. With an optional `cardHost.useTemplate()`, the panel also shows **Use for a Folder…**; Slate Viewer asks which folder's new notes should start from this template.

A cell edit shows its new value at once, so a second quick click starts from it; a refused save puts the old value back. The host should save one note's changes one after another (Slate Viewer queues them per note and re-reads once if the note changed meanwhile).

`setProperties` gets values already typed (numbers, `true`/`false`, arrays for lists). Slate Viewer reads the note, applies `SlateMarkdownEditor.properties.set(text, set, remove)` (the same minimal rewrite the panel uses) and writes it back only if the note hasn't changed meanwhile. `SlateMarkdownEditor.properties` also has `read`, `rows`, `templateProperties`, `setTemplate(text, specs)` (0.37.0), `isTemplate(text)` (0.37.0), `typedValue`, `inferType` and `types`. `test/properties-check.mjs` runs the shared fixture `test/fixtures/properties.json` (Metatrash and Slate Viewer run the same file); `test/front-matter-check.mjs` and `test/cards-check.mjs` check the panel and the grid in a browser.

### `outlinePanel`

`true` (default) shows Slate's own document navigation panel and its gutter button. Set it to `false` when the host draws the outline itself: the panel and gutter are hidden, and the host builds its own from `getOutline()` and the `slate:outline` event, calling `revealLine(line)` when a heading is clicked. `outlineOpen`, `setOutlineOpen()` and Ctrl+Shift+O still track whether the outline should be shown, and `slate:outline-toggle` reports changes.

### `resolveUrl`

Optional `(url, { kind }) => string`, where `kind` is `image` or `link`. Slate calls it when rendering an image `src` or link `href`, so a host can map relative paths (for example `img/a.png`) to something its page can load, such as a desktop app's file URL for the document's folder. The Markdown keeps the original URL; the rendered element carries it in `data-md-url`. Return a falsy value to leave a URL unchanged. `attachment://` URLs are never passed to it.

Web links (`http://`, `https://`) get a small ↗ after them. Bare addresses (`https://example.com`, `www.example.com`) and `<https://…>` are links too, as on GitHub. In Edit a plain click on a link's text (in the text or in a table) places the cursor there to edit it and Ctrl+click opens it; a plain click on the ↗ (class `slate-external-icon`, carrying `data-md-url`) opens it. Hosts that route links themselves can catch clicks on that class too.

### `persist`

- `true` (default): the document is stored in Slate's IndexedDB.
- `false`: the host application owns the Markdown.

### `persistSettings`

Controls Slate UI settings such as mode and outline state. It defaults to the value of `persist`.

### `workspaceMode`

- `edit` — Obsidian-style Live Preview: the Markdown drawn in place (headings, emphasis, links, lists, task checkboxes, quotes, code, tables, images and videos), with the syntax shown only where the cursor is. Tables, images and videos open as source when the cursor reaches them (or by clicking a table cell or a media block's ✎ button). Enter continues lists, tasks and quotes.
- `preview` — rendered document. There is no Preview button (0.26.0): a host's read-only switch shows it (`readOnly`, `setReadOnly(true)`), as does Ctrl+E or `setWorkspaceMode('preview')`.
- `source` — the complete Markdown in a CodeMirror editor (syntax colouring, undo/redo with Ctrl+Z / Ctrl+Y, Tab indents).

### `readOnly`

`readOnly: true` hides editing controls and forces Preview.

### `interactiveTasks`

When enabled, ordinary `[ ]` / `[x]` task checkboxes remain interactive even in Preview/read-only mode. This is useful for assembly instructions, QA sheets, work travellers and other operational checklists.

Locked `[>]` video tasks are not directly clickable and complete only through supported playback completion.

## Public API

`mount()` returns the editor instance:

```javascript
const editor = await window.SlateMarkdownEditor.mount(host, options);
```

Available properties and methods:

```text
version
host
documentComplete
getMarkdown()
setMarkdown(markdown)
getWorkspaceMode()
setWorkspaceMode('edit' | 'preview' | 'source')
setReadOnly(boolean)
setInteractiveTasks(boolean)
setPlainText(boolean, { fileName })   // a file that is not Markdown (0.24.1); fileName colours it (0.26.0)
isPlainText()
getCodeLanguage()       // the language colouring a code file, such as "Python", or null (0.26.0)
setAttachmentHandler(handler | null)
isOutlineOpen()
setOutlineOpen(boolean)
getOutline()            // { headings: [{ id, level, line, title, checked, total, children }], completion, footnotes: { count, line } | null }
revealLine(line)        // scroll to (or, in Source, select) a zero-based Markdown line
getTopLine()            // zero-based Markdown line at the top of the view, in any mode
selectSourceRange(start, end?, { focus? })  // Edit and Source: select offsets into getMarkdown() and scroll them to the middle
getSourceSelection()    // [start, end] of the cursor or selection, offsets into getMarkdown() (kept in Preview too)
restoreView({ selection?, topLine?, focus? })  // put a saved place back: the selection without scrolling, then topLine at the top, in any mode
setSourceHighlights(ranges, current?)       // Edit and Source: highlight [start, end) find matches; [] clears
compare(markdown, { label? })  // show another version inline (see Compare below); resolves to { comparing, label, differences }
endCompare()            // end it, keeping the document as it stands; returns what was left
isComparing()
getCompareState()       // { comparing, label, differences }
showChanges(markdown, { label?, to?, toLabel? })  // show what changed since another version, read only (see Show Changes below)
hideChanges()           // back to the document; returns what was shown
isShowingChanges()
getChangesState()       // { showing, label, toLabel, changes }
setChangesToggle(handler | null)  // a "± Changes" toolbar toggle; on calls handler, which calls showChanges()
setCardHost(host | null)          // answers dashboard cards (see Dashboard cards)
setWikiHost(host | null)          // finds and reads other notes for embeds (0.33.0, see Obsidian Markdown)
revealAnchor('#heading' | '#^id') // show a heading or block of this note, in any mode; false if it isn't there (0.33.0)
setSlashHost(host | null)         // the host's own slash commands (0.35.0, see Keyboard)
insertText(text, { cursor? })     // put text at the cursor in Edit or Source as the person's own edit, one undo (0.35.0)
replaceRanges([[start, end, text], …])  // replace ranges of getMarkdown() in one undoable edit (0.35.0)
foldAll() / unfoldAll()           // fold or unfold every heading and list item (0.35.0)
getStats()                        // { words, characters, selection: { words, characters } | null } (0.35.0)
refreshCards()                    // ask the host for every card's data again now
isDocumentComplete()
getCompletionState()
onDocumentComplete(callback, options?)
focus()
```

The initial global `window.SlateMarkdownEditor` facade also exposes `mount()`, `ready`, and `setAttachmentHandler()`.

`setMarkdown()` replaces the text through the smallest change, so in Edit and Source the cursor and scroll position stay where they were when a host reloads a file that changed on disk. It also clears the undo history, since the new text is a fresh starting point.

### Compare

`compare(markdown, { label })` shows another version of the document inline, using CodeMirror's merge view. It is meant for a host resolving a sync conflict or a file that changed on disk while it was being edited:

```javascript
await editor.compare(textOnServer, { label: 'Space version' });
```

Slate switches to Source and shows a bar with the two colours, how many differences are left, **Use all of {label}** and **Done**. Text only in the other version is red, text only in this document green, and each difference has **Keep this** and **Use {label}** buttons. The document itself is what gets edited, so `slate:change`, saving and undo work as usual; the other version is never changed. Done returns to the mode the user was in. The comparison also ends on `endCompare()`, `setMarkdown()`, a mode change or `setReadOnly(true)`, each firing `slate:compare-end`. `compare()` rejects while the editor is read only.

### Show Changes

`showChanges(markdown, { label })` is for readers: it shows, read only and in place of the document, what changed since another version. Unlike Compare it has no buttons and works while the editor is read only:

```javascript
await editor.showChanges(previousVersion, { label: 'version 2' });       // "Changes since version 2"
await editor.showChanges(v1, { label: 'version 1', to: v2, toLabel: 'version 2' }); // two other versions
```

In **Preview** the rendered document is shown with removed words struck through in red and added words in green. A paragraph, heading, list item, quote, table or code block that was edited is drawn once with its changed words marked (and a yellow bar beside it); one that was added or removed outright is marked whole, green or red. Images, videos and diagrams that changed show as removed and added. In **Edit** and **Source** the Markdown is shown the same way, with CodeMirror's merge view. A bar names the versions, counts the changes, steps through them with ↑ and ↓, and has **Hide Changes**. The document is never changed. Switching mode keeps the changes showing; Hide Changes, `hideChanges()` or `compare()` end it, firing `slate:changes-end`. With no `to`, `setMarkdown()` redraws the changes against the new text.

Slate doesn't keep versions, so the host decides what to compare with. `setChangesToggle(handler)` adds a **± Changes** toggle to the toolbar; turning it on calls `handler`, which fetches the version it wants and calls `showChanges()`, and turning it off hides the changes. While the editor is read only the toolbar shows just this toggle, so readers can use it. `setChangesToggle(null)` removes it.

### Forms (fill mode)

A form template is a Markdown document whose front matter has `form`, `title` and `submitTo`, with fields as `{{type name=… …}}` tokens: `text`, `textarea`, `number`, `date`, `time`, `email`, `phone`, `choice` (with `multi` for several), `select`, `yesno` and `sign`. A choice or select takes its options from the list right below it. Metatrash 0.49.0 checks and files submissions; its `docs/forms.md` describes the syntax in full, and `src/forms.js` here parses it the same way.

Since 0.22.0 (Metatrash Core 0.95.19) a field may take `default=` (text, or `@name`, `@email`, `@today`, `@now`) and `show-if=` (`field`, `!field`, `field=A|B`, `field!=A`, or `> >= < <=` on numbers, dates and times). Fill mode starts each field at its default, using `startFill({ person: { name, email } })` for `@name` and `@email`; one the host doesn't give stays blank with a note, and is left out of the answers so the server fills it in. A field's `show-if` shows or hides its block (its paragraph, or its own list item or table row, with a choice's options) as the answers change, and Send checks and hands over only the questions asked. With `autoFlow: true` in the front matter, the headings are steps: each step after the first appears once the steps before it are complete. A `{{photo name=… max=N}}` field (up to 10 photos, 20 in a form) shows Take photo (on a phone, the camera) and Choose photo; each picture is scaled to at most 1600 pixels on its long side and made a JPEG, which leaves out where it was taken, and shows as a thumbnail to remove. Send hands a photo field's answer over as a list of data URLs; drafts leave photos out. `test/forms-flow-check.mjs` checks `src/forms.js` against the same template as Metatrash's tests.

```javascript
if (editor.isForm()) {
  await editor.startFill({ answers: savedDraft });        // inputs in place of the tokens
}
host.addEventListener('slate:form-input', e => saveDraft(e.detail.answers));
host.addEventListener('slate:form-submit', async e => {   // Send passed Slate's checks
  editor.setFormStatus('Sending…', { busy: true });
  const result = await send(e.detail.answers);
  if (result.fields) editor.setFormProblems(result.fields);    // the server's, by field
  else editor.setFormStatus('Sent', { kind: 'done' });
});
```

Fill mode draws the form as Preview does, in place of the document, with a real input for each field (radio buttons or check boxes under a choice, a drop-down for select, a box to tick for a signature) and the template's `<!-- comments -->` shown as hints: they are notes for the person filling it in, hidden everywhere else in Preview. Tokens in code stay text. **Send** checks every answer (required, lengths, patterns, number and date ranges, options) and shows each problem under its field; when they pass it fires `slate:form-submit`, and the host sends the answers. The document itself is never changed. `getForm()` returns the template's fields (or its first mistake), `getFormAnswers()` / `setFormAnswers()` read and set answers, `checkForm()` runs the checks, and **Stop Filling In** or `endFill()` go back to the document, firing `slate:fill-end` with the answers.

To make the form the document's Preview, as Slate Viewer does, pass `inPreview: true`: Slate switches to Preview, keeps the Edit / Source switch and has no Stop Filling In. Leaving Preview ends fill mode (reason `'mode'`); start it again when `slate:mode-change` reports Preview. `readOnly: true` shows the fields greyed out with no Send, for a page that can't send the form, such as metatrash.com.

Preview hides a document's front matter (the `---` block at the top), as it hides comments; Edit and Source show it.

Current Slate 0.19.5 supports **one mounted editor per page**.

## Events

Events are dispatched from the mounted host and bubble normally:

### Markdown changed

```javascript
host.addEventListener('slate:change', event => {
  console.log(event.detail.markdown);
});
```

### Save requested (host-controlled only)

With `persist: false`, Ctrl+S / Cmd+S no longer shows Slate's "Saved locally" toast. Slate prevents the browser default and dispatches `slate:save-request` instead, so the host can save the document itself:

```javascript
host.addEventListener('slate:save-request', event => {
  saveFile(event.detail.markdown, { saveAs: event.detail.saveAs }); // saveAs is true for Ctrl+Shift+S
});
```

### Outline changed

Fired whenever the heading tree is rebuilt, with the same value `getOutline()` returns:

```javascript
host.addEventListener('slate:outline', event => {
  renderOutline(event.detail.headings);
});
```

### Outline shown or hidden

```javascript
host.addEventListener('slate:outline-toggle', event => {
  console.log(event.detail.open); // after Ctrl+Shift+O, setOutlineOpen() or the panel buttons
});
```

### Compare ended

```javascript
host.addEventListener('slate:compare-end', event => {
  // reason: 'done' | 'host' | 'replaced' | 'mode' | 'read-only' | 'changes'; differences: how many were left
  const { reason, label, differences, markdown } = event.detail;
});
```

### Changes hidden

```javascript
host.addEventListener('slate:changes-end', event => {
  // reason: 'done' (Hide Changes) | 'host' (hideChanges()) | 'compare'
  const { reason, label, toLabel } = event.detail;
});
```

### Forms

```javascript
host.addEventListener('slate:form-input', event => {
  const { name, answers } = event.detail;          // an answer changed
});
host.addEventListener('slate:form-submit', event => {
  const { form, title, answers } = event.detail;   // Send, and every answer passed
});
host.addEventListener('slate:fill-end', event => {
  // reason: 'done' (Stop Filling In) | 'host' | 'replaced' | 'compare' | 'changes'
  const { reason, form, answers } = event.detail;
});
```

### Tag clicked (0.33.0)

A `#tag` clicked in Preview, or Ctrl+clicked in Edit; the host may search for it:

```javascript
host.addEventListener('slate:tag', event => {
  searchFor(`#${event.detail.tag}`); // tag without the #, such as "area/home"
});
```

### Word count changed (0.35.0)

```javascript
host.addEventListener('slate:stats', event => {
  const { words, characters, selection } = event.detail; // as getStats()
});
```

### Ready

```javascript
host.addEventListener('slate:ready', event => {
  console.log(event.detail.api, event.detail.version);
});
```

### Checklist completion changed

```javascript
host.addEventListener('slate:completion-change', event => {
  console.log(event.detail);
});
```

### Whole document completed

```javascript
host.addEventListener('slate:document-complete', event => {
  console.log(event.detail);
});
```

The completion state contains:

```javascript
{
  hasCheckboxes,
  total,
  checked,
  unchecked,
  complete,
}
```

## Host-controlled published checklist

This is the pattern used by Wire for generated assembly instructions:

```javascript
const editor = await window.SlateMarkdownEditor.mount(host, {
  markdown: instructionsMarkdown,
  persist: false,
  persistSettings: false,
  workspaceMode: 'preview',
  readOnly: true,
  interactiveTasks: true,
  showReadyToast: false,
});
```

The document text remains non-editable while normal task checkboxes can still update the underlying Markdown and emit `slate:change`.

## Attachments

Without a host callback, Slate stores dropped/pasted/selected files in IndexedDB and uses local URLs such as:

```markdown
![image.png](attachment://generated-id)
!video[video.mp4](attachment://generated-id)
[file.pdf](attachment://generated-id)
```

For application integration, provide an `attachmentHandler` that uploads the original `File` objects and returns durable URLs:

```javascript
attachmentHandler: async (files, context) => {
  const uploaded = await uploadFiles(files, context.source);
  return uploaded.map(item => ({
    file: item.file,
    url: item.url,
    label: item.file.name,
  }));
}
```

See `docs/attachment-api.md` for the complete callback contract.

## Navigation and formatting controls

The UI is not duplicated in host HTML. `slate.js` contains the complete component template, including:

- formatting toolbar
- Edit / Source controls; Preview comes with read only, Ctrl+E or the API (0.26.0)
- outline/navigation gutter and nested heading tree
- heading completion indicators
- attachment picker
- Markdown editor and rendered document surfaces
- save/document status
- toast region

This is intentional: host applications mount one component rather than recreating or synchronising Slate's internal controls.

## Current editor features preserved from Wire

- Obsidian-style Live Preview with marker reveal while editing (on CodeMirror since 0.11.0, sharing Source's undo history).
- Edit, Preview and Source modes.
- Formatting controls for bold, italic, strike, highlight, headings, blockquote, inline/code block, links, wiki links, tasks and video syntax.
- Headings through level six.
- Nested document outline generated from headings.
- Section and whole-document checklist completion state.
- Selectable/copyable rendered Preview.
- Interactive tasks in otherwise read-only Preview.
- Images, direct video, YouTube, Vimeo and supported embedded media.
- Locked watch-completion video tasks.
- Picker, paste and drag/drop attachments.
- Host-controlled attachment upload callback.
- Standalone IndexedDB persistence and attachment storage.
- Host-controlled nonpersistent Markdown.
- Light, dark and paper themes.
- Printing from Preview (0.19.2–0.19.5): diagrams scaled to fit a page, each `##` section that won't fit starts on a new page, headings stay with what follows, table rows, code blocks and quotes aren't split, and link-only paragraphs and trailing blank lines are left out.
- Long tables, cards, diagrams, callouts and code blocks keep their heading row and top-right buttons (✎, Copy, zoom) at the top of the view while they are scrolled past (0.38.0, `src/follow.js`).
- Scoped CSS suitable for direct embedding in an existing page.

## Limitations

- One Slate editor instance per page in 0.19.5.
- Edit draws headings written with `#` only; a line of `---` under text shows as a rule, matching Preview.
- The built-in Markdown parser covers the Markdown used by Slate/Wire but is not a complete CommonMark implementation.
- Wiki links render but Slate does not provide a note collection/router itself: the host opens other notes, and answers embeds through `wikiHost`.
- YouTube and Vimeo play in their own frames and Slate follows them by postMessage (0.33.0): no script of theirs runs in the page, but the page must allow their frames (`frame-src https://www.youtube-nocookie.com/embed/ https://player.vimeo.com/video/`). Loom and other embeds need their own frames allowed too.

## How Metatrash, Slate and Slate Viewer fit together

These three projects are parts of one whole, kept in sibling folders:

- **Metatrash** (`metatrash`) is the service: shared spaces of text files backed by Git,
  reached over MCP and REST, plus `mtsync`, which syncs a space with a local folder.
- **Slate** (`Slate`) is the Markdown editor component. Slate Viewer and other hosts embed its
  built `slate.js` and `slate.css`; fix editor bugs here, not in a host's copy.
- **Slate Viewer** (`Slate_Viewer`) is the app: a desktop app that opens local folders and Metatrash
  spaces (through `mtsync`), and the same app built for the web, which is Metatrash's website. It
  vendors Slate in `public/slate/` (with `mermaid/`, `charts/` and `maths/`).

Collumii, the hosted service, builds its own Slate edition (`src/edition.js` swapped at build time).

## Relationship to Wire

The editor core in this package is copied from Wire's bundled Slate 0.9.2. The only packaging change is that the later light-theme CSS override has been separated into `themes/green.css`; loading that file after `slate.css` reproduces the Wire appearance while allowing other web apps to use the generic theme.
