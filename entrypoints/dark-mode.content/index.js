import css from './style.css?raw';
import { CANVAS_MATCHES } from '@/utils/matches';
import { getSettings } from '@/utils/settings';
import { lum, toHsl, hsl } from '@/utils/color';

// Dark mode for Canvas (like Better Canvas's): a stylesheet for the Canvas components +
// a small adjustment of fixed colors in teachers' page content.
// Starts at document_start and reads the last choice synchronously from localStorage, so the page
// opens dark right away (no white flash); the real setting is checked afterwards.
// Canvas Go's own components: they already have their own dark theme. (Not [class^="sct-"]: <html> also has sct- classes.)
const OWN = '[id^="sct-"], .sct-code-wrap, .sct-bd-actions, .sct-card-grade, .sct-tray-modules';
const CACHE_KEY = 'sct_dark_mode';   // 'on' | 'system' | 'off' (localStorage of the Canvas site)

export default defineContentScript({
  matches: CANVAS_MATCHES,
  runAt: 'document_start',
  async main() {
    if (window.top !== window) return;
    const systemDark = matchMedia('(prefers-color-scheme: dark)');
    const style = document.createElement('style');
    style.id = 'sct-dark-style';
    style.textContent = css;
    (document.head || document.documentElement).appendChild(style);

    let mode = 'off';
    try { mode = localStorage.getItem(CACHE_KEY) || 'off'; } catch (e) {}
    const apply = () => document.documentElement.classList.toggle('sct-dark', mode === 'on' || (mode === 'system' && systemDark.matches));
    apply();

    const settings = await getSettings();
    mode = settings.darkMode ? (settings.darkModeFollowSystem ? 'system' : 'on') : 'off';
    try { localStorage.setItem(CACHE_KEY, mode); } catch (e) {}
    apply();
    if (mode === 'off') { style.remove(); return; }
    systemDark.addEventListener('change', apply);

    // Fixed colors in the content (set by teachers) and the safety net, only after parsing.
    const start = () => {
      try {
        fixUserColors(document.getElementById('content') || document.body);
        safetyNet(document.body);
      } catch (e) {
        console.error('[Canvas Go] dark mode:', e);
        if (import.meta.env.MODE === 'development') document.documentElement.dataset.sctError = String(e && e.stack || e);
      }
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
    else start();
  },
});

// ─── Safety net for components the stylesheet misses ───
// Newer Canvas components (InstUI/React) have generated class names with fixed colors.
// After loading (and afterwards only for new parts) we look for elements with a (nearly) white
// background or dark text, and make them dark. Costs a few ms once; little per new part.
const SKIP = 'img, svg, canvas, video, iframe, picture, #header, .ic-app-header, .ic-DashboardCard__header_hero, ' +
  '.user_content, .show-content, .mce-content-body, [contenteditable="true"], ' + OWN;

function safetyNet(root) {
  const bright = (rgb) => rgb && rgb[3] > 0.5 && lum(rgb) > 0.86;
  const darkText = (rgb) => rgb && lum(rgb) < 0.4;
  const rgba = (s) => { const m = s.match(/[\d.]+/g); return m ? [+m[0], +m[1], +m[2], m[3] === undefined ? 1 : +m[3]] : null; };
  const hasText = (el) => { for (const n of el.childNodes) if (n.nodeType === 3 && n.nodeValue.trim()) return true; return false; };

  function check(el) {
    const cs = getComputedStyle(el);
    // Mark only; style.css colours marked elements under .sct-dark, so light mode stays untouched.
    if (bright(rgba(cs.backgroundColor))) el.setAttribute('data-sct-bg', '');
    if (hasText(el) && darkText(rgba(cs.color))) el.setAttribute('data-sct-fg', '');
  }
  // TreeWalker skips whole SKIP subtrees: ~2.5x faster than closest() on every element (Firefox, 3.6k elements).
  const skipSubtree = { acceptNode: (el) => (el.matches(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) };
  const scan = (node) => {
    if (node.nodeType !== 1 || node.closest(SKIP)) return;
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_ELEMENT, skipSubtree);
    for (let el = node; el; el = walker.nextNode()) check(el);
  };
  scan(root);
  // React components that appear later (trays, menus, dialogs)
  let pending = [];
  let queued = false;
  new MutationObserver((records) => {
    for (const r of records) for (const n of r.addedNodes) if (n.nodeType === 1) pending.push(n);
    if (queued || !pending.length) return;
    queued = true;
    // requestAnimationFrame: by then the styles of new React components are certainly in the page.
    requestAnimationFrame(() => {
      queued = false;
      const list = pending;
      pending = [];
      for (const n of list) {
        if (!n.isConnected) continue;
        scan(n);
        if (n.matches(EDITOR)) darkEditor(n);
        else n.querySelectorAll(EDITOR).forEach(darkEditor);
      }
    });
  }).observe(root, { childList: true, subtree: true });
}

// The Rich Content Editor's text area is a same-origin iframe our stylesheet doesn't reach.
// shortcut: colours set inline in existing content stay as they are, and switching the system theme
// while the editor is open needs a reload; upgrade if people edit coloured teacher content.
const EDITOR = 'iframe.tox-edit-area__iframe';
const EDITOR_CSS = 'html, body { background: #1e2125 !important; color: #e6e8eb !important; } a { color: #6cc4f0 !important; }';
function darkEditor(frame) {
  const add = () => {
    const d = frame.contentDocument;
    if (!d || !d.head || d.getElementById('sct-dark-rce') || !document.documentElement.classList.contains('sct-dark')) return;
    const style = d.createElement('style');
    style.id = 'sct-dark-rce';
    style.textContent = EDITOR_CSS;
    d.head.appendChild(style);
  };
  add();
  frame.addEventListener('load', add);
}

// ─── Fixed colors in page content ───
// Teachers often set black text or light frames (style="color:#000", "background:#eef"...).
// On a dark background that becomes unreadable. We only adjust those elements: dark text
// becomes light, light backgrounds become dark; the hue is preserved.
// The dark colour goes in a CSS variable + marker attribute, applied by style.css only under .sct-dark,
// so the teacher's own colour returns when the system switches back to light.
function fixUserColors(root) {
  if (!root) return;
  const ctx = document.createElement('canvas').getContext('2d');

  function parse(value) {
    ctx.fillStyle = '#010203';
    ctx.fillStyle = value;
    const v = ctx.fillStyle;
    if (v === '#010203' && !/^#010203$/i.test(value)) return null;   // invalid color
    if (v[0] === '#') return [parseInt(v.slice(1, 3), 16), parseInt(v.slice(3, 5), 16), parseInt(v.slice(5, 7), 16), 1];
    const m = v.match(/[\d.]+/g);
    return m ? [+m[0], +m[1], +m[2], m[3] === undefined ? 1 : +m[3]] : null;
  }
  function fix(el) {
    if (el.closest(OWN)) return;   // not our own components
    const color = el.style.color || el.getAttribute('color');
    if (color) {
      const c = parse(color);
      if (c && lum(c) < 0.5) {
        const [h, s, l] = toHsl(c);
        el.style.setProperty('--sct-fc', s < 0.15 ? 'var(--sct-d-text)' : hsl(h, Math.min(s, 0.85), Math.max(0.7, 1 - l)));
        el.setAttribute('data-sct-fc', '');
      }
    }
    const bg = el.style.backgroundColor || el.getAttribute('bgcolor');
    if (bg) {
      const c = parse(bg);
      if (c && c[3] > 0.05 && lum(c) > 0.55) {
        const [h, s] = toHsl(c);
        el.style.setProperty('--sct-fb', s < 0.1 ? 'var(--sct-d-surface)' : hsl(h, Math.min(s, 0.45), 0.2, c[3]));
        el.setAttribute('data-sct-fb', '');
      }
    }
  }

  const SELECTOR = '[style*="color"], [style*="background"], font[color], [bgcolor]';
  const scan = (node) => {
    if (node.nodeType !== 1) return;
    if (node.matches(SELECTOR)) fix(node);
    node.querySelectorAll(SELECTOR).forEach(fix);
  };
  scan(root);
  // Content loaded later (discussions, React components): scan only the new parts.
  let pending = [];
  let queued = false;
  new MutationObserver((records) => {
    for (const r of records) for (const n of r.addedNodes) if (n.nodeType === 1) pending.push(n);
    if (queued || !pending.length) return;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      const list = pending;
      pending = [];
      list.forEach((n) => n.isConnected && scan(n));
    });
  }).observe(root, { childList: true, subtree: true });
}
