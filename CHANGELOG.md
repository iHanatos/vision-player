# Changelog / История версий

## 1.0 — 2026-12-22

First public release / Первый публичный релиз.

### EN

* `Lampa.PlayerVideo.url()` interception: the plugin decides between native playback and gateway transcoding based on the `ffprobe` source probe.
* Device profiles updated for 2025 hardware: `lg_g5_oled` (LG G5 OLED 2025, webOS 25 — HEVC Main10 4K, Dolby Vision 5/7/8, HDR10/HLG), `lg_webos_2021`, `lg_webos_2018`, `lg_webos_3x`, `android_tv`, `samsung_tizen`, `generic_safe`, `custom`.
* **Audio-only transcoding** (`unsupported_audio`): video is copied untouched, only DTS/TrueHD audio is converted to AAC/AC3/EAC3 — the main path for the LG G5 OLED (2025), which lost DTS decoding.
* Dolby Vision 5/7/8 detection and conversion to `keep` / `hdr10` / `sdr` with `dovi_tool` and `libplacebo`; HDR tone mapping (`hable`, `mobius`, `reinhard`, `clip`, `bt2390`).
* Custom subtitle renderer: SRT, VTT, ASS, SSA, SMI with ASS styling, size, colour, outline, background, position, opacity and Lampa time shift.
* Sound: gateway `loudnorm` / `dynaudnorm`, in-player WebAudio normalisation and a 10-band equalizer.
* Six player skins (Vision, Neon, Minimal, Cinema, Retro, Anime).
* TorrServer support (gstreamer and progressive modes), audio track selection, session restart with `-ss` on seek outside the HLS window.
* **Android TV gateway app** (`android/`): foreground service, auto-start, notification controls, same `/lv/*` HTTP contract and CORS, FFmpeg location and download, settings screen. A prebuilt debug-signed APK (`vision-player-gateway.apk`, ~3.3 MB, Android 5.0+) is attached to the v1.0 release.
* Plugin auto-detects the local gateway at `http://127.0.0.1:8090` when no gateway URL is configured.
* Diagnostics screen and player HUD; Node.js gateway with MPEG-TS HLS segments.

### RU

* Перехват `Lampa.PlayerVideo.url()`: плагин выбирает между нативным воспроизведением и транскодированием через шлюз по пробе источника `ffprobe`.
* Профили устройств под технику 2025 года: `lg_g5_oled` (LG G5 OLED 2025, webOS 25 — HEVC Main10 4K, Dolby Vision 5/7/8, HDR10/HLG), `lg_webos_2021`, `lg_webos_2018`, `lg_webos_3x`, `android_tv`, `samsung_tizen`, `generic_safe`, `custom`.
* **Режим «только звук»** (`unsupported_audio`): видео копируется без изменений, перекодируется только DTS/TrueHD в AAC/AC3/EAC3 — основной сценарий для LG G5 OLED (2025), лишившегося поддержки DTS.
* Определение Dolby Vision 5/7/8 и конвертация в `keep` / `hdr10` / `sdr` через `dovi_tool` и `libplacebo`; тонмаппинг HDR (`hable`, `mobius`, `reinhard`, `clip`, `bt2390`).
* Собственный рендер субтитров: SRT, VTT, ASS, SSA, SMI с оформлением ASS, размером, цветом, обводкой, фоном, положением, прозрачностью и сдвигом времени Lampa.
* Звук: `loudnorm` / `dynaudnorm` на шлюзе, WebAudio-нормализация в плеере и 10-полосный эквалайзер.
* Шесть скинов плеера (Vision, Neon, Minimal, Cinema, Retro, Anime).
* Поддержка TorrServer (режимы gstreamer и прогрессивный), выбор аудиодорожки, перезапуск сессии с `-ss` при перемотке за окно HLS.
* **Приложение-шлюз для Android TV** (`android/`): foreground-служба, автозапуск, кнопки в уведомлении, тот же HTTP-контракт `/lv/*` и CORS, поиск и скачивание FFmpeg, экран настроек.
* Плагин сам находит локальный шлюз по адресу `http://127.0.0.1:8090`, если адрес шлюза не задан.
* Экран диагностики и HUD плеера; Node.js-шлюз с HLS-сегментами MPEG-TS.
