# Store listing (Chrome Web Store + addons.mozilla.org)

Copy-paste texts for publishing. Upload files: `npm run zip` (Chrome: `.output/canvas-go-<version>-chrome.zip`)
and `npm run zip:firefox` (Firefox: `...-firefox.zip` + `...-sources.zip` for Mozilla's review).

## Name
Canvas Go

## Summary (max 132 characters, used in both stores)
The Canvas PDF viewer, fixed: whole slides, notes, search, dark mode. Plus grade charts, ZIP downloads and a better To Do list.

## Description (EN)
Canvas Go fixes the parts of Canvas you use every day, starting with the PDF viewer.

📄 See the whole slide instead of half a slide in a small box
🔍 Zoom smoothly, search with Ctrl+F, flip slides with the arrow keys
📌 Reopen every PDF where you left off
✏️ Put notes and highlights on your slides and keep them in the download
🌙 Turn all of Canvas dark, PDF slides included
📊 See your grades in a chart and what you need to reach your target
🎓 Show your current grade on every course card
📦 Select files from a module and download them in one ZIP
📈 Track your progress per module
✅ Plan with a clearer To Do list and a weekly progress bar
⚡ Copy code in one click, use keyboard shortcuts, and MANY more!

🔒 Free, no account, no tracking
💾 Your settings and notes stay in your browser
⚙️ Turn any feature on or off in the Canvas Go menu

Works on any school's Canvas. Not affiliated with Instructure. Canvas is a trademark of Instructure, Inc.

## Description (NL)
Canvas Go verbetert de delen van Canvas die je elke dag gebruikt, te beginnen met de PDF-viewer.

📄 Zie de hele slide in plaats van een halve slide in een klein vak
🔍 Zoom vloeiend, zoek met Ctrl+F, blader met de pijltjestoetsen
📌 Open elke PDF weer waar je gebleven was
✏️ Zet notities en markeringen op je slides en houd ze in de download
🌙 Maak heel Canvas donker, PDF-slides inbegrepen
📊 Zie je cijfers in een grafiek en wat je nodig hebt voor je doel
🎓 Toon je huidige cijfer op elke cursuskaart
📦 Selecteer bestanden uit een module en download ze in één ZIP
📈 Volg je voortgang per module
✅ Plan met een duidelijkere To Do-lijst en een voortgangsbalk per week
⚡ Kopieer code met één klik, gebruik sneltoetsen, en nog VEEL meer!

🔒 Gratis, zonder account, zonder tracking
💾 Je instellingen en notities blijven in je browser
⚙️ Zet elke functie aan of uit in het Canvas Go-menu

Werkt op de Canvas van elke school. Niet verbonden aan Instructure. Canvas is een handelsmerk van Instructure, Inc.

## Category
Chrome: Productivity → Education. Firefox: Other.

## Chrome Web Store: privacy tab
- Single purpose: improve Canvas LMS for students (PDF viewer, To Do list, grades, modules, dark mode).
- `storage`: settings, PDF notes and reading positions, and which module items were opened.
- `scripting`: runs Canvas Go on a school's own Canvas address after the user clicks "Enable here".
- `activeTab`: the popup reads the current tab's address to offer "Enable here" there.
- Host permissions `*.instructure.com`, `*.inscloudgate.net`: Canvas and its PDF viewer.
- Optional host permission `*://*/*`: only requested for one site at a time, when the user clicks
  "Enable here" on their school's own Canvas address.
- Remote code: no (everything, including pdf-lib, is bundled).
- Data usage: no user data is collected or transmitted. Certify all three statements.
- Privacy policy URL: link to `PRIVACY.md` in the public repository.

## Screenshots (1280×800)
Framed shots in `docs/screenshots/store/` (rendered by `docs/screenshots/template/render.py`, privacy-checked).
- Firefox (AMO): all 6, in file-name order.
- Chrome Web Store (max 5): `00-pdf-viewer`, `01-dark-slides`, `02-pdf-notes`, `03-grades`, `05-dashboard`.
  `04-modules` is left out; its ZIP download is listed on `05-dashboard`.
