<p align="center"><img src="docs/assets/logo.svg" width="80" alt=""></p>
<h1 align="center">Canvas Go</h1>
<p align="center"><strong>A free browser extension that makes Canvas LMS nicer to study in.</strong><br>
A PDF viewer that works, dark mode, a grade chart, bulk downloads and more. For Chrome and Firefox.</p>
<p align="center">
  <a href="https://chromewebstore.google.com/detail/canvas-go/hgcnnjpnjengbangjmjlpjffbnoophcf"><img src="docs/assets/chrome-web-store.svg" height="56" alt="Available in the Chrome Web Store"></a>
  <a href="https://addons.mozilla.org/firefox/addon/canvas-go/"><img src="docs/assets/firefox-add-ons.svg" height="56" alt="Get the Firefox add-on"></a>
</p>
<p align="center"><sub>Firefox version awaiting review by Mozilla · <a href="#install">Build from source</a></sub></p>

## Features

**A PDF viewer that works.** Slides open bigger, with one scrollbar instead of two. Zoom smoothly, flip slides with the arrow keys, search with Ctrl+F, and pick up where you left off.

![The Canvas PDF viewer without and with Canvas Go](docs/screenshots/readme/00-pdf-viewer.png)

**Notes on your slides.** Write text boxes and highlight right on the PDF. Your notes stay in your browser and come along when you download the PDF.

![PDF notes and highlights, with an option to download the annotated PDF](docs/screenshots/readme/02-pdf-notes.png)

**Dark mode.** All of Canvas goes dark, slides included. It can follow your system setting.

![Canvas and PDF slides in dark mode](docs/screenshots/readme/01-dark-slides.png)

**Grades you can read.** A chart of your grades, your trend, and what you need for the grade you want. Your current grade also shows on every course card.

![Grade trends and a calculator for your target grade](docs/screenshots/readme/03-grades.png)

**Modules without the clicking.** Tick files and download them as one ZIP, see your progress per module, and jump to the next unfinished item.

![Module progress and bulk downloads as a ZIP](docs/screenshots/readme/04-modules.png)

**A better dashboard.** A clear To Do list with a week progress bar, recent announcements and a personal note.

![Canvas Go dashboard with grades on course cards and a To Do list](docs/screenshots/readme/05-dashboard.png)

**And smaller things.** Copy any code block in one click, open a course's modules straight from its card or the Courses menu, and use keyboard shortcuts for Dashboard, Modules and Grades.

Every feature can be turned off in the **Canvas Go** menu in the Canvas sidebar. The extension is in English and Dutch.

## Free and private

- Free, no account, no ads.
- Collects no data. Settings and PDF notes stay in your browser.
- Works on any school's Canvas, and only runs on Canvas pages.

[Privacy policy](PRIVACY.md)

## Install

- **Chrome, Edge and other Chromium browsers**: [Chrome Web Store](https://chromewebstore.google.com/detail/canvas-go/hgcnnjpnjengbangjmjlpjffbnoophcf).
- **Firefox**: awaiting review by Mozilla, soon on [addons.mozilla.org](https://addons.mozilla.org/firefox/addon/canvas-go/).

Or build it yourself: run `npm install` once, then build for your browser.

- **Chrome**: run `npm run build`. In `chrome://extensions`, turn on **Developer mode** and load `.output/chrome-mv3` with **Load unpacked**.
- **Firefox**: run `npm run build:firefox`. In `about:debugging`, open **This Firefox** and load `.output/firefox-mv2/manifest.json` as a temporary add-on.

On a school-specific Canvas address, click the extension icon and choose **Enable here**.

## Help

Use **Report a problem** in the Canvas Go menu, [open an issue](https://github.com/eliwulfy/canvas-go/issues/new?template=bug_report.yml), or email [supportcanvasgo@gmail.com](mailto:supportcanvasgo@gmail.com). Report vulnerabilities privately through GitHub's **Security** tab.

Want to help? See [Development and contributing](docs/DEVELOPMENT.md).

## License

[GPL-3.0](LICENSE) © 2026 eliwulfy. Canvas Go is an independent project, not made by or affiliated with Instructure. Canvas is a trademark of Instructure, Inc.
