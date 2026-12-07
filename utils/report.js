export const REPO_URL = 'https://github.com/eliwulfy/canvas-go';

// Bug form on GitHub. Only version and browser are prefilled: the Canvas URL holds school and course ids.
export function reportUrl(version, browser) {
  return REPO_URL + '/issues/new?' + new URLSearchParams({ template: 'bug_report.yml', version, browser });
}
