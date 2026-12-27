// Chrome runs this as a service worker; Firefox loads settings.js through the manifest.
if (typeof importScripts === 'function') importScripts('settings.js');

chrome.action.setBadgeBackgroundColor({ color: '#2b7a6b' });

// Tabs without a video show the general setting; YouTube tabs report their own,
// because a channel can have its own preset.
async function showState() {
  const s = await Hush.load();
  await chrome.action.setBadgeText({ text: Hush.badge(s, s.profile) });
}
chrome.runtime.onMessage.addListener((msg, sender) => {
  if (typeof msg?.badge === 'string' && sender.tab) {
    chrome.action.setBadgeText({ tabId: sender.tab.id, text: msg.badge }).catch(() => {});
  }
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'toggle') return;
  const { enabled } = await Hush.load();
  await chrome.storage.local.set({ enabled: !enabled });
});
chrome.storage.onChanged.addListener(showState);
chrome.runtime.onStartup.addListener(showState);
chrome.runtime.onInstalled.addListener(async () => {
  // Up to 2.0.0 the picture came about 20 ms late. People who corrected that
  // by hand would otherwise get the correction twice. Runs once.
  const { nudge = 0, nudgeFixed } = await chrome.storage.local.get(['nudge', 'nudgeFixed']);
  if (!nudgeFixed) {
    await chrome.storage.local.set({ nudgeFixed: true, nudge: nudge < 0 ? Math.min(0, nudge + 20) : nudge });
  }
  showState();
});
