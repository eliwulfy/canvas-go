import { t } from '@/utils/i18n';
import { CANVAS_MATCHES } from '@/utils/matches';
import { getSettings } from '@/utils/settings';
import { canvasGet, courseIdFromPath } from '@/utils/canvas';

// Modules page: a progress bar per module and a "Continue" button to the first unfinished item.
// An item is done when its Canvas completion requirement is met or, without a requirement, once
// it was opened (most courses have no requirements). Opened items are remembered per course.
export default defineContentScript({
  matches: CANVAS_MATCHES,
  runAt: 'document_idle',
  async main() {
    const courseId = courseIdFromPath();
    if (window.top !== window || !courseId) return;
    const settings = await getSettings();
    if (!settings.moduleProgress && !settings.moduleNext) return;

    const key = 'sct_visited_' + courseId;
    const remember = async (itemId) => {
      const visited = (await browser.storage.local.get(key))[key] || [];
      if (!visited.includes(itemId)) await browser.storage.local.set({ [key]: [...visited, itemId] });
    };
    // Module item pages: /courses/1/modules/items/2, or the item's own URL with ?module_item_id=2.
    const opened = location.pathname.match(/\/modules\/items\/(\d+)/)?.[1] || new URLSearchParams(location.search).get('module_item_id');
    if (opened) remember(opened);

    const list = document.getElementById('context_modules');
    if (!list) return;
    // Items that open elsewhere (external links in a new tab) never load a Canvas page: count the click.
    list.addEventListener('click', (e) => {
      const li = e.target.closest('a') && e.target.closest('li.context_module_item');
      const id = li && li.id.match(/^context_module_item_(\d+)$/)?.[1];
      if (id) remember(id);
    });

    const [modules, stored] = await Promise.all([
      canvasGet(`/api/v1/courses/${courseId}/modules?include[]=items&per_page=100`),
      browser.storage.local.get(key),
    ]);
    const visited = new Set(stored[key] || []);
    const done = (it) => (it.completion_requirement ? it.completion_requirement.completed === true : visited.has(String(it.id)));
    let next = null;
    for (const m of modules) {
      // Canvas leaves out `items` for very large modules.
      const items = (m.items || await canvasGet(m.items_url)).filter((it) => it.type !== 'SubHeader');
      if (!next && m.state !== 'locked') next = items.find((it) => !done(it) && it.html_url);
      if (settings.moduleProgress && items.length) addBar(m.id, items.filter(done).length, items.length);
    }
    if (settings.moduleNext && next) addNext(next);
  },
});

function addBar(moduleId, n, total) {
  const header = document.querySelector(`#context_module_${moduleId} .ig-header`);
  if (!header) return;
  const bar = document.createElement('span');
  bar.className = 'sct-mprog' + (n === total ? ' sct-mprog-done' : '');
  bar.title = t('mod_progress', [n, total]);
  bar.innerHTML = `<span class="sct-mprog-track"><span style="width:${Math.round((100 * n) / total)}%"></span></span>`;
  bar.insertAdjacentHTML('beforeend', `<span class="sct-mprog-n">${n}/${total}</span>`);
  (header.querySelector('.module_header_items') || header).before(bar);
  addStyle();
}

function addNext(item) {
  const a = document.createElement('a');
  a.className = 'btn btn-primary sct-mnext';
  a.href = item.html_url;
  a.title = item.title;
  a.textContent = t('mod_next', [item.title]);
  const buttons = document.querySelector('.header-bar-right__buttons');
  if (buttons) buttons.prepend(a);
  else document.getElementById('context_modules').before(a);
  addStyle();
}

let styled = false;
function addStyle() {
  if (styled) return;
  styled = true;
  const style = document.createElement('style');
  style.textContent = `
    .sct-mprog { display: inline-flex; align-items: center; gap: 6px; margin: 0 12px; font-size: 12px; white-space: nowrap; opacity: .85; }
    .sct-mprog-n { min-width: 5ch; font-variant-numeric: tabular-nums; }   /* "3/12" and "0/1": bars stay in one column */
    .sct-mprog-track { width: 80px; height: 6px; border-radius: 3px; overflow: hidden; background: color-mix(in srgb, currentColor 18%, transparent); }
    .sct-mprog-track > span { display: block; height: 100%; background: var(--ic-brand-primary, #0374b5); }
    .sct-mprog-done .sct-mprog-track > span { background: #0b874b; }
    .sct-mnext { max-width: 320px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; margin-right: 8px; vertical-align: middle; }
  `;
  document.head.appendChild(style);
}
