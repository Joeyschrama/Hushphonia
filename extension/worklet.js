import { SpeechSoftener, LATENCY } from './dsp.js';

const wet = (s) => s.enabled || s.sync;

class SoftenerProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.dsp = new SpeechSoftener(options.processorOptions);
    this.silent = 0;
    this.on = wet(options.processorOptions);
    this.mix = this.on ? 1 : 0;
    this.blocks = 0;
    this.zero = new Float32Array(128);
    this.port.onmessage = (e) => { this.on = wet(e.data); this.dsp.set(e.data); };
  }

  process(inputs, outputs) {
    const input = inputs[0], out = outputs[0];
    const l = input[0] || this.zero, r = input[1] || l;
    let quiet = true;
    for (let i = 0; i < l.length; i++) {
      if (l[i] !== 0 || r[i] !== 0) { quiet = false; break; }
    }
    this.silent = quiet ? this.silent + l.length : 0;
    // Video paused: nothing to compute once the last sound is out.
    if (this.silent <= LATENCY + 512) this.dsp.process(l, r, out[0], out[1]);
    // Filter off without picture sync: the original sound, without the filter's
    // delay. With sync on the delay stays, so on/off compares without a jump.
    const goal = this.on ? 1 : 0;
    if (this.mix !== goal || goal === 0) {
      for (let i = 0; i < l.length; i++) {
        this.mix = goal ? Math.min(1, this.mix + 0.001) : Math.max(0, this.mix - 0.001);
        out[0][i] = out[0][i] * this.mix + l[i] * (1 - this.mix);
        out[1][i] = out[1][i] * this.mix + r[i] * (1 - this.mix);
      }
    }
    if (++this.blocks % 24 === 0) this.port.postMessage(this.dsp.meter);
    return true;
  }
}

registerProcessor('hushphonia', SoftenerProcessor);
