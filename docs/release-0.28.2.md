# Slate 0.28.2: image alt text stays inside its quotes

Security fix from the source audit of 2026-12-03 (finding F-01).

- `src/slate.js` `inlineMarkdown`: the image template was `alt=""${escapeAttribute(...)}"`. The
  stray `"` closed the attribute at once, so the alt text sat outside any quotes and each word became
  an attribute. Quotes, `<`, `>`, `&` and backticks were escaped, but spaces and `=` were not, so
  `onerror=` and `style=` got through. It is now `alt="${escapeAttribute(...)}"`.
- Reached through tables, headings, list items and cards (they use the inline renderer). Images in
  plain paragraphs and image-only lines were built with the DOM and were never affected.
- `APP_VERSION`, `package.json` and `package-lock.json` are 0.28.2.

## Checks

- `npm run build`, then `node test/hostile-check.mjs`: must print "nothing ran". It now also checks
  that Markdown images carry only their own attributes. Against the 0.28.1 build it reports 34
  problems, including "script ran (alt)" in every mode.
- The other checks in `test/` are unchanged.
