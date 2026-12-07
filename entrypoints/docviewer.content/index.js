import { DOCVIEWER_MATCHES, isDocViewerFrame } from '@/utils/matches';
import css from './style.css?raw';
import { instantTooltips } from '@/utils/tooltip';
import { drawNotes } from '@/utils/pdf-notes';

// Better PDF viewer in the Canvas DocViewer (canvadocs) iframe.
// Runs in the MAIN world: zoom works via the viewer's internal Redux store/React props,
// which are not visible from a regular content script. Settings and translations
// come from docviewer-bridge.content.js.
export default defineContentScript({
  matches: DOCVIEWER_MATCHES,
  allFrames: true,
  runAt: 'document_idle',
  world: 'MAIN',
  main() {
    // Two copies of Canvas Go share this (MAIN) world: only one viewer.
    if (!isDocViewerFrame() || document.documentElement.hasAttribute('data-sct-viewer')) return;
    document.documentElement.setAttribute('data-sct-viewer', '');
    whenConfig((cfg) => { if (cfg.enabled) startViewer(cfg); });
  },
});

function whenConfig(cb) {
  const read = () => {
    const raw = document.documentElement.dataset.sctConfig;
    if (!raw) return false;
    try { cb(JSON.parse(raw)); } catch (e) { console.error('[Canvas Go] config error:', e); }
    return true;
  };
  if (!read()) document.addEventListener('sct:config', read, { once: true });
}

// Take over the old userscript storage (leho_*) once, so existing notes/positions are kept.
function migrateOldStorage() {
  try {
    if (localStorage.getItem('sct_migrated') === '1') return;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || !k.startsWith('leho_')) continue;
      const nk = 'sct_' + k.slice(5);
      if (localStorage.getItem(nk) === null) localStorage.setItem(nk, localStorage.getItem(k));
    }
    localStorage.setItem('sct_migrated', '1');
  } catch (e) {}
}

function startViewer(cfg) {
    migrateOldStorage();

    // Tools the user can toggle in the settings (all on by default).
    const on = (v) => v !== false;
    const notesOn = on(cfg.notes);
    const darkToolOn = on(cfg.dark);
    const spareOn = on(cfg.spare) && darkToolOn;   // only useful with dark slides
    const searchOn = on(cfg.search);
    const progressOn = on(cfg.progress);
    const rememberOn = on(cfg.remember);
    const arrowsOn = on(cfg.arrows);
    const slidesSmaller = on(cfg.slidesSmaller);
    const darkMode = cfg.darkMode || 'system';     // 'system' | 'on' | 'off'
    if (on(cfg.hideScrollbars)) document.documentElement.classList.add('sct-hide-scrollbars');
    const t =(key, vars) => {
        const s = (cfg.strings && cfg.strings[key]) || key;
        return vars ? s.replace(/\{(\w+)\}/g, (m, v) => (v in vars ? vars[v] : m)) : s;
    };

    // ─────────────────────────────────────────────────────────
    // Zoom settings
    // Canvadocs has one global `scale` in its Redux store (page width = viewBox * scale).
    // scalePage(delta) is additive and rejects values outside [0.7, 2.3] (instead of clamping).
    // scalePageByRatio silently rejects a whole range of results (~0.9-1.1) -> do NOT use.
    // ─────────────────────────────────────────────────────────
    const ABS_MIN = 0.7;
    const ABS_MAX = 2.3;
    const BUTTON_FACTOR = 1.15;      // per click on + / -
    const WHEEL_K = 0.0011;          // ctrl+mouse wheel (per deltaY unit)
    const PINCH_K = 0.01;            // trackpad pinch (small deltas)
    const MIN_APPLY_INTERVAL = 70;   // ms between two real zoom renders

    const BASE_SETTLE_MS = 800;      // how long the viewer scale must be stable for "100%"

    let baseScale = null;            // store scale at open = "100%"
    let startScale = null;           // zoom at open / after reset (slides: 1 step smaller)
    let userZoomed = false;          // zoomed manually -> remember that zoom instead of the start zoom
    let baseWidth = 0;
    let desiredScale = null;         // desired (continuous) scale, not necessarily applied yet
    let pendingAnchor = null;        // {x, y} in scroller coordinates
    let applyTimer = 0;
    let lastApply = 0;
    let restoreToken = 0;
    let storeCache = null;
    let retryCount = 0;

    // Dark slides on open:
    //  'system': follows Canvas Go's dark mode, otherwise the OS theme; after using D/the button yourself ("manual") that choice is remembered.
    //  'on' / 'off': always start that way; D then only toggles for this time (not remembered).
    const followSystem = darkMode === 'system';
    let darkManual = false;
    let darkSlidesActive = darkMode === 'on';
    if (followSystem) {
        try { darkManual = localStorage.getItem('sct_dark_manual') === '1'; } catch (e) {}
        try {
            darkSlidesActive = darkManual && darkToolOn
                ? localStorage.getItem('sct_dark_slides') === 'true'
                : cfg.canvasDark === true || window.matchMedia('(prefers-color-scheme: dark)').matches;
        } catch (e) {}
    }
    let spareImages = false;
    try { spareImages = spareOn && localStorage.getItem('sct_spare_images') === 'true'; } catch (e) {}
    let searchOpen = false;
    let currentSearchIndex = -1;
    let searchMatches = [];

    function applyTheme(isDark, accent) {
        const bg = isDark ? '#161616' : '#f2f2f2';
        document.documentElement.style.setProperty('--sct-bg', bg);
        if (typeof accent === 'string' && /^#[0-9a-f]{3,8}$|^rgba?\([\d\s.,%]+\)$/i.test(accent)) {
            document.documentElement.style.setProperty('--sct-accent', accent);
        }
    }

    function setDarkSlides(enable, manual) {
        darkSlidesActive = enable;
        if (manual && followSystem) {
            darkManual = true;
            try { localStorage.setItem('sct_dark_manual', '1'); } catch (e) {}
            try { localStorage.setItem('sct_dark_slides', enable ? 'true' : 'false'); } catch (e) {}
        }
        document.documentElement.classList.toggle('sct-dark-slides-mode', enable);
        const btn = document.getElementById('sct-dark-slides-btn');
        if (btn) {
            btn.classList.toggle('active', enable);
            btn.title = enable ? t('pdf_darkOff') : t('pdf_darkOn');
        }
        refreshSpareOverlays();
    }

    function setSpareImages(enable) {
        spareImages = enable;
        try { localStorage.setItem('sct_spare_images', enable ? 'true' : 'false'); } catch (e) {}
        document.documentElement.classList.toggle('sct-spare-images', enable);
        const btn = document.getElementById('sct-spare-images-btn');
        if (btn) {
            btn.classList.toggle('active', enable);
            btn.title = spareImages ? t('pdf_spareOn') : t('pdf_spareOff');
        }
        refreshSpareOverlays();
    }

    if (darkSlidesActive) document.documentElement.classList.add('sct-dark-slides-mode');
    if (spareImages) document.documentElement.classList.add('sct-spare-images');

    // Follow the system theme live, as long as the user hasn't overridden it.
    try {
        window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
            if (followSystem && !darkManual) setDarkSlides(e.matches || cfg.canvasDark === true, false);
        });
    } catch (e) {}

    // Only accept messages from the Canvas page itself.
    window.addEventListener('message', (e) => {
        if (!e.data || e.source !== window.parent) return;
        const type = e.data.type;
        if (type === 'SCT_THEME_UPDATE') applyTheme(e.data.isDark, e.data.accent);
        else if (type === 'SCT_RESET_ZOOM') resetZoom();
        else if (type === 'SCT_TOGGLE_DARK_SLIDES' && darkToolOn) setDarkSlides(!darkSlidesActive, true);
        else if (type === 'SCT_DOC_INFO') {
            if (typeof e.data.filename === 'string') docFileName = e.data.filename.slice(0, 200);
            if (/^\d+$/.test(e.data.fileId || '') && docFileId !== e.data.fileId) { docFileId = e.data.fileId; mirrorNotes(); }
        }
        else if (type === 'SCT_DOWNLOAD_WITH_NOTES' && notesOn) downloadWithNotes();
    });

    const style = document.createElement('style');
    style.id = 'sct-docviewer-style';
    style.textContent = css;
    (document.head || document.documentElement).appendChild(style);

    // ============ ZOOM ENGINE ============
    const round2 = (n) => Math.round(n * 100) / 100;
    const round4 = (n) => Math.round(n * 10000) / 10000;

    // ─── REMEMBER POSITION (per PDF) ───
    // The session URL is new every time, but the "d" claim in the session token is stable per document.
    let docKeyCache;
    function getDocKey() {
        if (docKeyCache !== undefined) return docKeyCache;
        docKeyCache = null;
        try {
            const m = location.href.match(/\/sessions\/([^/?]+)/);
            if (m) {
                const payload = JSON.parse(atob(m[1].split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
                if (payload.d) docKeyCache = 'sct_pos_' + payload.d;
            }
        } catch (e) {}
        return docKeyCache;
    }

    let posRestored = false;
    function restorePosition() {
        if (posRestored) return;
        if (!initBase()) return;
        posRestored = true;
        const key = getDocKey();
        let saved = null;
        if (key && rememberOn) { try { saved = JSON.parse(localStorage.getItem(key)); } catch (e) {} }
        // Remember a self-chosen zoom; otherwise the start zoom (for slides: zoomed out 1 step).
        if (saved && saved.userZoomed && typeof saved.scale === 'number') {
            userZoomed = true;
            requestScale(saved.scale, null);
        } else if (Math.abs(startScale - baseScale) > 0.005) {
            requestScale(startScale, null);
        }
        if (!saved) return;
        const sc = getScroller();
        if (sc && typeof saved.top === 'number') {
            setTimeout(() => { sc.scrollTop = saved.top; sc.scrollLeft = saved.left || 0; }, 250);
            setTimeout(() => { sc.scrollTop = saved.top; sc.scrollLeft = saved.left || 0; }, 900);
        }
    }

    let savePosTimer = 0;
    function queueSavePosition() {
        clearTimeout(savePosTimer);
        savePosTimer = setTimeout(savePosition, 400);
    }
    function savePosition() {
        const key = getDocKey();
        const sc = getScroller();
        if (!rememberOn || !key || !sc || !posRestored) return;
        try {
            localStorage.setItem(key, JSON.stringify({ scale: getScale(), top: sc.scrollTop, left: sc.scrollLeft, userZoomed }));
        } catch (e) {}
    }

    function getPagesFiber() {
        const el = document.querySelector('.Pages');
        if (!el) return null;
        const key = Object.keys(el).find(k => k.startsWith('__reactFiber$') || k.startsWith('__reactInternalInstance$'));
        return key ? el[key] : null;
    }

    // Viewer props (contains scalePage). Looked up fresh every time: never a stale instance.
    function getViewerProps() {
        let node = getPagesFiber();
        for (let d = 0; node && d < 30; d++, node = node.return) {
            const p = node.memoizedProps;
            if (p && typeof p.scalePage === 'function') return p;
        }
        return null;
    }

    function getStore() {
        if (storeCache) {
            try { if (storeCache.getState().document) return storeCache; } catch (e) {}
            storeCache = null;
        }
        let node = getPagesFiber();
        for (let d = 0; node && d < 80; d++, node = node.return) {
            const p = node.memoizedProps;
            const s = (p && p.store) || (node.stateNode && node.stateNode.store);
            if (s && typeof s.getState === 'function') {
                try {
                    if (s.getState().document) { storeCache = s; return s; }
                } catch (e) {}
            }
        }
        return null;
    }

    function firstPage() { return document.querySelector('.Page.PageComponent'); }

    // Current real scale (updated synchronously by the store, unlike the DOM)
    function getScale() {
        const store = getStore();
        if (store) {
            const v = store.getState().document.scale;
            if (typeof v === 'number' && isFinite(v) && v > 0) return v;
        }
        const pg = firstPage();
        if (pg && baseScale && baseWidth && pg.offsetWidth) return baseScale * pg.offsetWidth / baseWidth;
        return null;
    }

    // The viewer still adjusts its scale on open (e.g. to page width). Only once it has been
    // stable for a while do we fix "100%"; otherwise the start zoom would be wrong.
    let baseCandidate = null, baseCandidateAt = 0;
    function initBase() {
        if (baseScale) return true;
        const pg = firstPage();
        if (!pg || !pg.offsetWidth) return false;
        const s = getScale();
        if (!s) return false;
        const now = performance.now();
        if (baseCandidate === null || Math.abs(s - baseCandidate) > 0.001) {
            baseCandidate = s;
            baseCandidateAt = now;
            return false;
        }
        if (now - baseCandidateAt < BASE_SETTLE_MS) return false;
        baseScale = s;
        baseWidth = pg.offsetWidth;
        desiredScale = s;
        // Slides (landscape format, e.g. a pptx) start 1 zoom step smaller; portrait documents don't.
        const landscape = pg.offsetWidth > pg.offsetHeight * 1.1;
        startScale = landscape && slidesSmaller ? clampScale(baseScale / BUTTON_FACTOR) : baseScale;
        return true;
    }

    function minScale() { return Math.min(ABS_MIN, baseScale || ABS_MIN); }
    function clampScale(s) { return Math.min(ABS_MAX, Math.max(minScale(), s)); }

    function reportZoom() {
        if (!baseScale) return;
        queueSavePosition();
    }

    // Request a new absolute scale; multiple requests (wheel, pinch) are merged.
    function requestScale(abs, anchor) {
        if (!initBase()) {
            if (retryCount++ < 40) setTimeout(() => requestScale(abs, anchor), 250);
            return;
        }
        retryCount = 0;
        desiredScale = clampScale(abs);
        if (anchor) pendingAnchor = anchor;
        if (applyTimer) return;
        const wait = Math.max(0, MIN_APPLY_INTERVAL - (performance.now() - lastApply));
        applyTimer = setTimeout(() => { applyTimer = 0; flushScale(); }, wait);
    }

    function zoomBy(factor, anchor) {
        if (!initBase()) return;
        userZoomed = true;
        const from = desiredScale != null ? desiredScale : getScale();
        requestScale(from * factor, anchor);
    }

    function resetZoom() {
        if (!initBase()) return;
        userZoomed = false;
        requestScale(startScale, null);
    }

    function flushScale() {
        const props = getViewerProps();
        const cur = getScale();
        if (!props || cur == null) {
            if (retryCount++ < 40) applyTimer = setTimeout(() => { applyTimer = 0; flushScale(); }, 250);
            return;
        }
        let target = round2(clampScale(desiredScale));
        if (Math.abs(target - cur) < 0.005) {
            desiredScale = cur;
            reportZoom();
            return;
        }

        const sc = getScroller();
        const before = sc ? {
            top: sc.scrollTop, left: sc.scrollLeft,
            sh: sc.scrollHeight, sw: sc.scrollWidth
        } : null;
        const anchor = pendingAnchor || (sc ? { x: sc.clientWidth / 2, y: sc.clientHeight / 2 } : { x: 0, y: 0 });
        pendingAnchor = null;
        const anchorInfo = sc ? captureAnchor(sc, anchor) : null;

        let actual = cur;
        try {
            // One global call. On a (rare) refusal: step gradually closer to the current value.
            for (let i = 0; i < 4; i++) {
                props.scalePage(round4(target - cur));
                actual = getScale();
                if (actual == null || Math.abs(actual - cur) > 0.001) break;
                const next = target + (target > cur ? -0.02 : 0.02);
                if ((target > cur) !== (next > cur) || Math.abs(next - cur) < 0.005) break;
                target = round2(next);
            }
        } catch (e) {
            console.error('[Canvas Go] zoom error:', e);
            storeCache = null;
            return;
        }

        lastApply = performance.now();
        if (actual != null) {
            // Stay in sync with reality: if the viewer refused, don't keep "dreaming".
            if (Math.abs(actual - desiredScale) > 0.03) desiredScale = actual;
            reportZoom();
        }
        if (sc && before && actual != null && Math.abs(actual - cur) > 0.001) {
            restoreScrollAfterZoom(sc, before, anchor, anchorInfo);
        }
        // Did a new request come in while rendering? Then schedule again right away.
        if (actual != null && Math.abs(round2(clampScale(desiredScale)) - actual) >= 0.005 && !applyTimer) {
            applyTimer = setTimeout(() => { applyTimer = 0; flushScale(); }, MIN_APPLY_INTERVAL);
        }
    }

    // Remember which page (and which point on it) is under the anchor. More exact than
    // proportional scaling, since the margins between pages don't scale along.
    function captureAnchor(sc, anchor) {
        const r = scrollerRect(sc);
        const cx = r.left + anchor.x, cy = r.top + anchor.y;
        const el = document.elementFromPoint(cx, cy);
        const page = el && el.closest ? el.closest('.Page.PageComponent') : null;
        if (!page) return null;
        const b = page.getBoundingClientRect();
        if (!b.width || !b.height) return null;
        return { page, cx, cy, relX: (cx - b.left) / b.width, relY: (cy - b.top) / b.height };
    }

    // After a zoom the viewer recalculates its layout asynchronously. Keep the point under the cursor fixed.
    function restoreScrollAfterZoom(sc, before, anchor, info) {
        const token = ++restoreToken;
        let frames = 0;
        const apply = () => {
            if (info && info.page.isConnected) {
                const b = info.page.getBoundingClientRect();
                if (b.width && b.height) {
                    sc.scrollTop += (b.top + info.relY * b.height) - info.cy;
                    sc.scrollLeft += (b.left + info.relX * b.width) - info.cx;
                    return true;
                }
            }
            // Fallback: proportional to the total scroll size
            const sh = sc.scrollHeight, sw = sc.scrollWidth;
            if (!sh || !before.sh) return false;
            const ry = sh / before.sh;
            const rx = before.sw ? sw / before.sw : ry;
            sc.scrollTop = (before.top + anchor.y) * ry - anchor.y;
            sc.scrollLeft = (before.left + anchor.x) * rx - anchor.x;
            return true;
        };
        const tick = () => {
            if (token !== restoreToken) return;
            frames++;
            const changed = sc.scrollHeight && sc.scrollHeight !== before.sh;
            if (changed || frames > 15) {
                apply();
                // The viewer's native scroll correction may still follow later: pin it once more.
                setTimeout(() => { if (token === restoreToken) apply(); }, 120);
            } else {
                requestAnimationFrame(tick);
            }
        };
        requestAnimationFrame(tick);
    }

    // ─── SCROLL CONTAINER ───
    let fallbackScroller = null;
    function getScroller() {
        const pages = document.querySelector('.Pages');
        if (pages && pages.scrollHeight > pages.clientHeight + 1) return pages;

        // Fallback: find the element that actually scrolls (only if .Pages doesn't scroll itself)
        if (fallbackScroller && fallbackScroller.isConnected && fallbackScroller.scrollHeight > fallbackScroller.clientHeight) {
            return fallbackScroller;
        }
        let best = null, bestTop = 0, bestHeight = 0, largest = null;
        const els = document.querySelectorAll('div, main, section');
        for (let i = 0; i < els.length; i++) {
            const el = els[i];
            if (el.clientHeight <= 0 || el.scrollHeight <= el.clientHeight + 1) continue;
            if (el.scrollTop > bestTop) { bestTop = el.scrollTop; best = el; }
            if (el.scrollHeight > bestHeight) { bestHeight = el.scrollHeight; largest = el; }
        }
        fallbackScroller = best || largest || pages || document.scrollingElement || document.body;
        return fallbackScroller;
    }

    function scrollerRect(sc) {
        return (sc === document.scrollingElement || sc === document.body || sc === document.documentElement)
            ? { left: 0, top: 0 } : sc.getBoundingClientRect();
    }

    // ─── PAGE-BY-PAGE NAVIGATION (arrows) ───
    function currentPageIndex(sc, pages) {
        const r = scrollerRect(sc);
        const mid = r.top + sc.clientHeight / 2;
        const idx = pages.findIndex((p) => { const b = p.getBoundingClientRect(); return b.top <= mid && b.bottom >= mid; });
        return idx >= 0 ? idx : 0;
    }
    function gotoPageDelta(delta) {
        const sc = getScroller();
        const pages = pageEls();
        if (!sc || !pages.length) return;
        const idx = Math.max(0, Math.min(pages.length - 1, currentPageIndex(sc, pages) + delta));
        const r = scrollerRect(sc);
        const b = pages[idx].getBoundingClientRect();
        const top = sc.scrollTop + (b.top - r.top) - 8;
        if (typeof sc.scrollTo === 'function') sc.scrollTo({ top, behavior: 'smooth' });
        else sc.scrollTop = top;
    }

    // ─── PROGRESS LINE ───
    function injectProgress() {
        if (document.getElementById('sct-progress-container') || !document.body) return;
        const c = document.createElement('div');
        c.id = 'sct-progress-container';
        c.innerHTML = '<div id="sct-progress-fill"></div>';
        document.body.appendChild(c);
    }

    let progressQueued = false;
    function queueProgress() {
        if (progressQueued) return;
        progressQueued = true;
        requestAnimationFrame(() => { progressQueued = false; updateProgress(); });
    }

    function updateProgress() {
        const fill = document.getElementById('sct-progress-fill');
        if (!fill) return;

        let pct = 0;
        const scroller = getScroller();
        let scrollTop, scrollRange;
        if (scroller === document.scrollingElement || scroller === document.body || scroller === document.documentElement) {
            const doc = document.documentElement;
            scrollTop = window.pageYOffset || doc.scrollTop || document.body.scrollTop || 0;
            scrollRange = (doc.scrollHeight || document.body.scrollHeight) - doc.clientHeight;
        } else {
            scrollTop = scroller.scrollTop || 0;
            scrollRange = scroller.scrollHeight - scroller.clientHeight;
        }
        if (scrollRange > 0) pct = (scrollTop / scrollRange) * 100;

        // Backup: page numbers from the toolbar if the pixels say nothing ("3 / 20", "3 of 20", ...)
        if (pct === 0) {
            const nav = findNav();
            if (nav) {
                const input = nav.querySelector('input[type="number"], input[type="text"]');
                const curPage = input ? parseInt(input.value) || 0 : 0;
                const m = nav.textContent.match(/(\d+)\s*$/);
                const totPages = m ? parseInt(m[1]) || 0 : 0;
                if (curPage > 1 && totPages > 0) pct = (curPage / totPages) * 100;
            }
        }

        pct = Math.min(100, Math.max(0, pct));
        if (pct < 2 && firstPage()) pct = 2;
        fill.style.setProperty('width', pct + '%', 'important');
    }

    // ─── FLOATING SEARCH PANEL ───
    function injectSearchPanel() {
        if (document.getElementById('sct-search-panel') || !document.body) return;

        const panel = document.createElement('div');
        panel.id = 'sct-search-panel';
        panel.innerHTML = `
            <input id="sct-search-input" type="text" autocomplete="off">
            <span id="sct-search-info"></span>
            <button class="sct-search-nav" id="sct-sp">&#9650;</button>
            <button class="sct-search-nav" id="sct-sn">&#9660;</button>
            <button class="sct-search-nav" id="sct-sc">&#10005;</button>
        `;
        document.body.appendChild(panel);

        const input = document.getElementById('sct-search-input');
        input.placeholder = t('pdf_searchPlaceholder');
        document.getElementById('sct-sp').title = t('pdf_searchPrev');
        document.getElementById('sct-sn').title = t('pdf_searchNext');
        document.getElementById('sct-sc').title = t('pdf_searchClose');
        document.getElementById('sct-sp').addEventListener('click', () => navSearch(-1));
        document.getElementById('sct-sn').addEventListener('click', () => navSearch(1));
        document.getElementById('sct-sc').addEventListener('click', () => toggleSearch(false));

        let dt;
        input.addEventListener('input', () => {
            clearTimeout(dt);
            dt = setTimeout(() => countMatches(input.value), 200);
        });

        input.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                toggleSearch(false);
                e.preventDefault();
            } else if (e.key === 'Enter') {
                e.preventDefault();
                if (searchMatches.length === 0) countMatches(input.value);
                navSearch(e.shiftKey ? -1 : 1);
            }
        });
    }

    function toggleSearch(force) {
        const panel = document.getElementById('sct-search-panel');
        const btn = document.getElementById('sct-search-btn');
        if (!panel) return;
        searchOpen = (force !== undefined) ? force : !searchOpen;
        panel.classList.toggle('open', searchOpen);
        if (btn) btn.classList.toggle('active', searchOpen);
        if (searchOpen) {
            if (notesPanelOpen()) toggleNotesPanel(false);
            const inp = document.getElementById('sct-search-input');
            if (inp) {
                inp.focus();
                inp.select();
                if (inp.value) countMatches(inp.value);
            }
        } else {
            clearHL();
            searchMatches = [];
            currentSearchIndex = -1;
            const info = document.getElementById('sct-search-info');
            if (info) info.textContent = '';
        }
    }

    // Highlights the actual word in the text layer (instead of outlining the whole page in yellow).
    function countMatches(q) {
        clearHL();
        searchMatches = [];
        currentSearchIndex = -1;
        const info = document.getElementById('sct-search-info');
        if (!q || q.length < 2) {
            if (info) info.textContent = '';
            return;
        }
        const lq = q.toLowerCase();
        pageEls().forEach((page) => {
            const walker = document.createTreeWalker(page, NodeFilter.SHOW_TEXT, null);
            const nodes = [];
            let n;
            while ((n = walker.nextNode())) {
                // Don't highlight our own notes: the highlight makes text transparent.
                if (n.parentElement && n.parentElement.closest('.sct-note-layer')) continue;
                nodes.push(n);
            }
            nodes.forEach((node) => {
                const text = node.nodeValue;
                const lower = text.toLowerCase();
                if (lower.indexOf(lq) === -1) return;
                const frag = document.createDocumentFragment();
                let last = 0, idx = lower.indexOf(lq);
                while (idx !== -1) {
                    if (idx > last) frag.appendChild(document.createTextNode(text.slice(last, idx)));
                    const mark = document.createElement('mark');
                    mark.className = 'sct-search-hit';
                    mark.textContent = text.slice(idx, idx + q.length);
                    frag.appendChild(mark);
                    searchMatches.push(mark);
                    last = idx + q.length;
                    idx = lower.indexOf(lq, last);
                }
                if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
                node.parentNode.replaceChild(frag, node);
            });
        });
        if (info) info.textContent = searchMatches.length > 0 ? t('pdf_searchFound', { n: searchMatches.length }) : t('pdf_searchNone');
    }

    function navSearch(dir) {
        if (searchMatches.length === 0) return;
        if (currentSearchIndex >= 0) searchMatches[currentSearchIndex].classList.remove('sct-search-current');
        currentSearchIndex = (currentSearchIndex + dir + searchMatches.length) % searchMatches.length;
        const target = searchMatches[currentSearchIndex];
        target.classList.add('sct-search-current');

        const scroller = getScroller();
        const elRect = target.getBoundingClientRect();

        if (scroller === document.scrollingElement || scroller === document.body || scroller === document.documentElement) {
            const targetY = window.pageYOffset + elRect.top - (window.innerHeight / 2) + (elRect.height / 2);
            window.scrollTo({ top: targetY, behavior: 'smooth' });
        } else {
            const containerRect = scroller.getBoundingClientRect();
            const targetY = scroller.scrollTop + (elRect.top - containerRect.top) - (scroller.clientHeight / 2) + (elRect.height / 2);
            if (typeof scroller.scrollTo === 'function') scroller.scrollTo({ top: targetY, behavior: 'smooth' });
            else scroller.scrollTop = targetY;
        }

        const info = document.getElementById('sct-search-info');
        if (info) info.textContent = (currentSearchIndex + 1) + ' / ' + searchMatches.length;
        queueProgress();
    }

    // Turn marks back into plain text (and normalize merged text nodes).
    function clearHL() {
        document.querySelectorAll('.sct-search-hit').forEach((m) => {
            const parent = m.parentNode;
            if (!parent) return;
            parent.replaceChild(document.createTextNode(m.textContent), m);
            parent.normalize();
        });
    }

    // ─── SPARE IMAGES: photos in original colors in dark mode ───
    // A page is one flat canvas. On a downscaled copy we look for photos: areas that are not
    // uniform, have many different colors and few flat stretches. Diagrams, icons and
    // text are flat/low-color and are simply inverted along with everything else (which looks best there).
    // A photo that is found is drawn in its entirety in original colors on an overlay canvas; only
    // the plain page background bordering it from outside stays inverted. That way you
    // don't get a patchwork of separate tiles in white parts of a photo.
    const SPARE_SAMPLE_W = 360;      // width of the analysis copy (px)
    const SPARE_TILE = 8;            // tile size in analysis pixels
    const SPARE_MIN_COLORS = 220;    // at least this many distinct colors (5 bit/channel) = photo
    const SPARE_MAX_FLAT = 0.6;      // at most this share of "flat" pixels = photo
    const SPARE_DELAYS = [350, 1300]; // analyze this many ms after a (re)render of a page
    const SPARE_SCROLL_QUIET = 250;  // don't analyze until this long after the last scroll (no stutter)
    let spareSampler = null;
    let spareMaskCanvas = null;
    let lastScrollAt = 0;
    let spareBusy = false;
    const spareQueue = new Set();

    // Also analyze (without drawing) while the one-time tip about photos on dark slides hasn't been shown yet.
    let imgTipDone = seenTip('sct_tip_images');
    function spareWanted() { return darkSlidesActive && (spareImages || (spareOn && !imgTipDone)); }

    function removeSpareOverlays() {
        document.querySelectorAll('.sct-spare-overlay').forEach((o) => o.remove());
        spareQueue.clear();
    }

    function refreshSpareOverlays() {
        if (!darkSlidesActive || !spareImages) removeSpareOverlays();
        if (!spareWanted()) return;
        document.querySelectorAll('.Page.PageComponent canvas.pageContainer').forEach((c) => { c.__sctSpareKey = null; c.__sctSpareSig = null; });
        scheduleSpareChecks();
    }

    function isBgPixel(r, g, b) {
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        return lum > 235 || lum < 20;
    }

    // -> { alpha: ImageData mask or null, boxes: [[x, y, w, h, colors, flat, photo?]] }
    function findPhotoMask(data, w, h) {
        const T = SPARE_TILE;
        const tw = Math.ceil(w / T), th = Math.ceil(h / T);

        // 1. Tiles that are not plain background/text. Thick black text is also "not uniform",
        //    but colorless and without many midtones.
        const raw = new Uint8Array(tw * th);
        for (let ty = 0; ty < th; ty++) {
            for (let tx = 0; tx < tw; tx++) {
                let total = 0, bg = 0, mid = 0, chroma = 0;
                const r0 = data[(ty * T * w + tx * T) * 4], g0 = data[(ty * T * w + tx * T) * 4 + 1], b0 = data[(ty * T * w + tx * T) * 4 + 2];
                let same = 0;
                for (let y = ty * T; y < Math.min(h, ty * T + T); y++) {
                    for (let x = tx * T; x < Math.min(w, tx * T + T); x++) {
                        const i = (y * w + x) * 4;
                        const r = data[i], g = data[i + 1], b = data[i + 2];
                        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
                        total++;
                        if (lum > 235 || lum < 20) bg++;
                        else if (lum > 40 && lum < 215) mid++;
                        if (Math.max(r, g, b) - Math.min(r, g, b) >= 40) chroma++;
                        if (Math.abs(r - r0) + Math.abs(g - g0) + Math.abs(b - b0) < 12) same++;
                    }
                }
                // A uniform tile (e.g. a colored bar from the slide template) is not an image: otherwise
                // such a bar sticks to a photo through the closing. Uniform parts inside a photo come
                // back later through the growing (step 4) anyway.
                if (same / total >= 0.9) continue;
                if (bg / total < 0.6 && (chroma / total >= 0.15 || mid / total >= 0.5)) raw[ty * tw + tx] = 1;
            }
        }

        // 2. Morphological closing (1 tile) so a photo with light parts becomes one whole.
        const morph = (src, grow) => {
            const dst = new Uint8Array(src.length);
            for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) {
                let hit = grow ? 0 : 1;
                for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
                    const nx = x + dx, ny = y + dy;
                    const v = (nx < 0 || ny < 0 || nx >= tw || ny >= th) ? (grow ? 0 : 1) : src[ny * tw + nx];
                    if (grow && v) hit = 1;
                    if (!grow && !v) hit = 0;
                }
                dst[y * tw + x] = hit;
            }
            return dst;
        };
        const mask = morph(morph(raw, true), false);

        // 3. Connected groups; decide per group: photo or not.
        const seen = new Uint8Array(tw * th);
        const photo = new Uint8Array(tw * th);
        const growZone = new Uint8Array(tw * th); // photo frame + 1 tile: it may not grow further
        const boxes = [];
        let anyPhoto = false;
        for (let start = 0; start < mask.length; start++) {
            if (!mask[start] || seen[start]) continue;
            let minX = tw, minY = th, maxX = -1, maxY = -1, n = 0, flat = 0;
            const colors = new Set();
            const tiles = [];
            const stack = [start];
            seen[start] = 1;
            while (stack.length) {
                const k = stack.pop();
                const x = k % tw, y = (k - x) / tw;
                tiles.push(k);
                if (x < minX) minX = x; if (x > maxX) maxX = x;
                if (y < minY) minY = y; if (y > maxY) maxY = y;
                for (let py = y * T; py < Math.min(h, y * T + T); py++) {
                    for (let px = x * T; px < Math.min(w, x * T + T); px++) {
                        const i = (py * w + px) * 4;
                        const r = data[i], g = data[i + 1], b = data[i + 2];
                        if (isBgPixel(r, g, b)) continue;
                        n++;
                        colors.add(((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3));
                        // "Flat": hardly any difference with the right and bottom neighbor (uniform fill).
                        const j = px + 1 < w ? i + 4 : i, d = py + 1 < h ? i + w * 4 : i;
                        const diff = Math.abs(r - data[j]) + Math.abs(g - data[j + 1]) + Math.abs(b - data[j + 2])
                            + Math.abs(r - data[d]) + Math.abs(g - data[d + 1]) + Math.abs(b - data[d + 2]);
                        if (diff < 8) flat++;
                    }
                }
                const nb = [x > 0 ? k - 1 : -1, x < tw - 1 ? k + 1 : -1, y > 0 ? k - tw : -1, y < th - 1 ? k + tw : -1];
                for (const q of nb) if (q >= 0 && mask[q] && !seen[q]) { seen[q] = 1; stack.push(q); }
            }
            if (tiles.length < 6 || maxX - minX < 1 || maxY - minY < 1 || !n) continue;
            const flatFrac = flat / n;
            const isPhoto = colors.size >= SPARE_MIN_COLORS && flatFrac <= SPARE_MAX_FLAT;
            boxes.push([minX * T / w, minY * T / h, (maxX + 1 - minX) * T / w, (maxY + 1 - minY) * T / h]
                .map((v) => Math.round(v * 1000) / 1000).concat([colors.size, Math.round(flatFrac * 100) / 100, isPhoto]));
            if (!isPhoto) continue;
            anyPhoto = true;
            for (let y = Math.max(0, minY - 1); y <= Math.min(th - 1, maxY + 1); y++) {
                for (let x = Math.max(0, minX - 1); x <= Math.min(tw - 1, maxX + 1); x++) growZone[y * tw + x] = 1;
            }
            // 1 tile wider, so the edge of the photo is certainly included.
            for (const k of tiles) {
                const x = k % tw, y = (k - x) / tw;
                for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
                    const nx = x + dx, ny = y + dy;
                    if (nx >= 0 && ny >= 0 && nx < tw && ny < th) photo[ny * tw + nx] = 1;
                }
            }
        }
        if (!anyPhoto) return { alpha: null, boxes };

        // 4. Finish per pixel. The page background is exactly white (or black); a photo almost never is,
        //    not even in a light sky or a white shirt. So:
        //    a) grow from the photo tiles into everything that is not exactly background (light sky
        //       that failed the tile test, edges), and
        //    b) also keep exactly-white bits that lie entirely inside the photo (not reachable from the
        //       page edge).
        //    Everything reachable from the edge via exact white/black simply stays inverted.
        const isExactBg = (k) => {
            const i = k * 4, r = data[i], g = data[i + 1], b = data[i + 2];
            return (r >= 253 && g >= 253 && b >= 253) || (r <= 2 && g <= 2 && b <= 2);
        };
        const tileOf = (k) => { const x = k % w, y = (k - x) / w; return ((y / T) | 0) * tw + ((x / T) | 0); };
        const inPhotoTile = (k) => photo[tileOf(k)] === 1;
        const flood = (seedsFn, passFn, limit) => {
            const out = new Uint8Array(w * h);
            const st = [];
            let count = 0;
            seedsFn((k) => { if (!out[k] && passFn(k)) { out[k] = 1; count++; st.push(k); } });
            while (st.length) {
                const k = st.pop();
                const x = k % w, y = (k - x) / w;
                const nb = [x > 0 ? k - 1 : -1, x < w - 1 ? k + 1 : -1, y > 0 ? k - w : -1, y < h - 1 ? k + w : -1];
                for (const q of nb) {
                    if (q < 0 || out[q] || !passFn(q)) continue;
                    out[q] = 1; count++; st.push(q);
                    if (limit && count > limit) return null;
                }
            }
            return out;
        };
        let seedCount = 0;
        for (let k = 0; k < w * h; k++) if (inPhotoTile(k) && !isExactBg(k)) seedCount++;
        // Limit the growing: only right around the photo (not into a bar or logo of the
        // slide template), and with a non-white slide background not at all (then only the photo tiles).
        const grown = flood((add) => { for (let k = 0; k < w * h; k++) if (inPhotoTile(k)) add(k); },
            (k) => growZone[tileOf(k)] === 1 && !isExactBg(k), Math.max(seedCount * 2, w * h * 0.15)) || null;
        const reach = flood((add) => {
            for (let x = 0; x < w; x++) { add(x); add((h - 1) * w + x); }
            for (let y = 0; y < h; y++) { add(y * w); add(y * w + w - 1); }
        }, isExactBg, 0);

        const keep = new Uint8Array(w * h);
        for (let k = 0; k < w * h; k++) {
            keep[k] = (grown && grown[k]) || (inPhotoTile(k) && !reach[k]) ? 1 : 0;
        }
        // Light edge pixels (antialiasing of a cut-out photo on white) that border the
        // background are inverted anyway: otherwise you get a white fringe around the cutout.
        for (let pass = 0; pass < 2; pass++) {
            const drop = [];
            for (let k = 0; k < w * h; k++) {
                if (!keep[k]) continue;
                const i = k * 4;
                if (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2] < 180) continue;
                const x = k % w, y = (k - x) / w;
                if ((x > 0 && !keep[k - 1]) || (x < w - 1 && !keep[k + 1]) || (y > 0 && !keep[k - w]) || (y < h - 1 && !keep[k + w])) drop.push(k);
            }
            for (const k of drop) keep[k] = 0;
        }

        const alpha = new Uint8ClampedArray(w * h * 4);
        for (let k = 0; k < w * h; k++) if (keep[k]) alpha[k * 4 + 3] = 255;
        return { alpha: new ImageData(alpha, w, h), boxes };
    }

    function renderSpareOverlay(c) {
        const parent = c.parentElement;
        if (!parent || !c.width || !c.height || !c.offsetWidth) return;
        const w = Math.min(SPARE_SAMPLE_W, c.width);
        const h = Math.max(1, Math.round(c.height * w / c.width));
        if (!spareSampler) spareSampler = document.createElement('canvas');
        spareSampler.width = w; spareSampler.height = h;
        const sctx = spareSampler.getContext('2d', { willReadFrequently: true });
        let data;
        try {
            sctx.drawImage(c, 0, 0, w, h);
            data = sctx.getImageData(0, 0, w, h).data;
        } catch (e) { return; } // canvas not readable: then just invert it along

        // Signature: only recompute if the page really changed.
        let sig = c.width * 31 + c.height;
        for (let i = 0; i < data.length; i += 28) sig = (sig * 33 + data[i] + data[i + 1] * 3 + data[i + 2] * 7) | 0;
        if (c.__sctSpareSig === sig) return;
        c.__sctSpareSig = sig;

        let overlay = parent.querySelector(':scope > .sct-spare-overlay');
        const found = findPhotoMask(data, w, h);
        c.dataset.sctSpare = JSON.stringify(found.boxes);
        if (!spareImages) { if (found.alpha) imageTip(); return; }   // only looking for the tip
        if (!found.alpha) { if (overlay) overlay.remove(); return; }

        if (getComputedStyle(parent).position === 'static') parent.style.setProperty('position', 'relative', 'important');
        if (!overlay) {
            overlay = document.createElement('canvas');
            overlay.className = 'sct-spare-overlay';
            c.insertAdjacentElement('afterend', overlay);
        }
        overlay.__sctSrc = c;
        overlay.width = c.width;
        overlay.height = c.height;
        overlay.style.setProperty('left', c.offsetLeft + 'px', 'important');
        overlay.style.setProperty('top', c.offsetTop + 'px', 'important');
        overlay.style.width = c.offsetWidth + 'px';
        overlay.style.height = c.offsetHeight + 'px';

        // Copy the full page and cut away with the (upscaled, hence soft-edged) mask.
        if (!spareMaskCanvas) spareMaskCanvas = document.createElement('canvas');
        spareMaskCanvas.width = w; spareMaskCanvas.height = h;
        spareMaskCanvas.getContext('2d').putImageData(found.alpha, 0, 0);
        const octx = overlay.getContext('2d');
        octx.clearRect(0, 0, overlay.width, overlay.height);
        octx.globalCompositeOperation = 'source-over';
        octx.drawImage(c, 0, 0);
        octx.globalCompositeOperation = 'destination-in';
        octx.imageSmoothingEnabled = true;
        octx.drawImage(spareMaskCanvas, 0, 0, c.width, c.height);
        octx.globalCompositeOperation = 'source-over';
    }

    // Cheap (every tick): only check whether a page around view is new or changed size,
    // and then schedule an analysis. The heavy work happens in processSpareQueue.
    function scheduleSpareChecks() {
        if (!spareWanted()) return;
        document.querySelectorAll('.sct-spare-overlay').forEach((o) => {
            if (!o.__sctSrc || !o.__sctSrc.isConnected || o.previousElementSibling !== o.__sctSrc) o.remove();
        });
        const vh = window.innerHeight, now = performance.now();
        document.querySelectorAll('.Page.PageComponent canvas.pageContainer').forEach((c) => {
            if (!c.width || !c.height) return;
            const br = c.getBoundingClientRect();
            if (br.bottom < -vh || br.top > 2 * vh) return; // only pages in/around view
            const key = c.width + 'x' + c.height;
            if (c.__sctSpareKey === key) return;
            c.__sctSpareKey = key;
            c.__sctSpareDue = SPARE_DELAYS.map((d) => now + d);
            spareQueue.add(c);
        });
        processSpareQueue();
    }

    // Max 1 page at a time, never while scrolling, and preferably when the browser is idle.
    function processSpareQueue() {
        if (spareBusy || !spareQueue.size || !spareWanted()) return;
        const now = performance.now();
        if (now - lastScrollAt < SPARE_SCROLL_QUIET) { setTimeout(processSpareQueue, SPARE_SCROLL_QUIET); return; }
        let next = null;
        for (const c of spareQueue) {
            if (!c.isConnected) { spareQueue.delete(c); continue; }
            if (c.__sctSpareDue[0] <= now) { next = c; break; }
        }
        if (!next) return;
        spareBusy = true;
        const run = () => {
            spareBusy = false;
            if (!spareWanted()) return;
            next.__sctSpareDue.shift();
            if (!next.__sctSpareDue.length) spareQueue.delete(next);
            renderSpareOverlay(next);
            processSpareQueue();
        };
        if (typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: 1000 });
        else setTimeout(run, 0);
    }

    // ─── TEXT NOTES AND HIGHLIGHTS ON THE SLIDES ───
    // An item belongs to a page. Position, width (and height for highlights) and font size
    // are fractions of the page width/height, so they scale along with the zoom automatically.
    // Storage per document in localStorage (same stable key as the reading position).
    //   text:      {id, page, x, y, w, text, size, color, bold, bg}
    //   highlight: {id, type: 'mark', page, x, y, w, h, color}
    const NOTE_COLORS = ['#151515', '#f2f2f2', '#e53935', '#1e88e5', '#43a047', '#8e24aa', '#fb8c00'];
    const NOTE_BGS = ['none', 'paper', 'yellow'];
    const NOTE_BG_LABELS = { none: t('pdf_bgNone'), paper: t('pdf_bgPaper'), yellow: t('pdf_bgYellow') };
    const MARK_COLORS = ['#ffe100', '#6ee05a', '#ff6eb4', '#5abeff'];
    const MARK_ALPHA = 0.38;
    const NOTE_MIN_SIZE = 0.006;
    const NOTE_MAX_SIZE = 0.12;
    const BACKUP_APPS = ['sct-pdf-notes', 'leho-pdf-notes']; // leho- = backups of the old userscript
    const clampN = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
    const isMark = (n) => n && n.type === 'mark';

    let notes = null;
    let savedJson = null;   // what is in localStorage now: only real changes show "Saved"
    let selectedNoteId = null;
    let notesSaveTimer = 0;
    let markerMode = false;
    let notesHidden = false;
    let docFileName = '';         // received from the Canvas page (SCT_DOC_INFO)
    let docFileId = '';           // Canvas file id, idem: notes are mirrored under it for bulk download
    let noteStyle = { size: 0.018, color: 'auto', bold: false, bg: 'none' };
    let markColor = MARK_COLORS[0];
    try { Object.assign(noteStyle, JSON.parse(localStorage.getItem('sct_note_style')) || {}); } catch (e) {}
    try { markColor = MARK_COLORS.includes(localStorage.getItem('sct_mark_color')) ? localStorage.getItem('sct_mark_color') : markColor; } catch (e) {}

    function notesKey() {
        const k = getDocKey();
        return k ? k.replace(/^sct_pos_/, 'sct_notes_') : null;
    }

    function validItem(n) {
        return n && typeof n.id === 'string' && /^[\w-]+$/.test(n.id) && typeof n.page === 'number' &&
            typeof n.x === 'number' && typeof n.y === 'number' && typeof n.w === 'number';
    }

    function loadNotes() {
        if (notes) return notes;
        notes = [];
        const key = notesKey();
        if (!key) return notes;
        try {
            savedJson = localStorage.getItem(key);
            const v = JSON.parse(savedJson);
            if (Array.isArray(v)) notes = v.filter(validItem);
        } catch (e) {}
        reportNotesState();
        return notes;
    }

    // Small "✓ Saved" in the corner after a change (own element: the toast is used for undo messages).
    let savedTimer = 0;
    // Saving itself stays quick; the badge waits until you have stopped typing for a while.
    function showSaved() {
        clearTimeout(savedTimer);
        savedTimer = setTimeout(showSavedBadge, 2000);
    }
    function showSavedBadge() {
        let el = document.getElementById('sct-saved');
        if (!el) {
            if (!document.body) return;
            el = document.createElement('div');
            el.id = 'sct-saved';
            el.setAttribute('aria-live', 'polite');
            document.body.appendChild(el);
        }
        el.textContent = '✓ ' + t('pdf_saved');
        el.classList.add('show');
        clearTimeout(savedTimer);
        savedTimer = setTimeout(() => el.classList.remove('show'), 1500);
    }

    function keptItems() { return (notes || []).filter((n) => isMark(n) || (n.text || '').trim()); }

    // Copy of the notes in the extension's storage under the Canvas file id (via the bridge script), so
    // bulk download on the modules page can add them. The viewer's own copy stays in localStorage.
    function mirrorNotes() {
        if (!docFileId || !notesKey()) return;
        loadNotes();
        document.documentElement.dataset.sctMirror = JSON.stringify({ fileId: docFileId, items: keptItems() });
        document.dispatchEvent(new CustomEvent('sct:mirror'));
    }

    function saveNotesNow() {
        clearTimeout(notesSaveTimer);
        const key = notesKey();
        if (!key || !notes) return;
        try {
            const keep = keptItems();
            const json = keep.length ? JSON.stringify(keep) : null;
            if (json !== savedJson) {
                if (json) localStorage.setItem(key, json);
                else localStorage.removeItem(key);
                savedJson = json;
                mirrorNotes();
                showSaved();
            }
        } catch (e) { console.error('[Canvas Go] saving notes failed:', e); }
        reportNotesState();
        if (notesPanelOpen()) renderNotesPanel();
    }
    function queueSaveNotes() {
        clearTimeout(notesSaveTimer);
        notesSaveTimer = setTimeout(saveNotesNow, 300);
    }
    window.addEventListener('pagehide', saveNotesNow);

    // The Canvas page then lets the normal "Download" link produce the version with notes.
    function reportNotesState() {
        if (!notesOn) return;
        try { window.parent.postMessage({ type: 'SCT_NOTES_STATE', count: keptItems().length }, '*'); } catch (e) {}
    }

    function rememberNoteStyle(n) {
        noteStyle = { size: n.size, color: n.color, bold: n.bold, bg: n.bg };
        try { localStorage.setItem('sct_note_style', JSON.stringify(noteStyle)); } catch (e) {}
    }

    function pageEls() { return [...document.querySelectorAll('.Page.PageComponent')]; }
    function findNote(id) { return notes ? notes.find((n) => n.id === id) : null; }
    function noteEl(id) { return id ? document.querySelector('[data-note-id="' + id + '"]') : null; }
    function newId() { return 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

    function hexToRgba(hex, a) {
        const m = /^#([0-9a-f]{6})$/i.exec(hex || '');
        if (!m) return 'rgba(255, 225, 0, ' + a + ')';
        const v = parseInt(m[1], 16);
        return 'rgba(' + (v >> 16) + ', ' + ((v >> 8) & 255) + ', ' + (v & 255) + ', ' + a + ')';
    }

    // ─── notifications ───
    let toastTimer = 0;
    function toast(msg, ms) {
        let el = document.getElementById('sct-toast');
        if (!el) {
            if (!document.body) return;
            el = document.createElement('div');
            el.id = 'sct-toast';
            document.body.appendChild(el);
        }
        el.textContent = msg;
        el.classList.add('show');
        clearTimeout(toastTimer);
        if (ms !== 0) toastTimer = setTimeout(() => el.classList.remove('show'), ms || 2600);
    }

    // ─── ONE-TIME TIPS: first PDF (what the buttons do), first photo on a dark slide ───
    function seenTip(key) { try { return localStorage.getItem(key) === '1'; } catch (e) { return true; } }
    // Small balloon under `anchor` with an OK button; `marks` get a ring meanwhile (pulsing with `pulse`).
    // Returns false if seen before or another one is open.
    function callout(anchor, key, fill, marks = [anchor], pulse = false) {
        if (seenTip(key) || document.getElementById('sct-callout') || !document.body) return false;
        const box = document.createElement('div');
        box.id = 'sct-callout';
        box.setAttribute('role', 'dialog');
        fill(box);
        const ok = document.createElement('button');
        ok.type = 'button';
        ok.className = 'sct-callout-ok';
        ok.textContent = t('pdf_tipOk');
        box.appendChild(ok);
        document.body.appendChild(box);
        marks.forEach((m) => m.classList.add('sct-tip-ring', ...(pulse ? ['sct-tip-pulse'] : [])));
        const place = () => {
            const r = anchor.getBoundingClientRect();
            const left = Math.max(8, Math.min(r.left + r.width / 2 - box.offsetWidth / 2, innerWidth - box.offsetWidth - 8));
            box.style.top = r.bottom + 10 + 'px';
            box.style.left = left + 'px';
            box.style.setProperty('--sct-arrow', r.left + r.width / 2 - left + 'px');
        };
        place();
        let closed = false;
        const close = () => {
            if (closed) return;
            closed = true;
            box.remove();
            marks.forEach((m) => { m.classList.remove('sct-tip-ring', 'sct-tip-pulse', 'sct-tip-hl'); m.style.animationDelay = ''; });
            removeEventListener('resize', place);
            try { localStorage.setItem(key, '1'); } catch (e) {}
        };
        ok.addEventListener('click', close);
        // Using a marked button also counts as "got it": the ring goes, so its on/off state is visible again.
        marks.forEach((m) => m.addEventListener('click', close, { once: true }));
        addEventListener('resize', place);
        ok.focus({ preventScroll: true });
        return true;
    }

    function showIntro() {
        const g = document.getElementById('sct-custom-controls');
        if (!g) return;
        const tips = { 'sct-reset-zoom-btn': 'pdf_resetZoom', 'sct-dark-slides-btn': 'pdf_tipDark', 'sct-spare-images-btn': 'pdf_tipSpare',
            'sct-search-btn': 'pdf_search', 'sct-add-note-btn': 'pdf_addNote', 'sct-marker-btn': 'pdf_marker', 'sct-notes-btn': 'pdf_notesBtn' };
        const buttons = [...g.querySelectorAll('button[id]')].filter((b) => tips[b.id]);
        callout(g, 'sct_tip_intro', (box) => {
            box.innerHTML = '<h3></h3><ul></ul><p></p>';
            box.querySelector('h3').textContent = t('pdf_introTitle');
            buttons.forEach((b, n) => {
                const li = document.createElement('li');
                // List line and its button appear together, one after the other.
                li.style.animationDelay = b.style.animationDelay = 150 + n * 90 + 'ms';
                li.append(b.querySelector('svg').cloneNode(true), t(tips[b.id]));
                li.addEventListener('mouseenter', () => b.classList.add('sct-tip-hl'));
                li.addEventListener('mouseleave', () => b.classList.remove('sct-tip-hl'));
                box.querySelector('ul').appendChild(li);
            });
            box.querySelector('p').textContent = t('pdf_introZoom');
        }, buttons);
    }

    function imageTip() {
        const b = document.getElementById('sct-spare-images-btn');
        if (!b || !callout(b, 'sct_tip_images', (box) => {
            box.appendChild(Object.assign(document.createElement('p'), { textContent: t('pdf_imgTip') }));
        }, [b], true)) return;
        imgTipDone = true;
    }

    // Pass the page width on to the layer, so font-size (fraction) scales along with the zoom.
    const pageResizeObs = new ResizeObserver((entries) => {
        entries.forEach((en) => {
            const layer = en.target.querySelector(':scope > .sct-note-layer');
            if (layer) layer.style.setProperty('--sct-pw', en.target.clientWidth + 'px');
        });
        positionNoteMenu();
    });

    function noteLayer(page) {
        let layer = page.querySelector(':scope > .sct-note-layer');
        if (!layer) {
            if (getComputedStyle(page).position === 'static') page.style.position = 'relative';
            layer = document.createElement('div');
            layer.className = 'sct-note-layer';
            layer.style.setProperty('--sct-pw', page.clientWidth + 'px');
            page.appendChild(layer);
            pageResizeObs.observe(page);
        }
        return layer;
    }

    function applyNoteStyle(el, n) {
        el.style.left = (n.x * 100) + '%';
        el.style.top = (n.y * 100) + '%';
        el.style.width = (n.w * 100) + '%';
        if (isMark(n)) {
            el.style.height = (n.h * 100) + '%';
            el.style.background = hexToRgba(n.color, MARK_ALPHA);
            return;
        }
        el.style.fontSize = 'calc(var(--sct-pw, 1000px) * ' + n.size + ')';
        el.style.color = n.color && n.color !== 'auto' ? n.color : '';
        el.style.fontWeight = n.bold ? '700' : '';
        el.dataset.bg = n.bg || 'none';
    }

    function addCorners(el, n) {
        ['nw', 'ne', 'sw', 'se'].forEach((c) => {
            const h = document.createElement('div');
            h.className = 'sct-note-corner';
            h.dataset.corner = c;
            h.title = isMark(n) ? t('pdf_cornerMark') : t('pdf_cornerNote');
            h.addEventListener('pointerdown', (e) => startNoteDrag(e, n, el, 'corner', c));
            el.appendChild(h);
        });
    }

    // The viewer must not see anything of the mouse/keys inside a note (text selection, shortcuts).
    function shieldEvents(el) {
        ['mousedown', 'click', 'dblclick', 'pointerup', 'mouseup'].forEach((type) => el.addEventListener(type, (e) => e.stopPropagation()));
    }

    function buildMark(n) {
        const el = document.createElement('div');
        el.className = 'sct-mark';
        el.dataset.noteId = n.id;
        el.title = t('pdf_markMove');
        shieldEvents(el);
        el.addEventListener('pointerdown', (e) => {
            if (e.target !== el) return;       // corners have their own handler
            startNoteDrag(e, n, el, 'move');
        });
        addCorners(el, n);
        applyNoteStyle(el, n);
        return el;
    }

    function buildNote(n) {
        if (isMark(n)) return buildMark(n);
        const el = document.createElement('div');
        el.className = 'sct-note';
        el.dataset.noteId = n.id;

        const grip = document.createElement('div');
        grip.className = 'sct-note-grip';
        grip.title = t('pdf_gripMove');

        const body = document.createElement('div');
        body.className = 'sct-note-text';
        body.dataset.placeholder = t('pdf_typeHere');
        body.spellcheck = false;
        try { body.contentEditable = 'plaintext-only'; } catch (e) {}
        if (body.contentEditable !== 'plaintext-only') body.contentEditable = 'true';
        body.textContent = n.text || '';

        const resize = document.createElement('div');
        resize.className = 'sct-note-resize';
        resize.title = t('pdf_resizeWidth');

        el.append(grip, body, resize);
        addCorners(el, n);
        applyNoteStyle(el, n);

        shieldEvents(el);
        el.addEventListener('pointerdown', (e) => { e.stopPropagation(); selectNote(n.id); });
        grip.addEventListener('pointerdown', (e) => startNoteDrag(e, n, el, 'move'));
        resize.addEventListener('pointerdown', (e) => startNoteDrag(e, n, el, 'width'));

        body.addEventListener('focus', () => selectNote(n.id));
        body.addEventListener('input', () => {
            n.text = body.innerText;
            queueSaveNotes();
            positionNoteMenu();
        });
        body.addEventListener('blur', () => { n.text = body.innerText; saveNotesNow(); });
        body.addEventListener('paste', (e) => {
            if (body.contentEditable === 'plaintext-only') return;
            e.preventDefault();
            document.execCommand('insertText', false, (e.clipboardData || window.clipboardData).getData('text/plain'));
        });
        ['keyup', 'keypress'].forEach((type) => body.addEventListener(type, (e) => e.stopPropagation()));
        body.addEventListener('keydown', (e) => {
            e.stopPropagation();
            const mod = e.ctrlKey || e.metaKey;
            if (e.key === 'Escape') { e.preventDefault(); body.blur(); deselectNote(); }
            else if (mod && (e.key === 'b' || e.key === 'B')) { e.preventDefault(); noteAction('bold'); }
            else if (mod && (e.key === '+' || e.key === '=')) { e.preventDefault(); noteAction('bigger'); }
            else if (mod && (e.key === '-' || e.key === '_')) { e.preventDefault(); noteAction('smaller'); }
        });
        return el;
    }

    // Adds missing items to their page. Existing ones are not rebuilt (focus stays).
    // Also runs from tick(): when the viewer re-renders a page, the layer comes back.
    function renderNotes() {
        loadNotes();
        if (!notes.length) return;
        const pages = pageEls();
        notes.forEach((n) => {
            const page = pages[n.page];
            if (!page || page.querySelector('[data-note-id="' + n.id + '"]')) return;
            noteLayer(page).appendChild(buildNote(n));
        });
    }

    function setNotesHidden(hide) {
        notesHidden = hide;
        if (hide) deselectNote();
        document.documentElement.classList.toggle('sct-notes-hidden', hide);
        const b = document.getElementById('sct-np-eye');
        if (b) {
            b.classList.toggle('active', !hide);
            b.textContent = hide ? t('pdf_show') : t('pdf_hide');
            b.title = hide ? t('pdf_showTitle') : t('pdf_hideTitle');
        }
        if (hide) toast(t('pdf_hiddenToast'));
    }

    // New text box. Without a position: middle of the visible part of the current slide.
    function addNote(pageIdx, fx, fy) {
        loadNotes();
        if (!notesKey()) return;
        const pages = pageEls();
        if (!pages.length) return;
        if (notesHidden) setNotesHidden(false);
        setMarkerMode(false);
        const w = 0.3;
        let x, y;
        if (typeof pageIdx === 'number') {
            x = clampN(fx, 0, 1 - w);
            y = clampN(fy - 0.02, 0, 0.95);
        } else {
            const sc = getScroller();
            if (!sc) return;
            pageIdx = currentPageIndex(sc, pages);
            const pr = pages[pageIdx].getBoundingClientRect();
            const sr = scrollerRect(sc);
            const visTop = Math.max(pr.top, sr.top + 45), visBot = Math.min(pr.bottom, sr.top + sc.clientHeight);
            const visLeft = Math.max(pr.left, sr.left), visRight = Math.min(pr.right, sr.left + sc.clientWidth);
            x = clampN(((visLeft + visRight) / 2 - pr.left) / pr.width - w / 2, 0, 1 - w);
            y = clampN(((visTop + visBot) / 2 - pr.top) / pr.height - 0.03, 0.02, 0.95);
        }
        const n = { id: newId(), page: pageIdx, x, y, w, text: '', size: noteStyle.size, color: noteStyle.color, bold: noteStyle.bold, bg: noteStyle.bg };
        notes.push(n);
        renderNotes();
        selectNote(n.id);
        const el = noteEl(n.id);
        if (el) el.querySelector('.sct-note-text').focus();
    }

    let lastRemoved = null;       // for Ctrl+Z
    function removeNote(id, silent) {
        if (!notes) return;
        const gone = findNote(id);
        if (gone && !silent && (isMark(gone) || (gone.text || '').trim())) {
            lastRemoved = gone;
            toast(t('pdf_removedToast', { kind: isMark(gone) ? t('pdf_mark') : t('pdf_note') }), 4000);
        }
        notes = notes.filter((n) => n.id !== id);
        const el = noteEl(id);
        if (el) el.remove();
        if (selectedNoteId === id) selectedNoteId = null;
        updateNoteMenu();
        saveNotesNow();
    }

    function pruneEmpty(id) {
        const n = findNote(id);
        if (n && !isMark(n) && !(n.text || '').trim()) removeNote(id, true);
    }

    function undoRemove() {
        if (!lastRemoved) return;
        loadNotes();
        const n = lastRemoved;
        lastRemoved = null;
        notes.push(n);
        renderNotes();
        saveNotesNow();
        selectNote(n.id);
        toast(t('pdf_restoredToast', { kind: isMark(n) ? t('pdf_mark') : t('pdf_note') }));
    }

    function selectNote(id) {
        if (selectedNoteId === id) { updateNoteMenu(); return; }
        const prev = selectedNoteId;
        selectedNoteId = id;
        document.querySelectorAll('.sct-note-selected').forEach((el) => el.classList.remove('sct-note-selected'));
        const el = noteEl(id);
        if (el) el.classList.add('sct-note-selected');
        if (prev) pruneEmpty(prev);
        updateNoteMenu();
    }

    function deselectNote() {
        const prev = selectedNoteId;
        if (!prev) return;
        selectedNoteId = null;
        const el = noteEl(prev);
        if (el) {
            el.classList.remove('sct-note-selected');
            const body = el.querySelector('.sct-note-text');
            if (body && document.activeElement === body) body.blur();
        }
        pruneEmpty(prev);
        updateNoteMenu();
    }

    function insideNoteUi(target) {
        return !!(target && target.closest && target.closest('.sct-note, .sct-mark, #sct-note-menu, #sct-notes-panel, #sct-custom-controls'));
    }

    if (notesOn) {
        // Click outside a note and outside the menu = deselect
        document.addEventListener('pointerdown', (e) => {
            if (selectedNoteId && !insideNoteUi(e.target)) deselectNote();
        }, true);

        // Double-click on an empty spot of a slide = text box at that spot. Double-clicking on a word
        // (text-layer span) still just selects the word.
        document.addEventListener('dblclick', (e) => {
            if (markerMode || insideNoteUi(e.target)) return;
            const page = e.target.closest && e.target.closest('.Page.PageComponent');
            if (!page) return;
            if (e.target.tagName === 'SPAN' && e.target.closest('[class*="TextLayer"]')) return;
            const pr = page.getBoundingClientRect();
            const sel = window.getSelection && window.getSelection();
            if (sel) sel.removeAllRanges();
            addNote(pageEls().indexOf(page), (e.clientX - pr.left) / pr.width, (e.clientY - pr.top) / pr.height);
        }, true);

        // Highlighter: dragging on a slide draws a highlight
        document.addEventListener('pointerdown', (e) => {
            if (!markerMode || e.button !== 0 || insideNoteUi(e.target)) return;
            const page = e.target.closest && e.target.closest('.Page.PageComponent');
            if (!page || !notesKey()) return;
            e.preventDefault();
            e.stopPropagation();
            loadNotes();
            const pr = page.getBoundingClientRect();
            const fx0 = (e.clientX - pr.left) / pr.width, fy0 = (e.clientY - pr.top) / pr.height;
            const n = { id: newId(), type: 'mark', page: pageEls().indexOf(page), x: fx0, y: fy0, w: 0, h: 0, color: markColor };
            const el = buildMark(n);
            noteLayer(page).appendChild(el);
            const move = (ev) => {
                const fx = clampN((ev.clientX - pr.left) / pr.width, 0, 1), fy = clampN((ev.clientY - pr.top) / pr.height, 0, 1);
                n.x = Math.min(fx0, fx); n.y = Math.min(fy0, fy);
                n.w = Math.abs(fx - fx0); n.h = Math.abs(fy - fy0);
                applyNoteStyle(el, n);
            };
            const up = () => {
                window.removeEventListener('pointermove', move, true);
                window.removeEventListener('pointerup', up, true);
                if (n.w * pr.width < 6 || n.h * pr.height < 4) { el.remove(); return; }   // just a click
                notes.push(n);
                saveNotesNow();
            };
            window.addEventListener('pointermove', move, true);
            window.addEventListener('pointerup', up, true);
        }, true);
        // Don't start text selection while highlighting
        document.addEventListener('mousedown', (e) => {
            if (markerMode && !insideNoteUi(e.target) && e.target.closest && e.target.closest('.Page.PageComponent')) e.preventDefault();
        }, true);
    }

    function setMarkerMode(on) {
        markerMode = on;
        if (on) { deselectNote(); if (notesHidden) setNotesHidden(false); }
        document.documentElement.classList.toggle('sct-marker-mode', on);
        const b = document.getElementById('sct-marker-btn');
        if (b) b.classList.toggle('active', on);
    }

    // ─── dragging: move, width, corners ───
    // mode 'move' | 'width' (text box width only) | 'corner' (text box: everything scales along incl.
    // font size; highlight: free width/height).
    function startNoteDrag(e, n, el, mode, corner) {
        if (e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        selectNote(n.id);
        const page = el.closest('.Page.PageComponent');
        if (!page) return;
        const pr = page.getBoundingClientRect();
        const er = el.getBoundingClientRect();
        const startX = e.clientX, startY = e.clientY;
        const grabX = startX - er.left, grabY = startY - er.top;
        const o = { x: n.x, y: n.y, w: n.w, h: n.h, size: n.size, hFrac: er.height / pr.height };
        const sx = corner && corner[1] === 'e' ? 1 : -1;      // direction of the corner
        const sy = corner && corner[0] === 's' ? 1 : -1;
        const target = e.currentTarget;
        try { target.setPointerCapture(e.pointerId); } catch (_) {}
        el.classList.add('sct-note-dragging');
        let cur = page;

        const move = (ev) => {
            const dxPx = ev.clientX - startX, dyPx = ev.clientY - startY;
            const dx = dxPx / pr.width, dy = dyPx / pr.height;
            if (mode === 'move') {
                // Over another slide: the item moves there right away, so you see where it lands.
                const pages = pageEls();
                const over = pages.find((p) => {
                    const b = p.getBoundingClientRect();
                    return ev.clientX >= b.left && ev.clientX <= b.right && ev.clientY >= b.top && ev.clientY <= b.bottom;
                });
                if (over && over !== cur) { cur = over; n.page = pages.indexOf(over); noteLayer(over).appendChild(el); }
                const r = cur.getBoundingClientRect();
                const hFrac = Math.min(0.98, el.offsetHeight / r.height);
                n.x = clampN((ev.clientX - grabX - r.left) / r.width, 0, 1 - Math.min(n.w, 1));
                n.y = clampN((ev.clientY - grabY - r.top) / r.height, 0, 1 - hFrac);
            } else if (mode === 'width') {
                n.w = clampN(o.w + dx, 0.05, 1 - n.x);
            } else if (isMark(n)) {
                if (sx > 0) n.w = clampN(o.w + dx, 0.01, 1 - o.x);
                else { const nx = clampN(o.x + dx, 0, o.x + o.w - 0.01); n.w = o.w + (o.x - nx); n.x = nx; }
                if (sy > 0) n.h = clampN(o.h + dy, 0.01, 1 - o.y);
                else { const ny = clampN(o.y + dy, 0, o.y + o.h - 0.01); n.h = o.h + (o.y - ny); n.y = ny; }
            } else {
                // Scale factor from the movement along the corner's diagonal
                const wPx = o.w * pr.width, hPx = o.hFrac * pr.height;
                let f = (wPx + hPx + sx * dxPx + sy * dyPx) / (wPx + hPx);
                f = clampN(f, Math.max(NOTE_MIN_SIZE / o.size, 0.05 / o.w), Math.min(NOTE_MAX_SIZE / o.size, 1 / o.w));
                n.size = round4(o.size * f);
                n.w = o.w * f;
                n.x = sx > 0 ? o.x : o.x + o.w - n.w;
                n.y = sy > 0 ? o.y : o.y + o.hFrac * (1 - f);
                n.x = clampN(n.x, 0, 1 - n.w);
                n.y = clampN(n.y, 0, 0.98);
            }
            applyNoteStyle(el, n);
            if (mode === 'corner' && !isMark(n)) updateNoteMenu(); else positionNoteMenu();
        };
        const up = (ev) => {
            window.removeEventListener('pointermove', move, true);
            window.removeEventListener('pointerup', up, true);
            window.removeEventListener('pointercancel', up, true);
            el.classList.remove('sct-note-dragging');
            saveNotesNow();
            positionNoteMenu();
        };
        // On window: moving the item to another slide's layer drops the pointer capture on it.
        window.addEventListener('pointermove', move, true);
        window.addEventListener('pointerup', up, true);
        window.addEventListener('pointercancel', up, true);
    }

    function noteAction(act, val) {
        const n = findNote(selectedNoteId);
        if (!n) return;
        if (act === 'delete') { removeNote(n.id); return; }
        if (isMark(n)) {
            if (act === 'mark-color' && MARK_COLORS.includes(val)) {
                n.color = markColor = val;
                try { localStorage.setItem('sct_mark_color', val); } catch (e) {}
            }
        } else {
            if (act === 'smaller' || act === 'bigger') {
                const step = n.size < 0.03 ? 0.002 : 0.005;
                const old = n.size;
                n.size = clampN(round4(n.size + (act === 'bigger' ? step : -step)), NOTE_MIN_SIZE, NOTE_MAX_SIZE);
                // Grow the box with the text (like the corner handle), so lines don't wrap further down.
                n.w = clampN(round4(n.w * n.size / old), 0.05, 1 - n.x);
            } else if (act === 'bold') n.bold = !n.bold;
            else if (act === 'color') n.color = NOTE_COLORS.includes(val) ? val : 'auto';
            else if (act === 'bg') n.bg = NOTE_BGS.includes(val) ? val : 'none';
            rememberNoteStyle(n);
        }
        const el = noteEl(n.id);
        if (el) applyNoteStyle(el, n);
        queueSaveNotes();
        updateNoteMenu();
    }

    function injectNoteMenu() {
        if (document.getElementById('sct-note-menu') || !document.body) return;
        const m = document.createElement('div');
        m.id = 'sct-note-menu';
        const swatch = (act, val, fill, title) =>
            '<button type="button" class="sct-nm-swatch" data-act="' + act + '" data-val="' + val + '" title="' + title + '"><i style="background:' + fill + '"></i></button>';
        const colors = NOTE_COLORS.map((c) => swatch('color', c, c,
            c === '#151515' ? t('pdf_colorBlack') : c === '#f2f2f2' ? t('pdf_colorWhite') : t('pdf_color'))).join('');
        const bgs = NOTE_BGS.map((b) => swatch('bg', b,
            b === 'yellow' ? '#fff3a0' : b === 'paper' ? '#ffffff' : 'transparent', NOTE_BG_LABELS[b])).join('');
        const marks = MARK_COLORS.map((c) => swatch('mark-color', c, c, t('pdf_markColor'))).join('');
        m.innerHTML =
            '<span class="sct-nm-group" data-for="text">' +
                '<button type="button" data-act="smaller" title="' + t('pdf_smaller') + '">A−</button>' +
                '<span class="sct-nm-size" title="' + t('pdf_size') + '"></span>' +
                '<button type="button" data-act="bigger" title="' + t('pdf_bigger') + '">A+</button>' +
                '<span class="sct-nm-sep"></span>' +
                '<button type="button" data-act="bold" title="' + t('pdf_bold') + '">B</button>' +
                '<span class="sct-nm-sep"></span>' + colors +
                '<span class="sct-nm-sep"></span><span class="sct-nm-label">' + t('pdf_background') + '</span>' + bgs +
            '</span>' +
            '<span class="sct-nm-group" data-for="mark">' + marks + '</span>' +
            '<span class="sct-nm-sep"></span>' +
            '<button type="button" data-act="delete" title="' + t('pdf_delete') + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg></button>';
        // Clicking in the menu must not take focus out of the text box.
        m.addEventListener('mousedown', (e) => e.preventDefault());
        m.addEventListener('pointerdown', (e) => e.stopPropagation());
        m.addEventListener('click', (e) => {
            e.stopPropagation();
            const b = e.target.closest('button[data-act]');
            if (b) noteAction(b.dataset.act, b.dataset.val);
        });
        document.body.appendChild(m);
    }

    function updateNoteMenu() {
        const m = document.getElementById('sct-note-menu');
        if (!m) return;
        const n = findNote(selectedNoteId);
        if (!n) { m.classList.remove('open'); return; }
        m.dataset.kind = isMark(n) ? 'mark' : 'text';
        if (isMark(n)) {
            m.querySelectorAll('[data-act="mark-color"]').forEach((b) => b.classList.toggle('active', b.dataset.val === n.color));
        } else {
            m.querySelector('.sct-nm-size').textContent = Math.round(n.size * 1000);
            m.querySelector('[data-act="bold"]').classList.toggle('active', !!n.bold);
            // Older notes and new ones default to 'auto' (black, white on dark slides): mark the colour it shows.
            const color = n.color && n.color !== 'auto' ? n.color
                : document.documentElement.classList.contains('sct-dark-slides-mode') ? '#f2f2f2' : '#151515';
            m.querySelectorAll('[data-act="color"]').forEach((b) => b.classList.toggle('active', b.dataset.val === color));
            m.querySelectorAll('[data-act="bg"]').forEach((b) => b.classList.toggle('active', b.dataset.val === (n.bg || 'none')));
        }
        m.classList.add('open');
        positionNoteMenu();
    }

    let noteMenuQueued = false;
    function queueNoteMenu() {
        if (noteMenuQueued) return;
        noteMenuQueued = true;
        requestAnimationFrame(() => { noteMenuQueued = false; positionNoteMenu(); });
    }

    function positionNoteMenu() {
        const m = document.getElementById('sct-note-menu');
        if (!m || !m.classList.contains('open')) return;
        const el = noteEl(selectedNoteId);
        if (!el) { m.classList.remove('open'); return; }
        const r = el.getBoundingClientRect();
        m.classList.toggle('offscreen', r.bottom < 45 || r.top > window.innerHeight);
        const mw = m.offsetWidth, mh = m.offsetHeight;
        let top = r.top - mh - 24;               // above the drag bar/corners
        if (top < 46) top = r.bottom + 12;       // no room under the toolbar: put it below
        m.style.top = Math.min(top, window.innerHeight - mh - 8) + 'px';
        m.style.left = clampN(r.left, 8, Math.max(8, window.innerWidth - mw - 8)) + 'px';
    }
    window.addEventListener('resize', queueNoteMenu);

    // ─── notes panel: list, hide, download, export/import ───
    function notesPanelOpen() {
        const p = document.getElementById('sct-notes-panel');
        return !!(p && p.classList.contains('open'));
    }

    function injectNotesPanel() {
        if (document.getElementById('sct-notes-panel') || !document.body) return;
        const p = document.createElement('div');
        p.id = 'sct-notes-panel';
        p.innerHTML =
            '<div class="sct-np-head"><span></span>' +
                '<button type="button" id="sct-np-eye" class="active"></button></div>' +
            '<div class="sct-np-list"></div>' +
            '<div class="sct-np-actions">' +
                '<button type="button" class="sct-np-wide" data-np="pdf"></button>' +
                '<button type="button" data-np="export"></button>' +
                '<button type="button" data-np="import"></button>' +
            '</div>';
        const eye = p.querySelector('#sct-np-eye');
        eye.textContent = t('pdf_hide');
        eye.title = t('pdf_hideTitle');
        [['pdf', 'pdf_downloadNotes', 'pdf_downloadNotesTitle'], ['export', 'pdf_backup', 'pdf_backupTitle'], ['import', 'pdf_restore', 'pdf_restoreTitle']].forEach(([np, label, title]) => {
            const b = p.querySelector('[data-np="' + np + '"]');
            b.textContent = t(label);
            b.title = t(title);
        });
        p.addEventListener('pointerdown', (e) => e.stopPropagation());
        p.addEventListener('mousedown', (e) => e.stopPropagation());
        p.addEventListener('click', (e) => {
            e.stopPropagation();
            const item = e.target.closest('.sct-np-item');
            if (item) { jumpToNote(item.dataset.id); return; }
            if (e.target.closest('#sct-np-eye')) { setNotesHidden(!notesHidden); return; }
            const b = e.target.closest('button[data-np]');
            if (!b) return;
            if (b.dataset.np === 'pdf') downloadWithNotes();
            else if (b.dataset.np === 'export') exportNotes();
            else if (b.dataset.np === 'import') importNotes();
        });
        document.body.appendChild(p);
    }

    function toggleNotesPanel(force) {
        const p = document.getElementById('sct-notes-panel');
        if (!p) return;
        const open = force !== undefined ? force : !p.classList.contains('open');
        if (open && searchOpen) toggleSearch(false);
        p.classList.toggle('open', open);
        const b = document.getElementById('sct-notes-btn');
        if (b) b.classList.toggle('active', open);
        if (open) renderNotesPanel();
    }

    function renderNotesPanel() {
        const p = document.getElementById('sct-notes-panel');
        if (!p) return;
        loadNotes();
        const items = keptItems().slice().sort((a, b) => a.page - b.page || a.y - b.y || a.x - b.x);
        const texts = items.filter((n) => !isMark(n)).length;
        p.querySelector('.sct-np-head span').textContent = t('pdf_notesCount', { t: texts, m: items.length - texts });
        const list = p.querySelector('.sct-np-list');
        list.textContent = '';
        if (!items.length) {
            const e = document.createElement('div');
            e.className = 'sct-np-empty';
            e.textContent = t('pdf_notesEmpty');
            list.appendChild(e);
            return;
        }
        items.forEach((n) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'sct-np-item';
            b.dataset.id = n.id;
            const pg = document.createElement('b');
            pg.textContent = t('pdf_slide', { n: n.page + 1 });
            const s = document.createElement('span');
            s.textContent = isMark(n) ? t('pdf_mark') : n.text.trim().replace(/\s+/g, ' ');
            b.append(pg, s);
            if (isMark(n)) {
                const sw = document.createElement('i');
                sw.style.background = n.color;
                b.appendChild(sw);
            }
            list.appendChild(b);
        });
    }

    function jumpToNote(id) {
        const n = findNote(id);
        if (!n) return;
        if (notesHidden) setNotesHidden(false);
        renderNotes();
        const el = noteEl(id), sc = getScroller();
        if (!el || !sc) return;
        const r = el.getBoundingClientRect(), sr = scrollerRect(sc);
        const top = sc.scrollTop + (r.top - sr.top) - sc.clientHeight / 3;
        if (typeof sc.scrollTo === 'function') sc.scrollTo({ top, behavior: 'smooth' });
        else sc.scrollTop = top;
        selectNote(id);
        el.classList.remove('sct-note-flash');
        void el.offsetWidth;
        el.classList.add('sct-note-flash');
        setTimeout(() => el.classList.remove('sct-note-flash'), 1900);
    }

    function triggerDownload(blob, name) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = name;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
    }

    // Backup of the notes of ALL PDFs (per document key), handy for transferring.
    function exportNotes() {
        saveNotesNow();
        const docs = {};
        try {
            for (let i = 0; i < localStorage.length; i++) {
                const k = localStorage.key(i);
                if (!k || !k.startsWith('sct_notes_')) continue;
                const v = JSON.parse(localStorage.getItem(k));
                if (Array.isArray(v) && v.length) docs[k.slice('sct_notes_'.length)] = v;
            }
        } catch (e) {}
        const count = Object.values(docs).reduce((s, v) => s + v.length, 0);
        if (!count) { toast(t('pdf_backupEmpty')); return; }
        const data = { app: BACKUP_APPS[0], version: 1, exported: new Date().toISOString(), docs };
        triggerDownload(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }),
            t('pdf_backupFile') + '-' + new Date().toISOString().slice(0, 10) + '.json');
        toast(t('pdf_backupDone', { c: count, d: Object.keys(docs).length }));
    }

    function importNotes() {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.json,application/json';
        input.addEventListener('change', async () => {
            const file = input.files && input.files[0];
            if (!file) return;
            try {
                const data = JSON.parse(await file.text());
                if (!data || !BACKUP_APPS.includes(data.app) || typeof data.docs !== 'object') throw new Error(t('pdf_restoreBadFile'));
                saveNotesNow();
                let added = 0;
                Object.keys(data.docs).forEach((docId) => {
                    if (!/^[\w-]+$/.test(docId) || !Array.isArray(data.docs[docId])) return;
                    const key = 'sct_notes_' + docId;
                    let cur = [];
                    try { cur = JSON.parse(localStorage.getItem(key)) || []; } catch (e) {}
                    const ids = new Set(cur.map((n) => n.id));
                    data.docs[docId].filter(validItem).forEach((n) => { if (!ids.has(n.id)) { cur.push(n); added++; } });
                    localStorage.setItem(key, JSON.stringify(cur));
                });
                notes = null;                 // reload the current PDF
                renderNotes();
                renderNotesPanel();
                reportNotesState();
                toast(added ? t('pdf_restoreDone', { n: added }) : t('pdf_restoreNothing'));
            } catch (e) {
                toast(t('pdf_restoreFailed', { e: e.message }), 4000);
            }
        });
        input.click();
    }

    // ─── DOWNLOAD PDF WITH NOTES ───
    // Takes the original PDF from the viewer (pdf.js) and draws the text boxes/highlights onto it with
    // pdf-lib. pdf-lib ships with the extension and is only loaded when you actually use this.
    let pdfLibPromise = null;
    function loadPdfLib() {
        if (window.PDFLib) return Promise.resolve(window.PDFLib);
        if (pdfLibPromise) return pdfLibPromise;
        pdfLibPromise = new Promise((resolve, reject) => {
            const s = document.createElement('script');
            s.src = cfg.pdfLibUrl;
            s.onload = () => window.PDFLib ? resolve(window.PDFLib) : reject(new Error(t('pdf_libFailed')));
            s.onerror = () => { pdfLibPromise = null; reject(new Error(t('pdf_libFailed'))); };
            document.head.appendChild(s);
        });
        return pdfLibPromise;
    }

    function pdfFileName() {
        const base = (docFileName || 'document').replace(/\.pdf$/i, '').replace(/[\\/:*?"<>|]+/g, '_');
        return base + ' ' + t('pdf_withNotesSuffix') + '.pdf';
    }

    let downloadBusy = false;
    async function downloadWithNotes() {
        if (downloadBusy) return;
        saveNotesNow();
        const items = keptItems();
        const store = getStore();
        const pdfDoc = store && store.getState().document.pdfDocument;
        if (!pdfDoc) { toast(t('pdf_notLoaded')); return; }
        downloadBusy = true;
        toast(t('pdf_making'), 0);
        try {
            const PDFLib = await loadPdfLib();
            const out = await drawNotes(PDFLib, await pdfDoc.getData(), items);
            triggerDownload(new Blob([out], { type: 'application/pdf' }), pdfFileName());
            toast(items.length ? t('pdf_downloaded', { n: items.length }) : t('pdf_downloadedNone'));
        } catch (e) {
            console.error('[Canvas Go] download with notes failed:', e);
            toast(t('pdf_downloadFailed', { e: e.message }), 5000);
        } finally {
            downloadBusy = false;
        }
    }

    // ─── TOOLBAR BUTTONS ───
    function findNav() {
        return document.querySelector('nav.ViewerControls, .ViewerControls, header, [role="banner"]');
    }

    const ICONS = {
        reset: '<path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/><circle cx="12" cy="12" r="2.5"/>',
        dark: '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>',
        image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/>',
        search: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
        text: '<polyline points="4 7 4 4 20 4 20 7"/><line x1="9" y1="20" x2="15" y2="20"/><line x1="12" y1="4" x2="12" y2="20"/>',
        marker: '<path d="M9 11l-6 6v3h9l3-3"/><path d="M22 12l-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/>',
        list: '<line x1="9" y1="6" x2="20" y2="6"/><line x1="9" y1="12" x2="20" y2="12"/><line x1="9" y1="18" x2="20" y2="18"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>',
    };

    function toolbarButton(id, title, icon, onClick, active) {
        const b = document.createElement('button');
        b.type = 'button';
        b.id = id;
        b.className = 'sct-custom-btn' + (active ? ' active' : '');
        b.title = title;
        b.setAttribute('aria-label', title);
        b.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + ICONS[icon] + '</svg>';
        b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); onClick(); });
        return b;
    }

    function injectCustomButtons() {
        if (document.getElementById('sct-custom-controls')) return;
        const nav = findNav();
        if (!nav) return;
        const ic = nav.querySelector(':scope > div') || nav;
        const g = document.createElement('div');
        g.id = 'sct-custom-controls';
        g.style.cssText = 'display:inline-flex!important;align-items:center!important;';

        g.appendChild(toolbarButton('sct-reset-zoom-btn', t('pdf_resetZoom'), 'reset', resetZoom));
        if (darkToolOn) g.appendChild(toolbarButton('sct-dark-slides-btn', darkSlidesActive ? t('pdf_darkOff') : t('pdf_darkOn'), 'dark',
            () => setDarkSlides(!darkSlidesActive, true), darkSlidesActive));
        if (spareOn) g.appendChild(toolbarButton('sct-spare-images-btn', spareImages ? t('pdf_spareOn') : t('pdf_spareOff'), 'image',
            () => setSpareImages(!spareImages), spareImages));
        if (searchOn) g.appendChild(toolbarButton('sct-search-btn', t('pdf_search'), 'search', () => toggleSearch()));
        if (notesOn) {
            const tb = toolbarButton('sct-add-note-btn', t('pdf_addNote'), 'text', () => addNote());
            // block mousedown: otherwise a new text box immediately loses focus
            tb.addEventListener('mousedown', (e) => e.preventDefault());
            g.appendChild(tb);
            g.appendChild(toolbarButton('sct-marker-btn', t('pdf_marker'), 'marker', () => setMarkerMode(!markerMode), markerMode));
            g.appendChild(toolbarButton('sct-notes-btn', t('pdf_notesBtn'), 'list', () => toggleNotesPanel()));
        }

        ic.appendChild(g);
        setTimeout(showIntro, 800);
    }

    function makeNavBarSticky() {
        const nav = findNav();
        if (!nav || nav.dataset.sctSticky === '1') return;
        nav.dataset.sctSticky = '1';
        let p = nav.parentElement;
        while (p && p !== document.body && p !== document.documentElement) {
            const cs = window.getComputedStyle(p);
            if (cs.overflowY === 'hidden' || cs.overflow === 'hidden') p.style.setProperty('overflow', 'visible', 'important');
            p = p.parentElement;
        }
    }

    // Take over the viewer's zoom buttons. At window level in the capture phase:
    // survives a re-rendered toolbar and runs before the viewer's own handlers.
    // The buttons have no fixed class/id; the viewer follows the browser language, so
    // we recognize the title in multiple languages.
    const ZOOM_IN_RE = /zoom\s*in|inzoomen|vergr[öo](ß|ss)ern|zoom avant|agrandir|acercar|ampliar/i;
    const ZOOM_OUT_RE = /zoom\s*out|uitzoomen|verkleinern|zoom arri[eè]re|r[ée]duire|alejar|reducir/i;
    function zoomButtonKind(target) {
        const btn = target && target.closest ? target.closest('button') : null;
        if (!btn) return null;
        const label = btn.getAttribute('title') || btn.getAttribute('aria-label') || '';
        if (ZOOM_IN_RE.test(label)) return 'in';
        if (ZOOM_OUT_RE.test(label)) return 'out';
        return null;
    }

    window.addEventListener('click', (e) => {
        const kind = zoomButtonKind(e.target);
        if (!kind) return;
        e.stopImmediatePropagation();
        e.preventDefault();
        zoomBy(kind === 'in' ? BUTTON_FACTOR : 1 / BUTTON_FACTOR, null);
    }, true);

    // The viewer disables zoom buttons at its own min/max; we decide that ourselves.
    function keepButtonsEnabled() {
        document.querySelectorAll('button[disabled], button[aria-disabled="true"]').forEach((b) => {
            const label = b.getAttribute('title') || b.getAttribute('aria-label') || '';
            if (ZOOM_IN_RE.test(label) || ZOOM_OUT_RE.test(label)) {
                b.removeAttribute('disabled');
                b.setAttribute('aria-disabled', 'false');
                b.style.opacity = '1';
            }
        });
    }

    // Periodic check: the viewer re-renders the toolbar and pages (lazy loading), then
    // buttons/layers must come back. Everything in here is cheap when there is nothing to do.
    function tick() {
        initBase();
        restorePosition();
        keepButtonsEnabled(); makeNavBarSticky();
        injectCustomButtons();
        if (progressOn) { injectProgress(); updateProgress(); }
        if (searchOn) injectSearchPanel();
        scheduleSpareChecks();
        if (notesOn) { injectNoteMenu(); injectNotesPanel(); renderNotes(); }
    }
    // Invisible tab: do nothing.
    setInterval(() => { if (!document.hidden) tick(); }, 500);

    // Progress immediately on scroll (scroll doesn't bubble, hence capture)
    document.addEventListener('scroll', () => {
        lastScrollAt = performance.now(); queueProgress(); queueSavePosition();
        if (selectedNoteId) queueNoteMenu();
    }, { capture: true, passive: true });

    // As soon as the viewer disables the buttons again, enable them right away.
    // Batched via rAF: with many simultaneous mutations (e.g. while zooming) this runs
    // only once per frame instead of for every single mutation, to avoid stutter.
    let buttonsCheckQueued = false;
    function queueKeepButtonsEnabled() {
        if (buttonsCheckQueued) return;
        buttonsCheckQueued = true;
        requestAnimationFrame(() => { buttonsCheckQueued = false; keepButtonsEnabled(); });
    }
    function observeButtons() {
        if (!document.body) { setTimeout(observeButtons, 200); return; }
        new MutationObserver(queueKeepButtonsEnabled).observe(document.body, {
            subtree: true, attributes: true, attributeFilter: ['disabled', 'aria-disabled']
        });
    }
    observeButtons();

    // ─── CTRL+WHEEL / PINCH ───
    window.addEventListener('wheel', (e) => {
        if (!e.ctrlKey) return;
        e.preventDefault(); e.stopImmediatePropagation();
        if (!initBase()) return;

        let dy = e.deltaY;
        if (e.deltaMode === 1) dy *= 16;
        else if (e.deltaMode === 2) dy *= 100;
        const k = Math.abs(dy) < 50 ? PINCH_K : WHEEL_K;
        const factor = Math.exp(-dy * k);

        const sc = getScroller();
        const r = sc ? scrollerRect(sc) : { left: 0, top: 0 };
        zoomBy(factor, { x: e.clientX - r.left, y: e.clientY - r.top });
    }, { passive: false, capture: true });

    window.addEventListener('keydown', (e) => {
        if (e.target.isContentEditable) return;   // typing in a note
        if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') {
            if (e.key === 'Escape' && searchOpen) { toggleSearch(false); e.preventDefault(); }
            return;
        }
        const plain = !e.ctrlKey && !e.altKey && !e.metaKey;
        const key = e.key.toLowerCase();
        if (e.ctrlKey && (e.key === '0' || e.key === 'Numpad0')) { e.preventDefault(); resetZoom(); }
        else if (e.ctrlKey && (e.key === '+' || e.key === '=' || e.key === 'Add')) { e.preventDefault(); zoomBy(BUTTON_FACTOR, null); }
        else if (e.ctrlKey && (e.key === '-' || e.key === '_' || e.key === 'Subtract')) { e.preventDefault(); zoomBy(1 / BUTTON_FACTOR, null); }
        else if (searchOn && e.ctrlKey && key === 'f') { e.preventDefault(); toggleSearch(true); }
        else if (darkToolOn && plain && key === 'd') { e.preventDefault(); setDarkSlides(!darkSlidesActive, true); }
        else if (notesOn && plain && key === 't') { e.preventDefault(); addNote(); }
        else if (notesOn && plain && key === 'm') { e.preventDefault(); setMarkerMode(!markerMode); }
        else if (notesOn && plain && key === 'h') { e.preventDefault(); setNotesHidden(!notesHidden); }
        else if (notesOn && plain && key === 'n') { e.preventDefault(); toggleNotesPanel(); }
        else if (e.key === 'Escape' && markerMode) { e.preventDefault(); setMarkerMode(false); }
        else if (e.key === 'Escape' && notesPanelOpen()) { e.preventDefault(); toggleNotesPanel(false); }
        else if (e.key === 'Escape' && selectedNoteId) { e.preventDefault(); deselectNote(); }
        else if (e.key === 'Delete' && selectedNoteId) { e.preventDefault(); removeNote(selectedNoteId); }
        else if ((e.ctrlKey || e.metaKey) && key === 'z' && lastRemoved) { e.preventDefault(); undoRemove(); }
        else if (arrowsOn && plain && (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'PageDown')) { e.preventDefault(); gotoPageDelta(1); }
        else if (arrowsOn && plain && (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'PageUp')) { e.preventDefault(); gotoPageDelta(-1); }
    });

    // Debug hook: window.__sctPdf.status() in the console of the viewer iframe
    window.__sctPdf = {
        status: () => ({ scale: getScale(), base: baseScale, desired: desiredScale, factor: baseScale ? getScale() / baseScale : null }),
        zoomBy, resetZoom, requestScale, gotoPageDelta, setSpareImages, setDarkSlides,
        notes: () => loadNotes(), addNote, notesKey, setMarkerMode, setNotesHidden, toggleNotesPanel, downloadWithNotes,
        spareInfo: () => [...document.querySelectorAll('.Page.PageComponent canvas.pageContainer')].map((c, i) => c.dataset.sctSpare ? (i + 1) + ': ' + c.dataset.sctSpare : null).filter(Boolean)
    };

    // Development builds only: call __sctPdf functions from the Canvas page (the iframe is
    // cross-origin, so test tools can't reach into it directly).
    if (import.meta.env.MODE === 'development') {
        window.__sctPdf.inspect = (sel, props) => [...document.querySelectorAll(sel)].slice(0, 5).map((el) => {
            const cs = getComputedStyle(el);
            return { text: el.textContent.slice(0, 40), ...Object.fromEntries(props.map((p) => [p, cs.getPropertyValue(p)])) };
        });
        window.__sctPdf.setNoteText = (id, text) => {
            const n = findNote(id);
            if (!n) return;
            // Also in the text box: its blur handler writes the box's text back into the note.
            const body = document.querySelector(`.sct-note[data-note-id="${id}"] .sct-note-text`);
            if (body) body.textContent = text;
            n.text = text;
            saveNotesNow();
        };
        window.__sctPdf.noteAction = noteAction;
        window.__sctPdf.showIntro = () => { localStorage.removeItem('sct_tip_intro'); showIntro(); };
        window.__sctPdf.storage = () => ({ key: notesKey(), value: localStorage.getItem(notesKey()), keys: Object.keys(localStorage) });
        window.__sctPdf.click = (sel) => { const el = document.querySelector(sel); if (el) el.click(); return !!el; };
        window.addEventListener('message', async (e) => {
            if (!e.data || e.data.type !== 'SCT_DEBUG' || e.source !== window.parent) return;
            let result;
            try { result = await window.__sctPdf[e.data.call](...(e.data.args || [])); } catch (err) { result = 'error: ' + err.message; }
            window.parent.postMessage({ type: 'SCT_DEBUG_REPLY', id: e.data.id, result: JSON.parse(JSON.stringify(result ?? null)) }, '*');
        });
    }

    instantTooltips('[id^="sct-"], [class*="sct-"]');   // instant labels on our toolbar buttons and menus
    tick();
    // Ask the Canvas page for theme + file name (see canvas-docpreview.content.js)
    window.parent.postMessage({ type: 'SCT_VIEWER_READY' }, '*');
}
