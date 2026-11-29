// Checks forms.js reads {{section}} lines as Metatrash's internal/service/form_sections.go does
// (Core 0.108.0, Collumii workflows): which section each field is in, the mistakes refused, and
// that fill mode for one section hides the others. Run with: node test/form-sections-check.mjs
import { parseForm, sectionHidden, fillMarkdown, askedFields, hiddenLines } from '../src/forms.js';

const problems = [];
const expect = (ok, message) => { if (!ok) problems.push(message); };

const text = `---
form: leave
title: Leave request
submitTo: leave/
workflow: leave.workflow.json
---
{{section id=request title="Your request"}}

How many days? {{number name=days required}}

Your manager {{email name=manager required}}

{{section id=manager title="Manager approval"}}

Approved? {{yesno name=approved required}}

Why not? {{text name=why show-if=!approved}}

{{section id=hr title=HR}}

Recorded {{yesno name=recorded}}
`;
const form = parseForm(text);
expect(form && !form.error, `parse: ${form?.error}`);
expect(JSON.stringify(form.sections.map(s => [s.id, s.title])) === JSON.stringify([['request', 'Your request'], ['manager', 'Manager approval'], ['hr', 'HR']]), `sections ${JSON.stringify(form.sections)}`);
const where = Object.fromEntries(form.fields.map(f => [f.name, f.section]));
expect(JSON.stringify(where) === JSON.stringify({ days: 'request', manager: 'request', approved: 'manager', why: 'manager', recorded: 'hr' }), `fields ${JSON.stringify(where)}`);

// Fill mode for the manager's section: only its lines show, never a section line.
const hidden = sectionHidden(form, 'manager');
const shown = fillMarkdown(form, hidden).markdown;
expect(shown.includes('Approved?') && !shown.includes('How many days') && !shown.includes('Recorded') && !shown.includes('{{section'), `manager section shows:\n${shown}`);
// The whole form: every question, still no section lines.
const whole = fillMarkdown(form, hiddenLines(form, askedFields(form, {}, '2026-11-29'))).markdown;
expect(whole.includes('How many days') && whole.includes('Recorded') && !whole.includes('{{section'), `whole form shows:\n${whole}`);

const head = '---\nform: f\nsubmitTo: dave/r/\n---\n';
for (const [body, message] of [
  ['{{text name=a}}\n\n{{section id=s}}\n\n{{text name=b}}', 'must come before the first field'],
  ['{{section id=s}}\n\n{{text name=a}}\n\n{{section id=s}}\n\n{{text name=b}}', 'two sections have the id s'],
  ['{{section id=S}}\n\n{{text name=a}}', 'lowercase letters'],
  ['{{section id=s}}\n\n{{text name=a}}\n\n{{section id=t}}', 'section t has no fields'],
  ['{{section id=s}} {{text name=a}}', 'must be alone on its line'],
]) {
  const error = parseForm(`${head}${body}\n`)?.error || '';
  expect(error.includes(message), `${body}: got "${error}", want "${message}"`);
}
// A form without sections is unchanged.
const plain = parseForm(`${head}{{text name=a}}\n`);
expect(plain && !plain.error && plain.sections.length === 0 && !plain.fields[0].section, `plain form ${JSON.stringify(plain?.fields)}`);

if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log('form-sections-check: ok');
