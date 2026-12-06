import { renderSettings, settingsCss } from '@/utils/settings-ui';

// Extension popup: the same settings panel as in the Canvas sidebar.
const style = document.createElement('style');
style.textContent = settingsCss;
document.head.appendChild(style);

renderSettings(document.getElementById('app'), {
  dark: matchMedia('(prefers-color-scheme: dark)').matches,
  showReload: false,   // the popup cannot reload the Canvas page itself
});
