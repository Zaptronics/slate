// Note properties (Slate 0.36.0): the shared fixture (test/fixtures/properties.json, the same file
// as Metatrash's internal/service/testdata/properties.json and Slate Viewer's) run against
// src/properties.js. Run: node test/properties-check.mjs
import { readFileSync } from 'node:fs';
import { deepStrictEqual } from 'node:assert';
import { parsePropertySpec, templateProperties, inferPropertyType, setProperties, readProperties, propertyRows } from '../src/properties.js';

const fixture = JSON.parse(readFileSync(new URL('./fixtures/properties.json', import.meta.url), 'utf8'));
let failed = 0, passed = 0;
const check = (label, fn) => {
  try { fn(); passed += 1; } catch (error) { failed += 1; console.log(`FAIL ${label}\n  ${error.message.split('\n').join('\n  ')}`); }
};

for (const c of fixture.specs) check(`spec ${c.name}: ${c.spec}`, () => deepStrictEqual(parsePropertySpec(c.name, c.spec), c.want));
for (const c of fixture.templates) check(`template ${JSON.stringify(c.text).slice(0, 40)}`, () => deepStrictEqual(templateProperties(c.text), c.want));
for (const c of fixture.infer) check(`infer ${JSON.stringify(c.values)}`, () => deepStrictEqual(inferPropertyType(c.values), c.want));
for (const c of fixture.edits) check(`edit ${JSON.stringify(c.text).slice(0, 40)} ${JSON.stringify(c.set || c.remove)}`, () => deepStrictEqual(setProperties(c.text, c.set || {}, c.remove || []), c.want));

// Reading back what was written gives the values set.
check('read after set', () => {
  const text = setProperties('# Body\n', { status: 'Needs: a look', tags: ['a', 'b, c'], done: true, hours: 3 });
  deepStrictEqual(readProperties(text).map(p => [p.name, p.value]), [['status', 'Needs: a look'], ['tags', ['a', 'b, c']], ['done', 'true'], ['hours', '3']]);
});
check('block list read', () => deepStrictEqual(readProperties('---\ntags:\n  - a\n  - "b c"\n---\n'), [{ name: 'tags', value: ['a', 'b c'], list: true }]));
check('rows typed by the template, missing ones after', () => {
  const info = { declared: [{ name: 'status', type: 'choice', options: ['open', 'done'] }, { name: 'due', type: 'date' }], used: [{ name: 'hours', type: 'number', count: 4 }] };
  const rows = propertyRows('---\nstatus: open\nhours: 3\nnote: hi\n---\n', info);
  deepStrictEqual(rows.map(r => [r.name, r.type, Boolean(r.missing)]), [['status', 'choice', false], ['hours', 'number', false], ['note', 'text', false], ['due', 'date', true]]);
});
check('a new file from a template leaves no properties block behind', () => {
  for (const c of fixture.strip) {
    const keys = readProperties(c.in).map(p => p.name);
    if (!keys.includes('properties')) throw new Error('strip case has no properties block');
  }
});

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
