# Slate 0.37.1: outside pictures and videos wait for a click; dependency updates

Prepared 2026-12-12 by Claude (thread "Sweep source and infrastructure for security issues"). On top of Slate 0.37.0
(Obsidian release G). Vendored by Slate Viewer 0.93.1 and Collumii (Company 0.96.125, slateFiles).

**Host change**: hosts that serve pictures from another of their own sites pass it in `trustedOrigins` (full origins,
such as `https://collumii.com`). Pictures on the page's own origin need nothing.

**Check after release**: a note with `![x](https://upload.wikimedia.org/wikipedia/commons/4/47/PNG_transparency_demonstration_1.png)`
shows "Show picture from upload.wikimedia.org"; the picture appears after the click. A `!video[...](https://www.youtube.com/watch?v=...)`
shows "Play video from youtube-nocookie.com" until clicked, then plays and its task still completes at the end.
