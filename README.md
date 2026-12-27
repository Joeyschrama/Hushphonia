# Hushphonia

Softer speech for YouTube. A browser extension that softens hard P/B/T/D/K sounds, sharp S sounds and mouth noises while you watch. Made for misophonia. All sound is processed on your own computer; nothing is sent or recorded.

## Install (Chrome, Edge, Brave, Opera)

1. Go to `chrome://extensions` (Edge: `edge://extensions`).
2. Turn on **Developer mode**.
3. Download this repository (**Code > Download ZIP**), unpack it, choose **Load unpacked** and select the `extension` folder.
4. Refresh open YouTube tabs and start a video.

Keep the folder: the browser runs the extension from it.

**Updating:** click the round arrow on the Hushphonia card, then refresh YouTube.

## Use

- **On/off:** the switch, the button in the YouTube player, or Alt+Shift+S. With picture sync on, switching does not shift the timing, so you can compare directly with the original.
- **Presets:** Light, Balanced and Strong. Move a slider and choose **Save as…** to keep your own.
- **Per channel:** while a video plays, tick **Use this preset only for (channel)**. From then on every change applies to that channel only. Untick it to go back to your general preset.
- **Maximum reduction:** the most any sound may be softened. Lower sounds more natural, higher hides more.
- **Bars under the sliders** move while a sound is being softened, also when the video plays in another window.
- **Toolbar icon** shows the preset in use, `•••` for unsaved settings, or `off`.
- **Keep picture in sync with sound:** the filter needs about 0.1 second, and the picture waits equally long. Windows does not always report bluetooth delay correctly; use **Fine-tune picture** if lips and sound do not match.

## Good to know

- Music and loud background noise make detection less precise.
- Picture-in-picture windows cannot be kept in sync. HDR videos are shown as normal (SDR) video while sync is on.
- Another extension that changes YouTube sound (volume booster, equalizer) can conflict.

## How it works

- `extension/dsp.js`: detects the sounds and softens them, with about 50 ms of look-ahead.
- `extension/worklet.js`: runs that filter on the video's sound.
- `extension/sync.js`: holds the picture back by the same amount.
- `extension/content.js` and `channel.js`: connect it to the YouTube page.

## Tests

Needs Node, ffmpeg, openssl and Chromium. In `tests`:

```sh
npm install
sh make-fixtures.sh
export CHROME=/path/to/chromium
node passthrough.mjs    # filter off: output equals input
node migration.mjs      # upgrade of the sync setting
node ui.mjs             # popup, presets, channels, player button
node picture-delay.mjs  # picture delay as shown on screen
node av-sync.mjs        # flash versus beep
```

`TIMIT=/path/to/timit node quality.mjs` measures how much each kind of sound changes. It needs the TIMIT sample from NLTK (`nltk.download('timit')`), which is not included here.

## License

[MIT](LICENSE)
