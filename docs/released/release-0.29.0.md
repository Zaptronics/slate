# Slate 0.29.0: SQL cards

Prepared 2026-12-04 by Claude (thread "Plan Collumii data sources architecture", slice 3 of the data sources
architecture). Tier: Core (Slate is public). Needs Metatrash Core 0.112.0 for the data (execute_sql, with
`"read": true`) and Slate Viewer 0.63.0 as the host; any other host gets `sql` in the card query and must
answer with rows.

- `src/cards.js`: `sql` is a card key; `parseCard` makes `{ sql }` the query and refuses `source` with it, or
  `where`, `group`, `measure`, `sort`, `limit`; new `sqlCardResult` turns rows into a chart's groups or a
  count's value.
- `src/slate.js`: `loadCard` applies it to a sql card's answer; `APP_VERSION` 0.29.0.
- `slate-editor.d.ts`: `SlateCardQuery.sql`, `source` optional.
- `test/cards-check.mjs`, `test/cards-page.js`: parsing, the conversion, a bar and a table from SQL, an error.

Checks: `npm run build`, then `cards-check`, `hostile-check`, `embeds-check`, `forms-flow-check`,
`blockquotes-check`, `code-blocks-check` (all passed in a cloud copy, Chromium 1243).

Example card:

````markdown
```card
title: Hours by type
show: bar
sql: SELECT type, sum(hours) AS hours FROM service_jobs GROUP BY type ORDER BY hours DESC
```
````
