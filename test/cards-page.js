// The page script for test/cards-check.mjs: a pretend card host with a few jobs and sales.
(async () => {
  const jobs = [
    { file: 'jobs/fix-pump.md', values: { name: 'fix-pump', title: 'Fix pump', state: 'open', type: 'Repair', hours: '3', due: '2026-12-30' } },
    { file: 'jobs/paint.md', values: { name: 'paint', title: 'Paint', state: 'open', type: 'Repair', hours: '2' } },
    { file: 'jobs/service-boiler.md', values: { name: 'service-boiler', title: 'Service boiler', state: 'open', type: 'Service', hours: '1.5' } },
  ];
  window.queries = [];
  window.sent = [];
  window.host = {
    person: { name: 'pat', email: 'pat@example.com' },
    async query(q) {
      window.queries.push(q);
      if (q.sql && q.page) {
        // A sql grid: 60 visits, paged, searched, filtered and sorted as Metatrash would.
        const all = Array.from({ length: 60 }, (_, i) => ({ values: { day: `2026-10-${String(i % 30 + 1).padStart(2, '0')}`, people: String(i + 1), place: i % 3 ? 'North' : 'South' } }));
        if (q.page.values) {
          const vs = [...new Set(all.map(r => r.values[q.page.values]))].sort();
          return { kind: 'rows', count: vs.length, value: vs.length, measure: 'count', fields: ['value'], rows: vs.map(v => ({ values: { value: v } })) };
        }
        let rows = all.filter(r => (!q.page.search || (q.page.columns || []).some(c => r.values[c].toLowerCase().includes(q.page.search.toLowerCase())))
          && Object.entries(q.page.filters || {}).every(([c, v]) => r.values[c] === v));
        if (q.page.sort) rows = [...rows].sort((a, b) => (Number(a.values[q.page.sort]) - Number(b.values[q.page.sort])) * (q.page.desc ? -1 : 1));
        const page = rows.slice(q.page.offset || 0, (q.page.offset || 0) + q.page.size);
        return { kind: 'rows', count: page.length, value: page.length, measure: 'count', fields: ['day', 'people', 'place'], rows: page, total: rows.length };
      }
      if (q.sql) {
        if (/fail/i.test(q.sql)) throw new Error('SQL: no such table');
        const fields = ['type', 'hours'];
        return { kind: 'rows', count: 2, value: 2, measure: 'count', fields, rows: [{ values: { type: 'Repair', hours: '5' } }, { values: { type: 'Service', hours: '1.5' } }] };
      }
      if (q.source === 'sales.csv') {
        return { count: 3, value: 600, measure: 'sum amount', fields: ['month', 'amount'], groups: [{ group: '2026-09', count: 1, value: 100 }, { group: '2026-10', count: 1, value: 200 }, { group: '2026-11', count: 1, value: 300 }] };
      }
      let rows = jobs;
      if (q.where === 'due<today') rows = [];
      if (q.group) {
        const groups = {};
        rows.forEach(r => { groups[r.values[q.group]] = (groups[r.values[q.group]] || 0) + 1; });
        return { count: rows.length, value: rows.length, fields: ['name', 'file', 'title'], groups: Object.entries(groups).map(([group, value]) => ({ group, count: value, value })) };
      }
      return { count: rows.length, value: rows.length, fields: ['name', 'file', 'due', 'hours', 'state', 'title', 'type'], rows };
    },
    async read(path) {
      if (path === 'lunch.md') return { text: '**Nearly time to eat.**\n' };
      if (path === 'lock-up.md') return { text: '---\nform: lock-up\nsubmitTo: done/\n---\nLocked? {{yesno name=locked required}}\n' };
      throw new Error('not found');
    },
    async notices(paths) {
      return paths.map(path => ({ path, blob: `blob-${path.replace('.md', '')}`, kind: path === 'lunch.md' ? 'notice' : 'form', done: false }));
    },
    async acknowledge(path, blob) { window.acked = [path, blob]; return { done: true }; },
    async submit(path, answers) {
      window.sent.push([path, answers]);
      if (answers.locked === 'No') return { problems: [{ name: 'locked', message: 'Lock it first.' }] };
      return { status: 'complete' };
    },
    open(path) { window.opened = path; },
    async properties(source) {
      window.propertySources = [...(window.propertySources || []), source];
      return {
        declared: [{ name: 'state', type: 'choice', options: ['open', 'closed'] }, { name: 'hours', type: 'number' }, { name: 'title', type: 'text', readOnly: true }],
        used: [{ name: 'urgent', type: 'tick', count: 1 }, { name: 'type', type: 'text', count: 3 }],
      };
    },
    async setProperties(file, set, remove) {
      window.propertyWrites = [...(window.propertyWrites || []), [file, set]];
      if (window.writeDelay) await new Promise(resolve => setTimeout(resolve, window.writeDelay));
      const job = jobs.find(j => j.file === file);
      for (const [k, v] of Object.entries(set || {})) job.values[k] = String(v);
      for (const k of remove || []) delete job.values[k];
    },
  };
  window.editor = await window.SlateMarkdownEditor.mount(document.getElementById('host'), {
    persist: false, persistSettings: false, workspaceMode: 'preview', showReadyToast: false, cardHost: window.host,
  });
  window.ready = true;
})();
