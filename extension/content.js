(() => {
  const FILTER_MS = (2560 / 48000) * 1000; // LATENCY in dsp.js
  let store = structuredClone(Hush.DEFAULTS);
  let channel = null;         // { id, name } of the video being watched
  let ctx = null;
  let ready = null;           // promise: AudioContext with the filter loaded
  let moduleReady = false;
  let error = '';
  const attached = new Map(); // video -> { node, meter, picture }
  const waiting = new Set();
  const blocked = new Set();  // videos whose sound another extension already plays

  // Firefox starts a new copy of this script in open tabs after an update or after
  // switching the extension off and on, while the audio of the old copy plays on.
  // Without this, the sound would be heard twice.
  const pageWindow = window.wrappedJSObject; // Firefox only
  const inherited = new WeakSet();
  if (pageWindow?.hushphoniaAudio) {
    try {
      // The page can put anything here, so only ever call the browser's own close().
      AudioContext.prototype.close.call(new XPCNativeWrapper(pageWindow.hushphoniaAudio)).catch(() => {});
      for (const v of document.querySelectorAll('video')) inherited.add(v);
    } catch { /* not ours */ }
  }
  document.querySelectorAll('canvas[data-hushphonia], .hushphonia-button').forEach((e) => e.remove());

  // Firefox gives every extension its own copy of a video's sound. Next to an
  // equalizer, the filtered sound would play on top of theirs, 53 ms later.
  // (Chrome refuses the second one by itself.)
  const takenByOther = (v) => v.mozAudioCaptured === true && !inherited.has(v);
  function isShared() {
    for (const v of blocked) if (!v.isConnected) blocked.delete(v);
    return [...blocked].some((v) => !v.paused) || (blocked.size > 0 && attached.size === 0);
  }

  // Firefox only lets the audio thread have objects that belong to the page.
  const forPage = (o) => (typeof cloneInto === 'function' ? cloneInto(o, window) : o);
  const nodeSettings = () => forPage({
    enabled: store.enabled,
    sync: store.sync,
    ...Hush.valuesOf(store, Hush.profileFor(store, channel?.id)),
  });

  const loaded = Hush.load().then((s) => { store = s; apply(); });
  chrome.storage.onChanged.addListener(async () => {
    store = await Hush.load();
    apply();
  });

  let badge = null;
  function apply() {
    for (const { node, picture } of attached.values()) {
      node.port.postMessage(nodeSettings());
      picture.refresh();
    }
    if (store.enabled) document.querySelectorAll('video').forEach(consider);
    drawButtons();
    const text = store.enabled && isShared() ? '!' : Hush.badge(store, Hush.profileFor(store, channel?.id));
    if (window === top && text !== badge) {
      badge = text;
      chrome.runtime.sendMessage({ badge: text }).catch(() => { badge = null; });
    }
  }

  // The page is not trusted: accept nothing but a well-formed id and a name.
  document.addEventListener('hushphonia-channel', (e) => {
    let d;
    try { d = JSON.parse(e.detail); } catch { return; }
    if (!/^UC[\w-]{22}$/.test(d?.id) || typeof d.name !== 'string') return;
    channel = { id: d.id, name: d.name.slice(0, 100) };
    loaded.then(apply);
  });
  document.dispatchEvent(new CustomEvent('hushphonia-ready'));

  // Filter + audio buffer + output device (grows a lot with bluetooth).
  let deviceMs = 0;
  function measureDevice() {
    const now = ((ctx.baseLatency || 0) + (ctx.outputLatency || 0)) * 1000;
    // Ignore small wobbles, otherwise the picture stutters.
    if (Math.abs(now - deviceMs) > 12) deviceMs = Math.min(now, 500);
  }
  const pictureDelay = () =>
    (store.sync ? Math.max(0, FILTER_MS + deviceMs + store.nudge) : 0);

  function prepare() {
    ready ??= (async () => {
      await loaded;
      ctx = new AudioContext({ sampleRate: 48000, latencyHint: 'interactive' });
      if (pageWindow) pageWindow.hushphoniaAudio = ctx;
      await ctx.audioWorklet.addModule(chrome.runtime.getURL('worklet.js'));
      moduleReady = true;
      ctx.onstatechange = attachWaiting;
    })().catch((e) => { error = String(e); throw e; });
    return ready;
  }

  // Only reroute sound when that is sure to work; otherwise the video would go silent.
  const usable = (v) =>
    !v.muted && !v.paused && !v.mediaKeys &&
    (v.srcObject || v.currentSrc.startsWith('blob:') || v.currentSrc.startsWith(location.origin));

  async function consider(video) {
    await loaded;
    if (attached.has(video) || !store.enabled || !usable(video)) return;
    waiting.add(video);
    try { await prepare(); } catch { return; }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    attachWaiting();
  }

  function attachWaiting() {
    if (!moduleReady || ctx.state !== 'running') return;
    for (const video of waiting) {
      waiting.delete(video);
      if (attached.has(video)) continue;
      if (takenByOther(video)) {
        if (!blocked.has(video)) { blocked.add(video); apply(); }
        continue;
      }
      try {
        // Build the chain first, reroute the video last.
        const node = new AudioWorkletNode(ctx, 'hushphonia', {
          numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2],
          channelCount: 2, channelCountMode: 'explicit', processorOptions: nodeSettings(),
        });
        node.connect(ctx.destination);
        const entry = { node, meter: null, picture: null };
        node.port.onmessage = (e) => { entry.meter = e.data; measureDevice(); };
        const source = ctx.createMediaElementSource(video);
        // If the filter ever fails, the normal sound plays on.
        node.onprocessorerror = () => {
          error = 'filter stopped';
          entry.picture?.stop();
          source.disconnect();
          source.connect(ctx.destination);
        };
        source.connect(node);
        measureDevice();
        entry.picture = new PictureDelay(video, pictureDelay);
        attached.set(video, entry);
        error = '';
      } catch (e) {
        error = String(e);
      }
    }
  }

  // On/off button in the player's own control bar.
  const SVG = 'http://www.w3.org/2000/svg';
  function makeButton() {
    const b = document.createElement('button');
    b.className = 'ytp-button hushphonia-button';
    b.style.cssText = 'display:inline-flex;align-items:center;justify-content:center;vertical-align:top;padding:0';
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.style.cssText = 'width:24px;height:24px;pointer-events:none';
    const path = document.createElementNS(SVG, 'path');
    path.setAttribute('d', 'M4 6v12M8 8.5v7M12 10.5v3M16 11.5v1M20 11.8v.4');
    path.setAttribute('stroke', '#fff');
    path.setAttribute('stroke-width', '2.2');
    path.setAttribute('stroke-linecap', 'round');
    svg.append(path);
    b.append(svg);
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      chrome.storage.local.set({ enabled: !store.enabled });
    });
    return b;
  }
  function drawButtons() {
    for (const bar of document.querySelectorAll('.ytp-right-controls')) {
      const home = bar.querySelector('.ytp-right-controls-left') || bar;
      let b = bar.querySelector('.hushphonia-button');
      if (!b) {
        b = makeButton();
        home.prepend(b);
      }
      const label = `Hushphonia: ${store.enabled ? 'on' : 'off (original sound)'}`;
      if (b.title !== label) {
        b.title = label;
        b.setAttribute('aria-label', label);
        b.setAttribute('aria-pressed', String(store.enabled));
        b.firstChild.style.opacity = store.enabled ? '1' : '0.4';
      }
    }
  }

  const onMedia = (e) => {
    if (!(e.target instanceof HTMLVideoElement)) return;
    consider(e.target);
    loaded.then(drawButtons);
  };
  document.addEventListener('playing', onMedia, true);
  document.addEventListener('volumechange', onMedia, true);

  // Browsers sometimes only start audio after a click or key press.
  const wake = () => {
    if (ctx && ctx.state === 'suspended') ctx.resume().then(attachWaiting, () => {});
  };
  document.addEventListener('pointerdown', wake, true);
  document.addEventListener('keydown', wake, true);

  chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
    if (msg !== 'status') return;
    for (const [v, a] of attached) if (!v.isConnected) a.picture.hide();
    if (window !== top && attached.size === 0 && blocked.size === 0) return;
    let meter = null, playing = false;
    for (const [v, a] of attached) if (!v.paused) { playing = true; meter = a.meter; }
    const state = isShared() ? 'shared'
      : attached.size ? 'active'
      : error ? 'error'
      : waiting.size ? 'click' : 'idle';
    reply({ state, playing, meter, error, channel, delay: Math.round(pictureDelay()) });
  });
})();
