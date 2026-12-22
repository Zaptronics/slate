# Slate 0.43.0: changing data without changing the page

Prepared 2026-12-20 by Claude (thread "Let people change data without editing the page"). On top of Slate 0.42.2.
Vendored by Slate Viewer 0.102.0 and Collumii (Company 0.96.139, slateFiles), with Metatrash 0.148.0.

**What changed**: a base asks two things apart. `cardHost.canWrite()` now means "may change notes" (data: a cell, a
status, a card moved to another column, a new note), and a new `cardHost.canEditPage()` means "may save the base
itself" (its views, columns, filters, summaries and card order). A website can now let someone tick, pick a status
and move cards while only reading, without Editing, and without changing how the page is set up: view changes last
until the page is opened again. When the host has a `canWrite()`, it decides about notes even while the note is
read only; without one, a read-only note changes nothing, as before. Without `canEditPage()` a base is saved
whenever it could be before.

**Host changes**: optional `cardHost.canEditPage()`; call `bases.repaint(root)` after it changes. Licences: none new.

**Check after release**: as someone who may change data only (or an editor with Editing off), a status cell
changes and a Kanban card moves to another column; a sort or a card's place within its column isn't kept after the
page is opened again.

**Tested**: every check in `test/` (24).
