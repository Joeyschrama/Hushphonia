// Shared by the page script, the popup and the background worker.
globalThis.Hush = (() => {
  const KEYS = ['p', 't', 's', 'lip', 'max']; // four strengths in %, max reduction in dB
  const BUILTIN = [
    { id: 'light', name: 'Light', values: { p: 45, t: 35, s: 35, lip: 45, max: 14 } },
    { id: 'balanced', name: 'Balanced', values: { p: 85, t: 70, s: 65, lip: 85, max: 24 } },
    { id: 'strong', name: 'Strong', values: { p: 100, t: 100, s: 100, lip: 100, max: 36 } },
  ];
  const DEFAULTS = {
    enabled: true,
    sync: true,
    nudge: 0,
    profile: { preset: 'balanced' }, // or { base, values } after moving a slider
    presets: [],                     // own presets: { id, name, values }
    channels: {},                    // channelId -> { name, profile }
  };

  const allPresets = (s) => [...BUILTIN, ...s.presets];
  const findPreset = (s, id) => allPresets(s).find((p) => p.id === id);
  const profileFor = (s, channelId) =>
    (channelId && Object.hasOwn(s.channels, channelId) ? s.channels[channelId].profile : s.profile);

  function valuesOf(s, profile) {
    return profile.values || (findPreset(s, profile.preset) || BUILTIN[1]).values;
  }
  // Short label for the toolbar icon.
  function badge(s, profile) {
    if (!s.enabled) return 'off';
    const p = findPreset(s, profile.preset);
    return p ? [...p.name].slice(0, 3).join('').toUpperCase() : '•••';
  }

  async function load() {
    const raw = await chrome.storage.local.get(null);
    const s = { ...structuredClone(DEFAULTS) };
    for (const k of Object.keys(DEFAULTS)) if (raw[k] !== undefined) s[k] = raw[k];
    // Slider positions from version 1.
    if (raw.p !== undefined && !raw.profile) {
      const v1 = { p: 85, t: 70, s: 65, lip: 85, ...raw };
      const same = v1.p === 85 && v1.t === 70 && v1.s === 65 && v1.lip === 85;
      if (!same) {
        s.profile = { base: 'balanced', values: { p: v1.p, t: v1.t, s: v1.s, lip: v1.lip, max: 24 } };
      }
    }
    return s;
  }

  return { KEYS, BUILTIN, DEFAULTS, allPresets, findPreset, profileFor, valuesOf, badge, load };
})();
