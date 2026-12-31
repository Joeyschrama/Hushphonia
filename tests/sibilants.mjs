// The first instants of an S must be as soft as the rest of it, and the filter
// must keep working whatever the very first sound is.
import assert from 'node:assert';
import { SpeechSoftener, LATENCY } from '../extension/dsp.js';

const SR = 48000;
const full = { p: 100, t: 100, s: 100, lip: 100, max: 36 };
let seed = 11;
const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;

// 0.3 s of voice, 0.12 s of hiss, repeated.
function speech(seconds, offset = 0) {
  const x = new Float32Array(SR * seconds);
  let a = 0, b = 0;
  for (let i = 0; i < x.length; i++) {
    const t = ((i + offset) / SR) % 0.5, n = noise();
    const hiss = n - 2 * a + b; // tilts the noise towards the highs
    b = a; a = n;
    if (t < 0.3) for (let h = 1; h < 8; h++) x[i] += (0.12 / h) * Math.sin((2 * Math.PI * 130 * h * i) / SR);
    else if (t < 0.42) x[i] = 0.05 * hiss * Math.min(1, (t - 0.3) / 0.002, (0.42 - t) / 0.002);
  }
  return x;
}
function run(x) {
  const input = new Float32Array(x.length + LATENCY + 128), out = new Float32Array(input.length);
  input.set(x);
  new SpeechSoftener(full).process(input, input, out, new Float32Array(input.length));
  return out.subarray(LATENCY, LATENCY + x.length);
}
const level = (y, from, to) => {
  let s = 0, n = 0;
  for (let i = Math.round(from * SR) + 1; i < to * SR; i++, n++) s += (y[i] - y[i - 1]) ** 2;
  return 10 * Math.log10(s / n + 1e-12);
};

const x = speech(4), y = run(x);
const start = level(y, 3.302, 3.31) - level(x, 3.302, 3.31);
const middle = level(y, 3.34, 3.4) - level(x, 3.34, 3.4);
assert(middle < -20, `middle of S only ${middle.toFixed(1)} dB softer`);
assert(start < -20, `start of S only ${start.toFixed(1)} dB softer`);

// Begin at many different moments; a burst in the first frame once broke the filter.
for (let ms = 0; ms < 60; ms++) {
  const late = new Float32Array(SR);
  late.set(speech(1 - ms / 1000, 0.3 * SR), Math.round((ms / 1000) * SR));
  const from = 0.5 + ms / 1000;
  const cut = level(run(late), from + 0.03, from + 0.08) - level(late, from + 0.03, from + 0.08);
  assert(cut < -8, `starting at ${ms} ms: only ${cut.toFixed(1)} dB softer`);
}
console.log(`sibilants ok: start ${start.toFixed(1)} dB, middle ${middle.toFixed(1)} dB`);
