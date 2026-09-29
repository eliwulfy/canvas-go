import { t } from '@/utils/i18n';
import { CANVAS_MATCHES } from '@/utils/matches';
import { getSettings } from '@/utils/settings';
import { whenElement, onMutations } from '@/utils/canvas';

// Snelknoppen naar de Modules van een cursus:
//  - op elke cursuskaart van het dashboard
//  - naast elke cursus in het Courses-menu van de globale zijbalk
// Start al bij document_start: de knoppen komen erbij zodra React de kaarten toevoegt,
// nog voor de browser ze tekent (geen zichtbare vertraging).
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

    if (settings.moduleShortcutDashboard) whenElement('dashboard').then((root) => root && watchDashboard(root));
    if (settings.moduleShortcutTray) whenElement('nav-tray-portal', true).then((portal) => portal && watchTray(portal));
  },
});

const label = () => t('modules');
// viewBox strak rond de lijnen: dan vult het icoon zijn vak even goed als de Canvas-iconen.
const ICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="1.5 2 21 20" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="width:1em;height:1em">'
  + '<line x1="8" y1="4.5" x2="21" y2="4.5"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="19.5" x2="21" y2="19.5"/>'
  + '<line x1="3" y1="4.5" x2="3.01" y2="4.5"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="19.5" x2="3.01" y2="19.5"/></svg>';

// ─── Dashboard: knop op elke cursuskaart ───
function watchDashboard(root) {
  onMutations(root, () => {
    root.querySelectorAll('.ic-DashboardCard:not([data-sct-modules])').forEach((card) => {
      const bar = card.querySelector('.ic-DashboardCard__action-container');
      const courseUrl = card.querySelector('.ic-DashboardCard__link')?.getAttribute('href');
      if (!bar || !courseUrl) return;   // kaart nog niet volledig: bij de volgende mutatie opnieuw
      card.dataset.sctModules = '1';
      if (!courseUrl.includes('/courses/')) return;
      const actions = [...bar.querySelectorAll('.ic-DashboardCard__action')];
      if (actions.some((a) => /\/modules\/?$/.test(a.getAttribute('href') || ''))) return;

      // Een bestaande actieknop van deze kaart kopiëren en enkel het icoon vervangen: zo erft onze
      // knop exact dezelfde grootte en uitlijning als de Canvas-icoontjes (ook als Canvas die wijzigt).
      const model = actions.find((a) => a.getAttribute('href') && a.querySelector('svg'));
      let btn;
      if (model) {
        btn = model.cloneNode(true);
        btn.className = 'ic-DashboardCard__action';
        btn.querySelectorAll('[class*="badge"], .unread_count').forEach((b) => b.remove());   // bv. "3 nieuw"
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
        // Kaart zonder icoontjes: een leeg vakje hergebruiken of zelf een knop maken.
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

// ─── Courses-menu in de zijbalk (React-tray in #nav-tray-portal, pas gerenderd bij openen) ───
function watchTray(portal) {
  onMutations(portal, () => {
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
