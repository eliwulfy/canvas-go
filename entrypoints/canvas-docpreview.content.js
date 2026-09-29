import { t } from '@/utils/i18n';
import { CANVAS_MATCHES } from '@/utils/matches';
import { getSettings } from '@/utils/settings';
import { canvasGet } from '@/utils/canvas';

// Canvas-pagina rond de PDF-viewer: viewer groter maken, Vorige/Volgende laten meescrollen,
// thema + bestandsnaam doorgeven aan de viewer-iframe en de Download-link mét notities laten werken.
// Doet niets op pagina's zonder PDF-preview (#doc_preview).
export default defineContentScript({
  matches: CANVAS_MATCHES,
  runAt: 'document_idle',
  async main() {
    const settings = await getSettings();
    if (!settings.pdfViewer) return;

    const previewIframes = () => document.querySelectorAll('#doc_preview iframe');
    const postToViewers = (msg) => previewIframes().forEach((f) => f.contentWindow && f.contentWindow.postMessage(msg, '*'));

    function isDarkTheme() {
      const html = document.documentElement;
      const body = document.body;
      if (html.classList.contains('dark') || body.classList.contains('dark') || html.dataset.theme === 'dark') return true;
      if (html.classList.contains('light') || body.classList.contains('light') || html.dataset.theme === 'light') return false;
      for (const id of ['content', 'main', 'wrapper', 'application']) {
        const el = document.getElementById(id);
        if (!el) continue;
        const m = getComputedStyle(el).backgroundColor.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/);
        if (m && m[4] !== '0') return 0.299 * m[1] + 0.587 * m[2] + 0.114 * m[3] < 128;
      }
      return matchMedia('(prefers-color-scheme: dark)').matches;
    }

    // Accentkleur van het Canvas-thema van de school (kleur van de navigatiebalk), voor de voortgangslijn.
    function themeAccent() {
      return getComputedStyle(document.documentElement).getPropertyValue('--ic-brand-global-nav-bgd').trim() || '#44c8f5';
    }

    // Download-link van het bestand op deze pagina (Canvas-standaard: /files/<id>/download).
    function fileDownloadLink() {
      return [...document.querySelectorAll('#content a[href*="/files/"][href*="/download"]')]
        .find((a) => /\.pdf\s*$/i.test(a.textContent)) || null;
    }

    // Bestandsnaam voor de download mét notities. De linktekst is vertaald ("Download X.pdf"),
    // dus de naam komt uit de Canvas-API (1 request per pagina, enkel als er een PDF-link is).
    let fileNamePromise = null;
    function pdfFileName() {
      if (fileNamePromise) return fileNamePromise;
      const id = (fileDownloadLink()?.getAttribute('href') || '').match(/\/files\/(\d+)\/download/)?.[1];
      if (!id) return Promise.resolve('');
      fileNamePromise = canvasGet('/api/v1/files/' + id).then((f) => f.display_name || '').catch(() => '');
      return fileNamePromise;
    }

    async function syncThemeToViewers() {
      postToViewers({ type: 'SCT_THEME_UPDATE', isDark: isDarkTheme(), accent: themeAccent() });
      const filename = await pdfFileName();
      if (filename) postToViewers({ type: 'SCT_DOC_INFO', filename });
    }

    function applyPdfFix() {
      const dp = document.getElementById('doc_preview');
      if (!dp) return;
      document.documentElement.classList.add('sct-has-docpreview');
      const sf = document.getElementById('sequence_footer');
      if (sf) {
        // Canvas geeft deze containers een vaste hoogte: dan scrolt Vorige/Volgende niet mee.
        ['content', 'content-wrapper', 'not_right_side', 'main', 'wrapper', 'application'].forEach((id) => {
          const el = document.getElementById(id);
          if (el) { el.style.setProperty('height', 'auto', 'important'); el.style.setProperty('min-height', '100vh', 'important'); }
        });
        sf.removeAttribute('style');
        const mf = sf.querySelector('.module-sequence-footer');
        if (mf) { mf.style.setProperty('background', 'transparent', 'important'); mf.style.setProperty('border-top', 'none', 'important'); }
        const mfc = sf.querySelector('.module-sequence-footer-content');
        if (mfc) mfc.style.setProperty('background', 'transparent', 'important');
      }
      dp.style.setProperty('height', 'calc(100vh - 180px)', 'important');
      dp.style.setProperty('min-height', '700px', 'important');
      dp.style.setProperty('position', 'sticky', 'important');
      dp.style.setProperty('top', '0', 'important');
      dp.style.setProperty('z-index', '10', 'important');
      dp.querySelectorAll(':scope > div').forEach((d) => { d.style.setProperty('height', '100%', 'important'); d.style.setProperty('resize', 'none', 'important'); });
      dp.querySelectorAll('iframe').forEach((f) => {
        f.style.setProperty('height', '100%', 'important');
        // Canvas zet min-height: 800px op het iframe: op kleinere schermen steekt het dan uit
        // de viewer (2e scrollbalk, onderkant weg).
        f.style.setProperty('min-height', '0', 'important');
        f.style.setProperty('display', 'block', 'important');
        f.style.setProperty('overscroll-behavior', 'none', 'important');
      });
      syncThemeToViewers();
    }

    // Schuifbalken van de Canvas-pagina verbergen (optie), enkel op pagina's met een PDF-preview.
    if (settings.pdfHideScrollbars) {
      const style = document.createElement('style');
      style.textContent = `
        html.sct-has-docpreview, html.sct-has-docpreview body, html.sct-has-docpreview #wrapper,
        html.sct-has-docpreview #main, html.sct-has-docpreview #content { scrollbar-width: none !important; }
        html.sct-has-docpreview ::-webkit-scrollbar { display: none !important; width: 0 !important; height: 0 !important; }
      `;
      document.head.appendChild(style);
    }

    // #doc_preview wordt door Canvas pas na het laden ingevoegd: even kijken (max 15 s), dan stoppen.
    // Enkel een goedkope getElementById per batch mutaties.
    let found = false;
    const bo = new MutationObserver(() => {
      if (!found && document.getElementById('doc_preview')) { found = true; bo.disconnect(); applyPdfFix(); }
    });
    bo.observe(document.body, { childList: true, subtree: true });
    setTimeout(() => bo.disconnect(), 15000);
    if (document.getElementById('doc_preview')) { found = true; bo.disconnect(); applyPdfFix(); }

    // Thema-wissel van het systeem (Canvas volgt dat soms) doorgeven.
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (found) syncThemeToViewers(); });

    // ─── "Download"-link: mét notities als die PDF er heeft (Shift+klik = origineel) ───
    let viewerNotesCount = 0;
    window.addEventListener('message', (e) => {
      if (!e.data || typeof e.data.type !== 'string' || !e.data.type.startsWith('SCT_')) return;
      if (![...previewIframes()].some((f) => e.source === f.contentWindow)) return;
      // De viewer meldt zich zodra hij klaar is: dan pas thema + bestandsnaam sturen.
      if (e.data.type === 'SCT_VIEWER_READY') { syncThemeToViewers(); return; }
      if (e.data.type !== 'SCT_NOTES_STATE') return;
      viewerNotesCount = e.data.count | 0;
      const link = fileDownloadLink();
      if (link) link.title = viewerNotesCount ? t('pdf_downloadLinkTitle') : '';
    });
    document.addEventListener('click', (e) => {
      const a = e.target.closest && e.target.closest('a');
      if (!a || e.shiftKey || !viewerNotesCount || a !== fileDownloadLink()) return;
      e.preventDefault();
      e.stopPropagation();
      postToViewers({ type: 'SCT_DOWNLOAD_WITH_NOTES' });
    }, true);

    // Sneltoetsen ook als de focus op de Canvas-pagina staat (niet in de viewer)
    window.addEventListener('keydown', (e) => {
      if (!found) return;
      const tag = e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target.isContentEditable) return;
      if (e.ctrlKey && (e.key === '0' || e.key === 'Numpad0')) {
        e.preventDefault();
        postToViewers({ type: 'SCT_RESET_ZOOM' });
      } else if (settings.pdfToolDark && !e.ctrlKey && !e.altKey && !e.metaKey && e.key.toLowerCase() === 'd') {
        postToViewers({ type: 'SCT_TOGGLE_DARK_SLIDES' });
      }
    });
  },
});
