# Slate 0.32.0: live editing

Prepared 2026-12-07 by Claude (thread "Build Collumii autosave and live editing", step 3 of the design in the Company
repo's docs/collumii-autosave-live-editing.md). Tier: Core (public Slate): one person on their own instance, with a
second browser or a family member, edits the same file without overwriting each other. Ships with Metatrash Core
0.123.0 (live documents) and the Slate Viewer release that turns live mode on, in one Company release.

- `package.json`: `@codemirror/collab` ^6.1.1 (MIT, same author as the rest of CodeMirror).
- `src/source-editor.js`: a `collaboration` compartment with CodeMirror's collab plugin; `startCollab`, `stopCollab`,
  `sendableUpdates`, `receiveUpdates`, `collabVersion`, `collabClientID`; other editors' cursors and selections
  (`setRemoteCursors`, a `RemoteCaret` widget with the person's name, one of eight colours per editor). Changes from
  other editors don't call `onInput`, and Undo leaves them alone.
- `src/slate.js`: the public API gains `startCollab({ text, version, clientID })`, `stopCollab()`, `isCollab()`,
  `getSendableUpdates()`, `receiveUpdates(updates)` and `setRemoteCursors(cursors)`. Received changes refresh
  Preview, stats, the outline, Show Changes and Fill, and fire `slate:change` with `remote: true`. `APP_VERSION` 0.32.0.
- `slate.css`: the cursor, name label and selection colours (classes, so a strict Content-Security-Policy draws them).
- `slate-editor.d.ts`: the new methods and `SlateCollabUpdate`, `SlateRemoteCursor`.
- `test/collab-check.mjs` (+ `test/collab-page.js`): two editors, an authority that takes changes only on its current
  version, simultaneous typing that converges, remote changes announced as remote and not undone, cursors drawn.

**Tested**: `npm run build:slate` (mermaid, charts and languages unchanged); `test/collab-check.mjs` passes; hostile, cards, forms-flow, form-sections, reveal-hold,
code-blocks, front-matter, embeds and blockquotes checks pass (Chrome 156 in the cloud).

The host (Slate Viewer) carries the changes: it gets `getSendableUpdates()` after each change and sends them, fetches
the others' and passes them to `receiveUpdates()`, and calls `stopCollab()` before loading another file.
