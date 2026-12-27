// Draws the pictures for the Chrome Web Store and Firefox Add-ons pages into store/images.
// Needs playwright-core (installed in tests) and Chromium (CHROME=/path/to/chromium).
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';

const root = path.resolve(import.meta.dirname, '..');
const { chromium } = createRequire(path.join(root, 'tests/package.json'))('playwright-core');
const out = path.join(root, 'store/images');
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] });
const dataUrl = (buffer, type) => `data:${type};base64,${buffer.toString('base64')}`;

// ---------- the real popup, with made-up channels ----------
const id = (c) => 'UC' + c.repeat(22);
async function popup(scheme, store, meter, { open = false, clip = null } = {}) {
  const page = await browser.newPage({ viewport: { width: 350, height: 300 }, deviceScaleFactor: 3, colorScheme: scheme });
  await page.addInitScript(({ store, meter, channel }) => {
    const tab = { id: 1, active: true, title: 'The history of the teapot - YouTube' };
    const status = { state: 'active', playing: true, meter, error: '', channel };
    globalThis.chrome = {
      storage: { local: { get: async () => store, set: async () => {} }, onChanged: { addListener() {} } },
      tabs: { query: async () => [tab], sendMessage: async () => status },
    };
  }, { store, meter, channel: { id: id('x'), name: 'Tea & Talks' } });
  await page.goto('file://' + path.join(root, 'extension/popup.html'));
  await page.waitForTimeout(700);
  if (open) await page.locator('#channelCard').evaluate((e) => { e.open = true; });
  const png = await page.locator(clip || 'body').screenshot();
  await page.close();
  return dataUrl(png, 'image/png');
}
const light = await popup('light', {}, { p: 0.62, t: 0.18, s: 0.41, lip: 0.27 });
const sliders = await popup('light', {}, { p: 0.62, t: 0.18, s: 0.41, lip: 0.27 }, { clip: '#rows' });
const own = {
  presets: [{ id: 'm', name: 'British voices', values: { p: 95, t: 60, s: 70, lip: 90, max: 26 } }],
  channels: {
    [id('x')]: { name: 'Tea & Talks', profile: { preset: 'm' } },
    [id('y')]: { name: 'Slow Woodwork', profile: { preset: 'light' } },
    [id('z')]: { name: 'Night Sky Weekly', profile: { preset: 'strong' } },
  },
};
const dark = await popup('dark', own, { p: 0.7, t: 0.34, s: 0.52, lip: 0.2 });
const channels = await popup('dark', own, { p: 0.7, t: 0.34, s: 0.52, lip: 0.2 }, { open: true });

// ---------- shared shapes ----------
const mark = fs.readFileSync(path.join(root, 'store/logo/icon.svg'), 'utf8');
const BARS = 'M26 34v60M45 48v32M64 57v14M83 60v8M102 62v4';
const place = (css, html) => `<div style="position:absolute;${css}">${html}</div>`;
const icon = (css) => `<img src="${dataUrl(Buffer.from(mark), 'image/svg+xml')}" style="position:absolute;${css}">`;
const card = (src, css) => `<img src="${src}" style="position:absolute;border-radius:14px;box-shadow:0 24px 60px #0009;${css}">`;
const sun = (x, y, d) => place(`left:${x}px;top:${y}px;width:${d}px;height:${d}px;border-radius:50%;background:linear-gradient(#ffe9c4,#f3b79a 75%,#c98c86)`, '');
// Lines that are restless on the left and calm down to the right.
function ripples(w, h, base, { lines = 9, gap = 5, height = 26, calmAt = 0.63, stroke = 1.6 } = {}) {
  const paths = Array.from({ length: lines }, (_, i) => {
    const pts = [];
    for (let x = 0; x <= w; x += 4) {
      const calm = Math.max(0.1, 1 - x / (w * calmAt));
      pts.push(`${x},${(base + i * gap + Math.sin(x / 23 + i * 0.35) * height * calm * Math.sin(x / 71 + i * 0.12)).toFixed(1)}`);
    }
    return `<path d="M${pts.join('L')}" opacity="${(0.5 - i * (0.42 / lines)).toFixed(2)}"/>`;
  }).join('');
  return `<svg width="${w}" height="${h}" style="position:absolute;inset:0" fill="none" stroke="#9fe3d3" stroke-width="${stroke}">${paths}</svg>`;
}
const headline = (x, y, title, text, width = 460) => place(`left:${x}px;top:${y}px;width:${width}px`,
  `<div style="font-size:54px;font-weight:800;letter-spacing:-.04em;line-height:1.06;text-wrap:balance">${title}</div>
   <div style="font-size:23px;line-height:1.45;color:#c9e6de;margin-top:20px">${text}</div>`);

// ---------- a made-up video, with the real Hushphonia button ----------
const button = fs.readFileSync(path.join(root, 'extension/content.js'), 'utf8').match(/setAttribute\('d', '([^']+)'\)/)[1];
const teapot = `
  <rect width="960" height="540" fill="#e9c9a3"/><rect y="372" width="960" height="168" fill="#8c5544"/>
  <rect x="86" y="54" width="200" height="236" rx="6" fill="#f8ead2"/><path d="M186 54v236M86 172h200" stroke="#cda27f" stroke-width="8"/>
  <ellipse cx="500" cy="412" rx="236" ry="20" fill="#6d3e33"/>
  <path d="M640 262c92-34 118 104-8 112" fill="none" stroke="#1d6a5e" stroke-width="24"/>
  <path d="M364 336c-66-4-76-68-112-86l22-14c44 14 58 44 108 48z" fill="#1d6a5e"/>
  <path d="M352 306c0-62 62-98 148-98s148 36 148 98c0 60-46 104-88 104H440c-42 0-88-44-88-104z" fill="#2b7a6b"/>
  <path d="M352 306c0-6 1-12 2-18 90 24 202 24 292 0 1 6 2 12 2 18-92 26-204 26-296 0z" fill="#ffe9c4"/>
  <path d="M432 214c8-24 128-24 136 0z" fill="#1d6a5e"/><circle cx="500" cy="184" r="13" fill="#1d6a5e"/>
  <path d="M246 214c-16-26 18-40 2-68M270 206c-12-20 12-34 2-54" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".75"/>
  <path d="M722 366h104c0 34-20 50-52 50s-52-16-52-50z" fill="#ffe9c4"/><path d="M824 374c30-4 28 30-8 28" fill="none" stroke="#ffe9c4" stroke-width="8"/>`;
const glyph = (d, extra = '') => `<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ${extra}><path d="${d}"/></svg>`;
function player(css, w, on = true) {
  return place(`${css};width:${w}px`, `<div style="position:relative;border-radius:14px;overflow:hidden;box-shadow:0 24px 60px #0007;line-height:0">
    <svg width="${w}" height="${(w * 9) / 16}" viewBox="0 0 960 540">${teapot}</svg>
    <div style="position:absolute;inset:auto 0 0 0;height:96px;background:linear-gradient(#0000,#000b)"></div>
    <div style="position:absolute;left:18px;right:18px;bottom:54px;height:4px;border-radius:2px;background:#fff5"><div style="width:38%;height:100%;border-radius:2px;background:#fff"></div></div>
    <div style="position:absolute;left:20px;right:20px;bottom:12px;display:flex;align-items:center;gap:18px;font-size:16px;line-height:30px">
      ${glyph('M8 5v14M16 5v14')}${glyph('M4 9v6h4l5 4V5L8 9zM17 9c1.500 2 1.500 4 0 6')}<span>4:12 / 11:05</span><span style="flex:1"></span>
      <span style="display:flex;border-radius:10px;padding:4px;margin:-4px 0;outline:2px solid #ffe9c4">${glyph(button, `style="opacity:${on ? 1 : 0.4}"`)}</span>
      ${glyph('M4 6h16v12H4zM8 14h8')}${glyph('M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5')}
    </div></div>`);
}

async function draw(name, width, height, html, { transparent = false } = {}) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.setContent(`<style>*{box-sizing:border-box}html,body{margin:0;background:transparent}
    body{position:relative;overflow:hidden;width:${width}px;height:${height}px;font-family:Inter,"Segoe UI",system-ui,sans-serif;color:#eef7f4;
    ${transparent ? '' : 'background:linear-gradient(160deg,#0b2430 0%,#0f3a3d 48%,#1d6a5e 100%)'}}</style>${html}`);
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(out, name + '.png'), omitBackground: transparent });
  await page.close();
}

// ---------- icons: Chrome asks for 96 px artwork in a 128 px picture ----------
await draw('chrome-icon-128', 128, 128, icon('left:16px;top:16px;width:96px'), { transparent: true });
for (const s of [32, 64, 128, 512]) await draw(`icon-${s}`, s, s, icon(`left:0;top:0;width:${s}px`), { transparent: true });

// ---------- promo pictures ----------
await draw('chrome-promo-small-440x280', 440, 280, `
  ${sun(120, 22, 200)}${ripples(440, 280, 236, { lines: 7, gap: 6, height: 17, calmAt: 0.8 })}
  <svg style="position:absolute;left:128px;top:30px" width="184" height="184" viewBox="0 0 128 128" stroke="#0f3a3d" stroke-width="11" stroke-linecap="round"><path d="${BARS}"/></svg>`);
await draw('chrome-promo-marquee-1400x560', 1400, 560, `
  ${sun(690, 50, 460)}${ripples(1400, 560, 490)}
  ${card(light, 'left:1040px;top:44px;width:296px;transform:rotate(4deg)')}
  ${card(dark, 'left:806px;top:40px;width:290px;transform:rotate(-3deg)')}
  ${icon('left:84px;top:92px;width:84px')}
  ${place('left:82px;top:200px;font-size:92px;font-weight:800;letter-spacing:-.045em;line-height:1', 'Hushphonia')}
  ${place('left:86px;top:318px;font-size:29px;line-height:1.38;color:#c9e6de', 'Softer speech for YouTube.<br>Less P, T and S. The same voice.')}`);

// ---------- screenshots ----------
const W = 1280, H = 800;
await draw('screenshot-1-overview', W, H, `
  ${place('left:64px;top:52px;font-size:54px;font-weight:800;letter-spacing:-.04em;line-height:1.06', 'Softer P, T and S on YouTube')}
  ${place('left:66px;top:126px;font-size:23px;color:#c9e6de', 'Turns down the sounds that bother you, live, while you watch.')}
  ${player('left:64px;top:240px', 716)}
  ${card(light, 'left:806px;top:150px;width:410px')}`);
await draw('screenshot-2-sliders', W, H, `
  ${sun(690, 150, 500)}${ripples(W, H, 700)}
  ${headline(64, 210, 'A slider for each sound', 'Turn down only what bothers you. The bars show what is being softened right now.', 440)}
  ${card(sliders, 'left:566px;top:142px;width:650px;border-radius:19px')}`);
await draw('screenshot-3-before-after', W, H, `
  ${place('left:64px;top:52px;font-size:54px;font-weight:800;letter-spacing:-.04em;line-height:1.06', 'Softer edges, the same voice')}
  ${place('left:66px;top:126px;font-size:23px;color:#c9e6de', 'Sounds are softened, not erased, so speech stays easy to follow.')}
  <img src="${dataUrl(fs.readFileSync(path.join(root, 'docs/images/before-after.webp')), 'image/webp')}" style="position:absolute;left:64px;top:206px;width:1152px;box-shadow:0 24px 60px #0007;border-radius:14px">
  ${place('left:66px;top:722px;font-size:18px;color:#a9cbc3', 'A computer-made word shaped like “pipe”, run through the real filter with the Strong preset.')}`);
await draw('screenshot-4-channels', W, H, `
  ${sun(700, 130, 540)}${ripples(W, H, 700)}
  ${headline(64, 210, 'A preset for each channel', 'Save your own settings and keep them for one channel. They switch by themselves when you open a video.')}
  ${card(channels, 'left:770px;top:42px;height:716px')}`);
await draw('screenshot-5-compare', W, H, `
  ${place('left:64px;top:52px;font-size:54px;font-weight:800;letter-spacing:-.04em;line-height:1.06', 'Compare with one click')}
  ${place('left:66px;top:126px;font-size:23px;color:#c9e6de', 'Use the button in the player or press Alt+Shift+S. Lips and sound stay in sync.')}
  ${place('left:64px;top:224px;font-size:23px;font-weight:700', 'Softened')}${player('left:64px;top:268px', 564)}
  ${place('left:652px;top:224px;font-size:23px;font-weight:700', 'Original')}${player('left:652px;top:268px', 564, false)}
  ${ripples(W, H, 712)}`);

// ---------- wordmark ----------
for (const [name, color] of [['dark', '#12353a'], ['light', '#eef7f4']]) {
  await draw(`logo-for-${name === 'dark' ? 'light' : 'dark'}-background`, 1080, 240, `${icon('left:20px;top:20px;width:200px')}
    ${place(`left:262px;top:48px;font-size:140px;font-weight:800;letter-spacing:-.045em;line-height:1;color:${color}`, 'Hushphonia')}`, { transparent: true });
}
await browser.close();
