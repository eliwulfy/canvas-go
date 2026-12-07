import { CANVAS_MATCHES } from '@/utils/matches';
import { isDarkPage } from '@/utils/canvas';
import { getSettings } from '@/utils/settings';
import { t } from '@/utils/i18n';
import { renderSettings, settingsCss } from '@/utils/settings-ui';

// Item at the bottom of the global Canvas sidebar (#menu) that opens the settings panel.
// The panel lives in a Shadow DOM: the CSS of Canvas and of the extension do not affect each other.
// The panel is only built on the first click.
// Starts at document_start so the item appears together with the sidebar (not only after loading).
export default defineContentScript({
  matches: CANVAS_MATCHES,
  runAt: 'document_start',
  async main() {
    if (window.top !== window) return;
    const settingsPromise = getSettings();
    const menu = await whenMenuParsed();
    const settings = await settingsPromise;
    styleReadSpeaker(settings.hideReadSpeaker);
    if (menu) addNavItem(menu);
  },
});

// Wait until #menu is fully parsed (the parser is already past the element), so our item
// really comes last. Returns null if there is no Canvas sidebar.
function whenMenuParsed() {
  const ready = () => {
    const menu = document.getElementById('menu');
    if (!menu || !menu.classList.contains('ic-app-header__menu-list')) return document.readyState !== 'loading' ? null : undefined;
    const parsedPast = menu.nextElementSibling || menu.parentElement.nextElementSibling || document.readyState !== 'loading';
    return parsedPast ? menu : undefined;
  };
  return new Promise((resolve) => {
    const first = ready();
    if (first !== undefined) { resolve(first); return; }
    const obs = new MutationObserver(() => {
      const r = ready();
      if (r !== undefined) { obs.disconnect(); resolve(r); }
    });
    obs.observe(document.documentElement, { childList: true, subtree: true });
    document.addEventListener('DOMContentLoaded', () => { obs.disconnect(); resolve(ready() || null); }, { once: true });
  });
}

// Floating ReadSpeaker button (some schools): hide it, or move it lower so it doesn't cover the
// sidebar items (and our menu item).
function styleReadSpeaker(hide) {
  const style = document.createElement('style');
  style.textContent = hide
    ? '.rsbtn_floating { display: none !important; }'
    : '.rsbtn_floating { top: auto !important; bottom: 72px !important; }';
  (document.head || document.documentElement).appendChild(style);
}

function addNavItem(menu) {
  const label = t('extShortName');
  const li = document.createElement('li');
  li.className = 'menu-item ic-app-header__menu-list-item';
  li.id = 'sct-settings-nav';
  li.innerHTML =
    '<a href="#" role="button" class="ic-app-header__menu-list-link" aria-haspopup="dialog" aria-expanded="false">' +
      '<div class="menu-item-icon-container" aria-hidden="true">' +
        '<svg class="ic-icon-svg menu-item__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
        '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/>' +
        '<line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/>' +
        '<line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/></svg>' +
      '</div><div class="menu-item__text"></div></a>';
  li.querySelector('.menu-item__text').textContent = label;
  const link = li.querySelector('a');
  menu.appendChild(li);

  let host = null;
  let open = false;

  function place() {
    const nav = document.querySelector('.ic-app-header') || document.getElementById('header');
    host.style.left = (nav ? nav.getBoundingClientRect().right : 84) + 'px';
  }

  async function build() {
    host = document.createElement('div');
    host.id = 'sct-settings-host';
    host.style.cssText = 'position:fixed;top:0;bottom:0;width:min(400px,calc(100vw - 90px));z-index:10000;display:none;' +
      'box-shadow:4px 0 24px rgba(0,0,0,0.25);';
    const shadow = host.attachShadow({ mode: 'open' });
    const accent = getComputedStyle(document.documentElement).getPropertyValue('--ic-brand-primary').trim();
    const style = document.createElement('style');
    style.textContent = settingsCss + `:host { all: initial; } .wrap { height: 100%; display: flex; } .sct-settings { height: 100%; }` +
      (accent ? `.sct-settings:not(.dark) { --accent: ${accent}; }` : '');
    const wrap = document.createElement('div');
    wrap.className = 'wrap';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-label', label);
    wrap.tabIndex = -1;
    wrap.style.outline = 'none';
    shadow.append(style, wrap);
    document.body.appendChild(host);
    // Same font as Canvas (the page's @font-face also works inside the Shadow DOM).
    await renderSettings(wrap, { dark: isDarkPage(), onClose: () => setOpen(false), font: getComputedStyle(document.body).fontFamily });
    // Follow a later switch of the OS theme (the dark-mode script toggles its class first).
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', syncTheme);
  }

  function syncTheme() {
    host?.shadowRoot.querySelector('.sct-settings')?.classList.toggle('dark', isDarkPage());
  }

  async function setOpen(value) {
    if (value && !host) await build();
    open = value;
    if (!host) return;
    if (open) { place(); syncTheme(); }
    host.style.display = open ? 'block' : 'none';
    link.setAttribute('aria-expanded', String(open));
    li.classList.toggle('ic-app-header__menu-list-item--active', open);
    // Focus inside the panel (for keyboard users), without a visible focus ring on a button.
    if (open) host.shadowRoot.querySelector('.wrap').focus();
  }

  link.addEventListener('click', (e) => { e.preventDefault(); setOpen(!open); });
  document.addEventListener('keydown', (e) => { if (open && e.key === 'Escape') { setOpen(false); link.focus(); } });
  // A click outside the panel (and outside the menu item) closes it.
  document.addEventListener('pointerdown', (e) => {
    if (open && !host.contains(e.target) && !li.contains(e.target)) setOpen(false);
  });
  window.addEventListener('resize', () => { if (open) place(); });
}
