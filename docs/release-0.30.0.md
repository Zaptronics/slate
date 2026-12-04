# Slate 0.30.0: grid cards

Prepared 2026-12-05 by Claude (thread "Plan Collumii data sources architecture": the grid card Dave asked
for). Tier: Core (Slate is public). A `sql:` grid needs Metatrash Core 0.114.0 (execute_sql's `page`) and
Slate Viewer 0.64.0 as the host; a `source:` grid works with any host that answers a source query.

- `src/cards.js`: `grid` is a card show with keys `page-size`, `search`, `filters`; `parseCard` gives
  `card.grid`; a source grid asks for 500 rows; new `gridPage` and `gridValues`.
- `src/slate.js`: `loadGridCard`, `drawGrid`, `gridTable`; `APP_VERSION` 0.30.0.
- `slate.css`: `.slate-grid-tools`, `-search`, `-filter`, `-frame`, `-pager`, `-page`.
- `slate-editor.d.ts`: `SlateCardQuery.page` (`SlateCardPage`), `SlateCardQueryResult.total`.
- `test/cards-check.mjs`, `test/cards-page.js`: parsing, paging helpers, a sql grid and a source grid.

Checks: `npm run build`, then `cards-check`, `hostile-check`, `embeds-check`, `forms-flow-check`,
`blockquotes-check`, `code-blocks-check` (all passed in a cloud copy).

Example card:

````markdown
```card
title: Visits
size: full
show: grid
sql: SELECT day, people, place FROM visits ORDER BY day DESC
page-size: 25
search: place
filters: place
```
````
