# Slate 0.28.1: the version it reports

Prepared 2026-12-01 by Claude (thread "Plan the next small Company release").
Company 0.96.92 carries it.

- `src/slate.js` `APP_VERSION` is `'0.28.1'`. Slate 0.28.0 was tagged with it
  still at `'0.27.0'`, so the built `slate.js` named the old version. Tags are
  never replaced, so this is a patch release with no other change.
- `package.json` and `package-lock.json` are 0.28.1.

`slate.js` is built on the laptop (`npm run build`; the release helper does it,
and now checks `APP_VERSION` against `package.json` before building).
No tests were run by Claude: there is no behaviour change.
