// Holds the picture back as long as the sound: every video frame is copied on
// the GPU and shown a moment later on a canvas that exactly covers the video.
globalThis.PictureDelay = class {
  constructor(video, delayMs) {
    this.video = video;
    this.delayMs = delayMs;   // function: wanted delay in ms
    this.queue = [];          // { canvas, due }
    this.spare = [];
    this.canvas = null;
    this.raf = 0;
    this.lastDraw = 0;
    this.steps = [];          // recent times between screen refreshes
    this.refreshMs = 1000 / 60;
    this.onFrame = this.onFrame.bind(this);
    this.draw = this.draw.bind(this);
    this.place = this.place.bind(this);
    this.resize = new ResizeObserver(this.place);
    this.resize.observe(video);
    this.moves = new MutationObserver(this.place);
    this.moves.observe(video, { attributes: true, attributeFilter: ['style', 'class'] });
    this.rvfc = video.requestVideoFrameCallback(this.onFrame);
  }

  // Nobody sees less than 40 ms; the plain video stays in that case.
  get needed() {
    return this.delayMs() >= 40 && document.pictureInPictureElement !== this.video;
  }

  onFrame(now, meta) {
    this.rvfc = this.video.requestVideoFrameCallback(this.onFrame);
    if (!this.needed) return this.hide();
    const { video } = this;
    const dpr = window.devicePixelRatio || 1;
    const scale = Math.min(1, Math.max(
      (video.clientWidth * dpr) / video.videoWidth,
      (video.clientHeight * dpr) / video.videoHeight,
    ) || 1);
    const w = Math.max(2, Math.round(video.videoWidth * scale));
    const h = Math.max(2, Math.round(video.videoHeight * scale));
    let c = this.spare.pop();
    if (!c || c.width !== w || c.height !== h) c = new OffscreenCanvas(w, h);
    c.getContext('2d', { alpha: false }).drawImage(video, 0, 0, w, h);
    this.queue.push({ canvas: c, due: (meta.expectedDisplayTime || now) + this.delayMs() });
    if (this.queue.length > 40) this.spare.push(this.queue.shift().canvas);
    if (!this.raf) this.raf = requestAnimationFrame(this.draw);
  }

  draw(now) {
    this.raf = 0;
    let show = null;
    this.measureRefresh(now);
    // What we draw now is only on screen one refresh later, so draw that much
    // earlier. Half a refresh of slack on top picks the nearest moment.
    while (this.queue.length && this.queue[0].due <= now + 1.5 * this.refreshMs) {
      if (show) this.recycle(show.canvas);
      show = this.queue.shift();
    }
    if (show) {
      const src = show.canvas;
      this.show();
      const c = this.canvas;
      if (c.width !== src.width || c.height !== src.height) {
        c.width = src.width;
        c.height = src.height;
      }
      c.getContext('2d', { alpha: false }).drawImage(src, 0, 0);
      this.recycle(src);
    }
    if (this.queue.length) this.raf = requestAnimationFrame(this.draw);
  }

  measureRefresh(now) {
    const step = now - this.lastDraw;
    this.lastDraw = now;
    if (step < 3 || step > 45) return; // same frame, or a pause in drawing
    this.steps.push(step);
    if (this.steps.length < 15) return;
    this.refreshMs = this.steps.sort((a, b) => a - b)[7];
    this.steps.length = 0;
  }

  recycle(c) {
    if (this.spare.length < 3) this.spare.push(c);
  }

  show() {
    const { video } = this;
    if (!this.canvas) {
      this.canvas = document.createElement('canvas');
      this.canvas.dataset.hushphonia = '';
      this.canvas.setAttribute('aria-hidden', 'true');
    }
    if (this.canvas.previousSibling !== video) {
      video.after(this.canvas);
      this.place();
    }
  }

  place() {
    const { video, canvas } = this;
    if (!canvas || !canvas.isConnected) return;
    const s = getComputedStyle(video);
    Object.assign(canvas.style, {
      position: 'absolute', margin: '0', padding: '0', border: '0', pointerEvents: 'none',
      left: video.offsetLeft + 'px', top: video.offsetTop + 'px',
      width: video.offsetWidth + 'px', height: video.offsetHeight + 'px',
      maxWidth: 'none', maxHeight: 'none',
      objectFit: s.objectFit, objectPosition: s.objectPosition,
      transform: s.transform, transformOrigin: s.transformOrigin,
      borderRadius: s.borderRadius, zIndex: s.zIndex,
      opacity: s.opacity, visibility: s.visibility,
      display: s.display === 'none' ? 'none' : 'block',
    });
  }

  hide() {
    this.canvas?.remove();
    this.queue.length = 0;
    this.spare.length = 0;
  }

  // Right after switching off, even while the video is paused.
  refresh() {
    if (!this.needed) this.hide();
  }

  stop() {
    this.video.cancelVideoFrameCallback(this.rvfc);
    cancelAnimationFrame(this.raf);
    this.resize.disconnect();
    this.moves.disconnect();
    this.hide();
  }
};
