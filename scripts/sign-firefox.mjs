// Firefox-versie laten ondertekenen door Mozilla (unlisted = niet publiek op addons.mozilla.org).
// Resultaat: een .xpi in signed/ die je permanent in Firefox kan installeren en kan delen.
//
// Gebruik: npm run sign:firefox
// Vereist een bestand .env.amo (staat in .gitignore, NOOIT committen) met:
//   WEB_EXT_API_KEY=user:12345678:123
//   WEB_EXT_API_SECRET=...
// Sleutels aanmaken: https://addons.mozilla.org/developers/addon/api/key/
//
// Let op: elke ondertekening heeft een nieuw versienummer nodig (package.json "version").
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const envFile = join(root, '.env.amo');
if (!existsSync(envFile)) {
  console.error('Bestand .env.amo ontbreekt. Zie de uitleg bovenaan scripts/sign-firefox.mjs.');
  process.exit(1);
}
for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.+?)\s*$/);
  if (m) process.env[m[1]] = m[2];
}
if (!process.env.WEB_EXT_API_KEY || !process.env.WEB_EXT_API_SECRET) {
  console.error('WEB_EXT_API_KEY en/of WEB_EXT_API_SECRET ontbreken in .env.amo.');
  process.exit(1);
}

const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
const run = (cmd) => execSync(cmd, { cwd: root, stdio: 'inherit', env: process.env });

// 1. Bouwen + zips (extensie en leesbare broncode voor de review van Mozilla)
run('npx wxt zip -b firefox');
const sources = readdirSync(join(root, '.output')).find((f) => f.endsWith(`${version}-sources.zip`));
if (!sources) { console.error('Broncode-zip niet gevonden in .output/'); process.exit(1); }

// 2. Ondertekenen (unlisted). De sleutels komen uit de omgeving, niet uit de opdrachtregel.
run(`npx web-ext sign --channel=unlisted --source-dir .output/firefox-mv2 --artifacts-dir signed ` +
  `--upload-source-code ".output/${sources}" --approval-timeout 900000`);
console.log('\nKlaar: de ondertekende .xpi staat in signed/. Sleep die in Firefox om te installeren.');
