// Kleine helpers voor de Canvas REST API en het thema van de pagina.

// fetch "als de pagina": in Firefox draait gewone fetch in een content script met de rechten van de
// extensie (andere cookie-/CORS-regels, relatieve URL's niet t.o.v. de pagina). `content.fetch` is
// daar de fetch van de pagina zelf. Chrome doet dat standaard al.
// Het opties-object moet daar eerst naar de paginacontext gekopieerd worden (cloneInto).
export const pageFetch = typeof content !== 'undefined' && content && typeof content.fetch === 'function'
  ? (url, init) => content.fetch(url, init && typeof cloneInto === 'function' ? cloneInto(init, content) : init)
  : (url, init) => fetch(url, init);

// GET op de Canvas-API (zelfde domein, met de sessie van de gebruiker). Volgt de paginering
// (Link: rel="next") zodat je bij >100 items niets mist. `maxPages` begrenst het aantal requests.
export async function canvasGet(path, maxPages = 10) {
  // Absolute URL: in Firefox worden relatieve URL's in content scripts niet t.o.v. de pagina opgelost.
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

// POST/PUT/DELETE op de Canvas-API. Canvas vereist de CSRF-token uit de cookie `_csrf_token`.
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

// Voor scripts die al bij document_start draaien: wacht tot het element met dit id in de DOM zit
// (de parser is er voorbij). Geeft null als het er dan nog niet is: standaard na DOMContentLoaded,
// met untilLoad na het load-event (voor elementen die Canvas pas via JavaScript aanmaakt).
// De observer stopt meteen zodra het element er is.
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

// Roept `fn` op bij wijzigingen onder `root`, gebundeld per microtask: nog vóór de browser tekent,
// dus zonder zichtbare vertraging, maar niet voor elke losse mutatie apart.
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

// Donker thema? Op basis van de achtergrondkleur van de pagina (werkt met Canvas' eigen
// "hoog contrast"/donkere thema's en met extensies zoals Dark Reader).
export function isDarkPage() {
  for (const el of [document.getElementById('content'), document.getElementById('main'), document.body, document.documentElement]) {
    if (!el) continue;
    const m = getComputedStyle(el).backgroundColor.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/);
    if (m && m[4] !== '0') return 0.299 * m[1] + 0.587 * m[2] + 0.114 * m[3] < 128;
  }
  return matchMedia('(prefers-color-scheme: dark)').matches;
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
