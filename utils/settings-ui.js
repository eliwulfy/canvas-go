import css from './settings-ui.css?raw';
import { FEATURES, SHORTCUTS, LANGUAGE_CHOICES, getSettings, setSetting } from './settings';
import { t } from './i18n';
import { reportUrl } from './report';
import { logoSvg } from './logo';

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

// Builds the settings panel (tabs "Features" + "Shortcuts") in `container`.
// Used by the sidebar menu on Canvas and by the extension popup.
//   onClose: optional, shows a close button when given
//   showReload: shows a button to reload the page after a change
//   font: typeface (e.g. Canvas's)
export async function renderSettings(container, options = {}) {
  const { dark = false, onClose, showReload = true, font } = options;
  const settings = await getSettings();   // also sets the language for t()
  container.textContent = '';
  const root = el('div', { class: 'sct-settings' + (dark ? ' dark' : '') });
  if (font) root.style.setProperty('--font', font);

  const header = el('header', {}, el('h1', { text: t('extName') }));
  header.insertAdjacentHTML('afterbegin', logoSvg('logo'));
  if (onClose) {
    const close = el('button', { type: 'button', class: 'close', 'aria-label': t('ui_close'), title: t('ui_close'), text: '×' });
    close.addEventListener('click', onClose);
    header.appendChild(close);
  }

  // ─── Tabs + reload button (on the right, appears after a change) ───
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
  // The popup cannot reload the page: show only a text hint there.
  const hint = el('p', { class: 'hint', text: t('ui_reloadHint') });
  hint.hidden = true;

  // ─── Language ───
  const lang = el('div', { class: 'feature lang' }, el('div', { class: 'row' },
    el('div', { class: 'text' }, el('div', { class: 'name', text: t('ui_language') })),
    select(LANGUAGE_CHOICES.map((c) => c[0]), settings.language, (v) => LANGUAGE_CHOICES.find((c) => c[0] === v)[1] || t('ui_langAuto'), t('ui_language'), async (v) => {
      await setSetting('language', v);
      // Redraw the panel right away in the new language; the page itself only after a reload.
      const root2 = await renderSettings(container, options);
      const btn = root2.querySelector('.reload');
      if (showReload) btn.hidden = false;
      else root2.querySelector('.hint').hidden = false;
    })));
  panels.features.appendChild(lang);

  // ─── Features ───
  for (const f of FEATURES) {
    if (f.group) panels.features.appendChild(el('h3', { class: 'group', text: t(f.group) }));
    const name = t('feat_' + f.key);
    const row = el('div', { class: 'row' },
      el('div', { class: 'text' }, el('div', { class: 'name', text: name }), el('p', { class: 'desc', text: t('feat_' + f.key + '_desc') })));
    const box = el('div', { class: 'feature' }, row);
    let optionsBox = null;
    if (f.options) {
      // Collapsible: keeps the overview compact for features with many options.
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

  // ─── Shortcuts ───
  // Each group as its own card with a heading, so it is immediately clear what a shortcut belongs to.
  for (const g of SHORTCUTS) {
    const table = el('table');
    for (const [keys, desc] of g.items) {
      table.appendChild(el('tr', {}, el('td', {}, el('kbd', { text: keys.startsWith('k_') ? t(keys) : keys })), el('td', { text: t(desc) })));
    }
    panels.shortcuts.appendChild(el('section', { class: 'sc-group' },
      el('h2', {}, el('span', { text: t(g.group) }), el('small', { text: t(g.group + '_desc') })), table));
  }
  panels.shortcuts.appendChild(el('p', { class: 'note', text: t('sc_note') }));

  const version = browser.runtime.getManifest().version;
  const foot = el('p', { class: 'foot', text: 'Canvas Go ' + version + ' · ' + t('ui_footPrivacy') + ' · ' },
    el('a', { href: reportUrl(version, import.meta.env.BROWSER), target: '_blank', rel: 'noopener', text: t('ui_reportProblem') }));
  panels.features.appendChild(foot);   // at the end of the scroll, not fixed
  root.append(header, tablist, hint, panels.features, panels.shortcuts);
  container.appendChild(root);
  return root;
}
