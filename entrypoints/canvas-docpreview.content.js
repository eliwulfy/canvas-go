import { t } from '@/utils/i18n';
import { CANVAS_MATCHES } from '@/utils/matches';
import { getSettings, setSetting } from '@/utils/settings';
import { canvasGet } from '@/utils/canvas';

// Canvas page around the PDF viewer: make the viewer larger, let Previous/Next scroll along,
// pass theme + file name to the viewer iframe and make the Download link work with notes.
// Does nothing on pages without a PDF preview (#doc_preview).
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

    // Accent color of the school's Canvas theme (navigation bar color), for the progress line.
    function themeAccent() {
      return getComputedStyle(document.documentElement).getPropertyValue('--ic-brand-global-nav-bgd').trim() || '#44c8f5';
    }

    // Download link of the file on this page (Canvas default: /files/<id>/download).
    function fileDownloadLink() {
      return [...document.querySelectorAll('#content a[href*="/files/"][href*="/download"]')]
        .find((a) => /\.pdf\s*$/i.test(a.textContent)) || null;
    }

    // File name for the download with notes. The link text is translated ("Download X.pdf"),
    // so the name comes from the Canvas API (1 request per page, only if there is a PDF link).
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
        // Canvas gives these containers a fixed height: then Previous/Next doesn't scroll along.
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
      // A stylesheet, not inline styles: Canvas rewrites the style attributes after loading the viewer
      // (height: 400px, iframe min-height: 800px), so the iframe stuck out of the viewer
      // (2nd scrollbar, bottom cut off). Inline styles without !important lose against these rules.
      const sizing = document.createElement('style');
      sizing.textContent = `
        #doc_preview { height: calc(100vh - 180px) !important; min-height: 700px !important; position: sticky !important; top: 0 !important; z-index: 10 !important; }
        #doc_preview > div { height: 100% !important; resize: none !important; }
        #doc_preview iframe { height: 100% !important; min-height: 0 !important; display: block !important; overscroll-behavior: none !important; }
      `;
      document.head.appendChild(sizing);
      syncThemeToViewers();
    }

    // Hide the Canvas page's scrollbars (option), only on pages with a PDF preview.
    if (settings.pdfHideScrollbars) {
      const style = document.createElement('style');
      style.textContent = `
        html.sct-has-docpreview, html.sct-has-docpreview body, html.sct-has-docpreview #wrapper,
        html.sct-has-docpreview #main, html.sct-has-docpreview #content { scrollbar-width: none !important; }
        html.sct-has-docpreview ::-webkit-scrollbar { display: none !important; width: 0 !important; height: 0 !important; }
      `;
      document.head.appendChild(style);
    }

    // Canvas only inserts #doc_preview after loading: watch for a while (max 15 s), then stop.
    // Just a cheap getElementById per batch of mutations.
    let found = false;
    const bo = new MutationObserver(() => {
      if (!found && document.getElementById('doc_preview')) { found = true; bo.disconnect(); applyPdfFix(); }
    });
    bo.observe(document.body, { childList: true, subtree: true });
    setTimeout(() => bo.disconnect(), 15000);
    if (document.getElementById('doc_preview')) { found = true; bo.disconnect(); applyPdfFix(); }

    // Pass on system theme changes (Canvas sometimes follows them).
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (found) syncThemeToViewers(); });

    // ─── "Download" link: with notes if the PDF has any (Shift+click = original) ───
    let viewerNotesCount = 0;
    window.addEventListener('message', (e) => {
      if (!e.data || typeof e.data.type !== 'string' || !e.data.type.startsWith('SCT_')) return;
      if (![...previewIframes()].some((f) => e.source === f.contentWindow)) return;
      // The viewer reports in once it is ready: only then send theme + file name.
      if (e.data.type === 'SCT_VIEWER_READY') { syncThemeToViewers(); return; }
      if (e.data.type !== 'SCT_NOTES_STATE') return;
      viewerNotesCount = e.data.count | 0;
      const link = fileDownloadLink();
      if (link) link.title = viewerNotesCount && settings.pdfDownloadNotes === 'notes' ? t('pdf_downloadLinkTitle') : '';
    });
    // Setting pdfDownloadNotes: 'ask' (small menu), 'notes' or 'original'. Shift+click = original.
    document.addEventListener('click', (e) => {
      const a = e.target.closest && e.target.closest('a');
      if (!a || e.shiftKey || !viewerNotesCount || a !== fileDownloadLink() || settings.pdfDownloadNotes === 'original') return;
      e.preventDefault();
      e.stopPropagation();
      if (settings.pdfDownloadNotes === 'notes') postToViewers({ type: 'SCT_DOWNLOAD_WITH_NOTES' });
      else askDownload(a);
    }, true);

    function askDownload(link) {
      document.getElementById('sct-dl-ask')?.remove();
      const dark = isDarkTheme();
      const box = document.createElement('div');
      box.id = 'sct-dl-ask';
      box.setAttribute('role', 'dialog');
      box.setAttribute('aria-label', t('dl_title'));
      box.innerHTML = '<p></p><div><button type="button" class="btn btn-primary" data-v="notes"></button> <button type="button" class="btn" data-v="original"></button></div><label><input type="checkbox"> <span></span></label>';
      box.querySelector('p').textContent = t('dl_title');
      box.querySelector('[data-v="notes"]').textContent = t('dl_withNotes');
      box.querySelector('[data-v="original"]').textContent = t('dl_original');
      box.querySelector('label span').textContent = t('dl_remember');
      box.querySelector('label').title = t('dl_rememberHint');
      Object.assign(box.style, {
        position: 'absolute', zIndex: 1000, maxWidth: '360px', padding: '12px 14px', borderRadius: '8px', fontSize: '14px',
        background: dark ? '#2b313a' : '#fff', color: dark ? '#e6e8eb' : '#2d3b45',
        border: '1px solid ' + (dark ? 'rgba(255,255,255,.15)' : '#c7cdd1'), boxShadow: '0 6px 20px rgba(0,0,0,.25)',
      });
      box.querySelector('p').style.margin = '0 0 10px';
      box.querySelector('label').style.cssText = 'display:flex;align-items:center;gap:6px;margin:10px 0 0;font-size:13px;font-weight:normal;';
      box.querySelector('input').style.margin = '0';
      const r = link.getBoundingClientRect();
      box.style.left = r.left + window.scrollX + 'px';
      box.style.top = r.bottom + window.scrollY + 6 + 'px';
      const close = () => { box.remove(); document.removeEventListener('keydown', onKey); document.removeEventListener('click', onOutside, true); };
      const onKey = (e) => { if (e.key === 'Escape') { close(); link.focus(); } };
      const onOutside = (e) => { if (!box.contains(e.target)) close(); };
      box.addEventListener('click', (e) => {
        const v = e.target.closest('button')?.dataset.v;
        if (!v) return;
        if (box.querySelector('input').checked) { settings.pdfDownloadNotes = v; setSetting('pdfDownloadNotes', v); }
        close();
        if (v === 'notes') postToViewers({ type: 'SCT_DOWNLOAD_WITH_NOTES' });
        else location.assign(link.href);
      });
      document.body.appendChild(box);
      document.addEventListener('keydown', onKey);
      setTimeout(() => document.addEventListener('click', onOutside, true));
      box.querySelector('button').focus();
    }

    // Shortcuts also when focus is on the Canvas page (not in the viewer)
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
