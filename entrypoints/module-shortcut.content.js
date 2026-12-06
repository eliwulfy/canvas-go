import { t } from '@/utils/i18n';
import { CANVAS_MATCHES } from '@/utils/matches';
import { getSettings } from '@/utils/settings';
import { whenElement, onMutations } from '@/utils/canvas';

// Shortcut buttons to a course's Modules:
//  - on every course card on the dashboard
//  - next to every course in the Courses menu of the global sidebar
// Starts at document_start: the buttons are added as soon as React adds the cards,
// before the browser paints them (no visible delay).
export default defineContentScript({
  matches: CANVAS_MATCHES,
  runAt: 'document_start',
  async main() {
    if (window.top !== window) return;
    const settings = await getSettings();
    if (!settings.moduleShortcut) return;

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
    (document.head || document.documentElement).appendChild(style);

    if (settings.moduleShortcutDashboard && location.pathname === '/') whenElement('content').then((root) => root && watchDashboard(root));
    if (settings.moduleShortcutTray) whenElement('nav-tray-portal', true).then((portal) => portal && watchTray(portal));
  },
});

const label = () => t('modules');
// viewBox tight around the lines: the icon then fills its box as well as the Canvas icons do.
const ICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="1.5 2 21 20" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="width:1em;height:1em">'
  + '<line x1="8" y1="4.5" x2="21" y2="4.5"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="19.5" x2="21" y2="19.5"/>'
  + '<line x1="3" y1="4.5" x2="3.01" y2="4.5"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="19.5" x2="3.01" y2="19.5"/></svg>';

// ─── Dashboard: button on every course card ───
function watchDashboard(root) {
  onMutations(root, () => {
    root.querySelectorAll('.ic-DashboardCard:not([data-sct-modules])').forEach((card) => {
      const bar = card.querySelector('.ic-DashboardCard__action-container');
      const courseUrl = card.querySelector('.ic-DashboardCard__link')?.getAttribute('href');
      if (!bar || !courseUrl) return;   // card not complete yet: retry on the next mutation
      card.dataset.sctModules = '1';
      if (!courseUrl.includes('/courses/')) return;
      const actions = [...bar.querySelectorAll('.ic-DashboardCard__action')];
      if (actions.some((a) => /\/modules\/?$/.test(a.getAttribute('href') || ''))) return;

      // Copy an existing action button from this card and only replace the icon: that way our
      // button inherits exactly the same size and alignment as the Canvas icons (even if Canvas changes them).
      const model = actions.find((a) => a.getAttribute('href') && a.querySelector('svg'));
      let btn;
      if (model) {
        btn = model.cloneNode(true);
        btn.className = 'ic-DashboardCard__action';
        btn.querySelectorAll('[class*="badge"], .unread_count').forEach((b) => b.remove());   // e.g. "3 new"
        const oldSvg = btn.querySelector('svg');
        const tmp = document.createElement('div');
        tmp.innerHTML = ICON;
        const svg = tmp.firstChild;
        svg.setAttribute('class', oldSvg.getAttribute('class') || '');
        svg.setAttribute('style', oldSvg.getAttribute('style') || 'width:1em;height:1em');
        oldSvg.replaceWith(svg);
        const sr = btn.querySelector('.screenreader-only');
        if (sr) sr.textContent = label();
        bar.appendChild(btn);
      } else {
        // Card without icons: reuse an empty slot or create a button ourselves.
        btn = actions.filter((a) => !a.getAttribute('href')).pop();
        if (!btn || btn.tagName !== 'A') {
          btn = document.createElement('a');
          btn.className = 'ic-DashboardCard__action';
          bar.appendChild(btn);
        }
        btn.innerHTML = '<div class="ic-DashboardCard__action-layout">' + ICON + '</div>';
      }
      btn.href = courseUrl.replace(/\/$/, '') + '/modules';
      btn.title = label();
      btn.setAttribute('aria-label', label());
      btn.classList.add('sct-module-btn');
    });
  });
}

// ─── Courses menu in the sidebar (React tray in #nav-tray-portal, only rendered when opened) ───
function watchTray(portal) {
  onMutations(portal, () => {
    const list = portal.querySelector('.courses-tray');
    if (!list) return;
    list.querySelectorAll('li:not([data-sct-modules])').forEach((li) => {
      li.dataset.sctModules = '1';
      const link = li.querySelector('a[href]');
      const m = link && link.getAttribute('href').match(/^(?:https?:\/\/[^/]+)?(\/courses\/\d+)\/?$/);
      if (!m) return;   // e.g. "All courses"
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
