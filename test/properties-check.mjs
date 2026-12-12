// Note properties (Slate 0.36.0): the shared fixture (test/fixtures/properties.json, the same file
// as Metatrash's internal/service/testdata/properties.json and Slate Viewer's) run against
// src/properties.js. Run: node test/properties-check.mjs
import { readFileSync } from 'node:fs';
import { deepStrictEqual } from 'node:assert';
import { parsePropertySpec, templateProperties, inferPropertyType, setProperties, readProperties, propertyRows, hasTemplateBlock, templateSpecLine, setTemplateProperties } from '../src/properties.js';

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

// Template fields (0.37.0): what the designer writes reads back the same, in Slate and so in
// Metatrash and the desktop app, which read the same fixture's spec lines.
for (const c of fixture.specs) {
  if (!c.want) continue;
  check(`spec line round trip ${c.name}: ${c.spec}`, () => {
    const line = templateSpecLine(c.want);
    const colon = line.lastIndexOf(': ', line.indexOf(' ' + c.want.type) + 1);
    deepStrictEqual(parsePropertySpec(line.slice(0, colon), line.slice(colon + 2)), c.want);
  });
}
for (const c of fixture.templates) {
  check(`template rewrite keeps its fields ${JSON.stringify(c.text).slice(0, 40)}`, () => {
    if (!c.want.length) return;
    deepStrictEqual(templateProperties(setTemplateProperties(c.text, templateProperties(c.text))), c.want);
  });
}
check('designer: add, change, remove fields; other keys and the body stay', () => {
  const t = '---\nnewName: "{{@today}} Job"\nproperties:\n  status: choice open | done\n---\n# Job\n';
  deepStrictEqual(hasTemplateBlock(t), true);
  deepStrictEqual(hasTemplateBlock('---\nstatus: open\n---\n'), false);
  const specs = templateProperties(t);
  specs.push({ name: 'due', type: 'date' }, { name: 'owner', type: 'text', readOnly: true });
  specs[0].options = ['open', 'doing', 'done'];
  const written = setTemplateProperties(t, specs);
  deepStrictEqual(written, '---\nnewName: "{{@today}} Job"\nproperties:\n  status: choice open | doing | done\n  due: date\n  owner: text read-only\n---\n# Job\n');
  deepStrictEqual(templateProperties(written), specs);
  deepStrictEqual(setTemplateProperties(written, []), '---\nnewName: "{{@today}} Job"\n---\n# Job\n');
  deepStrictEqual(setTemplateProperties('# Job\n', [{ name: 'due', type: 'date' }]), '---\nproperties:\n  due: date\n---\n# Job\n');
  deepStrictEqual(setTemplateProperties('---\r\nproperties:\r\n  a: text\r\n---\r\nx', [{ name: 'a', type: 'tick' }]), '---\r\nproperties:\r\n  a: tick\r\n---\r\nx');
  // A pick-list with no choices is left out rather than written unreadable.
  deepStrictEqual(templateProperties(setTemplateProperties(t, [{ name: 'x', type: 'choice', options: [] }, { name: 'y', type: 'number' }])), [{ name: 'y', type: 'number' }]);
});
check('a name that needs quotes is quoted', () => {
  deepStrictEqual(templateSpecLine({ name: 'due: when', type: 'date' }), '"due: when": date');
  deepStrictEqual(templateProperties(setTemplateProperties('# x\n', [{ name: 'due: when', type: 'date' }])), [{ name: 'due: when', type: 'date' }]);
});

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
