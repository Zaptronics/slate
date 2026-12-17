# Slate 0.42.1: links in base cells

Prepared 2026-12-18 by Claude (thread "Build Excalidraw, calendar, tasks, Gantt and reporting"). On top of Slate 0.42.0.
Vendored by Slate Viewer 0.101.1 and Collumii (Company 0.96.135, slateFiles), with Metatrash 0.145.1.

**What changed**: a `[[link]]` property (Obsidian writes `client: "[[Acme]]"`) shows in base cells as the note's name
and opens the note; it showed the raw `[[...]]` text. Metatrash 0.145.1 passes such a property as one value (0.145.0
and older gave it as a list holding `[Acme]`).

**Host changes**: none. Licences: none new.

**Check after release**: a base over notes with `client: "[[Acme]]"` shows Acme as a link; clicking it opens Acme.

**Tested**: every check in `test/` (24).
