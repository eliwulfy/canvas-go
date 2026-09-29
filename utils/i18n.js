import en from '~/public/_locales/en/messages.json';
import nl from '~/public/_locales/nl/messages.json';

// Eigen vertaling i.p.v. browser.i18n: die volgt altijd de browsertaal, terwijl de gebruiker de taal
// van de extensie zelf kiest (instelling `language`, standaard Engels). Zelfde messages.json-bestanden;
// $1, $2, ... worden vervangen door `subs`. Ontbrekende vertalingen vallen terug op Engels.
export const LANGUAGES = { en, nl };
let dict = en;
let current = 'en';

export function setLanguage(lang) {
  current = LANGUAGES[lang] ? lang : 'en';
  dict = LANGUAGES[current];
}

// Voor datums/getallen in de gekozen taal (toLocaleDateString e.d.).
export function currentLanguage() {
  return current;
}

export function t(key, subs) {
  let s = (dict[key] || en[key] || {}).message;
  if (s === undefined) return '';
  if (subs) s = s.replace(/\$(\d)/g, (m, i) => (subs[i - 1] !== undefined ? String(subs[i - 1]) : m));
  return s;
}

// Alle teksten met een bepaald voorvoegsel (bv. voor het viewer-script in de MAIN world).
export function stringsWithPrefix(prefix) {
  const out = {};
  for (const key of Object.keys(en)) if (key.startsWith(prefix)) out[key] = t(key);
  return out;
}
