# Store listing (Chrome Web Store + addons.mozilla.org)

Copy-paste texts for publishing. Upload files: `npm run zip` (Chrome: `.output/canvas-go-<version>-chrome.zip`)
and `npm run zip:firefox` (Firefox: `...-firefox.zip` + `...-sources.zip` for Mozilla's review).

## Name
Canvas Go

## Summary (max 132 characters, used in both stores)
A PDF viewer that works in Canvas LMS, plus slide notes, dark mode, a grade chart, a To Do list and bulk downloads. Free.

## Description (EN)
Canvas Go makes Canvas LMS nicer to study in, starting with a PDF viewer that works. In Canvas,
slides open in a small box that shows half a slide. With Canvas Go you see the whole slide, with one
scrollbar instead of two.

- PDF viewer: the whole slide, smooth zoom, arrow keys per slide, search with every match
  highlighted, dark slides, and it remembers where you were.
- Notes and highlights on your slides, included when you download the PDF.
- To Do list with due dates, your own to-dos and recent announcements.
- Grades: your current grade on every dashboard card, a chart with average, median and trend, and
  "What do I need?": the average you need on the remaining assignments.
- Modules: progress bar per module, a Continue button to the next unfinished item, and bulk
  download of files (also as one ZIP).
- Dark mode for all of Canvas, a copy button on code blocks, and keyboard shortcuts (g d, g m, g c).

It works on any school's Canvas, and every feature can be turned off in the Canvas Go menu in the
Canvas sidebar. Free, no account, no ads.

Your school uses its own Canvas address? Open it, click the Canvas Go icon and choose "Enable here".

Privacy: Canvas Go collects nothing. It only talks to your own Canvas site with your own login, and
keeps its settings and your notes in your browser.

Canvas Go is not affiliated with or endorsed by Instructure. Canvas is a trademark of Instructure, Inc.

## Description (NL)
Canvas Go maakt studeren in Canvas LMS aangenamer, te beginnen met een PDF-viewer die werkt. In Canvas
openen slides in een klein vak waarin maar een halve slide past. Met Canvas Go zie je de hele slide,
met één scrollbalk in plaats van twee.

- PDF-viewer: de hele slide, vloeiend zoomen, pijltjestoetsen per slide, zoeken met elke treffer
  gemarkeerd, donkere slides, en hij onthoudt waar je was.
- Notities en markeringen op je slides, die mee in de gedownloade PDF komen.
- To Do-lijst met deadlines, eigen taken en recente aankondigingen.
- Cijfers: je huidige cijfer op elke cursuskaart, een grafiek met gemiddelde, mediaan en trend, en
  "Wat heb ik nodig?": het gemiddelde dat je nog nodig hebt op de resterende opdrachten.
- Modules: voortgangsbalk per module, een Verder-knop naar het volgende onafgewerkte item, en
  bestanden in bulk downloaden (ook als één ZIP).
- Donkere modus voor heel Canvas, een kopieerknop bij codeblokken en sneltoetsen (g d, g m, g c).

Het werkt op de Canvas van elke school, en elke functie kan uit in het Canvas Go-menu in de zijbalk
van Canvas. Gratis, zonder account, zonder reclame.

Gebruikt je school een eigen Canvas-adres? Open het, klik op het Canvas Go-icoon en kies "Hier inschakelen".

Privacy: Canvas Go verzamelt niets. Het praat alleen met je eigen Canvas, met je eigen login, en
bewaart instellingen en notities in je browser.

Canvas Go is niet verbonden aan of goedgekeurd door Instructure. Canvas is een handelsmerk van Instructure, Inc.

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
