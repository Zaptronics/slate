// Slides (0.39.0, Obsidian release H): a note shown as slides, one at a time, like Obsidian's Slides.
// A line that is only `---` with a blank line (or the start) before it starts a new slide; `---`
// straight under a line of text stays a heading underline, front matter is never a slide, and
// nothing inside a ``` fence splits. Each slide knows the line it starts on, so Present opens at
// the slide the cursor is in. No imports beyond fences.js, so test/slides-check.mjs runs it alone.
import { closesFence, openFence } from './fences.js';

/**
 * The note's slides: [{ source, line }] where line is the 0-based line of the slide's first line
 * in the whole note. Empty slides (two breaks in a row) are dropped. A note with no break is one slide.
 */
export function splitSlides(markdown) {
  const lines = String(markdown ?? '').replace(/\r\n?/g, '\n').split('\n');
  let start = 0;
  if (lines[0]?.trimEnd() === '---') {
    const end = lines.findIndex((line, i) => i > 0 && (line.trimEnd() === '---' || line.trimEnd() === '...'));
    if (end > 0) start = end + 1;
  }
  const slides = [];
  let from = start;
  let fence = null;
  const push = (to) => {
    const body = lines.slice(from, to);
    // Trim blank lines at both ends, keeping the line number of the first kept line.
    let a = 0, b = body.length;
    while (a < b && !body[a].trim()) a++;
    while (b > a && !body[b - 1].trim()) b--;
    if (a < b) slides.push({ source: body.slice(a, b).join('\n'), line: from + a });
  };
  for (let i = start; i < lines.length; i++) {
    const line = lines[i];
    if (fence) {
      if (closesFence(line, fence)) fence = null;
      continue;
    }
    const opened = openFence(line);
    if (opened) { fence = opened; continue; }
    if (/^ {0,3}---\s*$/.test(line) && (i === start || !lines[i - 1].trim())) {
      push(i);
      from = i + 1;
    }
  }
  push(lines.length);
  return slides;
}

/** The slide holding 0-based `line` (the last slide starting at or before it). */
export function slideAt(slides, line) {
  let at = 0;
  slides.forEach((s, i) => { if (s.line <= line) at = i; });
  return at;
}
