import { t } from '@/utils/i18n';
import { CANVAS_MATCHES } from '@/utils/matches';
import { getSettings } from '@/utils/settings';

// Copy button in the top right of every code block (<pre>) in the content of Canvas pages,
// assignments, discussions, ... Also for blocks that are loaded later.
export default defineContentScript({
  matches: CANVAS_MATCHES,
  runAt: 'document_idle',
  async main() {
    const root = document.getElementById('content') || document.getElementById('main');
    if (!root) return;
    const settings = await getSettings();
    if (!settings.codeCopy) return;

    const copyLabel = t('cc_copy');
    const copiedLabel = t('cc_copied');
    const ICON_COPY = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
    const ICON_DONE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';

    const style = document.createElement('style');
    style.textContent = `
      .sct-code-wrap { position: relative; }
      .sct-code-copy {
        position: absolute; top: 6px; right: 6px; z-index: 2;
        display: inline-flex; align-items: center; justify-content: center;
        width: 30px; height: 30px; padding: 0;
        border: 1px solid rgba(128, 128, 128, 0.35); border-radius: 6px;
        background: rgba(255, 255, 255, 0.9); color: #2d3b45; cursor: pointer;
        opacity: 0; transition: opacity 0.15s, background 0.15s;
      }
      .sct-code-wrap:hover .sct-code-copy, .sct-code-copy:focus-visible, .sct-code-copy.done { opacity: 1; }
      .sct-code-copy:hover { background: #fff; color: var(--ic-brand-primary, #0374b5); }
      .sct-code-copy.done { color: #1a9c4a; }
      .sct-code-copy svg { width: 16px; height: 16px; }
      .sct-theme-dark .sct-code-copy { background: rgba(40, 44, 52, 0.9); color: #e0e6ed; }
      @media (hover: none) { .sct-code-copy { opacity: 1; } }
    `;
    document.head.appendChild(style);

    function addButtons() {
      root.querySelectorAll('pre:not([data-sct-copy])').forEach((pre) => {
        pre.dataset.sctCopy = '1';
        // Not in editors (Rich Content Editor, CodeMirror, ...) and no empty blocks.
        if (pre.isContentEditable || pre.closest('[contenteditable="true"], .CodeMirror, .cm-editor') || !pre.textContent.trim()) return;
        const wrap = document.createElement('div');
        wrap.className = 'sct-code-wrap';
        pre.before(wrap);
        wrap.appendChild(pre);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'sct-code-copy';
        btn.title = copyLabel;
        btn.setAttribute('aria-label', copyLabel);
        btn.innerHTML = ICON_COPY;
        wrap.appendChild(btn);
      });
    }

    let resetTimer = 0;
    root.addEventListener('click', async (e) => {
      const btn = e.target.closest('.sct-code-copy');
      if (!btn) return;
      e.preventDefault();
      const pre = btn.parentElement.querySelector('pre');
      // innerText: as you see it (without hidden line numbers or formatting tags).
      const text = pre.innerText.replace(/\n$/, '');
      try {
        await navigator.clipboard.writeText(text);
      } catch (err) {
        // Fallback for older browsers / denied access: select + execCommand.
        const range = document.createRange();
        range.selectNodeContents(pre);
        const sel = getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        document.execCommand('copy');
        sel.removeAllRanges();
      }
      document.querySelectorAll('.sct-code-copy.done').forEach((b) => { b.classList.remove('done'); b.innerHTML = ICON_COPY; b.title = copyLabel; });
      btn.classList.add('done');
      btn.innerHTML = ICON_DONE;
      btn.title = copiedLabel;
      clearTimeout(resetTimer);
      resetTimer = setTimeout(() => { btn.classList.remove('done'); btn.innerHTML = ICON_COPY; btn.title = copyLabel; }, 1500);
    });

    addButtons();
    // Content loaded later (discussions, assignments via React): batched per frame, only if
    // there are new <pre> blocks.
    let queued = false;
    new MutationObserver(() => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        if (root.querySelector('pre:not([data-sct-copy])')) addButtons();
      });
    }).observe(root, { childList: true, subtree: true });
  },
});
