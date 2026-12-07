# Slate 0.31.1: wide tables scroll inside their card

Prepared 2026-12-06 by Claude (thread "Zap the next small bugs batch"). Tier: Core (public Slate). Ships in the
Company release after 0.96.108, with Slate Viewer 0.68.1 and Core 0.119.2.

- `slate.css`: `.slate-card-body` scrolls sideways (`overflow-x: auto`), so a table wider than its card stays inside
  the card instead of spilling over the next one; in Edit, `.cm-slate-cards > .live-block` gets `max-width: 100%`.
- `src/slate.js`: `APP_VERSION` 0.31.1. `slate.js` rebuilt with `npm run build:slate`.

**Tested**: CSS only. Claude checked the rules are the only change; look at a dashboard with a wide table card on the
website after the release (the Company check script asks for it).
