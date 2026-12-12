# Slate 0.37.0: template field designer and lens fixes

Prepared 2026-12-12 by Claude (thread "Build Obsidian releases F and E", release G fixes). Tier: Core (public Slate:
designing your own templates and editing your own notes is what anyone running their own instance needs). Goes with
Slate Viewer 0.93.0 in Company 0.96.125, together with the security thread's Slate 0.37.1 (DOMPurify, KaTeX) on top.
Branch `obsidian-g` from 0.36.0 (168f4e2).

## What changes

- `src/properties.js`: `hasTemplateBlock`, `templateSpecLine`, `setTemplateProperties`.
- `src/slate.js`: `fillTemplatePanel` (the designer, shown when the front matter has `properties:`), optimistic grid cell
  saves, grid redraw keeps the search row; facade `properties.setTemplate` / `isTemplate`. `APP_VERSION` 0.37.0.
- `src/live-preview.js`: designer events (type, choices, read-only, + Field, ×), one undo each, refused while read only.
- `slate.css`, `slate-editor.d.ts` (`SlateCardHost.useTemplate`), README, CHANGELOG; `package.json` and `package-lock.json` 0.37.0.
- Tests: `properties-check.mjs`, `front-matter-check.mjs`, `cards-check.mjs` (+ `cards-page.js` `writeDelay`);
  `keyboard`, `obsidian` and `wiki-suggest` checks expect 0.37.0.

## Tested (cloud)

`npm run build:slate`, then every check in `test/`: all pass (properties 49/49).

## Release

Tag `v0.37.0` on the `obsidian-g` head, as in Company 0.96.125's guide (`release-laptop.ps1` pins it).
