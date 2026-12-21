# Lampa Vision — контракт шлюза транскодирования (HTTP API)

Шлюз — отдельный процесс (Node.js), ставится на любой компьютер/NAS в локальной сети.
Телевизор (Lampa) обращается к нему по HTTP и получает готовый HLS-поток.

Базовый адрес: `http://<host>:8090`

Все ответы — JSON, кроме playlist/сегментов. Ошибки — HTTP 4xx/5xx + JSON `{ ok:false, error:"..." }`.
Заголовок `X-LV-Token` — если на шлюзе включена авторизация, значение должно совпадать с токеном.
CORS: `Access-Control-Allow-Origin: *`, разрешены `GET, POST, DELETE, OPTIONS`.

---

## 1. `GET /lv/health`

Проверка живости и возможностей. Используется плагином при старте.

```json
{
  "ok": true,
  "name": "Lampa Vision Transcoder",
  "version": "1.0.0",
  "uptime": 1234,
  "ffmpeg": {
    "path": "/usr/bin/ffmpeg",
    "version": "6.1.1",
    "encoders": ["libx264", "libx265", "aac", "ac3", "eac3"],
    "filters": ["zscale", "tonemap", "libplacebo", "subtitles", "scale"],
    "has_libplacebo": true,
    "has_libass": true
  },
  "dovi": { "available": true, "version": "2.1.2" },
  "limits": { "max_sessions": 4, "max_concurrency": 2 },
  "sessions": 0
}
```

`dovi.available === false` — DV-конвертация будет недоступна, шлюз обязан честно сообщить об этом в `warnings` при пробе.

---

## 2. `POST /lv/probe`

Проба исходника. Тело:

```json
{ "url": "http://.../movie.mkv", "headers": { "Cookie": "..." }, "timeout": 20000 }
```

Ответ:

```json
{
  "ok": true,
  "format": { "duration": 7200.5, "bit_rate": 45000000, "format_name": "matroska,webm", "size": 40000000000 },
  "video": {
    "index": 0,
    "codec_name": "hevc",
    "profile": "Main 10",
    "level": 153,
    "width": 3840,
    "height": 2160,
    "pix_fmt": "yuv420p10le",
    "bits_per_raw_sample": 10,
    "r_frame_rate": "24000/1001",
    "avg_frame_rate": "24000/1001",
    "bit_rate": 40000000,
    "color_range": "tv",
    "color_space": "bt2020nc",
    "color_transfer": "smpte2084",
    "color_primaries": "bt2020",
    "hdr": {
      "type": "dolby_vision",
      "dolby_vision": { "profile": 8, "level": 6, "compat_id": 2, "rpu_present": true },
      "hdr10": { "present": false, "master_display": null, "cll": null },
      "hlg": false
    }
  },
  "audio": [
    { "index": 1, "codec_name": "dts", "profile": "MA", "channels": 6, "channel_layout": "5.1",
      "sample_rate": 48000, "bit_rate": 1500000, "language": "eng", "title": "English" }
  ],
  "subtitle": [
    { "index": 2, "codec_name": "subrip", "language": "rus", "title": "Russian" }
  ],
  "warnings": ["Dolby Vision profile 8 detected without dovi_tool: conversion to HDR10 unavailable"]
}
```

`video.hdr.type` — одно из: `sdr`, `hdr10`, `hlg`, `dolby_vision`.
`video.hdr.dolby_vision.profile` — 5, 7 или 8 (профили DV, которые требует поддерживать).

---

## 3. `POST /lv/session`

Создание сессии транскодирования. Тело:

```json
{
  "url": "http://.../movie.mkv",
  "headers": { "Cookie": "..." },
  "start_offset": 0,
  "target": {
    "video": {
      "codec": "h264",
      "profile": "high",
      "level": "4.2",
      "resolution": "1080p",
      "fps": "source",
      "bitrate": 8000000,
      "crf": 21,
      "preset": "veryfast"
    },
    "hdr": {
      "mode": "sdr",
      "tone_map": "hable",
      "peak_nits": 1000,
      "passthrough": false
    },
    "audio": {
      "codec": "aac",
      "channels": 2,
      "bitrate": 192000,
      "normalize": { "enabled": true, "mode": "loudnorm", "target_lufs": -16, "true_peak": -1.5, "lra": 11 }
    },
    "subtitles": { "mode": "none", "burn_index": -1, "url": "", "font": "Noto Sans", "font_size": 24 },
    "hls": { "segment_seconds": 4, "segment_type": "mpegts", "playlist_type": "live", "list_size": 8 }
  }
}
```

Допустимые значения:

| Поле | Значения |
|---|---|
| `video.codec` | `h264` \| `hevc` \| `copy` |
| `video.resolution` | `source` \| `2160p` \| `1440p` \| `1080p` \| `720p` \| `480p` |
| `hdr.mode` | `auto` \| `keep` \| `hdr10` \| `sdr` |
| `hdr.tone_map` | `hable` \| `mobius` \| `reinhard` \| `clip` \| `bt2390` |
| `audio.codec` | `aac` \| `ac3` \| `eac3` \| `copy` |
| `audio.channels` | `1` \| `2` \| `6` |
| `audio.normalize.mode` | `loudnorm` \| `dynaudnorm` \| `none` |
| `subtitles.mode` | `none` \| `burn` \| `stream` |
| `hls.segment_type` | `mpegts` \| `fmp4` |
| `hls.playlist_type` | `live` \| `vod` |

`subtitles.url` — URL файла субтитров (.srt/.ass/.ssa/.vtt) для режима `burn`: шлюз
скачивает его во временный каталог и вшивает в видео. Без этого поля режим `burn`
пропускается с предупреждением в `warnings`.

Режим `subtitles.mode = stream` отдаёт дорожку отдельным endpoint:
`GET /lv/session/:id/subs/:index.vtt`, где `:index` — глобальный индекс потока
субтитров (или его порядковый номер).

Ответ:

```json
{
  "ok": true,
  "session_id": "s_7f3a2b1c",
  "playlist_url": "http://192.168.1.10:8090/lv/session/s_7f3a2b1c/playlist.m3u8",
  "status_url": "http://192.168.1.10:8090/lv/session/s_7f3a2b1c/status",
  "probe": { /* полный результат пробы, см. /lv/probe */ },
  "plan": {
    "video_codec": "h264",
    "resolution": "1920x1080",
    "fps": 23.976,
    "hdr_out": "sdr",
    "audio_codec": "aac",
    "audio_channels": 2,
    "normalize": true,
    "dv_conversion": "dovi_tool -m 2 convert --discard + zscale/tonemap",
    "ffmpeg_args_preview": ["-i", "…", "-c:v", "libx264", "…"]
  },
  "warnings": []
}
```

`playlist_url` — **абсолютный** URL (плагин подставляет его в `<video>`).

---

## 4. `GET /lv/session/:id/status`

```json
{
  "ok": true,
  "state": "running",
  "ready": true,
  "position": 612.5,
  "duration": 7200.5,
  "percent": 8.5,
  "speed": "1.01x",
  "bitrate_kbps": 7900,
  "segments_ready": 4,
  "error": null,
  "log_tail": ["…"]
}
```

`state`: `starting` | `running` | `ended` | `error` | `stopped`.
`ready` — `true`, когда есть хотя бы один готовый сегмент (можно ставить в плеер).

---

## 5. `GET /lv/session/:id/playlist.m3u8`

HLS-media playlist. Внутри — ссылки на сегменты вида
`http://<host>:8090/lv/session/:id/segment/seg00042.ts`.
Playlist обновляется при каждом запросе (live-режим, `hls_list_size` сегментов в окне).

В режиме `playlist_type: vod` после завершения плейлист содержит все сегменты.

---

## 6. `GET /lv/session/:id/segment/:name`

Байты сегмента. `Content-Type: video/mp2t` (или `video/mp4` для fmp4).
Поддерживает `Range`-запросы (не обязательно, но полезно).

---

## 7. `DELETE /lv/session/:id`

Останавливает ffmpeg, удаляет временные файлы. Ответ `{ "ok": true }`.

---

## 8. `GET /lv/sessions`

Список активных сессий: `{ "ok": true, "sessions": [ { "session_id", "state", "url", "created_at" } ] }`.

---

## 9. Поведение и гарантии

- Одна сессия = один ffmpeg-процесс. Сессии изолированы по временным каталогам.
- При завершении ffmpeg сессия переходит в `ended`, временные файлы удаляются через 60 секунд.
- При ошибке ffmpeg сессия переходит в `error`, в `error` — текст последних строк stderr.
- Шлюз обязан корректно отдавать `Content-Type: application/vnd.apple.mpegurl` для плейлиста.
- Шлюз не должен требовать авторизации по умолчанию (внутренняя сеть), но должен уметь её включить через переменную окружения `LV_TOKEN`.
- Поток в HLS-MPEGTS (не fMP4) — для совместимости со старыми webOS 3.x.
- Кодек H.264: `libx264`, профиль `high`, уровень по профилю устройства, `-pix_fmt yuv420p`, `-profile:v high`, `-level 4.2`, `-movflags +faststart` не нужен (это HLS).
- Для HEVC: `libx265`, `-tag:v hvc1`, 10-бит (`yuv420p10le`) только если ТВ умеет Main10.
- Аудио: `-c:a aac -b:a 192k`, при 5.1 — `-c:a ac3 -b:a 640k` или `eac3`.
- Нормализация громкости — фильтр `loudnorm=I=<target_lufs>:TP=<true_peak>:LRA=<lra>` (однопроходный, стриминговый).
- Тонмаппинг HDR→SDR — цепочка `zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=tonemap=<map>:desat=0,zscale=t=bt709:m=bt709:r=tv,format=yuv420p`.
- Dolby Vision:
  - `hdr.mode = keep` → видео копируется без изменений (`-c:v copy`), DV-метаданные сохраняются, если контейнер это позволяет.
  - `hdr.mode = hdr10` → DV приводится к HDR10: при наличии `dovi_tool` — `dovi_tool -m 2 convert --discard` (профиль 7/8 → 8.1 с отбрасыванием enhancement layer), затем HDR10-метаданные сохраняются; профиль 5 — `-m 3` + tonemap через `libplacebo`, если он доступен; без `libplacebo` — предупреждение в `warnings`.
  - `hdr.mode = sdr` → DV → HDR10 (as above) → tonemap в BT.709.
  - Если ни `dovi_tool`, ни `libplacebo` нет — DV-контент обрабатывается generic-tonemap по базовому слою, в `warnings` обязательно пишется, что результат может быть неточным.
- `-progress pipe:1` для отслеживания позиции; `-nostats -loglevel error`.
- Таймауты: probe — 20 с по умолчанию, сессия стартует асинхронно и сразу отдаёт `session_id`.
