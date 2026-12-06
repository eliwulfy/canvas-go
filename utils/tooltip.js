// Instant hover labels (like Canvas's own toolbar tooltips) instead of the native title tooltip,
// which only shows after a second and is easy to miss. One listener per document: elements with a
// `title` inside `scope` get their title moved to data-sct-tip (and aria-label, if they had none).
export function instantTooltips(scope) {
  const root = document.documentElement;
  if (root.dataset.sctTips) return;
  root.dataset.sctTips = '1';
  let tip, timer, current;

  const take = (el) => {
    if (el.title) {
      el.dataset.sctTip = el.title;
      if (!el.hasAttribute('aria-label') && !el.textContent.trim()) el.setAttribute('aria-label', el.title);
      el.removeAttribute('title');
    }
    return el.dataset.sctTip;
  };
  const hide = () => { clearTimeout(timer); current = null; if (tip) tip.style.display = 'none'; };
  const show = (el) => {
    const text = take(el);
    if (!text || current !== el || !el.isConnected) return;
    if (!tip) {
      tip = document.createElement('div');
      tip.id = 'sct-tip';
      tip.setAttribute('aria-hidden', 'true');
      tip.style.cssText = 'position:fixed;z-index:2147483647;pointer-events:none;max-width:280px;padding:5px 9px;' +
        'border-radius:4px;background:#2d3b45;color:#fff;font:13px/1.35 system-ui,sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.3);';
    }
    if (!tip.isConnected) document.body.appendChild(tip);
    tip.textContent = text;
    tip.style.display = 'block';
    const r = el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
    const below = r.bottom + 6 + h <= window.innerHeight;
    tip.style.top = (below ? r.bottom + 6 : r.top - 6 - h) + 'px';
    tip.style.left = Math.max(4, Math.min(r.left + r.width / 2 - w / 2, window.innerWidth - w - 4)) + 'px';
  };

  document.addEventListener('mouseover', (e) => {
    const el = e.target.closest && e.target.closest('[title], [data-sct-tip]');
    if (el === current) return;
    hide();
    const owner = el && el.closest(scope);
    if (!owner || owner === root || owner === document.body) return;   // <html>/<body> also carry sct- classes
    take(el);   // no native tooltip, also not after the delay below
    current = el;
    timer = setTimeout(() => show(el), 120);
  }, true);
  document.addEventListener('mouseout', (e) => { if (current && !current.contains(e.relatedTarget)) hide(); }, true);
  // Labels that change on click (e.g. "Copied!") are shown again right away.
  document.addEventListener('click', () => { const el = current; if (el) setTimeout(() => { take(el); if (current === el) show(el); }); }, true);
  addEventListener('scroll', hide, true);
  addEventListener('blur', hide);
}
