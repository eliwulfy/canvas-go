import { t } from '@/utils/i18n';
import { CANVAS_MATCHES } from '@/utils/matches';
import { getSettings } from '@/utils/settings';
import { whenElement } from '@/utils/canvas';

// Dashboard only: compact course cards (smaller picture) and a personal note above the To Do list.
// Starts at document_start so the compact cards never show at full size first.
export default defineContentScript({
  matches: CANVAS_MATCHES,
  runAt: 'document_start',
  async main() {
    if (window.top !== window || location.pathname !== '/') return;
    const settings = await getSettings();
    if (settings.compactCards) {
      const style = document.createElement('style');
      style.textContent = '.ic-DashboardCard__header_hero, .ic-DashboardCard__header_image { height: 64px !important; }';
      (document.head || document.documentElement).appendChild(style);
    }
    if (settings.dashboardNote) whenElement('right-side').then((side) => side && addNote(side));
  },
});

const KEY = 'sct_dashboard_note';

async function addNote(side) {
  const note = document.createElement('textarea');
  note.id = 'sct-note';
  note.rows = 1;
  note.placeholder = t('note_placeholder');
  note.setAttribute('aria-label', t('feat_dashboardNote'));
  note.value = (await browser.storage.local.get(KEY))[KEY] || '';
  const grow = () => { note.style.height = 'auto'; note.style.height = note.scrollHeight + 2 + 'px'; };
  let timer;
  note.addEventListener('input', () => {
    grow();
    clearTimeout(timer);
    timer = setTimeout(() => browser.storage.local.set({ [KEY]: note.value }), 300);
  });
  const style = document.createElement('style');
  style.textContent = `#sct-note { display: block; box-sizing: border-box; width: 100%; min-height: 44px; margin: 0 0 16px; padding: 8px 10px;
    resize: none; overflow: hidden; border: 1px solid color-mix(in srgb, currentColor 25%, transparent); border-radius: 6px;
    background: transparent; color: inherit; font: inherit; font-size: 14px; }`;
  document.head.appendChild(style);

  // Above the To Do list: Canvas's own list (React) and ours both appear a little later.
  const todo = await new Promise((resolve) => {
    const find = () => document.getElementById('sct-todo') || side.querySelector('.Sidebar__TodoListContainer');
    if (find()) { resolve(find()); return; }
    const obs = new MutationObserver(() => { if (find()) { obs.disconnect(); resolve(find()); } });
    obs.observe(side, { childList: true, subtree: true });
    setTimeout(() => { obs.disconnect(); resolve(null); }, 5000);
  });
  if (todo) (document.getElementById('sct-todo') || todo).before(note);
  else side.prepend(note);
  grow();
}
