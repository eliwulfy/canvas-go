import { t } from '@/utils/i18n';
import { setSetting } from '@/utils/settings';
import { isDarkPage } from '@/utils/canvas';

// Small menu under a download button: "with notes" or "original", with "Remember my choice"
// (setting pdfDownloadNotes, also updated on the passed settings object).
// Resolves to 'notes', 'original' or null (closed with Escape / a click outside).
export function askDownloadChoice(anchor, settings, title = t('dl_title')) {
  document.getElementById('sct-dl-ask')?.remove();
  const dark = isDarkPage();
  const box = document.createElement('div');
  box.id = 'sct-dl-ask';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-label', title);
  box.innerHTML = '<p></p><div><button type="button" class="btn btn-primary" data-v="notes"></button> <button type="button" class="btn" data-v="original"></button></div><label><input type="checkbox"> <span></span></label>';
  box.querySelector('p').textContent = title;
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
  document.body.appendChild(box);
  // Under the button, but inside the window (the bulk download buttons sit at the right edge).
  const r = anchor.getBoundingClientRect();
  const left = Math.max(8, Math.min(r.left, document.documentElement.clientWidth - box.offsetWidth - 8));
  box.style.left = left + window.scrollX + 'px';
  box.style.top = r.bottom + window.scrollY + 6 + 'px';
  box.querySelector('button').focus();

  return new Promise((resolve) => {
    const close = (v) => {
      box.remove();
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('click', onOutside, true);
      resolve(v);
    };
    const onKey = (e) => { if (e.key === 'Escape') { close(null); anchor.focus(); } };
    const onOutside = (e) => { if (!box.contains(e.target)) close(null); };
    box.addEventListener('click', (e) => {
      const v = e.target.closest('button')?.dataset.v;
      if (!v) return;
      if (box.querySelector('input').checked) { settings.pdfDownloadNotes = v; setSetting('pdfDownloadNotes', v); }
      close(v);
    });
    document.addEventListener('keydown', onKey);
    setTimeout(() => document.addEventListener('click', onOutside, true));
  });
}
