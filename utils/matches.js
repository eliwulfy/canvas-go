// Canvas itself runs on *.instructure.com (custom school domains: see "activate on this site" later).
export const CANVAS_MATCHES = ['*://*.instructure.com/*'];

// The PDF viewer (DocViewer / canvadocs) always runs on an Instructure host or on inscloudgate.net,
// even for schools with their own domain.
export const DOCVIEWER_MATCHES = ['*://*.instructure.com/*', '*://*.inscloudgate.net/*'];

// Within those hosts, only the actual DocViewer (not any arbitrary iframe on a Canvas page).
export function isDocViewerFrame() {
  return window.top !== window && /(^|\.)canvadocs[^.]*\.instructure\.com$|\.inscloudgate\.net$/.test(location.hostname);
}
