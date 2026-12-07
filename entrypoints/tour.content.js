import { CANVAS_MATCHES } from '@/utils/matches';
import { getSettings } from '@/utils/settings';
import { isDarkPage } from '@/utils/canvas';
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
  ['📄', 'tour_fPdf'], ['📊', 'tour_fGrades'], ['🎓', 'tour_fCards'], ['✅', 'tour_fTodo'],
  ['📦', 'tour_fBulk'], ['⌨️', 'tour_fKeys'], ['🌙', 'tour_fDark'],
];

const CSS = `
  #sct-tour-spot { position: fixed; z-index: 2147483000; pointer-events: none; border-radius: 8px;
    box-shadow: 0 0 0 9999px rgba(0,0,0,.55); outline: 3px solid var(--ic-brand-primary, #0374B5);
    transition: left .4s cubic-bezier(.4,0,.2,1), top .4s cubic-bezier(.4,0,.2,1), width .4s cubic-bezier(.4,0,.2,1), height .4s cubic-bezier(.4,0,.2,1);
    animation: sct-tour-dim .4s ease-out; }
  #sct-tour { position: fixed; z-index: 2147483001; box-sizing: border-box; width: 360px; max-width: calc(100vw - 24px);
    max-height: calc(100vh - 24px); overflow: auto; padding: 16px 18px;
    border-radius: 10px; font-size: 14px; line-height: 1.45; box-shadow: 0 8px 28px rgba(0,0,0,.35); }
  #sct-tour { animation: sct-tour-in .35s cubic-bezier(.2,.8,.2,1) both; }
  #sct-tour h2 { margin: 0 0 6px; font-size: 17px; font-weight: 700; }
  #sct-tour p { margin: 0; }
  #sct-tour ul { list-style: none; margin: 4px 0 0; padding: 0; }
  #sct-tour li { display: flex; gap: 10px; align-items: baseline; padding: 4px 0; animation: sct-tour-in .3s both; }
  #sct-tour li span { width: 20px; flex: none; text-align: center; }
  #sct-tour .sct-tour-end { margin-top: 10px; padding-top: 10px; border-top: 1px solid rgba(127,127,127,.3); }
  #sct-tour button { display: block; margin: 12px 0 0 auto; }
  @keyframes sct-tour-in { from { opacity: 0; transform: translateY(8px) scale(.98); } }
  @keyframes sct-tour-dim { from { box-shadow: 0 0 0 9999px rgba(0,0,0,0); } }
  @media (prefers-reduced-motion: reduce) { #sct-tour-spot, #sct-tour, #sct-tour * { animation: none !important; transition: none !important; } }
`;

function showWelcome(nav) {
  const dark = isDarkPage();
  const style = document.createElement('style');
  style.textContent = CSS;
  const spot = document.createElement('div');
  spot.id = 'sct-tour-spot';
  const box = document.createElement('div');
  box.id = 'sct-tour';
  box.setAttribute('role', 'dialog');
  box.style.cssText = dark ? 'background:#2b313a;color:#e6e8eb;border:1px solid rgba(255,255,255,.15);' : 'background:#fff;color:#2d3b45;border:1px solid #c7cdd1;';
  box.setAttribute('aria-labelledby', 'sct-tour-title');
  box.innerHTML = '<h2 id="sct-tour-title"></h2><p></p><ul></ul><p class="sct-tour-end"></p>' +
    '<button type="button" class="btn btn-primary"></button>';
  box.querySelector('h2').textContent = t('tour_menuTitle');
  box.querySelector('p').textContent = t('tour_menuText');
  box.querySelector('.sct-tour-end').textContent = t('tour_enjoy');
  const list = box.querySelector('ul');
  FEATURES.forEach(([icon, key], n) => {
    const li = document.createElement('li');
    const emoji = document.createElement('span');
    emoji.textContent = icon;
    emoji.setAttribute('aria-hidden', 'true');
    li.style.animationDelay = 80 + n * 60 + 'ms';
    li.append(emoji, t(key));
    list.appendChild(li);
  });
  const done = box.querySelector('button');
  done.textContent = t('tour_done');
  document.head.appendChild(style);
  document.body.append(spot, box);

  const end = () => {
    spot.remove(); box.remove(); style.remove();
    document.removeEventListener('keydown', onKey, true);
    removeEventListener('resize', place);
    nav.querySelector('a')?.focus();
  };
  const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); end(); } };

  function place() {
    const r = nav.getBoundingClientRect();
    const W = box.offsetWidth, H = box.offsetHeight, vw = innerWidth, vh = innerHeight, pad = 6;
    Object.assign(spot.style, { left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + 2 * pad + 'px', height: r.height + 2 * pad + 'px' });
    // Next to the item (right, else left), else below it; always inside the window.
    let left = r.right + 16 + W <= vw ? r.right + 16 : r.left - 16 - W >= 0 ? r.left - 16 - W : null;
    const top = left === null ? Math.min(r.bottom + 16, vh - H - 12) : r.top + r.height / 2 - H / 2;
    if (left === null) left = r.left + r.width / 2 - W / 2;
    box.style.left = Math.max(12, Math.min(left, vw - W - 12)) + 'px';
    box.style.top = Math.max(12, Math.min(top, vh - H - 12)) + 'px';
  }

  done.addEventListener('click', end);
  document.addEventListener('keydown', onKey, true);
  addEventListener('resize', place);
  const bounds = nav.getBoundingClientRect();
  if (bounds.bottom < 0 || bounds.top > innerHeight - 40) nav.scrollIntoView({ block: 'center' });
  place();
  done.focus({ preventScroll: true });
}
