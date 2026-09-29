// Kleine helpers voor de Canvas REST API en het thema van de pagina.

// fetch "als de pagina": in Firefox draait gewone fetch in een content script met de rechten van de
// extensie (andere cookie-/CORS-regels, relatieve URL's niet t.o.v. de pagina). `content.fetch` is
// daar de fetch van de pagina zelf. Chrome doet dat standaard al.
export const pageFetch = typeof content !== 'undefined' && content && typeof content.fetch === 'function'
  ? (...args) => content.fetch(...args)
  : (...args) => fetch(...args);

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
