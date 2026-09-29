// Canvas zelf draait op *.instructure.com (eigen schooldomeinen: zie later "activeren op deze site").
export const CANVAS_MATCHES = ['*://*.instructure.com/*'];

// De PDF-viewer (DocViewer / canvadocs) draait altijd op een Instructure-host of op inscloudgate.net,
// ook bij scholen met een eigen domein.
export const DOCVIEWER_MATCHES = ['*://*.instructure.com/*', '*://*.inscloudgate.net/*'];

// Binnen die hosts enkel echt de DocViewer (niet elke willekeurige iframe op een Canvas-pagina).
export function isDocViewerFrame() {
  return window.top !== window && /(^|\.)canvadocs[^.]*\.instructure\.com$|\.inscloudgate\.net$/.test(location.hostname);
}
