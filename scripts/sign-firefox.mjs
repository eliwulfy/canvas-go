// Have Mozilla sign the Firefox version (unlisted = not public on addons.mozilla.org).
// Result: an .xpi in signed/ that you can install permanently in Firefox and share.
//
// Usage: npm run sign:firefox
// Requires a .env.amo file (listed in .gitignore, NEVER commit it) containing:
//   WEB_EXT_API_KEY=user:12345678:123
//   WEB_EXT_API_SECRET=...
// Create keys: https://addons.mozilla.org/developers/addon/api/key/
//
// Note: every signing needs a new version number (package.json "version").
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const envFile = join(root, '.env.amo');
if (!existsSync(envFile)) {
  console.error('File .env.amo is missing. See the explanation at the top of scripts/sign-firefox.mjs.');
  process.exit(1);
}
for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.+?)\s*$/);
  if (m) process.env[m[1]] = m[2];
}
if (!process.env.WEB_EXT_API_KEY || !process.env.WEB_EXT_API_SECRET) {
  console.error('WEB_EXT_API_KEY and/or WEB_EXT_API_SECRET are missing from .env.amo.');
  process.exit(1);
}

const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
const run = (cmd) => execSync(cmd, { cwd: root, stdio: 'inherit', env: process.env });

// 1. Build + zips (extension and readable source code for Mozilla's review)
run('npx wxt zip -b firefox');
const sources = readdirSync(join(root, '.output')).find((f) => f.endsWith(`${version}-sources.zip`));
if (!sources) { console.error('Source zip not found in .output/'); process.exit(1); }

// 2. Sign (unlisted). The keys come from the environment, not from the command line.
run(`npx web-ext sign --channel=unlisted --source-dir .output/firefox-mv2 --artifacts-dir signed ` +
  `--upload-source-code ".output/${sources}" --approval-timeout 900000`);
console.log('\nDone: the signed .xpi is in signed/. Drag it into Firefox to install it.');
