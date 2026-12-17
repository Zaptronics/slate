// Kanban columns and moves (Slate 0.41.0, Obsidian release K), apart from the board's drawing so
// tests can load them on their own. NONE is the column of notes without a value.

import { displayValue } from './base-expr.js';

export const NONE = '\u0000none';

/** A note's values of a property, as the column (or lane) names it sits in. */
export function keysOf(ctx, id, scope) {
  const cell = ctx.cell(id, scope);
  if (cell.error) return [NONE];
  const value = cell.value;
  if (Array.isArray(value)) return value.length ? value.map(v => displayValue(v)) : [NONE];
  const text = displayValue(value);
  return [text === '' ? NONE : text];
}

/** The columns in order: the view's, the template's choices, the values in use; empty last. */
export function boardColumns(named, choices, used) {
  const out = [];
  const add = v => { if (v !== '' && v !== NONE && !out.includes(v)) out.push(v); };
  named.forEach(add);
  choices.forEach(add);
  used.forEach(add);
  return out;
}

/** The value a note gets when moved from column `from` to `to` (a list swaps the one value). */
export function movedValue(current, from, to) {
  const target = to === NONE ? null : to;
  if (Array.isArray(current)) {
    const kept = current.map(v => displayValue(v)).filter(v => v !== from && v !== to);
    return target === null ? kept : [...kept, target];
  }
  return target;
}

