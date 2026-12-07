import { CANVAS_MATCHES } from '@/utils/matches';
import { getSettings } from '@/utils/settings';
import { followTheme } from '@/utils/canvas';
import { t } from '@/utils/i18n';

// First-install welcome, anchored to the Canvas Go menu item.
export default defineContentScript({
  matches: CANVAS_MATCHES,
  runAt: 'document_idle',
  async main() {
    if (window.top !== window) return;
    const { sct_tour } = await browser.storage.local.get('sct_tour');
    if (!sct_tour) return;
    await getSettings();   // sets the language
    await new Promise((resolve) => setTimeout(resolve, 800));   // let the menu and theme render
    const nav = document.getElementById('sct-settings-nav');
    if (!nav || !await browser.runtime.sendMessage({ type: 'sct-claim-tour' })) return;
    showWelcome(nav);
  },
});

const FEATURES = [
  ['tour_fPdf', '<path d="M13 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3M13 3v5h5m-5-5 5 5v2M8 9h1"/><circle cx="15" cy="15" r="3"/><path d="m17.2 17.2 3.8 3.8"/>'],
  ['tour_fGrades', '<path d="M4 4v15a1 1 0 0 0 1 1h15M8 15l4-4 3 2 5-6"/>'],
  ['tour_fCards', '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18m-12 0v11m3-5h6m-2-2 2 2-2 2"/>'],
  ['tour_fCode', '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2"/>'],
  ['tour_fBulk', '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M12 3v2m0 3v2m0 3v2"/><rect x="10" y="15" width="4" height="3" rx="1"/>'],
  ['tour_fDark', '<path d="M20.9 13.3A9 9 0 0 1 10.7 3.1a9 9 0 1 0 10.2 10.2Z"/>'],
];

const CSS = `
  #sct-tour-spot { position: fixed; z-index: 2147483000; pointer-events: none; border-radius: 8px;
    box-shadow: 0 0 0 9999px rgba(0,0,0,.55); outline: 3px solid var(--ic-brand-primary, #0374B5);
    transition: left .4s cubic-bezier(.4,0,.2,1), top .4s cubic-bezier(.4,0,.2,1), width .4s cubic-bezier(.4,0,.2,1), height .4s cubic-bezier(.4,0,.2,1);
    animation: sct-tour-dim .4s ease-out; }
  #sct-tour { position: fixed; z-index: 2147483001; box-sizing: border-box; width: 360px;
    display: flex; flex-direction: column; overflow: hidden;
    background: #fff; color: #2d3b45; border: 1px solid #c7cdd1; color-scheme: light;
    border-radius: 10px; font-size: 14px; line-height: 1.45; box-shadow: 0 8px 28px rgba(0,0,0,.35); }
  .sct-dark #sct-tour, .sct-theme-dark #sct-tour {
    background: #2b313a; color: #e6e8eb; border-color: rgba(255,255,255,.15); color-scheme: dark;
    --sct-tour-accent: #4fb3f0;
  }
  #sct-tour { animation: sct-tour-in .35s cubic-bezier(.2,.8,.2,1) both; }
  #sct-tour .sct-tour-content { min-height: 0; overflow: auto; overscroll-behavior: contain;
    padding: 16px 18px 10px; overflow-wrap: anywhere; }
  #sct-tour h2 { margin: 0 0 6px; font-size: 17px; font-weight: 700; }
  #sct-tour p { margin: 0; }
  #sct-tour ul { list-style: none; margin: 4px 0 0; padding: 0; }
  #sct-tour li { display: flex; gap: 10px; align-items: flex-start; padding: 4px 0; animation: sct-tour-in .3s both; }
  #sct-tour .sct-tour-icon { display: block; flex: none; width: 20px; height: 20px;
    color: var(--sct-tour-accent, #0374b5); }
  #sct-tour .sct-tour-end { margin-top: 6px; font-weight: 700; }
  #sct-tour .sct-tour-actions { flex: none; display: flex; justify-content: flex-end;
    padding: 8px 18px 12px; border-top: 1px solid rgba(127,127,127,.3); }
  @keyframes sct-tour-in { from { opacity: 0; transform: translateY(8px) scale(.98); } }
  @keyframes sct-tour-dim { from { box-shadow: 0 0 0 9999px rgba(0,0,0,0); } }
  @media (prefers-reduced-motion: reduce) { #sct-tour-spot, #sct-tour, #sct-tour * { animation: none !important; transition: none !important; } }
`;

function showWelcome(nav) {
  followTheme();
  const style = document.createElement('style');
  style.textContent = CSS;
  const spot = document.createElement('div');
  spot.id = 'sct-tour-spot';
  const box = document.createElement('div');
  box.id = 'sct-tour';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-labelledby', 'sct-tour-title');
  box.innerHTML = '<div class="sct-tour-content" tabindex="0"><h2 id="sct-tour-title"></h2><p></p>' +
    '<ul></ul><p class="sct-tour-end"></p></div><div class="sct-tour-actions">' +
    '<button type="button" class="btn btn-primary"></button></div>';
  box.querySelector('h2').textContent = t('tour_menuTitle');
  const [before, after] = t('tour_menuText').split('$1');
  const menuName = Object.assign(document.createElement('strong'), { textContent: t('extShortName') });
  box.querySelector('p').append(before, menuName, after);
  box.querySelector('.sct-tour-end').textContent = t('tour_more');
  const list = box.querySelector('ul');
  FEATURES.forEach(([key, icon], n) => {
    const li = document.createElement('li');
    li.style.animationDelay = 80 + n * 60 + 'ms';
    li.innerHTML = `<svg class="sct-tour-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
      stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icon}</svg>`;
    li.append(t(key));
    list.appendChild(li);
  });
  const done = box.querySelector('button');
  done.textContent = t('tour_done');
  document.head.appendChild(style);
  document.body.append(spot, box);

  const viewport = window.visualViewport;
  const end = () => {
    spot.remove(); box.remove(); style.remove();
    document.removeEventListener('keydown', onKey, true);
    removeEventListener('resize', place);
    viewport?.removeEventListener('resize', place);
    viewport?.removeEventListener('scroll', place);
    nav.querySelector('a')?.focus();
  };
  const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); end(); } };

  function place() {
    const r = nav.getBoundingClientRect();
    const vw = viewport?.width ?? document.documentElement.clientWidth;
    const vh = viewport?.height ?? document.documentElement.clientHeight;
    const x = viewport?.offsetLeft ?? 0, y = viewport?.offsetTop ?? 0;
    const margin = Math.min(12, vw / 4, vh / 4), pad = 6;
    box.style.maxWidth = `${vw - 2 * margin}px`;
    box.style.maxHeight = `${vh - 2 * margin}px`;
    const W = box.offsetWidth, H = box.offsetHeight;
    Object.assign(spot.style, { left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + 2 * pad + 'px', height: r.height + 2 * pad + 'px' });
    // Next to the item (right, else left), else below it; always inside the window.
    let left = r.right + 16 + W <= x + vw ? r.right + 16 : r.left - 16 - W >= x ? r.left - 16 - W : null;
    const top = left === null ? r.bottom + 16 : r.top + r.height / 2 - H / 2;
    if (left === null) left = r.left + r.width / 2 - W / 2;
    box.style.left = Math.max(x + margin, Math.min(left, x + vw - W - margin)) + 'px';
    box.style.top = Math.max(y + margin, Math.min(top, y + vh - H - margin)) + 'px';
  }

  done.addEventListener('click', end);
  document.addEventListener('keydown', onKey, true);
  addEventListener('resize', place);
  viewport?.addEventListener('resize', place);
  viewport?.addEventListener('scroll', place);
  const bounds = nav.getBoundingClientRect();
  if (bounds.bottom < 0 || bounds.top > innerHeight - 40) nav.scrollIntoView({ block: 'center' });
  place();
  box.querySelector('.sct-tour-content').focus({ preventScroll: true });
}
