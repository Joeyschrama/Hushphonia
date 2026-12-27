// Redraws the pictures in the README. Needs playwright-core (installed in tests),
// Chromium (CHROME=/path/to/chromium) and ffmpeg. Run from the repository root.
import { createRequire } from 'module';
import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { SpeechSoftener, LATENCY } from '../extension/dsp.js';

const root = path.resolve(import.meta.dirname, '..');
const { chromium } = createRequire(path.join(root, 'tests/package.json'))('playwright-core');
const out = path.join(root, 'docs/images');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hush-'));
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] });
const webp = (from, to) => execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', from, '-c:v', 'libwebp', '-quality', '90', path.join(out, to)]);
const dataUrl = (file, type) => `data:${type};base64,${fs.readFileSync(file).toString('base64')}`;

// ---------- the real popup, with a made-up channel ----------
const CHANNEL = 'UC' + 'x'.repeat(22);
async function popup(name, scheme, store, meter) {
  const page = await browser.newPage({ viewport: { width: 350, height: 300 }, deviceScaleFactor: 3, colorScheme: scheme });
  await page.addInitScript(({ store, meter, CHANNEL }) => {
    const tab = { id: 1, active: true, title: 'The history of the teapot - YouTube' };
    const status = { state: 'active', playing: true, meter, error: '', channel: { id: CHANNEL, name: 'Tea & Talks' } };
    globalThis.chrome = {
      storage: { local: { get: async () => store, set: async () => {} }, onChanged: { addListener() {} } },
      tabs: { query: async () => [tab], sendMessage: async () => status },
    };
  }, { store, meter, CHANNEL });
  await page.goto('file://' + path.join(root, 'extension/popup.html'));
  await page.waitForTimeout(700);
  const file = path.join(tmp, name + '.png');
  await page.locator('body').screenshot({ path: file });
  webp(file, name + '.webp');
  await page.close();
  return dataUrl(file, 'image/png');
}
const light = await popup('popup-light', 'light', {}, { p: 0.62, t: 0.18, s: 0.41, lip: 0.27 });
const mine = { p: 95, t: 60, s: 70, lip: 90, max: 26 };
const dark = await popup('popup-dark', 'dark', {
  presets: [{ id: 'm', name: 'British voices', values: mine }],
  channels: { [CHANNEL]: { name: 'Tea & Talks', profile: { preset: 'm' } } },
}, { p: 0.7, t: 0.34, s: 0.52, lip: 0.2 });

// ---------- a generated word shaped like "pipe", through the real filter ----------
const SR = 48000;
function word() {
  let seed = 7;
  const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  const x = new Float32Array(SR * 0.62);
  const burst = (at, gain, tail) => {
    let lp = 0;
    for (let i = 0; i < SR * tail; i++) {
      const t = i / SR;
      lp += 0.35 * (noise() - lp);
      const env = Math.min(1, t / 0.001) * (Math.exp(-t / 0.007) + 0.3 * Math.exp(-t / 0.03));
      x[Math.round(at * SR) + i] += gain * lp * env;
    }
  };
  burst(0.08, 0.95, 0.055);
  // Vowel: pulses at voice pitch through three moving resonances.
  const from = 0.135, to = 0.36;
  const state = [[0, 0], [0, 0], [0, 0]];
  let phase = 0;
  for (let i = Math.round(from * SR); i < to * SR; i++) {
    const u = (i / SR - from) / (to - from);
    phase += (125 - 20 * u) / SR;
    let pulse = 0;
    if (phase >= 1) { phase -= 1; pulse = 1; }
    let y = 0;
    [[750 - 350 * u, 90, 1], [1200 + 750 * u, 110, 0.5], [2550, 160, 0.2]].forEach(([f, bw, g], k) => {
      const r = Math.exp((-Math.PI * bw) / SR), s = state[k];
      const v = pulse + 2 * r * Math.cos((2 * Math.PI * f) / SR) * s[0] - r * r * s[1];
      s[1] = s[0]; s[0] = v;
      y += g * v * Math.sin((2 * Math.PI * f) / SR);
    });
    x[i] += 0.42 * y * Math.min(1, u / 0.12, (1 - u) / 0.18);
  }
  burst(0.44, 0.9, 0.07);
  return x;
}
const original = word();
const n = original.length, REPEAT = 5; // a few repeats, so the filter knows the voice level
const input = new Float32Array(n * REPEAT + LATENCY + 128);
for (let r = 0; r < REPEAT; r++) input.set(original, r * n);
const left = new Float32Array(input.length), right = new Float32Array(input.length);
new SpeechSoftener({ p: 100, t: 100, s: 100, lip: 100, max: 36 }).process(input, input, left, right);
const softened = left.subarray((REPEAT - 1) * n + LATENCY, REPEAT * n + LATENCY);
const peak = (a, f, t) => a.subarray(f * SR, t * SR).reduce((m, v) => Math.max(m, Math.abs(v)), 0);
for (const [k, f, t] of [['first P', 0.07, 0.13], ['vowel', 0.17, 0.33], ['last P', 0.43, 0.5]]) {
  console.log(k, (20 * Math.log10(peak(softened, f, t) / peak(original, f, t))).toFixed(1), 'dB');
}
function wave(a, w, h) {
  const top = [], bottom = [], step = a.length / w, max = 0.95;
  for (let px = 0; px < w; px++) {
    let hi = 0, lo = 0;
    for (let i = Math.floor(px * step); i < (px + 1) * step; i++) { hi = Math.max(hi, a[i]); lo = Math.min(lo, a[i]); }
    top.push(`${px},${(h / 2 - (hi / max) * (h / 2) - 0.8).toFixed(1)}`);
    bottom.unshift(`${px},${(h / 2 - (lo / max) * (h / 2) + 0.8).toFixed(1)}`);
  }
  return `<path d="M${top.join('L')}L${bottom.join('L')}Z"/>`;
}

async function draw(name, width, height, html) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2 });
  await page.setContent(`<style>*{box-sizing:border-box}html,body{margin:0;background:transparent}
    body{width:${width}px;height:${height}px;font-family:Inter,"Segoe UI",system-ui,sans-serif;color:#eef7f4}</style>${html}`);
  await page.waitForTimeout(200);
  const file = path.join(tmp, name + '.png');
  await page.screenshot({ path: file, omitBackground: true });
  webp(file, name + '.webp');
  await page.close();
}

// ---------- banner ----------
const icon = dataUrl(path.join(root, 'extension/icon128.png'), 'image/png');
const ripples = Array.from({ length: 9 }, (_, i) => {
  const pts = [];
  for (let x = 0; x <= 1200; x += 6) {
    const calm = Math.max(0.12, 1 - x / 760);
    const y = 505 + i * 5 - 22 + Math.sin(x / 23 + i * 0.35) * 26 * calm * Math.sin(x / 71 + i * 0.12);
    pts.push(`${x},${y.toFixed(1)}`);
  }
  return `<path d="M${pts.join('L')}" opacity="${(0.42 - i * 0.04).toFixed(2)}"/>`;
}).join('');
await draw('banner', 1200, 570, `
  <div style="position:relative;width:1200px;height:570px;border-radius:14px;overflow:hidden;background:linear-gradient(160deg,#0b2430 0%,#0f3a3d 48%,#1d6a5e 100%)">
    <div style="position:absolute;left:566px;top:34px;width:440px;height:440px;border-radius:50%;background:linear-gradient(#ffe9c4,#f3b79a 75%,#c98c86);opacity:.92"></div>
    <svg width="1200" height="570" style="position:absolute;inset:0" fill="none" stroke="#9fe3d3" stroke-width="1.6">${ripples}</svg>
    <img src="${light}" style="position:absolute;left:876px;top:60px;width:272px;border-radius:12px;transform:rotate(4deg);box-shadow:0 24px 60px #0008">
    <img src="${dark}" style="position:absolute;left:664px;top:62px;width:276px;border-radius:12px;transform:rotate(-3deg);box-shadow:0 24px 60px #000a">
    <img src="${icon}" style="position:absolute;left:58px;top:104px;width:78px;border-radius:19px;box-shadow:0 6px 24px #0006">
    <div style="position:absolute;left:58px;top:204px;font-size:78px;font-weight:800;letter-spacing:-.045em;line-height:1">Hushphonia</div>
    <div style="position:absolute;left:60px;top:304px;font-size:24px;line-height:1.38;color:#c9e6de">Softer speech for YouTube.<br>Less P, T and S. The same voice.</div>
  </div>`);

// ---------- before and after ----------
const row = (label, note, color, a, y) => `
  <div style="position:absolute;left:44px;top:${y + 68}px;width:190px"><div style="font-size:23px;font-weight:700">${label}</div>
  <div style="font-size:16px;line-height:1.4;color:#a9cbc3;margin-top:4px">${note}</div></div>
  <svg style="position:absolute;left:250px;top:${y}px" width="910" height="200" fill="${color}">${wave(a, 910, 200)}</svg>`;
const x = (t) => 250 + (t / 0.62) * 910;
const mark = (from, to, text) => `<div style="position:absolute;left:${x(from)}px;width:${x(to) - x(from)}px;top:20px;height:470px;border-radius:10px;background:#ffffff0d;text-align:center;padding-top:9px;font-size:17px;font-weight:600;color:#d7ece6">${text}</div>`;
await draw('before-after', 1200, 510, `
  <div style="position:relative;width:1200px;height:510px;border-radius:14px;overflow:hidden;background:linear-gradient(160deg,#0b2430,#123f41)">
    ${mark(0.07, 0.132, 'P')}${mark(0.142, 0.365, 'I (vowel)')}${mark(0.43, 0.51, 'P')}
    ${row('Original', 'Two hard bursts of air', '#f3a58c', original, 56)}
    ${row('Hushphonia', 'The voice stays', '#7fd8c4', softened, 276)}
  </div>`);
await browser.close();
fs.rmSync(tmp, { recursive: true });
