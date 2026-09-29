import { DEFAULT_SETTINGS, getSettings, setSetting } from '@/utils/settings';

// Eenvoudige instellingen-popup: per feature een schakelaar + uitleg (teksten uit _locales).
const msg = (key) => browser.i18n.getMessage(key);

document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = msg(el.dataset.i18n); });

const settings = await getSettings();
const list = document.getElementById('features');

// Voorlopig enkel de aan/uit-schakelaars; extra opties komen in het instellingenmenu.
for (const key of Object.keys(DEFAULT_SETTINGS).filter((k) => typeof DEFAULT_SETTINGS[k] === 'boolean')) {
  const li = document.createElement('li');
  li.innerHTML = '<label><input type="checkbox"><span class="name"></span></label><p class="desc"></p>';
  const input = li.querySelector('input');
  input.checked = settings[key];
  input.addEventListener('change', () => setSetting(key, input.checked));
  li.querySelector('.name').textContent = msg('feat_' + key);
  li.querySelector('.desc').textContent = msg('feat_' + key + '_desc');
  list.appendChild(li);
}
