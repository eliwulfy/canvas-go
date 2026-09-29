import css from './style.css?raw';
import { CANVAS_MATCHES } from '@/utils/matches';
import { getSettings } from '@/utils/settings';

// Donkere modus voor Canvas (zoals die van Better Canvas): stylesheet voor de Canvas-onderdelen +
// een kleine aanpassing van vaste kleuren in pagina-inhoud van docenten.
// Start bij document_start en leest de laatste keuze synchroon uit localStorage, zodat de pagina
// meteen donker opent (geen witte flits); daarna wordt de echte instelling nagekeken.
// Eigen Canvas Go-onderdelen: hebben al een eigen donker thema. (Niet [class^="sct-"]: <html> heeft ook sct-classes.)
const OWN = '[id^="sct-"], .sct-code-wrap, .sct-bd-actions, .sct-card-grade, .sct-tray-modules';
const CACHE_KEY = 'sct_dark_mode';   // 'on' | 'system' | 'off' (localStorage van de Canvas-site)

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

    // Vaste kleuren in de inhoud (door docenten ingesteld) en het vangnet pas na het parsen.
    const start = () => {
      try {
        fixUserColors(document.getElementById('content') || document.body);
        safetyNet(document.body);
      } catch (e) {
        console.error('[Canvas Go] donkere modus:', e);
        if (import.meta.env.MODE === 'development') document.documentElement.dataset.sctError = String(e && e.stack || e);
      }
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
    else start();
  },
});

// ─── Vangnet voor onderdelen die de stylesheet mist ───
// Nieuwere Canvas-onderdelen (InstUI/React) hebben gegenereerde class-namen met vaste kleuren.
// Na het laden (en daarna enkel voor nieuwe stukken) zoeken we elementen met een (bijna) witte
// achtergrond of donkere tekst, en zetten die donker. Kost één keer ~enkele ms; per nieuw stuk weinig.
const SKIP = 'img, svg, canvas, video, iframe, picture, #header, .ic-app-header, .ic-DashboardCard__header_hero, ' +
  '.user_content, .show-content, .mce-content-body, [contenteditable="true"], ' + OWN;

function safetyNet(root) {
  const bright = (rgb) => rgb && rgb[3] > 0.5 && (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255 > 0.86;
  const darkText = (rgb) => rgb && (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255 < 0.4;
  const rgba = (s) => { const m = s.match(/[\d.]+/g); return m ? [+m[0], +m[1], +m[2], m[3] === undefined ? 1 : +m[3]] : null; };
  const hasText = (el) => { for (const n of el.childNodes) if (n.nodeType === 3 && n.nodeValue.trim()) return true; return false; };

  function check(el) {
    if (el.closest(SKIP)) return;
    const cs = getComputedStyle(el);
    if (bright(rgba(cs.backgroundColor))) el.style.setProperty('background-color', 'var(--sct-d-surface)', 'important');
    if (hasText(el) && darkText(rgba(cs.color))) el.style.setProperty('color', 'var(--sct-d-text)', 'important');
  }
  const scan = (node) => {
    if (node.nodeType !== 1 || node.closest(SKIP)) return;
    check(node);
    node.querySelectorAll('*').forEach(check);
  };
  scan(root);
  // React-onderdelen die later verschijnen (trays, menu's, dialogen)
  let pending = [];
  let queued = false;
  new MutationObserver((records) => {
    for (const r of records) for (const n of r.addedNodes) if (n.nodeType === 1) pending.push(n);
    if (queued || !pending.length) return;
    queued = true;
    // requestAnimationFrame: stijlen van nieuwe React-onderdelen staan dan zeker al in de pagina.
    requestAnimationFrame(() => {
      queued = false;
      const list = pending;
      pending = [];
      list.forEach((n) => n.isConnected && scan(n));
    });
  }).observe(root, { childList: true, subtree: true });
}

// ─── Vaste kleuren in pagina-inhoud ───
// Docenten zetten vaak zwarte tekst of lichte kaders (style="color:#000", "background:#eef"...).
// Op een donkere achtergrond wordt dat onleesbaar. Enkel díe elementen passen we aan: donkere tekst
// wordt licht, lichte achtergronden worden donker; de tint (kleur) blijft behouden.
// Werkt enkel in donkere modus (via de .sct-dark-class), dus uitzetten = pagina herladen.
function fixUserColors(root) {
  if (!root) return;
  const ctx = document.createElement('canvas').getContext('2d');

  function parse(value) {
    ctx.fillStyle = '#010203';
    ctx.fillStyle = value;
    const v = ctx.fillStyle;
    if (v === '#010203' && !/^#010203$/i.test(value)) return null;   // ongeldige kleur
    if (v[0] === '#') return [parseInt(v.slice(1, 3), 16), parseInt(v.slice(3, 5), 16), parseInt(v.slice(5, 7), 16), 1];
    const m = v.match(/[\d.]+/g);
    return m ? [+m[0], +m[1], +m[2], m[3] === undefined ? 1 : +m[3]] : null;
  }
  const lum = ([r, g, b]) => (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  function toHsl([r, g, b]) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
    if (max === min) return [0, 0, l];
    const d = max - min, s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [h * 60, s, l];
  }
  const hsl = (h, s, l, a = 1) => `hsla(${Math.round(h)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%, ${a})`;

  function fix(el) {
    if (el.closest(OWN)) return;   // eigen onderdelen niet
    const color = el.style.color || el.getAttribute('color');
    if (color) {
      const c = parse(color);
      if (c && lum(c) < 0.5) {
        const [h, s, l] = toHsl(c);
        el.style.setProperty('color', s < 0.15 ? 'var(--sct-d-text)' : hsl(h, Math.min(s, 0.85), Math.max(0.7, 1 - l)), 'important');
      }
    }
    const bg = el.style.backgroundColor || el.getAttribute('bgcolor');
    if (bg) {
      const c = parse(bg);
      if (c && c[3] > 0.05 && lum(c) > 0.55) {
        const [h, s] = toHsl(c);
        el.style.setProperty('background-color', s < 0.1 ? 'var(--sct-d-surface)' : hsl(h, Math.min(s, 0.45), 0.2, c[3]), 'important');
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
  // Later geladen inhoud (discussies, React-onderdelen): enkel de nieuwe stukken scannen.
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
