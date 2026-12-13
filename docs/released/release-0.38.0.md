# Slate 0.38.0: headings and card buttons follow the page

Prepared 2026-12-12 by Claude (thread "Build Obsidian release G"). On top of Slate 0.37.1 (security sweep).
Vendored by Slate Viewer 0.94.0 and Collumii (Company 0.96.126, slateFiles).

**What changed**: while a long table, card, diagram, callout or code block is scrolled past the top of the view,
its heading row (tables) and its top-right buttons (✎ edit, Copy, the diagram zoom tools) move down with the view,
staying at the top of the block until the block itself has gone. Nothing changes in the Markdown.
Works in Preview, Edit and read-only views. CSS `position: sticky` can't do this here (blocks sit in
`overflow-x` wrappers), so `src/follow.js` moves them with a transform on scroll.

**Host change**: none.

**Check after release**: open a note with a table longer than the window and scroll down: the heading row stays
at the top of the view until the table's last row passes, then leaves with it. A long code block's Copy button
stays at its top right while the code scrolls; a dashboard card's ✎ the same.
