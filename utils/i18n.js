import en from '~/public/_locales/en/messages.json';
import nl from '~/public/_locales/nl/messages.json';

// Own translation instead of browser.i18n: that always follows the browser language, while the user picks the
// extension's language themselves (setting `language`, English by default). Same messages.json files;
// $1, $2, ... are replaced by `subs`. Missing translations fall back to English.
export const LANGUAGES = { en, nl };
let dict = en;
let current = 'en';

export function setLanguage(lang) {
  current = LANGUAGES[lang] ? lang : 'en';
  dict = LANGUAGES[current];
}

// For dates/numbers in the chosen language (toLocaleDateString etc.).
export function currentLanguage() {
  return current;
}

// Number with at most `d` decimals, with the decimal mark of the chosen language (8.4 / 8,4).
export const num = (n, d = 1) => n.toLocaleString(current, { maximumFractionDigits: d });

export function t(key, subs) {
  let s = (dict[key] || en[key] || {}).message;
  if (s === undefined) return '';
  if (subs) s = s.replace(/\$(\d)/g, (m, i) => (subs[i - 1] !== undefined ? String(subs[i - 1]) : m));
  return s;
}

// All strings with a given prefix (e.g. for the viewer script in the MAIN world).
export function stringsWithPrefix(prefix) {
  const out = {};
  for (const key of Object.keys(en)) if (key.startsWith(prefix)) out[key] = t(key);
  return out;
}
