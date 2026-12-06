import { DOCVIEWER_MATCHES, isDocViewerFrame } from '@/utils/matches';
import { getSettings } from '@/utils/settings';
import { stringsWithPrefix } from '@/utils/i18n';

// The viewer script (docviewer.content) runs in the "MAIN world" because it has to read the
// DocViewer's internal React state. No extension APIs are available there, so this
// script (regular content-script world) passes settings, translations and the pdf-lib URL
// via a data attribute + event on <html>.
export default defineContentScript({
  matches: DOCVIEWER_MATCHES,
  allFrames: true,
  runAt: 'document_start',
  async main() {
    if (!isDocViewerFrame()) return;
    // Notes copy from the viewer (see mirrorNotes there): stored under the Canvas file id for bulk download.
    document.addEventListener('sct:mirror', () => {
      const raw = document.documentElement.dataset.sctMirror;
      delete document.documentElement.dataset.sctMirror;
      try {
        const { fileId, items } = JSON.parse(raw);
        if (!/^\d+$/.test(fileId) || !Array.isArray(items)) return;
        const key = 'sct_fnotes_' + fileId;
        if (items.length) browser.storage.local.set({ [key]: items });
        else browser.storage.local.remove(key);
      } catch (e) {}
    });
    const settings = await getSettings();
    const strings = stringsWithPrefix('pdf_');
    const config = {
      enabled: settings.pdfViewer,
      notes: settings.pdfNotes,
      darkMode: settings.pdfDarkMode,
      // Canvas Go dark mode always on: 'system' slides start dark too (with "follow system" the OS decides anyway).
      canvasDark: settings.darkMode && !settings.darkModeFollowSystem,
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
