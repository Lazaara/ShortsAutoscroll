<img src="icons/icon128.png" width="72" align="left" alt="Reels Autoscroll icon" />

# Reels Autoscroll

A small Chrome/Chromium extension that automatically advances to the next short or reel when the current one ends — on **YouTube Shorts**, **Instagram Reels**, and **Facebook Reels**. Optionally skips ads and caps how long you spend on any single reel.

![Manifest V3](https://img.shields.io/badge/Manifest-V3-blue) ![License: MIT](https://img.shields.io/badge/License-MIT-green)

<br clear="left" />

> **Heads up:** this is a personal/hobby tool. It automates page interaction and (optionally) skips sponsored content, which runs against the terms of service of the sites it touches. Use it for yourself, at your own risk. See [Disclaimer](#disclaimer).

<!-- Tip: drop a short screen-recording GIF of it in action here. -->

## Features

- **Auto-advance** — moves to the next reel as the current one finishes, instead of looping forever.
- **Three platforms** — YouTube Shorts, Instagram Reels, Facebook Reels, from one extension.
- **Skip ads** — best-effort detection of sponsored reels (English *Sponsored* and Vietnamese *Được tài trợ*), skipped automatically.
- **Too long, didn't watch** — set a max watch time; any reel longer than that gets skipped at the cap.
- **Hotkey** — toggle on/off with `Alt+Shift+S` from anywhere.
- **No tracking** — settings live in local storage; nothing is collected or sent anywhere.

## Install (load unpacked)

This isn't on the Chrome Web Store, so you load it directly:

1. Download or clone this repo. (If you grabbed a `.zip`, unzip it to a **permanent** folder — Chrome loads the extension from this folder, so don't delete it.)
2. Open `chrome://extensions`.
3. Turn on **Developer mode** (top-right).
4. Click **Load unpacked** and select the folder containing `manifest.json`.
5. Open a Short/Reel, click the extension icon, and switch **Auto-advance** on (or press `Alt+Shift+S`).

> After loading or updating the extension, **refresh any already-open** YouTube/Instagram/Facebook tabs — the content script only injects on a fresh page load.

Works in any Chromium browser with extension support (Chrome, Edge, Brave, etc.).

## Usage

Everything is controlled from the toolbar popup:

| Setting | What it does |
| --- | --- |
| **Auto-advance** | Master on/off. Also toggleable with `Alt+Shift+S`. |
| **Skip ads** | Skips reels flagged as sponsored, a moment after they appear. |
| **Too long, didn't watch** | When on, skips any reel once playback passes the cap below. |
| **Skip after** | The watch-time cap, 5–60s (only used when *Too long, didn't watch* is on). |
| **Skip when … left** | How close to the natural end (0–2s) to advance. `0` lets reels play fully. |

Short reels still end naturally; the watch cap only ever triggers on reels *longer* than it.

## How it works

The logic lives in [`content.js`](content.js) and is shared across all three sites, with a small per-site config for the parts that differ.

- **Active reel detection** — picks the `<video>` whose center is nearest the viewport center. (Play-state is deliberately *not* used; during transitions an off-screen video can keep playing for a moment, which caused mis-detection.)
- **End detection** — reels loop, so the `ended` event is unreliable. Instead it polls `currentTime` against `duration` and fires within the *Skip when* offset. The watch cap is a second trigger on `currentTime`.
- **Change verification** — Instagram and Facebook stream via MediaSource and expose no usable `src`, so "did the reel actually change?" is answered with a source-independent signature (element identity + duration + poster), not the URL.
- **Advancing** — tries, in order: the platform's Next button → a synthetic `ArrowDown` → scrolling the feed container → a wheel event. Each attempt is **verified**, and the first method that works is **locked in** so later advances fire only that one method — which is what prevents double-scrolling.
- **Ad detection** — when a new reel appears, scans the on-screen overlay text for ad markers and skips if found, with a re-check shortly after in case the badge renders late.

### Project structure

```
.
├── manifest.json     # MV3 manifest, host permissions, hotkey command
├── content.js        # all the detection + advance logic
├── background.js     # service worker: handles the toggle hotkey
├── popup.html        # toolbar popup UI
├── popup.js          # popup <-> storage wiring
├── icons/            # 16 / 48 / 128 px icons
├── LICENSE
└── README.md
```

## Troubleshooting

**Nothing happens.** Refresh the tab — the script only injects on fresh loads. Confirm the URL is an actual reel/shorts page and that *Auto-advance* is on.

**Enable debug logs.** Logging is off by default. Turn it on at runtime from the page's DevTools console (`F12`):

```js
chrome.storage.local.set({ debug: true })
```

You'll then see `[Reels Autoscroll] …` lines for end detection and each advance attempt. Set it back to `false` to silence.

**Manually test advancing.** From the console, force one advance without waiting for a reel to end:

```js
__shortsNext()
```

The log shows which method worked (`✓ advanced via …`) or that all failed.

**It broke after a site update.** These platforms change their markup often. The most fragile pieces are the Next-button selectors in the per-site config in `content.js` — but because advancing falls back to scroll/wheel and re-learns the working method, it usually keeps working even when a selector goes stale. If a platform stops advancing entirely, the button selectors for that site are the first thing to update.

## Limitations & caveats

- **Ad skipping is best-effort.** It detects ads by their on-screen label, so a reel can only be identified *after* it loads — there's a brief beat before the skip. Badge text is locale-dependent; if your ads use different wording, add it to the `AD_RX` pattern in `content.js`. A real reel whose caption contains a word like "sponsored" could occasionally be skipped (toggle the feature off if that's annoying).
- **DOM-dependent.** It reads the page like a user would, so platform redesigns can break it until selectors are updated.
- **Watch cap is playback time**, not wall-clock — paused/buffering time doesn't count toward it.

## Contributing

Issues and PRs welcome — especially updated selectors when a platform changes, or additional ad-badge wordings for other languages. The whole thing is plain JS with no build step: edit, reload the extension at `chrome://extensions`, refresh the tab.

## Disclaimer

This project automates interaction with YouTube, Instagram, and Facebook, and can skip sponsored content. That is generally against those services' terms of service. It is provided for personal, educational use only, with no warranty (see [LICENSE](LICENSE)). You are responsible for how you use it. It is not affiliated with, endorsed by, or connected to Google/YouTube, Meta/Instagram, or Facebook; those names are used only to describe where the extension works.

## License

[MIT](LICENSE)
