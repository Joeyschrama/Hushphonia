// Makes the folders dist/chrome and dist/firefox from the shared code in extension/.
// Only the manifest differs per browser.
import fs from 'node:fs';
import path from 'node:path';

const REPO = 'https://github.com/Joeyschrama/Hushphonia';
const root = path.resolve(import.meta.dirname, '..');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'extension/manifest.json'), 'utf8'));

function firefox({ minimum_chrome_version, ...m }) {
  return {
    ...m,
    // Firefox has no service workers for extensions; it loads the scripts itself.
    background: { scripts: ['settings.js', 'background.js'] },
    browser_specific_settings: {
      gecko: {
        // Never change the id: Firefox would see it as another extension and lose all settings.
        id: 'hushphonia@joeyschrama.github.io',
        strict_min_version: '140.0',
        data_collection_permissions: { required: ['none'] },
        update_url: `${REPO}/releases/latest/download/firefox-updates.json`,
      },
    },
  };
}

for (const [browser, content] of Object.entries({ chrome: manifest, firefox: firefox(manifest) })) {
  const dir = path.join(root, 'dist', browser);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.cpSync(path.join(root, 'extension'), dir, { recursive: true });
  fs.copyFileSync(path.join(root, 'LICENSE'), path.join(dir, 'LICENSE'));
  fs.writeFileSync(path.join(dir, 'manifest.json'), `${JSON.stringify(content, null, 2)}\n`);
}

// Tells installed Firefox copies where the newest signed version is.
const { version } = manifest;
const { id, strict_min_version } = firefox(manifest).browser_specific_settings.gecko;
fs.writeFileSync(path.join(root, 'dist/firefox-updates.json'), `${JSON.stringify({
  addons: {
    [id]: {
      updates: [{
        version,
        update_link: `${REPO}/releases/download/v${version}/hushphonia-firefox-v${version}.xpi`,
        applications: { gecko: { strict_min_version } },
      }],
    },
  },
}, null, 2)}\n`);
console.log(`built ${version}: dist/chrome, dist/firefox`);
