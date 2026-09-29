// Alle instellingen op één plek. Nieuwe feature = hier een sleutel + standaardwaarde toevoegen,
// en in FEATURES opnemen zodat hij in het instellingenmenu verschijnt.
export const DEFAULT_SETTINGS = {
  pdfViewer: true,      // betere PDF-viewer (zoom, donkere dia's, zoeken, voortgang)
  pdfNotes: true,       // tekstvakken + markeerstift in de PDF-viewer
  moduleShortcut: true, // Modules-knop op de dashboardkaarten
  bulkDownload: true,   // bestanden selecteren/downloaden (ook als ZIP) op de modulepagina
  gradeChart: true,     // grafiek + statistieken boven de cijferpagina
  gradeScale: 10,       // cijfers tonen op 10, 20 of 100
};

// Wat het instellingenmenu toont. Teksten: feat_<key>, feat_<key>_desc (en opt_<key> voor opties).
export const FEATURES = [
  { key: 'pdfViewer', options: [{ key: 'pdfNotes', type: 'toggle' }] },
  { key: 'moduleShortcut' },
  { key: 'bulkDownload' },
  { key: 'gradeChart', options: [{ key: 'gradeScale', type: 'select', values: [10, 20, 100] }] },
];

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

export async function getSettings() {
  return browser.storage.local.get(DEFAULT_SETTINGS);
}

export async function setSetting(key, value) {
  await browser.storage.local.set({ [key]: value });
}
