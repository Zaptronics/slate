# Slate 0.42.2: bases follow reading mode; fixes from Dave's 0.96.135 test

Prepared 2026-12-18 by Claude (thread "Build Excalidraw, calendar, tasks, Gantt and reporting"). On top of Slate 0.42.1.
Vendored by Slate Viewer 0.101.2 and Collumii (Company 0.96.136, slateFiles), with Metatrash 0.145.1 (unchanged).

**What changed**: bases change nothing while reading (no cell edits, new notes or card moves; view changes last
until the page is opened again, with no error toast); cell editing keeps the cell's width, selects the value, and
picks status-like values from a list that opens at once with every value in use; Kanban cards stay where they are
dropped (`cardOrder` in the view); a wide view widens into the page margins and scrolls inside its box; drawing
embeds are at least 500px high so Excalidraw keeps its desktop layout.

**Host changes**: optional `cardHost.canWrite()` and `SlateMarkdownEditor.bases.repaint(root)`; `ctx.fitWidth()` for
host views. Licences: none new.

**Check after release**: in reading mode a base's cells can't be clicked to edit and a sort shows no red toast; in
editing, a status cell opens its list at once; a card dropped at the bottom of a column stays there.

**Tested**: every check in `test/` (24).
