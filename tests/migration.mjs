// Version 2.0.1 fixed a picture that came 20 ms late. A correction made by hand
// before that must be taken back once, and only once.
import assert from 'node:assert';
import fs from 'node:fs';
import vm from 'node:vm';

const code = fs.readFileSync(new URL('../extension/background.js', import.meta.url), 'utf8');
async function update(stored) {
  const state = { ...stored }, quiet = { addListener() {} };
  let installed;
  vm.runInNewContext(code, {
    importScripts() {},
    Hush: { load: async () => ({}), badge: () => '' },
    chrome: {
      action: { setBadgeBackgroundColor() {}, setBadgeText() {} },
      runtime: { onMessage: quiet, onStartup: quiet, onInstalled: { addListener: (f) => { installed = f; } } },
      commands: { onCommand: quiet },
      storage: {
        onChanged: quiet,
        local: { get: async () => ({ ...state }), set: async (x) => { Object.assign(state, x); } },
      },
    },
  });
  await installed();
  await installed();
  return state.nudge;
}
assert.equal(await update({ nudge: -20 }), 0);
assert.equal(await update({}), 0);
assert.equal(await update({ nudge: -50 }), -30);
assert.equal(await update({ nudge: 30 }), 30);
assert.equal(await update({ nudge: -20, nudgeFixed: true }), -20);
console.log('migration ok');
