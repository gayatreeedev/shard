# Shard

Push a slider and watch a photo break apart. Shard splits an image into labelled cells, then
stretches a single row or column of pixels across each cell (a slit-scan smear). The more you push,
the more it breaks. Crop it for Instagram and save it.

**Try it:** https://gayatreeedev.github.io/shard/

Everything runs in your browser. Your photos are never uploaded anywhere.

## Features

- **Distortion slider.** Vertical on desktop, horizontal along the bottom on phones. Cells split
  more where the photo has detail, so the subject breaks up first and flat backgrounds stay calm.
- **Your own images.** Use **+ Add image**, drag and drop a file, or paste one (Cmd/Ctrl+V).
- **Instagram crops.** Original, 1:1 and 3:4 for posts, 9:16 for stories. Drag the image to
  reposition the crop.
- **Download.** Saves a PNG of just the image, at least 1080px wide (9:16 → 1080×1920). On phones it
  opens the share sheet, so you can save to Photos or post straight away.
- **Sound.** Four generated electronic tracks (Glitch Pulse, Neon Arp, Acid Line, Chip Bounce). Each
  time you turn sound on, the next track plays. Listen to them on `sound-options.html`.

## Keyboard (desktop)

| Key | Action |
|---|---|
| ↑ / ↓, scroll | Distortion up / down |
| R | New random cell layout |
| S | Download |
| M | Sound on / off |

## Run it locally

No build step and no dependencies. Clone the repo and open `index.html` in a browser.

```sh
git clone https://github.com/gayatreeedev/shard.git
cd shard
open index.html        # or double-click it
```

## How it works

- `index.html` holds the page and the distortion engine (canvas 2D). The image is split with a binary
  space partition guided by local contrast. Each cell has its own slider thresholds for when it
  splits, smears and fades to white.
- `music.js` synthesises the soundtrack live with the Web Audio API, so there are no audio files.
- `demo.js` holds the demo photo as a data URL, so the page also works when opened straight from disk.

## Credits

- Cookie card type: Inter by Rasmus Andersson, [SIL Open Font License](fonts/Inter-OFL.txt).
- Inspired by subdivision / slit-scan glitch artworks.

## License

[MIT](LICENSE). The licence covers the code. The demo photo is included for demonstration only.
