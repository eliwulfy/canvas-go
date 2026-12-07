import { CANVAS_MATCHES } from '@/utils/matches';
import * as PDFLib from 'pdf-lib';
import { drawNotes, toBase64, fromBase64 } from '@/utils/pdf-notes';

// Custom school domains: "Enable on this site" in the popup grants an optional host permission
// for that origin; here the Canvas content scripts from the manifest get registered for it.
export default defineBackground(() => {
  browser.runtime.onStartup.addListener(sync);
  browser.runtime.onInstalled.addListener(sync);
  // First install (not an update): the tour content script shows a short tour once.
  browser.runtime.onInstalled.addListener(({ reason }) => { if (reason === 'install') browser.storage.local.set({ sct_tour: 1 }); });
  browser.permissions.onAdded.addListener(sync);
  browser.permissions.onRemoved.addListener(sync);
  let claimingTour = false;
  browser.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (sender.id !== browser.runtime.id || msg?.type !== 'sct-claim-tour') return;
    if (claimingTour) { sendResponse(false); return; }
    // Two Canvas tabs can open together. Only one can consume the pending welcome.
    claimingTour = true;
    (async () => {
      try {
        const { sct_tour } = await browser.storage.local.get('sct_tour');
        if (sct_tour) await browser.storage.local.remove('sct_tour');
        sendResponse(Boolean(sct_tour));
      } catch (error) {
        console.error('Canvas Go:', error);
        sendResponse(false);
      } finally {
        claimingTour = false;
      }
    })();
    return true;
  });
  // Bulk download with notes: the content script sends a PDF + notes, gets the PDF with the notes drawn on it.
  // Here and not in the content script, so pdf-lib (~500 KB) isn't loaded on every Canvas page.
  browser.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (sender.id !== browser.runtime.id || !msg || msg.type !== 'sct-pdf-notes') return;
    drawNotes(PDFLib, fromBase64(msg.pdf), msg.items)
      .then((out) => sendResponse({ pdf: toBase64(out) }), (e) => sendResponse({ error: String(e && e.message || e) }));
    return true;   // answer comes asynchronously
  });
});

let queue = Promise.resolve();
const sync = () => (queue = queue.then(syncCustomSites).catch((e) => console.error('Canvas Go:', e)));

async function syncCustomSites() {
  const manifest = browser.runtime.getManifest();
  const required = [...(manifest.host_permissions || []), ...(manifest.permissions || [])];
  const { origins = [] } = await browser.permissions.getAll();
  const custom = origins.filter((o) => !required.includes(o));

  const old = await browser.scripting.getRegisteredContentScripts();
  if (old.length) await browser.scripting.unregisterContentScripts({ ids: old.map((s) => s.id) });
  if (!custom.length) return;
  const canvasScripts = (manifest.content_scripts || []).filter((cs) => cs.matches.join() === CANVAS_MATCHES.join());
  await browser.scripting.registerContentScripts(canvasScripts.map((cs, i) => ({
    id: 'sct-custom-' + i,
    matches: custom,
    js: cs.js.map((f) => f.replace(/^[a-z-]+:\/\/[^/]+\//, '')),   // Firefox returns full moz-extension:// URLs
    runAt: cs.run_at,
    // Re-registered on every browser start (onStartup), so no reliance on persistence support.
    persistAcrossSessions: false,
  })));
}
