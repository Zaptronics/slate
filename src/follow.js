// Headings and buttons that follow the page (0.38.0, Dave 2026-12-12): while a table, a card or
// a block is taller than the view and partly scrolled past, its column headings and the buttons
// at its top right (✎, Copy, zoom) move down with the view until the block itself has gone.
//
// Plain CSS sticky can't do this: tables sit in boxes that scroll sideways (overflow-x), and a
// sticky element only sticks inside its nearest scrolling box. So the scroll position is read and
// the elements are moved with a transform; nothing in the layout changes.

/** What follows, and the block each one stays inside. */
const FOLLOWERS = [
  // Column headings: every cell of a table's head row moves together.
  { selector: 'thead', within: 'table', kind: 'head' },
  // Buttons at a block's top right.
  { selector: '.media-source-toggle', within: '.live-block, .slate-card, .slate-diagram, .slate-embed, .slate-callout', kind: 'button' },
  { selector: '.slate-code-copy', within: '.slate-code', kind: 'button' },
  { selector: '.slate-diagram-tools', within: '.slate-diagram', kind: 'button' },
];
const MARGIN = 6;

/** Moves `el` down by `by` pixels (0 puts it back). */
function place(el, by, kind, moved) {
  if (by > 0.5) {
    const shift = `translateY(${Math.round(by)}px)`;
    if (el.style.transform !== shift) el.style.transform = shift;
    if (!moved.has(el)) {
      moved.add(el);
      el.classList.add('is-following');
      if (kind === 'head') el.closest('table')?.classList.add('has-following-head');
    }
  } else if (moved.has(el)) {
    el.style.transform = '';
    el.classList.remove('is-following');
    if (kind === 'head') el.closest('table')?.classList.remove('has-following-head');
    moved.delete(el);
  }
}

/** Lines up every follower inside `scroller` with its visible top. */
export function followIn(scroller, moved) {
  if (!scroller || !scroller.getBoundingClientRect) return;
  const view = scroller.getBoundingClientRect();
  const top = view.top;
  const seen = new Set();
  for (const { selector, within, kind } of FOLLOWERS) {
    for (const el of scroller.querySelectorAll(selector)) {
      const box = el.parentElement?.closest(within);
      if (!box || !scroller.contains(box)) continue;
      const area = box.getBoundingClientRect();
      // Only a block whose top is above the view and whose bottom is still in it.
      if (area.top >= top || area.bottom <= top) continue;
      const height = el.offsetHeight || el.getBoundingClientRect().height;
      // Where it sits without the shift: its offset inside the block stays the same.
      const current = Number((el.style.transform.match(/-?[\d.]+/) || [0])[0]) || 0;
      const natural = el.getBoundingClientRect().top - current;
      const room = area.bottom - natural - height - (kind === 'button' ? MARGIN : 0);
      const by = Math.max(0, Math.min(top - natural + (kind === 'button' ? MARGIN : 0), room));
      place(el, by, kind, moved);
      seen.add(el);
    }
  }
  for (const el of [...moved]) {
    if (!seen.has(el) && (scroller.contains(el) || !el.isConnected)) place(el, 0, el.tagName === 'THEAD' ? 'head' : 'button', moved);
  }
}

/**
 * Watches every scrolling box inside `host` (Preview, Edit's scroller, a card's own scroll) and
 * keeps their followers in place. Returns a function that stops it.
 */
export function installFollowing(host) {
  const moved = new Set();
  let frame = 0;
  let target = null;
  const run = () => {
    frame = 0;
    if (target) followIn(target, moved);
  };
  const onScroll = event => {
    const el = event.target;
    if (!(el instanceof Element) || el.scrollHeight <= el.clientHeight) return;
    target = el;
    if (!frame) frame = requestAnimationFrame(run);
  };
  host.addEventListener('scroll', onScroll, true);
  return () => {
    host.removeEventListener('scroll', onScroll, true);
    if (frame) cancelAnimationFrame(frame);
    for (const el of [...moved]) place(el, 0, el.tagName === 'THEAD' ? 'head' : 'button', moved);
  };
}
