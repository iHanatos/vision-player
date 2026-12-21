# Lampa Vision — внутренний контракт модулей

Плагин TV-части (далее — **плагин**) — единый IIFE-файл, ставится в Lampa по URL.
Серверная часть — отдельный Node-процесс (**шлюз**), см. `docs/GATEWAY.md`.

Все модули плагина — ES-модули, собираются esbuild в `dist/lampa-vision.js` (IIFE, без import/export в итоге).

---

## 0. Общие правила

- Никаких `import`/`export` внутри `src/**` кроме ESM-синтаксиса — сборка сама превратит в IIFE.
- Никаких внешних зависимостей и CDN-ссылок: всё, что нужно, лежит внутри файла.
- Локаль — русский. Все строки пользователя проходят через `t('ключ')` из `src/core/i18n.js`.
- Стиль кода: 4 пробела, без `var`, без `==` (только `===`), без JSDoc-мусора.
- Каждый модуль обязан иметь единственную точку экспорта: `export default { ... }`.

### Доступ к Lampa

Весь доступ — только через глобаль `window.Lampa`. **Нельзя** импортировать внутренние модули Lampa.

```js
const L = window.Lampa
L.PlayerVideo.url(...)        // точка установки src видео
L.PlayerVideo.listener.follow('timeupdate', cb)
L.PlayerPanel.listener.follow('visible', cb)
L.Listener.follow('app', cb)
L.Storage.get(key, default) / L.Storage.set(key, value) / L.Storage.field(key)
L.Lang.add(dict) / L.Lang.translate(key)
L.Template.add(name, html) / L.Template.get(name, data)
L.SettingsApi.addComponent({...}) / L.Params.add(...)
L.Component.add(name, Ctor) / L.Activity.push({...})
L.Noty.show(text, {time})
L.Controller.add(name, {...}) / L.Controller.toggle(name)
L.Platform.is('tizen'|'webos'|'orsay'|'android'|'browser'|'apple_tv')
```

---

## 1. `src/core/log.js`

```js
export default {
  init(prefix: string): void
  log(...args): void        // только если включён debug
  warn(...args): void
  error(...args): void
  setDebug(on: boolean): void
  isDebug(): boolean
}
```
Префикс `LampaVision:`. Не падать, если console отсутствует.

---

## 2. `src/core/settings.js`

Хранилище настроек плагина. **Ключи хранятся в `Lampa.Storage` с префиксом `lampa_vision_`.**

```js
export default {
  DEFAULTS: { ... },              // полный список ключей и значений по умолчанию

  get(key: string, fallback?: any): any
  set(key: string, value: any): void
  getBool(key): boolean
  getInt(key): number
  getStr(key): string
  all(): { ... }                   // все настройки с применёнными дефолтами
  reset(): void
  onChange(key: string, cb: (value, oldValue) => void): void   // вызывается после set()
}
```

Значения хранятся как JSON-строки (Lampa.Storage так умеет). `get` парсит JSON, при ошибке отдаёт `fallback`.

### Полный список ключей (`DEFAULTS`)

| Ключ | Тип | Умолчание | Назначение |
|---|---|---|---|
| `enabled` | bool | `true` | Плагин вообще включён |
| `debug` | bool | `false` | Подробный лог |
| `gateway_url` | string | `''` | Адрес шлюза, напр. `http://192.168.1.10:8090` |
| `gateway_local_url` | string | `'http://127.0.0.1:8090'` | Адрес локального шлюза (приложение на приставке) |
| `gateway_auto_local` | bool | `true` | Искать локальный шлюз автоматически, если `gateway_url` пуст |
| `gateway_token` | string | `''` | Токен доступа к шлюзу (если включён на шлюзе) |
| `torrserver_gateway_host` | string | `''` | Подмена схемы/хоста TorrServer для шлюза (из другой сети) |
| `mode` | string | `'auto'` | `auto` \| `native` \| `transcode` — режим работы |
| `device_profile` | string | `'auto'` | `auto` \| `lg_g5_oled` \| `lg_webos_2021` \| `lg_webos_2018` \| `lg_webos_3x` \| `android_tv` \| `samsung_tizen` \| `generic_safe` \| `custom` |
| `custom_video_codec` | string | `'h264'` | Кодек видео для custom-профиля |
| `custom_max_height` | string | `'1080p'` | Потолок разрешения для custom |
| `custom_audio_codec` | string | `'aac'` | Кодек аудио |
| `custom_audio_channels` | string | `'stereo'` | `stereo` \| `5.1` |
| `custom_hdr_mode` | string | `'auto'` | `auto` \| `keep` \| `hdr10` \| `sdr` |
| `normalize_audio` | bool | `false` | Нормализация громкости на стороне шлюза (loudnorm) |
| `normalize_lufs` | string | `-16` | Целевая громкость LUFS |
| `normalize_true_peak` | string | `-1.5` | Пик в dBTP |
| `browser_normalize` | bool | `true` | Локальная нормализация через WebAudio в браузере |
| `browser_normalize_amount` | string | `'0.5'` | Сила локальной нормализации 0..1 |
| `skin` | string | `'vision'` | ID скина: `vision` \| `neon` \| `minimal` \| `cinema` \| `retro` \| `anime` |
| `subs_enabled` | bool | `true` | Показывать субтитры |
| `subs_engine` | string | `'lampa'` | `lampa` — рендер Lampa, `vision` — свой рендер |
| `subs_font_size` | string | `'100'` | Размер шрифта субтитров, % от базового |
| `subs_color` | string | `'#ffffff'` | Цвет текста |
| `subs_outline` | string | `'#000000'` | Цвет обводки |
| `subs_background` | string | `'transparent'` | Фон (`transparent` \| `#000000` \| …) |
| `subs_position` | string | `'bottom'` | `bottom` \| `top` \| `center` |
| `subs_opacity` | string | `'1'` | Прозрачность 0..1 |
| `hdr_pass_through` | bool | `false` | Не трогать HDR/DV, если ТВ умеет |
| `tone_map` | string | `'hable'` | `hable` \| `mobius` \| `reinhard` \| `clip` \| `bt2390` |
| `hud_visible` | bool | `true` | Показывать HUD-оверлей плагина |
| `hud_show_info` | bool | `true` | Показывать техническую информацию в HUD |
| `preload_seconds` | string | `'2'` | Предзагрузка сегментов, сек |
| `retry_count` | string | `'3'` | Сколько раз пробовать переподключиться |

---

## 3. `src/core/i18n.js`

```js
export default {
  add(): void          // регистрирует словари в Lampa.Lang.add()
  t(key: string, fallback?: string): string
}
```

Словарь — плоский объект `{ ключ: { ru: '...', en: '...', uk: '...' } }`, задаётся в этом же файле.
Все ключи начинаются с `lampa_vision_`.

---

## 4. `src/core/capabilities.js`

```js
export default {
  probe(): {
    mse: boolean,
    nativeHls: boolean,
    h264: boolean, hevc: boolean, hevcMain10: boolean, vp9: boolean, av1: boolean,
    aac: boolean, ac3: boolean, eac3: boolean, dts: boolean, opus: boolean, flac: boolean,
    hdr: boolean, dolbyVision: boolean,
    webAudio: boolean, pictureInPicture: boolean,
    userAgent: string
  },
  canPlay(codec: string): boolean
}
```

`probe()` создаёт невидимый `<video>`/`<audio>` и зовёт `canPlayType`.
`canPlay` принимает `'h264' | 'hevc' | 'hevcMain10' | 'vp9' | 'av1' | 'aac' | 'ac3' | 'eac3' | 'dts' | 'opus' | 'flac'`.

---

## 5. `src/gateway/profiles.js`

```js
export default {
  list(): [{ id, title, video:{codec, maxHeight, level, profile}, audio:{codec, channels}, hdr:{mode, maxHeight}, notes }],
  get(id): Profile | null,
  detect(caps: object): Profile    // подобрать профиль по capabilities
}
```

Профили:

- `lg_g5_oled` — LG G5 OLED (2025, webOS 25): HEVC Main10 4K, HDR10/HLG и Dolby Vision 5/7/8 нативно, AAC/AC3/EAC3; **DTS и TrueHD не декодируются** — шлюз нужен только для звука.
- `lg_webos_2021` — webOS 22/23 (2021–2024): HEVC Main10 до 2160p, AAC/AC3/EAC3, HDR10, DV passthrough (P5/P8.1).
- `lg_webos_2018` — webOS 3.x–4.x (2017–2018): HEVC Main/Main10 до 1080p, AAC/AC3/EAC3, HDR10 частично, DV нет.
- `lg_webos_3x` — webOS 3.x (2016, старые ТВ): H.264 High 1080p60, AAC/AC3 стерео, только SDR.
- `android_tv` — Android TV / ТВ-приставка: HEVC Main10 4K, AAC/AC3/EAC3/DTS/FLAC/Opus; локальный шлюз на приставке (`http://127.0.0.1:8090`).
- `samsung_tizen` — Tizen: H.264/HEVC до 1080p, AAC/AC3/EAC3, HDR10 частично.
- `generic_safe` — H.264 720p, AAC stereo, SDR. Работает везде.
- `custom` — берётся из настроек плагина.

---

## 6. `src/gateway/policy.js`

Решает: играть нативно или транскодировать.

```js
export default {
  decide(ctx: {
    url: string,
    capabilities: object,
    profile: Profile,
    settings: object,
    gatewayAvailable: boolean
  }): {
    mode: 'native' | 'transcode',
    reason: string,            // машинный код
    target: object             // параметры для шлюза (см. GATEWAY.md, POST /lv/session)
  }
}
```

Правила:
- `settings.mode === 'native'` → всегда native.
- `settings.mode === 'transcode'` → всегда transcode (если шлюз доступен, иначе fallback на native с предупреждением).
- `auto` → native, если профиль устройства «умеет» поток (по capabilities), иначе transcode.
- Шлюз недоступен → native + reason `gateway_unavailable`.
- Если в capabilities нет DTS/TrueHD, а в `target` аудио кодек не поддерживается → transcode.

---

## 7. `src/gateway/client.js`

Клиент шлюза на чистом `fetch`/`XMLHttpRequest` (на старых webOS нет `fetch` — использовать `XMLHttpRequest`).

```js
export default {
  setBase(url: string): void
  getBase(): string
  isConfigured(): boolean
  health(): Promise<{ok, version, capabilities}>            // GET /lv/health
  probe(url, headers?): Promise<ProbeResult>                 // POST /lv/probe
  startSession(req): Promise<SessionResult>                  // POST /lv/session
  status(sessionId): Promise<SessionStatus>                  // GET /lv/session/:id/status
  stopSession(sessionId): Promise<void>                      // DELETE /lv/session/:id
  playlistUrl(sessionId): string
}
```

Все запросы — с заголовком `X-LV-Token`, если `settings.gateway_token` непустой.
Таймаут запроса — 15 секунд, при превышении — reject с `Error('timeout')`.

---

## 8. `src/player/engine.js` — ядро внутреннего плеера

```js
export default {
  init(): void
  attach(videoEl: HTMLVideoElement): void
  detach(): void
  load(url: string, opts?: {type?: 'native'|'hls'|'dash', headers?: object}): void
  destroy(): void
  isActive(): boolean
  getSessionId(): string | null
  events: { on(name, cb): void, off(name, cb): void }   // 'state'|'error'|'progress'|'quality'
}
```

Требования:
- Воспроизведение через `<video>` + MSE (hls.js/dash.js, если доступны в `window.Hls` / `window.dashjs`) либо нативно.
- Если `window.Hls` недоступен — использовать нативный HLS (`video.src = url`), если `canPlayType('application/vnd.apple.mpegurl')` непустой.
- Плагин **не** тянет hls.js сам (вес); полагается на `window.Hls`, который Lampa уже подгружает. Если `window.Hls` отсутствует — сообщить в HUD и использовать нативный путь.
- При ошибке — ретраи с нарастающим интервалом (`settings.retry_count`), затем финальный `error`.

---

## 9. `src/player/interceptor.js` — перехват URL

```js
export default {
  install(): void      // переопределяет Lampa.PlayerVideo.url
  uninstall(): void
}
```

Механика:
1. Запоминаем оригинальный `Lampa.PlayerVideo.url`.
2. Подменяем на функцию, которая:
   - если `settings.mode === 'native'` или плагин выключен → вызывает оригинал как есть;
   - иначе определяет профиль и capabilities;
   - если нужно `transcode` → вызывает `client.startSession()`, затем передаёт оригиналу **HLS-URL шлюза** вместо исходного;
   - если шлюз недоступен или ошибка → вызывает оригинал с исходным URL и показывает тост.
3. Исходный URL и оригинальные аргументы сохраняются в `state` для восстановления.
4. Обработка `url_reserve` / `work.error` — не ломать: если `e.fatal` и есть резервная ссылка, резерв тоже должен идти через шлюз.

---

## 10. `src/player/hud.js` — оверлей

```js
export default {
  init(): void
  show(): void
  hide(): void
  toggle(): void
  setInfo(lines: string[]): void
  destroy(): void
}
```

Показывает: текущий профиль, режим (native/transcode), кодек источника, кодек вывода, HDR/DV статус, битрейт, позиция/длительность, состояние шлюза.

---

## 11. `src/skins/*` — скины (владеет worker B)

```js
// src/skins/registry.js
export default {
  register(id, skin): void
  get(id): Skin | null
  list(): [{id, title, preview}]
  apply(id): void       // добавляет <style> с CSS скина и ставит body-класс
  current(): string
}
```

```js
// Skin = {
//   id: string,
//   title: {ru, en},
//   css: string,          // CSS без <style>
//   bodyClass: string,    // добавляется к <body>
//   accent?: string       // hex акцента, попадает в CSS-переменную --lv-accent
// }
```

Требования к скинам:
- Каждый скин — отдельный файл `src/skins/<id>.js`, экспорт по умолчанию — объект `Skin`.
- `src/skins/base.js` — базовые стили, общие для всех скинов (панель, кнопки, таймлайн, субтитры). Подключается всегда.
- Скины **не ломают** стандартные селекторы Lampa: `.player`, `.player-panel`, `.player-video`, `.player-time`, `.player-panel__*` — переопределяем только через CSS, не удаляем DOM.
- Никаких внешних шрифтов и картинок — только системные шрифты и CSS-градиенты.
- Тёмная тема — обязательна для всех (ТВ = тёмная комната).

Список скинов: `vision` (по умолчанию), `neon`, `minimal`, `cinema`, `retro`, `anime`.

---

## 12. `src/subtitles/*` (владеет worker C)

```js
// src/subtitles/parser.js
export default {
  parse(text: string, format?: 'auto'|'srt'|'vtt'|'ass'|'ssa'): { cues: Cue[], format: string }
}
```

```js
// Cue = {
//   start: number,      // секунды
//   end: number,        // секунды
//   text: string,       // для ASS/SSA — строки с тегами
//   style?: object,     // для ASS: {fontName, fontSize, primary, outline, bold, italic}
//   lines?: string[]    // многострочные реплики
// }
```

Поддержка форматов: SRT, VTT, ASS/SSA (в т.ч. `\N`, `\h`, теги `{\...}`), SMIL (базовая).
Автоопределение по расширению/содержимому.

```js
// src/subtitles/renderer.js
export default {
  init(container?: HTMLElement): void
  setCues(cues: Cue[], opts?: {format, shift?: number, style?: object}): void
  setShift(seconds: number): void
  setStyle(style: object): void
  update(currentTime: number): void   // вызывается на timeupdate
  clear(): void
  destroy(): void
  isVisible(): boolean
}
```

Требования:
- Рендер через DOM (`<div>` c абсолютным позиционированием), а не через `<track>` — чтобы управлять стилем, позицией, сдвигом и прозрачностью.
- Собственный `<video>.textTracks` не трогать, если `settings.subs_engine === 'lampa'`.
- Учитывать `settings.subs_*`: размер, цвет, обводка, фон, позиция, прозрачность.
- ASS: применять `\N` как перенос строки, `\h` — как неразрывный пробел; inline-теги `{\b1}`, `{\i1}`, `{\c&H..}` — разбирать и применять к span'ам.
- Сдвиг времени (`subs_shift_time`) — в секундах, положительное значение = позже.

---

## 13. `src/audio/*` (владеет worker D)

```js
// src/audio/normalizer.js
export default {
  init(): void
  attach(videoEl: HTMLVideoElement): void
  detach(): void
  setEnabled(on: boolean): void
  setAmount(amount: number): void     // 0..1
  isActive(): boolean
  getLevel(): number                   // текущая громкость RMS, 0..1 (для HUD)
}
```

Реализация — WebAudio:
`MediaElementSource → DynamicsCompressor (лимитер) → Gain (нормализация) → destination`.
Величина нормализации считается по RMS через `AnalyserNode`, сглаживание — экспоненциальное.
Обязательна проверка поддержки `AudioContext` и `createMediaElementSource` (иначе модуль молча выключается).
Реализация должна корректно отключаться (`disconnect`), чтобы не ломать звук.

```js
// src/audio/equalizer.js
export default {
  init(): void
  attach(videoEl): void
  detach(): void
  setBand(index: number, gainDb: number): void   // 0..9, -12..+12
  getBands(): number[]
  reset(): void
}
```
Полосы: 60, 170, 310, 600, 1k, 3k, 6k, 12k, 14k, 16k Гц (последние две — опционально).
Реализация на `BiquadFilterNode` типа `peaking`.

---

## 14. `src/video/*` (владеет worker D)

```js
// src/video/hdr.js
export default {
  detect(): Promise<{
    isHdr: boolean,
    type: 'sdr'|'hdr10'|'hlg'|'dv',
    dvProfile: number|null,     // 5, 7, 8
    dvCompat: number|null,
    colorSpace: string|null,
    transfer: string|null
  }>,
  describe(info): string        // человекочитаемое описание для HUD
}
```

`detect()` работает по данным пробы шлюза (`client.probe`), а если шлюза нет — по `video.getVideoPlaybackQuality()`/`video.videoWidth` и метаданным, доступным через `Lampa.PlayerInfo`/`Lampa.PlayerVideo`.

```js
// src/video/color.js
export default {
  apply(videoEl): void          // применяет CSS-фильтры/настройки яркости-контраста к видео
  setBrightness(v: number): void   // 0.5..1.5
  setContrast(v: number): void     // 0.5..1.5
  setSaturation(v: number): void   // 0..2
  reset(): void
  getState(): {brightness, contrast, saturation}
}
```
Реализация — CSS `filter` на элементе видео. Значения хранятся в `Lampa.Storage` под ключами `lampa_vision_brightness` и т.д.

---

## 15. `src/ui/*` — экраны и настройки (владеет ядро)

- `src/ui/settings.js` — регистрирует секцию настроек плагина в Lampa через `Lampa.SettingsApi.addComponent` + `Lampa.Params.add`.
- `src/ui/screen.js` — экран «Lampa Vision»: диагностика устройства, статус шлюза, выбор скина, выбор профиля, кнопка «Тест шлюза».
- `src/ui/toast.js` — обёртка над `Lampa.Noty.show` с префиксом плагина.

---

## 16. Сборка

- `package.json` → `"build": "node build.mjs"`.
- `build.mjs` → esbuild: `entryPoints: ['src/index.js']`, `bundle: true`, `format: 'iife'`, `target: ['es2017']` (старые webOS), `outfile: 'dist/lampa-vision.js'`, `banner: { js: '/* Lampa Vision ... */' }`.
- CSS из `src/skins/**` и `css/**` вшивается в JS как строки (esbuild loader `text` или импорт через `?raw`-подобный паттерн — проще: экспортировать CSS из JS-файла скина как строку).
- В `dist/` попадает **один** файл `lampa-vision.js` — его и ставим в Lampa по URL.
