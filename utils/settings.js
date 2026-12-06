import { setLanguage } from './i18n';

// All settings in one place. New feature = add a key + default value here,
// and include it in FEATURES so it shows up in the settings menu.
export const DEFAULT_SETTINGS = {
  language: 'auto',         // extension language: 'auto' (follows Canvas), 'en' or 'nl'

  // Better PDF viewer + each tool on/off
  pdfViewer: true,
  pdfDarkMode: 'system',    // dark slides on open: 'system' (follows OS, remembers D), 'on', 'off'
  pdfToolDark: true,        // button + D for dark slides
  pdfSpareImages: true,     // "images in original colors" button (in dark mode)
  pdfSearch: true,          // search button + Ctrl+F
  pdfNotes: true,           // text boxes + highlighter + notes panel
  pdfDownloadNotes: 'ask',  // Download link on a PDF with notes: 'ask', 'notes' or 'original'
  pdfProgress: true,        // thin progress line
  pdfRememberPosition: true, // remember reading position and zoom per PDF
  pdfArrowKeys: true,       // arrows/PageUp/PageDown = per slide
  pdfSlidesSmaller: true,   // open landscape slides 1 zoom step smaller
  pdfHideScrollbars: true,  // hide scrollbars in/around the viewer

  moduleShortcut: true,     // shortcut buttons to Modules
  moduleShortcutDashboard: true, // ... on the dashboard cards
  moduleShortcutTray: true,      // ... in the Courses menu of the sidebar
  moduleProgress: true,     // progress bar per module on the modules page
  moduleNext: true,         // "Continue" button to the first unfinished module item
  navShortcuts: true,       // g d / g m / g c: dashboard, modules, grades

  bulkDownload: true,       // select/download files (also as ZIP) on the modules page
  codeCopy: true,           // copy button in code blocks
  gradeChart: true,        // chart + statistics above the grades page
  gradeScale: 10,           // show grades out of 10, 20 or 100
  gradeNeeded: true,        // "What do I need?" box on the grades page
  hideReadSpeaker: true,    // hide the floating ReadSpeaker button (otherwise move it lower, away from the menu)
  darkMode: false,          // dark mode for all of Canvas
  darkModeFollowSystem: false, // ... only when the system is set to dark

  // Adopted from Better Canvas
  todoList: true,           // better To Do list in the dashboard sidebar
  todoHoverPreview: true,   // ... preview on hover
  todoHideCompleted: true,  // ... hide submitted/checked-off tasks
  todo24h: true,            // ... 24-hour notation
  todoShowPastDue: true,    // ... show overdue tasks
  todoAnnouncements: true,  // ... recent announcements below it
  todoMaxItems: 5,          // ... max. number per list
  todoWeekProgress: true,   // ... "this week: 3 of 5 done" bar
  dashboardNote: true,      // personal note above the To Do list
  compactCards: false,      // smaller pictures on the dashboard course cards
  cardGrades: true,         // current grade on the dashboard cards
  cardGradesHover: true,    // ... only show on hover
};

// What the settings menu shows. Texts: feat_<key>, feat_<key>_desc, opt_<key>, optional
// opt_<key>_desc, and for a select opt_<key>_<value> as the label (otherwise the value itself).
// `group` starts a section with heading t(group); keep entries of one area together.
export const FEATURES = [
  { group: 'grp_general', key: 'darkMode', options: [{ key: 'darkModeFollowSystem', type: 'toggle' }] },
  { key: 'navShortcuts' },
  { key: 'codeCopy' },
  { key: 'hideReadSpeaker' },
  { group: 'grp_pdf', key: 'pdfViewer', options: [
    { key: 'pdfDarkMode', type: 'select', values: ['system', 'on', 'off'] },
    { key: 'pdfToolDark', type: 'toggle' },
    { key: 'pdfSpareImages', type: 'toggle' },
    { key: 'pdfSearch', type: 'toggle' },
    { key: 'pdfNotes', type: 'toggle' },
    { key: 'pdfDownloadNotes', type: 'select', values: ['ask', 'notes', 'original'] },
    { key: 'pdfProgress', type: 'toggle' },
    { key: 'pdfRememberPosition', type: 'toggle' },
    { key: 'pdfArrowKeys', type: 'toggle' },
    { key: 'pdfSlidesSmaller', type: 'toggle' },
    { key: 'pdfHideScrollbars', type: 'toggle' },
  ] },
  { group: 'grp_dashboard', key: 'todoList', options: [
    { key: 'todoHoverPreview', type: 'toggle' },
    { key: 'todoHideCompleted', type: 'toggle' },
    { key: 'todo24h', type: 'toggle' },
    { key: 'todoShowPastDue', type: 'toggle' },
    { key: 'todoAnnouncements', type: 'toggle' },
    { key: 'todoMaxItems', type: 'select', values: [3, 5, 8, 10, 15] },
    { key: 'todoWeekProgress', type: 'toggle' },
  ] },
  { key: 'dashboardNote' },
  { key: 'compactCards' },
  { key: 'cardGrades', options: [{ key: 'cardGradesHover', type: 'toggle' }] },
  { group: 'grp_courses', key: 'moduleShortcut', options: [
    { key: 'moduleShortcutDashboard', type: 'toggle' },
    { key: 'moduleShortcutTray', type: 'toggle' },
  ] },
  { key: 'moduleProgress' },
  { key: 'moduleNext' },
  { key: 'bulkDownload' },
  { group: 'grp_grades', key: 'gradeChart', options: [{ key: 'gradeScale', type: 'select', values: [10, 20, 100] }] },
  { key: 'gradeNeeded' },
];

export const LANGUAGE_CHOICES = [['auto', null], ['en', 'English'], ['nl', 'Nederlands']];   // null: label from t('ui_langAuto')

// Overview in the "Shortcuts" tab. Keys starting with k_ are translated.
export const SHORTCUTS = [
  { group: 'sc_groupNav', items: [
    ['g d', 'sc_goDashboard'],
    ['g m', 'sc_goModules'],
    ['g c', 'sc_goGrades'],
  ] },
  { group: 'sc_groupPdf', items: [
    ['Ctrl + scroll', 'sc_zoom'],
    ['Ctrl + (+/−)', 'sc_zoomStep'],
    ['Ctrl + 0', 'sc_reset'],
    ['← → ↑ ↓', 'sc_slides'],
    ['Ctrl + F', 'sc_search'],
    ['D', 'sc_dark'],
  ] },
  { group: 'sc_groupNotes', items: [
    ['T', 'sc_text'],
    ['k_dblclick', 'sc_dblclick'],
    ['M', 'sc_marker'],
    ['H', 'sc_hide'],
    ['N', 'sc_panel'],
    ['Ctrl + B', 'sc_bold'],
    ['Delete', 'sc_delete'],
    ['Ctrl + Z', 'sc_undo'],
    ['Esc', 'sc_escape'],
    ['k_shiftClick', 'sc_original'],
  ] },
];

// Reads all settings and immediately sets the language for t() (utils/i18n.js).
export async function getSettings() {
  // Two copies of Canvas Go in one browser (e.g. the store version next to a self-built one) would
  // add everything twice: on a web page only the copy that gets there first goes on, the other
  // waits forever here.
  const root = typeof document !== 'undefined' && /^https?:$/.test(location.protocol) && document.documentElement;
  if (root) {
    root.dataset.sctOwner ||= browser.runtime.id;
    if (root.dataset.sctOwner !== browser.runtime.id) return new Promise(() => {});
  }
  const settings = await browser.storage.local.get({ ...DEFAULT_SETTINGS, sct_canvas_lang: '' });
  let lang = settings.language;
  if (lang === 'auto') {
    // Canvas's own language from its page (<html lang>); the PDF viewer frame and the popup use the last one seen.
    const seen = root && window.top === window ? (document.documentElement.lang || '').slice(0, 2) : '';
    if (seen && seen !== settings.sct_canvas_lang) browser.storage.local.set({ sct_canvas_lang: seen });
    lang = seen || settings.sct_canvas_lang || navigator.language.slice(0, 2);
  }
  delete settings.sct_canvas_lang;
  setLanguage(lang);
  return settings;
}

export async function setSetting(key, value) {
  await browser.storage.local.set({ [key]: value });
}
