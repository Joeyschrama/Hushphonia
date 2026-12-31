// Speech softener: plosives (p/b, t/d/k), sibilants and mouth sounds.
// Works on short frames with ~50 ms of look-ahead, so a sound is already soft
// the moment it starts. No browser APIs: also runs in Node (tests).

const N = 256;            // 5.3 ms at 48 kHz
const HOP = 64;           // 1.3 ms
const BINS = N / 2 + 1;
const LOOK = 36;          // look-ahead in frames (48 ms)
const HIST = 128;         // ring buffer in frames
const FRAME_MS = (HOP / 48000) * 1000;
const EPS = 1e-12;

export const SAMPLE_RATE = 48000;
export const LATENCY = N + LOOK * HOP;
export const DEFAULTS = { enabled: true, p: 85, t: 70, s: 65, lip: 85, max: 24 };

const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const ramp = (x, lo, hi) => clamp((x - lo) / (hi - lo));
const db = (e) => 10 * Math.log10(e + EPS);
const undb = (d) => Math.pow(10, d / 20);
const hz = (f) => Math.round((f / SAMPLE_RATE) * N);
const frames = (ms) => Math.max(1, Math.round(ms / FRAME_MS));

const LAB_HI = 4, LAB_LO = -2;
const PAUSE_MS = 110;
const AHEAD = frames(34);  // future available to the detectors
const VOICE_LAG = frames(20); // how far voicing detection lags

class FFT {
  constructor(n) {
    this.n = n;
    this.cos = new Float32Array(n / 2);
    this.sin = new Float32Array(n / 2);
    for (let i = 0; i < n / 2; i++) {
      this.cos[i] = Math.cos((2 * Math.PI * i) / n);
      this.sin[i] = Math.sin((2 * Math.PI * i) / n);
    }
    const bits = Math.log2(n);
    this.rev = new Uint16Array(n);
    for (let i = 0; i < n; i++) {
      let r = 0;
      for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b);
      this.rev[i] = r;
    }
  }
  run(re, im, inverse) {
    const { n, rev, cos, sin } = this;
    for (let i = 0; i < n; i++) {
      const j = rev[i];
      if (j > i) {
        let t = re[i]; re[i] = re[j]; re[j] = t;
        t = im[i]; im[i] = im[j]; im[j] = t;
      }
    }
    for (let size = 2; size <= n; size <<= 1) {
      const half = size >> 1, step = n / size;
      for (let i = 0; i < n; i += size) {
        for (let k = 0; k < half; k++) {
          const c = cos[k * step], s = inverse ? sin[k * step] : -sin[k * step];
          const a = i + k, b = a + half;
          const tr = re[b] * c - im[b] * s, ti = re[b] * s + im[b] * c;
          re[b] = re[a] - tr; im[b] = im[a] - ti;
          re[a] += tr; im[a] += ti;
        }
      }
    }
  }
}

export class SpeechSoftener {
  constructor(settings = {}) {
    this.set({ ...DEFAULTS, ...settings });
    this.fft = new FFT(N);
    this.win = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      this.win[i] = Math.sqrt(0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
    }
    // Two channels; the second rides along as the imaginary part of one FFT.
    this.inL = new Float32Array(N);
    this.inR = new Float32Array(N);
    this.outL = new Float32Array(N);
    this.outR = new Float32Array(N);
    this.pos = 0;
    this.re = new Float32Array(N);
    this.im = new Float32Array(N);
    this.specRe = Array.from({ length: HIST }, () => new Float32Array(N));
    this.specIm = Array.from({ length: HIST }, () => new Float32Array(N));
    this.power = Array.from({ length: HIST }, () => new Float32Array(BINS));

    const f = () => new Float32Array(HIST).fill(-120);
    this.eLow = f();      // 150-950 Hz: voice
    this.eMid = f();      // 700-3000 Hz
    this.eHigh = f();     // 3-11 kHz
    this.eBody = f();     // 300-1300 Hz: where a P/B burst sits
    this.eEdge = f();     // 1.5-10 kHz: where a T/D/K burst sits
    this.eRel = f();      // 750 Hz-11 kHz: everything that jumps at a release
    this.eTot = f();
    this.voiced = new Float32Array(HIST);
    this.tP = new Float32Array(HIST);   // 0..1 per sound type per frame
    this.tT = new Float32Array(HIST);
    this.tS = new Float32Array(HIST);
    this.tLip = new Float32Array(HIST);
    this.tVoice = new Float32Array(HIST);
    this.overS = new Float32Array(HIST);
    this.overB = new Float32Array(HIST);

    // Low-frequency signal (6 kHz) for voiced/unvoiced detection.
    this.pitchBuf = new Float32Array(512);
    this.pitchPos = 0;
    this.lp = [0, 0, 0];
    this.dec = 0;

    this.floor = new Float32Array(BINS).fill(1);
    this.minNow = new Float32Array(BINS).fill(1e9);
    this.minPrev = new Float32Array(BINS).fill(1e9);
    this.minCount = 0;
    this.smooth = new Float32Array(BINS);
    this.gain = new Float32Array(BINS).fill(1);
    this.target = new Float32Array(BINS);

    this.frame = 0;
    this.ref = -60;
    this.sinceRelease = 1e9;
    this.sinceVoice = 1e9;
    // Must have a value from the very first frame: one NaN here would switch the
    // whole filter off until the page is reloaded.
    this.active = false;
    this.vowelAt = -1;
    this.labial = 0;
    this.sureness = 0;
    this.holdS = 0;       // last sibilant: how sure, how loud, frames left
    this.holdOver = -120;
    this.holdFor = 0;
    this.meter = { p: 0, t: 0, s: 0, lip: 0 };

    this.shapeT = new Float32Array(BINS);
    this.body = new Float32Array(BINS); // voice range, kept while there is voicing
    this.shapeS = new Float32Array(BINS);
    for (let k = 0; k < BINS; k++) {
      const freq = (k * SAMPLE_RATE) / N;
      this.body[k] = 0.85 * (1 - ramp(freq, 700, 2200));
      this.shapeT[k] = 0.45 + 0.55 * ramp(freq, 400, 1800);
      this.shapeS[k] = ramp(freq, 1800, 3800);
    }
  }

  set(settings) {
    this.cfg = { ...(this.cfg || DEFAULTS), ...settings };
    const c = this.cfg, on = c.enabled ? 1 : 0;
    // 100% = deepest cut in dB, never beyond the user's own maximum
    this.cutP = Math.min(c.max, (on * c.p * 36) / 100);
    this.cutT = Math.min(c.max, (on * c.t * 32) / 100);
    this.cutS = Math.min(c.max, (on * c.s * 36) / 100);
    this.cutLip = Math.min(c.max, (on * c.lip * 36) / 100);
  }

  // Processes a block of any length.
  process(l, r, ol, or) {
    for (let i = 0; i < l.length; i++) {
      const p = this.pos;
      const at = N - HOP + p;
      this.inL[at] = l[i];
      this.inR[at] = r[i];
      ol[i] = this.outL[p];
      or[i] = this.outR[p];
      this.pushPitch((l[i] + r[i]) * 0.5);
      if (++this.pos === HOP) {
        this.pos = 0;
        this.step();
      }
    }
  }

  pushPitch(x) {
    const a = 0.11, s = this.lp;
    s[0] += a * (x - s[0]);
    s[1] += a * (s[0] - s[1]);
    s[2] += a * (s[1] - s[2]);
    if (++this.dec === 8) {
      this.dec = 0;
      this.pitchBuf[this.pitchPos] = s[2];
      this.pitchPos = (this.pitchPos + 1) & 511;
    }
  }

  // Highest normalised autocorrelation between 75 and 400 Hz (0..1).
  periodicity() {
    const b = this.pitchBuf, W = 100, end = this.pitchPos;
    const at = (i) => b[(end - 1 - i + 1024) & 511];
    let e0 = 0, mean = 0;
    for (let i = 0; i < W; i++) mean += at(i);
    mean /= W;
    for (let i = 0; i < W; i++) e0 += (at(i) - mean) ** 2;
    if (e0 < 1e-10) return 0;
    let best = 0;
    for (let lag = 15; lag <= 80; lag++) {
      let c = 0, e1 = 0;
      for (let i = 0; i < W; i += 2) {
        const x = at(i) - mean, y = at(i + lag) - mean;
        c += x * y;
        e1 += y * y;
      }
      const v = (2 * c) / Math.sqrt(e0 * 2 * e1 + 1e-20);
      if (v > best) best = v;
    }
    return clamp(best);
  }

  step() {
    const f = this.frame, i = f % HIST;
    const { re, im, win } = this;
    for (let n = 0; n < N; n++) {
      re[n] = this.inL[n] * win[n];
      im[n] = this.inR[n] * win[n];
    }
    this.inL.copyWithin(0, HOP);
    this.inR.copyWithin(0, HOP);
    this.fft.run(re, im, false);
    this.specRe[i].set(re);
    this.specIm[i].set(im);

    const pw = this.power[i];
    for (let k = 0; k < BINS; k++) {
      const m = (N - k) % N;
      pw[k] = (re[k] * re[k] + im[k] * im[k] + re[m] * re[m] + im[m] * im[m]) / 2;
    }
    const band = (lo, hi) => {
      let s = 0;
      for (let k = hz(lo); k <= hz(hi); k++) s += pw[k];
      return db(s);
    };
    this.eLow[i] = band(150, 950);
    this.eMid[i] = band(750, 3000);
    this.eHigh[i] = band(3200, 11000);
    this.eBody[i] = band(300, 1300);
    this.eEdge[i] = band(1500, 10000);
    this.eRel[i] = band(750, 11000);
    this.eTot[i] = band(0, 16000);
    this.voiced[i] = f % 2 ? this.voiced[(i + HIST - 1) % HIST] : this.periodicity();
    this.trackFloor(pw);
    this.trackLevel(this.eTot[i]);

    // Classify with 34 ms of future, apply even later, so that the cut
    // can also start slightly before the detected moment.
    if (f >= 60) this.classify(f - AHEAD);
    this.render(f - LOOK);
    this.frame++;
  }

  trackFloor(pw) {
    for (let k = 0; k < BINS; k++) {
      this.smooth[k] += 0.12 * (pw[k] - this.smooth[k]);
      if (this.smooth[k] < this.minNow[k]) this.minNow[k] = this.smooth[k];
    }
    if (++this.minCount >= frames(700)) {
      this.minCount = 0;
      this.minPrev.set(this.minNow);
      this.minNow.set(this.smooth);
    }
    for (let k = 0; k < BINS; k++) {
      this.floor[k] = Math.min(this.minNow[k], this.minPrev[k]) * 2;
    }
  }

  // Running speech level, which makes everything independent of volume.
  trackLevel(e) {
    if (e > this.ref) this.ref += (e - this.ref) * 0.05;
    else if (e > this.ref - 25) this.ref -= 0.004;
    else if (e > -115) this.ref -= 0.0015;
    if (this.ref < -75) this.ref = -75;
  }

  classify(c) {
    const at = (arr, off) => arr[(c + off) % HIST];
    const i = c % HIST;
    const low = this.eLow[i], mid = this.eMid[i], high = this.eHigh[i], rel = this.eRel[i];
    const tot = this.eTot[i], ref = this.ref;

    // Voiced: periodic, with enough energy in the low range.
    // The analysis window lags, so look slightly ahead.
    const per = at(this.voiced, VOICE_LAG);
    const voice = ramp(per, 0.5, 0.75) * ramp(low - ref, -34, -24);
    this.sinceVoice = voice > 0.5 ? 0 : this.sinceVoice + 1;
    const vowel = ramp(per, 0.55, 0.8) * ramp(low - ref, -24, -14) * ramp(low - high, -6, 4);

    // Sibilants: highs dominate.
    const sib = ramp(high - Math.max(low, mid - 3), -7, 2) * ramp(high - ref, -42, -32);

    // Plosive: after a near-silence everything above 750 Hz jumps.
    let before = 1e9;
    for (let o = -frames(24); o <= -frames(4); o++) {
      const e = at(this.eRel, o);
      if (e < before) before = e;
    }
    const jump = rel - before;
    let quiet = 0, count = 0;
    for (let o = -frames(26); o <= -frames(6); o++) {
      if (at(this.eRel, o) < ref - 22) quiet++;
      count++;
    }
    const closed = quiet / count;
    // A vowel starting after silence jumps too, but is voiced right away.
    const plosive = 1 - ramp(per, 0.65, 0.85) * ramp(low - high, 4, 12);
    if (jump > 14 && plosive > 0.4 && closed > 0.45 && rel > ref - 48 && this.sinceRelease > frames(35)) {
      this.sinceRelease = 0;
      this.sureness = plosive;
      // P/B: low, flat energy; T/D/K: a peak in the highs.
      let eh = 0, el = 0;
      for (let o = 0; o < frames(9); o++) {
        eh += Math.pow(10, at(this.eEdge, o) / 10);
        el += Math.pow(10, at(this.eBody, o) / 10);
      }
      this.labial = ramp(db(eh) - db(el), LAB_HI, LAB_LO);
      this.active = true;
    }

    let burst = 0;
    if (this.active) {
      const t = this.sinceRelease;
      const voicedNow = vowel > 0.5 && t > frames(6);
      if (voicedNow && this.vowelAt < 0) this.vowelAt = t;
      if (this.vowelAt < 0) burst = t < frames(95) ? 1 : 0;
      // Soft start of the vowel after the burst.
      else burst = 0.4 * (1 - ramp(t - this.vowelAt, 0, frames(12)));
      if (burst <= 0) this.active = false;
      burst *= this.sureness;
    }
    if (!this.active) this.vowelAt = -1;
    this.sinceRelease++;

    // Soften, don't erase: how far a sound sticks out above its target level
    // (relative to the voice) decides how many dB may go.
    this.overS[i] = high - ref;
    this.overB[i] = rel - ref;
    this.tP[i] = burst * (this.labial || 0);
    this.tT[i] = burst * (1 - (this.labial || 0));
    this.tS[i] = sib;
    this.tVoice[i] = voice;

    // Smacks and breaths: quiet, unvoiced, and only in real pauses. Right next to
    // voicing, quiet sounds (f, th, h, word endings) belong to the word.
    let voiceAhead = 0;
    for (let o = 0; o <= AHEAD; o += 4) {
      const v = ramp(at(this.voiced, o), 0.6, 0.8) * ramp(at(this.eLow, o) - ref, -34, -24);
      if (v > voiceAhead) voiceAhead = v;
    }
    const pause = ramp(this.sinceVoice, frames(PAUSE_MS), frames(PAUSE_MS + 60)) * (1 - voiceAhead);
    const soft = ramp(tot - ref, -10, -18) * pause;
    // Clicks: a very short peak, absent both before and after.
    const side = Math.max(
      Math.min(at(this.eRel, -frames(8)), at(this.eRel, -frames(11))),
      Math.min(at(this.eRel, frames(9)), at(this.eRel, frames(12))),
    );
    const click = ramp(rel - side, 7, 13);
    this.tLip[i] = Math.max(soft, click * (1 - voice));

    // A sibilant hisses at full strength from its first instant, but is recognised
    // a few ms later. So start the cut early, hold it briefly, and base it on the
    // level of the sibilant itself instead of on the still quiet edge.
    if (sib > 0) {
      for (let o = 1; o <= frames(8); o++) {
        const j = (c - o) % HIST;
        this.tS[j] = Math.max(this.tS[j], sib);
        this.overS[j] = Math.max(this.overS[j], this.overS[i]);
      }
      if (sib >= this.holdS || this.holdFor <= 0) {
        this.holdS = sib;
        this.holdOver = this.overS[i];
      }
      this.holdFor = frames(6);
    }
    if (this.holdFor-- > 0) {
      this.tS[i] = Math.max(this.tS[i], this.holdS);
      this.overS[i] = Math.max(this.overS[i], this.holdOver - 6);
    }

    // The cut must be in place before the sound starts (window length).
    if (burst > 0) {
      for (let o = 1; o <= frames(5); o++) {
        const j = (c - o) % HIST;
        this.tP[j] = Math.max(this.tP[j], this.tP[i]);
        this.tT[j] = Math.max(this.tT[j], this.tT[i]);
      }
    }
  }

  render(r) {
    if (r < 0) return this.shift();
    const j = r % HIST;
    const c = this.cfg;
    const extra = (v) => Math.max(0, v - 85) * 0.6;
    const limit = (over, target, cut) => Math.min(cut, Math.max(0, over - target));
    const p = this.tP[j] * limit(this.overB[j], -42 - 0.2 * c.p - extra(c.p), this.cutP);
    const t = this.tT[j] * limit(this.overB[j], -16 - 0.18 * c.t - extra(c.t), this.cutT);
    const s = this.tS[j] * limit(this.overS[j], -12 - 0.18 * c.s - extra(c.s), this.cutS);
    const lip = this.tLip[j] * this.cutLip;
    const pw = this.power[j];
    const m = this.meter;
    m.p = Math.max(m.p * 0.995, p / 36); m.t = Math.max(m.t * 0.995, t / 32);
    m.s = Math.max(m.s * 0.995, s / 36); m.lip = Math.max(m.lip * 0.995, lip / 36);

    const { gain, floor, re, im, win } = this;
    for (let k = 0; k < BINS; k++) {
      const cut = Math.max(p * (1 - this.tVoice[j] * this.body[k]), t * this.shapeT[k], s * this.shapeS[k], lip);
      let g = 1;
      if (cut > 0.05) {
        g = undb(-cut);
        // Never dive below the background noise: that sounds like dropouts.
        const keep = Math.sqrt(floor[k] / (pw[k] + EPS));
        if (keep > g) g = Math.min(1, keep);
      }
      gain[k] += (g < gain[k] ? 0.6 : 0.28) * (g - gain[k]);
    }
    const sr = this.specRe[j], si = this.specIm[j];
    for (let k = 0; k < N; k++) {
      const g = gain[k < BINS ? k : N - k];
      re[k] = sr[k] * g;
      im[k] = si[k] * g;
    }
    this.fft.run(re, im, true);
    this.shift();
    const norm = 1 / (N * 2); // hann at 75% overlap sums to 2
    for (let n = 0; n < N; n++) {
      this.outL[n] += re[n] * win[n] * norm;
      this.outR[n] += im[n] * win[n] * norm;
    }
  }

  shift() {
    this.outL.copyWithin(0, HOP).fill(0, N - HOP);
    this.outR.copyWithin(0, HOP).fill(0, N - HOP);
  }
}
