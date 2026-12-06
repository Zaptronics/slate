# Slate 0.31.0: cards side by side in Edit

Prepared 2026-12-05 by Claude (thread "Build the remaining small bugs", Dave's small bugs item 23d). Tier: Core
(Slate is public). Ships in Slate Viewer 0.66.0 (Company 0.96.104).

- `src/slate.js`: `detectLiveBlocks` ends with `groupCards`: neighbouring `card` blocks become one `cards` block
  (`cards: [{ lineOffset, source }]`); `renderLiveWidget` draws each card in its own `.live-block` inside
  `.cm-slate-cards`, with a ✎ that carries its `lineOffset`; `APP_VERSION` 0.31.0.
- `src/live-preview.js`: the ✎ and a click on a card in a group put the cursor on that card's fence line;
  estimated height for a group.
- `slate.css`: `.cm-slate-cards` flex layout matching the Preview card rules.
- `test/cards-check.mjs`: Edit group checks.

Checks: `npm run build`, then `cards-check`, `hostile-check`, `embeds-check`, `forms-flow-check`, `form-sections-check`,
`blockquotes-check`, `code-blocks-check`, `front-matter-check`, `reveal-hold-check` (all passed in a cloud copy).
