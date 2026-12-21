<p align="center">
  <a href="README.md"><img src="https://img.shields.io/badge/language-English-6D4AFF?style=for-the-badge&labelColor=211F36" alt="English (current)"></a>
  <a href="README.ru.md"><img src="https://img.shields.io/badge/language-%D0%A0%D1%83%D1%81%D1%81%D0%BA%D0%B8%D0%B9-6B7280?style=for-the-badge&labelColor=211F36" alt="Русский"></a>
  <img src="https://img.shields.io/badge/version-1.0-F48C68?style=for-the-badge&labelColor=211F36" alt="Version 1.0">
</p>

<p align="center">
  <a href="https://www.donationalerts.com/r/hanatos"><img src="https://files.donationalerts.com/uploads/qr/8814263/qr_dd68d9b9710c318188cf427215bebda4.png" alt="QR" width="150"></a>
  <br>
  <strong>Support the author</strong> — you can buy me a coffee: <a href="https://www.donationalerts.com/r/hanatos">donationalerts.com/r/hanatos</a><br>
  <sub>Support is voluntary: the plugin stays free and fully functional without it.</sub>
</p>

<p align="center">
  <img src="assets/cover-en.svg" alt="Vision Player — an internal Lampa player with transcoding on the TV box itself" width="100%">
</p>

<h1 align="center">Vision Player for Lampa</h1>

<p align="center">
  An internal player for Lampa: any codec on any TV.<br>
  Transcoding, Dolby Vision, HDR, subtitles and skins — all in a single plugin file.
</p>

<p align="center">
  <strong>Author: Hanatos</strong> · <strong>Version 1.0</strong> · <a href="CHANGELOG.md">Changelog</a> · <a href="https://github.com/iHanatos/vision-player">GitHub</a>
</p>

## What it is

The **Vision Player** plugin intercepts playback in Lampa and solves one problem:
**give the TV a stream it can actually play**.

Two scenarios:

| Scenario | What happens |
| --- | --- |
| **Codec is supported** | The stream plays directly, no gateway involved |
| **Codec is not supported** | The gateway transcodes the stream and serves it as HLS |

The stock Lampa player stays fully intact: panel, timeline, tracks, quality, playlist and
Lampa subtitles all keep working. Only the source changes.

### About the LG G5 OLED (2025, webOS 25)

LG's 2025 flagship supports **Dolby Vision 5/7/8, HDR10 and HLG natively** — it plays 4K
HEVC Main10 video on its own. But it **does not decode DTS or TrueHD**: LG removed DTS
support from the 2025 lineup.

So for the G5 the gateway works in **audio-only mode**: video goes to the TV untouched
(Dolby Vision stays Dolby Vision) and only the audio track is converted to EAC3/AC3,
which the TV understands. Fast and high quality.

| | LG G5 OLED (2025) | webOS 3.x (2016) | Android TV / TV box |
| --- | --- | --- | --- |
| Video | HEVC Main10 4K, DV 5/7/8, HDR10/HLG | H.264 1080p, SDR only | HEVC Main10 4K, depends on the box |
| Audio | AAC, AC3, EAC3 (no DTS/TrueHD) | AAC, AC3 | AAC, AC3, EAC3, often DTS |
| Gateway needed | only for DTS/TrueHD | for almost everything | depends on the stream |

## Installation

### Via CUB

In CUB open **My plugins → Add plugin** and fill in:

| Field | Value |
| --- | --- |
| Name | `Vision Player` |
| URL | `https://github.com/iHanatos/vision-player/releases/latest/download/vision-player.js` |
| Profile | `Common` (all profiles) or the Lampa profile you use |

On Android TV, sign in to the same CUB account (**Settings → Sync**), then go to
**Settings → Extensions → Installed from CUB**, enable **Vision Player** and restart
Lampa.

> This is a permanent link: it always serves the **latest release** straight from GitHub,
> so new versions reach the TV after a Lampa restart — with no CDN delay.
> For a pinned version use
> `https://cdn.jsdelivr.net/gh/iHanatos/vision-player@v1.0/dist/vision-player.js`.

**Without a CUB profile:** in Lampa open **Settings → Extensions → Add plugin**,
paste the same URL and confirm. If the plugin is disabled, enable it and restart Lampa.

## Transcoding gateway

A gateway is only needed where the TV cannot handle the codec. There are two options —
they are fully interchangeable and share the **same HTTP contract**.

### Option 1. App on the TV box (recommended)

**Vision Player Gateway** is a small Android app that installs on Android TV / a TV box
and **runs all the time**: foreground service, auto-start after reboot, a notification
with status.

* The gateway lives **on the box itself**, not on a separate computer.
* The plugin finds it automatically at `http://127.0.0.1:8090` — nothing to configure.
* FFmpeg is installed once: the app looks for a binary on the device (including
  `libffmpeg.so` from the APK's `jniLibs`), can download an `ffmpeg-android-<abi>.tar.gz`
  archive from the URL in its settings, or use an existing binary from Termux.
  No prebuilt FFmpeg archives are published in the repository yet; on Android 10+
  the binary must be bundled into the APK as `jniLibs/<abi>/libffmpeg.so` (see
  [`android/README.md`](android/README.md)).
* The same `/lv/*` contract as the server gateway: the plugin does not care where the
  gateway runs.

**Download APK:** [vision-player-gateway.apk](https://github.com/iHanatos/vision-player/releases/latest/download/vision-player-gateway.apk)
(~3.3 MB, debug-signed, installable on Android TV 5.0+).

App sources and build instructions: [`android/`](android/README.md).

### Option 2. Node.js gateway on a PC or NAS

```bash
cd server
node server.js
```

Default port is `8090`; environment variables are `PORT`, `LV_TOKEN`, `FFMPEG_PATH`,
`FFPROBE_PATH`, `DOVI_PATH`. A ready Docker image is in `server/Dockerfile`.

### Which gateway to choose

| | App on the TV box | Node.js on PC/NAS |
| --- | --- | --- |
| Works without a computer | **yes** | no |
| Transcoding speed | limited by the box | significantly faster |
| Dolby Vision conversion | no (`dovi_tool` is not bundled, DV stays as is) | yes, if `dovi_tool` is installed |
| Maintenance | install once and forget | must keep the process running |

On an LG G5 Dolby Vision plays natively anyway, so DV conversion is not needed — only
`keep` makes sense.

## Features

* **Transcoding.** Modes: **Auto** (decides from the source probe), **No transcoding**, **Always transcode**. Source probe via `ffprobe`: video codec, profile, bitrate, colour space, HDR/Dolby Vision, audio codec, channel count, subtitle tracks.
* **Audio-only mode.** Video is copied untouched (DV stays DV), only the audio track is re-encoded — the main scenario for the LG G5 OLED (2025).
* **Dolby Vision and HDR.** Detection of **DV 5, 7, 8** profiles (including 8.1) on the gateway side. Three output modes: `keep` (leave DV as is — for DV-capable TVs), `hdr10` (convert to HDR10), `sdr` (convert to SDR with a tone map). Tone mapping: `hable`, `mobius`, `reinhard`, `clip`, `bt2390`. HDR10 metadata (master display, MaxCLL) is preserved.
* **Subtitles.** Custom renderer on top of the stock one: **SRT, VTT, ASS, SSA, SMI**. ASS styling: colours, outline, bold, italic, alignment, `\N`, `\h` tags, inline `{\b1}`, `{\i1}`, `{\c&H..&}` tags. Custom size, colour, outline, background, position (bottom / top / centre) and opacity. Time shift is synced with Lampa's `player_subs_shift_time`.
* **Sound.** **On the gateway:** `loudnorm` (target LUFS, dBTP peak) or `dynaudnorm`. **In the player:** WebAudio normalisation — RMS metering, limiter on `DynamicsCompressor`, exponential smoothing, silence gain excluded. Plus a 10-band equalizer.
* **Skins.** Six skins: **Vision** (default), **Neon**, **Minimal**, **Cinema**, **Retro**, **Anime**. Skins only override Lampa CSS classes — the app DOM is untouched and all stock player functions keep working.
* **Torrents.** The player starts torrents the same way as Lampa's native player. Both TorrServer modes: gstreamer (`/gst/{hash}/master.m3u8?index=N&audio=K`) and the plain progressive stream (`/stream/{file}?link={hash}&index=N`). Audio track selection works automatically: Lampa changes the `audio=N` parameter and restarts the video — that URL goes to the gateway as is. Seeking outside the HLS window restarts the session with `-ss`, playback continues from the right spot, subtitles stay in sync.
* **Diagnostics.** Menu item in Lampa → **Vision Player**: platform, device profile, supported codecs, gateway state, FFmpeg version, Dolby Vision availability. Plus a HUD overlay on the player itself.

## How it works

```
Lampa (TV)                           Gateway (TV box / PC / NAS)
────────────────                     ────────────────────────────
PlayerVideo.url(src)                 POST /lv/probe
        │                            ffprobe → codecs, HDR, DV
        ▼
decision: native or transcode  ─────► POST /lv/session
        │                            ffmpeg (+ dovi_tool if available)
        │  ◄────── HLS m3u8 ─────────┘
        ▼
Lampa loads HLS (hls.js or native)
```

Interception happens via `Lampa.PlayerVideo.url()` — the single point every video goes
through: playback start, quality switch and fallback URL on error. The stock Lampa
player stays fully intact: only the source changes.

HLS loading remains on Lampa's side — it chooses hls.js or native HLS itself. The plugin
only supplies the URL.

## Device profiles

The `Auto` profile is detected from real browser capabilities (`canPlayType`), not from
the model name, so it works on unfamiliar devices too.

| Profile | Video | Audio | HDR |
| --- | --- | --- | --- |
| **LG G5 OLED** (2025, webOS 25) | HEVC Main10 4K, DV 5/7/8 | AAC/AC3/EAC3 5.1, no DTS | DV, HDR10, HLG native |
| **LG webOS 22/23** (2021–2024) | HEVC Main10 4K | AAC/AC3/EAC3 | DV, HDR10 |
| **LG webOS 3.x–4.x** (2017–2018) | HEVC Main 1080p | AAC/AC3/EAC3 | HDR10 partial |
| **LG webOS 3.x** (2016) | H.264 1080p | AAC/AC3 stereo | SDR only |
| **Android TV / TV box** | HEVC Main10 4K | AAC/AC3/EAC3, often DTS | depends on the box |
| **Samsung Tizen** | HEVC Main 1080p | AAC/AC3/EAC3 | HDR10 partial |
| **Universal** | H.264 720p30 | AAC stereo | SDR |
| **Custom** | set manually | set manually | set manually |

## Settings

**Settings → Vision Player**:

| Option | What it does |
| --- | --- |
| Mode | `Auto` / `No transcoding` / `Always transcode` |
| Device profile | auto or a specific profile from the table above |
| Gateway URL | if set, it is used |
| Local gateway | address of the app on the box, default `http://127.0.0.1:8090` |
| Find gateway automatically | the plugin finds the app on this box by itself |
| Gateway token | if `LV_TOKEN` is set on the gateway, use the same token |
| TorrServer URL for gateway | when the TV reaches TorrServer by DNS name but the gateway is on another network |
| HDR mode | `Auto` / `Keep as is` / `HDR10` / `SDR` |
| Transcode torrents | separate switch |
| Restart session on seek | restart the session when the jump goes outside the HLS window |
| Subtitle engine | `Built-in` (Lampa) or `Vision Player` (custom renderer) |
| Player skin | six skins |

The **Check gateway** and **Check local gateway** buttons respond immediately: the first
tests the configured URL, the second looks for the Vision Player Gateway app on this
same box.

## Platforms

| Platform | How Vision Player works | Status |
| --- | --- | --- |
| **LG webOS** (G5 OLED 2025, webOS 25 and others) | browser Lampa → HTTP requests to the gateway | Supported |
| **Android TV / Google TV / Android** (Lampa APK) | direct request to the local gateway `127.0.0.1:8090` | Supported |
| **Samsung Tizen** | browser Lampa → gateway over HTTP | Should work, not tested on a device |
| **Apple TV / iOS / iPadOS** | WebKit Lampa client → gateway over HTTP | Should work, not tested on a device |
| **Windows / macOS / Linux** | browser, PWA, NW.js/Electron | Should work, not tested on a device |
| **Samsung Orsay / LG NetCast** (old TVs) | requires a very old JS engine | Not supported — needs Chromium 55+ |

The plugin logic is covered by automated tests (`test/run-tests.mjs`, 58 checks).
The Android gateway APK is built (Gradle 8.5, SDK 34, JDK 17) and attached to the
release, but has not been run on a real TV box yet. Other browser platforms use the
same standard HTTP path and have not been physically tested.

## Limitations

* **Without a gateway only skins, subtitles, in-player normalisation and diagnostics work.** A codec the TV cannot decode cannot be played without a gateway — that is a device limitation, not a plugin one.
* The Android gateway has **no `dovi_tool`**: Dolby Vision conversion is unavailable, the stream stays as is (`keep`). For TVs with native DV support (LG G5 OLED 2025) this is exactly the right mode.
* **DV 5** converts most accurately with `libplacebo`; without it colours may be approximate (the gateway reports this in `warnings`).
* Transcoding needs CPU power: 1080p → H.264 on a weak box may lag. For 4K use an HEVC profile on a device with a hardware decoder.
* WebAudio normalisation noticeably loads weak TV CPUs — it can be turned off.

## Resources

* **Plugin file:** `dist/vision-player.js` — about 162 KB, one self-contained file, no external libraries.
* **Styles:** bundled into the same file, nothing is loaded from a CDN.
* **Network:** the plugin talks to the gateway only when needed: one source probe and one session per movie. In `native` mode there are no gateway requests at all.
* **Third-party requests:** none — no analytics, no ads, no update checks.

## Your data and privacy

Vision Player collects **no personal data**:

* **No telemetry.** The plugin does not call any servers of its own, send statistics or check for updates.
* **Data stays on your device.** Settings (gateway URL, profile, skin, subtitle options) live in Lampa's local storage and are never sent anywhere.
* **The gateway keeps no content.** Transcoding sessions live in memory / temporary files and are deleted when done; the player cache is yours.
* **The token exists only if you set it.** The `X-LV-Token` field is used solely for communication between the plugin and your gateway on your local network.

The plugin file is the same for everyone: your setup is the link above plus your own
settings in Lampa.

## License and disclaimer

Vision Player is free: install it, use it and do whatever you like with it — personal
use and sharing the unmodified file are allowed. Copyright in the plugin code belongs to
the author, Hanatos.

You may not copy the source code, modify it, make forks, modifications or new versions
(including ones based on the plugin code) and distribute them without the author's
written permission. If you want to improve the plugin or use its code in your own
project, ask the author first: <a href="https://github.com/iHanatos/vision-player/issues">issues</a>.

The plugin is not affiliated with LG, Samsung, Dolby Laboratories or Lampa: the author
has no relationship with these companies, does not represent them and receives no income
from them. The full agreement is in the [LICENSE](LICENSE) file.

## Support the author

Support is voluntary: the plugin is free, and nothing changes or gets disabled without it.

There are two ways to support the author — scan the QR code with your phone camera or
open the support page:

<p align="center">
  <a href="https://www.donationalerts.com/r/hanatos"><img src="https://files.donationalerts.com/uploads/qr/8814263/qr_dd68d9b9710c318188cf427215bebda4.png" alt="QR code for supporting the author" width="180"></a>
  <br>
  <a href="https://www.donationalerts.com/r/hanatos">https://www.donationalerts.com/r/hanatos</a>
</p>

There are no mandatory payments, subscriptions or conditions: support changes nothing
in the license or in the plugin's features.

## Version history

| Version | Date | Summary |
| --- | --- | --- |
| **1.0** | 2026-12-22 | First public release: `PlayerVideo.url()` interception, native/transcode modes, audio-only mode for the LG G5 OLED 2025 (Dolby Vision stays native), DV 5/7/8 detection, custom ASS/SRT/VTT/SSA/SMI subtitle renderer, sound normalisation and 10-band equalizer, six skins, TorrServer support with track selection and session restart on seek, diagnostics screen, Android TV gateway app, Node.js gateway with MPEG-TS HLS. |

Full details: [CHANGELOG.md](CHANGELOG.md).

## Files

- [`dist/vision-player.js`](dist/vision-player.js) — ready plugin (installed into Lampa by URL).
- [`src/`](src) — plugin sources (ES modules).
- [`server/`](server) — Node.js transcoding gateway, zero dependencies.
- [`android/`](android/README.md) — gateway app for Android TV / TV boxes; prebuilt APK: [vision-player-gateway.apk](https://github.com/iHanatos/vision-player/releases/latest/download/vision-player-gateway.apk).
- [`assets/`](assets) — cover and icons.
- [`docs/`](docs) — API contracts and instructions.
- [`test/`](test) — plugin and gateway tests.
- [`LICENSE`](LICENSE) — license agreement and disclaimer (Russian and English).
- [`CHANGELOG.md`](CHANGELOG.md) · [`CHANGELOG.ru.md`](CHANGELOG.ru.md) — version history (EN / RU).
- [`README.md`](README.md) · [`README.ru.md`](README.ru.md) — documentation (EN / RU).

---

<p align="center">
  Created by <a href="https://github.com/iHanatos">Hanatos</a> · <a href="https://github.com/iHanatos/vision-player">github.com/iHanatos/vision-player</a><br>
  Support the author: <a href="https://www.donationalerts.com/r/hanatos">donationalerts.com/r/hanatos</a> (voluntary)<br>
  <sub>Vision Player is distributed free of charge, but the plugin code belongs to its author — modifying it or releasing your own builds requires the author's permission (<a href="LICENSE">LICENSE</a>). The code is provided as is, without warranties: the plugin may contain inaccuracies and bugs. Dolby Vision, Dolby Atmos, DTS, TrueHD and Lampa are trademarks of their respective owners. Vision Player is not affiliated with LG, Samsung, Dolby Laboratories or Lampa.</sub>
</p>
