import css from './settings-ui.css?raw';
import { FEATURES, SHORTCUTS, getSettings, setSetting } from './settings';

export const settingsCss = css;

const t = (key) => browser.i18n.getMessage(key) || key;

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

// Bouwt het instellingenpaneel (tabs "Functies" + "Sneltoetsen") in `container`.
// Gebruikt door het zijbalkmenu op Canvas en door de popup van de extensie.
//   onClose: optioneel, toont dan een sluitknop
//   showReload: toont na een wijziging een knop om de pagina te herladen
export async function renderSettings(container, { dark = false, onClose, showReload = true } = {}) {
  const settings = await getSettings();
  const root = el('div', { class: 'sct-settings' + (dark ? ' dark' : '') });

  const header = el('header', {}, el('h1', { text: t('extName') }));
  if (onClose) {
    const close = el('button', { type: 'button', class: 'close', 'aria-label': t('ui_close'), title: t('ui_close'), text: '×' });
    close.addEventListener('click', onClose);
    header.appendChild(close);
  }

  // ─── Tabs ───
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

  // ─── Footer: herladen na een wijziging ───
  const footer = el('footer', {}, el('span', { text: t('ui_reloadHint') }));
  footer.hidden = true;
  if (showReload) {
    const reload = el('button', { type: 'button', text: t('ui_reload') });
    reload.addEventListener('click', () => location.reload());
    footer.appendChild(reload);
  }
  const changed = (key, value) => { setSetting(key, value); footer.hidden = false; };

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
        const desc = browser.i18n.getMessage('opt_' + o.key + '_desc');
        let control;
        if (o.type === 'toggle') control = toggle(settings[o.key], label, (v) => changed(o.key, v));
        else {
          control = el('select', { 'aria-label': label });
          o.values.forEach((v) => control.appendChild(el('option', { value: String(v), text: browser.i18n.getMessage('opt_' + o.key + '_' + v) || String(v) })));
          control.value = String(settings[o.key]);
          control.addEventListener('change', () => {
            const v = o.values.find((x) => String(x) === control.value);
            changed(o.key, v);
          });
        }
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
  for (const g of SHORTCUTS) {
    panels.shortcuts.appendChild(el('h2', { text: t(g.group) }));
    const table = el('table');
    for (const [keys, desc] of g.items) {
      table.appendChild(el('tr', {}, el('td', {}, el('kbd', { text: keys.startsWith('k_') ? t(keys) : keys })), el('td', { text: t(desc) })));
    }
    panels.shortcuts.appendChild(table);
  }
  panels.shortcuts.appendChild(el('p', { class: 'note', text: t('sc_note') }));

  root.append(header, tablist, panels.features, panels.shortcuts, footer);
  container.appendChild(root);
  return root;
}
