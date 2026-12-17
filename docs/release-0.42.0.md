# Slate 0.42.0: Excalidraw drawings in notes, links between notes in bases

Prepared 2026-12-17 by Claude (thread "Build Excalidraw, calendar, tasks, Gantt and reporting"). On top of Slate 0.41.0.
Vendored by Slate Viewer 0.101.0 and Collumii (Company 0.96.134, slateFiles), with Metatrash 0.145.0.

**What changed**: `![[x.excalidraw]]` / `![[x.excalidraw.md]]` embeds are drawn by the host (new wiki host
`drawing`); bases follow links between notes (`file()`, `link.asFile()`, `file.backlinks`, `file.links`)); a `[[link]]` property shows in base cells as the note's name and opens
it (was the raw `[[...]]` text).

**Host changes** (optional): wiki host `drawing(element, name, { editable, height })` returning a function that
takes the drawing away. Without it a drawing embed shows as a link.

**Licences**: no new libraries in `slate.js`.

**Check after release**: in Slate Viewer, a note with `![[Plan.excalidraw]]` shows the drawing in Preview and Edit;
a base with `formulas: region: client.asFile().properties.region` over notes linking `client: "[[Acme]]"` shows
Acme's region.

**Tested**: every check in `test/`.
