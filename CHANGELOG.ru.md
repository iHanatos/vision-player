# История версий

Английская версия: [CHANGELOG.md](CHANGELOG.md).

## 1.0 — 2026-12-22

Первый публичный релиз.

* Перехват `Lampa.PlayerVideo.url()`: плагин выбирает между нативным воспроизведением и транскодированием через шлюз по пробе источника `ffprobe`.
* Профили устройств под технику 2025 года: `lg_g5_oled` (LG G5 OLED 2025, webOS 25 — HEVC Main10 4K, Dolby Vision 5/7/8, HDR10/HLG), `lg_webos_2021`, `lg_webos_2018`, `lg_webos_3x`, `android_tv`, `samsung_tizen`, `generic_safe`, `custom`.
* **Режим «только звук»** (`unsupported_audio`): видео копируется без изменений, перекодируется только DTS/TrueHD в AAC/AC3/EAC3 — основной сценарий для LG G5 OLED (2025), лишившегося поддержки DTS.
* Определение Dolby Vision 5/7/8 и конвертация в `keep` / `hdr10` / `sdr` через `dovi_tool` и `libplacebo`; тонмаппинг HDR (`hable`, `mobius`, `reinhard`, `clip`, `bt2390`).
* Собственный рендер субтитров: SRT, VTT, ASS, SSA, SMI с оформлением ASS, размером, цветом, обводкой, фоном, положением, прозрачностью и сдвигом времени Lampa.
* Звук: `loudnorm` / `dynaudnorm` на шлюзе, WebAudio-нормализация в плеере и 10-полосный эквалайзер.
* Шесть скинов плеера (Vision, Neon, Minimal, Cinema, Retro, Anime).
* Поддержка TorrServer (режимы gstreamer и прогрессивный), выбор аудиодорожки, перезапуск сессии с `-ss` при перемотке за окно HLS.
* **Приложение-шлюз для Android TV** (`android/`): foreground-служба, автозапуск, кнопки в уведомлении, тот же HTTP-контракт `/lv/*` и CORS, поиск и скачивание FFmpeg, экран настроек. К релизу v1.0 приложен готовый debug-подписанный APK (`vision-player-gateway.apk`, ~3,3 МБ, Android 5.0+).
* Плагин сам находит локальный шлюз по адресу `http://127.0.0.1:8090`, если адрес шлюза не задан.
* Экран диагностики и HUD плеера; Node.js-шлюз с HLS-сегментами MPEG-TS.
