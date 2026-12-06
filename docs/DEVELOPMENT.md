# Developing Canvas Go

Current plan and progress: [plan-0.5.md](plan-0.5.md). Work in small steps, one commit per step.

## Commands
- `npm run dev`: builds `.output/chrome-mv3` and hot-reloads it. Load that folder once as an
  unpacked extension in Chrome (no browser is launched); `npm run build` writes to the same folder,
  so restart `npm run dev` after a production build. `npm run dev:firefox` does the same for Firefox.
- `npm run build` / `npm run build:firefox`: production builds in `.output/`.
- `npm test`: unit tests for the pure logic (`node:test`).
- `npm run sign:firefox`: builds, uploads extension + source to Mozilla (unlisted) and saves the
  signed `.xpi` in `signed/`. Needs `.env.amo` (gitignored) with `WEB_EXT_API_KEY` and
  `WEB_EXT_API_SECRET`. Every signing needs a higher `version` in package.json.

## Conventions
- WXT, plain JavaScript, no abstraction nobody needs. Settings live in `utils/settings.js`
  (`DEFAULT_SETTINGS`, and `FEATURES` for the settings menu).
- All UI text goes through `public/_locales/{en,nl}/messages.json` and `t()` from `utils/i18n.js`,
  not `browser.i18n`: the user picks the language. `getSettings()` sets it.
- Generic Canvas selectors (`.ic-DashboardCard`, `#doc_preview`, ...), nothing school-specific,
  and no text-based selectors where avoidable.
- Prefix for own classes/ids/storage: `sct-` / `sct_`.
- Performance: no body-wide MutationObservers without reason, no polling on pages where a feature is inactive.
- Code, comments, docs and commit messages in English.

## Technical notes
- The PDF zoom reads the DocViewer's internal React/Redux state, so that script runs in the MAIN
  world (`entrypoints/docviewer.content`). Settings and translations reach it through
  `docviewer-bridge.content.js` (the `data-sct-config` attribute on `<html>`).
- pdf-lib ships inside the extension (`vendor/pdf-lib.min.js`): stores forbid remote code.
- Debugging the cross-origin viewer iframe: `npm run build:debug:firefox`, then from the Canvas page
  `postMessage({type:'SCT_DEBUG', id, call:'status'})` to the iframe; the answer comes as `SCT_DEBUG_REPLY`.
- Always call the Canvas API through `canvasGet`/`canvasSend`/`pageFetch` (`utils/canvas.js`): in
  Firefox a plain `fetch` in a content script runs as the extension; `content.fetch` runs as the page.
- In the viewer iframe, text with `opacity < 1` disappears completely: use rgba colours instead.
- Old userscript storage (`leho_*` in the canvadocs localStorage) is copied once to `sct_*`.
- Firefox needs 140+ (`world: "MAIN"` and `data_collection_permissions`).

## History (0.1 – 0.4)
Ported the author's Tampermonkey scripts (PDF viewer, bulk download, grade chart, module shortcut)
to WXT; added the in-Canvas settings menu, language choice, code copy button, Better Canvas style
To Do list and card grades, and dark mode. 0.4.0 was signed for Firefox on 2026-10-06.
