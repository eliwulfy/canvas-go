import { renderSettings, settingsCss } from '@/utils/settings-ui';
import { t } from '@/utils/i18n';

// Extension popup: the same settings panel as in the Canvas sidebar.
const style = document.createElement('style');
style.textContent = settingsCss;
document.head.appendChild(style);

renderSettings(document.getElementById('app'), {
  dark: matchMedia('(prefers-color-scheme: dark)').matches,
  showReload: false,   // the popup cannot reload the Canvas page itself
}).then(async (root) => siteBar(root, (await browser.tabs.query({ active: true, currentWindow: true }))[0]));

// Schools with their own Canvas domain (not *.instructure.com): enable Canvas Go there on request.
async function siteBar(root, tab) {
  const url = tab && tab.url ? new URL(tab.url) : null;
  if (!url || !/^https?:$/.test(url.protocol) || /(^|\.)instructure\.com$/.test(url.hostname)) return;
  const origins = [url.origin + '/*'];
  const enabled = await browser.permissions.contains({ origins });
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'reload';
  button.textContent = t(enabled ? 'popup_disableSite' : 'popup_enableSite');
  button.addEventListener('click', async () => {
    // request() must run straight from the click (user gesture), so no await before it.
    const ok = enabled ? await browser.permissions.remove({ origins }) : await browser.permissions.request({ origins });
    if (ok) { browser.tabs.reload(tab.id); window.close(); }
  });
  const bar = document.createElement('p');
  bar.className = 'hint site';
  bar.append(t(enabled ? 'popup_siteEnabled' : 'popup_siteHint', [url.hostname]), button);
  root.querySelector('header').after(bar);
}
