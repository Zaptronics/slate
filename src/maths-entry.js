// Slate's maths (0.33.0), built into maths/ (npm run build:maths) from KaTeX. slate.js imports
// maths.js only when a document has maths ($…$ or $$…$$), and adds maths.css (KaTeX's styles,
// with its fonts inside as data: URLs) to the page then, so other pages stay small and a strict
// Content-Security-Policy (style-src 'self', font-src data:) still draws it.

import katex from 'katex';

/**
 * TeX as HTML (with MathML for screen readers). Bad TeX shows in red with its message rather than
 * failing; `trust` stays off, so TeX can't make links, pictures or HTML of its own.
 */
export function renderMaths(tex, display) {
  return katex.renderToString(String(tex ?? ''), {
    displayMode: Boolean(display),
    throwOnError: false,
    output: 'htmlAndMathml',
    trust: false,
    strict: 'ignore',
    maxSize: 50,
    maxExpand: 1000,
  });
}

export const version = katex.version;
