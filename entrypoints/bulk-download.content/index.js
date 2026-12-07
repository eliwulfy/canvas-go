import { t, num } from '@/utils/i18n';
import { zip } from 'fflate';
import css from './style.css?raw';
import { CANVAS_MATCHES } from '@/utils/matches';
import { getSettings } from '@/utils/settings';
import { askDownloadChoice } from '@/utils/ask-download';
import { toBase64, fromBase64 } from '@/utils/pdf-notes';
import { canvasGet, courseIdFromPath, followTheme, pageFetch, triggerDownload } from '@/utils/canvas';

// Select and download files from the modules page: per file, per subheader, per
// module or everything, individually or as one ZIP. Works on any page with the module list (#context_modules),
// including a course home page that shows the modules.
export default defineContentScript({
  matches: CANVAS_MATCHES,
  runAt: 'document_idle',
  async main() {
    const list = document.getElementById('context_modules');
    const courseId = courseIdFromPath();
    if (!list || !courseId) return;
    const settings = await getSettings();
    if (!settings.bulkDownload) return;
    startBulkDownload(list, courseId, settings);
  },
});


const ICON = {
  download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
  zip: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 8v13H3V8"/><rect x="1" y="3" width="22" height="5" rx="1"/><line x1="10" y1="12" x2="14" y2="12"/></svg>',
  done: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
  retry: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>',
};

function startBulkDownload(list, courseId, settings) {
  const style = document.createElement('style');
  style.textContent = css;
  document.head.appendChild(style);
  followTheme();

  const files = new Map();      // module-item-id -> { itemId, fileId, title, name, size, url, moduleId, subId }
  const groups = new Map();     // 'm<moduleId>' / 's<subheaderItemId>' -> [itemId]
  const selected = new Set();
  let busy = false;
  let cancelled = false;

  // ─── Toolbar ───
  const bar = document.createElement('div');
  bar.id = 'sct-bd-toolbar';
  bar.innerHTML =
    '<span class="sct-bd-count"></span>' +
    '<button type="button" class="btn btn-small" data-act="all"></button>' +
    '<button type="button" class="btn btn-small" data-act="none"></button>' +
    '<span class="sct-bd-right">' +
      '<button type="button" class="btn btn-small sct-bd-cancel" data-act="cancel" hidden></button>' +
      '<button type="button" class="btn btn-small" data-act="zip">' + ICON.zip + '<span></span></button>' +
      '<button type="button" class="btn btn-small btn-primary" data-act="dl">' + ICON.download + '<span></span></button>' +
    '</span>' +
    '<div class="sct-bd-progress"></div>';
  bar.querySelector('[data-act="all"]').textContent = t('bd_selectAll');
  bar.querySelector('[data-act="none"]').textContent = t('bd_selectNone');
  bar.querySelector('[data-act="cancel"]').textContent = t('bd_cancel');
  const countEl = bar.querySelector('.sct-bd-count');
  const zipBtn = bar.querySelector('[data-act="zip"]');
  const dlBtn = bar.querySelector('[data-act="dl"]');
  const cancelBtn = bar.querySelector('[data-act="cancel"]');
  const progress = bar.querySelector('.sct-bd-progress');
  bar.addEventListener('click', (e) => {
    const act = e.target.closest('button')?.dataset.act;
    if (act === 'all') setSelected([...files.keys()], true);
    else if (act === 'none') setSelected([...files.keys()], false);
    else if (act === 'dl') downloadSelected(false);
    else if (act === 'zip') downloadSelected(true);
    else if (act === 'cancel') cancelled = true;
  });
  // Shown right away when the page already lists files (no jump once the API answers), else once files are found.
  bar.hidden = !list.querySelector('.context_module_item.attachment');
  list.before(bar);

  function formatSize(bytes) {
    return bytes >= 1048576 ? num(bytes / 1048576) + ' MB' : Math.max(1, Math.round(bytes / 1024)) + ' KB';
  }

  function updateToolbar() {
    const n = selected.size;
    let total = 0, unknown = 0;
    for (const id of selected) { const f = files.get(id); if (f.size) total += f.size; else unknown++; }
    // Nothing ticked yet: say what to do instead of "0 selected" next to greyed-out buttons.
    let text = n ? t('bd_selected', [String(n)]) : t('bd_pickFiles');
    if (n && !unknown) text += ' · ' + formatSize(total);
    countEl.textContent = text;
    countEl.classList.toggle('active', n > 0);
    if (!busy) {
      zipBtn.lastChild.textContent = n ? t('bd_zipCount', [String(n)]) : t('bd_zip');
      dlBtn.lastChild.textContent = n ? t('bd_downloadCount', [String(n)]) : t('bd_download');
    }
    zipBtn.disabled = dlBtn.disabled = busy || !n;
    zipBtn.title = dlBtn.title = n ? '' : t('bd_pickFiles');
  }

  // ─── Selection ───
  function setSelected(ids, on) {
    ids.forEach((id) => (on ? selected.add(id) : selected.delete(id)));
    if (on) loadInfo(ids);
    renderChecks();
  }

  function renderChecks() {
    list.querySelectorAll('.sct-bd-actions input[type="checkbox"]').forEach((cb) => {
      const ids = cb.dataset.file ? [cb.dataset.file] : groups.get(cb.dataset.group) || [];
      const n = ids.filter((id) => selected.has(id)).length;
      cb.checked = n > 0 && n === ids.length;
      cb.indeterminate = n > 0 && n < ids.length;
    });
    updateToolbar();
  }

  // ─── File info (download link + size), max 4 at a time ───
  const infoQueue = [];
  let infoActive = 0;
  function loadInfo(ids) {
    ids.forEach((id) => { const f = files.get(id); if (!f.url && !f.pending) { f.pending = true; infoQueue.push(f); } });
    pumpInfo();
  }
  function pumpInfo() {
    while (infoActive < 4 && infoQueue.length) {
      const f = infoQueue.shift();
      infoActive++;
      fileInfo(f).catch(() => {}).finally(() => { infoActive--; updateToolbar(); pumpInfo(); });
    }
  }
  async function fileInfo(f) {
    if (f.url) return f;
    const data = await canvasGet(`/api/v1/courses/${courseId}/files/${f.fileId}`);
    f.url = data.url;
    f.size = data.size || 0;
    f.name = data.display_name || data.filename || f.title;
    return f;
  }

  // notes: PDF viewer notes to draw on the file (done by the background script, which has pdf-lib).
  async function fetchBlob(f, notes) {
    await fileInfo(f);
    const resp = await pageFetch(f.url, { credentials: 'include' });
    if (!resp.ok) throw new Error(String(resp.status));
    const blob = await resp.blob();
    if (!notes) return blob;
    const res = await browser.runtime.sendMessage({ type: 'sct-pdf-notes', pdf: toBase64(new Uint8Array(await blob.arrayBuffer())), items: notes });
    if (!res || !res.pdf) throw new Error(res ? res.error : 'no answer');
    return new Blob([fromBase64(res.pdf)], { type: 'application/pdf' });
  }
  const notesName = (name) => name.replace(/\.pdf$/i, '') + ' ' + t('pdf_withNotesSuffix') + '.pdf';

  // Files with notes from the PDF viewer (it mirrors them under the Canvas file id), then the choice
  // from the setting or the small menu: Map file -> notes (empty = originals), or null when cancelled.
  async function notesChoice(items, anchor) {
    const keys = items.map((f) => 'sct_fnotes_' + f.fileId);
    const stored = await browser.storage.local.get(keys);
    const withNotes = new Map();
    items.forEach((f, i) => { if (Array.isArray(stored[keys[i]]) && stored[keys[i]].length) withNotes.set(f, stored[keys[i]]); });
    if (!withNotes.size || settings.pdfDownloadNotes === 'original') return new Map();
    const v = settings.pdfDownloadNotes === 'notes' ? 'notes'
      : await askDownloadChoice(anchor, settings, items.length > 1 ? t('bd_notesTitle', [String(withNotes.size)]) : t('dl_title'));
    return v === null ? null : v === 'notes' ? withNotes : new Map();
  }

  function setRowState(f, state, err) {
    const btn = document.querySelector(`#context_module_item_${f.itemId} .sct-bd-icon`);
    if (!btn) return;
    btn.dataset.state = state || '';
    btn.innerHTML = state === 'done' ? ICON.done : state === 'error' ? ICON.retry : ICON.download;
    btn.title = state === 'done' ? t('bd_done') : state === 'error' ? t('bd_failed') + (err ? ' (' + (err.message || err) + ')' : '') : t('bd_download');
    // The check mark is only feedback: back to the download icon, so it can be downloaded again.
    clearTimeout(btn.sctReset);
    if (state === 'done') btn.sctReset = setTimeout(() => setRowState(f, ''), 2500);
  }

  async function downloadOne(f, anchor) {
    const chosen = await notesChoice([f], anchor);
    if (!chosen) return;
    const notes = chosen.get(f);
    try {
      triggerDownload(await fetchBlob(f, notes), notes ? notesName(f.name) : f.name);
      setRowState(f, 'done');
    } catch (e) {
      console.warn('Canvas Go:', e);
      // Fetching the blob failed (e.g. CORS on a school's file server): just open the link (not with notes).
      if (f.url && !notes) { location.assign(f.url); setRowState(f, 'done'); }
      else setRowState(f, 'error', e);
    }
  }

  async function downloadSelected(asZip) {
    const items = [...selected].map((id) => files.get(id));
    if (!items.length || busy) return;
    const chosen = await notesChoice(items, asZip ? zipBtn : dlBtn);
    if (!chosen || busy) return;
    busy = true;
    cancelled = false;
    cancelBtn.hidden = false;
    updateToolbar();
    const label = (asZip ? zipBtn : dlBtn).lastChild;
    const entries = {};
    const used = new Set();
    let failed = 0;

    for (let i = 0; i < items.length && !cancelled; i++) {
      label.textContent = t(asZip ? 'bd_packing' : 'bd_downloading', [String(i + 1), String(items.length)]);
      progress.style.width = ((i + 1) / items.length) * 100 + '%';
      const f = items[i];
      try {
        const notes = chosen.get(f);
        const name = notes ? notesName(f.name) : f.name;
        const blob = await fetchBlob(f, notes);
        if (asZip) entries[uniqueName(name, used)] = [new Uint8Array(await blob.arrayBuffer()), { level: 0 }];
        else { triggerDownload(blob, name); await new Promise((r) => setTimeout(r, 300)); }
        setRowState(f, 'done');
      } catch (e) {
        console.warn('Canvas Go:', e);
        failed++;
        setRowState(f, 'error', e);
      }
    }

    if (asZip && !cancelled && Object.keys(entries).length) {
      label.textContent = t('bd_makingZip');
      // level 0 = store only: PDFs/pptx are already compressed, so this is much faster.
      const data = await new Promise((resolve, reject) => zip(entries, (err, out) => (err ? reject(err) : resolve(out))));
      const courseName = (document.title.split(':').pop() || 'canvas').trim().replace(/[\\/:*?"<>|]+/g, '_');
      triggerDownload(new Blob([data], { type: 'application/zip' }), `${courseName} ${new Date().toISOString().slice(0, 10)}.zip`);
    }

    label.textContent = cancelled ? t('bd_cancelled') : failed ? t('bd_someFailed', [String(failed)]) : t('bd_ready');
    cancelBtn.hidden = true;
    setTimeout(() => { busy = false; progress.style.width = '0'; updateToolbar(); }, 2500);
  }

  // ─── Buttons in the module list ───
  function checkbox(title, attrs) {
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.title = title;
    cb.setAttribute('aria-label', title);
    Object.assign(cb.dataset, attrs);
    return cb;
  }

  function actionsWrap(extraClass) {
    const wrap = document.createElement('div');
    wrap.className = 'sct-bd-actions' + (extraClass ? ' ' + extraClass : '');
    // Clicking here must not collapse/expand the module or open the item.
    wrap.addEventListener('click', (e) => e.stopPropagation());
    return wrap;
  }

  function fileActions(f) {
    const wrap = actionsWrap();
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'sct-bd-icon';
    btn.innerHTML = ICON.download;
    btn.title = t('bd_download');
    btn.addEventListener('mouseenter', () => { if (f.size && !btn.dataset.state) btn.title = t('bd_download') + ' (' + formatSize(f.size) + ')'; });
    btn.addEventListener('click', async (e) => {
      e.preventDefault(); e.stopPropagation();
      btn.disabled = true;
      await downloadOne(f, btn);
      btn.disabled = false;
    });
    wrap.append(btn, checkbox(t('bd_select'), { file: f.itemId }));
    return wrap;
  }

  function groupActions(key, title, push) {
    const wrap = actionsWrap(push ? 'sct-bd-push' : '');
    wrap.appendChild(checkbox(title, { group: key }));
    return wrap;
  }

  // Adds missing buttons; returns true once everything is in place.
  function inject() {
    let pending = 0;
    for (const f of files.values()) {
      const li = document.getElementById('context_module_item_' + f.itemId);
      const row = li && li.querySelector('.ig-row');
      if (!row) { pending++; continue; }
      if (row.querySelector('.sct-bd-actions')) continue;
      row.classList.add('sct-bd-row');
      row.appendChild(fileActions(f));
    }
    for (const [key, ids] of groups) {
      const isModule = key[0] === 'm';
      if (!ids.length && !isModule) continue;
      const id = key.slice(1);
      const host = isModule
        ? document.querySelector(`#context_module_${id} .ig-header`)
        : document.querySelector(`#context_module_item_${id} .ig-row`);
      if (!host) { pending++; continue; }
      if (host.querySelector(':scope > .sct-bd-actions')) continue;
      host.classList.add('sct-bd-row');
      const actions = groupActions(key, t(isModule ? 'bd_selectModule' : 'bd_selectSection'), isModule);
      // Module without files: an invisible checkbox, so the progress bars of all modules line up.
      if (!ids.length) { actions.style.visibility = 'hidden'; actions.setAttribute('aria-hidden', 'true'); actions.firstChild.tabIndex = -1; }
      host.appendChild(actions);
    }
    renderChecks();
    return pending === 0;
  }

  list.addEventListener('change', (e) => {
    const cb = e.target.closest('.sct-bd-actions input[type="checkbox"]');
    if (!cb) return;
    const ids = cb.dataset.file ? [cb.dataset.file] : groups.get(cb.dataset.group) || [];
    setSelected(ids, cb.checked);
  });

  // ─── Loading ───
  (async () => {
    let modules;
    try { modules = await canvasGet(`/api/v1/courses/${courseId}/modules?include[]=items&per_page=100`); }
    catch (e) {
      if (import.meta.env.MODE === 'development') document.documentElement.dataset.sctError = 'bulk-download: ' + e.message;
      bar.remove();
      return;
    }
    for (const mod of modules) {
      // For large modules Canvas omits `items`: fetch them separately.
      const items = mod.items || (await canvasGet(mod.items_url + (mod.items_url.includes('?') ? '&' : '?') + 'per_page=100').catch(() => []));
      const modKey = 'm' + mod.id;
      groups.set(modKey, []);
      let subKey = null;
      for (const item of items) {
        if (item.type === 'SubHeader') { subKey = 's' + item.id; groups.set(subKey, []); continue; }
        if (item.type !== 'File' || !item.content_id) continue;
        const id = String(item.id);
        files.set(id, { itemId: id, fileId: item.content_id, title: item.title, name: item.title, size: 0, url: null, moduleId: mod.id });
        groups.get(modKey).push(id);
        if (subKey) groups.get(subKey).push(id);
      }
    }
    if (!files.size) { bar.remove(); return; }
    bar.hidden = false;
    updateToolbar();

    // Canvas may (re)render items later: only watch the module list, batched per frame.
    if (inject()) return;
    let queued = false;
    const obs = new MutationObserver(() => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; if (inject()) obs.disconnect(); });
    });
    obs.observe(list, { childList: true, subtree: true });
    setTimeout(() => obs.disconnect(), 60000);
  })();
}
