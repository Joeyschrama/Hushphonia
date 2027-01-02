const ROWS = [
  ['p', 'P and B (pipe, pump, perfect)'],
  ['t', 'T, D and K'],
  ['s', 'S, Z and lisping'],
  ['lip', 'Mouth sounds, smacks, breaths'],
  ['max', 'Maximum reduction'],
];
const TEXT = {
  idle: 'Start a video with sound',
  click: 'Click once on the YouTube page',
  none: 'Open or refresh a YouTube page',
  shared: 'Not softening: another extension, such as an equalizer, already plays this sound. Turn it off and reload the page.',
};
const $ = (s) => document.querySelector(s);
const ui = {};
let store = structuredClone(Hush.DEFAULTS);
let target = null;   // tab whose video we show
let status = null;

for (const [key, label] of ROWS) {
  const row = document.createElement('div');
  row.className = 'row';
  const top = document.createElement('div');
  top.className = 'top';
  const lab = document.createElement('label');
  lab.htmlFor = key;
  lab.textContent = label;
  const out = document.createElement('output');
  top.append(lab, out);
  const input = document.createElement('input');
  Object.assign(input, { type: 'range', id: key, min: 0, max: 100, step: 5 });
  row.append(top, input);
  let bar = null;
  if (key === 'max') {
    Object.assign(input, { min: 6, max: 36, step: 1 });
    row.title = 'Lower sounds more natural, higher hides more';
  } else {
    const meter = document.createElement('div');
    meter.className = 'meter';
    meter.title = 'Moves while a sound is being softened';
    bar = document.createElement('i');
    meter.append(bar);
    row.append(meter);
  }
  $('#rows').append(row);
  ui[key] = { input, out, bar };
  input.addEventListener('input', () => {
    const now = profile();
    const values = { ...Hush.valuesOf(store, now), [key]: +input.value };
    setProfile({ base: now.preset || now.base, values });
  });
}

const channelId = () => status?.channel?.id;
const hasOwn = () => !!channelId() && Object.hasOwn(store.channels, channelId());
const profile = () => Hush.profileFor(store, channelId());

function save(change) {
  Object.assign(store, change);
  draw();
  chrome.storage.local.set(change);
}
// Changes go to the channel when it has its own preset, otherwise to all videos.
function setProfile(p, extra = {}) {
  if (hasOwn()) {
    const id = channelId();
    save({ ...extra, channels: { ...store.channels, [id]: { name: status.channel.name, profile: p } } });
  } else save({ ...extra, profile: p });
}

function option(value, text) {
  const o = document.createElement('option');
  o.value = value;
  o.textContent = text;
  return o;
}

function draw() {
  const now = profile(), values = Hush.valuesOf(store, now);
  const base = Hush.findPreset(store, now.preset || now.base);
  const own = base && store.presets.some((p) => p.id === base.id);
  const edited = !!now.values;

  $('#enabled').checked = store.enabled;
  $('main').classList.toggle('off', !store.enabled);

  const list = $('#preset');
  list.replaceChildren(...Hush.BUILTIN.map((p) => option(p.id, p.name)));
  if (store.presets.length) {
    const group = document.createElement('optgroup');
    group.label = 'My presets';
    group.append(...store.presets.map((p) => option(p.id, p.name)));
    list.append(group);
  }
  if (edited) list.prepend(option('', base ? `${base.name} (edited)` : 'Custom'));
  list.value = edited ? '' : base?.id ?? 'balanced';
  $('#update').hidden = !(edited && own);
  $('#saveAs').hidden = !edited;
  $('#remove').hidden = !(own && !edited);

  $('#channelRow').hidden = !status?.channel;
  $('#channelOn').checked = hasOwn();
  $('#channelLabel').textContent = `Use this preset only for ${status?.channel?.name || 'this channel'}`;

  for (const [key] of ROWS) {
    ui[key].input.value = values[key];
    ui[key].out.textContent = key === 'max' ? `${values[key]} dB` : values[key] ? `${values[key]}%` : 'off';
  }
  $('#sync').checked = store.sync;
  $('#nudgeRow').hidden = !store.sync;
  $('#nudge').value = store.nudge;
  $('#nudgeOut').textContent = store.nudge === 0 ? 'automatic'
    : `${Math.abs(store.nudge)} ms ${store.nudge > 0 ? 'later' : 'earlier'}`;

  const entries = Object.entries(store.channels);
  $('#channelCard').hidden = !entries.length;
  $('#channelCard summary').textContent = `Channels with their own preset (${entries.length})`;
  $('#channels').replaceChildren(...entries.map(([id, c]) => {
    const li = document.createElement('li');
    const text = document.createElement('span');
    text.textContent = `${c.name}: ${Hush.findPreset(store, c.profile.preset)?.name || 'Custom'}`;
    const x = document.createElement('button');
    x.textContent = 'Remove';
    x.addEventListener('click', () => forget(id));
    li.append(text, x);
    return li;
  }));
}

function forget(id) {
  const channels = { ...store.channels };
  delete channels[id];
  save({ channels });
}

$('#enabled').addEventListener('change', (e) => save({ enabled: e.target.checked }));
$('#sync').addEventListener('change', (e) => save({ sync: e.target.checked }));
$('#nudge').addEventListener('input', (e) => save({ nudge: +e.target.value }));
$('#preset').addEventListener('change', (e) => { if (e.target.value) setProfile({ preset: e.target.value }); });
$('#channelOn').addEventListener('change', (e) => {
  const id = channelId();
  if (!id) return;
  if (e.target.checked) {
    save({ channels: { ...store.channels, [id]: { name: status.channel.name, profile: profile() } } });
  } else forget(id);
});
$('#update').addEventListener('click', () => {
  const now = profile();
  setProfile({ preset: now.base }, {
    presets: store.presets.map((p) => (p.id === now.base ? { ...p, values: now.values } : p)),
  });
});
const naming = (on) => {
  $('#nameForm').hidden = !on;
  $('#preset').parentElement.hidden = on;
  if (on) { $('#name').value = ''; $('#name').focus(); }
};
$('#saveAs').addEventListener('click', () => naming(true));
$('#cancel').addEventListener('click', () => naming(false));
$('#nameForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('#name').value.trim();
  if (!name) return;
  const preset = { id: crypto.randomUUID(), name, values: { ...Hush.valuesOf(store, profile()) } };
  setProfile({ preset: preset.id }, { presets: [...store.presets, preset] });
  naming(false);
});
$('#remove').addEventListener('click', () => {
  // Everything that used this preset keeps its sound, as custom values.
  const gone = Hush.findPreset(store, profile().preset);
  const keep = (p) => (p.preset === gone.id || p.base === gone.id ? { values: p.values || gone.values } : p);
  save({
    presets: store.presets.filter((p) => p.id !== gone.id),
    profile: keep(store.profile),
    channels: Object.fromEntries(Object.entries(store.channels)
      .map(([id, c]) => [id, { ...c, profile: keep(c.profile) }])),
  });
});
chrome.storage.onChanged.addListener(async () => { store = await Hush.load(); draw(); });

const ask = (tab) => Promise.race([
  chrome.tabs.sendMessage(tab.id, 'status').catch(() => null),
  new Promise((r) => setTimeout(r, 400, null)),
]);

// The video may play in another window: prefer the tab in front of us, then
// whatever is playing, then any YouTube tab.
async function findTarget() {
  const [here] = await chrome.tabs.query({ active: true, currentWindow: true });
  const tabs = await chrome.tabs.query({ url: ['*://*.youtube.com/*', '*://*.youtube-nocookie.com/*'] });
  const found = (await Promise.all(tabs.map(async (tab) => ({ tab, res: await ask(tab) })))).filter((x) => x.res);
  const score = ({ tab, res }) =>
    (res.playing ? 4 : 0) + (tab.id === here?.id ? 2 : 0) + (tab.active ? 1 : 0) + (tab.id === here?.id && res.playing ? 8 : 0);
  found.sort((a, b) => score(b) - score(a) || (b.tab.lastAccessed || 0) - (a.tab.lastAccessed || 0));
  target = found[0]?.tab || null;
}

function drawStatus() {
  let text;
  if (!status) text = TEXT.none;
  else if (!store.enabled) text = 'Off: you hear the original sound';
  else if (status.state === 'active') {
    text = `${status.playing ? 'Softening' : 'Paused'}: ${(target.title || 'YouTube').replace(/^\(\d+\) /, '').replace(/ - YouTube$/, '')}`;
  } else text = TEXT[status.state] || `Does not work on this page (${status.error})`;
  $('#status').textContent = text;
  $('#status').title = text;
  $('#status').classList.toggle('warn', text === TEXT.shared);
  for (const [key] of ROWS) {
    if (!ui[key].bar) continue;
    const v = store.enabled && status?.playing && status.meter ? status.meter[key] : 0;
    ui[key].bar.style.transform = `scaleX(${v.toFixed(3)})`;
  }
}

let turn = 0;
async function poll() {
  if (turn++ % 8 === 0) await findTarget();
  const before = channelId();
  status = target ? await ask(target) : null;
  if (channelId() !== before) draw();
  drawStatus();
  setTimeout(poll, 120);
}

Hush.load().then((s) => {
  store = s;
  draw();
  poll();
});
