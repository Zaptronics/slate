import * as edition from './edition.js';
import { createSourceEditor } from './source-editor.js';
import { colourCodeBlocks, languageForFile } from './code-languages.js';
import { markWordChanges, planChanges } from './changes.js';
import { watchPlayer } from './video-bridge.js';
import { installFollowing } from './follow.js';
import { QUERY_SHOWS, cardColumns, cardContext, conditionsHold, formatNumber, gridPage, gridValues, parseCard, sortRows, sqlCardResult } from './cards.js';
import { propertyRows, readProperties, setProperties, templateProperties, typedValue, inferPropertyType, PROPERTY_TYPES, hasTemplateBlock, setTemplateProperties, readingProperties } from './properties.js';
import { closesFence, fenceEnd, openFence, replaceCodeSpans, unindentFenced } from './fences.js';
import { slideAt, splitSlides } from './slides.js';
import { drawBase as drawBaseView, refreshBase, registerBaseView, baseViewTypes, repaintBases } from './base-view.js';
import { BaseDate, parseDate } from './base-expr.js';
import './base-kanban.js';
import { askedFields, checkAnswers, defaultAnswer, flowHidden, hiddenLines, isFormTemplate, localToday, parseForm, fillMarkdown, photoLimit, sectionHidden, showIfText, splitFrontMatter } from './forms.js';
import {
  CALLOUT_KINDS, INLINE_FORMATS, blockIdOf, commentAt, commentBlockEnd, footnoteDefinition, footnoteDefinitionEnd, footnoteKey,
  footnoteRefAt, forEachTextLine, headingKey, headingSlug, inlineFootnoteAt, isCalloutStart, mathsAt, mathsBlockEnd, mathsBlockTex,
  opensCommentBlock, opensMathsBlock, parseCallout, parseEmbed, parseWikiTarget, replaceLineFootnotes, scanFootnotes, standaloneEmbed,
  stripTextComments, tagAt,
} from './markdown-extras.js';

(() => {
  'use strict';

  // Where slate.js was loaded from, to find mermaid/ next to it.
  const SCRIPT_URL = document.currentScript?.src || '';

  const APP_VERSION = '0.43.0';
  /** The Copy button on code blocks (0.25.0, see copyCodeBlock). */
  const COPY_BUTTON = '<button type="button" class="slate-code-copy" title="Copy" aria-label="Copy to the clipboard" contenteditable="false">'
    + '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="9" y="9" width="11" height="11" rx="2"></rect><path d="M5 15V5a2 2 0 0 1 2-2h8"></path></svg>'
    + '<span class="slate-code-copied" aria-hidden="true">Copied</span></button>';
  const DB_NAME = 'slate-markdown-editor-db';
  const DB_VERSION = 1;
  const NODE_STORE = 'documents';
  const ATTACHMENT_STORE = 'attachments';
  const DOCUMENT_ID = 'document';
  const EDITOR_TEMPLATE = `<div id="app" class="editor-app" data-editor-mode="edit" data-read-only="false" data-document-complete="false">
    <section id="noteWorkspace" class="note-workspace">
      <div id="formatToolbar" class="format-toolbar" aria-label="Markdown editor controls">
        <div id="formatControls" class="format-controls" aria-label="Markdown formatting">
          <button type="button" data-format="bold" title="Bold (Ctrl+B)"><strong>B</strong></button>
          <button type="button" data-format="italic" title="Italic (Ctrl+I)"><em>I</em></button>
          <button type="button" data-format="strike" title="Strikethrough"><s>S</s></button>
          <button type="button" data-format="highlight" title="Highlight"><mark>H</mark></button>
          ${edition.toolbar}
          <span class="toolbar-separator"></span>
          <button type="button" data-format="heading" title="Heading">H</button>
          <button type="button" data-format="quote" title="Blockquote">❯</button>
          <button type="button" data-format="code" title="Inline code">&lt;/&gt;</button>
          <button type="button" data-format="codeblock" title="Code block">▣</button>
          <span class="toolbar-separator"></span>
          <button type="button" data-format="link" title="Link (Ctrl+K)">↗</button>
          <button type="button" data-format="wikilink" title="Wiki link">[[ ]]</button>
          <button type="button" data-format="task" title="Task">☑</button>
          <button type="button" data-format="video" title="Insert video Markdown template">▶</button>
          <button type="button" data-format="video-task" title="Insert locked video-task Markdown template">▶✓</button>
          <button id="attachButton" type="button" title="Attach image, video, or file">📎</button>
          <input id="attachInput" type="file" multiple hidden>
        </div>

        <button id="changesToggle" class="changes-toggle" type="button" aria-pressed="false" hidden
          title="Show what changed since another version">± Changes</button>
        <div id="viewSwitcher" class="view-switcher" role="group" aria-label="Editor mode">
          <button class="view-button active" data-workspace-mode="edit" type="button" title="Edit with Obsidian-style Live Preview" aria-label="Edit"><svg class="view-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4"></path></svg><span class="view-label">Edit</span></button>
          <button class="view-button" data-workspace-mode="source" type="button" title="Edit the complete raw Markdown source" aria-label="Source"><svg class="view-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M8 7l-5 5 5 5M16 7l5 5-5 5"></path></svg><span class="view-label">Source</span></button>
        </div>
      </div>

      <div id="workspaceBody" class="workspace-body">
        <div class="workspace-gutter" aria-label="Document navigation controls">
          <button id="outlineToggle" class="outline-toggle outline-control" type="button"
            aria-controls="documentOutline" aria-expanded="true"
            aria-label="Toggle document outline" title="Show or hide document outline">
            <svg class="outline-control-icon outline-menu-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path d="M4 6h16M4 12h16M4 18h16"></path>
            </svg>
            <svg class="outline-control-icon outline-complete-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path d="M4.5 12.5 9.5 17.5 19.5 6.5"></path>
            </svg>
          </button>
        </div>

        <aside id="documentOutline" class="document-outline" aria-label="Document navigation">
          <div class="outline-header">
            <div>
              <strong>Document navigation</strong>
              <span id="outlineSummary">No headings</span>
            </div>
            <button id="outlineClose" class="outline-close outline-control" type="button"
              aria-controls="documentOutline" aria-expanded="true"
              aria-label="Close document navigation" title="Close document navigation">
              <svg class="outline-control-icon outline-menu-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                <path d="M4 6h16M4 12h16M4 18h16"></path>
              </svg>
              <svg class="outline-control-icon outline-complete-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                <path d="M4.5 12.5 9.5 17.5 19.5 6.5"></path>
              </svg>
            </button>
          </div>
          <nav id="outlineNavigation" class="outline-navigation" aria-label="Headings"></nav>
        </aside>

        <div id="editorGrid" class="editor-grid live-view">
          <article id="previewPane" class="preview-pane view-only markdown-body" aria-label="Rendered Markdown document"></article>
          <div id="editorPane" class="editor-pane">
            <div id="compareBar" class="compare-bar" role="region" aria-label="Compare versions" hidden>
              <span class="compare-legend">
                <span class="compare-key compare-key-other"><span id="compareLabel">Other version</span></span>
                <span class="compare-key compare-key-this">This document</span>
              </span>
              <span id="compareSummary" class="compare-summary" aria-live="polite"></span>
              <span class="compare-actions">
                <button id="compareUseAll" class="compare-button" type="button">Use all of theirs</button>
                <button id="compareDone" class="compare-button compare-done" type="button">Done</button>
              </span>
            </div>
            <div id="markdownEditor" class="markdown-editor"></div>
          </div>
          <div id="changesPane" class="changes-pane" data-form="preview" hidden>
            <div class="compare-bar changes-bar" role="region" aria-label="Changes">
              <span class="compare-legend">
                <strong id="changesTitle" class="changes-title">Changes</strong>
                <span class="compare-key compare-key-other">Removed</span>
                <span class="compare-key compare-key-this">Added</span>
              </span>
              <span id="changesSummary" class="compare-summary" aria-live="polite"></span>
              <span class="compare-actions">
                <button id="changesPrevious" class="compare-button" type="button" title="Previous change" aria-label="Previous change">↑</button>
                <button id="changesNext" class="compare-button" type="button" title="Next change" aria-label="Next change">↓</button>
                <button id="changesClose" class="compare-button compare-done" type="button">Hide Changes</button>
              </span>
            </div>
            <article id="changesPreview" class="preview-pane view-only markdown-body changes-preview" aria-label="Changes in the rendered document"></article>
            <div id="changesSource" class="markdown-editor changes-source"></div>
          </div>
          <div id="fillPane" class="fill-pane" hidden>
            <div class="compare-bar fill-bar" role="region" aria-label="Filling in a form">
              <span class="compare-legend"><strong id="fillTitle" class="changes-title">Filling in</strong></span>
              <span id="fillStatus" class="compare-summary fill-status" aria-live="polite"></span>
              <span class="compare-actions">
                <button id="fillSubmit" class="compare-button compare-done" type="button">Send</button>
                <button id="fillClose" class="compare-button" type="button">Stop Filling In</button>
              </span>
            </div>
            <article id="fillForm" class="preview-pane view-only markdown-body fill-form" aria-label="Form to fill in"></article>
          </div>
          <div id="dropOverlay" class="drop-overlay" hidden>
            <div>
              <span class="drop-icon">⇩</span>
              <strong>Drop files to insert</strong>
              <small>Images and videos appear inline; other files become links.</small>
            </div>
          </div>
        </div>
      </div>

      <footer class="statusbar">
        <span id="saveStatus">Saved locally</span>
        <span id="documentStats">0 words · 0 characters</span>
      </footer>
    </section>

    <div id="toastRegion" class="toast-region" aria-live="polite" aria-atomic="true"></div>
  </div>`;
  const memorySettings = new Map();

  let mountHost = null;
  let mountRoot = null;
  let ownerDocument = document;
  let mountedApi = null;
  let initialisePromise = null;
  let resolveReady;
  let rejectReady;
  const readyPromise = new Promise((resolve, reject) => { resolveReady = resolve; rejectReady = reject; });
  let pendingAttachmentHandler = null;
  let currentMountOptions = {};

  const state = {
    db: null,
    nodes: [],
    selectedId: DOCUMENT_ID,
    view: 'live',
    editorMode: 'edit',
    readOnly: false,
    lastWritableWorkspaceMode: null,
    saveTimers: new Map(),
    previewTimer: null,
    outlineTimer: null,
    outlineOpen: true,
    completionState: Object.freeze({ hasCheckboxes: false, total: 0, checked: 0, complete: false }),
    completionCallbacks: new Set(),
    dragDepth: 0,
    attachmentUrls: new Map(),
    isSaving: false,
    liveRenderGeneration: 0,
    mediaPlayers: [],
    memoryStores: new Map([[NODE_STORE, new Map()], [ATTACHMENT_STORE, new Map()]]),
    usingMemoryStorage: false,
    persistDocument: true,
    persistSettings: true,
    attachmentHandler: null,
    attachmentBusy: false,
    interactiveTasks: false,
    // Plain text (Slate 0.24.1): Preview shows the text as it is, the editor has no Markdown.
    plainText: false,
    // A code file's name and language (0.26.0): it picks the colouring.
    codeFileName: '',
    codeLanguage: null,
    codeGeneration: 0,
    resolveUrl: null,
    // Outside content (0.37.1, Dave 2026-12-12): pictures, videos and players from another site
    // load only after a click. trustedOrigins (mount option) are the host's own sites; shownOutside
    // holds what was clicked this session, so drawing again keeps it.
    trustedOrigins: [],
    shownOutside: new Set(),
    diagramsUrl: '',
    languagesUrl: '',
    // Obsidian Markdown (0.33.0): where maths/ is, and the host that finds ![[embedded]] files.
    mathsUrl: '',
    wikiHost: null,
    slashHost: null,
    outlinePanel: true,
    compare: null,
    changes: null,
    changesEditor: null,
    changesGeneration: 0,
    changesToggle: null,
    fill: null,
    outline: { headings: [], completion: { hasCheckboxes: false, total: 0, checked: 0, unchecked: 0, complete: false } },
  };

  const el = {};

  const facade = {
    mount,
    get ready() { return readyPromise; },
    setAttachmentHandler(handler) {
      validateAttachmentHandler(handler);
      pendingAttachmentHandler = handler;
      if (mountedApi) mountedApi.setAttachmentHandler(handler);
    },
  };
  Object.defineProperty(facade, 'documentComplete', {
    enumerable: true,
    get() { return mountedApi?.documentComplete || false; },
  });
  // Note properties (0.36.0) for hosts: read and change a note's front matter as Slate does.
  facade.properties = Object.freeze({ read: readProperties, set: setProperties, rows: propertyRows, templateProperties, setTemplate: setTemplateProperties, isTemplate: hasTemplateBlock, typedValue, inferType: inferPropertyType, types: PROPERTY_TYPES });
  // Base views (0.41.0) for hosts: add a view type (calendar, timeline...) drawn by the host's own code.
  facade.bases = Object.freeze({ registerView: registerBaseView, viewTypes: baseViewTypes, repaint: repaintBases, BaseDate, parseDate });
  window.SlateMarkdownEditor = facade;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', autoMount, { once: true });
  } else {
    queueMicrotask(autoMount);
  }

  function autoMount() {
    if (initialisePromise) return;
    const target = document.querySelector('[data-slate-editor-autostart]');
    if (!target) return;
    const markdownNode = target.querySelector('script[type="text/markdown"]');
    const options = {};
    if (markdownNode) options.markdown = markdownNode.textContent || '';
    mount(target, options).catch(error => console.error(error));
  }

  function resolveMountTarget(target) {
    const resolved = typeof target === 'string' ? document.querySelector(target) : target;
    if (!(resolved instanceof Element)) {
      throw new TypeError('SlateMarkdownEditor.mount(target) requires an Element or matching selector.');
    }
    return resolved;
  }

  function validateAttachmentHandler(handler) {
    if (handler !== null && typeof handler !== 'function') {
      throw new TypeError('setAttachmentHandler requires a function or null.');
    }
  }

  async function mount(target, options = {}) {
    const resolved = resolveMountTarget(target);
    if (initialisePromise) {
      if (resolved !== mountHost) throw new Error(`Slate ${APP_VERSION} currently supports one mounted editor per page.`);
      return initialisePromise;
    }

    validateAttachmentHandler(options.attachmentHandler ?? pendingAttachmentHandler);
    mountHost = resolved;
    mountRoot = resolved;
    ownerDocument = resolved.ownerDocument || document;
    currentMountOptions = { ...options };

    state.persistDocument = options.persist !== false;
    state.persistSettings = options.persistSettings ?? state.persistDocument;
    state.attachmentHandler = options.attachmentHandler ?? pendingAttachmentHandler;
    state.interactiveTasks = Boolean(options.interactiveTasks);
    state.resolveUrl = typeof options.resolveUrl === 'function' ? options.resolveUrl : null;
    state.trustedOrigins = (Array.isArray(options.trustedOrigins) ? options.trustedOrigins : [])
      .map(origin => { try { return new URL(String(origin)).origin; } catch { return ''; } })
      .filter(Boolean);
    installOutsideClicks(ownerDocument);
    // Table headings and block buttons follow the view while their block scrolls past (0.38.0).
    installFollowing(resolved);
    state.outlinePanel = options.outlinePanel !== false;
    state.diagramsUrl = typeof options.diagramsUrl === 'string' ? options.diagramsUrl : '';
    state.chartsUrl = typeof options.chartsUrl === 'string' ? options.chartsUrl : '';
    state.languagesUrl = typeof options.languagesUrl === 'string' ? options.languagesUrl : '';
    state.mathsUrl = typeof options.mathsUrl === 'string' ? options.mathsUrl : '';
    if (options.cardHost) setCardHost(options.cardHost);
    if (options.wikiHost) setWikiHost(options.wikiHost);
    if (options.slashHost) setSlashHost(options.slashHost);

    const requestedMode = normaliseWorkspaceMode(
      options.workspaceMode ?? readSetting('slate.workspaceMode') ?? 'edit'
    );
    state.view = requestedMode === 'source'
      ? 'source'
      : normaliseStoredView(readSetting('slate.editorView'));
    state.editorMode = requestedMode === 'preview'
      ? 'view'
      : normaliseStoredEditorMode(readSetting('slate.editorMode'));
    if (requestedMode === 'edit') { state.view = 'live'; state.editorMode = 'edit'; }
    if (requestedMode === 'source') { state.view = 'source'; state.editorMode = 'edit'; }
    state.outlineOpen = options.outlineOpen === undefined
      ? normaliseStoredOutlineOpen(readSetting('slate.outlineOpen'))
      : Boolean(options.outlineOpen);

    mountHost.classList.add('slate-editor-host');
    mountHost.dataset.slateVersion = APP_VERSION;
    mountHost.innerHTML = EDITOR_TEMPLATE;

    initialisePromise = initialise(options).then(() => mountedApi);
    return initialisePromise;
  }

  async function initialise(options = {}) {
    cacheElements();
    bindEvents();
    applyStoredTheme(options.theme);
    watchDiagramTheme();
    watchPrint();

    try {
      state.db = await openDatabase();
      let documentRecord = null;

      if (state.persistDocument) {
        documentRecord = await getRecord(NODE_STORE, DOCUMENT_ID);
      }
      if (!documentRecord) documentRecord = createDefaultDocument();
      if (Object.prototype.hasOwnProperty.call(options, 'markdown')) {
        documentRecord.content = String(options.markdown ?? '');
      }
      documentRecord.content = ensureTrailingBlankLine(documentRecord.content || '');
      documentRecord.updatedAt = Date.now();
      if (state.persistDocument) await putRecord(NODE_STORE, documentRecord);

      state.nodes = [documentRecord];
      state.selectedId = DOCUMENT_ID;
      el.markdownEditor.replaceDocument(documentRecord.content);
      updateDocumentStats();
      applyOutlineVisibility(state.outlineOpen, { persist: false, notify: false });
      applyView(state.view, { render: false });
      await renderPreview();
      applyEditorMode(state.editorMode, { render: false });
      state.lastWritableWorkspaceMode = getWorkspaceMode() === 'source' ? 'source' : 'edit';
      exposePublicApi();
      if (options.readOnly) await applyReadOnly(true);
      if (!state.persistDocument) el.saveStatus.textContent = '';
      if (options.showReadyToast !== false) {
        const storageNote = state.persistDocument
          ? (state.usingMemoryStorage ? ' · session storage' : '')
          : ' · host controlled';
        showToast(`Slate Markdown Editor ${APP_VERSION} ready${storageNote}`);
      }
      dispatchEditorEvent('slate:ready', { api: mountedApi, version: APP_VERSION });
      resolveReady(mountedApi);
    } catch (error) {
      console.error(error);
      showFatalError(error);
      rejectReady(error);
      throw error;
    }
  }

  function cacheElements() {
    const ids = [
      'app', 'noteWorkspace', 'formatToolbar', 'formatControls', 'workspaceBody', 'documentOutline', 'outlineToggle',
      'outlineClose', 'outlineNavigation', 'outlineSummary', 'editorGrid', 'editorPane', 'markdownEditor',
      'previewPane', 'dropOverlay', 'saveStatus', 'documentStats', 'attachButton',
      'attachInput', 'toastRegion', 'compareBar', 'compareLabel', 'compareSummary', 'compareUseAll', 'compareDone',
      'viewSwitcher', 'changesToggle', 'changesPane', 'changesTitle', 'changesSummary', 'changesPrevious', 'changesNext', 'changesClose', 'changesPreview', 'changesSource',
      'fillPane', 'fillTitle', 'fillStatus', 'fillSubmit', 'fillClose', 'fillForm'
    ];
    ids.forEach(id => { el[id] = mountRoot.querySelector(`#${id}`); });
    el.viewButtons = [...mountRoot.querySelectorAll('.view-button')];
    el.markdownEditor = createSourceEditor(el.markdownEditor, {
      placeholder: 'Start writing Markdown…',
      ariaLabel: 'Markdown source editor',
      onInput: handleSourceInput,
      keymap: [
        { key: 'Mod-b', run: () => runSourceFormatting('bold') },
        { key: 'Mod-i', run: () => runSourceFormatting('italic') },
        { key: 'Mod-k', run: () => runSourceFormatting('link') },
        { key: 'Enter', run: continueMarkdownLine },
      ],
      livePreview: {
        detectBlocks: detectLiveBlocks,
        renderBlock: renderLiveWidget,
        destroyBlock: dom => destroyMediaPlayers(dom),
        renderInlineImage: renderInlineImageWidget,
        linkAttributes: liveLinkAttributes,
        renderMaths: element => drawMaths(element),
        renderEmbedInline: renderInlineEmbedWidget,
        revealAnchor: anchor => revealAnchor(anchor),
        onTag: tag => dispatchEditorEvent('slate:tag', { tag }),
      },
      // [[ suggestions (0.34.0): from the host's wikiHost.suggest, when it has one.
      getWikiSuggest: () => (typeof state.wikiHost?.suggest === 'function' ? (query, context) => state.wikiHost.suggest(query, context) : null),
      // Slash commands (0.35.0): Slate's own, the host's (setSlashHost), and Link to note / Embed
      // file only when [[ suggestions can answer.
      getSlashHost: () => ({
        commands: typeof state.slashHost?.commands === 'function' ? query => state.slashHost.commands(query) : undefined,
        suggest: state.wikiHost?.suggest,
      }),
      onSelection: () => scheduleStats(),
      domEventHandlers: {
        paste(event) {
          handlePaste(event);
          return event.defaultPrevented;
        },
        // Dropped files are attachments (handleDrop on the host), not text to insert.
        drop: event => hasFiles(event.dataTransfer),
        dragover: event => hasFiles(event.dataTransfer),
      },
    });
  }

  function runSourceFormatting(kind) {
    if (state.editorMode !== 'edit') return false;
    applyFormatting(kind);
    return true;
  }

  // Enter in Edit mode carries a list, task or quote on to the next line, as Edit always
  // has; on an item with nothing after its marker it ends the list instead.
  function continueMarkdownLine() {
    if (state.editorMode !== 'edit' || state.view !== 'live') return false;
    const editor = el.markdownEditor;
    const start = editor.selectionStart;
    if (start !== editor.selectionEnd) return false;
    const value = editor.value;
    const lineStart = value.lastIndexOf('\n', start - 1) + 1;
    const lineEndIndex = value.indexOf('\n', start);
    const line = value.slice(lineStart, lineEndIndex === -1 ? value.length : lineEndIndex);
    const before = value.slice(lineStart, start);
    const prefix = markdownContinuationPrefix(before);
    if (!prefix) return false;

    const marker = line.match(/^(\s*[-+*]\s+\[[ xX]\]\s+|\s*[-+*]\s+|\s*\d+\.\s+|\s*>\s?)/)?.[1] || '';
    if (marker && line.trim() === marker.trim()) {
      editor.setRangeText('', lineStart, lineStart + line.length, 'start');
    } else {
      editor.setRangeText(`\n${prefix}`, start, start, 'end');
    }
    handleSourceInput();
    return true;
  }

  // The user changed the Source text (or code here changed it and announces it).
  function handleSourceInput() {
    if (state.editorMode !== 'edit') return;
    const note = selectedNote();
    if (!note) return;

    const content = ensureTrailingBlankLine(el.markdownEditor.value);
    if (content !== el.markdownEditor.value) el.markdownEditor.value = content;

    note.content = content;
    note.updatedAt = Date.now();
    scheduleSave(note);
    schedulePreview();
    updateDocumentStats();
    dispatchDocumentChange();
  }

  function bindEvents() {
    el.previewPane.addEventListener('click', handlePreviewClick);
    el.previewPane.addEventListener('change', handlePreviewChange);

    el.formatToolbar.addEventListener('mousedown', event => {
      if (event.target.closest('button')) event.preventDefault();
    });
    el.formatToolbar.addEventListener('click', event => {
      if (state.editorMode !== 'edit') return;
      const button = event.target.closest('button[data-format]');
      if (button) applyFormatting(button.dataset.format);
    });

    el.attachButton.addEventListener('click', () => {
      if (state.editorMode === 'edit' && !state.attachmentBusy) el.attachInput.click();
    });
    el.attachInput.addEventListener('change', async event => {
      if (state.editorMode === 'edit') await insertFiles([...event.target.files], 'picker');
      event.target.value = '';
    });

    el.viewButtons.forEach(button => {
      button.addEventListener('click', () => applyWorkspaceMode(button.dataset.workspaceMode));
    });

    el.compareUseAll.addEventListener('click', useAllOfCompare);
    el.compareDone.addEventListener('click', () => finishCompare('done'));
    el.changesClose.addEventListener('click', () => hideChanges('done'));
    el.changesToggle.addEventListener('click', toggleChanges);
    el.changesPrevious.addEventListener('click', () => goToChange(-1));
    el.changesNext.addEventListener('click', () => goToChange(1));
    el.changesPreview.addEventListener('click', handlePreviewClick);
    el.fillForm.addEventListener('click', handlePhotoClick);
    el.fillForm.addEventListener('click', handlePreviewClick);
    el.fillForm.addEventListener('input', handleFillInput);
    el.fillForm.addEventListener('change', handleFillInput);
    el.fillSubmit.addEventListener('click', submitFill);
    el.fillClose.addEventListener('click', () => endFill('done'));
    el.outlineToggle.addEventListener('click', () => applyOutlineVisibility(!state.outlineOpen));
    el.outlineClose.addEventListener('click', () => applyOutlineVisibility(false));
    el.outlineNavigation.addEventListener('click', handleOutlineNavigationClick);

    mountRoot.addEventListener('keydown', handleGlobalKeydown);
    bindDiagramZoom(mountRoot);
    window.addEventListener('beforeunload', flushPendingSave);
    mountRoot.addEventListener('dragenter', handleDragEnter);
    mountRoot.addEventListener('dragover', handleDragOver);
    mountRoot.addEventListener('dragleave', handleDragLeave);
    mountRoot.addEventListener('drop', handleDrop);
  }

  function openDatabase() {
    return new Promise((resolve, reject) => {
      let request;
      try {
        request = indexedDB.open(DB_NAME, DB_VERSION);
      } catch (error) {
        state.usingMemoryStorage = true;
        resolve(null);
        return;
      }

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(NODE_STORE)) {
          db.createObjectStore(NODE_STORE, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(ATTACHMENT_STORE)) {
          db.createObjectStore(ATTACHMENT_STORE, { keyPath: 'id' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        console.warn('Persistent browser storage is unavailable; using memory storage for this session.', request.error);
        state.usingMemoryStorage = true;
        resolve(null);
      };
      request.onblocked = () => reject(new Error('The editor database is open in another tab and cannot be upgraded.'));
    });
  }


  function transaction(storeName, mode = 'readonly') {
    if (!state.db) throw new Error('Persistent storage is unavailable.');
    return state.db.transaction(storeName, mode).objectStore(storeName);
  }


  function getRecord(storeName, id) {
    if (state.usingMemoryStorage || !state.db) {
      return Promise.resolve(state.memoryStores.get(storeName)?.get(id) || null);
    }
    return new Promise((resolve, reject) => {
      const request = transaction(storeName).get(id);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error);
    });
  }

  function putRecord(storeName, record) {
    if (state.usingMemoryStorage || !state.db) {
      if (!state.memoryStores.has(storeName)) state.memoryStores.set(storeName, new Map());
      state.memoryStores.get(storeName).set(record.id, record);
      return Promise.resolve(record);
    }
    return new Promise((resolve, reject) => {
      const request = transaction(storeName, 'readwrite').put(record);
      request.onsuccess = () => resolve(record);
      request.onerror = () => reject(request.error);
    });
  }




  function uuid() {
    if (crypto && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
    return `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  function selectedNode() {
    return state.nodes[0] || null;
  }


  function selectedNote() {
    return selectedNode();
  }

  function createDefaultDocument() {
    const now = Date.now();
    return {
      id: DOCUMENT_ID,
      type: 'document',
      content: ensureTrailingBlankLine(`# Slate Markdown Editor

This is a **reusable Markdown editor** with Obsidian-style Live Preview.

## Editing

- Use **Edit** for Obsidian-style Live Preview.
- Use **Preview** to view the rendered document without editing.
- Use **Source** to edit the complete raw Markdown.
- Drag or paste images, videos, and files into the editor.

## Video task

Use \`- [>] !video[Required training](url)\` for a locked watch-completion task.
`),
      createdAt: now,
      updatedAt: now,
    };
  }


  function ensureTrailingBlankLine(markdown) {
    const text = String(markdown ?? '').replace(/\r\n?/g, '\n');
    if (!text || text.endsWith('\n')) return text;
    return `${text}\n`;
  }

  function ensureTrailingLiveBlankBlock() {
    if (!el.previewPane) return null;
    const blocks = [...el.previewPane.querySelectorAll(':scope > .live-block')];
    const last = blocks.at(-1);
    if (last && (last.dataset.source || '') === '') return last;
    const trailing = createLiveBlock('');
    el.previewPane.appendChild(trailing);
    return trailing;
  }

















  function scheduleSave(note) {
    if (!state.persistDocument) {
      state.isSaving = false;
      el.saveStatus.textContent = '';
      return;
    }

    state.isSaving = true;
    el.saveStatus.textContent = 'Saving…';

    const existing = state.saveTimers.get(note.id);
    if (existing) clearTimeout(existing.timer);

    const snapshot = { ...note };
    const timer = setTimeout(async () => {
      state.saveTimers.delete(note.id);
      try {
        await putRecord(NODE_STORE, snapshot);
        state.isSaving = state.saveTimers.size > 0;
        el.saveStatus.textContent = state.isSaving ? 'Saving…' : 'Saved locally';
      } catch (error) {
        state.isSaving = state.saveTimers.size > 0;
        el.saveStatus.textContent = 'Save failed';
        showToast(`Could not save: ${error.message}`, true);
      }
    }, 350);

    state.saveTimers.set(note.id, { timer, snapshot });
  }

  async function flushPendingSave() {
    if (!state.persistDocument || !state.db || state.saveTimers.size === 0) return;
    const pending = [...state.saveTimers.values()];
    state.saveTimers.clear();
    pending.forEach(item => clearTimeout(item.timer));

    try {
      await Promise.all(pending.map(item => putRecord(NODE_STORE, item.snapshot)));
      state.isSaving = false;
      el.saveStatus.textContent = 'Saved locally';
    } catch (error) {
      state.isSaving = false;
      el.saveStatus.textContent = 'Save failed';
      console.error(error);
    }
  }

  // Preview is drawn only while it shows; Edit and Source are the CodeMirror editor.
  function schedulePreview() {
    clearTimeout(state.previewTimer);
    if (state.editorMode !== 'view') return;
    state.previewTimer = setTimeout(renderPreview, 120);
  }

  async function renderPreview() {
    const note = selectedNote();
    if (!note) return;

    destroyMediaPlayers(el.previewPane);
    const generation = ++state.liveRenderGeneration;
    if (state.plainText) {
      // A code file previews in the editor, read only (0.26.0; see applyEditorMode).
      el.previewPane.replaceChildren();
      updateDocumentOutline();
      return;
    }
    const fragment = document.createDocumentFragment();

    const content = ensureTrailingBlankLine(note.content || '');
    // Footnotes (0.33.0) are numbered as the blocks are drawn, then listed at the end.
    const footnotes = footnoteNumbering(content);
    withFootnotes(footnotes, () => {
      splitMarkdownIntoLiveBlocks(content).forEach(source => {
        fragment.appendChild(createLiveBlock(source));
      });
    });

    el.previewPane.replaceChildren(fragment);
    showFrontMatterTitle(el.previewPane, content);
    hydrateObsidian(el.previewPane);
    hydrateDiagrams(el.previewPane);
    hydrateCode(el.previewPane);
    hydrateEmbeds(el.previewPane);
    hydrateCards(el.previewPane);
    ensureTrailingLiveBlankBlock();
    const notesSection = footnotesSection(footnotes);
    if (notesSection) {
      el.previewPane.appendChild(notesSection);
      hydrateObsidian(notesSection);
    }
    await hydrateAttachments();
    if (generation !== state.liveRenderGeneration) return;
    hydrateWikiLinks();
    await hydrateVideoPlayers();
    refreshLiveBlockLineIndexes();
    applyPreviewInteractivity();
    updateDocumentOutline();
  }



  /**
   * Draws `markdown` into `element` as Preview draws a note (0.39.0): the slides and a host's own
   * views, such as Slate Viewer's canvas cards. Pictures, diagrams, maths, code colours, embeds and
   * cards are hydrated in it. The element needs the editor's styles: put it inside an element with
   * the class `slate-editor-host` and give it the classes `preview-pane view-only`.
   */
  async function renderInto(element, markdown, options = {}) {
    if (!element) return false;
    destroyMediaPlayers(element);
    const text = String(markdown ?? '');
    const footnotes = footnoteNumbering(text);
    const blocks = document.createDocumentFragment();
    withFootnotes(footnotes, () => {
      splitMarkdownIntoLiveBlocks(text).forEach(source => blocks.appendChild(createLiveBlock(source)));
    });
    element.replaceChildren(blocks);
    element.querySelectorAll('.live-block').forEach(block => block.removeAttribute('contenteditable'));
    // A host showing a .base file (0.41.0) keeps changes to its views with saveBase(text).
    if (typeof options.saveBase === 'function') element.querySelectorAll('.slate-base').forEach(base => { base.slateSaveBase = options.saveBase; });
    showFrontMatterTitle(element, text, options);
    if (options.footnotes !== false) {
      const notes = footnotesSection(footnotes);
      if (notes) element.appendChild(notes);
    }
    hydrateObsidian(element);
    hydrateDiagrams(element);
    hydrateCode(element);
    hydrateEmbeds(element);
    hydrateCards(element);
    hydrateWikiLinks(element);
    await hydrateAttachments(element).catch(() => {});
    return true;
  }

  // ---- Slides (0.39.0, Obsidian release H) -------------------------------------------------------
  // present() shows the note as slides over the whole window: `---` with a blank line before it
  // starts a slide (slides.js). Each slide is drawn like Preview (pictures, diagrams, maths, code
  // colours, cards). → ↓ Space Page Down and a click on the right half go on; ← ↑ Page Up and the
  // left half go back; Home and End jump; F full screen; Escape ends. slate:present fires with
  // { open, slide, slides } as it opens, moves and ends.

  let slideShow = null;

  async function present(options = {}) {
    if (slideShow) return true;
    const note = selectedNote();
    if (!note || state.plainText) return false;
    const slides = splitSlides(note.content || '');
    if (!slides.length) return false;
    const line = Number.isInteger(options.slide) ? null : (Number.isInteger(options.line) ? options.line : getCursorOrTopLine());
    let index = Number.isInteger(options.slide) ? Math.max(0, Math.min(slides.length - 1, options.slide)) : slideAt(slides, line ?? 0);

    const overlay = document.createElement('div');
    // The editor's own class, so slides look like Preview (its colours and typography).
    overlay.className = 'slate-editor-host slate-slides';
    overlay.tabIndex = -1;
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-label', 'Slides');
    overlay.dataset.theme = mountHost?.dataset.theme || 'light';
    const stage = document.createElement('div');
    stage.className = 'slate-slides-stage';
    const sections = slides.map((slide, i) => {
      const section = document.createElement('section');
      section.className = 'slate-slide preview-pane view-only';
      section.dataset.slide = String(i);
      section.hidden = true;
      stage.appendChild(section);
      return section;
    });
    const bar = document.createElement('div');
    bar.className = 'slate-slides-bar';
    bar.innerHTML = `<button type="button" data-go="-1" aria-label="Previous slide" title="Previous (←)">‹</button>`
      + `<span class="slate-slides-count" aria-live="polite"></span>`
      + `<button type="button" data-go="1" aria-label="Next slide" title="Next (→)">›</button>`
      + `<button type="button" data-full aria-label="Full screen" title="Full screen (F)">⛶</button>`
      + `<button type="button" data-end aria-label="End the slides" title="End (Escape)">✕</button>`;
    overlay.append(stage, bar);
    (mountHost.ownerDocument?.body ?? document.body).appendChild(overlay);

    // Each slide is drawn like Preview; a slide's footnotes are listed at its foot.
    await Promise.all(sections.map((section, i) => renderInto(section, slides[i].source, { title: false })));

    const count = bar.querySelector('.slate-slides-count');
    const show = (next) => {
      index = Math.max(0, Math.min(slides.length - 1, next));
      sections.forEach((section, i) => { section.hidden = i !== index; });
      count.textContent = `${index + 1} / ${slides.length}`;
      sections[index].scrollTop = 0;
      fit(sections[index]);
      dispatchEditorEvent('slate:present', { open: true, slide: index, slides: slides.length });
    };
    // A slide taller than the screen is shrunk to fit, down to half size; past that it scrolls.
    const fit = (section) => {
      section.style.removeProperty('--slide-scale');
      const room = stage.clientHeight;
      const need = section.scrollHeight;
      if (room && need > room) section.style.setProperty('--slide-scale', String(Math.max(0.5, room / need)));
    };
    const end = () => {
      if (!slideShow) return;
      removeEventListener('keydown', onKey, true);
      removeEventListener('resize', onResize);
      if (document.fullscreenElement === overlay) void document.exitFullscreen?.().catch(() => {});
      destroyMediaPlayers(overlay);
      overlay.remove();
      const at = slides[index]?.line ?? 0;
      slideShow = null;
      dispatchEditorEvent('slate:present', { open: false, slide: index, slides: slides.length, line: at });
    };
    const onKey = (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const k = event.key;
      let handled = true;
      if (k === 'ArrowRight' || k === 'ArrowDown' || k === 'PageDown' || k === ' ' || k === 'Enter') show(index + 1);
      else if (k === 'ArrowLeft' || k === 'ArrowUp' || k === 'PageUp' || k === 'Backspace') show(index - 1);
      else if (k === 'Home') show(0);
      else if (k === 'End') show(slides.length - 1);
      else if (k === 'Escape') { if (document.fullscreenElement !== overlay) end(); else handled = false; }
      else if (k === 'f' || k === 'F') toggleFull();
      else handled = false;
      if (handled) { event.preventDefault(); event.stopPropagation(); }
    };
    const toggleFull = () => {
      if (document.fullscreenElement === overlay) void document.exitFullscreen?.().catch(() => {});
      else void overlay.requestFullscreen?.().catch(() => {});
    };
    const onResize = () => fit(sections[index]);
    overlay.addEventListener('click', (event) => {
      const target = event.target instanceof Element ? event.target : null;
      const button = target?.closest('button');
      if (button?.dataset.go) { show(index + Number(button.dataset.go)); return; }
      if (button?.hasAttribute('data-end')) { end(); return; }
      if (button?.hasAttribute('data-full')) { toggleFull(); return; }
      // Links, pictures that zoom, diagrams, players and cards keep their own clicks.
      if (target?.closest('a, button, input, select, textarea, video, iframe, .slate-diagram, .slate-card, summary')) return;
      const box = overlay.getBoundingClientRect();
      show(event.clientX < box.left + box.width / 3 ? index - 1 : index + 1);
    });
    addEventListener('keydown', onKey, true);
    addEventListener('resize', onResize);
    slideShow = { end, show: (i) => show(i), get index() { return index; }, count: slides.length };
    show(index);
    overlay.focus();
    return true;
  }

  /** The cursor's line in Edit and Source, else the top line shown in Preview. */
  function getCursorOrTopLine() {
    if (state.editorMode !== 'view') {
      const at = el.markdownEditor?.selectionStart;
      const text = el.markdownEditor?.value ?? '';
      if (Number.isInteger(at)) return text.slice(0, at).split('\n').length - 1;
    }
    return getTopLine() ?? 0;
  }

  function endPresent() {
    if (!slideShow) return false;
    slideShow.end();
    return true;
  }

  function splitMarkdownIntoLiveBlocks(markdown) {
    const lines = String(markdown).replace(/\r\n?/g, '\n').split('\n');
    const blocks = [];
    let index = 0;

    while (index < lines.length) {
      const line = lines[index];

      const fence = openFence(line);
      if (fence) {
        const code = [line];
        index += 1;
        while (index < lines.length) {
          code.push(lines[index]);
          const isClosingFence = closesFence(lines[index], fence);
          index += 1;
          if (isClosingFence) break;
        }
        blocks.push(code.join('\n'));
        continue;
      }

      // Front matter (--- … --- at the very start) is one block, hidden in Preview (see isFrontMatterBlock).
      if (index === 0 && line.trimEnd() === '---') {
        let end = 1;
        while (end < lines.length && lines[end].trimEnd() !== '---' && lines[end].trimEnd() !== '...') end += 1;
        if (end < lines.length) {
          blocks.push(lines.slice(0, end + 1).join('\n'));
          index = end + 1;
          continue;
        }
      }

      // Obsidian Markdown (0.33.0): a %% comment over several lines is one block, hidden like an
      // HTML comment; $$ maths over several lines is one block; a footnote definition (with the
      // lines that carry it on) is one block, hidden where it stands and listed at the end.
      if (opensCommentBlock(line)) {
        const end = commentBlockEnd(lines, index);
        blocks.push(lines.slice(index, end + 1).join('\n'));
        index = end + 1;
        continue;
      }
      if (opensMathsBlock(line)) {
        const end = mathsBlockEnd(lines, index);
        blocks.push(lines.slice(index, end + 1).join('\n'));
        index = end + 1;
        continue;
      }
      if (footnoteDefinition(line)) {
        const end = footnoteDefinitionEnd(lines, index);
        blocks.push(lines.slice(index, end + 1).join('\n'));
        index = end + 1;
        continue;
      }

      // An HTML comment over several lines is one block, hidden in Preview (see isCommentBlock).
      if (/^\s*<!--/.test(line) && !/^\s*<!--[\s\S]*?-->/.test(line)) {
        const comment = [line];
        index += 1;
        while (index < lines.length) {
          comment.push(lines[index]);
          const closes = lines[index].includes('-->');
          index += 1;
          if (closes) break;
        }
        blocks.push(comment.join('\n'));
        continue;
      }

      // Quote markers on empty lines keep paragraphs inside the same quote.
      // Keep the original source together so Preview renders one container and
      // later blocks still receive their correct source line indexes.
      if (/^\s*>/.test(line)) {
        const quote = [];
        while (index < lines.length && /^\s*>/.test(lines[index])) {
          quote.push(lines[index]);
          index += 1;
        }
        blocks.push(quote.join('\n'));
        continue;
      }

      if (isTableStart(lines, index)) {
        const table = [lines[index], lines[index + 1]];
        index += 2;
        while (index < lines.length && lines[index].trim() && lines[index].includes('|')) {
          table.push(lines[index]);
          index += 1;
        }
        blocks.push(table.join('\n'));
        continue;
      }

      blocks.push(line);
      index += 1;
    }

    return blocks.length ? blocks : [''];
  }

  function createLiveBlock(source = '') {
    const block = document.createElement('div');
    block.className = 'live-block';
    block.dataset.source = String(source);
    block.dataset.placeholder = 'Start writing Markdown…';
    block.contentEditable = 'false';
    block.spellcheck = true;
    renderLiveBlock(block);
    return block;
  }

  function renderLiveBlock(block) {
    if (!block) return;
    const source = block.dataset.source ?? '';
    block.className = 'live-block is-rendered';
    block.contentEditable = 'false';
    block.spellcheck = true;
    block.dataset.liveMode = 'source-map';
    block.replaceChildren();

    if (source === '') {
      block.classList.add('is-empty');
      block.innerHTML = '<br>';
      return;
    }

    if (isFrontMatterBlock(source)) {
      block.classList.add('is-front-matter');
      block.dataset.liveMode = 'front-matter';
      return;
    }

    if (isCommentBlock(source)) {
      block.classList.add('is-comment');
      block.dataset.liveMode = 'comment';
      return;
    }

    // A footnote definition (0.33.0) shows in the footnotes at the end, not where it stands.
    if (footnoteDefinition(source)) {
      block.classList.add('is-footnote-definition');
      block.dataset.liveMode = 'footnote';
      return;
    }

    // Even a one-line quote uses the block renderer: nested quotes and quoted
    // lists/headings must use the same structure as a multi-paragraph quote.
    if (/^\s*>/.test(source)) {
      block.dataset.liveMode = 'raw';
      block.innerHTML = renderMarkdown(source);
      return;
    }

    if (renderSourcePreservingBlock(block, source)) return;

    block.dataset.liveMode = 'raw';
    block.innerHTML = renderMarkdown(source);
  }

  // HTML comments (<!-- … -->) are notes for whoever edits the file, such as a template's
  // instructions: Preview hides them, as GitHub and Obsidian do; Edit and Source show them.
  function isCommentBlock(source) {
    if (/^\s*%%/.test(source)) return !stripComments(stripTextComments(source)).trim();
    return /^\s*<!--/.test(source) && !stripTextComments(stripComments(source)).trim();
  }

  // Front matter holds settings for tools (a form's title, a policy's version), not reading:
  // Preview hides it like a comment. Only the splitter makes a block of several lines that
  // starts with ---, and only at the top of the document.
  function isFrontMatterBlock(source) {
    return /^---[ \t]*\n[\s\S]*\n(?:---|\.\.\.)[ \t]*$/.test(source);
  }

  /**
   * The heading front matter gives a document (0.28.0): its title, else its subject, when the
   * document has no top-level (# ) heading of its own; '' otherwise. Display only: nothing is
   * written into the file.
   */
  function frontMatterHeading(markdown) {
    const { keys, body } = splitFrontMatter(markdown);
    if (!keys) return '';
    const title = String(keys.title ?? '').trim() || String(keys.subject ?? '').trim();
    if (!title) return '';
    let fence = null;
    for (const line of body) {
      if (fence) {
        if (closesFence(line, fence)) fence = null;
        continue;
      }
      fence = openFence(line);
      if (!fence && /^#[ \t]+\S/.test(line)) return '';
    }
    return title;
  }

  /** Preview: the front matter's title as the page's heading (see frontMatterHeading). */
  function showFrontMatterTitle(pane, markdown, options = {}) {
    const block = pane.querySelector(':scope > .live-block.is-front-matter');
    if (!block) return;
    const title = options.title === false ? '' : frontMatterHeading(markdown);
    // Preview's read-only properties (0.39.0): a note that is mostly properties (a filed form)
    // looked blank to anyone reading it. `show-properties: open | collapsed | hidden` per note.
    const reading = options.properties === false ? { mode: 'hidden', rows: [] }
      : readingProperties(markdown, title ? ['title', 'subject'] : []);
    const panel = reading.mode !== 'hidden' && reading.rows.length ? readingPropertiesPanel(reading) : '';
    if (!title && !panel) return;
    block.classList.add('has-title');
    if (panel) block.classList.add('has-properties');
    block.innerHTML = (title ? `<h1 class="front-matter-title">${escapeHtml(title)}</h1>` : '') + panel;
  }

  function readingPropertiesPanel({ mode, rows }) {
    const items = rows.map(r => `<div class="slate-property"><dt class="slate-property-name">${escapeHtml(r.name)}</dt>`
      + `<dd class="slate-property-value">${r.value ? escapeHtml(r.value) : '<span class="slate-property-empty">—</span>'}</dd></div>`).join('');
    return `<details class="slate-properties is-reading"${mode === 'collapsed' ? '' : ' open'}>`
      + `<summary class="slate-properties-head"><span class="slate-properties-title">Properties</span>`
      + `<span class="slate-properties-count">${rows.length}</span></summary>`
      + `<dl class="slate-properties-list">${items}</dl></details>`;
  }

  /** The text without its HTML comments (an unclosed one runs to the end). */
  function stripComments(text) {
    return String(text).replace(/<!--[\s\S]*?(?:-->|$)/g, '');
  }

  function renderSourcePreservingBlock(block, source) {
    if (source.includes('\n')) return false;

    // A block ID at the end of the line (0.33.0) names the block for [[note#^id]] links: kept as
    // a hidden marker, so the text maps to its source as before.
    const blockId = blockIdOf(source);
    if (blockId && blockId.start > 0 && source.slice(0, blockId.start).trim()) {
      block.dataset.blockId = blockId.id;
      const rendered = renderSourcePreservingBlock(block, source.slice(0, blockId.start));
      const target = block.querySelector('.live-line-content') || block.lastElementChild;
      target?.appendChild(createMarkdownMarker(source.slice(blockId.start)));
      return rendered;
    }
    if (blockId) {
      // Only the ID: it names the block above it (a list, quote or table), and shows nothing.
      block.classList.add('is-block-id');
      block.dataset.blockId = blockId.id;
      block.appendChild(createMarkdownMarker(source));
      return true;
    }

    // ![[name]] on a line of its own (0.33.0): a picture, video, sound, PDF or note, shown here.
    const embed = standaloneEmbed(source);
    if (embed) {
      block.classList.add('is-wiki-embed');
      block.dataset.liveMode = 'raw';
      block.innerHTML = wikiEmbedHtml(embed);
      return true;
    }

    const video = parseStandaloneVideo(source);
    if (video) {
      renderLiveVideoBlock(block, source, video);
      return true;
    }

    const image = parseStandaloneImage(source);
    if (image) {
      renderLiveImageBlock(block, source, image);
      return true;
    }

    const heading = source.match(/^(#{1,6})(\s+)(.*)$/);
    if (heading) {
      const level = heading[1].length;
      const headingElement = document.createElement(`h${level}`);
      headingElement.className = 'live-heading md-element md-block-element';
      setMarkdownRange(headingElement, 'heading', 0, source.length, heading[1].length + heading[2].length, source.length);
      headingElement.appendChild(createMarkdownMarker(heading[1] + heading[2]));
      appendInlineSource(headingElement, heading[3], heading[1].length + heading[2].length);
      block.appendChild(headingElement);
      return true;
    }

    const task = source.match(/^(\s*[-+*]\s+)\[([ xX])\](\s+)(.*)$/);
    if (task) {
      const prefix = `${task[1]}[${task[2]}]${task[3]}`;
      const row = document.createElement('div');
      row.className = 'live-task-line md-element md-block-element';
      setMarkdownRange(row, 'task', 0, source.length, prefix.length, source.length);

      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.className = 'task-checkbox';
      checkbox.checked = task[2].toLowerCase() === 'x';
      checkbox.contentEditable = 'false';
      checkbox.dataset.sourceIgnore = 'true';
      row.appendChild(checkbox);
      row.appendChild(createMarkdownMarker(prefix));

      const content = document.createElement('span');
      content.className = 'live-line-content';
      appendInlineSource(content, task[4], prefix.length);
      row.appendChild(content);
      block.appendChild(row);
      return true;
    }

    const list = source.match(/^(\s*)((?:[-+*])|(?:\d+\.))(\s+)(.*)$/);
    if (list) {
      const prefix = `${list[1]}${list[2]}${list[3]}`;
      const row = document.createElement('div');
      row.className = `live-list-line ${/\d+\./.test(list[2]) ? 'ordered' : 'unordered'} md-element md-block-element`;
      row.dataset.renderedMarker = /\d+\./.test(list[2]) ? list[2] : '•';
      setMarkdownRange(row, 'list', 0, source.length, prefix.length, source.length);
      row.appendChild(createMarkdownMarker(prefix));

      const content = document.createElement('span');
      content.className = 'live-line-content';
      appendInlineSource(content, list[4], prefix.length);
      row.appendChild(content);
      block.appendChild(row);
      return true;
    }

    if (/^\s*((\*\s*){3,}|(-\s*){3,}|(_\s*){3,})\s*$/.test(source)) {
      block.dataset.liveMode = 'raw';
      block.innerHTML = '<hr>';
      return true;
    }

    const paragraph = document.createElement('p');
    paragraph.className = 'live-paragraph';
    appendInlineSource(paragraph, source, 0);
    block.appendChild(paragraph);
    return true;
  }

  function setMarkdownRange(element, kind, start, end, contentStart, contentEnd) {
    element.classList.add('md-element');
    element.dataset.mdElement = kind;
    element.dataset.mdStart = String(start);
    element.dataset.mdEnd = String(end);
    element.dataset.mdContentStart = String(contentStart);
    element.dataset.mdContentEnd = String(contentEnd);
  }

  function createMarkdownMarker(text) {
    const marker = document.createElement('span');
    marker.className = 'md-marker';
    marker.textContent = text;
    marker.setAttribute('aria-hidden', 'true');
    return marker;
  }

  function createEditableTextNode(text) {
    // Rendered text keeps a trailing space visible as NBSP.
    return document.createTextNode(String(text).replace(/ +$/g, spaces => '\u00a0'.repeat(spaces.length)));
  }

  function appendInlineSource(parent, source, baseOffset = 0) {
    let cursor = 0;
    while (cursor < source.length) {
      const token = readInlineToken(source, cursor, baseOffset);
      if (token) {
        parent.appendChild(token.node);
        cursor = token.end;
        continue;
      }

      let next = cursor + 1;
      while (next < source.length && !isInlineTokenStart(source, next)) next += 1;
      parent.appendChild(createEditableTextNode(source.slice(cursor, next)));
      cursor = next;
    }

    if (parent.lastElementChild?.classList.contains('md-inline-element') && parent.lastChild === parent.lastElementChild) {
      parent.appendChild(document.createTextNode('\u200B'));
    }
  }

  let insideLink = 0;

  function isInlineTokenStart(source, index) {
    const char = source[index];
    return (char === '<' && source.startsWith('<!--', index)) || (char === '<' && /^<\/?[a-z]+\s*\/?>/i.test(source.slice(index, index + 64))) || char === '`' || char === '*' || char === '_' || char === '~' || char === '[' || char === '!'
      || (char === '<' && /^<(?:https?|mailto):[^\s<>]+>/i.test(source.slice(index, index + 2048)))
      // Obsidian Markdown (0.33.0): ==highlights==, %%comments%%, $maths$, ^[footnotes], #tags.
      || char === '=' || char === '%' || char === '$' || char === '^' || char === '#'
      || bareUrlAt(source, index) !== null;
  }

  /** A bare web address starting at `index` (after a space, a bracket or emphasis), less trailing punctuation. */
  function bareUrlAt(source, index) {
    const char = source[index];
    if (insideLink || (char !== 'h' && char !== 'H' && char !== 'w' && char !== 'W')) return null;
    if (index > 0 && !/[\s(*_~]/.test(source[index - 1])) return null;
    const match = source.slice(index, index + 2048).match(/^(?:https?:\/\/|www\.)[^\s<>]+/i);
    if (!match) return null;
    const [url] = splitBareUrl(match[0]);
    return /^(?:https?:\/\/|www\.)[^/?#]/i.test(url) && !/^www\.$/i.test(url) ? url : null;
  }

  function createLinkElement(safe) {
    const wrapper = document.createElement('a');
    wrapper.className = 'md-inline-element';
    wrapper.href = displayUrl(safe, 'link');
    wrapper.dataset.mdUrl = safe;
    if (isWebUrl(safe)) wrapper.classList.add('external-link');
    wrapper.target = '_blank';
    wrapper.rel = 'noopener noreferrer';
    return wrapper;
  }

  function readInlineToken(source, index, baseOffset) {
    const rest = source.slice(index);

    // A comment inside a line is kept as a marker: hidden in Preview, like a whole-line one.
    if (rest.startsWith('<!--')) {
      const close = source.indexOf('-->', index + 4);
      const end = close === -1 ? source.length : close + 3;
      return { node: createMarkdownMarker(source.slice(index, end)), end };
    }

    // ---- Obsidian Markdown (0.33.0, see markdown-extras.js) ----
    // %%comment%%: hidden in Preview, like an HTML comment.
    const comment = commentAt(source, index);
    if (comment) return { node: createMarkdownMarker(source.slice(index, comment.end)), end: comment.end };

    // $maths$ and $$maths$$, drawn by KaTeX once it loads.
    const maths = mathsAt(source, index);
    if (maths) {
      const wrapper = document.createElement('span');
      wrapper.className = 'md-inline-element';
      const delimiter = maths.display ? '$$' : '$';
      setMarkdownRange(wrapper, 'maths', baseOffset + index, baseOffset + maths.end, baseOffset + index + delimiter.length, baseOffset + maths.end - delimiter.length);
      wrapper.appendChild(createMarkdownMarker(source.slice(index, maths.end)));
      wrapper.appendChild(createMathsElement(maths.tex, maths.display));
      return { node: wrapper, end: maths.end };
    }

    // Footnotes: [^label] (a reference to a definition) and ^[text] (the note itself).
    const footnoteRef = footnoteRefAt(source, index);
    const inlineNote = footnoteRef ? null : inlineFootnoteAt(source, index);
    if (footnoteRef || inlineNote) {
      const end = (footnoteRef || inlineNote).end;
      const number = footnoteRef ? footnoteNumber(footnoteRef.label) : footnoteInline(inlineNote.text);
      if (number) {
        const wrapper = document.createElement('span');
        wrapper.className = 'md-inline-element';
        setMarkdownRange(wrapper, 'footnote', baseOffset + index, baseOffset + end, baseOffset + index, baseOffset + end);
        wrapper.appendChild(createMarkdownMarker(source.slice(index, end)));
        const holder = document.createElement('span');
        holder.innerHTML = footnoteRefHtml(number);
        wrapper.appendChild(holder.firstChild);
        return { node: wrapper, end };
      }
    }

    // ![[name]] in a line of text: a picture where it stands; anything else, a link to it.
    if (rest.startsWith('![[')) {
      const close = source.indexOf(']]', index + 3);
      if (close !== -1 && !source.slice(index + 3, close).includes('\n')) {
        const embed = parseEmbed(source.slice(index + 3, close));
        const wrapper = document.createElement('span');
        wrapper.className = 'md-inline-element';
        setMarkdownRange(wrapper, 'embed', baseOffset + index, baseOffset + close + 2, baseOffset + index + 3, baseOffset + close);
        wrapper.appendChild(createMarkdownMarker(source.slice(index, close + 2)));
        const holder = document.createElement('span');
        holder.innerHTML = embed.kind === 'image' ? wikiEmbedHtml(embed, { inline: true }) : wikiLinkHtml(embed, escapeHtml(embed.display));
        wrapper.append(...holder.childNodes);
        return { node: wrapper, end: close + 2 };
      }
    }

    // #tag: a host may search for it (slate:tag).
    const tag = insideLink ? null : tagAt(source, index);
    if (tag) {
      const wrapper = document.createElement('a');
      wrapper.href = '#';
      wrapper.className = 'slate-tag md-inline-element';
      wrapper.dataset.tag = tag.tag;
      setMarkdownRange(wrapper, 'tag', baseOffset + index, baseOffset + tag.end, baseOffset + index, baseOffset + tag.end);
      wrapper.appendChild(createEditableTextNode(source.slice(index, tag.end)));
      return { node: wrapper, end: tag.end };
    }

    // A few plain HTML tags (see INLINE_HTML_TAGS): <br>, or a tag with its closing tag later in the line.
    const html = rest.match(/^<(\/?)([a-z]+)\s*(\/?)>/i);
    if (html && !html[1]) {
      const tag = html[2].toLowerCase();
      if (tag === 'br' || tag === 'wbr') {
        const wrapper = document.createElement('span');
        wrapper.className = 'md-inline-element';
        setMarkdownRange(wrapper, 'html', baseOffset + index, baseOffset + index + html[0].length, baseOffset + index, baseOffset + index);
        wrapper.appendChild(createMarkdownMarker(html[0]));
        wrapper.appendChild(document.createElement(tag));
        return { node: wrapper, end: index + html[0].length };
      }
      const closing = !html[3] && INLINE_HTML_TAGS.has(tag)
        ? new RegExp(`</${tag}\\s*>`, 'i').exec(source.slice(index + html[0].length))
        : null;
      if (closing) {
        const contentStart = index + html[0].length;
        const contentEnd = contentStart + closing.index;
        const wrapper = document.createElement(tag);
        wrapper.className = 'md-inline-element';
        setMarkdownRange(wrapper, 'html', baseOffset + index, baseOffset + contentEnd + closing[0].length, baseOffset + contentStart, baseOffset + contentEnd);
        wrapper.appendChild(createMarkdownMarker(html[0]));
        appendInlineSource(wrapper, source.slice(contentStart, contentEnd), baseOffset + contentStart);
        wrapper.appendChild(createMarkdownMarker(closing[0]));
        return { node: wrapper, end: contentEnd + closing[0].length };
      }
    }

    const image = rest.match(/^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/);
    if (image) {
      const full = image[0];
      const wrapper = document.createElement('span');
      wrapper.className = 'md-inline-element live-inline-image';
      const contentStart = baseOffset + index + 2;
      const contentEnd = contentStart + image[1].length;
      setMarkdownRange(wrapper, 'image', baseOffset + index, baseOffset + index + full.length, contentStart, contentEnd);
      wrapper.appendChild(createMarkdownMarker(full));
      const imageElement = createRenderedImage(image[1], image[2], image[3] || '');
      imageElement.contentEditable = 'false';
      imageElement.dataset.sourceIgnore = 'true';
      wrapper.appendChild(imageElement);
      return { node: wrapper, end: index + full.length };
    }

    if (rest.startsWith('[[')) {
      const close = source.indexOf(']]', index + 2);
      if (close !== -1) {
        const inner = source.slice(index + 2, close);
        const pipe = inner.indexOf('|');
        // [[note#heading]], [[#heading]] in this note and [[note#^id]] (0.33.0): the note opens at
        // the anchor (data-anchor; see revealAnchor), shown as "note › heading" without an alias.
        const link = parseWikiTarget(inner);
        const wrapper = document.createElement('a');
        wrapper.href = '#';
        if (link.name) {
          wrapper.className = 'wiki-link md-inline-element';
          wrapper.dataset.noteName = link.name;
        } else {
          wrapper.className = 'slate-anchor-link md-inline-element';
          wrapper.title = `[[${link.target}]]`;
        }
        if (link.anchor) wrapper.dataset.anchor = link.anchor;
        const shown = pipe !== -1 && link.alias.trim() ? inner.slice(pipe + 1) : link.anchor ? link.display : inner;
        setMarkdownRange(wrapper, 'wikilink', baseOffset + index, baseOffset + close + 2, baseOffset + index + 2, baseOffset + close);
        wrapper.appendChild(createMarkdownMarker(shown === inner ? '[[' : `[[${inner.slice(0, pipe === -1 ? inner.length : pipe + 1)}`));
        wrapper.appendChild(createEditableTextNode(shown));
        wrapper.appendChild(createMarkdownMarker(']]'));
        return { node: wrapper, end: close + 2 };
      }
    }

    if (rest.startsWith('[')) {
      const match = rest.match(/^\[([^\]]+)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/);
      if (match) {
        const full = match[0];
        const wrapper = document.createElement('a');
        const url = match[2];
        wrapper.className = 'md-inline-element';
        if (isAttachmentUrl(url)) {
          wrapper.classList.add('attachment-link');
          wrapper.dataset.attachmentId = attachmentIdFromUrl(url);
          wrapper.href = '#';
        } else {
          const safe = safeUrl(url, false);
          wrapper.href = safe ? displayUrl(safe, 'link') : '#';
          if (safe) wrapper.dataset.mdUrl = safe;
          if (isWebUrl(safe)) wrapper.classList.add('external-link');
          wrapper.target = '_blank';
          wrapper.rel = 'noopener noreferrer';
        }
        if (match[3]) wrapper.title = match[3];
        setMarkdownRange(wrapper, 'link', baseOffset + index, baseOffset + index + full.length, baseOffset + index + 1, baseOffset + index + 1 + match[1].length);
        wrapper.appendChild(createMarkdownMarker('['));
        // A web address in a link's text is just text (no link inside a link).
        insideLink += 1;
        try { appendInlineSource(wrapper, match[1], baseOffset + index + 1); } finally { insideLink -= 1; }
        wrapper.appendChild(createMarkdownMarker(full.slice(match[1].length + 1)));
        return { node: wrapper, end: index + full.length };
      }
    }

    // Autolinks: <https://…> and bare web addresses, as on GitHub.
    const angle = insideLink ? null : rest.match(/^<((?:https?|mailto):[^\s<>]+)>/i);
    const bare = angle ? null : bareUrlAt(source, index);
    if (angle || bare) {
      const text = angle ? angle[1] : bare;
      const full = angle ? angle[0] : bare;
      const safe = safeUrl(/^www\./i.test(text) ? `http://${text}` : text, false);
      if (safe) {
        const wrapper = createLinkElement(safe);
        const contentStart = baseOffset + index + (angle ? 1 : 0);
        setMarkdownRange(wrapper, 'link', baseOffset + index, baseOffset + index + full.length, contentStart, contentStart + text.length);
        if (angle) wrapper.appendChild(createMarkdownMarker('<'));
        wrapper.appendChild(createEditableTextNode(text));
        if (angle) wrapper.appendChild(createMarkdownMarker('>'));
        return { node: wrapper, end: index + full.length };
      }
    }

    if (rest.startsWith('`')) {
      // A code span opens with a run of backticks and closes at the next run as long (0.25.0),
      // so ```` ```card ```` shows ```card. One space inside each end is padding.
      let run = 1;
      while (rest[run] === '`') run += 1;
      let close = -1;
      for (let at = source.indexOf('`', index + run); at !== -1; ) {
        let length = 1;
        while (source[at + length] === '`') length += 1;
        if (length === run) { close = at; break; }
        at = source.indexOf('`', at + length);
      }
      if (close === -1) return { node: createEditableTextNode(rest.slice(0, run)), end: index + run };
      const inner = source.slice(index + run, close);
      const pad = inner.length > 2 && inner.startsWith(' ') && inner.endsWith(' ') && inner.trim() ? 1 : 0;
      const wrapper = document.createElement('code');
      wrapper.className = 'md-inline-element';
      setMarkdownRange(wrapper, 'code', baseOffset + index, baseOffset + close + run, baseOffset + index + run + pad, baseOffset + close - pad);
      wrapper.appendChild(createMarkdownMarker('`'.repeat(run) + ' '.repeat(pad)));
      wrapper.appendChild(createEditableTextNode(inner.slice(pad, inner.length - pad)));
      wrapper.appendChild(createMarkdownMarker(' '.repeat(pad) + '`'.repeat(run)));
      return { node: wrapper, end: close + run };
    }

    // A long run (a form's ______ blank, a **** divider) is text, not empty emphasis.
    const runChar = rest[0];
    if (runChar === '_' || runChar === '*' || runChar === '~' || runChar === '=') {
      let run = 1;
      while (rest[run] === runChar) run += 1;
      if (run >= (runChar === '*' ? 4 : 3)) return { node: createEditableTextNode(rest.slice(0, run)), end: index + run };
    }
    const emphasised = text => text.trim() !== '' && !/^\s|\s$/.test(text);

    for (const [delimiter, tagName, kind] of [['**', 'strong', 'bold'], ['__', 'strong', 'bold'], ...INLINE_FORMATS, ...edition.inlineFormats]) {
      if (!rest.startsWith(delimiter)) continue;
      // ==x== and ~~x~~ (0.33.0) are not part of a longer run such as === or ~~~.
      if ((delimiter === '==' || delimiter === '~~') && (rest[2] === delimiter[0] || source[index - 1] === delimiter[0])) continue;
      const close = source.indexOf(delimiter, index + delimiter.length);
      if (close === -1 || !emphasised(source.slice(index + delimiter.length, close))) continue;
      const wrapper = document.createElement(tagName);
      wrapper.className = 'md-inline-element';
      setMarkdownRange(wrapper, kind, baseOffset + index, baseOffset + close + delimiter.length, baseOffset + index + delimiter.length, baseOffset + close);
      wrapper.appendChild(createMarkdownMarker(delimiter));
      appendInlineSource(wrapper, source.slice(index + delimiter.length, close), baseOffset + index + delimiter.length);
      wrapper.appendChild(createMarkdownMarker(delimiter));
      return { node: wrapper, end: close + delimiter.length };
    }

    for (const [delimiter, tagName, kind] of [['*', 'em', 'italic'], ['_', 'em', 'italic']]) {
      if (!rest.startsWith(delimiter) || rest.startsWith(delimiter + delimiter)) continue;
      const close = source.indexOf(delimiter, index + 1);
      if (close === -1 || !emphasised(source.slice(index + 1, close))) continue;
      const wrapper = document.createElement(tagName);
      wrapper.className = 'md-inline-element';
      setMarkdownRange(wrapper, kind, baseOffset + index, baseOffset + close + 1, baseOffset + index + 1, baseOffset + close);
      wrapper.appendChild(createMarkdownMarker(delimiter));
      appendInlineSource(wrapper, source.slice(index + 1, close), baseOffset + index + 1);
      wrapper.appendChild(createMarkdownMarker(delimiter));
      return { node: wrapper, end: close + 1 };
    }

    return null;
  }

  function parseStandaloneVideo(source) {
    const taskMatch = String(source).match(/^(\s*[-+*]\s+)\[([>xX])\](\s+)(!video\[[^\]]*\]\([^\n]+\))\s*$/);
    const videoSource = taskMatch ? taskMatch[4] : String(source).trim();
    const match = videoSource.match(/^!video\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)$/i);
    if (!match) return null;

    return {
      label: match[1] || 'Video',
      target: match[2],
      title: match[3] || '',
      task: taskMatch ? {
        prefix: taskMatch[1],
        marker: taskMatch[2].toLowerCase(),
        spacing: taskMatch[3],
      } : null,
    };
  }


  function videoTargetInfo(target) {
    const raw = String(target || '').trim();
    if (isAttachmentUrl(raw)) {
      return { provider: 'html5', attachmentId: attachmentIdFromUrl(raw), src: '' };
    }

    const remote = safeRemoteUrl(raw);
    if (!remote) return { provider: 'invalid', src: '' };

    const youtubeId = youtubeVideoId(remote);
    if (youtubeId) {
      // YouTube's privacy-enhanced player (no cookies until the video plays). enablejsapi lets
      // Slate follow it (src/video-bridge.js), and origin tells it which page to answer.
      const parameters = new URLSearchParams({ enablejsapi: '1', playsinline: '1', rel: '0' });
      if (/^https?:$/i.test(location.protocol)) parameters.set('origin', location.origin);
      return {
        provider: 'youtube',
        id: youtubeId,
        src: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(youtubeId)}?${parameters}`,
      };
    }

    const vimeoId = vimeoVideoId(remote);
    if (vimeoId) {
      return {
        provider: 'vimeo',
        id: vimeoId,
        src: `https://player.vimeo.com/video/${encodeURIComponent(vimeoId)}?dnt=1`,
      };
    }

    const loomId = loomVideoId(remote);
    if (loomId) {
      return {
        provider: 'generic',
        name: 'Loom',
        src: `https://www.loom.com/embed/${encodeURIComponent(loomId)}`,
      };
    }

    if (/\.(mp4|m4v|webm|ogv|ogg|mov)(?:$|[?#])/i.test(remote)) {
      return { provider: 'html5', src: remote };
    }

    return { provider: 'generic', name: 'embedded provider', src: remote };
  }

  function safeRemoteUrl(url) {
    try {
      const parsed = new URL(String(url).trim(), location.href);
      return /^(https?):$/i.test(parsed.protocol) ? parsed.href : '';
    } catch {
      return '';
    }
  }

  function youtubeVideoId(url) {
    try {
      const parsed = new URL(url);
      const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
      if (host === 'youtu.be') return sanitiseVideoId(parsed.pathname.split('/').filter(Boolean)[0]);
      if (!['youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtube-nocookie.com'].includes(host)) return '';
      if (parsed.pathname === '/watch') return sanitiseVideoId(parsed.searchParams.get('v'));
      const segments = parsed.pathname.split('/').filter(Boolean);
      if (['embed', 'shorts', 'live'].includes(segments[0])) return sanitiseVideoId(segments[1]);
    } catch {
      return '';
    }
    return '';
  }

  function vimeoVideoId(url) {
    try {
      const parsed = new URL(url);
      const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
      if (!['vimeo.com', 'player.vimeo.com'].includes(host)) return '';
      const segments = parsed.pathname.split('/').filter(Boolean);
      const candidate = host === 'player.vimeo.com' && segments[0] === 'video' ? segments[1] : [...segments].reverse().find(value => /^\d+$/.test(value));
      return /^\d+$/.test(candidate || '') ? candidate : '';
    } catch {
      return '';
    }
  }

  function loomVideoId(url) {
    try {
      const parsed = new URL(url);
      const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
      if (host !== 'loom.com') return '';
      const segments = parsed.pathname.split('/').filter(Boolean);
      if (!['share', 'embed'].includes(segments[0])) return '';
      return sanitiseVideoId(segments[1]);
    } catch {
      return '';
    }
  }

  function sanitiseVideoId(value) {
    const candidate = String(value || '').trim();
    return /^[A-Za-z0-9_-]{5,64}$/.test(candidate) ? candidate : '';
  }

  /** The player for a video block: a <video>, a provider's frame, or a note that it can't play. */
  function createVideoPlayer(info, videoData) {
    if (info.provider === 'html5') {
      const video = document.createElement('video');
      video.className = 'embedded-video html5-video';
      video.controls = true;
      video.preload = 'metadata';
      video.playsInline = true;
      video.setAttribute('aria-label', videoData.label || 'Embedded video');
      if (info.attachmentId) video.dataset.attachmentId = info.attachmentId;
      else video.src = info.src;
      video.dataset.videoProvider = 'html5';
      return video;
    } else if (['youtube', 'vimeo', 'generic'].includes(info.provider)) {
      const iframe = document.createElement('iframe');
      iframe.className = 'embedded-video video-iframe';
      iframe.src = info.src;
      iframe.title = videoData.title || videoData.label || 'Embedded video';
      iframe.loading = 'lazy';
      iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
      iframe.allowFullscreen = true;
      iframe.referrerPolicy = 'strict-origin-when-cross-origin';
      iframe.dataset.videoProvider = info.provider;
      if (info.id) iframe.dataset.videoId = info.id;
      return iframe;
    } else {
      const error = document.createElement('div');
      error.className = 'broken-attachment video-error';
      error.textContent = 'Blocked or invalid video target';
      return error;
    }
  }

  function renderLiveVideoBlock(block, source, videoData) {
    block.classList.add('is-video-block');
    block.contentEditable = 'false';

    const figure = document.createElement('figure');
    figure.className = 'live-media-figure live-video-figure';

    const sourceRow = document.createElement('div');
    sourceRow.className = 'media-source-row video-source-row';
    const sourceEditor = document.createElement('span');
    sourceEditor.className = 'media-source-editor video-source-editor';
    sourceEditor.textContent = source;
    sourceEditor.contentEditable = 'false';
    sourceEditor.spellcheck = false;
    sourceRow.appendChild(sourceEditor);

    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'media-source-toggle video-source-toggle';
    toggle.title = 'Edit video Markdown';
    toggle.setAttribute('aria-label', 'Edit video Markdown');
    toggle.dataset.sourceIgnore = 'true';

    const frame = document.createElement('div');
    frame.className = 'live-media-frame live-video-frame';
    frame.dataset.sourceIgnore = 'true';

    const info = videoTargetInfo(videoData.target);
    frame.dataset.videoProvider = info.provider;
    frame.dataset.videoTarget = videoData.target;

    if (videoData.task) {
      const status = document.createElement('div');
      status.className = 'video-completion-status';
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.className = 'video-completion-checkbox';
      checkbox.checked = videoData.task.marker === 'x';
      checkbox.disabled = true;
      checkbox.tabIndex = -1;
      checkbox.setAttribute('aria-label', checkbox.checked ? 'Video completed' : 'Completes automatically when video ends');
      const label = document.createElement('span');
      label.className = 'video-completion-label';
      label.textContent = videoData.label || 'Video';
      const note = document.createElement('span');
      note.className = 'video-completion-note';
      note.textContent = checkbox.checked ? 'Completed' : 'Locked · completes at the end';
      status.append(checkbox, label, note);
      figure.appendChild(status);
      block.classList.toggle('is-video-complete', checkbox.checked);
      block.dataset.videoTask = 'true';
    }

    const remote = info.attachmentId ? '' : info.src;
    if (remote && outsideBlocked(remote)) {
      frame.appendChild(outsidePlaceholder('video', remote, outsideHost(remote), {
        target: videoData.target, label: videoData.label || '', title: videoData.title || '',
      }));
    } else {
      frame.appendChild(createVideoPlayer(info, videoData));
    }

    frame.appendChild(toggle);
    figure.append(sourceRow, frame);
    block.appendChild(figure);
  }

  function hydrateVideoPlayers(root = el.previewPane) {
    const blocks = [
      ...(root.matches?.('.live-block.is-video-block') ? [root] : []),
      ...root.querySelectorAll('.live-block.is-video-block'),
    ];
    blocks.forEach(block => {
      const playerElement = block.querySelector('[data-video-provider]');
      const provider = playerElement?.dataset.videoProvider || block.querySelector('.live-video-frame')?.dataset.videoProvider;
      if (!provider || provider === 'invalid') return;
      // A player is followed once; drawing the block again makes a new one.
      const player = block.querySelector('video.embedded-video, iframe.embedded-video');
      if (player?.dataset.videoFollowed) return;
      if (player) player.dataset.videoFollowed = 'true';
      const tracker = createPlaybackTracker(block);

      if (provider === 'html5') {
        const video = block.querySelector('video.embedded-video');
        if (!video) return;
        video.addEventListener('timeupdate', () => tracker.observe(video.currentTime, video.duration, video.playbackRate));
        video.addEventListener('ended', () => {
          tracker.observe(video.currentTime, video.duration, video.playbackRate);
          tracker.finish({ naturalEnd: true });
        });
        return;
      }

      if (provider === 'youtube' || provider === 'vimeo') {
        // The player is followed through its own messages (src/video-bridge.js), so no script
        // from YouTube or Vimeo runs in the page and a strict Content-Security-Policy only needs
        // frame-src for the player.
        const iframe = block.querySelector(`iframe[data-video-provider="${provider}"]`);
        if (!iframe) return;
        const name = provider === 'youtube' ? 'YouTube' : 'Vimeo';
        const stop = watchPlayer(iframe, provider, {
          onTime: (seconds, duration, rate) => tracker.observe(seconds, duration, rate),
          onEnd: () => tracker.finish({ naturalEnd: true }),
          onSilent: () => markVideoTrackingUnavailable(block, `The ${name} player didn't answer, so Slate can't tell when the video has been played.`),
        });
        registerMediaPlayer(block, stop);
        return;
      }

      if (provider === 'generic') {
        markVideoTrackingUnavailable(block, 'This provider can be embedded, but it does not expose a supported completion event.');
      }
    });
  }

  function createPlaybackTracker(block) {
    const naturalEndGraceSeconds = 1.5;
    let lastTime = 0;
    let lastObservedAt = performance.now();
    let watchedSeconds = 0;
    let duration = 0;

    return {
      observe(currentTime, reportedDuration, playbackRate = 1) {
        const current = Number(currentTime);
        const nextDuration = Number(reportedDuration);
        const rate = Math.max(0.25, Number(playbackRate) || 1);
        const observedAt = performance.now();
        if (Number.isFinite(nextDuration) && nextDuration > 0) duration = nextDuration;
        if (!Number.isFinite(current) || current < 0) return;

        const delta = current - lastTime;
        const wallSeconds = Math.max(0, (observedAt - lastObservedAt) / 1000);
        // Allow delayed samples (for example, a throttled background timer), but
        // still reject an instantaneous seek that jumps well ahead of real time.
        const maximumContinuousStep = Math.max(5, rate * (wallSeconds + 1.5));
        if (delta >= 0 && delta <= maximumContinuousStep) watchedSeconds += delta;
        lastTime = current;
        lastObservedAt = observedAt;
        if (duration > 0) watchedSeconds = Math.min(watchedSeconds, duration);
      },
      finish({ naturalEnd = false } = {}) {
        if (block.dataset.videoTask !== 'true' || block.classList.contains('is-video-complete')) return;
        const completedRatio = duration > 0 ? watchedSeconds / duration : 1;
        const watchedToNaturalEnd = naturalEnd
          && duration > 0
          && watchedSeconds >= Math.max(0, duration - naturalEndGraceSeconds);
        if (completedRatio >= 0.95 || watchedToNaturalEnd) {
          markVideoTaskComplete(block);
        } else {
          markVideoPlaybackIncomplete(block, completedRatio);
        }
      },
    };
  }

  function markVideoPlaybackIncomplete(block, completedRatio) {
    if (!block?.isConnected || block.dataset.videoTask !== 'true') return;
    const percentage = Math.max(0, Math.min(99, Math.round(completedRatio * 100)));
    const note = block.querySelector('.video-completion-note');
    if (note) note.textContent = `Locked · ${percentage}% played without skipping`;
    showToast('Video not checked — play it through without skipping', true);
  }

  function registerMediaPlayer(block, destroy) {
    state.mediaPlayers.push({ block, destroy });
  }

  function destroyMediaPlayers(root = null) {
    const remaining = [];
    for (const record of state.mediaPlayers) {
      if (root && record.block !== root && !root.contains?.(record.block)) {
        remaining.push(record);
        continue;
      }
      try { record.destroy?.(); } catch (error) { console.debug('Could not destroy media player', error); }
    }
    state.mediaPlayers = root ? remaining : [];
  }

  function markVideoTrackingUnavailable(block, message) {
    if (!block?.dataset.videoTask || block.classList.contains('is-video-complete')) return;
    const note = block.querySelector('.video-completion-note');
    if (note) note.textContent = 'Locked · completion tracking unavailable';
    const status = block.querySelector('.video-completion-status');
    if (status) status.title = message;
  }

  function markVideoTaskComplete(block) {
    if (!block?.isConnected || block.dataset.videoTask !== 'true') return;
    const source = block.dataset.source || '';
    if (!/^(\s*[-+*]\s+)\[>\]/.test(source)) return;

    if (el.markdownEditor.dom.contains(block)) {
      // A video in Edit mode: tick its line in the editor, which redraws the block.
      const view = el.markdownEditor.view;
      const line = view.state.doc.lineAt(view.posAtDOM(block));
      const prefix = line.text.match(/^(\s*[-+*]\s+)\[>\]/)?.[1];
      if (prefix === undefined) return;
      const at = line.from + prefix.length;
      view.dispatch({ changes: { from: at, to: at + 3, insert: '[x]' }, userEvent: 'input.video-complete' });
      showToast('Video completed — task checked');
      return;
    }

    destroyMediaPlayers(block);
    block.dataset.source = source.replace(/^(\s*[-+*]\s+)\[>\]/, '$1[x]');
    renderLiveBlock(block);
    hydrateAttachments(block).then(() => hydrateVideoPlayers(block));
    persistRenderedDocument();
    showToast('Video completed — task checked');
  }

  function parseStandaloneImage(source) {
    const match = source.match(/^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)$/);
    if (!match) return null;
    return { alt: match[1], url: match[2], title: match[3] || '' };
  }

  function createRenderedImage(alt, url, title = '') {
    const image = document.createElement('img');
    image.alt = alt;
    if (title) image.title = title;
    if (isAttachmentUrl(url)) {
      image.dataset.attachmentId = attachmentIdFromUrl(url);
    } else {
      const safe = safeUrl(url, true);
      if (safe) {
        const shown = displayUrl(safe, 'image');
        if (outsideBlocked(shown)) {
          return outsidePlaceholder('image', shown, outsideHost(shown), { 'md-url': safe, alt, title });
        }
        image.src = shown;
        image.dataset.mdUrl = safe;
      } else image.classList.add('blocked-image');
    }
    return image;
  }

  function renderLiveImageBlock(block, source, imageData) {
    block.classList.add('is-image-block');
    block.contentEditable = 'false';

    const figure = document.createElement('figure');
    figure.className = 'live-media-figure live-image-figure';

    const sourceRow = document.createElement('div');
    sourceRow.className = 'media-source-row image-source-row';
    const sourceEditor = document.createElement('span');
    sourceEditor.className = 'media-source-editor image-source-editor';
    sourceEditor.textContent = source;
    sourceEditor.contentEditable = 'false';
    sourceEditor.spellcheck = false;
    sourceRow.appendChild(sourceEditor);

    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'media-source-toggle image-source-toggle';
    toggle.title = 'Edit image Markdown';
    toggle.setAttribute('aria-label', 'Edit image Markdown');
    toggle.dataset.sourceIgnore = 'true';

    const image = createRenderedImage(imageData.alt, imageData.url, imageData.title);
    image.contentEditable = 'false';
    image.dataset.sourceIgnore = 'true';

    const frame = document.createElement('div');
    frame.className = 'live-media-frame live-image-frame';
    frame.append(toggle, image);
    figure.append(sourceRow, frame);
    block.appendChild(figure);
  }

  // ---- Edit mode (CodeMirror live preview, src/live-preview.js) ----------------------

  // The lines Edit draws as blocks, found the way Preview splits blocks: tables, and lines
  // holding only an image or a video (outside fenced code).
  function detectLiveBlocks(markdown) {
    const lines = markdown.split('\n');
    const blocks = [];
    let inFence = null;
    let start = 0;
    // Footnote numbers for tables and callouts drawn here (0.33.0).
    const footnotes = scanFootnotes(markdown);
    // Front matter (0.28.0): one quiet "Properties" line until the cursor goes into it.
    if (lines[0]?.trimEnd() === '---') {
      const end = lines.findIndex((line, i) => i > 0 && (line.trimEnd() === '---' || line.trimEnd() === '...'));
      if (end > 0) {
        blocks.push({ type: 'frontmatter', fromLine: 0, toLine: end, source: lines.slice(0, end + 1).join('\n'), heading: frontMatterHeading(markdown) });
        start = end + 1;
      }
    }
    for (let index = start; index < lines.length; index += 1) {
      const line = lines[index];
      const fence = inFence ? null : openFence(line);
      if (fence && cardLanguage(fence.info)) {
        // A dashboard card, drawn as a block up to its closing fence (an unclosed one stays code).
        const last = fenceEnd(lines, index, fence);
        if (last >= 0) {
          blocks.push({ type: 'card', fromLine: index, toLine: last, source: lines.slice(index, last + 1).join('\n') });
          index = last;
          continue;
        }
      }
      if (fence && embedLanguage(fence.info)) {
        // A named embed, drawn as a block like a diagram when the name is one the edition has.
        const last = fenceEnd(lines, index, fence);
        if (last >= 0 && embedName(fence.info, lines.slice(index + 1, last))) {
          blocks.push({ type: 'embed', fromLine: index, toLine: last, source: lines.slice(index, last + 1).join('\n') });
          index = last;
          continue;
        }
      }
      if (fence && diagramLanguage(fence.info)) {
        // A diagram, drawn as a block up to its closing fence (an unclosed one stays code).
        const last = fenceEnd(lines, index, fence);
        if (last >= 0) {
          blocks.push({ type: 'diagram', fromLine: index, toLine: last, source: lines.slice(index, last + 1).join('\n') });
          index = last;
          continue;
        }
      }
      if (fence) {
        inFence = fence;
        continue;
      }
      if (inFence) {
        if (closesFence(line, inFence)) inFence = null;
        continue;
      }

      // Obsidian Markdown (0.33.0): a %% comment is text to edit (dimmed), never a block; $$ maths
      // (closed) and callouts are drawn as blocks; so is ![[name]] on a line of its own.
      if (opensCommentBlock(line)) {
        index = commentBlockEnd(lines, index);
        continue;
      }
      if (opensMathsBlock(line)) {
        const last = mathsBlockEnd(lines, index);
        const closed = opensMathsBlock(line).closed || (last > index && /\$\$[ \t]*$/.test(lines[last]));
        if (closed) {
          blocks.push({ type: 'maths', fromLine: index, toLine: last, source: lines.slice(index, last + 1).join('\n') });
          index = last;
          continue;
        }
      }
      if (isCalloutStart(line)) {
        let last = index;
        while (last + 1 < lines.length && /^\s*>/.test(lines[last + 1])) last += 1;
        blocks.push({ type: 'callout', fromLine: index, toLine: last, source: lines.slice(index, last + 1).join('\n'), footnotes });
        index = last;
        continue;
      }

      if (isTableStart(lines, index)) {
        let last = index + 1;
        while (last + 1 < lines.length && lines[last + 1].trim() && lines[last + 1].includes('|')) last += 1;
        blocks.push({ type: 'table', fromLine: index, toLine: last, source: lines.slice(index, last + 1).join('\n'), footnotes });
        index = last;
        continue;
      }
      if (parseStandaloneVideo(line)) blocks.push({ type: 'video', fromLine: index, toLine: index, source: line });
      else if (parseStandaloneImage(line)) blocks.push({ type: 'image', fromLine: index, toLine: index, source: line });
      else if (standaloneEmbed(line)) blocks.push({ type: 'wikiembed', fromLine: index, toLine: index, source: line });
    }
    return groupCards(blocks, lines);
  }

  // Cards next to each other (only blank lines between them) are drawn as one block in Edit, so they
  // sit side by side as in Preview (0.31.0); before, each card was its own row. A card's ✎ opens the
  // group's text at that card's first line (lineOffset).
  function groupCards(blocks, lines) {
    const out = [];
    for (const block of blocks) {
      const last = out[out.length - 1];
      const between = last ? lines.slice(last.toLine + 1, block.fromLine) : null;
      if (block.type === 'card' && last && (last.type === 'card' || last.type === 'cards') && between.every(line => !line.trim())) {
        const group = last.type === 'cards' ? last : {
          type: 'cards', fromLine: last.fromLine, toLine: last.toLine, source: last.source,
          cards: [{ lineOffset: 0, source: last.source }],
        };
        group.cards.push({ lineOffset: block.fromLine - group.fromLine, source: block.source });
        group.toLine = block.toLine;
        group.source = lines.slice(group.fromLine, group.toLine + 1).join('\n');
        out[out.length - 1] = group;
        continue;
      }
      out.push(block);
    }
    return out;
  }

  // ---- Properties (0.36.0) -----------------------------------------------------------------
  // The host's answer about properties for the open note's folder ({ declared, used }, from
  // cardHost.properties('./')): types the folder's templates declare, names the space uses. Kept
  // a minute, so typing doesn't ask again.
  let propertyInfo = { at: 0, value: null, pending: null };

  function cachedPropertyInfo() {
    return Date.now() - propertyInfo.at < 60000 ? propertyInfo.value : null;
  }

  function loadPropertyInfo() {
    const host = state.cardHost;
    if (typeof host?.properties !== 'function') return Promise.resolve(null);
    if (cachedPropertyInfo()) return Promise.resolve(propertyInfo.value);
    if (!propertyInfo.pending) {
      propertyInfo.pending = Promise.resolve(host.properties('./'))
        .then(value => { propertyInfo = { at: Date.now(), value: value || null, pending: null }; return propertyInfo.value; })
        .catch(() => { propertyInfo = { at: Date.now(), value: null, pending: null }; return null; });
    }
    return propertyInfo.pending;
  }

  /** Forget the host's answer (another document, another folder). */
  function resetPropertyInfo() {
    propertyInfo = { at: 0, value: null, pending: null };
  }

  function propertyPanel(source) {
    const panel = document.createElement('div');
    panel.className = 'slate-properties';
    const info = cachedPropertyInfo();
    fillPropertyPanel(panel, source, info);
    if (!info && typeof state.cardHost?.properties === 'function') {
      // The editor may draw the widget again before the answer comes, so fill every panel still
      // waiting, not only this one.
      waitingPanels.set(panel, source);
      loadPropertyInfo().then(fillWaitingPanels);
    }
    panelSources.set(panel, source);
    return panel;
  }
  const waitingPanels = new Map();
  const panelSources = new WeakMap();
  function fillWaitingPanels(value) {
    for (const [waiting, text] of [...waitingPanels]) {
      waitingPanels.delete(waiting);
      if (value && waiting.isConnected) fillPropertyPanel(waiting, text, value);
    }
  }

  function propertyControl(row) {
    const label = `${row.name}`;
    let control;
    if (row.type === 'tick') {
      control = document.createElement('input');
      control.type = 'checkbox';
      control.checked = /^(true|yes)$/i.test(String(row.value).trim());
    } else if (row.type === 'choice') {
      control = document.createElement('select');
      const value = String(row.value ?? '');
      const options = ['', ...(row.options || [])];
      if (value && !options.includes(value)) options.push(value);
      for (const o of options) {
        const option = document.createElement('option');
        option.value = o;
        option.textContent = o || '—';
        control.append(option);
      }
      control.value = value;
    } else {
      control = document.createElement('input');
      const value = Array.isArray(row.value) ? row.value.join(', ') : String(row.value ?? '');
      if (row.type === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(value || '0000-00-00')) control.type = 'date';
      else if (row.type === 'time' && /^(\d{1,2}:\d{2}(:\d{2})?)?$/.test(value)) control.type = 'time';
      else if (row.type === 'number' && /^([+-]?(\d+\.?\d*|\.\d+))?$/.test(value)) control.type = 'number';
      else control.type = 'text';
      if (control.type === 'number') control.step = 'any';
      if (row.type === 'list') control.placeholder = 'a, b, c';
      control.value = value;
    }
    control.className = 'slate-property-value';
    control.dataset.property = row.name;
    control.dataset.type = row.type;
    control.setAttribute('aria-label', label);
    if (row.readOnly) {
      control.disabled = true;
      control.title = 'Read-only: the template says so';
    }
    return control;
  }

  // A template's fields (0.37.0): what its `properties:` block declares, each with its type, a
  // choice's options and read-only to change, and a live preview of the control notes get. Trying
  // a preview saves nothing. "Use for a Folder…" asks the host to make it a folder's template.
  const TYPE_LABELS = { text: 'Text', number: 'Number', date: 'Date', time: 'Time', tick: 'Tick box', list: 'List', choice: 'Pick-list' };

  function fillTemplatePanel(panel, source, info) {
    const specs = templateProperties(source);
    const head = document.createElement('div');
    head.className = 'slate-properties-head';
    const title = document.createElement('span');
    title.className = 'slate-properties-title';
    title.textContent = 'Template fields';
    title.title = 'Notes that start from this template, or sit in a folder that uses it, get these fields.';
    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'slate-template-add';
    add.textContent = '+ Field';
    add.title = 'Add a field to the template';
    head.append(title, add);
    if (typeof state.cardHost?.useTemplate === 'function') {
      const use = document.createElement('button');
      use.type = 'button';
      use.className = 'slate-template-use';
      use.textContent = 'Use for a Folder…';
      use.title = 'Choose a folder whose new notes start from this template and show these fields';
      use.addEventListener('click', () => {
        Promise.resolve(state.cardHost?.useTemplate?.()).catch(error => showToast(error?.message || String(error), true));
      });
      head.append(use);
    }
    const asText = document.createElement('button');
    asText.type = 'button';
    asText.className = 'slate-properties-text front-matter-line';
    asText.textContent = 'Edit as text';
    asText.title = 'Show the front matter as text';
    head.append(asText);
    const about = document.createElement('div');
    about.className = 'slate-template-about';
    about.textContent = specs.length
      ? 'Notes using this template get these fields. Try the previews on the right: nothing is saved.'
      : 'No fields yet. Press + Field to add one.';
    const list = document.createElement('div');
    list.className = 'slate-properties-list slate-template-list';
    for (const spec of specs) {
      const item = document.createElement('div');
      item.className = 'slate-property slate-template-field';
      item.dataset.property = spec.name;
      const name = document.createElement('span');
      name.className = 'slate-property-name';
      name.textContent = spec.name;
      const settings = document.createElement('span');
      settings.className = 'slate-template-settings';
      const type = document.createElement('select');
      type.className = 'slate-template-type';
      type.dataset.property = spec.name;
      type.setAttribute('aria-label', `Type of ${spec.name}`);
      for (const t of PROPERTY_TYPES) {
        const option = document.createElement('option');
        option.value = t;
        option.textContent = TYPE_LABELS[t] || t;
        type.append(option);
      }
      type.value = spec.type;
      settings.append(type);
      if (spec.type === 'choice') {
        const options = document.createElement('input');
        options.type = 'text';
        options.className = 'slate-template-options';
        options.dataset.property = spec.name;
        options.value = (spec.options || []).join(' | ');
        options.placeholder = 'open | doing | done';
        options.title = 'The choices, with | between them';
        options.setAttribute('aria-label', `Choices for ${spec.name}`);
        settings.append(options);
      }
      const lock = document.createElement('label');
      lock.className = 'slate-template-readonly';
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.dataset.property = spec.name;
      box.checked = Boolean(spec.readOnly);
      lock.append(box, document.createTextNode(' read-only'));
      lock.title = 'Shown in notes but not changed there';
      settings.append(lock);
      const preview = propertyControl({ name: spec.name, type: spec.type, options: spec.options, value: spec.type === 'list' ? [] : '' });
      preview.classList.remove('slate-property-value');
      preview.classList.add('slate-template-preview');
      preview.title = `How ${spec.name} looks in a note (trying it saves nothing)`;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'slate-template-remove';
      remove.dataset.property = spec.name;
      remove.textContent = '×';
      remove.title = `Remove the field ${spec.name}`;
      remove.setAttribute('aria-label', remove.title);
      item.append(name, settings, preview, remove);
      list.append(item);
    }
    const parts = [head, about, list];
    // The template's own other keys (newName and the like are template-only, so not shown).
    const own = propertyRows(source, null).filter(r => r.name !== 'newName');
    if (own.length) {
      const rest = document.createElement('div');
      rest.className = 'slate-properties-list';
      for (const row of own) {
        const item = document.createElement('div');
        item.className = 'slate-property';
        item.dataset.property = row.name;
        const name = document.createElement('span');
        name.className = 'slate-property-name';
        name.textContent = row.name;
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'slate-property-remove';
        remove.dataset.property = row.name;
        remove.textContent = '×';
        remove.title = `Remove ${row.name}`;
        remove.setAttribute('aria-label', remove.title);
        item.append(name, propertyControl(row), remove);
        rest.append(item);
      }
      const label = document.createElement('div');
      label.className = 'slate-template-about';
      label.textContent = 'New notes start with these values:';
      parts.push(label, rest);
    }
    panel.classList.add('is-template');
    panel.replaceChildren(...parts);
  }

  function fillPropertyPanel(panel, source, info) {
    if (hasTemplateBlock(source)) {
      fillTemplatePanel(panel, source, info);
      return;
    }
    panel.classList.remove('is-template');
    const rows = propertyRows(source, info);
    const head = document.createElement('div');
    head.className = 'slate-properties-head';
    const title = document.createElement('span');
    title.className = 'slate-properties-title';
    title.textContent = 'Properties';
    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'slate-property-add';
    add.textContent = '+ Add';
    add.title = 'Add a property';
    const asText = document.createElement('button');
    asText.type = 'button';
    asText.className = 'slate-properties-text front-matter-line';
    asText.textContent = 'Edit as text';
    asText.title = 'Show the front matter as text';
    head.append(title, add, asText);
    const list = document.createElement('div');
    list.className = 'slate-properties-list';
    for (const row of rows) {
      const item = document.createElement('div');
      item.className = 'slate-property';
      if (row.missing) item.classList.add('is-missing');
      item.dataset.property = row.name;
      const name = document.createElement('span');
      name.className = 'slate-property-name';
      name.textContent = row.name;
      name.title = `${row.name} (${row.type}${row.declared ? ', from the template' : ''})`;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'slate-property-remove';
      remove.dataset.property = row.name;
      remove.textContent = '×';
      remove.title = `Remove ${row.name}`;
      remove.setAttribute('aria-label', `Remove ${row.name}`);
      // A row without × keeps its cell, so the rows below stay in their columns.
      const end = row.readOnly || row.missing ? document.createElement('span') : remove;
      item.append(name, propertyControl(row), end);
      list.append(item);
    }
    // The names other notes use, offered when adding one.
    const names = document.createElement('datalist');
    names.id = `slate-property-names-${Math.random().toString(36).slice(2, 8)}`;
    const have = new Set(rows.map(r => r.name));
    for (const u of [...(info?.declared || []), ...(info?.used || [])]) {
      if (have.has(u.name)) continue;
      have.add(u.name);
      const option = document.createElement('option');
      option.value = u.name;
      names.append(option);
    }
    panel.dataset.names = names.id;
    panel.replaceChildren(head, list, names);
  }

  function renderLiveWidget(block) {
    const element = document.createElement('div');
    element.className = 'live-block is-rendered';
    element.dataset.source = block.source;
    if (block.type === 'frontmatter') {
      // Front matter as typed properties (0.36.0): a row per key with an editor for its type,
      // which live-preview.js writes back into the text; "Edit as text" shows the YAML.
      element.classList.add('cm-slate-front-matter');
      element.appendChild(propertyPanel(block.source));
      if (block.heading) {
        const heading = document.createElement('h1');
        heading.className = 'front-matter-title';
        heading.textContent = block.heading;
        element.appendChild(heading);
      }
      return element;
    } else if (block.type === 'table') {
      element.classList.add('cm-slate-table', 'markdown-body');
      element.innerHTML = withFootnotes(fixedFootnotes(block.footnotes), () => renderMarkdown(block.source));
      hydrateObsidian(element);
    } else if (block.type === 'callout') {
      // A callout (0.33.0): drawn until the cursor goes into it, then its text shows to edit.
      element.classList.add('cm-slate-callout', 'markdown-body');
      element.innerHTML = withFootnotes(fixedFootnotes(block.footnotes), () => renderMarkdown(block.source));
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'media-source-toggle callout-source-toggle';
      toggle.title = 'Edit the callout';
      toggle.setAttribute('aria-label', toggle.title);
      element.querySelector('.slate-callout')?.prepend(toggle);
      hydrateObsidian(element);
      hydrateDiagrams(element);
      hydrateCode(element);
    } else if (block.type === 'maths') {
      element.classList.add('cm-slate-maths', 'markdown-body');
      element.innerHTML = renderMarkdown(block.source);
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'media-source-toggle maths-source-toggle';
      toggle.title = 'Edit the maths';
      toggle.setAttribute('aria-label', toggle.title);
      toggle.dataset.lineOffset = block.toLine > block.fromLine ? '1' : '0';
      element.querySelector('.slate-maths')?.prepend(toggle);
      hydrateObsidian(element);
    } else if (block.type === 'wikiembed') {
      element.classList.add('cm-slate-wikiembed', 'markdown-body');
      element.innerHTML = wikiEmbedHtml(standaloneEmbed(block.source));
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'media-source-toggle embed-source-toggle';
      toggle.title = 'Edit the embed';
      toggle.setAttribute('aria-label', toggle.title);
      element.firstElementChild?.prepend(toggle);
      hydrateObsidian(element);
    } else if (block.type === 'diagram') {
      element.classList.add('cm-slate-diagram');
      element.innerHTML = renderMarkdown(block.source);
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'media-source-toggle diagram-source-toggle';
      toggle.title = 'Edit the diagram source';
      toggle.setAttribute('aria-label', toggle.title);
      element.querySelector('.slate-diagram')?.prepend(toggle);
      hydrateDiagrams(element);
    } else if (block.type === 'card') {
      element.classList.add('cm-slate-card');
      element.innerHTML = renderMarkdown(block.source);
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'media-source-toggle card-source-toggle';
      toggle.title = element.querySelector('.slate-base') ? 'Edit the lens' : 'Edit the card';
      toggle.setAttribute('aria-label', toggle.title);
      element.querySelector('.slate-base, .slate-card')?.prepend(toggle);
      hydrateCards(element);
    } else if (block.type === 'cards') {
      element.classList.add('cm-slate-cards');
      for (const card of block.cards) {
        const cell = document.createElement('div');
        cell.className = 'live-block is-rendered cm-slate-card';
        cell.innerHTML = renderMarkdown(card.source);
        const toggle = document.createElement('button');
        toggle.type = 'button';
        toggle.className = 'media-source-toggle card-source-toggle';
        toggle.title = 'Edit the card';
        toggle.setAttribute('aria-label', toggle.title);
        toggle.dataset.lineOffset = String(card.lineOffset);
        cell.dataset.lineOffset = String(card.lineOffset);
        cell.querySelector('.slate-card')?.prepend(toggle);
        element.appendChild(cell);
      }
      hydrateCards(element);
    } else if (block.type === 'embed') {
      element.classList.add('cm-slate-embed');
      element.innerHTML = renderMarkdown(block.source);
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'media-source-toggle embed-source-toggle';
      toggle.title = 'Edit the embed source';
      toggle.setAttribute('aria-label', toggle.title);
      element.querySelector('.slate-embed')?.prepend(toggle);
      hydrateEmbeds(element);
      hydrateCards(element);
    } else if (block.type === 'video') {
      renderLiveVideoBlock(element, block.source, parseStandaloneVideo(block.source));
    } else {
      renderLiveImageBlock(element, block.source, parseStandaloneImage(block.source));
    }
    hydrateWikiLinks(element);
    hydrateAttachments(element).then(() => hydrateVideoPlayers(element));
    return element;
  }

  function renderInlineImageWidget(alt, url, title) {
    const wrapper = document.createElement('span');
    wrapper.className = 'live-inline-image';
    wrapper.appendChild(createRenderedImage(alt, url, title));
    hydrateAttachments(wrapper);
    return wrapper;
  }

  /** A picture embedded in a line of text with ![[name]] (0.33.0), for Edit. */
  function renderInlineEmbedWidget(inner) {
    const wrapper = document.createElement('span');
    wrapper.className = 'live-inline-image';
    wrapper.innerHTML = wikiEmbedHtml(parseEmbed(inner), { inline: true });
    hydrateObsidian(wrapper);
    return wrapper;
  }

  function liveLinkAttributes(url, title) {
    const attributes = {};
    if (title) attributes.title = title;
    if (isAttachmentUrl(url)) {
      attributes['data-attachment-id'] = attachmentIdFromUrl(url);
      attributes.href = '#';
      return attributes;
    }
    const safe = safeUrl(url, false);
    attributes.href = safe ? displayUrl(safe, 'link') : '#';
    if (safe) attributes['data-md-url'] = safe;
    attributes.target = '_blank';
    attributes.rel = 'noopener noreferrer';
    return attributes;
  }

  // ---- Dashboard cards (```card, 0.24.0) ------------------------------------------------
  // A fenced block with the info string `card` is a dashboard card (see cards.js). The host
  // (setCardHost) answers its query, reads the files it shows and sends its forms; without one a
  // card says where it shows its data. Charts come from charts/ next to slate.js, loaded the first
  // time a page has a chart card.

  const CARD_REFRESH_MS = 60000;
  let chartsModule = null;
  let cardTimer = null;

  function cardLanguage(info) {
    const word = String(info || '').trim().split(/\s+/)[0].toLowerCase();
    // An Obsidian base (0.39.0) draws as cards too: one grid card per view (bases.js).
    return word === 'card' || word === 'base';
  }

  function baseLanguage(info) {
    return String(info || '').trim().split(/\s+/)[0].toLowerCase() === 'base';
  }

  /** Where the vault starts in the space for a base's folders: the card host's baseRoot, else "/". */
  function baseRoot() {
    const root = state.cardHost?.baseRoot;
    const value = typeof root === 'function' ? root() : root;
    return typeof value === 'string' && value.startsWith('/') ? value : '/';
  }

  /**
   * An Obsidian base (a ```base block, a .base file, or ![[x.base]]): its views drawn by base-view.js
   * (0.41.0) once the card host answers. The base's text is kept on the element; a change to a view
   * is written back into the note's block (or the .base file, through the host).
   */
  function baseHtml(code, options = {}) {
    const text = Array.isArray(code) ? code.join('\n') : String(code ?? '');
    return `<div class="slate-base" role="group" aria-label="Lens" data-base-text="${escapeAttribute(text)}"${options.title ? ` data-base-title="${escapeAttribute(options.title)}"` : ''}${options.file ? ` data-base-file="${escapeAttribute(options.file)}"` : ''}><div class="slate-base-view"><div class="slate-card-pending">…</div></div></div>`;
  }

  /** Draws the bases under `root` that haven't started. */
  function hydrateBases(root) {
    for (const element of root?.querySelectorAll?.('.slate-base:not([data-base-started])') ?? []) {
      element.dataset.baseStarted = 'true';
      void loadBase(element);
    }
  }

  async function loadBase(element) {
    const inner = element.querySelector(':scope > .slate-base-view') || element.appendChild(Object.assign(document.createElement('div'), { className: 'slate-base-view' }));
    element.dataset.baseRoot = baseRoot();
    await drawBaseView(inner, {
      text: element.dataset.baseText || '',
      title: element.dataset.baseTitle || '',
      host: state.cardHost,
      root: baseRoot(),
      // Asked at each change (0.42.2), so switching between reading and editing is followed.
      save: text => {
        const saver = baseSaver(element);
        if (!saver) throw new Error('Turn editing on to change this lens.');
        return saver(text);
      },
      // Notes (data) and the base itself (the page) are asked apart (0.43.0): a host that says
      // whether notes may change decides that, even while the note is only read; the base is kept
      // only where the note itself can change.
      canWrite: () => typeof state.cardHost?.canWrite === 'function' || !state.readOnly,
      canEditPage: () => !state.readOnly && baseSaver(element) !== null,
      openFile: openCardFile,
      toast: showToast,
      typedValue,
    });
  }

  /**
   * How a change to a base's views is kept: a .base file through the host that showed it (renderInto's
   * saveBase, or the wiki host's writeBase for ![[x.base]]); a ```base block by changing the block in
   * the open note, when it can be changed. null when it can't be kept here.
   */
  function baseSaver(element) {
    if (typeof element.slateSaveBase === 'function') return element.slateSaveBase;
    const file = element.dataset.baseFile;
    if (file) {
      const write = state.wikiHost?.writeBase;
      return typeof write === 'function' ? text => write.call(state.wikiHost, file, text) : null;
    }
    if (state.readOnly || state.changes || state.fill || !el.markdownEditor?.replaceRangesAsInput) return null;
    return async next => {
      // Only a base in the open note itself (not one embedded from another note, or on a slide).
      if (!mountHost?.contains(element) || element.closest('.slate-note-embed, .slate-slides') || state.readOnly) throw new Error('This lens can’t be changed here.');
      const body = next.replace(/\n$/, '') + '\n';
      const block = element.closest('.live-block');
      if (state.editorMode !== 'edit' && block && el.previewPane.contains(block)) {
        // Preview: the note is its blocks' sources; this block's base changes, then the note is kept.
        const source = block.dataset.source || '';
        const range = baseBlockRange(source, element.dataset.baseText || '');
        if (!range) throw new Error('The lens changed in the note meanwhile; open it again to change its views.');
        block.dataset.source = source.slice(0, range.from) + body + source.slice(range.to);
        element.dataset.baseText = next;
        persistRenderedDocument();
        return;
      }
      const range = baseBlockRange(el.markdownEditor.value, element.dataset.baseText || '');
      if (!range) throw new Error('The lens changed in the note meanwhile; open it again to change its views.');
      if (!el.markdownEditor.replaceRangesAsInput([[range.from, range.to, body]])) throw new Error('The note can’t be changed now.');
      element.dataset.baseText = next;
    };
  }

  /** Where the ```base block holding `text` sits in `doc`: { from, to } of its lines between the fences. */
  function baseBlockRange(doc, text) {
    const lines = doc.split('\n');
    const want = String(text).replace(/\s+$/, '');
    let offset = 0;
    for (let i = 0; i < lines.length; i++) {
      const fence = openFence(lines[i]);
      if (fence && baseLanguage(fence.info)) {
        const last = fenceEnd(lines, i, fence);
        if (last < 0) break;
        const from = offset + lines[i].length + 1;
        const body = lines.slice(i + 1, last);
        const to = from + body.reduce((n, l) => n + l.length + 1, 0);
        if (body.join('\n').replace(/\s+$/, '') === want) return { from, to };
        for (let j = i; j < last; j++) offset += lines[j].length + 1;
        i = last - 1;
        continue;
      }
      offset += lines[i].length + 1;
    }
    return null;
  }

  function cardHtml(code) {
    const card = parseCard(code);
    const source = escapeAttribute(code.join('\n'));
    if (card.error) {
      return `<div class="slate-card has-error" data-size="full" data-card-source="${source}"><div class="slate-card-error">${escapeHtml(`This card can't be shown: ${card.error}`)}</div>`
        + `<pre class="slate-diagram-pending"><code>${escapeHtml(code.join('\n'))}</code></pre></div>`;
    }
    const title = card.title ? `<div class="slate-card-title">${inlineMarkdown(card.title)}</div>` : '';
    return `<div class="slate-card" data-size="${card.size}" data-show="${card.show}" data-card-source="${source}" role="group"${card.title ? ` aria-label="${escapeAttribute(card.title)}"` : ''}>`
      + `${title}<div class="slate-card-body"><div class="slate-card-pending">…</div></div></div>`;
  }

  /**
   * The host that gives cards their data: { query(query), read(path), notices(paths),
   * acknowledge(path, blob), submit(path, answers), open?(path), person?: { name, email } }.
   * Every call returns a promise; paths are as the card wrote them (the host resolves them from
   * the open document). null removes it.
   */
  function setCardHost(host) {
    if (host !== null && host !== undefined && (typeof host !== 'object' || typeof host.query !== 'function')) {
      throw new TypeError('setCardHost requires an object with query, read, notices, acknowledge and submit, or null.');
    }
    state.cardHost = host || null;
    resetPropertyInfo();
    if (!mountHost) return;
    // Property panels already drawn take the new host's types.
    for (const panel of mountHost.querySelectorAll('.slate-properties')) {
      const source = panelSources.get(panel);
      if (source === undefined) continue;
      fillPropertyPanel(panel, source, null);
      if (typeof state.cardHost?.properties === 'function') {
        waitingPanels.set(panel, source);
        loadPropertyInfo().then(fillWaitingPanels);
      }
    }
    for (const element of mountHost.querySelectorAll('.slate-card[data-card-started]')) delete element.dataset.cardStarted;
    for (const element of mountHost.querySelectorAll('.slate-base[data-base-started]')) delete element.dataset.baseStarted;
    hydrateCards(mountHost);
  }

  /** Draws the cards under `root` that haven't started, and keeps them fresh while they show. */
  function hydrateCards(root = el.previewPane) {
    hydrateBases(root);
    const elements = [...(root?.querySelectorAll('.slate-card:not(.has-error):not([data-card-started])') ?? [])];
    for (const element of elements) {
      element.dataset.cardStarted = 'true';
      void loadCard(element);
    }
    if (elements.length && !cardTimer) {
      cardTimer = setInterval(() => {
        if (document.visibilityState === 'visible') refreshCards();
      }, CARD_REFRESH_MS);
      window.addEventListener('focus', () => refreshCards({ ifOlderThan: CARD_REFRESH_MS }));
    }
  }

  function refreshCards(options = {}) {
    if (!mountHost) return;
    redrawMovedBases(mountHost);
    const now = Date.now();
    // Bases ask again too, unless someone is busy in one (a cell, a panel, a drag).
    for (const base of mountHost.querySelectorAll('.slate-base[data-base-started]')) {
      if (base.contains(document.activeElement) || base.querySelector('.is-chosen, .sortable-drag')) continue;
      const inner = base.querySelector(':scope > .slate-base-view');
      if (inner) void refreshBase(inner);
    }
    for (const element of mountHost.querySelectorAll('.slate-card[data-card-started]')) {
      if (options.ifOlderThan && now - Number(element.dataset.cardLoaded || 0) < options.ifOlderThan) continue;
      // A form someone is filling in keeps its answers: only whether it shows is checked again.
      if (element.dataset.show === 'form') applyCardCondition(element);
      else void loadCard(element);
    }
  }

  /** Bases drawn before the host knew where the vault starts (baseRoot) are drawn again. */
  function redrawMovedBases(root) {
    const now = baseRoot();
    for (const base of root.querySelectorAll('.slate-base[data-base-started]')) {
      if (base.dataset.baseRoot === now) continue;
      void loadBase(base);
    }
  }

  function cardOf(element) {
    return parseCard(String(element.dataset.cardSource ?? '').split('\n'));
  }

  function cardBody(element) {
    return element.querySelector(':scope > .slate-card-body');
  }

  function showCardMessage(element, text, kind = '') {
    const body = cardBody(element);
    if (!body) return;
    const message = document.createElement('div');
    message.className = `slate-card-message${kind ? ` is-${kind}` : ''}`;
    message.textContent = text;
    body.replaceChildren(message);
  }

  /** Shows or hides a card by its show-if, with the count and done it last saw. */
  function applyCardCondition(element) {
    const card = cardOf(element);
    if (card.error) return true;
    const context = cardContext(new Date(), state.cardHost?.person?.name || '');
    context['@count'] = Number(element.dataset.cardCount || 0);
    context['@done'] = element.dataset.cardDone === 'true';
    const shows = conditionsHold(card.showIf, context);
    element.hidden = !shows;
    element.closest('.live-block')?.classList.toggle('slate-card-hidden', !shows);
    return shows;
  }

  async function loadCard(element) {
    const card = cardOf(element);
    if (card.error) return;
    const host = state.cardHost;
    if (!host) {
      showCardMessage(element, 'This card shows its data in Slate Viewer and on the website.');
      return;
    }
    const generation = String(Number(element.dataset.cardGeneration || 0) + 1);
    element.dataset.cardGeneration = generation;
    const stale = () => !element.isConnected || element.dataset.cardGeneration !== generation;
    try {
      if (QUERY_SHOWS.has(card.show)) {
        let result = await host.query({ ...card.query, today: cardContext()['@today'] });
        if (card.query.sql) result = sqlCardResult(card, result);
        if (stale()) return;
        element.dataset.cardCount = String(result.count ?? 0);
        element.dataset.cardLoaded = String(Date.now());
        if (!applyCardCondition(element)) return;
        await drawQueryCard(element, card, result);
      } else if (card.show === 'grid') {
        await loadGridCard(element, card, host, stale);
      } else if (card.show === 'markdown') {
        let text = card.body ?? '';
        if (card.source) text = (await host.read(card.source)).text;
        if (stale()) return;
        element.dataset.cardLoaded = String(Date.now());
        if (!applyCardCondition(element)) return;
        drawMarkdownCard(element, text);
      } else if (card.show === 'form') {
        await loadFormCard(element, card, host, stale);
      }
    } catch (error) {
      if (stale()) return;
      element.hidden = false;
      element.closest('.live-block')?.classList.remove('slate-card-hidden');
      showCardMessage(element, error?.message || String(error), 'error');
    }
  }

  function drawMarkdownCard(element, text) {
    const body = cardBody(element);
    if (!body) return;
    const content = document.createElement('div');
    content.className = 'slate-card-markdown markdown-body';
    // A card's text can't hold another card.
    const markdown = String(text).replace(/^```\s*card\b/gim, '```text');
    // Its footnotes (0.33.0) are its own: numbered from 1 and listed at the end of the card.
    const footnotes = footnoteNumbering(markdown);
    content.innerHTML = withFootnotes(footnotes, () => renderMarkdown(markdown));
    content.dataset.footnoteScope = 'card';
    const notesSection = footnotesSection(footnotes);
    if (notesSection) content.appendChild(notesSection);
    body.replaceChildren(content);
    hydrateObsidian(content);
    hydrateDiagrams(content);
    hydrateCode(content);
    hydrateEmbeds(content);
    hydrateWikiLinks(content);
    void hydrateAttachments(content);
  }

  function chartColours(element) {
    const style = getComputedStyle(element);
    const colours = [];
    for (let i = 1; i <= 8; i += 1) {
      const value = style.getPropertyValue(`--slate-chart-${i}`).trim();
      if (value) colours.push(value);
    }
    return {
      colours: colours.length ? colours : ['#4e79a7', '#f28e2b', '#e15759', '#76b7b2', '#59a14f', '#edc948', '#b07aa1', '#ff9da7'],
      text: style.getPropertyValue('--text-muted').trim() || '#666',
      grid: style.getPropertyValue('--border').trim() || '#ddd',
      surface: style.getPropertyValue('--panel').trim() || '#fff',
    };
  }

  function chartsUrl() {
    if (state.chartsUrl) return state.chartsUrl;
    try {
      return new URL('charts/charts.js', SCRIPT_URL || location.href).href;
    } catch {
      return 'charts/charts.js';
    }
  }

  function loadCharts() {
    chartsModule ??= import(/* webpackIgnore: true */ chartsUrl()).catch(error => {
      chartsModule = null;
      throw new Error(`Charts could not be loaded (${chartsUrl()}): ${error.message || error}`);
    });
    return chartsModule;
  }

  function openCardFile(file) {
    if (file && typeof state.cardHost?.open === 'function') state.cardHost.open(file);
  }

  function cardFileLink(text, file) {
    const link = document.createElement('a');
    link.href = '#';
    link.className = 'slate-card-link';
    link.textContent = text;
    link.addEventListener('click', event => {
      event.preventDefault();
      openCardFile(file);
    });
    return link;
  }

  async function drawQueryCard(element, card, result) {
    const body = cardBody(element);
    if (!body) return;
    const groups = result.groups || [];
    const rows = result.rows || [];
    const more = result.truncated ? 'More than shown.' : '';
    if (card.show === 'count') {
      const number = document.createElement('div');
      number.className = 'slate-card-number';
      number.textContent = formatNumber(result.value);
      const parts = [number];
      if (groups.length) parts.push(groupTable(groups, card));
      body.replaceChildren(...parts);
      return;
    }
    if (card.show === 'list') {
      if (!rows.length && !groups.length) return showCardMessage(element, 'Nothing to show.');
      const list = document.createElement('ul');
      list.className = 'slate-card-list';
      if (groups.length) {
        groups.forEach(g => {
          const item = document.createElement('li');
          item.textContent = `${g.group}: ${formatNumber(g.value)}`;
          list.append(item);
        });
      } else {
        const column = cardColumns(card, result)[0] || 'name';
        rows.forEach(row => {
          const item = document.createElement('li');
          const text = row.values[column] || row.values.name || row.file || '';
          item.append(row.file && !row.line ? cardFileLink(text, row.file) : document.createTextNode(text));
          list.append(item);
        });
      }
      body.replaceChildren(list);
      if (more) body.append(cardNote(more));
      return;
    }
    if (card.show === 'table') {
      if (!rows.length && !groups.length) return showCardMessage(element, 'Nothing to show.');
      body.replaceChildren(groups.length ? groupTable(groups, card) : rowTable(rows, cardColumns(card, result)));
      if (more) body.append(cardNote(more));
      return;
    }
    // pie, bar, line
    if (!groups.length) return showCardMessage(element, 'Nothing to show.');
    let charts;
    try {
      charts = await loadCharts();
    } catch (error) {
      body.replaceChildren(groupTable(groups, card), cardNote(error.message));
      return;
    }
    if (!element.isConnected) return;
    const frame = document.createElement('div');
    frame.className = 'slate-card-chart';
    const canvas = document.createElement('canvas');
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', `${card.title || card.show}: ${groups.map(g => `${g.group} ${formatNumber(g.value)}`).join(', ')}`);
    frame.append(canvas);
    body.replaceChildren(frame);
    if (more) body.append(cardNote(more));
    const palette = chartColours(element);
    // A pie has eight colours, never repeated: past eight slices the smallest share one, Other
    // (a count or sum adds up; for avg, min or max only the eight largest are drawn).
    let slices = groups;
    if (card.show === 'pie' && groups.length > 8) {
      const adds = !/^(avg|min|max)\b/.test(result.measure || '');
      slices = [...groups].sort((a, b) => b.value - a.value).slice(0, adds ? 7 : 8);
      if (adds) slices.push({ group: 'Other', value: groups.filter(g => !slices.includes(g)).reduce((sum, g) => sum + g.value, 0) });
    }
    charts.drawChart(canvas, {
      kind: card.show,
      labels: slices.map(g => g.group),
      values: slices.map(g => g.value),
      label: result.measure || 'count',
      ...palette,
    });
  }

  function cardNote(text) {
    const note = document.createElement('div');
    note.className = 'slate-card-note';
    note.textContent = text;
    return note;
  }

  function groupTable(groups, card) {
    const table = document.createElement('table');
    table.className = 'slate-card-table';
    const head = table.createTHead().insertRow();
    for (const name of [card.query.group || 'group', card.query.measure || 'count']) {
      const th = document.createElement('th');
      th.textContent = name;
      head.append(th);
    }
    const tbody = table.createTBody();
    groups.forEach(g => {
      const tr = tbody.insertRow();
      tr.insertCell().textContent = g.group;
      const cell = tr.insertCell();
      cell.textContent = formatNumber(g.value);
      cell.className = 'is-number';
    });
    return table;
  }

  function rowTable(rows, columns) {
    const table = document.createElement('table');
    table.className = 'slate-card-table';
    const head = table.createTHead().insertRow();
    const tbody = table.createTBody();
    let sorted = { column: '', descending: false };
    const fill = list => {
      tbody.replaceChildren();
      list.forEach(row => {
        const tr = tbody.insertRow();
        columns.forEach((column, i) => {
          const cell = tr.insertCell();
          const text = row.values[column] ?? '';
          if (i === 0 && row.file && !row.line) cell.append(cardFileLink(text || row.values.name || row.file, row.file));
          else cell.textContent = text;
        });
      });
    };
    columns.forEach(column => {
      const th = document.createElement('th');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'slate-card-sort';
      button.textContent = column;
      button.addEventListener('click', () => {
        sorted = { column, descending: sorted.column === column ? !sorted.descending : false };
        head.querySelectorAll('th').forEach(h => h.removeAttribute('aria-sort'));
        th.setAttribute('aria-sort', sorted.descending ? 'descending' : 'ascending');
        fill(sortRows(rows, column, sorted.descending));
      });
      th.append(button);
      head.append(th);
    });
    fill(rows);
    return table;
  }

  // A grid card (Slate 0.30.0): a table to browse a page at a time, with sorting, a search box and
  // filters. Its view (page, sort, search, filters) lives on the element, so a refresh keeps it. A
  // sql grid asks the host for each page (page in the query; Metatrash does it with SQL); a source
  // grid gets its rows once per refresh and pages them here.
  const gridViews = new WeakMap();

  function gridView(element, card) {
    let view = gridViews.get(element);
    if (!view) {
      view = { offset: 0, sort: '', desc: false, search: '', filters: {}, choices: {}, rows: null, built: false };
      for (const c of card.grid.filters) view.filters[c] = '';
      gridViews.set(element, view);
    }
    return view;
  }

  async function gridData(card, host, view) {
    const size = card.grid.pageSize;
    if (card.query.sql) {
      const page = { size, offset: view.offset, sort: view.sort, desc: view.desc, search: view.search, columns: card.grid.search, filters: Object.fromEntries(Object.entries(view.filters).filter(([, v]) => v !== '')) };
      const result = await host.query({ ...card.query, today: cardContext()['@today'], page });
      for (const c of card.grid.filters) {
        if (view.choices[c]) continue;
        const values = await host.query({ ...card.query, today: cardContext()['@today'], page: { values: c } });
        view.choices[c] = (values.rows || []).map(r => String(Object.values(r.values)[0] ?? '')).filter(v => v !== '');
      }
      return { fields: result.fields || [], rows: result.rows || [], total: Number(result.total ?? (result.rows || []).length), more: '' };
    }
    if (!view.rows || view.stale) {
      const result = await host.query({ ...card.query, today: cardContext()['@today'] });
      view.rows = result.rows || [];
      view.fields = cardColumns(card, result);
      view.truncated = Boolean(result.truncated);
      view.stale = false;
      for (const c of card.grid.filters) view.choices[c] = gridValues(view.rows, c);
    }
    const page = gridPage(view.rows, { search: view.search, searchColumns: card.grid.search, filters: view.filters, sort: view.sort, desc: view.desc, offset: view.offset, size });
    return { fields: view.fields, rows: page.rows, total: page.total, more: view.truncated ? `Only the first ${view.rows.length} rows; use sql: for all of them.` : '' };
  }

  async function loadGridCard(element, card, host, stale) {
    const view = gridView(element, card);
    view.stale = true;
    await drawGrid(element, card, host, stale);
  }

  async function drawGrid(element, card, host, stale = () => !element.isConnected) {
    const view = gridView(element, card);
    const body = cardBody(element);
    if (!body) return;
    const data = await gridData(card, host, view);
    if (stale()) return;
    // A page past the end (rows removed, a new filter) goes back to the first.
    if (!data.rows.length && view.offset > 0) {
      view.offset = 0;
      return drawGrid(element, card, host, stale);
    }
    element.dataset.cardCount = String(data.total);
    element.dataset.cardLoaded = String(Date.now());
    if (!applyCardCondition(element)) return;
    const redraw = () => {
      drawGrid(element, card, host).catch(error => showCardMessage(element, error?.message || String(error), 'error'));
    };
    let tools = body.querySelector(':scope > .slate-grid-tools');
    if (!tools && (card.grid.search.length || card.grid.filters.length)) {
      tools = document.createElement('div');
      tools.className = 'slate-grid-tools';
      if (card.grid.search.length) {
        const search = document.createElement('input');
        search.type = 'search';
        search.className = 'slate-grid-search';
        search.placeholder = 'Search';
        search.setAttribute('aria-label', `Search ${card.grid.search.join(', ')}`);
        let timer = null;
        search.addEventListener('input', () => {
          clearTimeout(timer);
          timer = setTimeout(() => {
            view.search = search.value;
            view.offset = 0;
            redraw();
          }, 300);
        });
        tools.append(search);
      }
      for (const column of card.grid.filters) {
        const select = document.createElement('select');
        select.className = 'slate-grid-filter';
        select.dataset.column = column;
        select.setAttribute('aria-label', `Filter by ${column}`);
        select.addEventListener('change', () => {
          view.filters[column] = select.value;
          view.offset = 0;
          redraw();
        });
        tools.append(select);
      }
    }
    // Filter choices, kept as chosen.
    for (const select of tools?.querySelectorAll('.slate-grid-filter') ?? []) {
      const column = select.dataset.column;
      const options = [['', `${column}: any`], ...(view.choices[column] || []).map(v => [v, v])];
      if (select.options.length !== options.length) {
        select.replaceChildren(...options.map(([value, label]) => {
          const option = document.createElement('option');
          option.value = value;
          option.textContent = label;
          return option;
        }));
      }
      select.value = view.filters[column] || '';
    }
    const parts = tools ? [tools] : [];
    if (!data.rows.length) {
      const message = document.createElement('div');
      message.className = 'slate-card-message';
      message.textContent = view.search || Object.values(view.filters).some(Boolean) ? 'Nothing matches.' : 'Nothing to show.';
      parts.push(message);
    } else {
      if (card.grid.edit && !view.propertyInfo && typeof host.properties === 'function' && typeof host.setProperties === 'function') {
        // Types the folder's template declares, asked once per grid.
        view.propertyInfo = await Promise.resolve(host.properties(card.source)).catch(() => ({ declared: [], used: [] })) || { declared: [], used: [] };
        if (stale()) return;
      }
      parts.push(gridTable(card, data, view, redraw, host));
    }
    const size = card.grid.pageSize;
    if (data.total > size || view.offset > 0) {
      const pager = document.createElement('div');
      pager.className = 'slate-grid-pager';
      const first = data.rows.length ? view.offset + 1 : 0;
      const status = document.createElement('span');
      status.textContent = `${formatNumber(first)} to ${formatNumber(view.offset + data.rows.length)} of ${formatNumber(data.total)}`;
      const button = (label, offset, disabled) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'slate-grid-page';
        b.textContent = label;
        b.disabled = disabled;
        b.addEventListener('click', () => {
          view.offset = offset;
          redraw();
        });
        return b;
      };
      const last = Math.max(0, Math.floor((data.total - 1) / size) * size);
      pager.append(
        button('First', 0, view.offset === 0),
        button('Previous', Math.max(0, view.offset - size), view.offset === 0),
        status,
        button('Next', view.offset + size, view.offset + size >= data.total),
        button('Last', last, view.offset >= last),
      );
      parts.push(pager);
    }
    if (data.more) parts.push(cardNote(data.more));
    // The search box stays where it is (0.37.0): taking it out and putting it back, as
    // replaceChildren did, lost its focus after the first pause in typing.
    if (tools && tools.parentNode === body) {
      for (const node of [...body.childNodes]) if (node !== tools) node.remove();
      body.append(...parts.filter(p => p !== tools));
    } else {
      body.replaceChildren(...parts);
    }
  }

  // Columns a grid never edits: what Metatrash adds to each row, not the note's front matter.
  const GRID_FIXED_COLUMNS = new Set(['file', 'folder', 'name', 'line']);

  /** How a grid cell edits (0.36.0): { type, options } from the template, or null when it doesn't. */
  function gridCellEditing(card, view, column, host) {
    if (!card.grid.edit || typeof host?.setProperties !== 'function') return null;
    const declared = (view.propertyInfo?.declared || []).find(p => p.name === column);
    if (declared) return declared.readOnly ? null : declared;
    if (GRID_FIXED_COLUMNS.has(column)) return null;
    const used = (view.propertyInfo?.used || []).find(p => p.name === column);
    return { name: column, type: used?.type || 'text' };
  }

  /** Opens an editor in a grid cell; saving writes the note's front matter through the host. */
  function editGridCell(cell, row, column, editing, view, redraw, host) {
    if (cell.querySelector('.slate-grid-cell-editor')) return;
    const before = String(row.values[column] ?? '');
    const save = async value => {
      const written = typedValue(editing.type === 'choice' ? 'text' : editing.type, value);
      const shown = Array.isArray(written) ? written.join(', ') : String(written);
      if (shown === before) { redraw(); return; }
      // Shown at once (0.37.0), so a quick second click starts from the new value; the host
      // saves one change to a note after another. A refusal puts the old value back.
      row.values[column] = shown;
      cell.textContent = shown;
      cell.classList.add('is-saving');
      try {
        await host.setProperties(row.file, { [column]: written });
        view.stale = true;
      } catch (error) {
        if (row.values[column] === shown) row.values[column] = before;
        showToast(error?.message || String(error), true);
      }
      redraw();
    };
    if (editing.type === 'tick') {
      // A tick flips at once.
      save(!/^(true|yes)$/i.test(before.trim()));
      return;
    }
    let input;
    if (editing.type === 'choice') {
      input = document.createElement('select');
      const options = ['', ...(editing.options || [])];
      if (before && !options.includes(before)) options.push(before);
      for (const o of options) {
        const option = document.createElement('option');
        option.value = o;
        option.textContent = o || '—';
        input.append(option);
      }
    } else {
      input = document.createElement('input');
      input.type = editing.type === 'date' && /^(\d{4}-\d{2}-\d{2})?$/.test(before) ? 'date'
        : editing.type === 'number' && /^([+-]?(\d+\.?\d*|\.\d+))?$/.test(before) ? 'number' : 'text';
      if (input.type === 'number') input.step = 'any';
    }
    input.className = 'slate-grid-cell-editor';
    input.value = before;
    input.setAttribute('aria-label', `${column} of ${row.values.name || row.file}`);
    let finished = false;
    const finish = keep => {
      if (finished) return;
      finished = true;
      if (keep) save(input.value);
      else redraw();
    };
    input.addEventListener('keydown', event => {
      if (event.key === 'Enter') { event.preventDefault(); finish(true); }
      if (event.key === 'Escape') { event.preventDefault(); finish(false); }
    });
    input.addEventListener('blur', () => finish(true));
    if (input.tagName === 'SELECT') input.addEventListener('change', () => finish(true));
    cell.replaceChildren(input);
    input.focus();
  }

  function gridTable(card, data, view, redraw, host) {
    const table = document.createElement('table');
    table.className = 'slate-card-table slate-grid-table';
    const head = table.createTHead().insertRow();
    for (const column of data.fields) {
      const th = document.createElement('th');
      if (view.sort === column) th.setAttribute('aria-sort', view.desc ? 'descending' : 'ascending');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'slate-card-sort';
      button.textContent = column;
      button.addEventListener('click', () => {
        view.desc = view.sort === column ? !view.desc : false;
        view.sort = column;
        view.offset = 0;
        redraw();
      });
      th.append(button);
      head.append(th);
    }
    const tbody = table.createTBody();
    for (const row of data.rows) {
      const tr = tbody.insertRow();
      data.fields.forEach((column, i) => {
        const cell = tr.insertCell();
        const text = row.values[column] ?? '';
        if (i === 0 && row.file && !row.line) cell.append(cardFileLink(text || row.values.name || row.file, row.file));
        else cell.textContent = text;
        if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(String(text).trim())) cell.className = 'is-number';
        // An editable grid (0.36.0): a click edits the cell, Enter or leaving it saves.
        const editing = !(i === 0 && row.file && !row.line) && row.file && !row.line ? gridCellEditing(card, view, column, host) : null;
        if (editing) {
          cell.classList.add('is-editable');
          cell.tabIndex = 0;
          cell.title = editing.type === 'tick' ? 'Click to tick or untick' : 'Click to edit';
          const open = () => editGridCell(cell, row, column, editing, view, redraw, host);
          cell.addEventListener('click', event => { if (!event.target.closest('a, input, select')) open(); });
          cell.addEventListener('keydown', event => { if ((event.key === 'Enter' || event.key === 'F2') && event.target === cell) { event.preventDefault(); open(); } });
        }
      });
    }
    const frame = document.createElement('div');
    frame.className = 'slate-grid-frame';
    frame.append(table);
    return frame;
  }

  // A form card: a file with fields is a form, sent as from its own page; one without is a notice
  // the person acknowledges. Either is done once for its text as it is now (@done).
  async function loadFormCard(element, card, host, stale) {
    const [status] = await host.notices([card.source]);
    const file = await host.read(card.source);
    if (stale()) return;
    if (!status || status.kind === 'missing') throw new Error(`${card.source} is not in this space.`);
    element.dataset.cardDone = status.done ? 'true' : 'false';
    element.dataset.cardLoaded = String(Date.now());
    if (!applyCardCondition(element)) return;
    const body = cardBody(element);
    if (!body) return;
    const actions = document.createElement('div');
    actions.className = 'slate-card-actions';
    const statusLine = document.createElement('span');
    statusLine.className = 'slate-card-status';
    statusLine.setAttribute('role', 'status');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'slate-card-button';
    actions.append(button, statusLine);
    const finished = text => {
      element.dataset.cardDone = 'true';
      if (applyCardCondition(element)) {
        button.hidden = true;
        statusLine.textContent = text;
        statusLine.dataset.kind = 'done';
      }
    };
    if (status.kind === 'notice') {
      const content = document.createElement('div');
      content.className = 'slate-card-markdown markdown-body';
      const { body: text } = splitNoticeText(file.text);
      content.innerHTML = renderMarkdown(text.replace(/^```\s*card\b/gim, '```text'));
      body.replaceChildren(content, actions);
      hydrateWikiLinks(content);
      button.textContent = 'Acknowledge';
      if (status.done) {
        button.hidden = true;
        statusLine.textContent = '✓ Acknowledged';
        statusLine.dataset.kind = 'done';
      }
      button.addEventListener('click', async () => {
        button.disabled = true;
        statusLine.textContent = '';
        try {
          await host.acknowledge(card.source, status.blob);
          finished('✓ Acknowledged');
        } catch (error) {
          statusLine.textContent = error?.message || String(error);
          statusLine.dataset.kind = 'error';
        } finally {
          button.disabled = false;
        }
      });
      return;
    }
    const form = parseForm(file.text);
    if (!form || form.error) throw new Error(form?.error || `${card.source} is not a form.`);
    const pane = document.createElement('div');
    pane.className = 'slate-card-form';
    body.replaceChildren(pane, actions);
    button.textContent = 'Send';
    const fill = {
      form, answers: {}, problems: new Map(), generation: 0, uid: uuid().slice(0, 8), busy: false, inPreview: true, readOnly: false,
      person: host.person ? { name: String(host.person.name || ''), email: String(host.person.email || '') } : {},
      serverFills: new Set(), hiddenKey: '', pane, statusEl: statusLine, submitEl: button, card: true,
    };
    setFillAnswers({}, fill);
    pane.addEventListener('input', event => handleFillInput(event, fill));
    pane.addEventListener('change', event => handleFillInput(event, fill));
    pane.addEventListener('click', event => handlePhotoClick(event, fill));
    if (status.done) statusLine.textContent = '✓ Sent. You can send it again.';
    button.addEventListener('click', async () => {
      if (fill.busy) return;
      const problems = checkFill({}, fill);
      if (problems.length) {
        setFillStatus(problems.length === 1 ? '1 answer needs fixing.' : `${problems.length} answers need fixing.`, { kind: 'error' }, fill);
        return;
      }
      setFillStatus('Sending…', { busy: true }, fill);
      try {
        const sent = await host.submit(card.source, submitAnswers(fill));
        if (sent?.problems?.length) {
          const unknown = setFillProblems(sent.problems, fill);
          setFillStatus(sent.message || (unknown[0]?.message ?? 'Some answers need fixing.'), { kind: 'error', busy: false }, fill);
          return;
        }
        setFillStatus('', { busy: false }, fill);
        setFillAnswers({}, fill);
        await renderFill(fill);
        finished('✓ Sent');
      } catch (error) {
        setFillStatus(error?.message || String(error), { kind: 'error', busy: false }, fill);
      }
    });
    await renderFill(fill);
  }

  /** A notice's text without its front matter. */
  function splitNoticeText(text) {
    const lines = String(text ?? '').replace(/\r\n?/g, '\n').split('\n');
    if (lines[0]?.trimEnd() === '---') {
      const end = lines.findIndex((line, i) => i > 0 && (line.trimEnd() === '---' || line.trimEnd() === '...'));
      if (end > 0) return { body: lines.slice(end + 1).join('\n') };
    }
    return { body: lines.join('\n') };
  }

  // ---- Named embeds (```embed) ----------------------------------------------------------
  // A fenced block with the info string `embed` and a single line naming one of the edition's
  // embeds (edition.embeds) is drawn by that embed. Any other name, or more than one line, stays
  // an ordinary code block, so a document can only place content compiled into the build.

  // An older edition file without `embeds` has none.
  const editionEmbeds = edition.embeds || {};

  function embedLanguage(info) {
    return String(info || '').trim().split(/\s+/)[0].toLowerCase() === 'embed';
  }

  /** The edition embed a fenced block names (`info` its info string, `code` its lines), or null. */
  function embedName(info, code) {
    if (!embedLanguage(info)) return null;
    const lines = code.filter(line => line.trim());
    if (lines.length !== 1) return null;
    const name = lines[0].trim().toLowerCase();
    return /^[a-z0-9][a-z0-9-]{0,63}$/.test(name) && Object.hasOwn(editionEmbeds, name) ? name : null;
  }

  function embedHtml(name) {
    const label = String(editionEmbeds[name].label || name);
    return `<div class="slate-embed" data-embed="${escapeAttribute(name)}" role="group" aria-label="${escapeAttribute(label)}">`
      + `<div class="slate-embed-content"><pre class="slate-diagram-pending"><code>${escapeHtml(name)}</code></pre></div></div>`;
  }

  /** Starts the embeds under `root` that haven't started. Each embed stops its own work once it leaves the page. */
  function hydrateEmbeds(root = el.previewPane) {
    for (const element of root?.querySelectorAll('.slate-embed:not([data-embed-started])') ?? []) {
      element.dataset.embedStarted = 'true';
      const embed = Object.hasOwn(editionEmbeds, element.dataset.embed) ? editionEmbeds[element.dataset.embed] : null;
      const content = element.querySelector('.slate-embed-content');
      if (!embed || !content) continue;
      try {
        content.replaceChildren();
        embed.mount(content);
      } catch (error) {
        console.error(`Slate: the ${element.dataset.embed} embed failed`, error);
        const code = document.createElement('pre');
        code.className = 'slate-diagram-pending';
        code.textContent = element.dataset.embed;
        content.replaceChildren(code);
      }
    }
  }

  // ---- Obsidian Markdown (0.33.0) -------------------------------------------------------------
  // Callouts, footnotes, maths, embeds, heading and block links and tags. The syntax is read in
  // markdown-extras.js, the same way for Edit, Source and Preview; here it is drawn. Maths comes
  // from maths/ next to slate.js (KaTeX), loaded the first time a document has some.

  // Callout icons: Slate's own line drawings (24 x 24, in the callout's colour).
  const CALLOUT_ICONS = {
    note: 'M4 20h4L19 9l-4-4L4 16z M14 6l4 4',
    abstract: 'M8 4h8v3H8z M7 5.5H5V21h14V5.5h-2 M9 12h6 M9 16h4',
    info: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z M12 11v6 M12 7.5h.01',
    todo: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z M8 12.5l2.8 2.8L16 9.5',
    tip: 'M9 18h6 M10 21h4 M12 3a6 6 0 0 0-3.6 10.8c.7.5 1.1 1.3 1.1 2.2h5c0-.9.4-1.7 1.1-2.2A6 6 0 0 0 12 3z',
    important: 'M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6l-5.4 2.9 1.2-6-4.5-4.2 6.1-.7z',
    success: 'M5 12.5l4.5 4.5L19 7.5',
    question: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z M9.6 9.4a2.5 2.5 0 1 1 3.4 2.4c-.6.3-1 .9-1 1.6v.6 M12 17h.01',
    warning: 'M12 4L2.5 20h19z M12 10v4.5 M12 17.5h.01',
    caution: 'M8.5 3h7L21 8.5v7L15.5 21h-7L3 15.5v-7z M12 8v5 M12 16.5h.01',
    failure: 'M6 6l12 12 M18 6L6 18',
    danger: 'M13 2L4 14h7l-1 8 9-12h-7z',
    bug: 'M8 10a4 4 0 0 1 8 0v4a4 4 0 0 1-8 0z M12 10v8 M4 11h4 M16 11h4 M4 16h4 M16 16h4 M9.5 6.5L8 4 M14.5 6.5L16 4',
    example: 'M9 6h11 M9 12h11 M9 18h11 M4.5 6h.01 M4.5 12h.01 M4.5 18h.01',
    quote: 'M5 18c2-1 3-3 3-6V7H4v5h4 M15 18c2-1 3-3 3-6V7h-4v5h4',
  };

  /** A callout (see parseCallout) around `body` (HTML). One that folds is a <details>. */
  function calloutHtml(callout, body) {
    const icon = `<svg class="slate-callout-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${CALLOUT_ICONS[callout.kind] || CALLOUT_ICONS.note}"></path></svg>`;
    const title = `${icon}<span class="slate-callout-title-text">${inlineMarkdown(callout.title)}</span>`;
    const attributes = `class="slate-callout" data-callout="${escapeAttribute(callout.kind)}" data-callout-type="${escapeAttribute(callout.type)}"`;
    const content = body.trim() ? `<div class="slate-callout-content">${body}</div>` : '';
    if (callout.fold) {
      return `<details ${attributes} data-callout-fold="${callout.fold}"${callout.fold === 'open' ? ' open' : ''}>`
        + `<summary class="slate-callout-title">${title}</summary>${content}</details>`;
    }
    return `<div ${attributes} role="note"><div class="slate-callout-title">${title}</div>${content}</div>`;
  }

  /** Draws what Obsidian Markdown needs drawn after the HTML is in place: maths and embeds. */
  function hydrateObsidian(root) {
    if (!root) return;
    hydrateMaths(root);
    hydrateWikiEmbeds(root);
    hydrateNoteEmbeds(root);
    hydrateBoardEmbeds(root);
  }

  /**
   * ![[Board.canvas]] and ![[Books.base]] (0.39.0). A board: wikiHost.canvas(element, name, { editable })
   * draws it and gives back a function that takes it away (called when the element leaves the page).
   * A base: wikiHost.read(name) gives its text, drawn as its cards.
   */
  function hydrateBoardEmbeds(root) {
    for (const element of root?.querySelectorAll?.('.slate-canvas-embed:not([data-embed-started]), .slate-base-embed:not([data-embed-started]), .slate-drawing-embed:not([data-embed-started])') ?? []) {
      element.dataset.embedStarted = 'true';
      void drawBoardEmbed(element);
    }
  }

  async function drawBoardEmbed(element) {
    const kind = element.dataset.embedKind;
    const content = element.querySelector(`:scope > .slate-${kind}-embed-content`);
    const name = element.dataset.noteName || '';
    const host = state.wikiHost;
    if (!content) return;
    const say = text => { content.innerHTML = `<p class="slate-note-embed-note">${escapeHtml(text)}</p>`; };
    if (kind === 'canvas' || kind === 'drawing') {
      // A drawing (0.42.0): wikiHost.drawing, the same way as a board.
      const draw = kind === 'canvas' ? host?.canvas : host?.drawing;
      if (typeof draw !== 'function') { element.classList.add('is-link-only'); return; }
      try {
        const stop = await draw.call(host, content, name, { editable: !state.readOnly && !state.changes && !state.fill });
        if (typeof stop === 'function') watchRemoval(element, stop);
      } catch (error) {
        say(error?.message || `Can't show ${name}.`);
      }
      return;
    }
    if (typeof host?.read !== 'function') { element.classList.add('is-link-only'); return; }
    say('Loading…');
    let text = null;
    try {
      text = await host.read(name);
    } catch (error) {
      console.warn(error);
    }
    if (typeof text !== 'string') return say(`Can't show ${name}.`);
    content.innerHTML = baseHtml(text, { title: name.replace(/^.*\//, '').replace(/\.base$/i, ''), file: name });
    hydrateCards(content);
  }

  /** Calls `stop` once `element` has left the page (a re-render, Edit redrawing a widget). */
  function watchRemoval(element, stop) {
    let done = false;
    let seen = element.isConnected;
    const observer = new MutationObserver(() => {
      if (element.isConnected) { seen = true; return; }
      // Edit builds a widget before it is on the page: only a board that was shown is taken away.
      if (done || !seen) return;
      done = true;
      observer.disconnect();
      try { stop(); } catch (error) { console.warn(error); }
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  // ---- Footnotes ----
  // A render numbers footnotes as it draws them (footnoteNumbering), so the numbers follow the
  // order the text first refers to them; Edit's tables and callouts use the numbers of a scan of
  // the whole document (fixedFootnotes). Preview lists the notes at the end (footnotesSection).

  let footnoteRender = null;

  function footnoteNumbering(markdown) {
    const { definitions } = scanFootnotes(markdown);
    const numbers = new Map();
    const notes = [];
    return {
      notes,
      number(label) {
        const key = footnoteKey(label);
        if (numbers.has(key)) return numbers.get(key);
        const definition = definitions.get(key);
        if (!definition) return 0;
        notes.push({ number: notes.length + 1, text: definition.text, line: definition.line, inline: false });
        numbers.set(key, notes.length);
        return notes.length;
      },
      inline(text) {
        notes.push({ number: notes.length + 1, text, line: -1, inline: true });
        return notes.length;
      },
    };
  }

  function fixedFootnotes(scan) {
    if (!scan) return null;
    return {
      notes: scan.notes,
      number: label => scan.numbers.get(footnoteKey(label)) || 0,
      inline: text => scan.inlineByText.get(text) || 0,
    };
  }

  function withFootnotes(context, render) {
    const saved = footnoteRender;
    footnoteRender = context;
    try {
      return render();
    } finally {
      footnoteRender = saved;
    }
  }

  function footnoteNumber(label) {
    return footnoteRender?.number(label) || 0;
  }

  function footnoteInline(text) {
    return footnoteRender?.inline(text) || 0;
  }

  /** A footnote's text for a tooltip: one line, at most 300 characters. */
  function footnoteTitle(number) {
    const note = footnoteRender?.notes.find(item => item.number === number);
    const plain = String(note?.text ?? '').replace(/\s+/g, ' ').trim();
    return plain.length > 300 ? `${plain.slice(0, 299)}…` : plain;
  }

  function footnoteRefHtml(number) {
    const title = footnoteTitle(number);
    return `<sup class="slate-footnote-ref"><a href="#" data-footnote="${number}"${title ? ` title="${escapeAttribute(title)}"` : ''} aria-label="Footnote ${number}">${number}</a></sup>`;
  }

  /** Preview's list of footnotes, for the end of the document; null when it has none. */
  function footnotesSection(context) {
    if (!context?.notes.length) return null;
    const section = document.createElement('section');
    section.className = 'slate-footnotes';
    section.setAttribute('aria-label', 'Footnotes');
    const list = document.createElement('ol');
    withFootnotes(context, () => {
      // A note may refer to another, which joins the end of the list.
      for (let index = 0; index < context.notes.length; index += 1) {
        const note = context.notes[index];
        const item = document.createElement('li');
        item.dataset.footnote = String(note.number);
        item.innerHTML = note.inline ? `<p>${inlineMarkdown(note.text)}</p>` : renderMarkdown(note.text);
        const back = document.createElement('a');
        back.href = '#';
        back.className = 'slate-footnote-back';
        back.dataset.footnoteBack = String(note.number);
        back.title = 'Back to the text';
        back.setAttribute('aria-label', `Back to footnote ${note.number} in the text`);
        back.textContent = '↩';
        const last = item.lastElementChild;
        (last?.tagName === 'P' ? last : item).append(' ', back);
        list.appendChild(item);
      }
    });
    section.appendChild(list);
    return section;
  }

  /** The Footnotes entry for Document navigation: { count, line }, or null when there are none. */
  function footnoteOutline(markdown) {
    const scan = scanFootnotes(markdown);
    if (!scan.notes.length) return null;
    return { count: scan.notes.length, line: scan.firstDefinitionLine >= 0 ? scan.firstDefinitionLine : scan.notes[0].line };
  }

  /** Shows the footnotes: in Preview the list at the end; in Edit and Source where they are written. */
  function revealFootnotes() {
    if (state.editorMode === 'edit') {
      const line = state.outline.footnotes?.line ?? -1;
      if (line >= 0) revealLine(line);
      return;
    }
    const section = el.previewPane?.querySelector(':scope > .slate-footnotes');
    if (!section) return;
    scrollPreviewElementIntoView(section, { behavior: 'smooth', block: 'start' });
    flashElement(section);
  }

  /** Scrolls a pane (Preview, Changes or a form) to show `target` a third of the way down, and flashes it. */
  function showInPane(pane, target) {
    if (!pane || !target || !pane.contains(target)) return;
    const paneRect = pane.getBoundingClientRect();
    const targetRect = target.getBoundingClientRect();
    pane.scrollTo({ top: Math.max(0, pane.scrollTop + targetRect.top - paneRect.top - paneRect.height / 3), behavior: 'smooth' });
    flashElement(target);
  }

  function flashElement(element) {
    element.classList.remove('slate-flash');
    requestAnimationFrame(() => {
      element.classList.add('slate-flash');
      setTimeout(() => element.classList.remove('slate-flash'), 900);
    });
  }

  // ---- Maths ----

  let mathsModule = null;

  function mathsUrl() {
    if (state.mathsUrl) return state.mathsUrl;
    try {
      return new URL('maths/maths.js', SCRIPT_URL || location.href).href;
    } catch {
      return 'maths/maths.js';
    }
  }

  /** Maths waiting for KaTeX: its TeX shows as code until then (and if KaTeX can't load). */
  function mathsHtml(tex, display, tag = 'span') {
    return `<${tag} class="slate-maths${display ? ' slate-maths-display' : ''}" data-maths="${display ? 'display' : 'inline'}" data-tex="${escapeAttribute(tex)}"><code>${escapeHtml(tex)}</code></${tag}>`;
  }

  function createMathsElement(tex, display) {
    const holder = document.createElement('span');
    holder.innerHTML = mathsHtml(tex, display);
    return holder.firstChild;
  }

  /** The stylesheet KaTeX's drawing needs (its fonts are inside it), added to the page once. */
  function ensureMathsCss() {
    const page = ownerDocument || document;
    if (page.querySelector('link[data-slate-maths]')) return;
    const link = page.createElement('link');
    link.rel = 'stylesheet';
    try {
      link.href = new URL('maths.css', new URL(mathsUrl(), location.href)).href;
    } catch {
      link.href = 'maths/maths.css';
    }
    link.dataset.slateMaths = 'true';
    page.head?.appendChild(link);
  }

  function loadMaths() {
    ensureMathsCss();
    mathsModule ??= import(/* webpackIgnore: true */ mathsUrl()).catch(error => {
      mathsModule = null;
      throw new Error(`Maths could not be loaded (${mathsUrl()}): ${error.message || error}`);
    });
    return mathsModule;
  }

  /** Draws one maths element (its <code> holds the TeX until then). */
  function drawMaths(element) {
    if (!element || element.dataset.mathsDrawn) return;
    element.dataset.mathsDrawn = 'pending';
    loadMaths().then(module => {
      const code = element.querySelector(':scope > code');
      if (!code) return;
      const drawn = document.createElement('span');
      drawn.className = 'slate-maths-drawn';
      drawn.innerHTML = module.renderMaths(element.dataset.tex || '', element.dataset.maths === 'display');
      code.replaceWith(drawn);
      element.dataset.mathsDrawn = 'true';
    }).catch(error => {
      element.dataset.mathsDrawn = 'failed';
      element.title = error.message || String(error);
      console.warn(error.message || error);
    });
  }

  function hydrateMaths(root) {
    if (root?.matches?.('.slate-maths')) drawMaths(root);
    root?.querySelectorAll?.('.slate-maths:not([data-maths-drawn])').forEach(drawMaths);
  }

  // ---- Wiki links, embeds and tags ----

  /**
   * The host that finds files named in ![[name]] (setWikiHost): resolve(name, kind) gives the
   * address of a picture, video, sound or PDF, '' when the reader can't open it; read(name) gives a
   * note's Markdown, null when there is no such note or the reader can't open it.
   */
  /** Edit or Source, editable, not showing changes or a form: text may be put in. */
  function canEditSource() {
    return state.editorMode === 'edit' && !state.readOnly && !state.changes && !state.fill;
  }

  /**
   * The host's slash commands (0.35.0): { commands(query) } giving rows { label, detail?,
   * keywords?, text, block? } to list after Slate's own, where text is a string or a function
   * giving one (or a promise of one), put in at the cursor. null takes them away.
   */
  function setSlashHost(host) {
    if (host !== null && host !== undefined && typeof host !== 'object') throw new TypeError('setSlashHost requires an object or null.');
    state.slashHost = host || null;
  }

  function setWikiHost(host) {
    if (host !== null && host !== undefined && typeof host !== 'object') throw new TypeError('setWikiHost requires an object or null.');
    state.wikiHost = host || null;
  }

  /** A wiki link, or a link to an embedded file that isn't drawn: the host opens it. */
  function wikiLinkHtml(link, label) {
    const anchor = link.anchor ? ` data-anchor="${escapeAttribute(link.anchor)}"` : '';
    if (!link.name) {
      // Into this note: Slate follows it (revealAnchor); the host never sees it.
      return `<a href="#" class="slate-anchor-link"${anchor} title="${escapeAttribute(`[[${link.target}]]`)}">${label}</a>`;
    }
    const file = link.kind && link.kind !== 'note' && link.kind !== 'image' ? ` slate-file-embed" data-embed-kind="${escapeAttribute(link.kind)}` : '';
    return `<a href="#" class="wiki-link${file}" data-note-name="${escapeAttribute(link.name)}"${anchor}>${label}</a>`;
  }

  function tagHtml(tag) {
    return `<a href="#" class="slate-tag" data-tag="${escapeAttribute(tag)}">#${escapeHtml(tag)}</a>`;
  }

  /**
   * ![[name]]: a picture, video or sound drawn from the host's address for it; a note's text (or
   * one heading's section, or one block) in a box; a PDF or another file as a link the host opens.
   * `options.inline`: a picture inside a line of text. `options.depth`, `options.chain`: how deep
   * in embedded notes this is, so a note that embeds itself stops.
   */
  function wikiEmbedHtml(embed, options = {}) {
    if (!embed) return '';
    const name = escapeAttribute(embed.name);
    const size = `${embed.width ? ` width="${embed.width}"` : ''}${embed.height ? ` height="${embed.height}"` : ''}`;
    const label = escapeAttribute(embed.caption || embed.name);
    if (embed.kind === 'image') {
      const image = `<img class="slate-wiki-image" data-wiki-src="${name}" data-wiki-kind="image" alt="${label}" title="${label}"${size}>`;
      return options.inline ? image : `<div class="slate-wiki-embed" data-embed-kind="image">${image}</div>`;
    }
    if (embed.kind === 'video' || embed.kind === 'audio') {
      const media = `<${embed.kind} class="slate-wiki-${embed.kind}" data-wiki-src="${name}" data-wiki-kind="${embed.kind}" controls preload="metadata" aria-label="${label}"${embed.kind === 'video' ? size : ''}></${embed.kind}>`;
      return `<div class="slate-wiki-embed" data-embed-kind="${embed.kind}">${media}</div>`;
    }
    if (embed.kind === 'canvas' || embed.kind === 'base' || embed.kind === 'drawing') {
      // A board or a base (0.39.0): the host draws a board (wikiHost.canvas); a base is read
      // (wikiHost.read) and drawn as its cards. Without the host, a link to the file.
      // |300 sets a board's height (300x200: the height is 200).
      // A drawing is at least 500px high (0.42.2): lower, Excalidraw switches to its phone layout.
      const asked = embed.kind !== 'base' ? Math.min(embed.height || embed.width || 0, 2000) : 0;
      const boardHeight = embed.kind === 'drawing' && asked ? Math.max(asked, 500) : asked;
      return `<div class="slate-wiki-embed slate-${embed.kind}-embed" data-embed-kind="${embed.kind}" data-note-name="${name}">`
        + `<div class="slate-${embed.kind}-embed-title">${wikiLinkHtml(embed, escapeHtml(embed.caption || embed.name))}</div>`
        + `<div class="slate-${embed.kind}-embed-content"${boardHeight ? ` style="height:${boardHeight}px"` : ''}></div></div>`;
    }
    if (embed.kind === 'note') {
      const depth = Number(options.depth || 0);
      const chain = (options.chain || []).join('\n');
      return `<div class="slate-wiki-embed slate-note-embed" data-embed-kind="note" data-note-name="${name}"${embed.anchor ? ` data-anchor="${escapeAttribute(embed.anchor)}"` : ''} data-embed-depth="${depth}" data-embed-chain="${escapeAttribute(chain)}">`
        + `<div class="slate-note-embed-title">${wikiLinkHtml(embed, escapeHtml(embed.display))}</div>`
        + '<div class="slate-note-embed-content"></div></div>';
    }
    return `<div class="slate-wiki-embed" data-embed-kind="${embed.kind}">${wikiLinkHtml(embed, escapeHtml(embed.caption || embed.name))}</div>`;
  }

  /** The address of an embedded file: from the host, or (with none) the name as a path from this document. */
  async function wikiEmbedUrl(name, kind) {
    const image = kind === 'image';
    const host = state.wikiHost;
    if (typeof host?.resolve === 'function') {
      let url = '';
      try {
        url = await host.resolve(name, kind);
      } catch (error) {
        console.warn(error);
      }
      return typeof url === 'string' && url ? safeUrl(url, image) : '';
    }
    const safe = safeUrl(String(name).split('/').map(part => encodeURIComponent(part)).join('/'), image);
    return safe ? displayUrl(safe, image ? 'image' : 'link') : '';
  }

  function hydrateWikiEmbeds(root) {
    const elements = [...(root?.querySelectorAll?.('[data-wiki-src]:not([data-wiki-started])') ?? [])];
    if (root?.matches?.('[data-wiki-src]:not([data-wiki-started])')) elements.push(root);
    for (const element of elements) {
      element.dataset.wikiStarted = 'true';
      void wikiEmbedUrl(element.dataset.wikiSrc, element.dataset.wikiKind).then(url => {
        if (url) {
          element.src = url;
          return;
        }
        const missing = document.createElement('span');
        missing.className = 'broken-attachment';
        missing.textContent = `Can't show ${element.dataset.wikiSrc}`;
        element.replaceWith(missing);
      });
    }
  }

  function hydrateNoteEmbeds(root) {
    for (const element of root?.querySelectorAll?.('.slate-note-embed:not([data-embed-started])') ?? []) {
      element.dataset.embedStarted = 'true';
      void drawNoteEmbed(element);
    }
  }

  async function drawNoteEmbed(element) {
    const content = element.querySelector(':scope > .slate-note-embed-content');
    if (!content) return;
    const name = element.dataset.noteName || '';
    const depth = Number(element.dataset.embedDepth || 0);
    const chain = (element.dataset.embedChain || '').split('\n').filter(Boolean);
    const key = headingKey(name);
    const host = state.wikiHost;
    if (typeof host?.read !== 'function') {
      // Without a host to read it, the embed is a link to the note.
      element.classList.add('is-link-only');
      return;
    }
    const say = text => {
      content.innerHTML = `<p class="slate-note-embed-note">${escapeHtml(text)}</p>`;
    };
    if (depth >= 3 || chain.includes(key)) return say('Not shown here: the notes embed each other.');
    say('Loading…');
    let markdown = null;
    try {
      markdown = await host.read(name);
    } catch (error) {
      console.warn(error);
    }
    if (typeof markdown !== 'string') return say('This note can’t be shown.');
    const section = noteSection(markdown, element.dataset.anchor || '');
    if (section === null) return say('That heading or block isn’t in the note.');
    // The embedded part's footnotes are numbered from 1 and listed at its end.
    const footnotes = footnoteNumbering(markdown);
    content.innerHTML = withFootnotes(footnotes, () => renderMarkdown(section, 0, { embedded: true, depth: depth + 1, chain: [...chain, key] }));
    content.dataset.footnoteScope = 'note';
    const notesSection = footnotesSection(footnotes);
    if (notesSection) content.appendChild(notesSection);
    // Another note's text, shown here: its boxes don't tick.
    content.querySelectorAll('.task-checkbox').forEach(checkbox => { checkbox.disabled = true; });
    hydrateObsidian(content);
    hydrateDiagrams(content);
    hydrateCode(content);
    hydrateWikiLinks(content);
  }

  /** The part of a note an anchor names (all of it, less front matter, without one), or null when it isn't there. */
  function noteSection(markdown, anchor) {
    const lines = String(markdown ?? '').replace(/\r\n?/g, '\n').split('\n');
    if (!anchor) {
      const end = lines[0]?.trimEnd() === '---'
        ? lines.findIndex((line, index) => index > 0 && (line.trimEnd() === '---' || line.trimEnd() === '...'))
        : -1;
      return lines.slice(end > 0 ? end + 1 : 0).join('\n');
    }
    const found = findAnchor(lines, anchor);
    return found ? lines.slice(found.line, found.end + 1).join('\n') : null;
  }

  /**
   * Where an anchor points in a document: `#heading` (a heading's text or its slug, any case;
   * `#h1#h2` for a heading under another) or `#^id` (a block ID). { line, end }: the first line and
   * the last line of its section or block; null when it isn't there.
   */
  function findAnchor(markdown, anchor) {
    const lines = Array.isArray(markdown) ? markdown : String(markdown ?? '').replace(/\r\n?/g, '\n').split('\n');
    const target = String(anchor ?? '').trim().replace(/^#/, '').trim();
    if (!target) return null;
    if (target.startsWith('^')) {
      const id = target.slice(1).trim().toLowerCase();
      let found = -1;
      forEachTextLine(lines, (line, index) => {
        if (found === -1 && blockIdOf(line)?.id.toLowerCase() === id) found = index;
      });
      if (found === -1) return null;
      let last = found;
      if (/^\s*\^[A-Za-z0-9-]+\s*$/.test(lines[found])) {
        // An ID on a line of its own names the block above it (a list, quote or table).
        last = found - 1;
        while (last >= 0 && !lines[last].trim()) last -= 1;
        if (last < 0) return null;
        let first = last;
        while (first > 0 && lines[first - 1].trim() && !/^#{1,6}\s/.test(lines[first - 1])) first -= 1;
        return { line: first, end: last };
      }
      // A list item is itself; a paragraph starts after the blank line above it.
      let first = found;
      if (!/^\s*(?:[-+*]|\d+[.)])\s/.test(lines[found])) {
        while (first > 0 && lines[first - 1].trim() && !startsOwnBlock(lines[first - 1]) && !startsOwnBlock(lines[first])) first -= 1;
      }
      return { line: first, end: last };
    }
    const headings = parseDocumentOutline(lines.join('\n')).flat.filter(node => node.source);
    const parts = target.split('#').map(part => part.trim()).filter(Boolean);
    let from = 0;
    let match = null;
    for (const part of parts) {
      const key = headingKey(part);
      const slug = headingSlug(part);
      match = headings.find(node => node.lineIndex >= from && (headingKey(node.title) === key || headingSlug(node.title) === slug));
      if (!match) return null;
      from = match.lineIndex + 1;
    }
    const next = headings.find(node => node.lineIndex > match.lineIndex && node.level <= match.level);
    let end = (next ? next.lineIndex : lines.length) - 1;
    while (end > match.lineIndex && !lines[end].trim()) end -= 1;
    return { line: match.lineIndex, end };
  }

  /** True for a line that starts a block of its own, such as a heading, list item or quote. */
  function startsOwnBlock(line) {
    return /^\s{0,3}(?:#{1,6}\s|>|[-+*]\s|\d+[.)]\s|```|~~~)/.test(line);
  }

  /** Shows where an anchor (#heading, #h1#h2, #^id) points in this document: true when it is there. */
  function revealAnchor(anchor) {
    const found = findAnchor(selectedNote()?.content || '', anchor);
    if (!found) return false;
    revealSourceLine(found.line);
    return true;
  }

  /** Shows a line of the Markdown: Source selects it, Edit scrolls to it, Preview scrolls to its block. */
  function revealSourceLine(lineIndex) {
    if (state.editorMode === 'edit') {
      revealLine(lineIndex);
      return;
    }
    refreshLiveBlockLineIndexes();
    let target = null;
    for (const block of el.previewPane.querySelectorAll(':scope > .live-block[data-line-index]')) {
      if (Number(block.dataset.lineIndex) > lineIndex) break;
      target = block;
    }
    if (!target) return;
    scrollPreviewElementIntoView(target, { behavior: 'smooth', block: 'start' });
    holdPreviewLine(Number(target.dataset.lineIndex));
    target.classList.remove('outline-target');
    requestAnimationFrame(() => {
      target.classList.add('outline-target');
      setTimeout(() => target.classList.remove('outline-target'), 900);
    });
  }

  // ---- Diagrams (```mermaid) -------------------------------------------------------------
  // Drawn by Mermaid, which lives in mermaid/ next to slate.js and is loaded the first time a
  // document has a diagram. Until then (and if it can't load) the block shows its source.

  const DIAGRAM_LANGUAGES = new Set(['mermaid']);
  const diagramCache = new Map();
  let mermaidModule = null;
  let diagramCopies = 0;

  /** The diagram language of a code fence's info string ("mermaid"), or null for ordinary code. */
  function diagramLanguage(info) {
    const language = String(info || '').trim().split(/\s+/)[0].toLowerCase();
    return DIAGRAM_LANGUAGES.has(language) ? language : null;
  }

  function diagramHtml(language, code) {
    return `<div class="slate-diagram" data-diagram="${language}" data-diagram-source="${escapeAttribute(code)}">`
      + DIAGRAM_TOOLS_HTML
      + `<div class="slate-diagram-canvas"><pre class="slate-diagram-pending"><code>${escapeHtml(code)}</code></pre></div></div>`;
  }

  function diagramsUrl() {
    if (state.diagramsUrl) return state.diagramsUrl;
    try {
      return new URL('mermaid/mermaid.js', SCRIPT_URL || location.href).href;
    } catch {
      return 'mermaid/mermaid.js';
    }
  }

  function languagesUrl() {
    if (state.languagesUrl) return state.languagesUrl;
    try {
      return new URL('languages/languages.js', SCRIPT_URL || location.href).href;
    } catch {
      return 'languages/languages.js';
    }
  }

  /** Colours the fenced code blocks under `root` by their language (0.26.0). */
  function hydrateCode(root) {
    if (!root?.querySelector('.slate-code code[data-language]:not([data-coloured])')) return;
    colourCodeBlocks(root, languagesUrl()).catch(error => console.warn(error.message || error));
  }

  /** Colours the code file in the editor by its name's language, once its pack loads (0.26.0). */
  async function applyCodeLanguage() {
    const generation = ++state.codeGeneration;
    state.codeLanguage = null;
    el.markdownEditor.setCodeLanguage(null);
    if (!state.plainText || !state.codeFileName) return;
    let language = null;
    try {
      language = await languageForFile(languagesUrl(), state.codeFileName);
    } catch (error) {
      console.warn(error.message || error);
    }
    if (generation !== state.codeGeneration || !language) return;
    state.codeLanguage = language.name;
    el.markdownEditor.setCodeLanguage(language.support);
  }

  function loadMermaid() {
    mermaidModule ??= import(/* webpackIgnore: true */ diagramsUrl()).catch(error => {
      mermaidModule = null;
      throw new Error(`Diagrams could not be loaded (${diagramsUrl()}): ${error.message || error}`);
    });
    return mermaidModule;
  }

  // Mermaid measures each label as it draws, with the font in DIAGRAM_FONT (src/mermaid-entry.js).
  // If that font is a web font still loading (the site's Inter), the labels are measured in the
  // fallback font and the text overflows its box once the web font arrives (0.26.1).
  const DIAGRAM_FONT = 'Inter, "Segoe UI", system-ui, sans-serif';
  let diagramFontsWait = null;

  /** Waits (at most 3 s) for the diagram font's regular and bold faces, if the page has them. */
  function diagramFontsReady() {
    if (!document.fonts?.load) return Promise.resolve();
    diagramFontsWait ??= Promise.race([
      Promise.all(['400', '700'].map(weight => document.fonts.load(`${weight} 16px ${DIAGRAM_FONT}`))).catch(() => {}),
      new Promise(resolve => setTimeout(resolve, 3000)),
    ]);
    return diagramFontsWait;
  }

  /**
   * Mermaid sizes its labels with style="" attributes (width, line-height, wrapping). A page whose
   * Content-Security-Policy has no style-src 'unsafe-inline' (Metatrash's and Collumii's pages)
   * drops those attributes when the SVG goes in as HTML, though Mermaid measured with them, so
   * labels wrapped and grew taller than their boxes and were cut off. Setting them through the
   * CSSOM is allowed, so they are copied across (0.26.1).
   */
  function applyDiagramStyles(root) {
    for (const element of root?.querySelectorAll('[style]') ?? []) {
      const style = element.getAttribute('style');
      if (style && element.style.cssText !== style) element.style.cssText = style;
    }
  }

  // A host may zoom the whole page with CSS `zoom` (Slate Viewer's Ctrl+wheel on the website sets it
  // on <html>). Mermaid measures labels with getBoundingClientRect, which counts that zoom, so at
  // 90% every box came out 10% too small for its text (0.26.2). Its scratch element (a
  // <div id="d…"> at the end of <body>) is zoomed back to 1 while it measures, by an adopted
  // stylesheet (allowed under a strict CSP), and diagrams are drawn again when the zoom changes.

  /** The page's CSS zoom (on <html> and <body>), 1 when there is none. */
  function pageZoom() {
    let zoom = 1;
    for (const element of [document.documentElement, document.body]) {
      const value = element ? Number.parseFloat(getComputedStyle(element).zoom) : 1;
      if (Number.isFinite(value) && value > 0) zoom *= value;
    }
    return Math.round(zoom * 1000) / 1000;
  }

  let diagramZoomSheet = null;

  function measureUnzoomed(zoom) {
    if (!diagramZoomSheet) {
      if (typeof CSSStyleSheet !== 'function' || !('replaceSync' in CSSStyleSheet.prototype) || !Array.isArray(document.adoptedStyleSheets)) return;
      diagramZoomSheet = new CSSStyleSheet();
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, diagramZoomSheet];
    }
    diagramZoomSheet.replaceSync(zoom === 1 ? '' : `body > [id^="dslate-mermaid-"]{ zoom: ${1 / zoom} !important; }`);
  }

  let watchedZoom = null;

  /** Draws the diagrams again when the page's zoom changes. */
  function watchPageZoom() {
    if (watchedZoom !== null || typeof MutationObserver !== 'function') return;
    watchedZoom = pageZoom();
    const observer = new MutationObserver(() => {
      const zoom = pageZoom();
      if (zoom === watchedZoom) return;
      watchedZoom = zoom;
      closeDiagramOverlay();
      if (mountHost) hydrateDiagrams(mountHost);
    });
    for (const element of [document.documentElement, document.body]) {
      if (element) observer.observe(element, { attributes: true, attributeFilter: ['style', 'class'] });
    }
  }

  function diagramTheme() {
    const theme = mountHost?.dataset.theme;
    return theme === 'dark' || theme === 'paper' ? theme : 'light';
  }

  /** Draws the diagrams under `root` that aren't drawn yet (or were drawn for another theme). */
  async function hydrateDiagrams(root = el.previewPane) {
    const theme = diagramTheme();
    const zoom = pageZoom();
    const drawnAs = `${theme} ${zoom}`;
    const elements = [...(root?.querySelectorAll('.slate-diagram') ?? [])].filter(element => element.dataset.renderedTheme !== drawnAs);
    if (!elements.length) return;
    watchPageZoom();
    let mermaid;
    try {
      [mermaid] = await Promise.all([loadMermaid(), diagramFontsReady()]);
    } catch (error) {
      elements.forEach(element => showDiagramError(element, error.message));
      return;
    }
    for (const element of elements) {
      const source = element.dataset.diagramSource ?? '';
      const key = `${drawnAs}\n${source}`;
      try {
        let drawn = diagramCache.get(key);
        if (!drawn) {
          // Set before each draw: the zoom can change while earlier diagrams draw.
          measureUnzoomed(zoom);
          drawn = await mermaid.render(source, theme);
          diagramCache.set(key, drawn);
          if (diagramCache.size > 60) diagramCache.delete(diagramCache.keys().next().value);
        }
        const canvas = element.querySelector('.slate-diagram-canvas');
        if (!canvas) continue;
        // Each copy gets its own id: the SVG's arrowheads and styles refer to it, and the same
        // diagram can show in Preview and Edit at once.
        diagramCopies += 1;
        canvas.innerHTML = drawn.svg.split(drawn.id).join(`${drawn.id}-${diagramCopies}`);
        applyDiagramStyles(canvas);
        element.classList.remove('has-error');
        element.classList.add('is-drawn');
        element.dataset.renderedTheme = drawnAs;
      } catch (error) {
        showDiagramError(element, error?.message || String(error));
      }
    }
  }

  function showDiagramError(element, text) {
    const canvas = element.querySelector('.slate-diagram-canvas');
    if (!canvas) return;
    element.classList.add('has-error');
    element.classList.remove('is-drawn', 'is-zoomed');
    element.dataset.renderedTheme = `${diagramTheme()} ${pageZoom()}`;
    const message = document.createElement('div');
    message.className = 'slate-diagram-error';
    message.textContent = String(text).split('\n').slice(0, 6).join('\n');
    const code = document.createElement('pre');
    code.className = 'slate-diagram-pending';
    code.textContent = element.dataset.diagramSource ?? '';
    canvas.replaceChildren(message, code);
  }

  // ---- Diagram zoom and pan (0.26.0) -------------------------------------------------------
  // A dense diagram drawn to the page's width can be too small to read. In the page, Ctrl+wheel
  // zooms a diagram where the pointer is and Ctrl+drag pans it, so the plain wheel still scrolls
  // the page. The expand button at its top right opens a copy over the whole window, with the
  // page faded behind it, where the plain wheel and drag zoom and pan; Esc, ✕ or a click on the
  // faded page closes it. Zooming changes the SVG's viewBox, so the drawing stays sharp.

  const EXPAND_ICON = '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 2.5h3.5V6M6 13.5H2.5V10M13.5 2.5 9.5 6.5M2.5 13.5l4-4"/></svg>';
  const RESET_ICON = '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.8 8a5.2 5.2 0 1 0 1.6-3.8M2.5 2.5v3h3"/></svg>';
  const DIAGRAM_TOOLS_HTML = '<div class="slate-diagram-tools">'
    + `<button type="button" class="slate-diagram-tool slate-diagram-reset" title="Back to the whole diagram" aria-label="Back to the whole diagram">${RESET_ICON}</button>`
    + `<button type="button" class="slate-diagram-tool slate-diagram-expand" title="Open full size (Ctrl+wheel zooms and Ctrl+drag pans here)" aria-label="Open the diagram full size">${EXPAND_ICON}</button>`
    + '</div>';
  const DIAGRAM_MAX_ZOOM = 20;
  let diagramOverlay = null;

  /** The diagram's SVG, if it is drawn. */
  function diagramSvg(container) {
    return container?.querySelector(':scope .slate-diagram-canvas > svg, :scope .slate-diagram-stage > svg') ?? null;
  }

  /** The viewBox Mermaid drew the diagram with: the whole diagram, at zoom 1. */
  function diagramBaseView(svg) {
    if (!svg.slateBaseView) {
      const box = svg.viewBox?.baseVal;
      if (!box || !box.width || !box.height) return null;
      svg.slateBaseView = { x: box.x, y: box.y, width: box.width, height: box.height };
    }
    return svg.slateBaseView;
  }

  function diagramCurrentView(svg) {
    const box = svg.viewBox.baseVal;
    return { x: box.x, y: box.y, width: box.width, height: box.height };
  }

  function setDiagramView(svg, view) {
    const base = diagramBaseView(svg);
    if (!base) return;
    // Keep at least a tenth of the diagram in sight, so it can't be dragged away and lost.
    const marginX = view.width * 0.1;
    const marginY = view.height * 0.1;
    const x = Math.min(Math.max(view.x, base.x - view.width + marginX), base.x + base.width - marginX);
    const y = Math.min(Math.max(view.y, base.y - view.height + marginY), base.y + base.height - marginY);
    svg.setAttribute('viewBox', `${x} ${y} ${view.width} ${view.height}`);
    const zoomed = Math.abs(view.width - base.width) > base.width * 1e-6 || Math.abs(x - base.x) > 1e-6 || Math.abs(y - base.y) > 1e-6;
    svg.closest('.slate-diagram, .slate-diagram-overlay')?.classList.toggle('is-zoomed', zoomed);
  }

  function resetDiagramView(svg) {
    const base = svg && diagramBaseView(svg);
    if (base) setDiagramView(svg, base);
  }

  /** Where a point on screen falls in the diagram's own coordinates. */
  function diagramPoint(svg, clientX, clientY) {
    const matrix = svg.getScreenCTM();
    if (!matrix) return null;
    return new DOMPoint(clientX, clientY).matrixTransform(matrix.inverse());
  }

  /** Zooms by `factor` (above 1 is closer) keeping the point under (clientX, clientY) still. */
  function zoomDiagram(svg, factor, clientX, clientY, minZoom) {
    const base = diagramBaseView(svg);
    if (!base || !Number.isFinite(factor) || factor <= 0) return;
    const view = diagramCurrentView(svg);
    const zoom = Math.min(DIAGRAM_MAX_ZOOM, Math.max(minZoom, (base.width / view.width) * factor));
    const width = base.width / zoom;
    const height = base.height / zoom;
    const rect = svg.getBoundingClientRect();
    const point = (clientX === undefined ? null : diagramPoint(svg, clientX, clientY))
      ?? diagramPoint(svg, rect.left + rect.width / 2, rect.top + rect.height / 2)
      ?? { x: view.x + view.width / 2, y: view.y + view.height / 2 };
    const scale = width / view.width;
    setDiagramView(svg, {
      x: point.x - (point.x - view.x) * scale,
      y: point.y - (point.y - view.y) * scale,
      width,
      height,
    });
  }

  /** Moves the diagram with the pointer by (dx, dy) screen pixels. */
  function panDiagram(svg, dx, dy) {
    const matrix = svg.getScreenCTM();
    if (!matrix || !matrix.a) return;
    const view = diagramCurrentView(svg);
    setDiagramView(svg, { ...view, x: view.x - dx / matrix.a, y: view.y - dy / matrix.d });
  }

  /** A wheel turn as a zoom factor: one mouse notch is about 20%, touchpads in small steps. */
  function wheelZoomFactor(event) {
    const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1);
    return Math.exp(-Math.max(-300, Math.min(300, pixels)) * 0.0018);
  }

  /** Follows a drag from a pointerdown, calling onMove with each step's movement. */
  function followDrag(event, target, onMove, onEnd) {
    let lastX = event.clientX;
    let lastY = event.clientY;
    let moved = 0;
    try { target.setPointerCapture(event.pointerId); } catch {}
    const move = moveEvent => {
      if (moveEvent.pointerId !== event.pointerId) return;
      const dx = moveEvent.clientX - lastX;
      const dy = moveEvent.clientY - lastY;
      lastX = moveEvent.clientX;
      lastY = moveEvent.clientY;
      moved += Math.abs(dx) + Math.abs(dy);
      onMove(dx, dy);
    };
    const end = endEvent => {
      if (endEvent.pointerId !== event.pointerId) return;
      target.removeEventListener('pointermove', move);
      target.removeEventListener('pointerup', end);
      target.removeEventListener('pointercancel', end);
      onEnd?.(moved);
    };
    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', end);
    target.addEventListener('pointercancel', end);
  }

  // In the page (Preview, Edit and Show Changes). These listen while the event goes down to the
  // diagram, so the editor (which would show the source or add a cursor) and a host's own
  // Ctrl+wheel (the Viewer's page zoom) don't see what is used here.
  function bindDiagramZoom(root) {
    let suppressClick = false;
    const canvasSvg = target => {
      const canvas = target?.closest?.('.slate-diagram-canvas');
      return canvas ? diagramSvg(canvas.parentElement) : null;
    };
    root.addEventListener('wheel', event => {
      if (!(event.ctrlKey || event.metaKey) || !event.deltaY) return;
      const svg = canvasSvg(event.target);
      if (!svg) return;
      event.preventDefault();
      event.stopPropagation();
      zoomDiagram(svg, wheelZoomFactor(event), event.clientX, event.clientY, 1);
    }, { capture: true, passive: false });
    root.addEventListener('pointerdown', event => {
      const tool = event.target.closest?.('.slate-diagram-tool');
      if (tool) {
        event.stopPropagation();
        return;
      }
      if (!(event.ctrlKey || event.metaKey) || event.button !== 0) return;
      const svg = canvasSvg(event.target);
      if (!svg) return;
      event.preventDefault();
      event.stopPropagation();
      const diagram = svg.closest('.slate-diagram');
      diagram.classList.add('is-panning');
      followDrag(event, svg, (dx, dy) => panDiagram(svg, dx, dy), moved => {
        diagram.classList.remove('is-panning');
        suppressClick = moved > 3;
      });
    }, true);
    root.addEventListener('mousedown', event => {
      if (event.target.closest?.('.slate-diagram-tool')
        || ((event.ctrlKey || event.metaKey) && canvasSvg(event.target))) {
        event.preventDefault();
        event.stopPropagation();
      }
    }, true);
    root.addEventListener('click', event => {
      const tool = event.target.closest?.('.slate-diagram-tool');
      if (tool) {
        event.preventDefault();
        event.stopPropagation();
        const diagram = tool.closest('.slate-diagram');
        if (tool.classList.contains('slate-diagram-expand')) openDiagramOverlay(diagram, tool);
        else resetDiagramView(diagramSvg(diagram));
        return;
      }
      if (suppressClick || ((event.ctrlKey || event.metaKey) && canvasSvg(event.target))) {
        suppressClick = false;
        event.preventDefault();
        event.stopPropagation();
      }
    }, true);
  }

  /** A copy of a drawn diagram's SVG under a new id (its arrowheads and styles name the id). */
  function copyDiagramSvg(svg) {
    const id = svg.id;
    const holder = document.createElement('div');
    if (!id) {
      holder.innerHTML = svg.outerHTML;
    } else {
      diagramCopies += 1;
      holder.innerHTML = svg.outerHTML.split(id).join(`${id.replace(/-\d+$/, '')}-${diagramCopies}`);
    }
    applyDiagramStyles(holder);
    const copy = holder.firstElementChild;
    const base = diagramBaseView(svg);
    if (copy && base) copy.setAttribute('viewBox', `${base.x} ${base.y} ${base.width} ${base.height}`);
    copy?.removeAttribute('width');
    copy?.removeAttribute('height');
    return copy;
  }

  function openDiagramOverlay(diagram, opener) {
    const svg = diagramSvg(diagram);
    if (!svg) return;
    closeDiagramOverlay();
    const doc = ownerDocument || document;
    const overlay = doc.createElement('div');
    overlay.className = 'slate-editor-host slate-diagram-overlay';
    overlay.dataset.theme = mountHost?.dataset.theme || 'light';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Diagram, full size');
    overlay.innerHTML = '<div class="slate-diagram-sheet">'
      + '<div class="slate-diagram-bar">'
      + '<span class="slate-diagram-hint">Wheel to zoom, drag to move, double-click for the whole diagram</span>'
      + '<button type="button" class="slate-diagram-tool" data-zoom="out" title="Zoom out (-)" aria-label="Zoom out">−</button>'
      + '<button type="button" class="slate-diagram-tool" data-zoom="in" title="Zoom in (+)" aria-label="Zoom in">+</button>'
      + `<button type="button" class="slate-diagram-tool" data-zoom="reset" title="Whole diagram (0)" aria-label="Whole diagram">${RESET_ICON}</button>`
      + '<button type="button" class="slate-diagram-tool slate-diagram-close" title="Close (Esc)" aria-label="Close">✕</button>'
      + '</div><div class="slate-diagram-stage"></div></div>';
    const stage = overlay.querySelector('.slate-diagram-stage');
    const copy = copyDiagramSvg(svg);
    if (!copy) return;
    stage.append(copy);
    const minZoom = 0.5;

    // Pointers down on the stage: one drags, two pinch.
    const pointers = new Map();
    let pinch = null;
    stage.addEventListener('wheel', event => {
      if (!event.deltaY) return;
      event.preventDefault();
      event.stopPropagation();
      zoomDiagram(copy, wheelZoomFactor(event), event.clientX, event.clientY, minZoom);
    }, { passive: false });
    stage.addEventListener('pointerdown', event => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      event.preventDefault();
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      try { stage.setPointerCapture(event.pointerId); } catch {}
      overlay.classList.add('is-panning');
    });
    stage.addEventListener('pointermove', event => {
      const last = pointers.get(event.pointerId);
      if (!last) return;
      const now = { x: event.clientX, y: event.clientY };
      pointers.set(event.pointerId, now);
      if (pointers.size >= 2) {
        const [a, b] = [...pointers.values()];
        const distance = Math.hypot(a.x - b.x, a.y - b.y);
        const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        if (pinch && pinch.distance > 0) {
          zoomDiagram(copy, distance / pinch.distance, middle.x, middle.y, minZoom);
          panDiagram(copy, middle.x - pinch.middle.x, middle.y - pinch.middle.y);
        }
        pinch = { distance, middle };
      } else {
        panDiagram(copy, now.x - last.x, now.y - last.y);
      }
    });
    const lift = event => {
      pointers.delete(event.pointerId);
      pinch = null;
      if (!pointers.size) overlay.classList.remove('is-panning');
    };
    stage.addEventListener('pointerup', lift);
    stage.addEventListener('pointercancel', lift);
    stage.addEventListener('dblclick', event => {
      event.preventDefault();
      resetDiagramView(copy);
    });
    overlay.addEventListener('click', event => {
      const button = event.target.closest('button');
      if (button?.dataset.zoom === 'in') zoomDiagram(copy, 1.5, undefined, undefined, minZoom);
      else if (button?.dataset.zoom === 'out') zoomDiagram(copy, 1 / 1.5, undefined, undefined, minZoom);
      else if (button?.dataset.zoom === 'reset') resetDiagramView(copy);
      else if (button?.classList.contains('slate-diagram-close') || event.target === overlay) closeDiagramOverlay();
    });
    const onKey = event => {
      if (event.key === 'Escape') closeDiagramOverlay();
      else if ((event.key === '+' || event.key === '=') && !event.ctrlKey && !event.metaKey) zoomDiagram(copy, 1.5, undefined, undefined, minZoom);
      else if (event.key === '-' && !event.ctrlKey && !event.metaKey) zoomDiagram(copy, 1 / 1.5, undefined, undefined, minZoom);
      else if (event.key === '0' && !event.ctrlKey && !event.metaKey) resetDiagramView(copy);
      else if (event.key === 'Tab') {
        // Keep focus on the overlay's buttons while it is open.
        const buttons = [...overlay.querySelectorAll('button')];
        const index = buttons.indexOf(doc.activeElement);
        const next = event.shiftKey ? (index <= 0 ? buttons.length - 1 : index - 1) : (index + 1) % buttons.length;
        buttons[next]?.focus();
      } else return;
      event.preventDefault();
      event.stopPropagation();
    };
    doc.addEventListener('keydown', onKey, true);

    doc.body.append(overlay);
    diagramOverlay = { overlay, opener, close: () => doc.removeEventListener('keydown', onKey, true) };
    overlay.querySelector('.slate-diagram-close')?.focus();
  }

  function closeDiagramOverlay() {
    if (!diagramOverlay) return;
    const { overlay, opener, close } = diagramOverlay;
    diagramOverlay = null;
    close();
    overlay.remove();
    if (opener?.isConnected) opener.focus({ preventScroll: true });
  }

  /** Before printing: every diagram whole, and no overlay. */
  function resetDiagramsForPrint() {
    closeDiagramOverlay();
    mountHost?.querySelectorAll('.slate-diagram.is-zoomed').forEach(diagram => resetDiagramView(diagramSvg(diagram)));
  }

  // ---- Printing ----------------------------------------------------------------------------
  // A printer can't see that a heading belongs with what follows it, so while the page prints,
  // Preview's blocks are grouped under their ## (and ### within it) headings. A group that would
  // spill onto the next page starts on a new one (slate.css), so no heading is left alone at the
  // bottom of a page. Afterwards the blocks go back as they were.

  function watchPrint() {
    window.addEventListener('beforeprint', groupForPrint);
    window.addEventListener('afterprint', ungroupAfterPrint);
  }

  function groupForPrint() {
    resetDiagramsForPrint();
    // A folded callout (0.33.0) prints open; it folds again afterwards.
    mountHost?.querySelectorAll('details.slate-callout:not([open])').forEach(details => {
      details.open = true;
      details.dataset.printOpened = 'true';
    });
    if (state.plainText) {
      // A code file prints whole and coloured; the editor on screen only draws what shows.
      const pre = document.createElement('pre');
      pre.className = 'slate-plain-text slate-print-code';
      pre.innerHTML = el.markdownEditor.codeHtml();
      el.previewPane.replaceChildren(pre);
      el.app.dataset.printingCode = 'true';
      return;
    }
    const pane = el.previewPane;
    if (!pane || pane.querySelector(':scope > .slate-print-section')) return;
    // Blank lines at the end would only push an empty last page out of the printer.
    for (let block = pane.lastElementChild; block?.classList.contains('is-empty'); block = block.previousElementSibling) {
      block.classList.add('slate-print-hidden');
    }
    let section = null;
    let subsection = null;
    for (const block of [...pane.children]) {
      const level = block.querySelector(':scope > h1, :scope > h2, :scope > h3')?.tagName;
      if (level === 'H1') section = subsection = null;
      if (level === 'H2') {
        section = printSection(pane, block);
        subsection = null;
      } else if (level === 'H3') {
        subsection = printSection(section ?? pane, block);
      }
      (subsection ?? section)?.append(block);
    }
    // A paragraph that is only links, such as a "Home" link at the top, is for finding your way
    // on screen and is left off paper.
    pane.querySelectorAll(':scope .live-block > p').forEach(paragraph => {
      const links = [...paragraph.querySelectorAll('a')];
      // Only letters and digits count: not separators, spaces or the editor's invisible characters.
      const bare = text => text.replace(/[^\p{L}\p{N}]/gu, '');
      const linksOnly = bare(paragraph.textContent) === bare(links.map(link => link.textContent).join(''));
      if (links.length && linksOnly && !paragraph.querySelector('img, video')) paragraph.parentElement.classList.add('slate-print-hidden');
    });
  }

  function printSection(parent, before) {
    const section = document.createElement('div');
    section.className = 'slate-print-section';
    parent.insertBefore(section, before);
    return section;
  }

  function ungroupAfterPrint() {
    mountHost?.querySelectorAll('details.slate-callout[data-print-opened]').forEach(details => {
      details.open = false;
      delete details.dataset.printOpened;
    });
    const pane = el.previewPane;
    if (!pane) return;
    if (el.app.dataset.printingCode) {
      delete el.app.dataset.printingCode;
      pane.querySelector(':scope > .slate-print-code')?.remove();
      return;
    }
    // Inner sections first, so each block goes back to where it was.
    [...pane.querySelectorAll('.slate-print-section')].reverse().forEach(section => section.replaceWith(...section.childNodes));
    pane.querySelectorAll('.slate-print-hidden').forEach(block => block.classList.remove('slate-print-hidden'));
  }

  // Hosts switch the theme by setting data-theme on the host; diagrams follow it.
  function watchDiagramTheme() {
    new MutationObserver(() => { closeDiagramOverlay(); hydrateDiagrams(mountHost); }).observe(mountHost, { attributes: true, attributeFilter: ['data-theme'] });
  }

  /**
   * Markdown as HTML: quotes, tables, cards, callouts, footnotes and embedded notes. `options`:
   * `embedded` (0.33.0) draws cards and named embeds as their code, for another note's text shown
   * in this one; `depth` and `chain` say how deep in embedded notes it is.
   */
  function renderMarkdown(markdown, lineOffset = 0, options = {}) {
    const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
    const html = [];
    let index = 0;

    while (index < lines.length) {
      const line = lines[index];

      const fence = openFence(line);
      if (fence) {
        const language = fence.info;
        const code = [];
        index += 1;
        while (index < lines.length && !closesFence(lines[index], fence)) {
          code.push(unindentFenced(lines[index], fence));
          index += 1;
        }
        if (index < lines.length) index += 1;
        if (diagramLanguage(language)) {
          html.push(diagramHtml(diagramLanguage(language), code.join('\n')));
          continue;
        }
        if (cardLanguage(language) && !options.embedded) {
          html.push(baseLanguage(language) ? baseHtml(code) : cardHtml(code));
          continue;
        }
        const embed = options.embedded ? null : embedName(language, code);
        if (embed) {
          html.push(embedHtml(embed));
          continue;
        }
        const word = language.split(/\s+/)[0];
        const className = language ? ` class="language-${escapeAttribute(language)}" data-language="${escapeAttribute(word)}"` : '';
        html.push(`<div class="slate-code"><pre><code${className}>${escapeHtml(code.join('\n'))}</code></pre>${COPY_BUTTON}</div>`);
        continue;
      }

      if (/^\s*$/.test(line)) {
        index += 1;
        continue;
      }

      // ---- Obsidian Markdown (0.33.0) ----
      // %% comments are left out; footnote definitions show in the footnotes at the end.
      if (opensCommentBlock(line)) {
        index = commentBlockEnd(lines, index) + 1;
        continue;
      }
      if (footnoteDefinition(line)) {
        index = footnoteDefinitionEnd(lines, index) + 1;
        continue;
      }
      if (opensMathsBlock(line)) {
        const last = mathsBlockEnd(lines, index);
        html.push(mathsHtml(mathsBlockTex(lines.slice(index, last + 1).join('\n')), true, 'div'));
        index = last + 1;
        continue;
      }
      const wikiEmbed = standaloneEmbed(line);
      if (wikiEmbed) {
        html.push(wikiEmbedHtml(wikiEmbed, options));
        index += 1;
        continue;
      }

      const heading = line.match(/^(#{1,6})\s+(.+)$/);
      if (heading) {
        const level = heading[1].length;
        html.push(`<h${level}>${inlineMarkdown(heading[2])}</h${level}>`);
        index += 1;
        continue;
      }

      if (/^\s*((\*\s*){3,}|(-\s*){3,}|(_\s*){3,})\s*$/.test(line)) {
        html.push('<hr>');
        index += 1;
        continue;
      }

      if (/^\s*>/.test(line)) {
        const quoteStart = index;
        const quoteLines = [];
        while (index < lines.length && /^\s*>/.test(lines[index])) {
          quoteLines.push(lines[index].replace(/^\s*>\s?/, ''));
          index += 1;
        }
        // A callout (0.33.0): a quote whose first line is [!type], with an optional title.
        const callout = parseCallout(quoteLines[0]);
        if (callout) {
          html.push(calloutHtml(callout, renderMarkdown(quoteLines.slice(1).join('\n'), lineOffset + quoteStart + 1, options)));
          continue;
        }
        html.push(`<blockquote>${renderMarkdown(quoteLines.join('\n'), lineOffset + quoteStart, options)}</blockquote>`);
        continue;
      }

      if (isTableStart(lines, index)) {
        const headers = splitTableRow(lines[index]);
        const aligns = splitTableRow(lines[index + 1]).map(cell => {
          const text = cell.trim();
          if (text.startsWith(':') && text.endsWith(':')) return 'center';
          if (text.endsWith(':')) return 'right';
          return 'left';
        });
        index += 2;
        const rows = [];
        while (index < lines.length && lines[index].includes('|') && lines[index].trim()) {
          rows.push(splitTableRow(lines[index]));
          index += 1;
        }
        const head = headers.map((cell, i) => `<th style="text-align:${aligns[i] || 'left'}">${inlineMarkdown(cell.trim())}</th>`).join('');
        const body = rows.map(row => `<tr>${headers.map((_, i) => `<td style="text-align:${aligns[i] || 'left'}">${inlineMarkdown((row[i] || '').trim())}</td>`).join('')}</tr>`).join('');
        html.push(`<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`);
        continue;
      }

      const listMatch = line.match(/^\s*((?:[-+*])|(?:\d+\.))\s+(.+)$/);
      if (listMatch) {
        const ordered = /\d+\./.test(listMatch[1]);
        const tag = ordered ? 'ol' : 'ul';
        const items = [];
        while (index < lines.length) {
          const match = lines[index].match(/^\s*((?:[-+*])|(?:\d+\.))\s+(.+)$/);
          if (!match || /\d+\./.test(match[1]) !== ordered) break;
          const sourceLine = lineOffset + index;
          const task = match[2].match(/^\[([ xX])\]\s*(.*)$/);
          const blockId = blockIdOf(match[2]);
          const idAttr = blockId ? ` data-block-id="${escapeAttribute(blockId.id)}"` : '';
          if (task) {
            const checked = task[1].toLowerCase() === 'x';
            items.push(`<li class="task-item"${idAttr}><input class="task-checkbox" type="checkbox" data-line="${sourceLine}" contenteditable="false" ${checked ? 'checked' : ''}>${inlineMarkdown(task[2])}</li>`);
          } else {
            items.push(`<li${idAttr}>${inlineMarkdown(match[2])}</li>`);
          }
          index += 1;
        }
        html.push(`<${tag}>${items.join('')}</${tag}>`);
        continue;
      }

      const paragraph = [line.trim()];
      index += 1;
      while (index < lines.length && lines[index].trim() && !isBlockStart(lines, index)) {
        paragraph.push(lines[index].trim());
        index += 1;
      }
      const blockId = blockIdOf(paragraph.at(-1));
      const idAttr = blockId ? ` data-block-id="${escapeAttribute(blockId.id)}"` : '';
      const text = inlineMarkdown(paragraph.join(' '));
      if (blockId && !text.trim()) continue;
      html.push(`<p${idAttr}>${text}</p>`);
    }

    return html.join('\n');
  }

  function isBlockStart(lines, index) {
    const line = lines[index];
    return !!openFence(line) || /^(#{1,6})\s+/.test(line) || /^\s*>/.test(line) ||
      /^\s*((?:[-+*])|(?:\d+\.))\s+/.test(line) ||
      /^\s*((\*\s*){3,}|(-\s*){3,}|(_\s*){3,})\s*$/.test(line) ||
      isTableStart(lines, index) ||
      opensCommentBlock(line) || !!opensMathsBlock(line) || !!footnoteDefinition(line) || !!standaloneEmbed(line);
  }

  function isTableStart(lines, index) {
    if (index + 1 >= lines.length || !lines[index].includes('|')) return false;
    const delimiter = lines[index + 1].trim();
    return /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?$/.test(delimiter);
  }

  function splitTableRow(line) {
    let value = line.trim();
    if (value.startsWith('|')) value = value.slice(1);
    if (value.endsWith('|')) value = value.slice(0, -1);
    return value.split(/(?<!\\)\|/).map(cell => cell.replace(/\\\|/g, '|'));
  }

  function inlineMarkdown(raw) {
    const tokens = [];
    // A block ID ending the text (0.33.0) names the block for links; it doesn't show.
    const blockId = blockIdOf(raw);
    let source = stripComments(blockId ? String(raw).slice(0, blockId.start) : String(raw));
    // Footnotes (0.33.0), found in the raw text so code spans and maths keep theirs as text.
    source = replaceLineFootnotes(source, (kind, match) => {
      const number = kind === 'ref' ? footnoteNumber(match.label) : footnoteInline(match.text);
      return number ? tokenise(tokens, footnoteRefHtml(number)) : null;
    });
    let value = escapeHtml(source);

    // Code spans of any length (0.25.0): ```` ```card ```` shows ```card.
    value = replaceCodeSpans(value, code => tokenise(tokens, `<code>${code}</code>`));

    // %%comments%% are left out; $maths$ waits for KaTeX (0.33.0).
    value = value.replace(/%%[^\n]*?%%/g, '');
    value = replaceMaths(value, tokens);

    // A few plain HTML tags, such as <br> to break a line inside a table cell. Only the bare tag
    // names in INLINE_HTML_TAGS, with no attributes; anything else stays as literal text.
    value = value.replace(/&lt;(\/?)([a-z]+)\s*(\/?)&gt;/gi, (whole, close, name, selfClose) => {
      const tag = name.toLowerCase();
      if (tag === 'br' || tag === 'wbr') return close ? whole : tokenise(tokens, `<${tag}>`);
      if (!INLINE_HTML_TAGS.has(tag) || selfClose) return whole;
      return tokenise(tokens, `<${close}${tag}>`);
    });

    // Wiki links and ![[embeds]] (0.33.0: with #heading and #^block anchors).
    value = value.replace(/(!?)\[\[([^\]\n]+?)\]\]/g, (_, bang, rawInner) => {
      const inner = decodeHtmlEntities(rawInner);
      if (bang) {
        const embed = parseEmbed(inner);
        return tokenise(tokens, embed.kind === 'image' ? wikiEmbedHtml(embed, { inline: true }) : wikiLinkHtml(embed, escapeHtml(embed.display)));
      }
      const link = parseWikiTarget(inner);
      return tokenise(tokens, wikiLinkHtml(link, escapeHtml(link.display)));
    });

    value = value.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+[&quot;]*([^&]*?)[&quot;]*)?\)/g, (_, alt, rawUrl, title) => {
      const url = decodeHtmlEntities(rawUrl);
      if (isAttachmentUrl(url)) {
        return tokenise(tokens, `<img data-attachment-id="${escapeAttribute(attachmentIdFromUrl(url))}" alt="${escapeAttribute(decodeHtmlEntities(alt))}">`);
      }
      const safe = safeUrl(url, true);
      if (!safe) return tokenise(tokens, `<span class="broken-attachment">Blocked image</span>`);
      const titleAttr = title ? ` title="${escapeAttribute(decodeHtmlEntities(title))}"` : '';
      const shown = displayUrl(safe, 'image');
      if (outsideBlocked(shown)) {
        return tokenise(tokens, outsidePlaceholderHtml('image', shown, outsideHost(shown), {
          'md-url': safe, alt: decodeHtmlEntities(alt), title: title ? decodeHtmlEntities(title) : '',
        }));
      }
      return tokenise(tokens, `<img src="${escapeAttribute(shown)}" data-md-url="${escapeAttribute(safe)}" alt="${escapeAttribute(decodeHtmlEntities(alt))}"${titleAttr}>`);
    });

    value = value.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+[&quot;]*([^&]*?)[&quot;]*)?\)/g, (_, label, rawUrl, title) => {
      const url = decodeHtmlEntities(rawUrl);
      const titleAttr = title ? ` title="${escapeAttribute(decodeHtmlEntities(title))}"` : '';
      if (isAttachmentUrl(url)) {
        return tokenise(tokens, `<a class="attachment-link" data-attachment-id="${escapeAttribute(attachmentIdFromUrl(url))}" href="#"${titleAttr}>${label}</a>`);
      }
      const safe = safeUrl(url, false);
      if (!safe) return label;
      return tokenise(tokens, linkHtml(safe, label, titleAttr));
    });

    // Autolinks: <https://…> and bare web addresses (GitHub's extended autolinks).
    value = value.replace(/&lt;((?:https?|mailto):[^\s\u0000]*?)&gt;/gi, (_, rawUrl) => {
      const safe = safeUrl(decodeHtmlEntities(rawUrl), false);
      return safe ? tokenise(tokens, linkHtml(safe, rawUrl, '')) : _;
    });
    value = value.replace(/(^|[\s(*_~])((?:https?:\/\/|www\.)(?:(?!&(?:quot|#039|lt|gt);)[^\s\u0000])+)/gi, (_, before, found) => {
      const [label, trailing] = splitBareUrl(found);
      const url = decodeHtmlEntities(label);
      return before + tokenise(tokens, linkHtml(/^www\./i.test(url) ? `http://${url}` : url, label, '')) + trailing;
    });

    // #tags (0.33.0): a host may search for them.
    value = value.replace(/(^|[\s(])#([\p{L}\p{N}_\-/]+)/gu, (whole, before, body) => {
      const tag = tagAt(`#${body}`, 0);
      if (!tag) return whole;
      const rest = body.slice(tag.tag.length);
      return before + tokenise(tokens, tagHtml(decodeHtmlEntities(tag.tag))) + rest;
    });

    value = value
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/__([^_]+)__/g, '<strong>$1</strong>')
      .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>')
      .replace(/(^|[^_])_([^_\n]+)_/g, '$1<em>$2</em>')
      // ~~strikethrough~~ and ==highlights== (0.33.0; strikethrough was the Company edition's).
      .replace(/(^|[^~])~~(?![\s~])((?:[^~\n]|~(?!~))*?[^\s~])~~(?!~)/g, '$1<del>$2</del>')
      .replace(/(^|[^=])==(?![\s=])((?:[^=\n]|=(?!=))*?[^\s=])==(?!=)/g, '$1<mark>$2</mark>')
      .replace(/  $/g, '<br>');

    return restoreTokens(edition.renderInline(value), tokens);
  }

  /** $maths$ and $$maths$$ in escaped text (0.33.0), each made a token waiting for KaTeX. */
  function replaceMaths(value, tokens) {
    if (!value.includes('$')) return value;
    let out = '';
    let last = 0;
    for (let index = value.indexOf('$'); index !== -1;) {
      const maths = mathsAt(value, index);
      if (!maths) {
        index = value.indexOf('$', index + 1);
        continue;
      }
      out += value.slice(last, index) + tokenise(tokens, mathsHtml(decodeHtmlEntities(maths.tex), maths.display));
      last = maths.end;
      index = value.indexOf('$', last);
    }
    return out + value.slice(last);
  }

  const INLINE_HTML_TAGS = new Set(['b', 'strong', 'i', 'em', 'u', 's', 'del', ...edition.htmlTags, 'ins', 'mark', 'sub', 'sup', 'small', 'kbd', 'code']);

  function linkHtml(safe, label, titleAttr) {
    const external = isWebUrl(safe) ? ' class="external-link"' : '';
    return `<a href="${escapeAttribute(displayUrl(safe, 'link'))}" data-md-url="${escapeAttribute(safe)}"${external} target="_blank" rel="noopener noreferrer"${titleAttr}>${label}</a>`;
  }

  /** A bare address found in text, less the punctuation that ends a sentence: [url, punctuation]. */
  function splitBareUrl(found) {
    let end = found.length;
    while (end > 0) {
      const last = found[end - 1];
      if (/[.,:;!?*_~'"]/.test(last)) end -= 1;
      else if (last === ')' && (found.slice(0, end).match(/\(/g) || []).length < (found.slice(0, end).match(/\)/g) || []).length) end -= 1;
      else break;
    }
    return [found.slice(0, end), found.slice(end)];
  }

  function isWebUrl(url) {
    return /^https?:\/\//i.test(String(url));
  }

  function tokenise(tokens, html) {
    const id = tokens.push(html) - 1;
    return `\u0000TOKEN${id}\u0000`;
  }

  function restoreTokens(value, tokens) {
    return value.replace(/\u0000TOKEN(\d+)\u0000/g, (_, id) => tokens[Number(id)] || '');
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function escapeAttribute(value) {
    return escapeHtml(String(value)).replace(/`/g, '&#096;');
  }

  function decodeHtmlEntities(value) {
    const textarea = document.createElement('textarea');
    textarea.innerHTML = value;
    return textarea.value;
  }

  // ---- Outside content (0.37.1) ---------------------------------------------------------------
  // A picture, video or player from another website tells that site who is reading the document,
  // when, and from where (security sweep 2026-12-10, audit F-07). It loads only after a click.

  /** The other website's name when url (as the page would load it) is outside; '' when it is ours. */
  function outsideHost(url) {
    let parsed;
    try {
      parsed = new URL(String(url), location.href);
    } catch {
      return '';
    }
    if (!/^https?:$/i.test(parsed.protocol)) return '';
    if (parsed.origin === location.origin || state.trustedOrigins.includes(parsed.origin)) return '';
    // This computer (Slate Viewer's files come from http://asset.localhost on Windows).
    if (/(^|\.)localhost$/i.test(parsed.hostname) || parsed.hostname === '127.0.0.1' || parsed.hostname === '[::1]') return '';
    return parsed.hostname.replace(/^www\./, '');
  }

  function outsideBlocked(url) {
    return Boolean(outsideHost(url)) && !state.shownOutside.has(String(url));
  }

  /** The button that stands in for outside content until it is clicked. */
  function outsidePlaceholderHtml(kind, url, host, data) {
    const attributes = Object.entries(data)
      .filter(([, value]) => value !== undefined && value !== '')
      .map(([name, value]) => ` data-${name}="${escapeAttribute(value)}"`).join('');
    const label = kind === 'video' ? `Play video from ${host}` : `Show picture from ${host}`;
    return `<span class="slate-outside" data-outside-kind="${kind}" data-outside-src="${escapeAttribute(url)}"${attributes}>` +
      `<button type="button" class="slate-outside-show" data-source-ignore="true" title="${escapeAttribute(url)}">${escapeHtml(label)}</button></span>`;
  }

  function outsidePlaceholder(kind, url, host, data) {
    const holder = document.createElement('span');
    holder.innerHTML = outsidePlaceholderHtml(kind, url, host, data);
    return holder.firstElementChild;
  }

  /** One listener for every placeholder, in Preview, Edit and read-only views alike. */
  let outsideClicksOn = null;
  function installOutsideClicks(doc) {
    if (!doc || outsideClicksOn === doc) return;
    outsideClicksOn = doc;
    doc.addEventListener('click', event => {
      const button = event.target?.closest?.('.slate-outside-show');
      if (!button) return;
      event.preventDefault();
      event.stopPropagation();
      showOutside(button.closest('.slate-outside'));
    }, true);
  }

  function showOutside(holder) {
    if (!holder) return;
    const url = holder.dataset.outsideSrc;
    state.shownOutside.add(url);
    if (holder.dataset.outsideKind === 'video') {
      const block = holder.closest('.live-block');
      const player = createVideoPlayer(videoTargetInfo(holder.dataset.target || url), {
        label: holder.dataset.label || '', title: holder.dataset.title || '',
      });
      holder.replaceWith(player);
      if (block) hydrateVideoPlayers(block);
      return;
    }
    const image = document.createElement('img');
    image.src = url;
    if (holder.dataset.mdUrl) image.dataset.mdUrl = holder.dataset.mdUrl;
    image.alt = holder.dataset.alt || '';
    if (holder.dataset.title) image.title = holder.dataset.title;
    image.contentEditable = 'false';
    image.dataset.sourceIgnore = 'true';
    holder.replaceWith(image);
  }

  function safeUrl(url, isImage) {
    const trimmed = String(url).trim();
    if (!trimmed) return '';
    // Browsers drop control characters and tabs before reading a URL's scheme, so
    // "\u0001javascript:" is a javascript: link. No real link has them: refuse it.
    if (/[\u0000-\u001f\u007f]/.test(trimmed)) return '';
    const lower = trimmed.toLowerCase();
    if (lower.startsWith('javascript:') || lower.startsWith('vbscript:')) return '';
    if (lower.startsWith('data:')) {
      return isImage && /^data:image\/(png|jpe?g|gif|webp|svg\+xml);/i.test(trimmed) ? trimmed : '';
    }
    return trimmed;
  }

  // Maps a Markdown URL to the URL the webview should load. The Markdown keeps
  // the original value (stored in data-md-url); only the rendered DOM changes.
  function displayUrl(url, kind) {
    if (!state.resolveUrl) return url;
    try {
      const resolved = state.resolveUrl(url, { kind });
      return typeof resolved === 'string' && resolved ? resolved : url;
    } catch (error) {
      console.error(error);
      return url;
    }
  }

  function isAttachmentUrl(url) {
    return String(url).toLowerCase().startsWith('attachment://');
  }

  function attachmentIdFromUrl(url) {
    return String(url).slice('attachment://'.length).split(/[?#]/)[0];
  }

  async function hydrateAttachments(root = el.previewPane) {
    const elements = [...root.querySelectorAll('[data-attachment-id]')];
    await Promise.all(elements.map(async element => {
      const attachment = await attachmentObjectUrl(element.dataset.attachmentId);
      if (!attachment) {
        element.replaceWith(makeBrokenAttachment(element));
        return;
      }
      const { record, objectUrl } = attachment;
      if (element.tagName === 'IMG' || element.tagName === 'VIDEO') {
        element.src = objectUrl;
        element.title = record.name;
      } else {
        element.href = objectUrl;
        element.download = record.name;
        element.title = `${record.name} (${formatBytes(record.size)})`;
      }
    }));
  }

  // One object URL per stored attachment, shared by Preview and Edit and kept for the page's
  // life, so a redraw of either never leaves the other showing a revoked URL.
  function attachmentObjectUrl(id) {
    if (!state.attachmentUrls.has(id)) {
      state.attachmentUrls.set(id, getRecord(ATTACHMENT_STORE, id).then(record => {
        if (!record?.blob) {
          state.attachmentUrls.delete(id);
          return null;
        }
        return { record, objectUrl: URL.createObjectURL(record.blob) };
      }));
    }
    return state.attachmentUrls.get(id);
  }

  function makeBrokenAttachment(element) {
    const span = document.createElement('span');
    span.className = 'broken-attachment';
    span.textContent = element.tagName === 'IMG' ? 'Missing image' : element.tagName === 'VIDEO' ? 'Missing video' : element.textContent || 'Missing attachment';
    return span;
  }


  function hydrateWikiLinks(root = el.previewPane) {
    root.querySelectorAll('.wiki-link').forEach(link => {
      link.title = `[[${link.dataset.noteName || link.textContent || ''}${link.dataset.anchor || ''}]]`;
    });
  }


  function handlePreviewClick(event) {
    if (event.target.closest('.wiki-link')) event.preventDefault();
    // Obsidian Markdown (0.33.0): footnotes go to their note and back; a link into this note goes
    // to its heading or block; a #tag tells the host, which may search for it.
    const pane = event.currentTarget;
    // An embedded note or a card numbers its own footnotes, so a number leads to the list of the
    // part it is in (data-footnote-scope), and ↩ back to the text of that part.
    const scopeOf = element => element.closest('[data-footnote-scope]') || pane;
    const inScope = (scope, selector) => [...pane.querySelectorAll(selector)].find(found => scopeOf(found) === scope);
    const footnote = event.target.closest('.slate-footnote-ref a[data-footnote]');
    if (footnote) {
      event.preventDefault();
      showInPane(pane, inScope(scopeOf(footnote), `.slate-footnotes li[data-footnote="${footnote.dataset.footnote}"]`));
      return;
    }
    const back = event.target.closest('.slate-footnote-back');
    if (back) {
      event.preventDefault();
      showInPane(pane, inScope(scopeOf(back), `.slate-footnote-ref a[data-footnote="${back.dataset.footnoteBack}"]`)?.parentElement);
      return;
    }
    const anchor = event.target.closest('.slate-anchor-link');
    if (anchor) {
      event.preventDefault();
      if (pane === el.previewPane) revealAnchor(anchor.dataset.anchor);
      return;
    }
    const tag = event.target.closest('.slate-tag');
    if (tag) {
      event.preventDefault();
      dispatchEditorEvent('slate:tag', { tag: tag.dataset.tag });
      return;
    }
    const copy = event.target.closest('.slate-code-copy');
    if (copy) {
      event.preventDefault();
      event.stopPropagation();
      void copyCodeBlock(copy);
    }
  }

  // ---- Copy button on code blocks (0.25.0) ------------------------------------------------
  // Every fenced block that shows text gets a faint Copy button at its top right; cards,
  // diagrams and embeds draw something else and have none. It copies the block's text as
  // written, without the fences.
  async function copyCodeBlock(button) {
    const code = button.closest('.slate-code')?.querySelector('pre code');
    if (!code) return;
    const text = code.textContent || '';
    let done = false;
    try {
      await navigator.clipboard.writeText(text);
      done = true;
    } catch {
      // Older browsers and some webviews: copy a selection instead.
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.append(area);
      area.select();
      try { done = document.execCommand('copy'); } catch { done = false; }
      area.remove();
    }
    button.classList.toggle('is-copied', done);
    button.classList.toggle('is-failed', !done);
    button.title = done ? 'Copied' : 'Copy failed: select the text and copy it';
    clearTimeout(button.slateCopyTimer);
    button.slateCopyTimer = setTimeout(() => {
      button.classList.remove('is-copied', 'is-failed');
      button.title = 'Copy';
    }, 1600);
  }


  function handlePreviewChange(event) {
    const checkbox = event.target.closest('.task-checkbox');
    if (!checkbox) return;
    if (!state.interactiveTasks) return;
    const block = checkbox.closest('.live-block');
    if (!block || block.dataset.videoTask === 'true') return;

    const mark = checkbox.checked ? 'x' : ' ';
    const lines = (block.dataset.source || '').split('\n');
    const line = Number(checkbox.dataset.line || 0);
    if (!Number.isInteger(line) || line < 0 || line >= lines.length) return;
    lines[line] = lines[line].replace(
      /^((?:[ \t]*>[ \t]?)*[ \t]*[-+*]\s+\[)[ xX](\])/,
      (_, before, after) => `${before}${mark}${after}`
    );
    block.dataset.source = lines.join('\n');
    persistRenderedDocument();
  }












  function normaliseStoredOutlineOpen(value) {
    return value !== 'false';
  }

  function applyOutlineVisibility(open, options = {}) {
    state.outlineOpen = Boolean(open);
    el.workspaceBody?.classList.toggle('outline-closed', !state.outlineOpen);
    el.workspaceBody?.classList.toggle('outline-external', !state.outlinePanel);
    el.documentOutline?.setAttribute('aria-hidden', String(!state.outlineOpen));
    el.outlineToggle?.setAttribute('aria-expanded', String(state.outlineOpen));
    el.outlineClose?.setAttribute('aria-expanded', String(state.outlineOpen));
    updateOutlineControlState();
    if (options.persist !== false) writeSetting('slate.outlineOpen', state.outlineOpen);
    if (options.notify !== false) dispatchEditorEvent('slate:outline-toggle', { open: state.outlineOpen });
  }

  function updateOutlineControlState() {
    const complete = state.completionState.complete;
    const completionSuffix = complete ? ' · all tasks complete' : '';
    const gutterAction = state.outlineOpen ? 'Document outline is open' : 'Open document outline';
    const panelAction = 'Close document outline';

    if (el.outlineToggle) {
      el.outlineToggle.setAttribute('aria-label', `${gutterAction}${completionSuffix}`);
      el.outlineToggle.title = `${gutterAction}${completionSuffix}`;
    }
    if (el.outlineClose) {
      el.outlineClose.setAttribute('aria-label', `${panelAction}${completionSuffix}`);
      el.outlineClose.title = `${panelAction}${completionSuffix}`;
    }
  }

  function scheduleDocumentOutlineUpdate() {
    clearTimeout(state.outlineTimer);
    const markdown = selectedNote()?.content || '';
    state.outlineTimer = setTimeout(() => {
      state.outlineTimer = null;
      updateDocumentOutline(markdown);
    }, 40);
  }

  function refreshLiveBlockLineIndexes() {
    if (!el.previewPane) return;
    let lineIndex = 0;
    el.previewPane.querySelectorAll(':scope > .live-block').forEach(block => {
      block.dataset.lineIndex = String(lineIndex);
      lineIndex += String(block.dataset.source ?? '').split('\n').length;
    });
  }

  function parseDocumentOutline(markdown) {
    const lines = String(markdown ?? '').replace(/\r\n?/g, '\n').split('\n');
    const roots = [];
    const flat = [];
    const stack = [];
    let total = 0;
    let checked = 0;
    // Front matter is settings, not headings or tasks (Preview hides it).
    let frontMatterEnd = -1;
    if (lines[0]?.trimEnd() === '---') {
      frontMatterEnd = lines.findIndex((line, i) => i > 0 && (line.trimEnd() === '---' || line.trimEnd() === '...'));
    }

    // Its title (or subject) is the document's heading when it has no # heading (0.28.0).
    const titled = frontMatterEnd > 0 ? frontMatterHeading(markdown) : '';
    if (titled) {
      const node = { id: 'slate-heading-1', level: 1, lineIndex: 0, source: titled, title: titled, directTotal: 0, directChecked: 0, total: 0, checked: 0, children: [] };
      roots.push(node);
      stack.push(node);
      flat.push(node);
    }

    // Headings and tasks count only in text: not in front matter, code, comments (HTML and %%,
    // 0.33.0) or $$ maths.
    const textLines = new Set();
    forEachTextLine(lines, (_line, index) => textLines.add(index));

    lines.forEach((line, lineIndex) => {
      if (lineIndex <= frontMatterEnd || !textLines.has(lineIndex)) return;

      const headingMatch = line.match(/^(#{1,6})\s+(.+?)\s*$/);
      if (headingMatch) {
        const level = headingMatch[1].length;
        const rawTitle = headingMatch[2].replace(/\s+#+\s*$/, '');
        const node = {
          id: `slate-heading-${flat.length + 1}`,
          level,
          lineIndex,
          source: line,
          title: outlineHeadingText(rawTitle),
          directTotal: 0,
          directChecked: 0,
          total: 0,
          checked: 0,
          children: [],
        };

        while (stack.length && stack.at(-1).level >= level) stack.pop();
        if (stack.length) stack.at(-1).children.push(node);
        else roots.push(node);
        stack.push(node);
        flat.push(node);
        return;
      }

      const taskMatch = line.match(/^\s*[-+*]\s+\[([ xX>])\](?:\s+|$)/);
      if (!taskMatch) return;
      const isChecked = taskMatch[1].toLowerCase() === 'x';
      total += 1;
      if (isChecked) checked += 1;
      const section = stack.at(-1);
      if (section) {
        section.directTotal += 1;
        if (isChecked) section.directChecked += 1;
      }
    });

    const aggregate = node => {
      let nodeTotal = node.directTotal;
      let nodeChecked = node.directChecked;
      node.children.forEach(child => {
        aggregate(child);
        nodeTotal += child.total;
        nodeChecked += child.checked;
      });
      node.total = nodeTotal;
      node.checked = nodeChecked;
    };
    roots.forEach(aggregate);

    return {
      roots,
      flat,
      completion: {
        hasCheckboxes: total > 0,
        total,
        checked,
        unchecked: total - checked,
        complete: total > 0 && checked === total,
      },
    };
  }

  function outlineHeadingText(source) {
    let text = stripTextComments(String(source ?? ''));
    // Obsidian Markdown (0.33.0): no block ID or footnotes; maths shows its TeX; a wiki link its text.
    const blockId = blockIdOf(text);
    if (blockId) text = text.slice(0, blockId.start);
    text = replaceLineFootnotes(text, () => '');
    for (let index = text.indexOf('$'); index !== -1; index = text.indexOf('$', index + 1)) {
      const maths = mathsAt(text, index);
      if (maths) text = text.slice(0, index) + maths.tex + text.slice(maths.end);
    }
    text = text
      .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/!?\[\[([^\]]+)\]\]/g, (_, inner) => parseWikiTarget(inner).display)
      .replace(/<[^>]+>/g, '')
      .replace(/==/g, '')
      .replace(/[*_~`]/g, '')
      .replace(/\\([\\`*_[\]{}()#+.!-])/g, '$1')
      .trim();
    return text || 'Untitled section';
  }

  function updateDocumentOutline(markdown = selectedNote()?.content || '') {
    if (!el.outlineNavigation) return;
    const result = parseDocumentOutline(markdown);
    // Footnotes (0.33.0): one more entry, after the headings.
    const footnotes = footnoteOutline(markdown);
    const fragment = document.createDocumentFragment();

    if (!result.roots.length && !footnotes) {
      const empty = document.createElement('p');
      empty.className = 'outline-empty';
      empty.textContent = 'Add Markdown headings to create document navigation.';
      fragment.appendChild(empty);
    } else {
      const list = createOutlineList(result.roots);
      if (footnotes) list.appendChild(createFootnotesOutlineItem(footnotes));
      fragment.appendChild(list);
    }
    el.outlineNavigation.replaceChildren(fragment);

    const headingCount = result.flat.length;
    if (!headingCount) el.outlineSummary.textContent = 'No headings';
    else if (!result.completion.hasCheckboxes) {
      el.outlineSummary.textContent = `${headingCount} heading${headingCount === 1 ? '' : 's'} · no tasks`;
    } else {
      el.outlineSummary.textContent = `${headingCount} heading${headingCount === 1 ? '' : 's'} · ${result.completion.checked}/${result.completion.total} checked`;
    }
    if (footnotes) el.outlineSummary.textContent += ` · ${footnotes.count} footnote${footnotes.count === 1 ? '' : 's'}`;

    refreshLiveBlockLineIndexes();
    el.previewPane?.querySelectorAll('[data-outline-id]').forEach(element => {
      element.removeAttribute('data-outline-id');
      element.querySelector?.('[id^="slate-heading-"]')?.removeAttribute('id');
    });
    result.flat.forEach(node => {
      const block = el.previewPane?.querySelector(`:scope > .live-block[data-line-index="${node.lineIndex}"]`);
      if (!block) return;
      block.dataset.outlineId = node.id;
      const heading = block.querySelector('h1, h2, h3, h4, h5, h6');
      if (heading) heading.id = node.id;
    });

    applyDocumentCompletionState(result.completion);

    state.outline = { headings: result.roots.map(publicOutlineNode), completion: { ...result.completion }, footnotes };
    dispatchEditorEvent('slate:outline', getOutline());
  }

  function publicOutlineNode(node) {
    return {
      id: node.id,
      level: node.level,
      line: node.lineIndex,
      title: node.title,
      checked: node.checked,
      total: node.total,
      children: node.children.map(publicOutlineNode),
    };
  }

  function getOutline() {
    return structuredClone(state.outline);
  }

  function createOutlineList(nodes) {
    const list = document.createElement('ul');
    list.className = 'outline-list';
    nodes.forEach(node => {
      const item = document.createElement('li');
      item.className = 'outline-item';

      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'outline-link';
      button.dataset.outlineId = node.id;
      button.dataset.lineIndex = String(node.lineIndex);
      button.title = node.title;

      const status = document.createElement('span');
      status.className = 'outline-status';
      status.setAttribute('aria-hidden', 'true');
      if (node.total === 0) {
        button.classList.add('no-status');
        button.setAttribute('aria-label', `${node.title}; no checkboxes`);
      } else if (node.checked === node.total) {
        status.classList.add('complete');
        button.setAttribute('aria-label', `${node.title}; all ${node.total} checkboxes checked`);
      } else {
        button.setAttribute('aria-label', `${node.title}; ${node.checked} of ${node.total} checkboxes checked`);
      }

      const title = document.createElement('span');
      title.className = 'outline-title';
      title.textContent = node.title;
      if (node.total > 0) button.appendChild(status);
      button.appendChild(title);
      item.appendChild(button);
      if (node.children.length) item.appendChild(createOutlineList(node.children));
      list.appendChild(item);
    });
    return list;
  }

  function handleOutlineNavigationClick(event) {
    const button = event.target.closest('.outline-link');
    if (!button) return;
    event.preventDefault();
    event.stopPropagation();
    if (button.dataset.footnotes) revealFootnotes();
    else revealLine(Number(button.dataset.lineIndex));
  }

  /** Document navigation's Footnotes entry (0.33.0). */
  function createFootnotesOutlineItem(footnotes) {
    const item = document.createElement('li');
    item.className = 'outline-item outline-footnotes';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'outline-link no-status';
    button.dataset.footnotes = 'true';
    button.dataset.lineIndex = String(footnotes.line);
    button.title = `Footnotes (${footnotes.count})`;
    button.setAttribute('aria-label', `Footnotes; ${footnotes.count} note${footnotes.count === 1 ? '' : 's'}`);
    const title = document.createElement('span');
    title.className = 'outline-title';
    title.textContent = 'Footnotes';
    button.appendChild(title);
    item.appendChild(button);
    return item;
  }

  function revealLine(lineIndex) {
    if (!Number.isInteger(lineIndex) || lineIndex < 0) return;

    if (state.editorMode === 'edit' && state.view === 'source') {
      el.markdownEditor.revealLine(lineIndex);
      return;
    }
    // In Edit, selecting the heading would show its Markdown, so it only scrolls.
    if (state.editorMode === 'edit') {
      el.markdownEditor.scrollToLine(lineIndex);
      return;
    }

    refreshLiveBlockLineIndexes();
    const block = el.previewPane.querySelector(`:scope > .live-block[data-line-index="${lineIndex}"]`);
    if (!block) return;
    scrollPreviewElementIntoView(block, { behavior: 'smooth', block: 'start' });
    holdPreviewLine(lineIndex);
    block.classList.remove('outline-target');
    requestAnimationFrame(() => {
      block.classList.add('outline-target');
      setTimeout(() => block.classList.remove('outline-target'), 900);
    });
  }

  // ---- Keeping a revealed heading at the top (0.26.1) -------------------------------------------
  // A heading picked in the outline (or named by a link's #anchor) is scrolled to where it is now,
  // but diagrams, pictures and embeds above it can still be drawing and change height after that,
  // which left the heading part way down the page or above it. Until the reader scrolls, clicks or
  // types in the page (or 15 s pass), each change of size puts the heading back at the top.

  let previewHold = null;

  function releasePreviewHold() {
    if (!previewHold) return;
    previewHold.observer.disconnect();
    clearTimeout(previewHold.timer);
    for (const type of PREVIEW_HOLD_RELEASE) previewHold.pane.removeEventListener(type, releasePreviewHold, true);
    previewHold = null;
  }

  const PREVIEW_HOLD_RELEASE = ['wheel', 'touchstart', 'pointerdown', 'keydown'];

  function holdPreviewLine(lineIndex) {
    releasePreviewHold();
    const pane = el.previewPane;
    if (!pane || typeof ResizeObserver !== 'function') return;
    const align = () => {
      const block = pane.querySelector(`:scope > .live-block[data-line-index="${lineIndex}"]`);
      if (!block) return releasePreviewHold();
      const offset = block.getBoundingClientRect().top - pane.getBoundingClientRect().top;
      // An instant scroll also ends a smooth one still on its way to the old place.
      if (Math.abs(offset) > 1) pane.scrollTo({ top: Math.max(0, pane.scrollTop + offset), behavior: 'auto' });
    };
    let frame = 0;
    let primed = false;
    const observer = new ResizeObserver(() => {
      // The first call reports every block's present size: nothing has moved yet.
      if (!primed) return void (primed = true);
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(align);
    });
    for (const child of pane.children) observer.observe(child);
    previewHold = { pane, observer, timer: setTimeout(releasePreviewHold, 15000) };
    for (const type of PREVIEW_HOLD_RELEASE) pane.addEventListener(type, releasePreviewHold, { capture: true, passive: true });
  }

  /**
   * Puts a host's saved place back: the cursor or selection (offsets into the Markdown, kept in
   * every mode) without scrolling to it, then `topLine` at the top of the view, in any mode.
   */
  function restoreView({ selection, topLine, focus = false } = {}) {
    releasePreviewHold();
    if (Array.isArray(selection) && selection.length) {
      const length = el.markdownEditor.value.length;
      const clampOffset = value => Math.max(0, Math.min(length, Math.floor(Number(value)) || 0));
      el.markdownEditor.setSelectionRange(clampOffset(selection[0]), clampOffset(selection[1] ?? selection[0]), { scroll: false });
    }
    if (focus && state.editorMode === 'edit') el.markdownEditor.focus();
    const line = Number(topLine);
    if (Number.isInteger(line) && line >= 0) {
      if (state.editorMode === 'edit') el.markdownEditor.scrollToLine(line);
      else scrollPreviewToLine(line);
    }
  }

  /** The zero-based Markdown line at the top of the visible document (24px down). */
  function getTopLine() {
    if (state.editorMode === 'edit' || state.plainText) return el.markdownEditor.topLine();
    const top = el.previewPane.getBoundingClientRect().top + 24;
    let line = 0;
    for (const block of el.previewPane.querySelectorAll(':scope > .live-block[data-line-index]')) {
      if (block.getBoundingClientRect().top > top) break;
      line = Number(block.dataset.lineIndex);
    }
    return line;
  }

  function scrollPreviewToLine(lineIndex) {
    let target = null;
    for (const block of el.previewPane.querySelectorAll(':scope > .live-block[data-line-index]')) {
      if (Number(block.dataset.lineIndex) > lineIndex) break;
      target = block;
    }
    if (target) scrollPreviewElementIntoView(target, { block: 'start' });
  }

  function scrollPreviewElementIntoView(target, options = {}) {
    const pane = el.previewPane;
    if (!pane || !target || !pane.contains(target)) return;

    const behavior = options.behavior === 'smooth' ? 'smooth' : 'auto';
    const alignment = options.block === 'start' ? 'start' : 'nearest';
    const paneRect = pane.getBoundingClientRect();
    const targetRect = target.getBoundingClientRect();
    let top = pane.scrollTop;

    if (alignment === 'start') {
      top += targetRect.top - paneRect.top;
    } else if (targetRect.top < paneRect.top) {
      top += targetRect.top - paneRect.top;
    } else if (targetRect.bottom > paneRect.bottom) {
      top += targetRect.bottom - paneRect.bottom;
    } else {
      return;
    }

    pane.scrollTo({ top: Math.max(0, top), behavior });
  }

  function applyDocumentCompletionState(next) {
    const previous = state.completionState;
    const stateChanged = previous.hasCheckboxes !== next.hasCheckboxes
      || previous.total !== next.total
      || previous.checked !== next.checked
      || previous.complete !== next.complete;
    state.completionState = Object.freeze({ ...next });
    el.app?.setAttribute('data-document-complete', String(next.complete));
    updateOutlineControlState();
    if (!stateChanged) return;

    dispatchEditorEvent('slate:completion-change', { ...state.completionState });

    if (next.complete && !previous.complete) {
      dispatchEditorEvent('slate:document-complete', { ...state.completionState });
      state.completionCallbacks.forEach(callback => {
        try { callback({ ...state.completionState }); }
        catch (error) { console.error('Slate document-complete callback failed:', error); }
      });
    }
  }

  function normaliseStoredView(view) {
    return view === 'source' ? 'source' : 'live';
  }

  function normaliseWorkspaceMode(mode) {
    return mode === 'preview' || mode === 'source' ? mode : 'edit';
  }

  function getWorkspaceMode() {
    if (state.editorMode === 'view') return 'preview';
    return state.view === 'source' ? 'source' : 'edit';
  }

  function updateWorkspaceModeControls() {
    const workspaceMode = getWorkspaceMode();
    el.app.dataset.workspaceMode = workspaceMode;
    el.viewButtons.forEach(button => {
      const active = button.dataset.workspaceMode === workspaceMode;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
      button.disabled = state.readOnly;
    });
  }

  async function applyWorkspaceMode(mode, options = {}) {
    const before = getWorkspaceMode();
    const result = await applyWorkspaceModeNow(mode, options);
    const after = getWorkspaceMode();
    if (after !== before) dispatchEditorEvent('slate:mode-change', { mode: after, previous: before });
    return result;
  }

  async function applyWorkspaceModeNow(mode, options = {}) {
    mode = normaliseWorkspaceMode(mode);
    // A form filled in as its Preview stays in Preview; the host starts it again there.
    if (state.fill?.inPreview && mode !== 'preview' && !(state.readOnly && !options.allowReadOnly)) endFill('mode');
    if (state.compare && !options.keepCompare) finishCompare('mode');
    if (state.readOnly && mode !== 'preview' && !options.allowReadOnly) return getWorkspaceMode();
    if (mode === 'preview') {
      await applyEditorMode('view', options);
      return;
    }

    const targetView = mode === 'source' ? 'source' : 'live';
    if (state.editorMode === 'view') {
      state.view = targetView;
      writeSetting('slate.editorView', targetView);
      await applyEditorMode('edit', options);
    } else {
      applyView(targetView, options);
    }
  }

  async function applyReadOnly(readOnly) {
    const next = Boolean(readOnly);
    if (next === state.readOnly) return getWorkspaceMode();
    if (next && state.compare) finishCompare('read-only');

    if (next) {
      const currentMode = getWorkspaceMode();
      if (currentMode !== 'preview') state.lastWritableWorkspaceMode = currentMode;
      state.readOnly = true;
      el.app.dataset.readOnly = 'true';
      updateToolbarVisibility();
      await applyWorkspaceMode('preview', { allowReadOnly: true });
    } else {
      state.readOnly = false;
      el.app.dataset.readOnly = 'false';
      updateToolbarVisibility();
      await applyWorkspaceMode(state.lastWritableWorkspaceMode || 'edit', { allowReadOnly: true });
    }

    updateWorkspaceModeControls();
    // Bases drawn already follow the switch (0.42.2): reading can't change notes or save views.
    if (mountHost) repaintBases(mountHost);
    return getWorkspaceMode();
  }

  // Read only hides the toolbar, except for the Changes toggle when the host offers one.
  function updateToolbarVisibility() {
    const toggle = Boolean(state.changesToggle);
    el.changesToggle.hidden = !toggle;
    el.viewSwitcher.hidden = state.readOnly;
    el.formatToolbar.hidden = state.readOnly && !toggle;
  }

  function applyView(view, options = {}) {
    view = normaliseStoredView(view);
    if (state.editorMode !== 'edit' && !options.force) return;

    // Edit and Source are one CodeMirror editor; Edit adds the live preview. Their text sizes
    // differ, so a switch between them keeps the line at the top rather than the scroll offset.
    const switching = state.editorMode === 'edit' && state.view !== view && el.markdownEditor.livePreview !== (view === 'live');
    const topLine = switching ? el.markdownEditor.topLine() : null;
    state.view = view;
    writeSetting('slate.editorView', view);
    el.editorGrid.className = view === 'live' ? 'editor-grid source-view edit-view' : 'editor-grid source-view';
    el.markdownEditor.livePreview = view === 'live';
    if (topLine !== null) el.markdownEditor.scrollToLine(topLine);
    updateWorkspaceModeControls();

    if (options.render === false) return;
    clearTimeout(state.previewTimer);
    const note = selectedNote();
    if (note) el.markdownEditor.value = note.content || '';
    el.markdownEditor.readOnly = state.attachmentBusy;
  }


  function normaliseStoredEditorMode(mode) {
    return mode === 'view' ? 'view' : 'edit';
  }

  async function applyEditorMode(mode, options = {}) {
    mode = normaliseStoredEditorMode(mode);
    // Preview and the editor scroll separately; the line at the top carries across.
    const topLine = options.render !== false && state.editorMode !== mode ? getTopLine() : null;

    state.editorMode = mode;
    writeSetting('slate.editorMode', mode);
    el.app.dataset.editorMode = mode;
    el.formatControls.hidden = mode === 'view';
    el.formatToolbar.classList.toggle('preview-mode', mode === 'view');
    el.markdownEditor.readOnly = mode === 'view';

    if (mode === 'view' && state.plainText) {
      // A code file's Preview is the editor, read only, so it keeps its colours and stays fast
      // however long the file is (0.26.0).
      el.editorGrid.className = 'editor-grid source-view code-view';
      if (options.render !== false) await renderPreview();
      if (topLine !== null) el.markdownEditor.scrollToLine(topLine);
    } else if (mode === 'view') {
      el.editorGrid.className = 'editor-grid live-view view-only';
      if (options.render !== false) await renderPreview();
      if (topLine !== null) scrollPreviewToLine(topLine);
    } else {
      applyView(state.view, { force: true, render: options.render !== false });
      applyPreviewInteractivity();
      if (topLine !== null) el.markdownEditor.scrollToLine(topLine);
    }
    updateWorkspaceModeControls();
    if (state.changes) await renderChanges();
  }

  // The preview pane is read only (Preview mode); with interactiveTasks its boxes still tick.
  function applyPreviewInteractivity() {
    const taskInteractionAllowed = state.interactiveTasks;
    el.previewPane.classList.toggle('tasks-interactive', taskInteractionAllowed);
    el.previewPane.querySelectorAll('.task-checkbox').forEach(checkbox => {
      checkbox.disabled = !taskInteractionAllowed || checkbox.closest('.live-block')?.dataset.videoTask === 'true';
    });
    el.previewPane.querySelectorAll('.media-source-toggle').forEach(button => {
      button.hidden = true;
    });
  }


  function persistRenderedDocument() {
    const note = selectedNote();
    if (!note) return;
    ensureTrailingLiveBlankBlock();
    const markdown = ensureTrailingBlankLine([...el.previewPane.querySelectorAll(':scope > .live-block')]
      .map(block => block.dataset.source || '')
      .join('\n'));
    note.content = markdown;
    note.updatedAt = Date.now();
    el.markdownEditor.value = markdown;
    scheduleSave(note);
    updateDocumentStats();
    refreshLiveBlockLineIndexes();
    dispatchDocumentChange();
  }







  function markdownContinuationPrefix(before) {
    const task = before.match(/^(\s*[-+*]\s+)\[[ xX]\]\s+/);
    if (task) return `${task[1]}[ ] `;

    const unordered = before.match(/^(\s*[-+*]\s+)/);
    if (unordered) return unordered[1];

    const ordered = before.match(/^(\s*)(\d+)\.\s+/);
    if (ordered) return `${ordered[1]}${Number(ordered[2]) + 1}. `;

    const quote = before.match(/^(\s*>\s?)/);
    return quote ? quote[1] : '';
  }








  function applyStoredTheme(requestedTheme = 'auto') {
    const theme = requestedTheme === 'dark' || requestedTheme === 'light' || requestedTheme === 'paper'
      ? requestedTheme
      : (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    mountHost.dataset.theme = theme;
  }



  // Word count (0.35.0): words and characters of the text after any front matter, and of the
  // selection in Edit and Source. The status line shows them; hosts read getStats() or listen
  // for `slate:stats`.
  function countText(text) {
    const words = text.match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}'’_-]*/gu);
    return { words: words ? words.length : 0, characters: [...text.replace(/\r?\n/g, '')].length };
  }

  function bodyOf(text) {
    const m = /^---[ \t]*\r?\n[\s\S]*?\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/.exec(text);
    return m ? text.slice(m[0].length) : text;
  }

  function getStats() {
    const text = el.markdownEditor?.value || '';
    const stats = countText(bodyOf(text));
    const start = el.markdownEditor?.selectionStart ?? 0;
    const end = el.markdownEditor?.selectionEnd ?? 0;
    const selection = state.editorMode === 'edit' && end > start ? countText(text.slice(start, end)) : null;
    return { ...stats, selection };
  }

  let statsTimer = 0;
  let lastStats = '';
  function scheduleStats() {
    if (statsTimer) return;
    statsTimer = window.setTimeout(() => {
      statsTimer = 0;
      updateDocumentStats();
    }, 120);
  }

  function updateDocumentStats() {
    const stats = getStats();
    const plural = (n, word) => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`;
    el.documentStats.textContent = stats.selection
      ? `${stats.selection.words.toLocaleString()} of ${plural(stats.words, 'word')} · ${stats.selection.characters.toLocaleString()} of ${plural(stats.characters, 'character')}`
      : `${plural(stats.words, 'word')} · ${plural(stats.characters, 'character')}`;
    const key = JSON.stringify(stats);
    if (key === lastStats) return;
    lastStats = key;
    dispatchEditorEvent('slate:stats', stats);
  }

  function handleGlobalKeydown(event) {
    if (!(event.ctrlKey || event.metaKey)) return;
    const key = event.key.toLowerCase();
    if (key === 's') {
      event.preventDefault();
      if (!state.persistDocument) {
        dispatchEditorEvent('slate:save-request', { markdown: selectedNote()?.content || '', saveAs: event.shiftKey });
        return;
      }
      flushPendingSave();
      showToast('Saved locally');
    } else if (key === 'e' && !event.shiftKey) {
      event.preventDefault();
      if (state.readOnly) return;
      applyWorkspaceMode(state.editorMode === 'view' ? (state.view === 'source' ? 'source' : 'edit') : 'preview');
    } else if (key === 'o' && event.shiftKey) {
      event.preventDefault();
      applyOutlineVisibility(!state.outlineOpen);
    }
  }


  function applyFormatting(kind) {
    if (state.editorMode !== 'edit' || state.changes || state.fill) return;

    if (!selectedNote()) return;
    if (kind === 'video' || kind === 'video-task') {
      insertVideoTemplate(kind === 'video-task');
      return;
    }
    const selections = {
      bold: ['**', '**', 'bold text'],
      italic: ['*', '*', 'italic text'],
      strike: ['~~', '~~', 'struck text'],
      highlight: ['==', '==', 'highlighted text'],
      ...edition.selections,
      code: ['`', '`', 'code'],
      link: ['[', '](https://example.com)', 'link text'],
      wikilink: ['[[', ']]', 'Note Name'],
    };
    if (selections[kind]) {
      replaceSelection(...selections[kind]);
      return;
    }

    if (kind === 'heading') prefixSelectedLines('## ');
    if (kind === 'quote') prefixSelectedLines('> ');
    if (kind === 'task') prefixSelectedLines('- [ ] ');
    if (kind === 'codeblock') replaceSelection('```\n', '\n```', 'code');
  }

  function insertVideoTemplate(tracked = false) {
    const snippet = `${tracked ? '- [>] ' : ''}!video[title](url)`;
    const urlStart = snippet.lastIndexOf('(url)') + 1;
    const editor = el.markdownEditor;
    const start = editor.selectionStart;
    const end = editor.selectionEnd;
    const before = editor.value.slice(0, start);
    const after = editor.value.slice(end);
    const prefix = before && !before.endsWith('\n') ? '\n' : '';
    const suffix = after && !after.startsWith('\n') ? '\n' : '';
    editor.setRangeText(`${prefix}${snippet}${suffix}`, start, end, 'end');
    const selectionStart = start + prefix.length + urlStart;
    editor.value = ensureTrailingBlankLine(editor.value);
    editor.setSelectionRange(selectionStart, selectionStart + 3);
    editor.focus();
    handleSourceInput();
  }








  function replaceSelection(before, after, placeholder) {
    const editor = el.markdownEditor;
    const start = editor.selectionStart;
    const end = editor.selectionEnd;
    const selected = editor.value.slice(start, end) || placeholder;
    const replacement = `${before}${selected}${after}`;
    editor.setRangeText(replacement, start, end, 'end');
    const selectionStart = start + before.length;
    editor.setSelectionRange(selectionStart, selectionStart + selected.length);
    editor.focus();
    handleSourceInput();
  }

  function prefixSelectedLines(prefix) {
    const editor = el.markdownEditor;
    const start = editor.selectionStart;
    const end = editor.selectionEnd;
    const value = editor.value;
    const lineStart = value.lastIndexOf('\n', start - 1) + 1;
    const nextNewline = value.indexOf('\n', end);
    const lineEnd = nextNewline === -1 ? value.length : nextNewline;
    const selected = value.slice(lineStart, lineEnd);
    const replacement = selected.split('\n').map(line => `${prefix}${line}`).join('\n');
    editor.setRangeText(replacement, lineStart, lineEnd, 'select');
    editor.focus();
    handleSourceInput();
  }

  async function handlePaste(event) {
    if (state.editorMode !== 'edit') return;

    const files = clipboardFiles(event.clipboardData);
    if (files.length > 0) {
      event.preventDefault();
      await insertFiles(files, 'paste');
      return;
    }

    // Some applications copy images as data URLs inside HTML rather than as a File.
    const html = event.clipboardData?.getData('text/html') || '';
    const dataImage = html.match(/<img[^>]+src=["'](data:image\/[^"']+)["']/i)?.[1];
    if (dataImage) {
      event.preventDefault();
      try {
        const blob = await fetch(dataImage).then(response => response.blob());
        const extension = blob.type.split('/')[1]?.replace('jpeg', 'jpg') || 'png';
        await insertFiles([new File([blob], `pasted-image-${timestampForName()}.${extension}`, { type: blob.type })], 'paste');
      } catch (error) {
        showToast(`Could not paste image: ${error.message}`, true);
      }
      return;
    }
  }

  function clipboardFiles(clipboardData) {
    if (!clipboardData) return [];
    const files = [];
    for (const item of clipboardData.items || []) {
      if (item.kind === 'file') {
        const file = item.getAsFile();
        if (file) files.push(file);
      }
    }
    return files.length ? files : [...(clipboardData.files || [])];
  }

  function handleDragEnter(event) {
    if (state.editorMode !== 'edit' || !hasFiles(event.dataTransfer)) return;
    event.preventDefault();
    state.dragDepth += 1;
    el.dropOverlay.hidden = false;
  }


  function handleDragOver(event) {
    if (state.editorMode !== 'edit' || !hasFiles(event.dataTransfer)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  }


  function handleDragLeave(event) {
    if (state.editorMode !== 'edit' || !hasFiles(event.dataTransfer)) return;
    state.dragDepth = Math.max(0, state.dragDepth - 1);
    if (state.dragDepth === 0) el.dropOverlay.hidden = true;
  }


  async function handleDrop(event) {
    if (!hasFiles(event.dataTransfer)) return;
    event.preventDefault();
    state.dragDepth = 0;
    el.dropOverlay.hidden = true;
    if (state.editorMode !== 'edit') {
      showToast('Switch to Edit mode to insert files.');
      return;
    }
    await insertFiles([...event.dataTransfer.files], 'drop');
  }


  function hasFiles(dataTransfer) {
    return [...(dataTransfer?.types || [])].includes('Files');
  }

  function captureAttachmentInsertionPoint() {
    return {
      start: el.markdownEditor.selectionStart,
      end: el.markdownEditor.selectionEnd,
    };
  }

  function setAttachmentBusy(busy) {
    state.attachmentBusy = Boolean(busy);
    el.app.dataset.attachmentBusy = String(state.attachmentBusy);
    el.attachButton.disabled = state.attachmentBusy;
    el.attachInput.disabled = state.attachmentBusy;
    el.markdownEditor.readOnly = state.attachmentBusy || state.editorMode === 'view';
    el.previewPane.inert = state.attachmentBusy;
  }

  async function insertFiles(files, source = 'picker') {
    if (state.editorMode !== 'edit' || state.attachmentBusy || state.changes || state.fill) return;
    files = [...(files || [])].filter(file => file instanceof File);
    if (files.length === 0) return;

    const bookmark = captureAttachmentInsertionPoint();
    setAttachmentBusy(true);

    try {
      const inserted = state.attachmentHandler
        ? await uploadAttachmentsThroughHost(files, source)
        : await createStandaloneAttachments(files);

      if (!inserted.length) {
        showToast('Attachment upload was cancelled or returned no usable files.');
        return;
      }

      insertAttachmentsIntoSourceEditor(inserted, bookmark);

      showToast(`${inserted.length} attachment${inserted.length === 1 ? '' : 's'} inserted`);
    } catch (error) {
      console.error(error);
      showToast(`Attachment upload failed: ${error.message || error}`, true);
    } finally {
      setAttachmentBusy(false);
    }
  }

  async function createStandaloneAttachments(files) {
    const inserted = [];
    for (const file of files) {
      try {
        const record = await storeAttachment(file);
        const label = escapeMarkdownLabel(record.name || 'attachment');
        const kind = isImageFile(file) ? 'image' : isVideoFile(file) ? 'video' : 'file';
        const target = `attachment://${record.id}`;
        inserted.push({
          file,
          kind,
          label,
          url: target,
          snippet: attachmentMarkdown(kind, label, target),
        });
      } catch (error) {
        console.error(error);
        showToast(`Could not store ${file.name}: ${error.message}`, true);
      }
    }
    return inserted;
  }

  async function uploadAttachmentsThroughHost(files, source) {
    let returned;
    try {
      returned = await state.attachmentHandler([...files], { source });
    } catch (error) {
      throw new Error(error?.message || 'The host attachment handler rejected the files.');
    }

    if (returned == null) return [];
    if (!Array.isArray(returned)) {
      throw new TypeError('The host attachment handler must return an array of uploaded attachments.');
    }

    const inserted = [];
    let invalidCount = 0;
    returned.forEach((result, index) => {
      if (!result) return;
      const original = result.file instanceof File ? result.file : files[index] || null;
      const markdown = typeof result.markdown === 'string' ? result.markdown.trim() : '';
      if (markdown) {
        inserted.push({
          file: original,
          kind: normaliseAttachmentKind(result.kind, original),
          label: result.label || original?.name || 'attachment',
          url: typeof result.url === 'string' ? result.url : '',
          snippet: markdown,
        });
        return;
      }

      const url = typeof result.url === 'string' ? result.url.trim() : '';
      if (!url) {
        invalidCount += 1;
        return;
      }
      const kind = normaliseAttachmentKind(result.kind, original);
      const label = escapeMarkdownLabel(result.label || original?.name || 'attachment');
      inserted.push({ file: original, kind, label, url, snippet: attachmentMarkdown(kind, label, url) });
    });

    if (invalidCount) {
      showToast(`${invalidCount} uploaded attachment${invalidCount === 1 ? '' : 's'} had no URL or Markdown and were skipped.`, true);
    }
    return inserted;
  }

  function normaliseAttachmentKind(kind, file) {
    if (kind === 'image' || kind === 'video' || kind === 'file') return kind;
    if (file && isImageFile(file)) return 'image';
    if (file && isVideoFile(file)) return 'video';
    return 'file';
  }

  function attachmentMarkdown(kind, label, url) {
    if (kind === 'image') return `![${label}](${url})`;
    if (kind === 'video') return `!video[${label}](${url})`;
    return `[${label}](${url})`;
  }

  function insertAttachmentsIntoSourceEditor(inserted, bookmark) {
    const editor = el.markdownEditor;
    const start = Math.max(0, Math.min(editor.value.length, bookmark.start));
    const end = Math.max(start, Math.min(editor.value.length, bookmark.end));
    const snippets = inserted.map(item => item.snippet);
    const prefix = start > 0 && !/\s$/.test(editor.value.slice(0, start)) ? '\n\n' : '';
    const suffix = start < editor.value.length && !/^\s/.test(editor.value.slice(start)) ? '\n\n' : '';
    editor.setRangeText(prefix + snippets.join('\n\n') + suffix, start, end, 'end');
    editor.focus();
    handleSourceInput();
  }


  async function storeAttachment(file) {
    const id = uuid();
    const name = cleanFileName(file.name || `attachment-${timestampForName()}`);
    const record = {
      id,
      name,
      mimeType: file.type || 'application/octet-stream',
      size: file.size,
      blob: file.slice(0, file.size, file.type || 'application/octet-stream'),
      createdAt: Date.now(),
    };
    await putRecord(ATTACHMENT_STORE, record);
    return record;
  }

  function cleanFileName(name) {
    return name.replace(/[\\/:*?"<>|]/g, '_').slice(0, 220) || 'attachment';
  }

  function escapeMarkdownLabel(name) {
    return cleanFileName(name).replace(/([\[\]])/g, '\\$1');
  }

  function isImageFile(file) {
    return file.type.startsWith('image/') || /\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i.test(file.name);
  }

  function isVideoFile(file) {
    return file.type.startsWith('video/') || /\.(mp4|m4v|webm|ogv|ogg|mov)$/i.test(file.name);
  }








  function timestampForName() {
    return new Date().toISOString().replace(/[:.]/g, '-');
  }

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
    return `${(bytes / (1024 ** index)).toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
  }


  // Compare shows another version of the document inline (CodeMirror's merge view): text only
  // in the other version is red, text only in this document green, and each difference has
  // buttons to keep this document's text or take the other version's. The document is edited
  // in place, so saving works as usual; Done (or endCompare) closes the comparison.
  async function startCompare(markdown, options = {}) {
    if (state.readOnly) throw new Error('Compare needs an editable document; call setReadOnly(false) first.');
    const other = ensureTrailingBlankLine(String(markdown ?? '').replace(/\r\n?/g, '\n'));
    const label = String(options.label || 'Other version').trim() || 'Other version';
    if (state.compare) finishCompare('restart', { notify: false });
    if (state.changes) hideChanges('compare');
    if (state.fill) endFill('compare');
    const previousMode = getWorkspaceMode();
    if (previousMode !== 'source') await applyWorkspaceMode('source', { keepCompare: true });
    state.compare = { label, previousMode, other };
    el.compareLabel.textContent = label;
    el.compareUseAll.textContent = `Use all of ${label}`;
    el.compareBar.hidden = false;
    el.app.dataset.comparing = 'true';
    el.markdownEditor.startCompare(other, {
      control: compareControl,
      onChange: () => queueMicrotask(updateCompareSummary),
    });
    updateCompareSummary();
    el.markdownEditor.focus();
    return compareSnapshot();
  }

  function compareControl(type, action) {
    const button = ownerDocument.createElement('button');
    button.type = 'button';
    // CodeMirror colours name=accept green and name=reject red, matching the legend.
    button.name = type;
    button.className = `compare-chunk-button compare-chunk-${type === 'accept' ? 'keep' : 'take'}`;
    button.textContent = type === 'accept' ? 'Keep this' : `Use ${state.compare?.label || 'theirs'}`;
    button.title = type === 'accept'
      ? 'Keep this document\'s text here'
      : `Replace this part with ${state.compare?.label || 'the other version'}`;
    button.onmousedown = event => {
      event.preventDefault();
      action(event);
    };
    return button;
  }

  function compareSnapshot() {
    if (!state.compare) return { comparing: false, label: '', differences: 0 };
    return { comparing: true, label: state.compare.label, differences: el.markdownEditor.differences };
  }

  function updateCompareSummary() {
    if (!state.compare) return;
    const count = el.markdownEditor.differences;
    el.compareSummary.textContent = count === 0
      ? 'No differences left'
      : `${count} ${count === 1 ? 'difference' : 'differences'}`;
    el.compareBar.classList.toggle('compare-resolved', count === 0);
    el.compareUseAll.disabled = count === 0;
  }

  function useAllOfCompare() {
    if (!state.compare || state.editorMode !== 'edit') return;
    el.markdownEditor.value = state.compare.other;
    handleSourceInput();
    updateCompareSummary();
  }

  // Ends the comparison, keeping the document as it now stands. Returns what was left.
  function finishCompare(reason = 'done', options = {}) {
    if (!state.compare) return compareSnapshot();
    const snapshot = compareSnapshot();
    const { previousMode } = state.compare;
    state.compare = null;
    el.markdownEditor.endCompare();
    el.compareBar.hidden = true;
    delete el.app.dataset.comparing;
    if (reason === 'done' && previousMode !== 'source') applyWorkspaceMode(previousMode);
    if (options.notify !== false) {
      dispatchEditorEvent('slate:compare-end', {
        reason,
        label: snapshot.label,
        differences: snapshot.differences,
        markdown: selectedNote()?.content || '',
      });
    }
    return snapshot;
  }

  // Show Changes is for reading: how the document differs from another version (or one version
  // from another), drawn read only in place of the document. Preview draws it rendered, word by
  // word (changes.js); Edit and Source show the Markdown, with the merge view used by Compare.
  async function showChanges(markdown, options = {}) {
    if (state.compare) finishCompare('changes');
    if (state.fill) endFill('changes');
    const normalise = text => ensureTrailingBlankLine(String(text ?? '').replace(/\r\n?/g, '\n'));
    const label = String(options.label || '').trim() || 'the other version';
    const toLabel = String(options.toLabel || '').trim();
    state.changes = {
      from: normalise(markdown),
      to: options.to === undefined || options.to === null ? null : normalise(options.to),
      label,
      toLabel,
      count: 0,
    };
    updateChangesToggle();
    el.changesTitle.textContent = toLabel ? `Changes from ${label} to ${toLabel}` : `Changes since ${label}`;
    el.app.dataset.showingChanges = 'true';
    el.changesPane.hidden = false;
    await renderChanges();
    el.changesPreview.scrollTop = 0;
    return changesSnapshot();
  }

  async function renderChanges() {
    const changes = state.changes;
    if (!changes) return;
    const generation = ++state.changesGeneration;
    const to = changes.to ?? ensureTrailingBlankLine(selectedNote()?.content || '');
    const form = state.editorMode === 'view' ? 'preview' : 'source';
    el.changesPane.dataset.form = form;
    let count;
    if (form === 'preview') {
      count = await renderChangesPreview(changes.from, to, generation);
      if (generation !== state.changesGeneration) return;
    } else {
      if (!state.changesEditor) {
        state.changesEditor = createSourceEditor(el.changesSource, { ariaLabel: 'Changes in the Markdown source', slashCommands: false, folding: false });
        state.changesEditor.readOnly = true;
      }
      const editor = state.changesEditor;
      editor.endCompare();
      editor.replaceDocument(to);
      editor.startCompare(changes.from, { control: false });
      count = editor.differences;
    }
    changes.count = count;
    el.changesSummary.textContent = count === 0 ? 'No changes' : `${count} ${count === 1 ? 'change' : 'changes'}`;
    el.changesPrevious.disabled = count === 0;
    el.changesNext.disabled = count === 0;
  }

  /** Draws the change from `from` to `to` in the changes pane; returns how many changes there are. */
  async function renderChangesPreview(from, to, generation) {
    const pane = el.changesPreview;
    destroyMediaPlayers(pane);
    const plan = planChanges(splitMarkdownIntoLiveBlocks(from), splitMarkdownIntoLiveBlocks(to));
    const fragment = document.createDocumentFragment();
    const footnotes = footnoteNumbering(to);
    withFootnotes(footnotes, () => plan.items.forEach(item => {
      let block;
      if (item.type === 'changed') {
        block = createLiveBlock(item.to);
        markWordChanges(block, createLiveBlock(item.from));
        block.classList.add('slate-diff-changed');
      } else {
        block = createLiveBlock(item.source);
        if (item.type !== 'same') block.classList.add(`slate-diff-${item.type}`);
      }
      if (item.first) block.classList.add('slate-diff-first');
      fragment.appendChild(block);
    }));
    pane.replaceChildren(fragment);
    const notesSection = footnotesSection(footnotes);
    if (notesSection) pane.appendChild(notesSection);
    hydrateObsidian(pane);
    hydrateDiagrams(pane);
    hydrateCode(pane);
    hydrateEmbeds(pane);
    hydrateCards(pane);
    await hydrateAttachments(pane);
    if (generation !== state.changesGeneration) return plan.changes;
    hydrateWikiLinks(pane);
    // Read only: boxes don't tick and videos don't count as watched here.
    pane.querySelectorAll('.task-checkbox').forEach(checkbox => { checkbox.disabled = true; });
    pane.querySelectorAll('.media-source-toggle').forEach(button => { button.hidden = true; });
    return plan.changes;
  }

  /** Scrolls to the next (1) or previous (-1) change. */
  function goToChange(direction) {
    if (!state.changes) return;
    if (el.changesPane.dataset.form === 'source') {
      state.changesEditor?.goToChange(direction);
      return;
    }
    const pane = el.changesPreview;
    const top = pane.getBoundingClientRect().top + 24;
    const marks = [...pane.querySelectorAll('.slate-diff-first')];
    const target = direction > 0
      ? marks.find(mark => mark.getBoundingClientRect().top > top + 8)
      : marks.findLast(mark => mark.getBoundingClientRect().top < top - 8);
    if (!target) return;
    pane.scrollTo({ top: Math.max(0, pane.scrollTop + target.getBoundingClientRect().top - top) });
    target.classList.remove('outline-target');
    requestAnimationFrame(() => target.classList.add('outline-target'));
    setTimeout(() => target.classList.remove('outline-target'), 1400);
  }

  // The toolbar's Changes button: the host decides what to compare with (setChangesToggle).
  async function toggleChanges() {
    if (state.changes) {
      hideChanges('done');
      return;
    }
    if (!state.changesToggle) return;
    el.changesToggle.disabled = true;
    try {
      await state.changesToggle();
    } catch (error) {
      console.error('Slate changes toggle failed:', error);
    } finally {
      el.changesToggle.disabled = false;
    }
  }

  function updateChangesToggle() {
    const on = Boolean(state.changes);
    el.changesToggle.classList.toggle('active', on);
    el.changesToggle.setAttribute('aria-pressed', String(on));
  }

  function changesSnapshot() {
    if (!state.changes) return { showing: false, label: '', toLabel: '', changes: 0 };
    const { label, toLabel, count } = state.changes;
    return { showing: true, label, toLabel, changes: count };
  }

  // Goes back to the document. Returns what was shown.
  function hideChanges(reason = 'done', options = {}) {
    if (!state.changes) return changesSnapshot();
    const snapshot = changesSnapshot();
    state.changes = null;
    state.changesGeneration += 1;
    el.changesPane.hidden = true;
    delete el.app.dataset.showingChanges;
    destroyMediaPlayers(el.changesPreview);
    el.changesPreview.replaceChildren();
    state.changesEditor?.endCompare();
    updateChangesToggle();
    if (options.notify !== false) {
      dispatchEditorEvent('slate:changes-end', { reason, label: snapshot.label, toLabel: snapshot.toLabel });
    }
    return snapshot;
  }

  // Fill mode (forms, see forms.js): the template drawn as in Preview, with real inputs for its
  // fields and its <!-- comments --> shown as hints for the person filling it in. The answers
  // stay here; Send checks them and hands them to the host (slate:form-submit), which sends them.
  async function startFill(options = {}) {
    // A workflow step (Collumii 0.96.84): the host gives the template, the one section to fill in
    // and the answers of the sections before it, which show-if questions may look at.
    const template = typeof options.template === 'string' ? options.template : null;
    const form = parseForm(template ?? (selectedNote()?.content || ''));
    if (!form) throw new Error('This document is not a form template: its front matter has no form key.');
    if (form.error) throw new Error(form.error);
    const section = String(options.section || '');
    if (section && !form.sections.some(s => s.id === section)) throw new Error(`This form has no section ${section}.`);
    const earlier = options.earlier && typeof options.earlier === 'object' ? { ...options.earlier } : {};
    if (state.compare) finishCompare('fill');
    if (state.changes) hideChanges('fill');
    const inPreview = Boolean(options.inPreview);
    const readOnly = Boolean(options.readOnly);
    if (inPreview && getWorkspaceMode() !== 'preview') await applyWorkspaceModeNow('preview', { allowReadOnly: true });
    if (state.fill) endFill('restart', { notify: false });
    // person ({ name, email }) fills in the @name and @email defaults (Metatrash 0.95.19).
    const person = options.person && typeof options.person === 'object' ? { name: String(options.person.name || ''), email: String(options.person.email || '') } : {};
    state.fill = { form, answers: {}, problems: new Map(), generation: 0, uid: uuid().slice(0, 8), busy: false, inPreview, readOnly, person, serverFills: new Set(), hiddenKey: '', template, section, earlier, pane: el.fillForm, statusEl: el.fillStatus, submitEl: el.fillSubmit };
    setFillAnswers(options.answers);
    el.fillTitle.textContent = fillTitle(state.fill);
    el.fillSubmit.textContent = String(options.submitLabel || 'Send');
    el.fillSubmit.hidden = readOnly || options.submit === false;
    el.fillSubmit.disabled = false;
    el.fillClose.hidden = inPreview;
    setFillStatus(options.status || '');
    el.app.dataset.filling = 'true';
    if (inPreview) el.app.dataset.fillInPreview = 'true';
    else delete el.app.dataset.fillInPreview;
    el.fillPane.hidden = false;
    await renderFill();
    el.fillForm.scrollTop = 0;
    return fillSnapshot();
  }

  /** Answers as the host gave them, kept only for fields the form has, in the right shape. */
  function setFillAnswers(answers, fill = state.fill) {
    if (!fill) return;
    const given = answers && typeof answers === 'object' ? answers : {};
    fill.answers = {};
    fill.serverFills = new Set();
    fill.form.fields.forEach(field => {
      let value = given[field.name];
      // A field not answered yet starts at its default; @name or @email the host couldn't say is
      // left to the server, which fills it in when the answer is left out.
      if (value === undefined && field.default) {
        value = defaultAnswer(field, fill.person);
        if (value === null) {
          fill.serverFills.add(field.name);
          value = '';
        }
      }
      // Photos are data URLs taken here; paths from a filed copy can't be sent again.
      if (field.type === 'photo') fill.answers[field.name] = Array.isArray(value) ? value.filter(v => typeof v === 'string' && /^data:image\/(jpeg|png);base64,/.test(v)).slice(0, photoLimit(field)) : [];
      else if (field.multi) fill.answers[field.name] = Array.isArray(value) ? value.map(String).filter(v => field.options.includes(v)) : [];
      else fill.answers[field.name] = value === undefined || value === null || Array.isArray(value) ? '' : String(value);
    });
  }

  /** The fields asked now (show-if) and the body lines of those that are not. */
  function fillVisibility(fill) {
    // A field the server fills in counts as answered.
    const answers = { ...fill.answers, ...(fill.earlier || {}) };
    for (const name of serverFilled(fill)) answers[name] = '@';
    const today = localToday();
    let asked = askedFields(fill.form, answers, today);
    // One section of a workflow: only its questions are asked; the others are not shown.
    if (fill.section) asked = new Set([...asked].filter(name => fill.form.fields.find(f => f.name === name)?.section === fill.section));
    const hidden = hiddenLines(fill.form, asked);
    if (fill.section) for (const line of sectionHidden(fill.form, fill.section)) hidden.add(line);
    // Auto flow holds back the steps after the first one not finished.
    const flow = flowHidden(fill.form, fill.answers, today, asked, { serverFills: serverFilled(fill) });
    for (const line of flow.hidden) hidden.add(line);
    const shown = new Set([...asked].filter(name => !flow.hidden.has(fill.form.fields.find(f => f.name === name).line)));
    return { asked, shown, hidden, waiting: flow.waiting, key: [...hidden].sort((a, b) => a - b).join(',') };
  }

  /** The fields the server fills in: @name or @email defaults still blank. */
  function serverFilled(fill) {
    return new Set([...fill.serverFills].filter(name => !String(fill.answers[name] ?? '').trim()));
  }

  // The template changed while it was being filled in: draw the new one, keeping the answers.
  async function refreshFill() {
    const fill = state.fill;
    // A workflow step fills in the template the host gave, not the document.
    if (fill.template !== null && fill.template !== undefined) return;
    const form = parseForm(selectedNote()?.content || '');
    if (!form || form.error) {
      endFill('replaced');
      return;
    }
    const answers = fill.answers;
    fill.form = form;
    setFillAnswers(answers);
    el.fillTitle.textContent = fillTitle(fill);
    await renderFill();
  }

  function fillTitle(fill) {
    return fill.readOnly || fill.inPreview ? fill.form.title : `Filling in: ${fill.form.title}`;
  }

  /** Whether a fill still shows: the page's, or a dashboard card's (fill.card) still on the page. */
  function fillAlive(fill) {
    return Boolean(fill) && (fill.card ? fill.pane.isConnected : state.fill === fill);
  }

  async function renderFill(fill = state.fill) {
    if (!fill) return;
    const generation = ++fill.generation;
    const pane = fill.pane;
    destroyMediaPlayers(pane);
    const visibility = fillVisibility(fill);
    fill.hiddenKey = visibility.key;
    let { markdown, hints } = fillMarkdown(fill.form, visibility.hidden);
    if (visibility.waiting) markdown += '\n\n*The next step appears when this one is done.*';
    const fragment = document.createDocumentFragment();
    const footnotes = footnoteNumbering(markdown);
    withFootnotes(footnotes, () => splitMarkdownIntoLiveBlocks(markdown).forEach(source => fragment.appendChild(createLiveBlock(source))));
    pane.replaceChildren(fragment);
    const notesSection = footnotesSection(footnotes);
    if (notesSection) pane.appendChild(notesSection);
    placeFormMarks(pane, fill, hints);
    hydrateObsidian(pane);
    hydrateDiagrams(pane);
    hydrateCode(pane);
    hydrateEmbeds(pane);
    hydrateCards(pane);
    await hydrateAttachments(pane);
    if (!fillAlive(fill) || generation !== fill.generation) return;
    hydrateWikiLinks(pane);
    // The document's own task boxes and videos are not answers.
    pane.querySelectorAll('.task-checkbox').forEach(checkbox => { checkbox.disabled = true; });
    pane.querySelectorAll('.media-source-toggle').forEach(button => { button.hidden = true; });
    // Read only (a page that can't send it): the fields show, greyed out.
    pane.classList.toggle('form-read-only', fill.readOnly);
    if (fill.readOnly) pane.querySelectorAll('.form-field input, .form-field textarea, .form-field select').forEach(control => { control.disabled = true; });
    showFillProblems({}, fill);
  }

  /** Puts a field's inputs in place of each field mark and a hint in place of each comment mark. */
  function placeFormMarks(pane, fill, hints) {
    const walker = document.createTreeWalker(pane, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) {
      if (/[]/.test(walker.currentNode.nodeValue)) nodes.push(walker.currentNode);
    }
    nodes.forEach(node => {
      const text = node.nodeValue;
      const fragment = document.createDocumentFragment();
      let last = 0;
      for (const match of text.matchAll(/(\d+)|(\d+)/g)) {
        if (match.index > last) fragment.appendChild(document.createTextNode(text.slice(last, match.index)));
        if (match[1] !== undefined) {
          const field = fill.form.fields[Number(match[1])];
          if (field) fragment.appendChild(createFieldWidget(fill, field));
        } else {
          const hint = document.createElement('span');
          hint.className = 'form-hint';
          hint.textContent = hints[Number(match[2])] || '';
          fragment.appendChild(hint);
        }
        last = match.index + match[0].length;
      }
      if (last < text.length) fragment.appendChild(document.createTextNode(text.slice(last)));
      node.replaceWith(fragment);
    });
    pane.querySelectorAll('.form-hint').forEach(hint => {
      const block = hint.closest('.live-block');
      if (block && block.textContent.trim() === hint.textContent.trim()) hint.classList.add('form-hint-block');
    });
  }

  function fieldLabel(field) {
    return field.label || field.name.replace(/_/g, ' ');
  }

  function createFieldWidget(fill, field) {
    const wrap = document.createElement('span');
    wrap.className = `form-field form-field-${field.type}${field.multi ? ' form-field-multi' : ''}`;
    wrap.dataset.field = field.name;
    const id = `slate-${fill.uid}-${field.name}`;
    const label = fieldLabel(field);
    const value = fill.answers[field.name];
    const error = document.createElement('span');
    error.className = 'form-error';
    error.id = `${id}-error`;
    error.hidden = true;
    const describe = control => {
      control.setAttribute('aria-describedby', error.id);
      if (field.required) control.setAttribute('aria-required', 'true');
    };
    const option = (type, name, optionValue, text, checked) => {
      const item = document.createElement('label');
      item.className = 'form-option';
      const input = document.createElement('input');
      input.type = type;
      input.name = name;
      input.value = optionValue;
      input.checked = checked;
      const caption = document.createElement('span');
      caption.textContent = text;
      item.append(input, caption);
      return item;
    };
    if (field.type === 'choice' || field.type === 'yesno') {
      const group = document.createElement('span');
      group.className = 'form-options';
      group.setAttribute('role', field.multi ? 'group' : 'radiogroup');
      group.setAttribute('aria-label', label);
      describe(group);
      const options = field.type === 'yesno' ? ['Yes', 'No'] : field.options;
      options.forEach(text => {
        const checked = field.multi ? value.includes(text) : value === text;
        group.appendChild(option(field.multi ? 'checkbox' : 'radio', id, text, text, checked));
      });
      wrap.appendChild(group);
    } else if (field.type === 'photo') {
      wrap.appendChild(createPhotoPicker(fill, field, id, label, describe));
    } else if (field.type === 'sign') {
      const item = option('checkbox', id, 'true', 'Sign: your name and the time are added when you send it', value === 'true');
      item.classList.add('form-sign');
      describe(item.querySelector('input'));
      wrap.appendChild(item);
    } else {
      let control;
      if (field.type === 'textarea') {
        control = document.createElement('textarea');
        control.rows = Number(field.attrs.rows) || 4;
      } else if (field.type === 'select') {
        control = document.createElement('select');
        const none = document.createElement('option');
        none.value = '';
        none.textContent = field.placeholder || 'Choose…';
        control.appendChild(none);
        field.options.forEach(text => {
          const item = document.createElement('option');
          item.value = text;
          item.textContent = text;
          control.appendChild(item);
        });
      } else {
        control = document.createElement('input');
        const types = { email: 'email', phone: 'tel', date: 'date', time: 'time' };
        control.type = types[field.type] || 'text';
        if (field.type === 'number') control.inputMode = 'decimal';
        if (field.type === 'date' || field.type === 'time') {
          const today = localToday();
          if (field.attrs.min) control.min = field.attrs.min === 'today' ? today : field.attrs.min;
          if (field.attrs.max) control.max = field.attrs.max === 'today' ? today : field.attrs.max;
        }
      }
      if (field.type === 'text' || field.type === 'textarea') {
        const max = Number(field.attrs.max) || (field.type === 'textarea' ? 5000 : 200);
        control.maxLength = max;
        if (field.type === 'text') control.size = Math.max(12, Math.min(48, max));
      }
      control.id = id;
      control.className = 'form-control';
      control.setAttribute('aria-label', label);
      if (field.placeholder && field.type !== 'select') control.placeholder = field.placeholder;
      else if (fill.serverFills.has(field.name)) control.placeholder = field.default === '@email' ? 'Your email, added when sent' : 'Your name, added when sent';
      control.value = value;
      describe(control);
      wrap.appendChild(control);
    }
    wrap.appendChild(error);
    return wrap;
  }

  // Photo fields (Metatrash 0.95.19): Take photo (the camera, on a phone) and Choose photo add
  // pictures, scaled here to at most PHOTO_SIDE pixels on the long side and made JPEG, which
  // also leaves out where and on what they were taken. Each shows as a thumbnail to remove.
  const PHOTO_SIDE = 1600;
  const PHOTO_QUALITY = 0.85;

  function createPhotoPicker(fill, field, id, label, describe) {
    const box = document.createElement('span');
    box.className = 'form-photos';
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', label);
    describe(box);
    const photos = fill.answers[field.name] || [];
    photos.forEach((src, index) => {
      const item = document.createElement('span');
      item.className = 'form-photo';
      const img = document.createElement('img');
      img.src = src;
      img.alt = photos.length > 1 ? `${label} ${index + 1}` : label;
      item.appendChild(img);
      if (!fill.readOnly) {
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'form-photo-remove';
        remove.dataset.photoRemove = String(index);
        remove.setAttribute('aria-label', `Remove ${img.alt}`);
        remove.title = 'Remove';
        remove.textContent = '×';
        item.appendChild(remove);
      }
      box.appendChild(item);
    });
    const limit = photoLimit(field);
    if (photos.length < limit) {
      const add = (text, capture) => {
        const button = document.createElement('label');
        button.className = 'form-photo-add';
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'image/*';
        input.dataset.photoInput = 'true';
        if (capture) input.setAttribute('capture', 'environment');
        else if (limit - photos.length > 1) input.multiple = true;
        if (fill.readOnly) input.disabled = true;
        const caption = document.createElement('span');
        caption.textContent = text;
        button.append(input, caption);
        return button;
      };
      // A phone offers its camera; elsewhere Take photo would only choose a file too.
      const phone = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
      if (phone) box.appendChild(add('Take photo', true));
      box.appendChild(add(photos.length ? 'Add photo' : 'Choose photo', false));
    }
    if (!photos.length && fill.readOnly) {
      const none = document.createElement('span');
      none.className = 'form-photo-none';
      none.textContent = 'Photo';
      box.appendChild(none);
    }
    box.id = id;
    return box;
  }

  /** A picture file as a JPEG data URL, at most PHOTO_SIDE pixels on its long side. */
  async function scalePhoto(file) {
    let source;
    let width;
    let height;
    try {
      source = await createImageBitmap(file, { imageOrientation: 'from-image' });
      ({ width, height } = source);
    } catch {
      const url = URL.createObjectURL(file);
      try {
        source = await new Promise((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve(img);
          img.onerror = () => reject(new Error('This picture can’t be read.'));
          img.src = url;
        });
        width = source.naturalWidth;
        height = source.naturalHeight;
      } finally {
        setTimeout(() => URL.revokeObjectURL(url), 0);
      }
    }
    if (!width || !height) throw new Error('This picture can’t be read.');
    const scale = Math.min(1, PHOTO_SIDE / Math.max(width, height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext('2d');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    source.close?.();
    return canvas.toDataURL('image/jpeg', PHOTO_QUALITY);
  }

  async function addPhotos(field, input, fill = state.fill) {
    const files = [...(input.files || [])];
    input.value = '';
    if (!fill || fill.readOnly || !files.length) return;
    const room = photoLimit(field) - (fill.answers[field.name] || []).length;
    const added = [];
    let failed = false;
    for (const file of files.slice(0, Math.max(0, room))) {
      try {
        added.push(await scalePhoto(file));
      } catch {
        failed = true;
      }
    }
    if (!fillAlive(fill)) return;
    setPhotos(field, [...(fill.answers[field.name] || []), ...added], fill);
    if (failed) {
      fill.problems.set(field.name, 'A picture couldn’t be read; try another, or a JPEG or PNG.');
      showFillProblems({}, fill);
    } else if (files.length > room) {
      fill.problems.set(field.name, room === 1 ? 'Only one more photo fits here.' : `Only ${room} more photos fit here.`);
      showFillProblems({}, fill);
    }
  }

  function setPhotos(field, photos, fill = state.fill) {
    fill.answers[field.name] = photos.slice(0, photoLimit(field));
    if (fill.problems.delete(field.name) && !fill.problems.size && fill.statusEl.dataset.kind === 'error') setFillStatus('', {}, fill);
    if (!fill.card) dispatchEditorEvent('slate:form-input', { name: field.name, answers: fillAnswers() });
    void redrawFill(field.name, null, fill);
  }

  function handlePhotoClick(event, fill = state.fill) {
    const button = event.target.closest('[data-photo-remove]');
    const wrap = button?.closest('.form-field');
    if (!button || !wrap || !fill || fill.readOnly) return;
    event.preventDefault();
    const field = fill.form.fields.find(f => f.name === wrap.dataset.field);
    if (!field) return;
    const photos = [...(fill.answers[field.name] || [])];
    photos.splice(Number(button.dataset.photoRemove), 1);
    setPhotos(field, photos, fill);
  }

  function readFieldValue(wrap, field) {
    if (field.type === 'choice' || field.type === 'yesno') {
      const checked = [...wrap.querySelectorAll('input:checked')].map(input => input.value);
      return field.multi ? checked : (checked[0] || '');
    }
    if (field.type === 'sign') return wrap.querySelector('input').checked ? 'true' : '';
    return wrap.querySelector('.form-control')?.value ?? '';
  }

  function handleFillInput(event, fill = state.fill) {
    const wrap = event.target.closest('.form-field');
    if (!fill || !wrap || fill.readOnly) return;
    const field = fill.form.fields.find(f => f.name === wrap.dataset.field);
    if (!field) return;
    if (field.type === 'photo') {
      if (event.type === 'change' && event.target.dataset.photoInput) void addPhotos(field, event.target, fill);
      return;
    }
    const value = readFieldValue(wrap, field);
    const before = JSON.stringify(fill.answers[field.name]);
    fill.answers[field.name] = value;
    if (fill.problems.delete(field.name)) {
      showFillProblems({}, fill);
      if (!fill.problems.size && fill.statusEl.dataset.kind === 'error') setFillStatus('', {}, fill);
    }
    if (JSON.stringify(value) !== before) {
      if (!fill.card) dispatchEditorEvent('slate:form-input', { name: field.name, answers: fillAnswers() });
      // An answer that shows or hides questions (show-if) draws the form again.
      if (fillVisibility(fill).key !== fill.hiddenKey) void redrawFill(field.name, event.target, fill);
    }
  }

  /** Draws the form again, keeping the person in the control they were using. */
  async function redrawFill(name, target, fill = state.fill) {
    if (!fill) return;
    const scroll = fill.pane.scrollTop;
    const caret = typeof target?.selectionStart === 'number' ? [target.selectionStart, target.selectionEnd] : null;
    const value = target?.type === 'radio' || target?.type === 'checkbox' ? target.value : null;
    await renderFill(fill);
    if (!fillAlive(fill)) return;
    fill.pane.scrollTop = scroll;
    const wrap = [...fill.pane.querySelectorAll('.form-field')].find(w => w.dataset.field === name);
    const control = value !== null
      ? [...(wrap?.querySelectorAll('input') ?? [])].find(input => input.value === value)
      : wrap?.querySelector('input:not([type="file"]), textarea, select, .form-photo-add input, .form-photo-remove');
    if (!control) return;
    control.focus({ preventScroll: true });
    if (caret && typeof control.setSelectionRange === 'function') {
      try { control.setSelectionRange(caret[0], caret[1]); } catch { /* not a text control */ }
    }
  }

  /** The answers to send: only the questions asked, without those the server fills in. */
  function submitAnswers(fill = state.fill) {
    if (!fill) return {};
    const { asked } = fillVisibility(fill);
    const leave = serverFilled(fill);
    const out = {};
    for (const field of fill.form.fields) {
      if (asked.has(field.name) && !leave.has(field.name)) out[field.name] = JSON.parse(JSON.stringify(fill.answers[field.name]));
    }
    return out;
  }

  /** The answers as kept for a draft: photos are left out, as they are large; only Send takes them. */
  function fillAnswers(fill = state.fill) {
    if (!fill) return {};
    const answers = JSON.parse(JSON.stringify(fill.answers));
    for (const field of fill.form.fields) if (field.type === 'photo') answers[field.name] = [];
    return answers;
  }

  /** Checks every answer as the server will; shows the problems and returns them. */
  function checkFill(options = {}, fill = state.fill) {
    if (!fill) return [];
    const { shown } = fillVisibility(fill);
    // Auto flow: a step held back can't show its problems; the steps before it say what's missing.
    const problems = checkAnswers(fill.form, { ...fill.answers, ...(fill.earlier || {}) }, localToday(), { serverFills: serverFilled(fill) }).filter(p => shown.has(p.name));
    fill.problems = new Map(problems.map(p => [p.name, p.message]));
    showFillProblems({ focus: options.focus !== false }, fill);
    return problems;
  }

  /** Shows problems the host was given (the server's, by field); returns those of unknown fields. */
  function setFillProblems(problems = [], fill = state.fill) {
    if (!fill) return [];
    const names = new Set(fill.form.fields.map(f => f.name));
    const known = (Array.isArray(problems) ? problems : []).filter(p => names.has(p?.name));
    fill.problems = new Map(known.map(p => [p.name, String(p.message || 'This answer needs fixing.')]));
    showFillProblems({ focus: true }, fill);
    return (Array.isArray(problems) ? problems : []).filter(p => !names.has(p?.name));
  }

  function showFillProblems(options = {}, fill = state.fill) {
    if (!fill) return;
    let first = null;
    fill.pane.querySelectorAll('.form-field').forEach(wrap => {
      const message = fill.problems.get(wrap.dataset.field) || '';
      const error = wrap.querySelector('.form-error');
      error.textContent = message;
      error.hidden = !message;
      wrap.classList.toggle('has-error', Boolean(message));
      wrap.querySelectorAll('input, textarea, select, .form-options').forEach(control => {
        if (message) control.setAttribute('aria-invalid', 'true');
        else control.removeAttribute('aria-invalid');
      });
      if (message && !first) first = wrap;
    });
    if (first && options.focus) {
      scrollPreviewElementIntoView(first);
      first.querySelector('input, textarea, select')?.focus({ preventScroll: true });
    }
  }

  function setFillStatus(text, options = {}, fill = state.fill) {
    if (!fill) return;
    fill.statusEl.textContent = String(text || '');
    fill.statusEl.dataset.kind = options.kind || '';
    if (options.busy !== undefined) {
      fill.busy = Boolean(options.busy);
      fill.submitEl.disabled = fill.busy;
    }
  }

  // Send: checks the answers here first, then hands them to the host.
  function submitFill() {
    const fill = state.fill;
    if (!fill || fill.busy || fill.readOnly) return;
    const problems = checkFill();
    if (problems.length) {
      setFillStatus(problems.length === 1 ? '1 answer needs fixing.' : `${problems.length} answers need fixing.`, { kind: 'error' });
      return;
    }
    setFillStatus('');
    dispatchEditorEvent('slate:form-submit', { form: fill.form.form, title: fill.form.title, answers: submitAnswers() });
  }

  function publicForm(form) {
    if (!form) return null;
    return {
      form: form.form,
      title: form.title,
      submitTo: form.submitTo,
      error: form.error,
      // Sections and the workflow file a template names (0.27.0, Collumii workflows).
      workflow: form.workflow || '',
      sections: (form.sections || []).map(s => ({ id: s.id, title: s.title })),
      fields: form.fields.map(f => ({ type: f.type, name: f.name, section: f.section || '', label: fieldLabel(f), required: f.required, multi: f.multi, options: [...f.options], default: f.default, showIf: f.showIf ? showIfText(f.showIf) : '' })),
    };
  }

  function fillSnapshot() {
    if (!state.fill) return { filling: false, form: null, answers: {} };
    return { filling: true, inPreview: state.fill.inPreview, readOnly: state.fill.readOnly, form: publicForm(state.fill.form), answers: fillAnswers() };
  }

  // Back to the document. Returns the answers, which the host may keep as a draft.
  function endFill(reason = 'done', options = {}) {
    if (!state.fill) return {};
    const answers = fillAnswers();
    const form = state.fill.form.form;
    state.fill = null;
    el.fillPane.hidden = true;
    el.fillClose.hidden = false;
    delete el.app.dataset.filling;
    delete el.app.dataset.fillInPreview;
    destroyMediaPlayers(el.fillForm);
    el.fillForm.replaceChildren();
    if (options.notify !== false) dispatchEditorEvent('slate:fill-end', { reason, form, answers });
    return answers;
  }

  function dispatchEditorEvent(name, detail) {
    if (!mountHost) return;
    mountHost.dispatchEvent(new CustomEvent(name, {
      detail,
      bubbles: true,
      composed: true,
    }));
  }

  // After other editors' changes (live editing): everything that shows the text follows it, and
  // the host hears of it with `remote: true`, so it doesn't count as this person's change.
  async function refreshAfterRemote() {
    const note = selectedNote();
    if (!note) return;
    note.content = el.markdownEditor.value;
    note.updatedAt = Date.now();
    updateDocumentStats();
    if (state.editorMode === 'view') schedulePreview();
    if (state.changes && state.changes.to === null) await renderChanges();
    if (state.fill) await refreshFill();
    scheduleDocumentOutlineUpdate();
    dispatchEditorEvent('slate:change', { markdown: note.content, remote: true });
  }

  function dispatchDocumentChange() {
    scheduleDocumentOutlineUpdate();
    dispatchEditorEvent('slate:change', { markdown: selectedNote()?.content || '' });
  }

  function exposePublicApi() {
    mountedApi = Object.freeze({
      version: APP_VERSION,
      host: mountHost,
      getMarkdown() {
        return selectedNote()?.content || '';
      },
      async setMarkdown(markdown) {
        releasePreviewHold();
        const note = selectedNote();
        if (!note) return;
        if (state.compare) finishCompare('replaced');
        // Another document may be in another folder, with other templates.
        resetPropertyInfo();
        note.content = ensureTrailingBlankLine(String(markdown ?? ''));
        note.updatedAt = Date.now();
        el.markdownEditor.replaceDocument(note.content);
        scheduleSave(note);
        updateDocumentStats();
        if (state.editorMode === 'view') await renderPreview();
        if (state.changes && state.changes.to === null) await renderChanges();
        if (state.fill) await refreshFill();
        dispatchDocumentChange();
      },
      /**
       * Live editing (0.32.0): from now on the document is `text` at the authority's `version`, and
       * every change is collected for the host to send (getSendableUpdates) while the host passes
       * in everyone else's (receiveUpdates). The text is taken exactly as given (no blank line is
       * added), so it matches the authority's. Call stopCollab() before loading another file.
       * Resolves to this editor's client ID.
       */
      async startCollab(options = {}) {
        const note = selectedNote();
        if (!note) return '';
        if (state.compare) finishCompare('replaced');
        const editor = el.markdownEditor;
        editor.stopCollab();
        if (typeof options.text === 'string') {
          note.content = options.text;
          editor.replaceDocument(options.text);
        }
        const id = editor.startCollab({ version: options.version, clientID: options.clientID });
        await refreshAfterRemote();
        return id;
      },
      stopCollab() {
        el.markdownEditor.stopCollab();
      },
      isCollab() {
        return el.markdownEditor.collab;
      },
      /** The version the editor has synced to, and its changes the authority hasn't taken yet. */
      getSendableUpdates() {
        const editor = el.markdownEditor;
        return { version: editor.collabVersion, clientID: editor.collabClientID, updates: editor.sendableUpdates() };
      },
      /** The authority's changes after getSendableUpdates().version, in order; its own come back too. */
      async receiveUpdates(updates) {
        if (!el.markdownEditor.receiveUpdates(updates)) return false;
        await refreshAfterRemote();
        return true;
      },
      /** The other editors' cursors: [{clientID, name, anchor, head}], offsets into getMarkdown(). */
      setRemoteCursors(cursors) {
        el.markdownEditor.setRemoteCursors(cursors);
      },
      getWorkspaceMode() {
        return getWorkspaceMode();
      },
      setWorkspaceMode(mode) {
        return applyWorkspaceMode(mode);
      },
      setReadOnly(readOnly) {
        return applyReadOnly(readOnly);
      },
      /**
       * Plain text (Slate 0.24.1): for a file that isn't Markdown, Edit and Source edit it without
       * Markdown and Preview shows it in the editor, read only (0.26.0). With `fileName` (0.26.0)
       * it is coloured by the language its extension names, when CodeMirror knows it.
       */
      async setPlainText(on, options = {}) {
        const next = Boolean(on);
        const fileName = next && typeof options?.fileName === 'string' ? options.fileName : '';
        const changed = next !== state.plainText || fileName !== state.codeFileName;
        state.plainText = next;
        state.codeFileName = fileName;
        el.app.dataset.plainText = String(next);
        el.markdownEditor.plainText = next;
        if (changed) void applyCodeLanguage();
        if (state.editorMode === 'view') await applyEditorMode('view');
        return next;
      },
      isPlainText() {
        return state.plainText;
      },
      /** The language colouring the code file, such as "Python", or null (0.26.0). */
      getCodeLanguage() {
        return state.codeLanguage;
      },
      setInteractiveTasks(enabled) {
        state.interactiveTasks = Boolean(enabled);
        applyPreviewInteractivity();
        return state.interactiveTasks;
      },
      setAttachmentHandler(handler) {
        validateAttachmentHandler(handler);
        state.attachmentHandler = handler;
        pendingAttachmentHandler = handler;
      },
      isOutlineOpen() {
        return state.outlineOpen;
      },
      getOutline() {
        return getOutline();
      },
      revealLine(line) {
        revealLine(Number(line));
      },
      /**
       * Obsidian Markdown (0.33.0): shows where `#heading`, `#h1#h2` or `#^blockid` points in this
       * document (after the host opens [[note#heading]]); false when it isn't there.
       */
      revealAnchor(anchor) {
        return revealAnchor(anchor);
      },
      /** The host's slash commands (see SlateSlashHost), or null (0.35.0). */
      setSlashHost(host) {
        setSlashHost(host);
      },
      /**
       * Puts text at the cursor in Edit or Source mode as the person's own edit (0.35.0): a
       * template, a date. `cursor` places the cursor from the start of the text (default: after
       * it). false when the document can't take it (Preview, read only, comparing, filling in).
       */
      insertText(text, options = {}) {
        if (!canEditSource()) return false;
        el.markdownEditor.insertAsInput(String(text ?? ''), options.cursor);
        el.markdownEditor.focus();
        return true;
      },
      /**
       * Replaces [[start, end, text], …] (offsets into getMarkdown()) in one undoable edit, as the
       * person's own (0.35.0, Replace in a Find bar). false when it can't (see insertText) or the
       * ranges overlap.
       */
      replaceRanges(ranges) {
        if (!canEditSource() || !Array.isArray(ranges)) return false;
        return el.markdownEditor.replaceRangesAsInput(ranges);
      },
      /** Folds every heading and list item in Edit and Source (0.35.0); unfoldAll() shows them again. */
      foldAll() {
        return state.editorMode === 'edit' && !state.plainText ? el.markdownEditor.foldAll() : false;
      },
      unfoldAll() {
        return state.editorMode === 'edit' ? el.markdownEditor.unfoldAll() : false;
      },
      /** Draws Markdown into a host's element as Preview would (0.39.0), see renderInto. */
      renderInto(element, markdown, options) {
        return renderInto(element, markdown, options);
      },
      /** Shows the note as slides over the window, split at `---` (0.39.0); false for none. */
      present(options) {
        return present(options);
      },
      /** Ends the slides; false when they weren't showing. */
      endPresent() {
        return endPresent();
      },
      isPresenting() {
        return !!slideShow;
      },
      /** The note's slides (0.39.0): their first lines, for a host's slide count. */
      getSlides() {
        return splitSlides(selectedNote()?.content || '').map(s => ({ line: s.line }));
      },
      /** Words and characters of the document after its front matter, and of the selection (0.35.0). */
      getStats() {
        return getStats();
      },
      /** The host that finds files named in ![[name]] (see SlateWikiHost), or null. */
      async setWikiHost(host) {
        setWikiHost(host);
        if (state.editorMode === 'view') await renderPreview();
      },
      selectSourceRange(start, end, options = {}) {
        if (state.editorMode !== 'edit') return;
        if (options.focus !== false) el.markdownEditor.focus();
        el.markdownEditor.setSelectionRange(Number(start), Number(end ?? start), { y: 'center' });
      },
      getSourceSelection() {
        return [el.markdownEditor.selectionStart, el.markdownEditor.selectionEnd];
      },
      restoreView(options = {}) {
        restoreView(options);
      },
      setSourceHighlights(ranges, current = -1) {
        el.markdownEditor.setFindMatches(Array.isArray(ranges) ? ranges : [], Number(current));
      },
      setOutlineOpen(open) {
        applyOutlineVisibility(open);
      },
      get documentComplete() {
        return state.completionState.complete;
      },
      isDocumentComplete() {
        return state.completionState.complete;
      },
      getCompletionState() {
        return { ...state.completionState };
      },
      onDocumentComplete(callback, options = {}) {
        if (typeof callback !== 'function') throw new TypeError('onDocumentComplete requires a callback function.');
        state.completionCallbacks.add(callback);
        if (state.completionState.complete && options.immediate !== false) {
          queueMicrotask(() => {
            if (state.completionCallbacks.has(callback)) callback({ ...state.completionState });
          });
        }
        return () => state.completionCallbacks.delete(callback);
      },
      getTopLine() {
        return getTopLine();
      },
      compare(markdown, options = {}) {
        return startCompare(markdown, options);
      },
      endCompare() {
        return finishCompare('host');
      },
      isComparing() {
        return Boolean(state.compare);
      },
      getCompareState() {
        return compareSnapshot();
      },
      showChanges(markdown, options = {}) {
        return showChanges(markdown, options);
      },
      hideChanges() {
        return hideChanges('host');
      },
      isShowingChanges() {
        return Boolean(state.changes);
      },
      getChangesState() {
        return changesSnapshot();
      },
      getForm(markdown) {
        return publicForm(parseForm(markdown === undefined ? (selectedNote()?.content || '') : markdown));
      },
      isForm(markdown) {
        return isFormTemplate(markdown === undefined ? (selectedNote()?.content || '') : markdown);
      },
      startFill(options = {}) {
        return startFill(options);
      },
      setCardHost(host) {
        setCardHost(host);
      },
      refreshCards() {
        refreshCards();
      },
      endFill() {
        return endFill('host');
      },
      isFilling() {
        return Boolean(state.fill);
      },
      getFillState() {
        return fillSnapshot();
      },
      getFormAnswers() {
        return fillAnswers();
      },
      async setFormAnswers(answers) {
        if (!state.fill) return {};
        setFillAnswers(answers);
        state.fill.problems.clear();
        await renderFill();
        return fillAnswers();
      },
      checkForm() {
        return checkFill();
      },
      setFormProblems(problems) {
        return setFillProblems(problems);
      },
      setFormStatus(text, options = {}) {
        setFillStatus(text, options);
      },
      setChangesToggle(handler) {
        if (handler !== null && handler !== undefined && typeof handler !== 'function') {
          throw new TypeError('setChangesToggle requires a function or null.');
        }
        state.changesToggle = handler || null;
        updateToolbarVisibility();
      },
      focus() {
        if (state.editorMode === 'edit') el.markdownEditor.focus();
      }
    });

    const methodNames = [
      'getMarkdown', 'setMarkdown', 'getWorkspaceMode', 'setWorkspaceMode', 'setReadOnly',
      'isOutlineOpen', 'setOutlineOpen', 'getOutline', 'revealLine', 'getTopLine', 'compare', 'endCompare',
      'isComparing', 'getCompareState', 'showChanges', 'hideChanges', 'isShowingChanges', 'getChangesState', 'setChangesToggle',
      'getForm', 'isForm', 'startFill', 'endFill', 'isFilling', 'getFillState', 'getFormAnswers', 'setFormAnswers', 'checkForm', 'setFormProblems', 'setFormStatus', 'selectSourceRange', 'getSourceSelection', 'restoreView', 'setSourceHighlights', 'isDocumentComplete', 'getCompletionState',
      'onDocumentComplete', 'focus', 'setPlainText', 'isPlainText',
      'startCollab', 'stopCollab', 'isCollab', 'getSendableUpdates', 'receiveUpdates', 'setRemoteCursors',
      'revealAnchor', 'setWikiHost',
      'setSlashHost', 'insertText', 'replaceRanges', 'foldAll', 'unfoldAll', 'getStats',
      'present', 'endPresent', 'isPresenting', 'getSlides', 'renderInto'
    ];
    methodNames.forEach(name => {
      facade[name] = (...args) => mountedApi[name](...args);
    });
    facade.version = APP_VERSION;
    facade.host = mountHost;
  }

  function readSetting(key) {
    if (!state.persistSettings) return memorySettings.get(key) ?? null;
    try {
      return window.localStorage.getItem(key);
    } catch {
      return memorySettings.get(key) ?? null;
    }
  }

  function writeSetting(key, value) {
    memorySettings.set(key, String(value));
    if (!state.persistSettings) return;
    try {
      window.localStorage.setItem(key, String(value));
    } catch {
      // Some privacy modes block localStorage. The editor still works for this tab.
    }
  }

  function removeSetting(key) {
    memorySettings.delete(key);
    if (!state.persistSettings) return;
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Ignore blocked localStorage.
    }
  }



  function showToast(message, isError = false) {
    const toast = document.createElement('div');
    toast.className = `toast${isError ? ' error' : ''}`;
    toast.textContent = message;
    el.toastRegion.appendChild(toast);
    setTimeout(() => toast.remove(), 3200);
  }

  function showFatalError(error) {
    if (!mountRoot) return;
    mountRoot.innerHTML = `
      <main class="slate-fatal-error">
        <h1>Slate Markdown Editor could not start</h1>
        <p>${escapeHtml(error?.message || String(error))}</p>
        <p>Try opening the page in a current version of Chrome, Edge, Firefox, or Safari. Private browsing modes may block persistent storage.</p>
      </main>`;
  }

})();
