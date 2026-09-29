import { CANVAS_MATCHES } from '@/utils/matches';
import { getSettings } from '@/utils/settings';

// Modules-knop op elke cursuskaart van het dashboard.
// Enkel actief op het dashboard (#DashboardCard_Container of pad "/"); daarbuiten doet het niets.
export default defineContentScript({
  matches: CANVAS_MATCHES,
  runAt: 'document_idle',
  async main() {
    if (location.pathname !== '/' && !document.getElementById('dashboard')) return;
    const settings = await getSettings();
    if (!settings.moduleShortcut) return;

    const label = browser.i18n.getMessage('modules');
    const icon = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="width:1em;height:1em">'
      + '<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/>'
      + '<line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>';

    const style = document.createElement('style');
    style.textContent = `
      .sct-module-btn { margin-left: auto; }
      .sct-module-btn:hover, .sct-module-btn:focus { color: var(--ic-brand-primary, #0374B5); }
    `;
    document.head.appendChild(style);

    function addButtons() {
      document.querySelectorAll('.ic-DashboardCard:not([data-sct-modules])').forEach((card) => {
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
        btn.title = label;
        btn.setAttribute('aria-label', label);
        btn.classList.add('sct-module-btn');
        btn.innerHTML = '<div class="ic-DashboardCard__action-layout">' + icon + '</div>';
      });
    }

    // De kaarten worden door React gerenderd (ook opnieuw bij wisselen kaart-/lijstweergave).
    // Enkel het dashboard observeren, en per batch mutaties 1 goedkope querySelector.
    let queued = false;
    const root = document.getElementById('dashboard') || document.body;
    new MutationObserver(() => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        if (root.querySelector('.ic-DashboardCard:not([data-sct-modules])')) addButtons();
      });
    }).observe(root, { childList: true, subtree: true });
    addButtons();
  },
});
