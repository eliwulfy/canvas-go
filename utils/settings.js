// Alle instellingen op één plek. Nieuwe feature = hier een sleutel + standaardwaarde toevoegen.
export const DEFAULT_SETTINGS = {
  pdfViewer: true,      // betere PDF-viewer (zoom, donkere dia's, zoeken, voortgang)
  pdfNotes: true,       // tekstvakken + markeerstift in de PDF-viewer
  moduleShortcut: true, // Modules-knop op de dashboardkaarten
};

export async function getSettings() {
  return browser.storage.local.get(DEFAULT_SETTINGS);
}

export async function setSetting(key, value) {
  await browser.storage.local.set({ [key]: value });
}
