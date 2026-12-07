<p align="center"><img src="docs/assets/logo.svg" width="80" alt=""></p>
<h1 align="center">Canvas Go</h1>
<p align="center"><strong>A free extension that fixes the PDF viewer in Canvas LMS.</strong><br>Get a larger preview without the extra scrollbar, zoom smoothly, and pick up where you left off.</p>
<p align="center">
  <img src="docs/assets/chrome-web-store.svg" width="168" height="42" alt="Chrome Web Store">
  <img src="docs/assets/firefox-add-ons.svg" width="168" height="42" alt="Firefox Add-ons">
</p>
<p align="center">Store links coming soon · <a href="#install">Build from source</a></p>

![Canvas and PDF slides in dark mode](docs/screenshots/readme/01-dark-slides.png)

![PDF notes and highlights, with an option to download the annotated PDF](docs/screenshots/readme/02-pdf-notes.png)

![Grade trends and a calculator for your target grade](docs/screenshots/readme/03-grades.png)

![Module progress and bulk downloads as a ZIP](docs/screenshots/readme/04-modules.png)

![Canvas Go dashboard with grades on course cards, a To Do list and more features](docs/screenshots/readme/05-dashboard.png)

## Install

Run `npm install` once, then build for your browser.

- **Chrome** · Run `npm run build`. In `chrome://extensions`, turn on **Developer mode** and load `.output/chrome-mv3` with **Load unpacked**.
- **Firefox** · Run `npm run build:firefox`. In `about:debugging`, open **This Firefox** and load `.output/firefox-mv2/manifest.json` as a temporary add-on.

On a school-specific Canvas address, click the extension icon and choose **Enable here**. Use **Canvas Go** in the Canvas sidebar to choose which features are on.

## Help

Use **Report a problem** in the Canvas Go menu, [open an issue](https://github.com/eliwulfy/canvas-go/issues/new?template=bug_report.yml), or email [supportcanvasgo@gmail.com](mailto:supportcanvasgo@gmail.com). Report vulnerabilities privately through GitHub’s **Security** tab.

Canvas Go collects no data and keeps your settings and PDF notes in your browser. [Privacy policy](PRIVACY.md) · [Development and contributing](docs/DEVELOPMENT.md)

[GPL-3.0](LICENSE) © 2026 eliwulfy. Canvas Go is an independent project. Canvas is a trademark of Instructure, Inc.
