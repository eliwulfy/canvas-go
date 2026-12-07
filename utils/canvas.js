// Small helpers for the Canvas REST API and the page theme.

// fetch "as the page": in Firefox a plain fetch in a content script runs with the extension's privileges
// (different cookie/CORS rules, relative URLs not resolved against the page). `content.fetch` is
// the page's own fetch there. Chrome already does that by default.
// The options object must first be copied into the page context there (cloneInto).
export const pageFetch = typeof content !== 'undefined' && content && typeof content.fetch === 'function'
  ? (url, init) => content.fetch(url, init && typeof cloneInto === 'function' ? cloneInto(init, content) : init)
  : (url, init) => fetch(url, init);

// GET on the Canvas API (same domain, with the user's session). Follows pagination
// (Link: rel="next") so nothing is missed with >100 items. `maxPages` caps the number of requests.
export async function canvasGet(path, maxPages = 10) {
  // Absolute URL: in Firefox, relative URLs in content scripts are not resolved against the page.
  let url = new URL(path, location.origin).href;
  let all = null;
  for (let page = 0; url && page < maxPages; page++) {
    const resp = await pageFetch(url, { headers: { Accept: 'application/json' }, credentials: 'same-origin' });
    if (!resp.ok) throw new Error('Canvas API ' + resp.status);
    const data = JSON.parse((await resp.text()).replace(/^while\(1\);/, ''));
    if (!Array.isArray(data)) return data;
    all = (all || []).concat(data);
    url = /<([^>]+)>;\s*rel="next"/.exec(resp.headers.get('Link') || '')?.[1] || null;
  }
  return all || [];
}

// POST/PUT/DELETE on the Canvas API. Canvas requires the CSRF token from the `_csrf_token` cookie.
export async function canvasSend(method, path, body) {
  const token = decodeURIComponent((document.cookie.match(/(?:^|;\s*)_csrf_token=([^;]+)/) || [])[1] || '');
  const resp = await pageFetch(new URL(path, location.origin).href, {
    method,
    credentials: 'same-origin',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-CSRF-Token': token },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!resp.ok) throw new Error('Canvas API ' + resp.status);
  const text = await resp.text();
  return text ? JSON.parse(text.replace(/^while\(1\);/, '')) : null;
}

// For scripts that already run at document_start: wait until the element with this id is in the DOM
// (the parser is past it). Returns null if it is still not there: by default after DOMContentLoaded,
// with untilLoad after the load event (for elements Canvas only creates via JavaScript).
// The observer stops as soon as the element is there.
export function whenElement(id, untilLoad = false) {
  return new Promise((resolve) => {
    const found = document.getElementById(id);
    const done = untilLoad ? document.readyState === 'complete' : document.readyState !== 'loading';
    if (found || done) { resolve(found); return; }
    const obs = new MutationObserver(() => {
      const el = document.getElementById(id);
      if (el) { obs.disconnect(); resolve(el); }
    });
    obs.observe(document.documentElement, { childList: true, subtree: true });
    const giveUp = () => { obs.disconnect(); resolve(document.getElementById(id)); };
    if (untilLoad) window.addEventListener('load', giveUp, { once: true });
    else document.addEventListener('DOMContentLoaded', giveUp, { once: true });
  });
}

// Calls `fn` on changes under `root`, batched per microtask: before the browser paints,
// so without visible delay, but not separately for every single mutation.
export function onMutations(root, fn) {
  let queued = false;
  new MutationObserver(() => {
    if (queued) return;
    queued = true;
    queueMicrotask(() => { queued = false; fn(); });
  }).observe(root, { childList: true, subtree: true });
  fn();
}

export function courseIdFromPath() {
  return location.pathname.match(/\/courses\/(\d+)/)?.[1] || null;
}

// Dark theme? Based on the page's background color (works with Canvas' own
// "high contrast"/dark themes and with extensions such as Dark Reader).
export function isDarkPage() {
  for (const el of [document.getElementById('content'), document.getElementById('main'), document.body, document.documentElement]) {
    if (!el) continue;
    const m = getComputedStyle(el).backgroundColor.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/);
    if (m && m[4] !== '0') return 0.299 * m[1] + 0.587 * m[2] + 0.114 * m[3] < 128;
  }
  return matchMedia('(prefers-color-scheme: dark)').matches;
}

// Sets .sct-theme-dark on <html> for our own UI and keeps it in step with an OS theme switch.
let followingTheme = false;
export function followTheme() {
  const sync = () => document.documentElement.classList.toggle('sct-theme-dark', isDarkPage());
  sync();
  if (!followingTheme) { followingTheme = true; matchMedia('(prefers-color-scheme: dark)').addEventListener('change', sync); }
}

export function triggerDownload(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 30000);
}
