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

const nav = () => document.getElementById('sct-settings-nav');
// A card with our Modules button, preferably one with a real grade on it.
const card = () => {
  const cards = [...document.querySelectorAll('.ic-DashboardCard')];
  const graded = (c) => /\d/.test(c.querySelector('.sct-card-grade')?.textContent || '');
  return cards.find((c) => graded(c) && c.querySelector('.sct-module-btn')) || cards.find((c) => c.querySelector('.sct-module-btn')) || cards[0];
};
const FEATURES = [['📄', 'tour_fPdf'], ['📊', 'tour_fGrades'], ['✅', 'tour_fTodo'], ['📦', 'tour_fBulk'], ['⌨️', 'tour_fKeys'], ['🌙', 'tour_fDark']];

const STEPS = [
  { target: nav, title: 'tour_menuTitle', text: 'tour_menuText' },
  { target: card, title: 'tour_cardTitle', text: 'tour_cardText', card: true },
  { target: nav, title: 'tour_moreTitle', list: true },
];

const CSS = `
  #sct-tour-spot { position: fixed; z-index: 2147483000; pointer-events: none; border-radius: 8px;
    box-shadow: 0 0 0 9999px rgba(0,0,0,.55); outline: 3px solid var(--ic-brand-primary, #0374B5);
    transition: left .4s cubic-bezier(.4,0,.2,1), top .4s cubic-bezier(.4,0,.2,1), width .4s cubic-bezier(.4,0,.2,1), height .4s cubic-bezier(.4,0,.2,1);
    animation: sct-tour-dim .4s ease-out; }
  #sct-tour { position: fixed; z-index: 2147483001; width: 340px; max-width: calc(100vw - 24px); padding: 16px 18px;
    border-radius: 10px; font-size: 14px; line-height: 1.45; box-shadow: 0 8px 28px rgba(0,0,0,.35); }
  #sct-tour.sct-in { animation: sct-tour-in .35s cubic-bezier(.2,.8,.2,1) both; }
  #sct-tour h2 { margin: 0 0 6px; font-size: 17px; font-weight: 700; }
  #sct-tour p { margin: 0; white-space: pre-line; }
  #sct-tour ul { list-style: none; margin: 4px 0 0; padding: 0; }
  #sct-tour li { display: flex; gap: 10px; align-items: baseline; padding: 4px 0; animation: sct-tour-in .3s both; }
  #sct-tour li span { width: 20px; flex: none; text-align: center; }
  #sct-tour .sct-tour-end { margin-top: 10px; padding-top: 10px; border-top: 1px solid rgba(127,127,127,.3); }
  #sct-tour .sct-tour-end b { display: inline-block; margin-top: 6px; animation: sct-tour-wave 1.2s .8s ease-in-out 2; }
  .sct-tour-card .sct-card-grade { opacity: 1 !important; animation: sct-tour-pop .5s .3s cubic-bezier(.3,1.6,.5,1) both; }
  .sct-tour-pulse { border-radius: 6px; animation: sct-tour-pulse 1.4s ease-out infinite; }
  @keyframes sct-tour-in { from { opacity: 0; transform: translateY(8px) scale(.98); } }
  @keyframes sct-tour-dim { from { box-shadow: 0 0 0 9999px rgba(0,0,0,0); } }
  @keyframes sct-tour-pop { from { transform: scale(.4); opacity: 0; } }
  @keyframes sct-tour-pulse { 0% { box-shadow: 0 0 0 0 var(--ic-brand-primary, #0374B5); } 100% { box-shadow: 0 0 0 12px transparent; } }
  @keyframes sct-tour-wave { 25% { transform: rotate(-8deg); } 75% { transform: rotate(8deg); } }
  @media (prefers-reduced-motion: reduce) { #sct-tour-spot, #sct-tour, #sct-tour *, .sct-tour-card .sct-card-grade, .sct-tour-pulse { animation: none !important; transition: none !important; } }
`;

function start() {
  const steps = STEPS.filter((s) => s.target());
  if (!steps.length) return;
  const dark = isDarkPage();
  const style = document.createElement('style');
  style.textContent = CSS;
  const spot = document.createElement('div');
  spot.id = 'sct-tour-spot';
  const box = document.createElement('div');
  box.id = 'sct-tour';
  box.setAttribute('role', 'dialog');
  box.style.cssText = dark ? 'background:#2b313a;color:#e6e8eb;border:1px solid rgba(255,255,255,.15);' : 'background:#fff;color:#2d3b45;border:1px solid #c7cdd1;';
  box.innerHTML = '<h2></h2><div class="sct-tour-body"></div>' +
    '<div style="display:flex;align-items:center;gap:8px;margin-top:14px"><small style="opacity:.7;margin-right:auto"></small>' +
    '<button type="button" class="btn" data-a="skip"></button>' +
    '<button type="button" class="btn btn-primary" data-a="next"></button></div>';
  box.querySelector('[data-a="skip"]').textContent = t('tour_skip');
  document.head.appendChild(style);
  document.body.append(spot, box);

  let i = 0, marked = [];
  const unmark = () => { marked.forEach(([el, cls]) => el.classList.remove(cls)); marked = []; };
  const mark = (el, cls) => { if (el) { el.classList.add(cls); marked.push([el, cls]); } };
  const end = () => {
    unmark(); spot.remove(); box.remove(); style.remove();
    document.removeEventListener('keydown', onKey, true);
    removeEventListener('resize', place);
    browser.storage.local.remove('sct_tour');
  };
  const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); end(); } };

  function fill(s) {
    const body = box.querySelector('.sct-tour-body');
    body.textContent = '';
    if (s.list) {
      const ul = document.createElement('ul');
      FEATURES.forEach(([icon, key], n) => {
        const li = document.createElement('li');
        li.style.animationDelay = 80 + n * 60 + 'ms';
        li.append(Object.assign(document.createElement('span'), { textContent: icon }), t(key));
        ul.appendChild(li);
      });
      const endText = Object.assign(document.createElement('p'), { className: 'sct-tour-end', textContent: t('tour_tweak') + '\n' });
      endText.appendChild(Object.assign(document.createElement('b'), { textContent: t('tour_enjoy') }));
      body.append(ul, endText);
    } else {
      body.appendChild(Object.assign(document.createElement('p'), { textContent: t(s.text) }));
    }
  }

  function show() {
    const s = steps[i];
    unmark();
    box.querySelector('h2').textContent = t(s.title);
    fill(s);
    box.querySelector('small').textContent = `${i + 1}/${steps.length}`;
    box.querySelector('[data-a="skip"]').style.display = i === steps.length - 1 ? 'none' : '';   // Canvas's .btn beats [hidden]
    box.querySelector('[data-a="next"]').textContent = t(i === steps.length - 1 ? 'tour_done' : 'tour_next');
    box.setAttribute('aria-label', t(s.title));
    const el = s.target();
    if (s.card) { mark(el, 'sct-tour-card'); mark(el.querySelector('.sct-module-btn'), 'sct-tour-pulse'); }
    const b = el.getBoundingClientRect();
    if (b.bottom < 0 || b.top > innerHeight - 40) el.scrollIntoView({ block: 'center' });
    box.classList.remove('sct-in');
    void box.offsetWidth;   // restart the entrance animation
    box.classList.add('sct-in');
    place();
  }

  function place() {
    const r = steps[i].target().getBoundingClientRect();
    const W = box.offsetWidth, H = box.offsetHeight, vw = innerWidth, vh = innerHeight, pad = 6;
    Object.assign(spot.style, { left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + 2 * pad + 'px', height: r.height + 2 * pad + 'px' });
    // Next to the item (right, else left), else below it; always inside the window.
    let left = r.right + 16 + W <= vw ? r.right + 16 : r.left - 16 - W >= 0 ? r.left - 16 - W : null;
    const top = left === null ? Math.min(r.bottom + 16, vh - H - 12) : r.top + r.height / 2 - H / 2;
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
  addEventListener('resize', place);
  show();
  box.querySelector('[data-a="next"]').focus();
}
