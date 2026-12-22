# Slate 0.43.1: lenses, not bases

Prepared 2026-12-22 by Claude (thread "Rename bases to lenses in Collumii"). On top of Slate 0.43.0. Vendored by
Slate Viewer 0.110.1 and Collumii (Company slateFiles), with Metatrash 0.152.1.

**What changed** (Dave 2026-12-22: home in on "lens", say "base" only about Obsidian): every word Slate shows about a
view of notes says "lens": the ✎ tooltip (Edit the lens), the box's label for screen readers (Lens), the messages
("This lens can't be read", "Turn editing on to change this lens", "narrow the lens with a folder filter", "+ New
note" tooltip, the Filter panel's "Every view of this lens also keeps to"), and errors from formulas and summaries.
Nothing else changes: lenses are still saved in Obsidian's base format (`.base` files, ```` ```base ```` blocks,
`![[name.base]]`), so the same files open in Obsidian. Code names (`bases.registerView`, `.slate-base` classes,
`saveBase`) stay as they are, so hosts need no change.

**Host changes**: none. Licences: none new.

**Check after release**: open a lens (a note made with New Lens on This Folder, or a `.base` file): the ✎ tooltip
says "Edit the lens"; with Editing off, the Filter panel's note and the toolbar tooltip say "lens".

**Tested**: every check in `test/`.
