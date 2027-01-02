// The Firefox build in a real Firefox, on a page shaped like YouTube.
// FIREFOX=/path/to/firefox GECKODRIVER=/path/to/geckodriver node firefox.mjs
import assert from 'node:assert';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import https from 'node:https';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
execFileSync('node', [path.join(root, 'tools/build.mjs')]);
const dist = path.join(root, 'dist/firefox');
const ID = JSON.parse(fs.readFileSync(path.join(dist, 'manifest.json'))).browser_specific_settings.gecko.id;
const UUID = '11111111-2222-4333-8444-555555555555';
const SITE = Number(process.env.PORT || 8446), DRIVER = SITE + 1000;
const A = 'UC' + 'a'.repeat(22), B = 'UC' + 'b'.repeat(22);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const page = `<!doctype html><title>Demo - YouTube</title>
<div id=movie_player class=html5-video-player style="position:relative;width:640px;height:360px">
<div class=html5-video-container style="position:relative"><video id=v loop class=html5-main-video style="position:absolute;width:640px;height:360px"></video></div>
<div class=ytp-right-controls style="position:absolute;bottom:0;right:0;z-index:60"><div class=ytp-right-controls-left style="display:flex"></div></div></div>
<style>.ytp-button{width:48px;height:40px;background:#444;border:0}</style>
<script nonce=a>
const v = document.getElementById('v');
window.ch = '${A}';
movie_player.getPlayerResponse = () => ({ videoDetails: { channelId: ch, author: 'Demo ' + ch[2] } });
fetch(location.pathname.replace('/watch', '') + '.webm').then((r) => r.blob()).then((x) => { v.src = URL.createObjectURL(x); });
</script>`;
const server = https.createServer({ key: fs.readFileSync('fixtures/k.pem'), cert: fs.readFileSync('fixtures/c.pem') }, (q, r) => {
  if (q.url.endsWith('.webm')) return r.end(fs.readFileSync(`fixtures${q.url}`));
  r.setHeader('content-type', 'text/html');
  // The same kind of rules as YouTube.
  r.setHeader('content-security-policy', "require-trusted-types-for 'script'; script-src 'nonce-a' 'strict-dynamic'; object-src 'none'");
  r.end(page);
}).listen(SITE);

const driver = spawn(process.env.GECKODRIVER || 'geckodriver', ['--port', String(DRIVER), '--websocket-port', String(DRIVER + 1), '--allow-system-access'], { stdio: 'ignore' });
let session = '';
async function wd(method, url, body) {
  const r = await fetch(`http://127.0.0.1:${DRIVER}${session}${url}`, { method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
  const { value } = await r.json();
  if (value?.error) throw new Error(`${url}: ${value.error}: ${value.message}`);
  return value;
}
const js = (script, ...args) => wd('POST', '/execute/sync', { script, args });
const later = (script, ...args) => wd('POST', '/execute/async', { script: `const done = arguments[arguments.length - 1]; (async () => { ${script} })().then(done, (e) => done('ERR ' + e));`, args });
const go = (url) => wd('POST', '/url', { url });
const click = async (css) => {
  const el = await wd('POST', '/element', { using: 'css selector', value: css });
  await wd('POST', `/element/${Object.values(el)[0]}/click`, {});
};
const tab = (handle) => wd('POST', '/window', { handle });

try {
  await wait(700);
  const s = await wd('POST', '/session', { capabilities: { alwaysMatch: {
    acceptInsecureCerts: true,
    'moz:firefoxOptions': {
      binary: process.env.FIREFOX, args: ['-headless'],
      prefs: {
        'extensions.webextensions.uuids': JSON.stringify({ [ID]: UUID }),
        'network.dns.localDomains': 'www.youtube.com',
        'network.stricttransportsecurity.preloadlist': false,
        'network.proxy.type': 0,
        'media.autoplay.default': 1, // blocked until a click, as Firefox does by default
      },
    },
  } } });
  session = `/session/${s.sessionId}`;
  console.log('Firefox', s.capabilities.browserVersion);
  execFileSync('sh', ['-c', 'rm -f ../firefox.zip && zip -qr ../firefox.zip .'], { cwd: dist });
  await wd('POST', '/moz/addon/install', { path: path.join(root, 'dist/firefox.zip'), temporary: true });

  await go(`https://www.youtube.com:${SITE}/speech/watch`);
  const video = await wd('GET', '/window');
  await wait(800);
  await js("v.addEventListener('click', () => v.play()); movie_player.style.cursor = 'pointer'");
  await click('#v');
  await wait(2500);

  const { handle } = await wd('POST', '/window/new', { type: 'window' });
  await tab(handle);
  await go(`moz-extension://${UUID}/popup.html`);
  await wait(1500);
  const status = () => js("return document.querySelector('#status').textContent");
  assert.match(await status(), /^Softening: Demo/);

  if (process.env.SHOT) fs.writeFileSync(process.env.SHOT, Buffer.from(await wd('GET', '/screenshot'), 'base64'));

  // The filter sees sound and softens it.
  const moved = await later(`let m = 0; for (let i = 0; i < 25; i++) {
    for (const b of document.querySelectorAll('.meter i')) m = Math.max(m, +b.style.transform.slice(7, -1));
    await new Promise((r) => setTimeout(r, 60)); } return m;`);
  assert(moved > 0.05, `meter ${moved}`);
  const info = await later(`const [t] = await chrome.tabs.query({ url: '*://*.youtube.com/*' }); return chrome.tabs.sendMessage(t.id, 'status');`);
  assert.equal(info.state, 'active');
  assert.equal(info.channel.id, A);
  console.log('meter', moved, '| picture delay', info.delay, 'ms');

  // Own preset for one channel; the icon follows the channel.
  const badge = () => later(`const [t] = await chrome.tabs.query({ url: '*://*.youtube.com/*' }); return chrome.action.getBadgeText({ tabId: t.id });`);
  const get = () => later('return chrome.storage.local.get()');
  assert.equal(await badge(), 'BAL');
  await click('#channelOn');
  await js("const p = document.querySelector('#preset'); p.value = 'strong'; p.dispatchEvent(new Event('change', { bubbles: true }))");
  await wait(400);
  assert.equal((await get()).channels[A].profile.preset, 'strong');
  assert.equal(await badge(), 'STR');
  await tab(video);
  await js(`window.wrappedJSObject ? window.wrappedJSObject.ch = '${B}' : window.ch = '${B}'`);
  await wait(1600);
  await tab(handle);
  assert.equal(await badge(), 'BAL');

  // Player button and picture canvas.
  await tab(video);
  const canvases = () => js("return document.querySelectorAll('canvas[data-hushphonia]').length");
  assert.equal(await canvases(), 1);
  assert.equal(await js("return document.querySelectorAll('.hushphonia-button').length"), 1);
  await click('.hushphonia-button');
  await wait(300);
  assert.equal(await js('return v.paused'), false);
  await tab(handle);
  assert.equal((await get()).enabled, false);
  assert.equal(await badge(), 'off');
  await click('#enabled');
  await click('#sync');
  await wait(300);
  await tab(video);
  assert.equal(await canvases(), 0);
  await tab(handle);
  await click('#sync');

  // A fresh copy of the extension in an open tab (update, or off and on) takes over from the old one.
  const install = (p) => wd('POST', '/moz/addon/install', { path: p, temporary: true });
  await tab(video);
  await js('v.play()');
  const state = async () => {
    await tab(handle).catch(() => {});
    const w = await wd('POST', '/window/new', { type: 'tab' });
    await tab(w.handle);
    await go(`moz-extension://${UUID}/popup.html`);
    await wait(1000);
    return later(`const [t] = await chrome.tabs.query({ url: '*://*.youtube.com/*' }); return { ...await chrome.tabs.sendMessage(t.id, 'status'), badge: await chrome.action.getBadgeText({ tabId: t.id }), text: document.querySelector('#status').textContent };`);
  };
  await js('window.oldAudio = window.wrappedJSObject ? window.wrappedJSObject.hushphoniaAudio : window.hushphoniaAudio');
  assert.equal(await js('return window.oldAudio.state'), 'running');
  await install(path.join(root, 'dist/firefox.zip'));
  await wait(1500);
  assert.equal(await js('return window.oldAudio.state'), 'closed');
  for (let i = 0; i < 20 && await canvases() !== 1; i++) await wait(200);
  assert.equal(await canvases(), 1);
  assert.equal(await js("return document.querySelectorAll('.hushphonia-button').length"), 1);
  assert.equal((await state()).state, 'active');

  // Next to an equalizer the sound would be heard twice: stay off and say so.
  const eq = path.join(root, 'dist/equalizer');
  fs.mkdirSync(eq, { recursive: true });
  fs.writeFileSync(path.join(eq, 'manifest.json'), JSON.stringify({
    manifest_version: 3, name: 'Equalizer', version: '1', host_permissions: ['*://*.youtube.com/*'],
    browser_specific_settings: { gecko: { id: 'equalizer@test' } },
    content_scripts: [{ matches: ['*://*.youtube.com/*'], js: ['eq.js'] }],
  }));
  fs.writeFileSync(path.join(eq, 'eq.js'), `document.addEventListener('playing', (e) => {
    const c = new AudioContext(); c.createMediaElementSource(e.target).connect(c.destination); }, { capture: true, once: true });`);
  execFileSync('sh', ['-c', 'rm -f ../equalizer.zip && zip -qr ../equalizer.zip .'], { cwd: eq });
  await install(path.join(root, 'dist/equalizer.zip'));
  await tab(video);
  await go(`https://www.youtube.com:${SITE}/speech/watch`);
  await wait(800);
  await js("v.addEventListener('click', () => v.play())");
  await click('#v');
  await wait(2000);
  assert.equal(await canvases(), 0);
  const shared = await state();
  assert.equal(shared.state, 'shared');
  assert.equal(shared.badge, '!');
  assert.match(shared.text, /another extension/);
  if (process.env.SHOT) fs.writeFileSync(process.env.SHOT.replace('.png', '-shared.png'), Buffer.from(await wd('GET', '/screenshot'), 'base64'));

  console.log('ALL OK');
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  if (session) await wd('DELETE', '').catch(() => {});
  driver.kill();
  server.close();
  server.closeAllConnections();
}
