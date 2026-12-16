# Slate 0.40.0: phone toolbar, and theme fonts and line length from the host

Prepared 2026-12-16 by Claude (thread "Continue small fixes and Obsidian release I"). On top of Slate 0.39.0.
Vendored by Slate Viewer 0.99.0 and Collumii (Company 0.96.131, slateFiles).

**What changed**: on a phone the formatting bar's buttons scroll on their own; Changes, Edit and Source stay pinned
at the right, and at 680 px or less Edit and Source show as icons (pencil and `< >`) with their names as tooltips and
labels. A host may set `--font-body`, `--font-heading`, `--text-size` and `--reading-width` on the editor host (Slate
Viewer 0.99.0's own theme does); unset, nothing changes.

**Host change**: none needed.

**Check after release**: on a phone (or a window 390 px wide), open a note in Edit: Edit and Source are icons at the
right of the formatting bar, and swiping the bar moves only the formatting buttons.

**Tested**: every check in `test/` (24, new `test/toolbar-theme-check.mjs` in the release workflow).
