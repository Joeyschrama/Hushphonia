// With the filter off, the output must be the input, only later.
import assert from 'node:assert';
import { SpeechSoftener, LATENCY } from '../extension/dsp.js';

const n = 96000;
const l = new Float32Array(n), r = new Float32Array(n), a = new Float32Array(n), b = new Float32Array(n);
for (let i = 0; i < n; i++) {
  l[i] = Math.random() - 0.5;
  r[i] = Math.sin(i * 0.05) * 0.3;
}
const dsp = new SpeechSoftener({ enabled: false });
for (let i = 0; i < n; i += 128) {
  dsp.process(l.subarray(i, i + 128), r.subarray(i, i + 128), a.subarray(i, i + 128), b.subarray(i, i + 128));
}
let worst = 0;
for (let i = 9000; i < n - 9000; i++) {
  worst = Math.max(worst, Math.abs(a[i + LATENCY] - l[i]), Math.abs(b[i + LATENCY] - r[i]));
}
assert(worst < 1e-5, `largest difference ${worst}`);
console.log('passthrough ok, largest difference', worst);
