// Builds maths/ (Slate 0.33.0): maths.js, KaTeX as one module slate.js loads when a document has
// maths, and maths.css, KaTeX's styles with its fonts inside as data: URLs (woff2 only, which
// every browser Slate runs in reads). Run by npm run build (npm run build:maths on its own).
//
// One stylesheet and no font files keeps the hosts simple: Collumii serves only .js and .css
// from its assets, and its pages allow fonts from data: but not from elsewhere.

import { build } from 'esbuild';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(resolve(root, 'package.json'));
const katexDir = dirname(require.resolve('katex/package.json'));
const { version } = JSON.parse(readFileSync(resolve(katexDir, 'package.json'), 'utf8'));

rmSync(resolve(root, 'maths'), { recursive: true, force: true });
mkdirSync(resolve(root, 'maths'), { recursive: true });

await build({
  entryPoints: [resolve(root, 'src/maths-entry.js')],
  bundle: true,
  format: 'esm',
  target: 'es2020',
  minify: true,
  legalComments: 'eof',
  banner: { js: `/*! KaTeX v${version} | MIT License | https://katex.org | built into Slate's maths/ by scripts/build-maths.mjs */` },
  outfile: resolve(root, 'maths/maths.js'),
  logLevel: 'warning',
});

// Each @font-face's src list becomes its woff2 file alone, inside the stylesheet.
const css = readFileSync(resolve(katexDir, 'dist/katex.min.css'), 'utf8');
let fonts = 0;
const inlined = css.replace(/src:([^;}]*)/g, (whole, list) => {
  const woff2 = /url\((fonts\/[^)]+\.woff2)\)/.exec(list);
  if (!woff2) return whole;
  fonts += 1;
  const data = readFileSync(resolve(katexDir, 'dist', woff2[1])).toString('base64');
  return `src:url(data:font/woff2;base64,${data}) format("woff2")`;
});
if (!fonts || /url\(fonts\//.test(inlined)) throw new Error('KaTeX\'s stylesheet changed: its fonts were not all inlined.');
writeFileSync(resolve(root, 'maths/maths.css'), `/*! KaTeX v${version} | MIT License | https://katex.org | fonts inlined by Slate's scripts/build-maths.mjs */\n${inlined}`);
console.log(`Built maths/ (KaTeX ${version}, ${fonts} fonts inlined).`);
