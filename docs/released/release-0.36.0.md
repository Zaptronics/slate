# Slate 0.36.0: typed properties and editable grids

Prepared 2026-12-11 by Claude (thread "Build Obsidian release F Lenses and properties"). Tier: Core (public Slate:
seeing and editing your own notes' properties is what anyone running their own instance needs). Obsidian parity
release F; goes with Slate Viewer 0.89.0 and Core 0.132.0 in Company 0.96.121. Branch `obsidian-f` from 0.35.0 (d6ba769).

## What changes

- `src/properties.js` (new): `parsePropertySpec`, `templateProperties`, `readProperties`, `setProperties` (minimal
  front matter rewrite), `propertyRows`, `typedValue`, `inferPropertyType`, `PROPERTY_TYPES`.
- `src/slate.js`: the property panel in Edit's front matter widget, property info from `cardHost.properties('./')`
  (kept 60 s), grid `edit: yes` cell editing through `cardHost.setProperties`, `facade.properties`. `APP_VERSION` 0.36.0.
- `src/live-preview.js`: the panel's events (`applyProperties`, one undo, refused while read only); a click on the front
  matter no longer opens the source (the panel's "Edit as text" does).
- `src/cards.js`: the `edit` key for grids.
- `slate.css`, `slate-editor.d.ts`, README, CHANGELOG; `package.json` and both version fields of `package-lock.json` 0.36.0.
- Tests: `properties-check.mjs` (new) + fixture, `front-matter-check.mjs` (now in the release workflow), `cards-check.mjs`;
  `keyboard`, `obsidian` and `wiki-suggest` checks expect 0.36.0.

## Tested (cloud)

`npm run build`, then every check in `test/`: all pass.

## Release

Tag `v0.36.0` on the `obsidian-f` head, as in Company 0.96.121's guide (`release-laptop.ps1` pins it).
