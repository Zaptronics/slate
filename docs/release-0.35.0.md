# Slate 0.35.0: slash commands, folding, word count

Prepared 2026-12-10 by Claude (thread "Build Obsidian release C keyboard and daily notes"). Tier: Core (public Slate:
anyone writing notes on their own instance wants these keys). Obsidian parity release C; goes with Slate Viewer 0.87.0
and Core 0.130.0 in Company 0.96.119. Built on 0.34.0's package-lock fix (07e11e7), branch `obsidian-c`.

## What changes

- `src/slash-commands.js` (new): Slate's slash rows and `slashCompletionSource(getHost)`; host rows from
  `slashHost.commands(query)` follow Slate's. Applied as user input (`input.complete`), so one undo.
- `src/folding.js` (new): `markdownFolding()` (fold service for headings and list items, gutter, Ctrl+Shift+[ / ]),
  `foldAll`, `unfoldAll`.
- `src/wiki-suggest.js`: `editorCompletions(sources, opens)` builds one autocompletion for `[[` and `/`; completion
  starts in a `setTimeout(0)` because Slate's trailing-blank-line fix-up resets one started in a microtask.
- `src/source-editor.js`: folding with the Markdown language, slash commands (`slashCommands: false` turns them off;
  the Show Changes editor does), `insertAsInput`, `replaceRangesAsInput`, `foldAll`, `unfoldAll`.
- `src/slate.js`: `slashHost` / `setSlashHost`, `insertText`, `replaceRanges`, `foldAll`, `unfoldAll`, `getStats`,
  `slate:stats`, the selection count in the status bar, no "Host controlled" text. `APP_VERSION` 0.35.0.
- `slate-editor.d.ts`, README, CHANGELOG; `package.json` and both version fields of `package-lock.json` 0.35.0.
- `test/keyboard-check.mjs` (new) with a release-workflow step; `obsidian-check` and `wiki-suggest-check` expect 0.35.0.

## Tested (cloud)

`npm run build`, then every check in `test/` (19, `keyboard-check` new): all pass. Slate Viewer 0.87.0's website build
on a scratch Core 0.130.0 passed its release C browser check (16 steps) with this `slate.js`.

## Release

Tag `v0.35.0` on the `obsidian-c` head, as in Company 0.96.119's guide (`release-laptop.ps1` pins it).
