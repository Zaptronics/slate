// Kanban boards (Slate 0.41.0, Obsidian release K): a base view whose columns are the values of
// one property (groupBy, such as status) and whose cards are the notes. Dragging a card to another
// column changes that property in the note; to another swimlane, the swimlane's property too.
// Columns keep the order the view names (`columns:`), then the template's choices, then the values
// in use; a note without a value sits in "No <property>". Dragging uses SortableJS (MIT), which
// works with a mouse, a pen and a finger.
//
//   views:
//     - type: kanban
//       name: Jobs board
//       groupBy:
//         property: note.status
//       columns: [To do, Doing, Done]
//       swimlanes: note.assignee
//       order: [file.name, note.due, note.assignee]
//       cardOrder: [Jobs/Fix leaking tap.md, ...]   (0.42.2: where cards were dropped)

import Sortable from 'sortablejs';
import { NONE, boardColumns, keysOf, movedValue } from './base-kanban-model.js';
import { askName, noteCard, registerBaseView } from './base-view.js';

const el = (tag, className = '', text = '') => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
};

function drawKanban(body, ctx) {
  const { view, result } = ctx;
  const column = view.groupBy?.property;
  if (!column) {
    body.append(el('div', 'slate-card-message', 'Pick the property whose values are the columns: click this view’s tab, then “Columns by”.'));
    return;
  }
  const rows = result.groups.flatMap(g => g.rows);
  // A note in a list property shows in each of its columns once.
  const seen = new Set();
  const notes = rows.filter(s => (seen.has(s.file.path) ? false : seen.add(s.file.path)));
  const used = new Set();
  for (const s of notes) for (const k of keysOf(ctx, column, s)) used.add(k);
  const columns = boardColumns(view.columns, column.startsWith('note.') ? ctx.choices(column) : [], [...used].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })));
  if (used.has(NONE) || !columns.length) columns.push(NONE);
  const lanes = view.swimlanes ? [...new Set(notes.flatMap(s => keysOf(ctx, view.swimlanes, s)))].sort((a, b) => (a === NONE) - (b === NONE) || a.localeCompare(b, undefined, { numeric: true })) : [null];
  const label = key => (key === NONE ? `No ${ctx.label(column)}` : key);
  const canMove = ctx.editable && column.startsWith('note.');
  const board = el('div', 'slate-base-board');
  board.setAttribute('role', 'group');
  board.setAttribute('aria-label', `${view.name}: columns by ${ctx.label(column)}`);
  const sortables = [];
  const byPath = new Map(notes.map(s => [s.file.path, s]));
  // Cards sit where they were dropped (0.42.2): the view keeps their order as cardOrder.
  const manual = Array.isArray(view.raw?.cardOrder) ? view.raw.cardOrder.map(String) : [];
  const place = new Map(manual.map((p, i) => [p, i]));
  const placed = list => (place.size ? list.map((s, i) => [s, place.has(s.file.path) ? place.get(s.file.path) : manual.length + i]).sort((a, b) => a[1] - b[1]).map(([s]) => s) : list);

  for (const lane of lanes) {
    const laneBox = el('div', 'slate-base-lane');
    if (lane !== null) {
      laneBox.dataset.lane = lane;
      laneBox.append(el('div', 'slate-base-lane-title', lane === NONE ? `No ${ctx.label(view.swimlanes)}` : lane));
    }
    const columnsBox = el('div', 'slate-base-board-columns');
    for (const key of columns) {
      const col = el('section', 'slate-base-board-column');
      col.dataset.column = key;
      const inColumn = placed(notes.filter(s => keysOf(ctx, column, s).includes(key) && (lane === null || keysOf(ctx, view.swimlanes, s).includes(lane))));
      const head = el('header', 'slate-base-board-head');
      head.append(el('span', 'slate-base-board-name', label(key)), el('span', 'slate-base-board-count', String(inColumn.length)));
      col.append(head);
      const list = el('div', 'slate-base-board-cards');
      list.dataset.column = key;
      if (lane !== null) list.dataset.lane = lane;
      for (const s of inColumn) {
        const card = noteCard(ctx, s, result.columns, [column, ...(view.swimlanes ? [view.swimlanes] : [])]);
        card.classList.add('slate-base-board-card');
        card.dataset.from = key;
        list.append(card);
      }
      col.append(list);
      if (ctx.createNote && column.startsWith('note.')) {
        const add = button('+ New', 'slate-base-board-new', () => {
          const props = {};
          if (key !== NONE) props[column.slice(5)] = ctx.typed(column, key);
          if (lane !== null && lane !== NONE && view.swimlanes.startsWith('note.')) props[view.swimlanes.slice(5)] = ctx.typed(view.swimlanes, lane);
          askName(add, name => ctx.createNote(name, props));
        }, `A new note in ${label(key)}`);
        col.append(add);
      }
      columnsBox.append(col);
      if (canMove) {
        sortables.push(Sortable.create(list, {
          group: `slate-base-${view.name}`,
          animation: 150,
          draggable: '.slate-base-board-card',
          filter: 'input, select, .slate-base-editor',
          preventOnFilter: false,
          ghostClass: 'is-ghost',
          chosenClass: 'is-chosen',
          onEnd: event => {
            const card = event.item;
            const from = card.dataset.from;
            const to = event.to.dataset.column;
            const fromLane = event.from.dataset.lane;
            const toLane = event.to.dataset.lane;
            if (from === to && fromLane === toLane && event.oldIndex === event.newIndex) return;
            // The order the person sees now, kept first so the redraw shows it.
            const order = [...new Set([...board.querySelectorAll('.slate-base-board-card')].map(c => c.dataset.file).filter(Boolean))];
            const kept = [...order, ...manual.filter(p => !order.includes(p) && !byPath.has(p))].slice(0, 1000);
            if (view.raw) view.raw.cardOrder = kept;
            const scope = byPath.get(card.dataset.file);
            const moved = scope && (from !== to || fromLane !== toLane) ? moveCard(ctx, scope, column, from, to, view.swimlanes, fromLane, toLane) : Promise.resolve();
            void moved.then(() => { if (ctx.canSave) ctx.saveView(raw => { raw.cardOrder = kept; }); else ctx.redraw(); });
          },
        }));
      }
    }
    if (ctx.canSave && lane === lanes[0]) {
      // A new column: a value no note has yet, kept in the view's columns.
      const add = el('section', 'slate-base-board-column slate-base-board-add');
      const input = el('input', 'slate-base-input');
      input.placeholder = '+ Add column';
      input.setAttribute('aria-label', 'Add a column');
      input.addEventListener('keydown', event => {
        if (event.key !== 'Enter' || !input.value.trim()) return;
        event.preventDefault();
        const name = input.value.trim();
        ctx.saveView(raw => { raw.columns = [...columns.filter(c => c !== NONE), name]; });
      });
      add.append(input);
      columnsBox.append(add);
      // Columns can be put in another order by their heads; the order is kept in the view.
      sortables.push(Sortable.create(columnsBox, {
        animation: 150,
        draggable: '.slate-base-board-column:not(.slate-base-board-add)',
        handle: '.slate-base-board-head',
        onEnd: () => {
          const order = [...columnsBox.querySelectorAll(':scope > .slate-base-board-column[data-column]')].map(c => c.dataset.column).filter(c => c !== NONE);
          if (order.join('\n') !== columns.filter(c => c !== NONE).join('\n')) ctx.saveView(raw => { raw.columns = order; });
        },
      }));
    }
    laneBox.append(columnsBox);
    board.append(laneBox);
  }
  if (!notes.length) board.append(el('div', 'slate-card-message', 'No notes match.'));
  if (!canMove && ctx.editable === false) board.title = 'Cards can’t be moved here.';
  // Drag handlers go when the board leaves the page (the next draw makes new ones).
  body.slateSortables?.forEach(s => s.destroy());
  body.slateSortables = sortables;
  body.append(board);
}

async function moveCard(ctx, scope, column, from, to, laneId, fromLane, toLane) {
  const set = [];
  if (from !== to) set.push([column, movedValue(ctx.cell(column, scope).value, from, to)]);
  if (laneId && laneId.startsWith('note.') && fromLane !== toLane && toLane !== undefined) set.push([laneId, movedValue(ctx.cell(laneId, scope).value, fromLane, toLane)]);
  for (const [id, value] of set) {
    const typed = Array.isArray(value) || value === null ? value : ctx.typed(id, value);
    const ok = await ctx.setProperty(scope, id, typed);
    if (!ok) return;
  }
}

function button(text, className, onClick, title = '') {
  const b = el('button', className, text);
  b.type = 'button';
  if (title) { b.title = title; b.setAttribute('aria-label', title); }
  b.addEventListener('click', event => { event.preventDefault(); onClick(); });
  return b;
}

registerBaseView('kanban', { label: 'Kanban', draw: drawKanban });
