import { CANVAS_MATCHES } from '@/utils/matches';
import { getSettings } from '@/utils/settings';
import { isDarkPage } from '@/utils/canvas';
import { t } from '@/utils/i18n';

// Short tour on the first Canvas page after installing (background.js sets sct_tour on install).
// Steps point at Canvas Go's own items; a step whose item is not on this page is left out.
export default defineContentScript({
  matches: CANVAS_MATCHES,
  runAt: 'document_idle',
  async main() {
    if (window.top !== window) return;
    const { sct_tour } = await browser.storage.local.get('sct_tour');
    if (!sct_tour) return;
    await getSettings();   // sets the language
    // Let the menu item render, and on the dashboard wait (max 5 s) for the course cards.
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    await sleep(800);
    for (let k = 0; k < 25 && location.pathname === '/' && !document.querySelector('.ic-DashboardCard'); k++) await sleep(200);
    start();
  },
});

const STEPS = [
  { target: '#sct-settings-nav', title: 'tour_menuTitle', text: 'tour_menuText' },
  { target: '.ic-DashboardCard', title: 'tour_cardTitle', text: 'tour_cardText' },
  { title: 'tour_moreTitle', text: 'tour_moreText' },
];

function start() {
  const steps = STEPS.filter((s) => !s.target || document.querySelector(s.target));
  const dark = isDarkPage();
  const spot = document.createElement('div');
  spot.id = 'sct-tour-spot';
  spot.style.cssText = 'position:fixed;z-index:2147483000;pointer-events:none;border-radius:8px;' +
    'box-shadow:0 0 0 9999px rgba(0,0,0,.55);transition:all .2s;' +
    'outline:3px solid var(--ic-brand-primary,#0374B5);'   // the dimming alone hardly shows on a dark page;
  const box = document.createElement('div');
  box.id = 'sct-tour';
  box.setAttribute('role', 'dialog');
  box.style.cssText = 'position:fixed;z-index:2147483001;width:320px;max-width:calc(100vw - 24px);padding:16px 18px;' +
    'border-radius:10px;font-size:14px;line-height:1.45;box-shadow:0 8px 28px rgba(0,0,0,.35);' +
    (dark ? 'background:#2b313a;color:#e6e8eb;border:1px solid rgba(255,255,255,.15);' : 'background:#fff;color:#2d3b45;border:1px solid #c7cdd1;');
  box.innerHTML = '<h2 style="margin:0 0 6px;font-size:17px;font-weight:700"></h2><p style="margin:0;white-space:pre-line"></p>' +
    '<div style="display:flex;align-items:center;gap:8px;margin-top:14px"><small style="opacity:.7"></small>' +
    '<button type="button" class="btn" data-a="skip" style="margin-left:auto"></button>' +
    '<button type="button" class="btn btn-primary" data-a="next"></button></div>';
  box.querySelector('[data-a="skip"]').textContent = t('tour_skip');
  document.body.append(spot, box);

  let i = 0;
  const end = () => {
    spot.remove(); box.remove();
    document.removeEventListener('keydown', onKey, true);
    removeEventListener('resize', show);
    browser.storage.local.remove('sct_tour');
  };
  const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); end(); } };

  function show() {
    const s = steps[i];
    box.querySelector('h2').textContent = t(s.title);
    box.querySelector('p').textContent = t(s.text);
    box.querySelector('small').textContent = steps.length > 1 ? `${i + 1}/${steps.length}` : '';
    box.querySelector('[data-a="skip"]').style.display = i === steps.length - 1 ? 'none' : '';   // Canvas's .btn beats [hidden]
    box.querySelector('[data-a="next"]').textContent = t(i === steps.length - 1 ? 'tour_done' : 'tour_next');
    box.setAttribute('aria-label', t(s.title));
    const el = s.target && document.querySelector(s.target);
    if (el) { const b = el.getBoundingClientRect(); if (b.bottom < 0 || b.top > innerHeight - 40) el.scrollIntoView({ block: 'center' }); }
    const r = el && el.getBoundingClientRect();
    const W = box.offsetWidth, H = box.offsetHeight, vw = innerWidth, vh = innerHeight;
    if (!r) {   // no item to point at: centred, page dimmed
      Object.assign(spot.style, { left: vw / 2 + 'px', top: vh / 2 + 'px', width: '0', height: '0' });
      Object.assign(box.style, { left: (vw - W) / 2 + 'px', top: (vh - H) / 2 + 'px' });
      return;
    }
    const pad = 6;
    Object.assign(spot.style, { left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + 2 * pad + 'px', height: r.height + 2 * pad + 'px' });
    // Next to the item (right, else left), else below it; always inside the window.
    let left = r.right + 16 + W <= vw ? r.right + 16 : r.left - 16 - W >= 0 ? r.left - 16 - W : null;
    let top = left === null ? Math.min(r.bottom + 16, vh - H - 12) : r.top + r.height / 2 - H / 2;
    if (left === null) left = r.left + r.width / 2 - W / 2;
    box.style.left = Math.max(12, Math.min(left, vw - W - 12)) + 'px';
    box.style.top = Math.max(12, Math.min(top, vh - H - 12)) + 'px';
  }

  box.addEventListener('click', (e) => {
    const a = e.target.closest('button')?.dataset.a;
    if (a === 'skip' || (a === 'next' && i === steps.length - 1)) end();
    else if (a === 'next') { i++; show(); box.querySelector('[data-a="next"]').focus(); }
  });
  document.addEventListener('keydown', onKey, true);
  addEventListener('resize', show);
  show();
  box.querySelector('[data-a="next"]').focus();
}
