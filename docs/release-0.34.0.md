# Slate 0.34.0: `[[` suggestions

Prepared 2026-12-09 by Claude (thread "Build Obsidian release B links and finding"). Tier: Core (public Slate: anyone
writing linked notes needs to pick the note they mean). Obsidian parity release B (small bug 42); goes with Slate Viewer
0.86.0 and Core 0.129.0 in Company 0.96.118. Built on 0.33.0 (ca7238a), branch `obsidian-b`.

## What changes

- `src/wiki-suggest.js` (new): `wikiSuggestions(getSuggest)` is CodeMirror's `autocompletion` with one source,
  `wikiCompletionSource`. It answers only inside an open `[[` or `![[` on the cursor's line, before any `|` or `#`,
  and never inside code (the syntax tree's code nodes). It calls `getSuggest(query, { embed })` (may be async) and
  shows its rows with their `detail`, then an "as typed" row. Applying a row writes `name]]`, or only `name` when `]]`
  already follows. `[[` typed starts the list at once (`startCompletion`); `interactionDelay: 0` so Enter picks
  straight away.
- `src/source-editor.js`: the extension is added when `options.getWikiSuggest` is set. `src/slate.js` passes
  `getWikiSuggest` from `state.wikiHost.suggest` (read on each request, so `setWikiHost()` later works).
- `slate-editor.d.ts`: `SlateWikiHost.suggest?(query, { embed }) => SlateWikiSuggestion[] | Promise<…>`,
  `SlateWikiSuggestion { name; label?; detail?; kind? }`.
- `package.json`: 0.34.0, `@codemirror/autocomplete` ^6.20.4 (MIT). `APP_VERSION` 0.34.0.
- `test/wiki-suggest-check.mjs` (new) and a release-workflow step for it; `test/obsidian-check.mjs` expects 0.34.0.

## Tested (cloud)

`npm run build`, then every check in `test/` (17, `wiki-suggest-check` new): all pass.

## Release

Tag `v0.34.0` on the `obsidian-b` head, as in Company 0.96.118's guide (`release-laptop.ps1` pins it).
