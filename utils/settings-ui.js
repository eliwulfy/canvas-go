import css from './settings-ui.css?raw';
import { FEATURES, SHORTCUTS, LANGUAGE_CHOICES, getSettings, setSetting } from './settings';
import { t } from './i18n';

export const settingsCss = css;

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else node.setAttribute(k, v);
  }
  node.append(...children.filter(Boolean));
  return node;
}

function toggle(checked, label, onChange) {
  const input = el('input', { type: 'checkbox', 'aria-label': label });
  input.checked = checked;
  input.addEventListener('change', () => onChange(input.checked));
  return el('label', { class: 'switch' }, input, el('span'));
}

function select(values, current, labelOf, label, onChange) {
  const s = el('select', { 'aria-label': label });
  values.forEach((v) => s.appendChild(el('option', { value: String(v), text: labelOf(v) })));
  s.value = String(current);
  s.addEventListener('change', () => onChange(values.find((v) => String(v) === s.value)));
  return s;
}

// Bouwt het instellingenpaneel (tabs "Functies" + "Sneltoetsen") in `container`.
// Gebruikt door het zijbalkmenu op Canvas en door de popup van de extensie.
//   onClose: optioneel, toont dan een sluitknop
//   showReload: toont na een wijziging een knop om de pagina te herladen
//   font: lettertype (bv. dat van Canvas)
export async function renderSettings(container, options = {}) {
  const { dark = false, onClose, showReload = true, font } = options;
  const settings = await getSettings();   // zet ook de taal voor t()
  container.textContent = '';
  const root = el('div', { class: 'sct-settings' + (dark ? ' dark' : '') });
  if (font) root.style.setProperty('--font', font);

  const header = el('header', {}, el('h1', { text: t('extName') }));
  if (onClose) {
    const close = el('button', { type: 'button', class: 'close', 'aria-label': t('ui_close'), title: t('ui_close'), text: '×' });
    close.addEventListener('click', onClose);
    header.appendChild(close);
  }

  // ─── Tabs + herlaadknop (rechts, verschijnt na een wijziging) ───
  const tabs = [['features', t('ui_tabFeatures')], ['shortcuts', t('ui_tabShortcuts')]];
  const tablist = el('div', { role: 'tablist' });
  const panels = {};
  tabs.forEach(([id, label], i) => {
    const tab = el('button', { type: 'button', role: 'tab', id: 'sct-tab-' + id, 'aria-controls': 'sct-panel-' + id, 'aria-selected': String(i === 0), text: label });
    tab.addEventListener('click', () => {
      tablist.querySelectorAll('[role="tab"]').forEach((b) => b.setAttribute('aria-selected', String(b === tab)));
      Object.entries(panels).forEach(([pid, p]) => { p.hidden = pid !== id; });
    });
    tablist.appendChild(tab);
    panels[id] = el('div', { role: 'tabpanel', id: 'sct-panel-' + id, 'aria-labelledby': 'sct-tab-' + id });
    panels[id].hidden = i !== 0;
  });
  const reload = el('button', { type: 'button', class: 'reload', title: t('ui_reloadHint'), text: '↻ ' + t('ui_reload') });
  reload.hidden = true;
  reload.addEventListener('click', () => location.reload());
  tablist.appendChild(reload);
  const changed = (key, value) => {
    setSetting(key, value);
    if (showReload) reload.hidden = false;
    else hint.hidden = false;
  };
  // In de popup kan de pagina niet herladen worden: dan enkel een tekst.
  const hint = el('p', { class: 'hint', text: t('ui_reloadHint') });
  hint.hidden = true;

  // ─── Taal ───
  const lang = el('div', { class: 'feature lang' }, el('div', { class: 'row' },
    el('div', { class: 'text' }, el('div', { class: 'name', text: t('ui_language') })),
    select(LANGUAGE_CHOICES.map((c) => c[0]), settings.language, (v) => LANGUAGE_CHOICES.find((c) => c[0] === v)[1], t('ui_language'), async (v) => {
      await setSetting('language', v);
      // Paneel meteen opnieuw tekenen in de nieuwe taal; de pagina zelf pas na herladen.
      const root2 = await renderSettings(container, options);
      const btn = root2.querySelector('.reload');
      if (showReload) btn.hidden = false;
      else root2.querySelector('.hint').hidden = false;
    })));
  panels.features.appendChild(lang);

  // ─── Functies ───
  for (const f of FEATURES) {
    const name = t('feat_' + f.key);
    const row = el('div', { class: 'row' },
      el('div', { class: 'text' }, el('div', { class: 'name', text: name }), el('p', { class: 'desc', text: t('feat_' + f.key + '_desc') })));
    const box = el('div', { class: 'feature' }, row);
    let optionsBox = null;
    if (f.options) {
      // Uitklapbaar: bij features met veel opties blijft het overzicht compact.
      optionsBox = el('details', { class: 'options' + (settings[f.key] ? '' : ' disabled') },
        el('summary', { text: t('ui_options') + ' (' + f.options.length + ')' }));
      for (const o of f.options) {
        const label = t('opt_' + o.key);
        const desc = t('opt_' + o.key + '_desc');
        const control = o.type === 'toggle'
          ? toggle(settings[o.key], label, (v) => changed(o.key, v))
          : select(o.values, settings[o.key], (v) => t('opt_' + o.key + '_' + v) || String(v), label, (v) => changed(o.key, v));
        optionsBox.appendChild(el('div', { class: 'row' },
          el('div', { class: 'text' }, el('div', { text: label }), desc ? el('p', { class: 'desc', text: desc }) : null),
          control));
      }
      box.appendChild(optionsBox);
    }
    row.appendChild(toggle(settings[f.key], name, (v) => {
      changed(f.key, v);
      if (optionsBox) optionsBox.classList.toggle('disabled', !v);
    }));
    panels.features.appendChild(box);
  }

  // ─── Sneltoetsen ───
  // Elke groep als eigen kaart met kop, zodat meteen duidelijk is waar een sneltoets bij hoort.
  for (const g of SHORTCUTS) {
    const table = el('table');
    for (const [keys, desc] of g.items) {
      table.appendChild(el('tr', {}, el('td', {}, el('kbd', { text: keys.startsWith('k_') ? t(keys) : keys })), el('td', { text: t(desc) })));
    }
    panels.shortcuts.appendChild(el('section', { class: 'sc-group' },
      el('h2', {}, el('span', { text: t(g.group) }), el('small', { text: t(g.group + '_desc') })), table));
  }
  panels.shortcuts.appendChild(el('p', { class: 'note', text: t('sc_note') }));

  root.append(header, tablist, hint, panels.features, panels.shortcuts);
  container.appendChild(root);
  return root;
}
