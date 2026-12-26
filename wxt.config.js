import { defineConfig } from 'wxt';
import { resolve } from 'node:path';
import { DOCVIEWER_MATCHES } from './utils/matches.js';

export default defineConfig({
  // `npm run dev` only builds and hot-reloads: the extension is loaded once into the normal browser
  // (logged in to Canvas) instead of a fresh profile WXT would launch.
  webExt: { disabled: true },
  // The sources zip for Mozilla's review must never carry signed builds, the AMO keys or local notes.
  zip: { excludeSources: ['signed/**', '.env*', 'docs/**', 'AGENTS.md', 'CLAUDE.md'] },
  manifest: ({ browser }) => ({
    name: '__MSG_extName__',
    short_name: '__MSG_extShortName__',
    description: '__MSG_extDescription__',
    default_locale: 'en',
    // scripting + optional hosts: "Enable on this site" for schools with their own Canvas domain
    // (entrypoints/background.js); activeTab lets the popup see the current tab's address.
    permissions: ['storage', 'scripting', 'activeTab'],
    host_permissions: DOCVIEWER_MATCHES,
    optional_host_permissions: ['*://*/*'],
    ...(browser === 'firefox' && { optional_permissions: ['*://*/*'] }),   // MV2 has no optional_host_permissions
    web_accessible_resources: [
      { resources: ['vendor/pdf-lib.min.js'], matches: DOCVIEWER_MATCHES },
    ],
    ...(browser === 'firefox' && {
      browser_specific_settings: {
        gecko: {
          id: 'canvas-go@eliwulfy',
          // world: 'MAIN' (Firefox 128+) and data_collection_permissions (Firefox 140+)
          strict_min_version: '140.0',
          data_collection_permissions: { required: ['none'] },
        },
      },
    }),
  }),
  hooks: {
    // Ship pdf-lib inside the extension (no CDN: extensions may not load remote code)
    'build:publicAssets': (_wxt, files) => {
      files.push({
        absoluteSrc: resolve('node_modules/pdf-lib/dist/pdf-lib.min.js'),
        relativeDest: 'vendor/pdf-lib.min.js',
      });
      // Licence texts of the bundled libraries must travel with the extension (WXT's npm package has none: public/licenses).
      for (const [lib, file] of [['pdf-lib', 'LICENSE.md'], ['@pdf-lib/standard-fonts', 'LICENSE.md'], ['@pdf-lib/upng', 'LICENSE'],
        ['pako', 'LICENSE'], ['tslib', 'LICENSE.txt'], ['fflate', 'LICENSE']]) {
        files.push({
          absoluteSrc: resolve('node_modules', lib, file),
          relativeDest: `licenses/${lib.replace(/^@/, '').replace('/', '-')}.txt`,
        });
      }
    },
  },
});
