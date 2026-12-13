# Slate 0.39.0: slides, and Markdown drawn into a host's own views

Prepared 2026-12-13 by Claude (thread "Build Obsidian release H graph canvas slides"). On top of Slate 0.38.0.
Vendored by Slate Viewer 0.98.0 and Collumii (Company 0.96.130, slateFiles).

**What changed**: `present()` shows the note as slides (a line of only `---` with a blank line before it starts the
next one), drawn like Preview. `renderInto(element, markdown)` draws Markdown into a host's element as Preview does
(Slate Viewer's canvas cards). `.canvas` files are coloured as JSON. Nothing changes in the Markdown.

**Host change**: optional. A host calls `editor.present()` (Slate Viewer: View › Present as Slides, Ctrl+Alt+P) and
may use `renderInto` for its own views. The element needs an ancestor with the class `slate-editor-host` and the
classes `preview-pane view-only` for the editor's styles.

**Check after release**: open a note with two `---` lines (each with a blank line before it), choose View ›
Present as Slides: the first slide fills the window, → goes on, the count says 2 / 3, Escape ends.
