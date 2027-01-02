<p align="center">
  <img src="docs/images/banner.webp" alt="Hushphonia: softer speech for YouTube. The popup in light and dark, with a slider for each kind of sound" width="100%">
</p>

<p align="center">
  <a href="https://github.com/Joeyschrama/Hushphonia/releases/latest"><img src="https://raw.githubusercontent.com/Joeyschrama/Hushphonia/badges/release.svg" alt="Latest release"></a>
  <a href="https://github.com/Joeyschrama/Hushphonia/releases"><img src="https://raw.githubusercontent.com/Joeyschrama/Hushphonia/badges/downloads.svg" alt="Number of downloads"></a>
  <a href="https://github.com/Joeyschrama/Hushphonia/stargazers"><img src="https://raw.githubusercontent.com/Joeyschrama/Hushphonia/badges/stars.svg" alt="Number of stars"></a>
  <a href="LICENSE"><img src="https://raw.githubusercontent.com/Joeyschrama/Hushphonia/badges/license.svg" alt="MIT license"></a>
  <a href="#privacy"><img src="https://raw.githubusercontent.com/Joeyschrama/Hushphonia/badges/data.svg" alt="Collects no data"></a>
</p>

<p align="center">
  <a href="https://github.com/Joeyschrama/Hushphonia/releases/latest"><strong>Download</strong></a> ·
  <a href="#before-and-after">Before and after</a> ·
  <a href="#what-you-get">Features</a> ·
  <a href="#installation">Installation</a> ·
  <a href="#usage">Usage</a> ·
  <a href="#troubleshooting">Troubleshooting</a>
</p>

Hushphonia is a browser extension that softens the speech sounds that are hard to bear with misophonia: the popping P in
*pipe* and *pump*, hard T and K, sharp S, lip smacks and breaths. It works live while you watch YouTube, and leaves the
rest of the voice alone.

## Before and after

<p align="center">
  <img src="docs/images/before-after.webp" alt="Sound waves of a word shaped like pipe. In the original both P sounds are tall spikes; with Hushphonia they are almost flat while the vowel stays the same" width="100%">
  <br><sub>A computer-made word shaped like "pipe", run through the real filter with the Strong preset.</sub>
</p>

Measured on 80 recorded American English sentences with the default **Balanced** preset:

| Sound | Change |
|-------|--------|
| P, B, T, D, K, S and Z | about 12 dB softer |
| F, V, TH and H | 3 to 4 dB |
| Vowels, L, R, M and N | less than 1 dB |

10 dB softer sounds roughly half as loud. The sounds are softened, not erased, so speech stays easy to follow.

## What you get

- **A slider for each sound.** P and B, T/D/K, S and lisping, and mouth sounds, each from off to strong.
- **Natural voices.** A sound is only turned down as far as it sticks out above the voice, and never past your own limit.
- **Lips stay in sync.** The filter needs a tenth of a second, so the picture waits exactly as long.
- **Your own presets.** Start from Light, Balanced or Strong, change it and save it under your own name.
- **Per channel.** Give a YouTube channel its own preset. It switches by itself when you open a video.
- **Compare in one click.** A button in the YouTube player, or **Alt+Shift+S**, switches between softened and original.
- **See it work.** Bars show which sounds are being softened, also when the video plays in another window.
- **Chrome and Firefox.** The same filter in both.
- **Private.** Everything happens on your own computer. No account, no uploads.

<table>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="docs/images/popup-light.webp" width="320" alt="The popup in light mode with the Balanced preset">
      <br><sub>The default, <strong>Balanced</strong></sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="docs/images/popup-dark.webp" width="320" alt="The popup in dark mode with an own preset for one channel">
      <br><sub>An own preset for one channel. The popup follows your light or dark mode</sub>
    </td>
  </tr>
</table>

## Installation

| Browser | Version | Download |
|---------|---------|----------|
| Chrome, Edge, Brave and other Chromium browsers | 111 or newer | `hushphonia-chrome-….zip` |
| Firefox for desktop | 140 or newer | `hushphonia-firefox-….xpi`, from release 2.1.0 on |

### Firefox

1. Open the [latest release](https://github.com/Joeyschrama/Hushphonia/releases/latest) in Firefox and click the `.xpi` file.
2. Allow GitHub to install it and choose **Add**.
3. Reload any open YouTube tabs and start a video.

Firefox installs new versions by itself.

### Chrome, Edge and Brave

1. Download the zip from the [latest release](https://github.com/Joeyschrama/Hushphonia/releases/latest) and unzip it into a
   folder you keep.
2. Open `chrome://extensions` (`edge://extensions`, `brave://extensions`).
3. Turn on **Developer mode**.
4. Click **Load unpacked** and select that folder.
5. Reload any open YouTube tabs and start a video.

> [!TIP]
> **Updating:** copy the new files over the same folder, so your settings stay. Then click the round arrow on the
> Hushphonia card and reload YouTube.

## Usage

Click the toolbar icon while a video plays. The icon shows the preset in use, `•••` for changes you have not saved, or
`off`.

| Control | What it does |
|---------|--------------|
| Switch at the top | Softened or original sound. Also **Alt+Shift+S**, or the button in the player |
| Preset list | Light, Balanced, Strong and your own. Move a slider and choose **Save as…** to add one |
| **Use this preset only for …** | Keeps the preset for this channel. Changes then apply to that channel only |
| Four sliders | How much each kind of sound is softened |
| **Maximum reduction** | The most any sound may be turned down. Lower is more natural, higher hides more |
| **Keep picture in sync with sound** | Holds the picture back as long as the sound. On by default |
| **Fine-tune picture** | For devices that report their delay wrongly, such as some bluetooth headphones |

**Still hear one sound too much?** Raise only that slider. **Does the voice sound dull?** Lower **Maximum reduction**
first.

## Troubleshooting

**Nothing changes.** Reload the YouTube tab after installing or updating. If the popup asks for it, click once on the page.

**Lips and sound do not match.** Move **Fine-tune picture**. Without sync the sound is about a tenth of a second late.

**It conflicts with another extension.** Only one extension can change the sound of a video. Turn off volume boosters and
equalizers on YouTube, then reload the page. In Firefox you would otherwise hear the sound twice. Hushphonia stays off and
shows **!** on its icon when it sees this, but it cannot see an equalizer that you turn on after the video has started.

## Known limitations

- Music and loud background noise make it harder to recognise sounds. Switch it off for music videos.
- A picture-in-picture window cannot be kept in sync.
- HDR videos are shown as normal video while sync is on.
- It is not a medical device or a treatment.

## Privacy

The extension makes no network requests of its own and collects nothing. Firefox itself checks GitHub for new versions. Sound is processed live and never recorded. Your
settings, including the channels you gave a preset, stay in this browser.

| Permission | Why it is needed |
|------------|------------------|
| `storage` | Saves your sliders, presets and channels |
| YouTube addresses | The only sites where it runs |

## How it works

A sound can only be softened in time if you know it is coming. The filter therefore listens about 50 ms ahead: it looks
for a short silence followed by a burst (P, T, K), for strong highs (S), and for quiet sounds in the pauses of speech.

| File | What it does |
|------|--------------|
| `extension/dsp.js` | Recognises the sounds and softens them |
| `extension/worklet.js` | Runs the filter on the sound of the video |
| `extension/sync.js` | Holds the picture back by the same time |
| `extension/content.js`, `channel.js` | Connect it to the YouTube page and find the channel |
| `extension/popup.js`, `settings.js` | The popup, presets and saved settings |
| `tools/build.mjs` | Makes the Chrome and Firefox versions from the same code |

## Contributing

Issues and pull requests are welcome. In Chrome there is no build step: load the `extension`
folder, edit, reload the extension, refresh YouTube. For Firefox, run `node tools/build.mjs`, then open
`about:debugging#/runtime/this-firefox`, choose **Load Temporary Add-on** and pick `dist/firefox/manifest.json`.

<details>
<summary><strong>Run the tests</strong></summary>
<br>

You need Node.js, ffmpeg, openssl and Chromium. The Firefox test also needs Firefox, geckodriver, zip and a sound device.

```sh
cd tests
npm install
sh make-fixtures.sh
export CHROME=/path/to/chromium
node passthrough.mjs    # filter off: output equals input
node sibilants.mjs      # an S is soft from its very start
node migration.mjs      # settings survive an update
node ui.mjs             # popup, presets, channels, player button
node picture-delay.mjs  # picture delay as shown on screen
node av-sync.mjs        # flash versus beep
FIREFOX=/path/to/firefox GECKODRIVER=/path/to/geckodriver node firefox.mjs    # the Firefox version
```

`TIMIT=/path/to/timit node quality.mjs` measures how much each kind of sound changes. It needs the TIMIT sample from NLTK
(`nltk.download('timit')`), which is not included here.

`node tools/readme-images.mjs`, from the main folder, redraws the pictures on this page. The badges are drawn by
`tools/badges.mjs`, which runs by itself on GitHub.

</details>

To publish a release, set `version` in `extension/manifest.json`, then push a matching tag such as `v2.1.0`. The workflow
adds both downloads. For Firefox it needs a [Mozilla API key](https://addons.mozilla.org/developers/addon/api/key/) in the
repository secrets `AMO_JWT_ISSUER` and `AMO_JWT_SECRET`; without it only the Chrome version is added.

## Questions and ideas

Is there a sound it misses, or a voice that sounds odd? [Open an issue](https://github.com/Joeyschrama/Hushphonia/issues)
with a link to the video, the time and your preset. If Hushphonia makes videos easier to listen to, a star helps other
people find it.

## License

[MIT](LICENSE)
