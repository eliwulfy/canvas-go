import { setLanguage } from './i18n';

// Alle instellingen op één plek. Nieuwe feature = hier een sleutel + standaardwaarde toevoegen,
// en in FEATURES opnemen zodat hij in het instellingenmenu verschijnt.
export const DEFAULT_SETTINGS = {
  language: 'en',           // taal van de extensie: 'en' of 'nl'

  // Betere PDF-viewer + per hulpmiddel aan/uit
  pdfViewer: true,
  pdfDarkMode: 'system',    // donkere dia's bij openen: 'system' (volgt OS, onthoudt D), 'on', 'off'
  pdfToolDark: true,        // knop + D voor donkere dia's
  pdfSpareImages: true,     // knop "afbeeldingen in originele kleuren" (in donkere modus)
  pdfSearch: true,          // zoekknop + Ctrl+F
  pdfNotes: true,           // tekstvakken + markeerstift + notitiepaneel
  pdfProgress: true,        // dunne voortgangslijn
  pdfRememberPosition: true, // leespositie en zoom per PDF onthouden
  pdfArrowKeys: true,       // pijltjes/PageUp/PageDown = per dia
  pdfSlidesSmaller: true,   // liggende dia's 1 zoomstap kleiner openen
  pdfHideScrollbars: true,  // schuifbalken in/rond de viewer verbergen

  moduleShortcut: true,     // snelknoppen naar Modules
  moduleShortcutDashboard: true, // ... op de dashboardkaarten
  moduleShortcutTray: true,      // ... in het Courses-menu van de zijbalk

  bulkDownload: true,       // bestanden selecteren/downloaden (ook als ZIP) op de modulepagina
  codeCopy: true,           // kopieerknop in codeblokken
  gradeChart: true,        // grafiek + statistieken boven de cijferpagina
  gradeScale: 10,           // cijfers tonen op 10, 20 of 100
  hideReadSpeaker: true,    // zwevende ReadSpeaker-knop verbergen (anders lager zetten, weg van het menu)
  darkMode: false,          // donkere modus voor heel Canvas
  darkModeFollowSystem: false, // ... enkel als het systeem op donker staat

  // Uit Better Canvas overgenomen
  todoList: true,           // betere To Do-lijst in de zijbalk van het dashboard
  todoHoverPreview: true,   // ... voorbeeld bij hover
  todoHideCompleted: true,  // ... ingediende/afgevinkte taken verbergen
  todo24h: true,            // ... 24-uursnotatie
  todoShowPastDue: true,    // ... te late taken tonen
  todoAnnouncements: true,  // ... recente aankondigingen eronder
  todoMaxItems: 5,          // ... max. aantal per lijst
  cardGrades: true,         // huidig cijfer op de dashboardkaarten
  cardGradesHover: true,    // ... enkel tonen bij hover
};

// Wat het instellingenmenu toont. Teksten: feat_<key>, feat_<key>_desc, opt_<key>, optioneel
// opt_<key>_desc, en bij een select opt_<key>_<waarde> als label (anders de waarde zelf).
export const FEATURES = [
  { key: 'darkMode', options: [{ key: 'darkModeFollowSystem', type: 'toggle' }] },
  { key: 'pdfViewer', options: [
    { key: 'pdfDarkMode', type: 'select', values: ['system', 'on', 'off'] },
    { key: 'pdfToolDark', type: 'toggle' },
    { key: 'pdfSpareImages', type: 'toggle' },
    { key: 'pdfSearch', type: 'toggle' },
    { key: 'pdfNotes', type: 'toggle' },
    { key: 'pdfProgress', type: 'toggle' },
    { key: 'pdfRememberPosition', type: 'toggle' },
    { key: 'pdfArrowKeys', type: 'toggle' },
    { key: 'pdfSlidesSmaller', type: 'toggle' },
    { key: 'pdfHideScrollbars', type: 'toggle' },
  ] },
  { key: 'moduleShortcut', options: [
    { key: 'moduleShortcutDashboard', type: 'toggle' },
    { key: 'moduleShortcutTray', type: 'toggle' },
  ] },
  { key: 'todoList', options: [
    { key: 'todoHoverPreview', type: 'toggle' },
    { key: 'todoHideCompleted', type: 'toggle' },
    { key: 'todo24h', type: 'toggle' },
    { key: 'todoShowPastDue', type: 'toggle' },
    { key: 'todoAnnouncements', type: 'toggle' },
    { key: 'todoMaxItems', type: 'select', values: [3, 5, 8, 10, 15] },
  ] },
  { key: 'cardGrades', options: [{ key: 'cardGradesHover', type: 'toggle' }] },
  { key: 'bulkDownload' },
  { key: 'codeCopy' },
  { key: 'gradeChart', options: [{ key: 'gradeScale', type: 'select', values: [10, 20, 100] }] },
  { key: 'hideReadSpeaker' },
];

export const LANGUAGE_CHOICES = [['en', 'English'], ['nl', 'Nederlands']];

// Overzicht in de tab "Sneltoetsen". Toetsen die met k_ beginnen worden vertaald.
export const SHORTCUTS = [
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

// Leest alle instellingen en zet meteen de taal voor t() (utils/i18n.js).
export async function getSettings() {
  const settings = await browser.storage.local.get(DEFAULT_SETTINGS);
  setLanguage(settings.language);
  return settings;
}

export async function setSetting(key, value) {
  await browser.storage.local.set({ [key]: value });
}
