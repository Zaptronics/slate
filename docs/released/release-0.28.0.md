# Slate 0.28.0: front matter as a heading, and tucked away while editing

Prepared 2026-11-30 by Claude (thread "Build small bugs items 9 to 17", Dave's
small bugs batch item 16). Company 0.96.88 carries it.

- Preview and Document Nav: a front matter `title:` (else `subject:`) is the
  page's top heading when the document has no `# ` heading. Display only.
- Edit: front matter is one "Properties ▸ N settings" line until clicked or
  the cursor goes into it; then its YAML shows to edit, and it closes when the
  cursor leaves. Source mode is unchanged.

Checked on Linux (Playwright Chromium): `test/front-matter-check.mjs` (new)
and every other `test/*-check.mjs`, all passed. `slate.js` must be built on
the laptop (`npm run build`, the release helper does it).
