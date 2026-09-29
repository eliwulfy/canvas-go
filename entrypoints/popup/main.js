import { renderSettings, settingsCss } from '@/utils/settings-ui';

// Popup van de extensie: hetzelfde instellingenpaneel als in de Canvas-zijbalk.
const style = document.createElement('style');
style.textContent = settingsCss;
document.head.appendChild(style);

renderSettings(document.getElementById('app'), {
  dark: matchMedia('(prefers-color-scheme: dark)').matches,
  showReload: false,   // de popup kan de Canvas-pagina niet zelf herladen
});
