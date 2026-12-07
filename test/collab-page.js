// Mounts Slate for test/collab-check.mjs (a separate file: the page's policy refuses inline script).
window.ready = window.SlateMarkdownEditor.mount(document.getElementById('host'), {
  persist: false, persistSettings: false, workspaceMode: 'source', showReadyToast: false,
}).then(editor => {
  window.editor = editor;
  window.events = [];
  editor.host.addEventListener('slate:change', e => window.events.push(!!e.detail.remote));
});
