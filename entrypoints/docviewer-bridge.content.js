import { DOCVIEWER_MATCHES, isDocViewerFrame } from '@/utils/matches';
import { getSettings } from '@/utils/settings';
import en from '~/public/_locales/en/messages.json';

// Het viewer-script (docviewer.content) draait in de "MAIN world" omdat het de interne
// React-state van de DocViewer moet lezen. Daar zijn geen extensie-API's beschikbaar, dus dit
// script (gewone content-script-wereld) geeft instellingen, vertalingen en de pdf-lib-URL door
// via een data-attribuut + event op <html>.
export default defineContentScript({
  matches: DOCVIEWER_MATCHES,
  allFrames: true,
  runAt: 'document_start',
  async main() {
    if (!isDocViewerFrame()) return;
    const settings = await getSettings();
    const strings = {};
    for (const key of Object.keys(en)) {
      if (key.startsWith('pdf_')) strings[key] = browser.i18n.getMessage(key);
    }
    const config = {
      enabled: settings.pdfViewer,
      notes: settings.pdfNotes,
      darkMode: settings.pdfDarkMode,
      dark: settings.pdfToolDark,
      spare: settings.pdfSpareImages,
      search: settings.pdfSearch,
      progress: settings.pdfProgress,
      remember: settings.pdfRememberPosition,
      arrows: settings.pdfArrowKeys,
      slidesSmaller: settings.pdfSlidesSmaller,
      hideScrollbars: settings.pdfHideScrollbars,
      pdfLibUrl: browser.runtime.getURL('/vendor/pdf-lib.min.js'),
      strings,
    };
    document.documentElement.dataset.sctConfig = JSON.stringify(config);
    document.dispatchEvent(new CustomEvent('sct:config'));
  },
});
