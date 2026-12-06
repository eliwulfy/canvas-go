import { defineConfig } from 'wxt';
import { resolve } from 'node:path';
import { DOCVIEWER_MATCHES } from './utils/matches.js';

export default defineConfig({
  // `npm run dev` only builds and hot-reloads: the extension is loaded once into the normal browser
  // (logged in to Canvas) instead of a fresh profile WXT would launch.
  webExt: { disabled: true },
  manifest: ({ browser }) => ({
    name: '__MSG_extName__',
    short_name: '__MSG_extShortName__',
    description: '__MSG_extDescription__',
    default_locale: 'en',
    permissions: ['storage'],
    host_permissions: DOCVIEWER_MATCHES,
    web_accessible_resources: [
      { resources: ['vendor/pdf-lib.min.js'], matches: DOCVIEWER_MATCHES },
    ],
    ...(browser === 'firefox' && {
      browser_specific_settings: {
        gecko: {
          id: 'canvas-go@eliwulfy',
          // world: 'MAIN' (Firefox 128+) en data_collection_permissions (Firefox 140+)
          strict_min_version: '140.0',
          data_collection_permissions: { required: ['none'] },
        },
      },
    }),
  }),
  hooks: {
    // pdf-lib meeleveren in de extensie (geen CDN: extensies mogen geen externe code laden)
    'build:publicAssets': (_wxt, files) => {
      files.push({
        absoluteSrc: resolve('node_modules/pdf-lib/dist/pdf-lib.min.js'),
        relativeDest: 'vendor/pdf-lib.min.js',
      });
    },
  },
});
