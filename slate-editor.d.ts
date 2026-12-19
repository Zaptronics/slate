export type SlateWorkspaceMode = "edit" | "preview" | "source";
export type SlateAttachmentSource = "picker" | "paste" | "drop";
export type SlateAttachmentKind = "image" | "video" | "file";

export interface SlateUploadedAttachment {
  file?: File;
  url?: string;
  label?: string;
  kind?: SlateAttachmentKind;
  markdown?: string;
}

export type SlateAttachmentHandler = (
  files: File[],
  context: { source: SlateAttachmentSource },
) => Promise<SlateUploadedAttachment[] | null | undefined>;

export type SlateUrlKind = "image" | "link";

/** Maps a Markdown URL to the URL the page should load. Return a falsy value to keep the original. */
export type SlateUrlResolver = (url: string, context: { kind: SlateUrlKind }) => string | null | undefined;

export interface SlateSaveRequestDetail {
  markdown: string;
  saveAs: boolean;
}

export interface SlateCompletionState {
  hasCheckboxes: boolean;
  total: number;
  checked: number;
  unchecked: number;
  complete: boolean;
}

export interface SlateMountOptions {
  markdown?: string;
  persist?: boolean;
  persistSettings?: boolean;
  workspaceMode?: SlateWorkspaceMode;
  outlineOpen?: boolean;
  readOnly?: boolean;
  interactiveTasks?: boolean;
  theme?: "auto" | "light" | "dark" | "paper";
  showReadyToast?: boolean;
  attachmentHandler?: SlateAttachmentHandler | null;
  resolveUrl?: SlateUrlResolver | null;
  /** Sites whose pictures and videos load straight away (the host's own). Any other site's wait for a click (0.37.1). */
  trustedOrigins?: string[];
  /** false hides Slate's own outline panel so the host can draw one from getOutline(). */
  outlinePanel?: boolean;
  /** Full URL of mermaid/mermaid.js, loaded for ```mermaid diagrams. Default: next to slate.js. */
  diagramsUrl?: string;
  /** Full URL of charts/charts.js, loaded for pie, bar and line cards. Default: next to slate.js. */
  chartsUrl?: string;
  /**
   * Full URL of languages/languages.js (0.26.0), loaded to colour code files and fenced code
   * blocks. Default: next to slate.js. It must be served with its chunks/ beside it.
   */
  languagesUrl?: string;
  /** Answers ```card blocks (0.24.0). */
  cardHost?: SlateCardHost | null;
  /**
   * Full URL of maths/maths.js (0.33.0), KaTeX, loaded for $maths$; maths/maths.css is read from
   * beside it. Default: next to slate.js.
   */
  mathsUrl?: string;
  /** Finds and reads other notes and files for ![[embeds]] (0.33.0). */
  wikiHost?: SlateWikiHost | null;
  /** The host's own slash commands, listed after Slate's (0.35.0). */
  slashHost?: SlateSlashHost | null;
}

/**
 * The host's side of slash commands (0.35.0). Typing / at the start of a line or after a space in
 * Edit or Source lists Slate's own commands (headings, lists, to-do, callout, table, diagram, card,
 * form field, code, maths, divider, highlight, footnote, today, time, link to note, embed file),
 * then these rows. Slate narrows the list by what follows the /.
 */
export interface SlateSlashHost {
  /** Rows for `query` (the text after /, maybe empty), or a promise of them. */
  commands?(query: string): SlateSlashCommand[] | Promise<SlateSlashCommand[]>;
}

/** One of the host's slash commands (0.35.0). */
export interface SlateSlashCommand {
  label: string;
  /** Shown dimmed after the label. */
  detail?: string;
  /** More words it is found by. */
  keywords?: string;
  /** What replaces the /query: text, or a function giving it (or a promise of it). */
  text: string | (() => string | Promise<string>);
  /** It starts on a line of its own (typed after other text, it goes on the next line). */
  block?: boolean;
}

/** Words and characters (0.35.0): of the text after the front matter, and of the selection in Edit and Source (null when nothing is selected). */
export interface SlateStats {
  words: number;
  characters: number;
  selection: { words: number; characters: number } | null;
}

/** What an embed's name ends with (0.33.0): a picture, video, sound, PDF, other file, or a note. */
export type SlateEmbedKind = "image" | "video" | "audio" | "pdf" | "canvas" | "base" | "drawing" | "file" | "note";

/**
 * The host's side of ![[embeds]] (0.33.0). Both are optional and may answer with a promise.
 * Without resolve, a file is looked for at its name, relative to the page (through resolveUrl);
 * without read, a note embed is only a link to the note.
 */
export interface SlateWikiHost {
  /** An address Slate can load for a file named in ![[name]], or "" when there is none. */
  resolve?(name: string, kind: SlateEmbedKind): string | Promise<string>;
  /** A note's Markdown for ![[note]], or null when the reader can't open it. Give only notes the reader may open. */
  read?(name: string): string | null | Promise<string | null>;
  /**
   * Draws ![[Board.canvas]] (0.39.0) into `element` (a box Slate sizes, 420 px high unless |N gives a
   * height). `editable` is false in read-only views. Return a function to take the board away:
   * Slate calls it once the embed has left the page. Without canvas, the embed is a link.
   * A ![[Books.base]] embed is read with read(name) and drawn as the base's views.
   */
  canvas?(element: HTMLElement, name: string, options: { editable: boolean }): (() => void) | void | Promise<(() => void) | void>;
  /**
   * Draws ![[Sketch.excalidraw]] or ![[Sketch.excalidraw.md]] (0.42.0), an Excalidraw drawing, the same
   * way as canvas: into `element`, sized like a board; returns a function to take it away. Without
   * drawing, the embed is a link.
   */
  drawing?(element: HTMLElement, name: string, options: { editable: boolean }): (() => void) | void | Promise<(() => void) | void>;
  /**
   * Suggestions while [[ or ![[ is typed in Source or Edit mode (0.34.0): what to offer for `query`
   * (the text after [[ so far, maybe empty), best first. Slate adds a last row that writes the
   * query as typed. Without suggest, typing [[ shows nothing.
   */
  suggest?(query: string, context: { embed: boolean }): SlateWikiSuggestion[] | Promise<SlateWikiSuggestion[]>;
  /**
   * Writes a base's new text into the .base file a ![[Books.base]] embed names (0.41.0): a change to
   * one of its views (sort, filters, columns, a new view). Without it such changes last until the
   * page is drawn again.
   */
  writeBase?(name: string, text: string): Promise<unknown>;
}

/** One [[ suggestion (0.34.0). */
export interface SlateWikiSuggestion {
  /** What goes between [[ and ]]: a note's name or path, maybe with |alias. */
  name: string;
  /** What the row shows; default name. */
  label?: string;
  /** Shown dimmed after the label: the folder, the alias, or the line that matched. */
  detail?: string;
  /** name, alias or text: how it was found. */
  kind?: "name" | "alias" | "text";
}

/** `slate:tag` (0.33.0): a #tag clicked in Preview or Ctrl+clicked in Edit. */
export interface SlateTagEventDetail {
  /** The tag without its #, such as "area/home". */
  tag: string;
}

/** What a dashboard card asks the host for (0.24.0). */
export interface SlateCardQuery {
  /** A folder or .csv file; absent on a sql card. */
  source?: string;
  /** A sql card's one SELECT (Slate 0.29.0): the host runs it (Metatrash execute_sql) and answers with rows. */
  sql?: string;
  where?: string;
  group?: string;
  measure?: string;
  sort?: string;
  limit?: number;
  columns?: string;
  /** The viewer's date, YYYY-MM-DD, for `today` in where. */
  today: string;
  /**
   * A base's rows (0.41.0, Metatrash 0.144.0): each row's `lists`, `size`, and up to 2000 rows; Slate
   * filters, sorts and groups them itself. An older host refuses it; Slate then asks again without.
   */
  lists?: boolean;
  /** With lists: each file's `modified` and `created` times, for file.mtime and file.ctime. */
  times?: boolean;
  /**
   * A sql grid's page (Slate 0.30.0, Metatrash 0.114.0): the host answers with that page's rows and
   * `total`. With `values`, the host answers instead with the column's different values, one per row.
   */
  page?: SlateCardPage;
}

export interface SlateCardPage {
  size?: number;
  offset?: number;
  sort?: string;
  desc?: boolean;
  search?: string;
  /** The columns `search` looks in. */
  columns?: string[];
  /** Column → the value its rows must have. */
  filters?: Record<string, string>;
  values?: string;
}

export interface SlateCardQueryResult {
  kind: "rows" | "groups" | "count";
  fields: string[];
  rows?: {
    file?: string;
    line?: number;
    values: Record<string, string>;
    /** With lists (0.41.0): the fields with other than one value, as lists. */
    lists?: Record<string, string[]>;
    /** With lists: the file's size in bytes. */
    size?: number;
    /** With times: RFC 3339 times of the file's last and first change. */
    modified?: string;
    created?: string;
  }[];
  groups?: { group: string; count: number; value: number }[];
  count: number;
  value: number;
  measure: string;
  truncated?: boolean;
  /** A page's rows before paging (a sql grid). */
  total?: number;
}

export interface SlateNoticeStatus {
  path: string;
  blob?: string;
  kind: "notice" | "form" | "missing";
  done: boolean;
}

export interface SlateCardHost {
  person?: { name?: string; email?: string };
  /** Where the vault starts in the space for an Obsidian base's folders (0.39.0): "/" (the default) or "/Vault/". */
  baseRoot?: string | (() => string);
  query(query: SlateCardQuery): Promise<SlateCardQueryResult>;
  read(path: string): Promise<{ text: string }>;
  notices(paths: string[]): Promise<SlateNoticeStatus[]>;
  acknowledge(path: string, blob: string): Promise<unknown>;
  /** A receipt, or { problems } when the server refuses answers. */
  submit(path: string, answers: Record<string, unknown>): Promise<{ problems?: SlateFormProblem[]; message?: string } | unknown>;
  open?(path: string): void;
  /**
   * Note properties (0.36.0) for `source` (a folder as a card names it; './' is the open note's
   * folder): the types its templates declare and the names the space's notes use. Slate's property
   * editor in Edit and editable grids use it; without it they guess types from the values.
   */
  properties?(source: string): Promise<SlatePropertyInfo | null>;
  /**
   * Writes property changes into a note's front matter (0.36.0; an editable grid, edit: yes).
   * `file` is a space path, as a query row gives it; `set` replaces or adds keys, `remove` takes
   * them out. SlateMarkdownEditor.properties.set does the text change.
   */
  setProperties?(file: string, set: Record<string, SlatePropertyValue>, remove?: string[]): Promise<unknown>;
  /**
   * A new note for a base (0.41.0, + New note and a Kanban column's + New, named by the person in
   * the base): writes `name`.md in `folder` (a space path ending in /, "/" for the top) with
   * `properties` in its front matter and gives its space path. Refuse a name already taken.
   * Without it a base offers no new notes.
   */
  createNote?(folder: string, name: string, properties: Record<string, SlatePropertyValue>): Promise<string | null>;
  /**
   * The address of a picture a base's cards show (0.41.0, a view's image: property): `name` is the
   * property's value (a wiki link's name, a path or a web address), `note` the space path of the
   * note it is in. "" shows none.
   */
  pictureUrl?(name: string, note: string): string;
  /**
   * Whether notes may be changed here now (0.42.2): false while the host is only reading. Bases then
   * change no notes, add none, move no cards, and keep view changes only until the page is opened
   * again. Asked at each paint; call bases.repaint after it changes. Since 0.43.0 this is about data
   * only: see canEditPage for the base itself.
   */
  canWrite?(): boolean;
  /**
   * Whether the page itself may be changed now (0.43.0): a base's views, columns, filters and card
   * order are saved into the base only when this says yes. canWrite() is about notes (data), which a
   * website may allow while reading: someone who may change data but not the page, or an editor
   * with Editing off, ticks, picks a status and moves cards, and view changes last until the page is
   * opened again. Without it a base is saved whenever canWrite() allows. Call bases.repaint after
   * it changes.
   */
  canEditPage?(): boolean;
  /**
   * The open note is a template (its front matter has a properties: block): "Use for a Folder…"
   * in its Template fields panel (0.37.0) asks the host to make it a folder's template, usually by
   * asking which folder. Without it the button isn't shown.
   */
  useTemplate?(): Promise<unknown> | void;
}

/** A property's value as written: text, a number, a tick, a list, or '' / null for none. */
export type SlatePropertyValue = string | number | boolean | string[] | null;

/** Property types (0.36.0). */
export type SlatePropertyType = 'text' | 'number' | 'date' | 'time' | 'tick' | 'list' | 'choice';

/** A property a template declares in its properties: block (0.36.0). */
export interface SlatePropertySpec {
  name: string;
  type: SlatePropertyType;
  options?: string[];
  readOnly?: boolean;
}

/** The host's answer about properties (Metatrash GET .../properties, 0.132.0). */
export interface SlatePropertyInfo {
  declared: SlatePropertySpec[];
  used: { name: string; type: SlatePropertyType; count: number }[];
}

/** A note's property as read from its front matter (0.36.0). */
export interface SlateProperty {
  name: string;
  /** Text, or the items of a list. */
  value: string | string[];
  list: boolean;
}

/** Reading and changing note properties as Slate does (SlateMarkdownEditor.properties, 0.36.0). */
export interface SlateProperties {
  read(text: string): SlateProperty[];
  /** text with front matter keys set and removed; everything else as it was. */
  set(text: string, set?: Record<string, SlatePropertyValue>, remove?: string[]): string;
  rows(text: string, info: SlatePropertyInfo | null): (SlateProperty & { type: SlatePropertyType; options?: string[]; readOnly: boolean; declared: boolean; missing?: boolean })[];
  templateProperties(text: string): SlatePropertySpec[];
  /** text with its properties: block written from `specs` (0.37.0); none takes the block out. */
  setTemplate(text: string, specs: SlatePropertySpec[]): string;
  /** Whether text's front matter has a properties: block (0.37.0). */
  isTemplate(text: string): boolean;
  typedValue(type: SlatePropertyType, raw: unknown): SlatePropertyValue;
  inferType(values: (string | string[])[]): SlatePropertyType;
  types: readonly SlatePropertyType[];
}

export interface SlateOutlineHeading {
  id: string;
  level: number;
  /** Zero-based Markdown line of the heading. */
  line: number;
  title: string;
  checked: number;
  total: number;
  children: SlateOutlineHeading[];
}

export interface SlateOutline {
  headings: SlateOutlineHeading[];
  completion: SlateCompletionState;
  /**
   * The document's footnotes (0.33.0): how many the text refers to, and the zero-based line of the
   * first definition (or of the first inline note when all are inline); null when there are none.
   */
  footnotes: { count: number; line: number } | null;
}

export interface SlateCompareState {
  comparing: boolean;
  label: string;
  /** Differences not yet resolved with Keep this / Use {label}. */
  differences: number;
}

export interface SlateCompareEndDetail {
  /** 'done' (the Done button), 'host' (endCompare()), 'replaced' (setMarkdown()), 'mode', 'read-only' or 'changes' (showChanges()). */
  reason: 'done' | 'host' | 'replaced' | 'mode' | 'read-only' | 'changes' | 'fill';
  label: string;
  differences: number;
  markdown: string;
}

export interface SlateChangesOptions {
  /** The version changes are shown from, as in "Changes since {label}". Default "the other version". */
  label?: string;
  /** Show the changes up to this text instead of up to the document (which stays as it is). */
  to?: string | null;
  /** With `to`: its name, as in "Changes from {label} to {toLabel}". */
  toLabel?: string;
}

export interface SlateChangesState {
  showing: boolean;
  label: string;
  toLabel: string;
  /** How many separate changes there are (blocks changed together count once). */
  changes: number;
}

export interface SlateChangesEndDetail {
  /** 'done' (the Hide Changes button), 'host' (hideChanges()), 'compare' or 'fill' (compare() or startFill() replaced it). */
  reason: 'done' | 'host' | 'compare' | 'fill';
  label: string;
  toLabel: string;
}

export type SlateFieldType = 'text' | 'textarea' | 'number' | 'date' | 'time' | 'email' | 'phone' | 'choice' | 'select' | 'yesno' | 'sign' | 'photo';

export interface SlateFormField {
  type: SlateFieldType;
  /** The answer's key. */
  name: string;
  /** The section it is in, or '' in a form without sections. (0.27.0) */
  section: string;
  /** The field's label, or its name with spaces. */
  label: string;
  required: boolean;
  /** A choice that takes several options (its answer is a list). */
  multi: boolean;
  /** A choice's or select's options, in order. */
  options: string[];
  /** Its default= as written, such as "@name" or "Workshop A"; '' when it has none. (0.22.0) */
  default: string;
  /** The show-if its block is asked under, such as "damaged=Yes"; '' when always asked. (0.22.0) */
  showIf: string;
}

/** A form template (front matter with form, title and submitTo; fields as {{type name=…}} tokens). */
export interface SlateForm {
  form: string;
  title: string;
  /** owner/space/folder/ the server files copies in. */
  submitTo: string;
  /** The template's first mistake, or ''. A form with one can't be filled in. */
  error: string;
  /** The workflow file the front matter names (workflow:), or ''. (0.27.0) */
  workflow: string;
  /** The form's sections ({{section}} lines), in order; none for most forms. (0.27.0) */
  sections: { id: string; title: string }[];
  fields: SlateFormField[];
}

/** Answers by field name: text, or a list of options for a choice with multi; a signature is 'true'. */
export type SlateFormAnswers = Record<string, string | string[]>;

export interface SlateFormProblem {
  name: string;
  message: string;
}

export interface SlateFillOptions {
  /** Answers to start from, such as a saved draft; unknown fields and options are dropped. */
  answers?: SlateFormAnswers;
  /** The Send button's text. Default "Send". */
  submitLabel?: string;
  /** false hides Send, for a host that sends some other way. */
  submit?: boolean;
  /** A message for the bar, such as "Draft from yesterday". */
  status?: string;
  /**
   * The form is the document's Preview: Slate switches to Preview if needed, keeps the Edit /
   * Preview / Source switch and has no Stop Filling In. Leaving Preview ends it with reason
   * 'mode'; the host starts it again on `slate:mode-change` back to Preview. (0.19.0)
   */
  inPreview?: boolean;
  /** The fields show greyed out and can't be changed, and there is no Send: for a page that can't send it. (0.19.0) */
  readOnly?: boolean;
  /**
   * Who is filling it in, for default=@name and default=@email. A field whose @name or @email
   * isn't given here stays blank, and is left out of the answers Send hands over, so the server
   * fills it in. (0.22.0)
   */
  person?: { name?: string; email?: string };
  /**
   * A workflow step (0.27.0): fill in this template text instead of the open document, showing
   * only `section`'s questions. Checks and the answers sent cover that section only.
   */
  template?: string;
  section?: string;
  /** The answers of the sections before it, which show-if questions may look at. */
  earlier?: Record<string, unknown>;
}

export interface SlateModeChangeDetail {
  mode: SlateWorkspaceMode;
  previous: SlateWorkspaceMode;
}

export interface SlateFillState {
  filling: boolean;
  inPreview?: boolean;
  readOnly?: boolean;
  form: SlateForm | null;
  answers: SlateFormAnswers;
}

export interface SlateFormSubmitDetail {
  form: string;
  title: string;
  /**
   * The answers to the questions asked: show-if questions not asked, and @name/@email left to the server, are left out. A photo
   * field's answer is a list of JPEG data URLs (at most 1600 pixels on the long side). (0.22.0)
   */
  answers: SlateFormAnswers;
}

export interface SlateFillEndDetail {
  /** 'done' (Stop Filling In), 'host' (endFill()), 'replaced' (setMarkdown() with a text that is no form), 'compare', 'changes' or 'mode' (left Preview, with inPreview). */
  reason: 'done' | 'host' | 'replaced' | 'compare' | 'changes' | 'mode';
  form: string;
  /** The answers when it ended, for keeping as a draft; photo fields are empty (photos aren't kept in drafts). */
  answers: SlateFormAnswers;
}

/** One change in live editing (0.32.0): a CodeMirror ChangeSet as JSON, and who made it. */
export interface SlateCollabUpdate {
  clientID: string;
  changes: unknown;
}

/** Another editor's cursor or selection (0.32.0), as offsets into getMarkdown(). */
export interface SlateRemoteCursor {
  clientID: string;
  name: string;
  anchor: number;
  head?: number;
}

export interface SlateEditorApi {
  readonly version: string;
  readonly host: Element;
  readonly documentComplete: boolean;
  getMarkdown(): string;
  setMarkdown(markdown: string): Promise<void>;
  /**
   * Live editing (0.32.0): the document becomes `text` (exactly, no blank line added) at the authority's
   * `version`, and changes are collected for the host to send. Call stopCollab() before loading another file.
   * Resolves to this editor's client ID.
   */
  startCollab(options: { text?: string; version: number; clientID?: string }): Promise<string>;
  stopCollab(): void;
  isCollab(): boolean;
  /** The version synced to, this editor's ID, and its changes the authority hasn't taken yet. */
  getSendableUpdates(): { version: number; clientID: string; updates: SlateCollabUpdate[] };
  /** The authority's changes after getSendableUpdates().version, in order (this editor's own included). */
  receiveUpdates(updates: SlateCollabUpdate[]): Promise<boolean>;
  setRemoteCursors(cursors: SlateRemoteCursor[]): void;
  getWorkspaceMode(): SlateWorkspaceMode;
  setWorkspaceMode(mode: SlateWorkspaceMode): Promise<SlateWorkspaceMode | void>;
  setReadOnly(readOnly: boolean): Promise<SlateWorkspaceMode>;
  /**
   * Plain text (Slate 0.24.1): for files that aren't Markdown (.txt, .csv, source code). Edit and
   * Source edit it without Markdown highlighting or live preview, and Preview shows it in the
   * same editor, read only (0.26.0). With `fileName` (0.26.0) the text is coloured and indented
   * by the language its extension (or whole name, such as Dockerfile) names, when CodeMirror
   * knows it; otherwise it stays plain. Resolves to the new setting.
   */
  setPlainText(on: boolean, options?: { fileName?: string }): Promise<boolean>;
  isPlainText(): boolean;
  /** The language colouring the code file, such as "Python", or null (0.26.0). */
  getCodeLanguage(): string | null;
  setInteractiveTasks(enabled: boolean): boolean;
  setAttachmentHandler(handler: SlateAttachmentHandler | null): void;
  isOutlineOpen(): boolean;
  setOutlineOpen(open: boolean): void;
  getOutline(): SlateOutline;
  revealLine(line: number): void;
  /** The zero-based Markdown line at the top of the view, in any mode. */
  getTopLine(): number;
  /**
   * Edit and Source modes: selects [start, end) (offsets into getMarkdown()) and scrolls it to the
   * middle of the view. `focus: false` leaves the keyboard focus where it is.
   */
  selectSourceRange(start: number, end?: number, options?: { focus?: boolean }): void;
  /** The cursor or selection as [start, end] offsets into getMarkdown(); kept while in Preview. */
  getSourceSelection(): [number, number];
  /**
   * Puts a saved place back: the cursor or selection without scrolling to it, then `topLine`
   * (zero-based) at the top of the view, in any mode. `focus` focuses the editor in Edit and Source.
   */
  restoreView(view: { selection?: [number, number] | null; topLine?: number; focus?: boolean }): void;
  /** Highlights find matches in Edit and Source; `current` is the index of the one to emphasise. Pass [] to clear. */
  setSourceHighlights(ranges: [number, number][], current?: number): void;
  /**
   * Shows `markdown` (another version of this document, such as the copy on a server) inline:
   * text only in that version is red, text only in this document green, and each difference has
   * "Keep this" / "Use {label}" buttons. Switches to Source while comparing; the document stays
   * editable and saves as usual. Ends on Done, endCompare(), setMarkdown(), a mode change or
   * setReadOnly(true), firing `slate:compare-end`. Rejects while read only.
   */
  compare(markdown: string, options?: { label?: string }): Promise<SlateCompareState>;
  /** Ends the comparison, keeping the document as it stands; returns what was left. */
  endCompare(): SlateCompareState;
  isComparing(): boolean;
  getCompareState(): SlateCompareState;
  /**
   * Shows, read only and in place of the document, how it differs from `markdown` (an earlier
   * version), or with `to`, how `to` differs from `markdown`. Preview draws the rendered text with
   * removed words struck through in red and added words in green; Edit and Source show the
   * Markdown the same way. Works while read only, and follows mode changes. Ends on Hide Changes,
   * hideChanges() or compare(), firing `slate:changes-end`. setMarkdown() redraws it when it
   * shows changes up to the document.
   */
  showChanges(markdown: string, options?: SlateChangesOptions): Promise<SlateChangesState>;
  /** Goes back to the document; returns what was shown. */
  hideChanges(): SlateChangesState;
  isShowingChanges(): boolean;
  getChangesState(): SlateChangesState;
  /**
   * Shows a "± Changes" toggle in the toolbar (also while read only, alone): turning it on calls
   * `handler`, which shows the changes it chooses with showChanges(); turning it off hides them.
   * Pass null to remove it.
   */
  setChangesToggle(handler: (() => unknown | Promise<unknown>) | null): void;
  /** The document (or `markdown`) as a form template, or null when it is not one. */
  getForm(markdown?: string): SlateForm | null;
  /** Whether the document (or `markdown`) is a form template: front matter with form and no submittedAt. */
  isForm(markdown?: string): boolean;
  /**
   * Fill mode: the form drawn as in Preview, with inputs for its fields and its <!-- comments -->
   * as hints, in place of the document (which stays as it is). Send checks every answer and fires
   * `slate:form-submit` when they pass; the host sends them. Rejects when the document is not a
   * form or the template has a mistake. setMarkdown() redraws it, keeping the answers. Ends on
   * Stop Filling In, endFill(), compare() or showChanges(), firing `slate:fill-end`; with
   * `inPreview`, also on leaving Preview. Starting it again while filling replaces it silently.
   */
  startFill(options?: SlateFillOptions): Promise<SlateFillState>;
  /** Back to the document; returns the answers. */
  endFill(): SlateFormAnswers;
  isFilling(): boolean;
  getFillState(): SlateFillState;
  getFormAnswers(): SlateFormAnswers;
  setFormAnswers(answers: SlateFormAnswers): Promise<SlateFormAnswers>;
  /** Checks every answer as the server will, shows the problems by their fields and returns them. */
  checkForm(): SlateFormProblem[];
  /** Shows problems by field (the server's); returns those naming fields the form doesn't have. */
  setFormProblems(problems: SlateFormProblem[]): SlateFormProblem[];
  /** A message in the bar; kind 'error' or 'done' colours it, busy disables Send. */
  setFormStatus(text: string, options?: { kind?: 'error' | 'done' | ''; busy?: boolean }): void;
  /** Answers ```card blocks; null shows each card's "data shows in Slate Viewer" message. */
  setCardHost(host: SlateCardHost | null): void;
  /** Asks the host for every card's data again now. */
  refreshCards(): void;
  /** Finds and reads other notes and files for ![[embeds]]; redraws Preview (0.33.0). */
  setWikiHost(host: SlateWikiHost | null): Promise<void>;
  /** The host's slash commands (0.35.0), or null. */
  setSlashHost(host: SlateSlashHost | null): void;
  /**
   * Puts `text` at the cursor (in place of the selection) in Edit or Source as the person's own
   * edit (0.35.0): one undo, and `slate:change` fires. `cursor` places the cursor from the start of
   * the text (default: after it). false in Preview, while read only, showing changes or filling in.
   */
  insertText(text: string, options?: { cursor?: number }): boolean;
  /**
   * Replaces [start, end, text] ranges (offsets into getMarkdown()) in one undoable edit, as the
   * person's own (0.35.0, Replace in a Find bar). false when insertText would be, or ranges overlap.
   */
  replaceRanges(ranges: [number, number, string][]): boolean;
  /** Folds every heading and list item in Edit and Source (0.35.0); false when nothing folded. */
  foldAll(): boolean;
  /** Shows every folded part again (0.35.0). */
  unfoldAll(): boolean;
  /**
   * Shows the note as slides over the whole window (0.39.0, Obsidian release H): a line of only `---`
   * with a blank line before it starts the next slide. Opens at the slide holding the cursor (or the
   * top line in Preview), or at `slide` / `line` when given. Arrow keys, Space and Page Up/Down move,
   * F is full screen, Escape ends. `slate:present` fires with { open, slide, slides, line? }.
   * false when there is nothing to show (no note, a code file).
   */
  present(options?: { slide?: number; line?: number }): Promise<boolean>;
  /**
   * Draws Markdown into `element` as Preview draws a note (0.39.0): pictures, diagrams, maths, code
   * colours, embeds and cards included. Put the element inside one with the class `slate-editor-host`
   * and give it `preview-pane view-only` for the editor's styles. `title: false` leaves front matter
   * hidden instead of showing its title; `footnotes: false` leaves the footnote list out.
   */
  renderInto(element: HTMLElement, markdown: string, options?: { title?: boolean; footnotes?: boolean; /** Preview's Properties box (0.39.0); false leaves it out. */ properties?: boolean; /** A base drawn here keeps changes to its views by calling this with the base's new text (0.41.0, a .base file). */ saveBase?: (text: string) => Promise<unknown> }): Promise<boolean>;
  /** Ends the slides; false when they weren't showing. */
  endPresent(): boolean;
  isPresenting(): boolean;
  /** The note's slides, by the 0-based line each starts on. */
  getSlides(): { line: number }[];
  /** Words and characters (0.35.0). `slate:stats` fires with the same when they change. */
  getStats(): SlateStats;
  /**
   * Shows a heading ("#Heading", "#Heading#Subheading") or block ("#^id") of this note in any mode,
   * as Document Nav does; false when it isn't there. A host calls it after opening [[note#heading]] (0.33.0).
   */
  revealAnchor(anchor: string): boolean;
  isDocumentComplete(): boolean;
  getCompletionState(): SlateCompletionState;
  onDocumentComplete(
    callback: (state: SlateCompletionState) => void,
    options?: { immediate?: boolean },
  ): () => void;
  focus(): void;
}

export interface SlateEditorFacade {
  readonly ready: Promise<SlateEditorApi>;
  readonly documentComplete: boolean;
  readonly version?: string;
  readonly host?: Element;
  mount(target: Element | string, options?: SlateMountOptions): Promise<SlateEditorApi>;
  setAttachmentHandler(handler: SlateAttachmentHandler | null): void;
  /** Note properties (0.36.0). */
  readonly properties?: SlateProperties;
  /** Base views (0.41.0): add view types drawn by the host's own code. */
  readonly bases?: SlateBases;
}

/** A base view the host draws: `draw(body, ctx)` fills `body`; ctx as Slate's own views get it. */
export interface SlateBaseViewType {
  label?: string;
  draw(body: HTMLElement, ctx: any): void;
}

/** A date in a base: `ms` since 1970, `hasTime` false for a whole day (then `ms` is UTC midnight). */
export interface SlateBaseDate {
  readonly ms: number;
  readonly hasTime: boolean;
  toString(): string;
}

export interface SlateBases {
  /** Register (or replace) a view type, such as 'calendar'; a base's `type: calendar` view then draws with it. */
  registerView(type: string, view: SlateBaseViewType): void;
  viewTypes(): Array<{ type: string; label: string }>;
  /** Paints the bases under `root` again (0.42.2), after the host's canWrite() changed. */
  repaint(root: Element): void;
  BaseDate: new (ms: number, hasTime?: boolean) => SlateBaseDate;
  parseDate(text: string): SlateBaseDate | null;
}

declare global {
  interface Window {
    SlateMarkdownEditor: SlateEditorFacade & Partial<SlateEditorApi>;
  }
}
