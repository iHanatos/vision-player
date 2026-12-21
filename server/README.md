# Lampa Vision — шлюз транскодирования

Шлюз — отдельный процесс Node.js, который принимает ссылку на видео и отдаёт
готовый HLS-поток (MPEG-TS) для плеера Lampa на Smart TV.
Полный HTTP-контракт: [`docs/GATEWAY.md`](../docs/GATEWAY.md).

**Ноль npm-зависимостей.** Используются только встроенные модули Node
(`http`, `child_process`, `fs`, `path`, `os`, `url`, `crypto`), поэтому шлюз
запускается на NAS/роутере без `npm install`. Требуется **Node.js 18+**.

---

## 1. Быстрый старт

```bash
cd server
node server.js            # или: npm start
```

Проверка живости:

```bash
curl http://localhost:8090/lv/health
```

```json
{
  "ok": true,
  "name": "Lampa Vision Transcoder",
  "version": "1.0.0",
  "uptime": 12,
  "ffmpeg": {
    "available": true,
    "path": "/usr/bin/ffmpeg",
    "version": "6.1.1",
    "encoders": ["libx264", "libx265", "aac", "ac3", "eac3"],
    "filters": ["zscale", "tonemap", "libplacebo", "subtitles", "scale", "format", "loudnorm", "dynaudnorm", "setparams"],
    "has_libplacebo": true,
    "has_libass": true
  },
  "dovi": { "available": true, "version": "2.3.4" },
  "limits": { "max_sessions": 4, "max_concurrency": 2 },
  "sessions": 0
}
```

Если ffmpeg не найден, шлюз **не падает**: в `/lv/health` будет
`"ffmpeg": { "available": false, "error": "ffmpeg не найден ..." }`,
а `POST /lv/session` вернёт 503.

---

## 2. Переменные окружения

| Переменная | По умолчанию | Назначение |
|---|---|---|
| `PORT` | `8090` | Порт HTTP-сервера |
| `HOST` | `0.0.0.0` | Интерфейс прослушивания |
| `LV_TOKEN` | _(пусто)_ | Если задан, все запросы (кроме `OPTIONS`) требуют заголовок `X-LV-Token` с этим значением |
| `FFMPEG_PATH` | `ffmpeg` | Путь к бинарю ffmpeg |
| `FFPROBE_PATH` | `ffprobe` | Путь к бинарю ffprobe |
| `DOVI_PATH` | `dovi_tool` | Путь к бинарю dovi_tool |
| `LV_MAX_SESSIONS` | `4` | Максимум сессий всего |
| `LV_MAX_CONCURRENCY` | `2` | Максимум одновременно работающих сессий |
| `LV_PROBE_TIMEOUT` | `20000` | Таймаут ffprobe, мс |
| `LV_CLEANUP_MS` | `60000` | Через сколько мс после завершения удалять временные файлы |
| `LV_LOG_LEVEL` | `info` | Уровень логов: `error` \| `warn` \| `info` \| `debug` |
| `LV_DEBUG` | — | `1` — включить уровень `debug` |

Авторизация включается только переменной `LV_TOKEN`; по умолчанию шлюз открыт
(внутренняя сеть).

---

## 3. Примеры запросов

### Проба исходника

```bash
curl -X POST http://localhost:8090/lv/probe \
  -H 'Content-Type: application/json' \
  -d '{"url":"http://example.com/movie.mkv","headers":{"Cookie":"session=1","User-Agent":"LampaVision/1.0"},"timeout":20000}'
```

Ответ содержит `format`, `video` (включая `video.hdr.type` и
`video.hdr.dolby_vision`), `audio`, `subtitle` и `warnings`.

### Создание сессии транскодирования

```bash
curl -X POST http://localhost:8090/lv/session \
  -H 'Content-Type: application/json' \
  -d '{
        "url": "http://example.com/movie.mkv",
        "headers": { "Cookie": "session=1" },
        "start_offset": 0,
        "target": {
          "video": { "codec": "h264", "profile": "high", "level": "4.2", "resolution": "1080p", "fps": "source", "crf": 21, "preset": "veryfast" },
          "hdr":   { "mode": "sdr", "tone_map": "hable", "peak_nits": 1000, "passthrough": false },
          "audio": { "codec": "aac", "channels": 2, "bitrate": 192000,
                     "normalize": { "enabled": true, "mode": "loudnorm", "target_lufs": -16, "true_peak": -1.5, "lra": 11 } },
          "subtitles": { "mode": "none", "burn_index": -1, "font": "Noto Sans", "font_size": 24 },
          "hls": { "segment_seconds": 4, "segment_type": "mpegts", "playlist_type": "live", "list_size": 8 }
        }
      }'
```

Ответ: `session_id`, абсолютный `playlist_url`, `status_url`, полный `probe`,
`plan` и `warnings`. Сессия стартует асинхронно — `session_id` отдаётся сразу.

### Статус, плейлист, сегменты, остановка

```bash
curl http://localhost:8090/lv/session/s_1a2b3c4d/status
curl http://localhost:8090/lv/session/s_1a2b3c4d/playlist.m3u8
curl http://localhost:8090/lv/session/s_1a2b3c4d/segment/seg00000.ts
curl http://localhost:8090/lv/session/s_1a2b3c4d/subs/2.vtt      # VTT-дорожка (mode=stream)
curl -X DELETE http://localhost:8090/lv/session/s_1a2b3c4d
curl http://localhost:8090/lv/sessions
```

Плейлист отдаётся с `Content-Type: application/vnd.apple.mpegurl`, сегменты —
с `video/mp2t` (или `video/mp4` для fMP4) и поддерживают `Range`-запросы.

---

## 4. Параметры `target`

| Поле | Значения | По умолчанию |
|---|---|---|
| `video.codec` | `h264` \| `hevc` \| `copy` | `h264` |
| `video.profile` | профиль кодировщика (`high` для H.264, `main10` для HEVC) | `high` / `main10` |
| `video.level` | уровень, например `4.2` | — (не задаётся) |
| `video.resolution` | `source` \| `2160p` \| `1440p` \| `1080p` \| `720p` \| `480p` | `source` |
| `video.fps` | `source` или число | `source` |
| `video.bitrate` | бит/с (используется, если не задан `crf`) | — |
| `video.crf` | CRF (1..51) | `21` |
| `video.preset` | пресет x264/x265 | `veryfast` |
| `hdr.mode` | `auto` \| `keep` \| `hdr10` \| `sdr` | `auto` |
| `hdr.tone_map` | `hable` \| `mobius` \| `reinhard` \| `clip` \| `bt2390` | `hable` |
| `hdr.peak_nits` | пиковая яркость | `1000` |
| `hdr.passthrough` | `true` — не трогать HDR (при `hdr.mode=auto`) | `false` |
| `audio.codec` | `aac` \| `ac3` \| `eac3` \| `copy` | `aac` |
| `audio.channels` | `1` \| `2` \| `6` | `2` |
| `audio.bitrate` | бит/с | `192000` |
| `audio.normalize.enabled` | `true` \| `false` | `false` |
| `audio.normalize.mode` | `loudnorm` \| `dynaudnorm` \| `none` | `loudnorm` |
| `audio.normalize.target_lufs` | целевая громкость LUFS | `-16` |
| `audio.normalize.true_peak` | пик, dBTP | `-1.5` |
| `audio.normalize.lra` | LRA | `11` |
| `subtitles.mode` | `none` \| `burn` \| `stream` | `none` |
| `subtitles.burn_index` | индекс потока субтитров (`-1` — первый доступный) | `-1` |
| `subtitles.url` | **URL файла субтитров** для режима `burn` | — |
| `subtitles.font` | имя шрифта для ASS-стиля | `Noto Sans` |
| `subtitles.font_size` | размер шрифта | `24` |
| `hls.segment_seconds` | длительность сегмента, с | `4` |
| `hls.segment_type` | `mpegts` \| `fmp4` | `mpegts` |
| `hls.playlist_type` | `live` \| `vod` | `live` |
| `hls.list_size` | размер окна плейлиста | `8` |

`subtitles.url` — расширение контракта сессии: плагин передаёт ссылку на файл
(.srt/.ass/.ssa/.vtt), шлюз скачивает его во временный каталог и вшивает
субтитры в видео (`-vf subtitles=...:force_style='FontName=...,FontSize=...'`).
Без `subtitles.url` режим `burn` пропускается с предупреждением в `warnings`.

Режим `subtitles.mode = stream` отдаёт дорожку отдельным endpoint:
`GET /lv/session/:id/subs/:index.vtt` (`:index` — глобальный индекс потока
субтитров либо его порядковый номер).

---

## 5. Что умеет шлюз

| Возможность | Условие | Как работает |
|---|---|---|
| HLS-транскодирование в MPEG-TS | ffmpeg | `-f hls -hls_time N -hls_list_size 8 -hls_flags delete_segments+independent_segments+program_date_time -hls_segment_type mpegts` |
| Потоковая нормализация громкости | фильтр `loudnorm` | `loudnorm=I=<lufs>:TP=<tp>:LRA=<lra>` (однопроходный) |
| Нормализация `dynaudnorm` | фильтр `dynaudnorm` | `dynaudnorm=f=150:g=15:p=0.9` |
| Понижение 5.1 → 2.0 | ffmpeg | `-ac 2` (и `-ac 6` для 5.1) |
| Тонмаппинг HDR → SDR (лучший вариант) | `libplacebo` в ffmpeg | `libplacebo=colorspace=bt709:tonemapping=<map>` (имя опции определяется по версии ffmpeg: `tonemapping` в 8.x, `tone_mapping` в ≤7.x) |
| Тонмаппинг HDR → SDR (fallback) | `zscale` + `tonemap` | `zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=tonemap=<map>:desat=0,zscale=t=bt709:m=bt709:r=tv,format=yuv420p` |
| Dolby Vision → HDR10 (профиль 7/8) | `dovi_tool` | `dovi_tool -m 2 convert --discard` (отбрасывается enhancement layer) |
| Dolby Vision → HDR10 (профиль 5) | `dovi_tool` | `dovi_tool -m 3 convert` (RPU переводится в 8.1) |
| DV/HDR без `dovi_tool` | ffmpeg | Работа по базовому слою + **обязательное** предупреждение в `warnings` о возможной неточности цветов |
| Сохранение DV-метаданных | `hdr.mode = keep` | `-c:v copy` |
| HDR10 → HDR10 с метаданными | x265 | `--master-display`, `--max-cll` (если метаданные есть в пробе) |
| Вшивание субтитров | `subtitles` (libass) | `subtitles=<файл>:force_style='FontName=..,FontSize=..'` |
| Отдельная VTT-дорожка | ffmpeg | второй выход `-c:s webvtt`, отдаётся через `/subs/:index.vtt` |
| Запрос к источнику с заголовками | любой http(s)-источник | `Cookie`, `Referer`, `User-Agent` передаются через `-headers` |
| Позиция/скорость/битрейт | ffmpeg | `-progress pipe:1` (`out_time`, `speed`, `bitrate`) |
| Выравнивание ключевых кадров | ffmpeg | `-g` + `-force_key_frames expr:gte(t,n_forced*<segment_seconds>)` — иначе сегменты длиннее `hls_time` |
| Range-запросы к сегментам | — | `206 Partial Content` + `Content-Range` |

### Детект Dolby Vision

Профиль определяется по данным ffprobe сразу по нескольким источникам:

* запись `DOVI Configuration Record` в `streams[].side_data_list`
  (поля `dv_profile`, `dv_level`, `dv_compat_id` / `dv_bl_signal_compat_id`, `rpu_present`);
* плоские поля `dv_profile` / `dv_level` / `dv_compat_id` в самом потоке
  (так выглядит вывод ffprobe новых версий);
* `codec_name === "dovi"` (ffmpeg 7+);
* `codec_tag_string` = `dvhe` или `dvh1`.

Тег `hvc1` — это обычный HEVC, поэтому сам по себе он **не** считается признаком
Dolby Vision: такой файл будет классифицирован как `hdr10`, если в нём нет
DV-метаданных. Файл с ошибочным тегом `hvc1`, но с RPU, определяется
корректно — по самим метаданным.

`video.hdr.type` всегда одно из: `sdr`, `hdr10`, `hlg`, `dolby_vision`.
`video.hdr.dolby_vision.profile` — 5, 7 или 8 (либо `null`, если профиль
определить не удалось).

### Тонмаппинг: порядок выбора

1. `libplacebo` есть в ffmpeg → используется `libplacebo` (корректнее работает
   с DV-метаданными и HLG).
2. Иначе `zscale` + `tonemap` (цепочка из контракта).
3. Иначе HDR→SDR невозможен — в `warnings` приходит соответствующее сообщение.

Алгоритм `bt2390` поддерживается только `libplacebo` (в фильтре `tonemap`
такого значения нет) — без `libplacebo` он автоматически заменяется на `hable`
с предупреждением.

---

## 6. Docker

```bash
cd server
docker build -t lampa-vision-gateway .
docker run -d --name lampa-vision \
  -p 8090:8090 \
  -e PORT=8090 \
  -e LV_TOKEN=secret \
  -v /путь/к/шлюзу:/data \
  lampa-vision-gateway
```

Особенности образа:

* база `debian:bookworm` + `ffmpeg`, `libass1`, `fonts-noto-core`
  (шрифты нужны для вшивания субтитров);
* `dovi_tool` скачивается с GitHub Releases; **загрузка необязательна** — если
  она не удалась, сборка продолжается, а в `/lv/health` будет
  `dovi.available = false`;
* чтобы не ставить `dovi_tool` вовсе: `docker build --build-arg LV_INSTALL_DOVI=0 ...`;
* версия/архитектура `dovi_tool` задаются аргументами сборки
  `--build-arg DOVI_VERSION=2.3.4 --build-arg DOVI_ARCH=x86_64`.

Проверка контейнера:

```bash
curl http://localhost:8090/lv/health
```

---

## 7. Структура

```
server/
  server.js        точка входа, маршруты HTTP
  package.json     без зависимостей
  lib/
    http.js        роутинг, CORS, JSON, Range
    ffmpeg.js      бинари, версия, возможности, сборка аргументов, запуск
    probe.js       ffprobe → нормализованный результат, детект DV/HDR
    sessions.js    жизненный цикл сессий, прогресс, очистка
    plan.js        план транскодирования по target
    dovi.js        обёртки над dovi_tool
    logger.js      уровни логирования
  Dockerfile
  .dockerignore
```

Временные файлы сессий лежат в `os.tmpdir()/lampa-vision/<session_id>/` и
удаляются через 60 секунд после завершения (или сразу при `DELETE`).

---

## 8. Ограничения

* Поддерживаются только прямые `http(s)`-ссылки; magnet-ссылки не обрабатываются.
* Берётся первая аудиодорожка и первый видеопоток (по разрешению).
* `dovi_tool` работает с исходником как есть: если источник требует
  `Cookie`/`Referer`, конвертация DV может не пройти — шлюз продолжит
  обработку по базовому слою и добавит предупреждение в `warnings`.
* `dovi_tool` для DV-конвертации создаёт промежуточный файл во временном
  каталоге: для 4K-исходника нужны свободные десятки гигабайт.
* Тонмаппинг `bt2390` требует `libplacebo`.
* Субтитры в режиме `stream` отдаются отдельным VTT-файлом, а не мультидорожечным
  HLS-плейлистом (совместимость со старыми webOS).
* `hdr.mode = keep` переводит видеопоток в режим копирования (copy): сохранить
  DV-метаданные при перекодировании невозможно.
* Метаданные HDR10 (`--master-display`, `--max-cll`) переносятся в выход только
  для HEVC/x265 и только если они были найдены в пробе источника.
* Если в ffmpeg нет нужного кодера (например, `libx264`), видеопоток
  копируется как есть, а в `warnings` добавляется соответствующее сообщение.
