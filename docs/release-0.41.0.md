# Slate 0.41.0: whole Obsidian bases, and Kanban boards

Prepared 2026-12-17 by Claude (thread "Build Obsidian releases J and K"). On top of Slate 0.40.1.
Vendored by Slate Viewer 0.100.0 and Collumii (Company 0.96.134, slateFiles), with Metatrash 0.144.0.

**What changed**: bases (```` ```base ```` blocks, `.base` files, `![[x.base]]`) are worked out in Slate in full
(filters, formulas, sorting, grouping, summaries) and drawn as tabs of table, cards, list and Kanban views, with a
toolbar whose changes are written back into the base. Kanban boards drag cards between columns (SortableJS 1.15.7,
MIT) and change the note's property.

**Host changes** (all optional; without them bases still show, read only):
- card host `query` gets `lists: true` (and `times: true`); answer rows with `lists`, `size`, `modified`, `created`
  (Metatrash 0.144.0 does). An older Metatrash refuses the keys; Slate asks again without them.
- card host `createNote(folder, name, properties)` and `pictureUrl(name, note)`; wiki host `writeBase(name, text)`;
  `renderInto(element, markdown, { saveBase })` for a `.base` file.

**Licences**: SortableJS 1.15.7 (MIT) is bundled into `slate.js`; its licence comment stays at the end of the file.

**Check after release**: in Slate Viewer, open a note with a ```` ```base ```` block over a folder of notes with a
`status` property: the views show as tabs; sort by a column head and the block's text gains `sort:`; add a Kanban
view (View > Type > Kanban), drag a card to another column and the note's status changes.

**Tested**: every check in `test/` (24); `test/bases-check.mjs` rewritten for the model, the toolbar, edits and a real
Kanban drag.
