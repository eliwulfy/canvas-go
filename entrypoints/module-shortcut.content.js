import { t } from '@/utils/i18n';
import { CANVAS_MATCHES } from '@/utils/matches';
import { getSettings } from '@/utils/settings';

// Snelknoppen naar de Modules van een cursus:
//  - op elke cursuskaart van het dashboard
//  - naast elke cursus in het Courses-menu van de globale zijbalk
export default defineContentScript({
  matches: CANVAS_MATCHES,
  runAt: 'document_idle',
  async main() {
    const settings = await getSettings();
    if (!settings.moduleShortcut) return;
    const onDashboard = location.pathname === '/' || !!document.getElementById('dashboard');
    const dashboard = settings.moduleShortcutDashboard && onDashboard;
    const tray = settings.moduleShortcutTray && document.getElementById('nav-tray-portal');
    if (!dashboard && !tray) return;

    const style = document.createElement('style');
    style.textContent = `
      .sct-module-btn { margin-left: auto; }
      .sct-module-btn:hover, .sct-module-btn:focus { color: var(--ic-brand-primary, #0374B5); }
      .sct-tray-item { position: relative; padding-right: 40px !important; }
      .sct-tray-modules {
        position: absolute; top: 2px; right: 0; display: inline-flex; align-items: center; justify-content: center;
        width: 32px; height: 32px; border-radius: 6px; color: var(--ic-brand-primary, #0374B5);
      }
      .sct-tray-modules:hover, .sct-tray-modules:focus { background: color-mix(in srgb, currentColor 12%, transparent); }
      .sct-tray-modules svg { width: 18px; height: 18px; }
    `;
    document.head.appendChild(style);

    if (dashboard) watchDashboard();
    if (tray) watchTray(tray);
  },
});

const label = () => t('modules');
const ICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="width:1em;height:1em">'
  + '<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/>'
  + '<line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>';

// Roept `fn` op bij wijzigingen onder `root`, hoogstens 1x per frame.
function observe(root, fn) {
  let queued = false;
  new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; fn(); });
  }).observe(root, { childList: true, subtree: true });
  fn();
}

// ─── Dashboard: knop op elke cursuskaart ───
function watchDashboard() {
  const root = document.getElementById('dashboard') || document.body;
  observe(root, () => {
    root.querySelectorAll('.ic-DashboardCard:not([data-sct-modules])').forEach((card) => {
      card.dataset.sctModules = '1';
      const bar = card.querySelector('.ic-DashboardCard__action-container');
      const courseUrl = card.querySelector('.ic-DashboardCard__link')?.getAttribute('href');
      if (!bar || !courseUrl || !courseUrl.includes('/courses/')) return;
      const actions = [...bar.querySelectorAll('.ic-DashboardCard__action')];
      if (actions.some((a) => /\/modules\/?$/.test(a.getAttribute('href') || ''))) return;

      // Een leeg vakje hergebruiken als dat er is (sommige scholen tonen lege plaatsen), anders er een bijmaken.
      let btn = actions.filter((a) => !a.getAttribute('href')).pop();
      if (!btn || btn.tagName !== 'A') {
        btn = document.createElement('a');
        btn.className = 'ic-DashboardCard__action';
        bar.appendChild(btn);
      }
      btn.href = courseUrl.replace(/\/$/, '') + '/modules';
      btn.title = label();
      btn.setAttribute('aria-label', label());
      btn.classList.add('sct-module-btn');
      btn.innerHTML = '<div class="ic-DashboardCard__action-layout">' + ICON + '</div>';
    });
  });
}

// ─── Courses-menu in de zijbalk (React-tray in #nav-tray-portal, pas gerenderd bij openen) ───
function watchTray(portal) {
  observe(portal, () => {
    const list = portal.querySelector('.courses-tray');
    if (!list) return;
    list.querySelectorAll('li:not([data-sct-modules])').forEach((li) => {
      li.dataset.sctModules = '1';
      const link = li.querySelector('a[href]');
      const m = link && link.getAttribute('href').match(/^(?:https?:\/\/[^/]+)?(\/courses\/\d+)\/?$/);
      if (!m) return;   // bv. "Alle cursussen"
      const a = document.createElement('a');
      a.className = 'sct-tray-modules';
      a.href = m[1] + '/modules';
      a.title = label() + ' – ' + link.textContent.trim();
      a.setAttribute('aria-label', a.title);
      a.innerHTML = ICON;
      li.classList.add('sct-tray-item');
      li.appendChild(a);
    });
  });
}
