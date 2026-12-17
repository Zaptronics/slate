# Slate 0.40.1: the host's theme in Edit too; line and paragraph spacing

Prepared 2026-12-17 by Claude (thread "Continue small fixes and Obsidian release I"). On top of Slate 0.40.0.
Vendored by Slate Viewer 0.99.1 and Collumii (Company 0.96.132, slateFiles).

**What changed**: the live editor (Edit) takes the host's `--font-body`, `--font-heading`, `--text-size` and
`--reading-width` as Preview does (0.40.0 only reached Preview). New host variables `--line-height` (number; Slate's
1.7) and `--paragraph-spacing` (multiple; each step above 1 adds .85em between paragraphs) for both.

**Host change**: none needed; unset, nothing looks different.

**Check after release**: in Slate Viewer, View > Theme > Edit Your Own Theme: pick Serif, size 20, Readable (760),
Relaxed line spacing and Wide paragraphs; the note changes the same way in Reading and in Edit.

**Tested**: every check in `test/` (24); `test/toolbar-theme-check.mjs` now checks Edit and both spacings.
