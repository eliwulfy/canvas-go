<p align="center"><img src="docs/assets/logo.svg" width="80" alt=""></p>
<h1 align="center">Canvas Go</h1>
<p align="center">A free browser extension for students using Canvas LMS.<br>Take notes on PDFs, track your grades and download course files in one go.</p>
<p align="center"><strong>Chrome &amp; Firefox</strong> · English &amp; Dutch · <a href="#install">Install</a> · <a href="PRIVACY.md">Privacy</a></p>

[![Canvas Go dashboard with grades on course cards, a To Do list and more features](docs/screenshots/readme/05-dashboard.png)](docs/screenshots/readme/05-dashboard.png)

<table>
  <tr>
    <td width="50%"><a href="docs/screenshots/readme/01-dark-slides.png"><img src="docs/screenshots/readme/01-dark-slides.png" alt="Canvas and PDF slides in dark mode"></a></td>
    <td width="50%"><a href="docs/screenshots/readme/02-pdf-notes.png"><img src="docs/screenshots/readme/02-pdf-notes.png" alt="PDF notes and highlights, with an option to download the annotated PDF"></a></td>
  </tr>
  <tr>
    <td width="50%"><a href="docs/screenshots/readme/03-grades.png"><img src="docs/screenshots/readme/03-grades.png" alt="Grade trends and a calculator for your target grade"></a></td>
    <td width="50%"><a href="docs/screenshots/readme/04-modules.png"><img src="docs/screenshots/readme/04-modules.png" alt="Module progress and bulk downloads as a ZIP"></a></td>
  </tr>
</table>

## Install

Run `npm install` once, then build for your browser.

- **Chrome** · Run `npm run build`. In `chrome://extensions`, turn on **Developer mode** and load `.output/chrome-mv3` with **Load unpacked**.
- **Firefox** · Run `npm run build:firefox`. In `about:debugging`, open **This Firefox** and load `.output/firefox-mv2/manifest.json` as a temporary add-on.

On a school-specific Canvas address, click the extension icon and choose **Enable here**. Use **Canvas Go** in the Canvas sidebar to choose which features are on.

## Help

Use **Report a problem** in the Canvas Go menu, [open an issue](https://github.com/eliwulfy/canvas-go/issues/new?template=bug_report.yml), or email [supportcanvasgo@gmail.com](mailto:supportcanvasgo@gmail.com). Report vulnerabilities privately through GitHub’s **Security** tab.

Canvas Go collects no data and keeps your settings and PDF notes in your browser. [Privacy policy](PRIVACY.md) · [Development and contributing](docs/DEVELOPMENT.md)

[GPL-3.0](LICENSE) © 2026 eliwulfy. Canvas Go is an independent project. Canvas is a trademark of Instructure, Inc.
