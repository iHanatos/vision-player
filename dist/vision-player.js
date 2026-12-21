/*!
 * Vision Player 1.0.0
 * Внутренний плеер для Lampa: транскодирование, HDR/Dolby Vision, субтитры, скины.
 * Файл самодостаточный, ставится в Lampa по ссылке.
 */
(() => {
  // src/core/log.js
  var prefix = "LampaVision";
  var debug = false;
  var log_default = {
    init(name) {
      if (name) prefix = name;
    },
    setDebug(on) {
      debug = !!on;
    },
    isDebug() {
      return debug;
    },
    log(...args) {
      if (!debug) return;
      try {
        console.log(prefix, ...args);
      } catch (e) {
      }
    },
    warn(...args) {
      try {
        console.warn(prefix, ...args);
      } catch (e) {
      }
    },
    error(...args) {
      try {
        console.error(prefix, ...args);
      } catch (e) {
      }
    }
  };

  // src/core/settings.js
  var PREFIX = "lampa_vision_";
  var DEFAULTS = {
    // общее
    enabled: true,
    debug: false,
    // шлюз транскодирования
    gateway_url: "",
    gateway_local_url: "http://127.0.0.1:8090",
    gateway_auto_local: true,
    gateway_token: "",
    torrserver_gateway_host: "",
    // торренты
    torrents_enabled: true,
    seek_restart: true,
    // режим работы
    mode: "auto",
    device_profile: "auto",
    // пользовательский профиль
    custom_video_codec: "h264",
    custom_max_height: "1080p",
    custom_audio_codec: "aac",
    custom_audio_channels: "stereo",
    custom_hdr_mode: "auto",
    // звук
    normalize_audio: false,
    normalize_lufs: "-16",
    normalize_true_peak: "-1.5",
    browser_normalize: true,
    browser_normalize_amount: "0.5",
    // оформление
    skin: "vision",
    hud_visible: true,
    hud_show_info: true,
    // субтитры
    subs_enabled: true,
    subs_engine: "lampa",
    subs_font_size: "100",
    subs_color: "#ffffff",
    subs_outline: "#000000",
    subs_background: "transparent",
    subs_position: "bottom",
    subs_opacity: "1",
    // видео
    hdr_pass_through: false,
    tone_map: "hable",
    brightness: "1",
    contrast: "1",
    saturation: "1",
    // прочее
    preload_seconds: "2",
    retry_count: "3"
  };
  var cache = {};
  var listeners = {};
  function storageKey(key) {
    return PREFIX + key;
  }
  function serialize(value) {
    if (typeof value === "boolean") return value ? "true" : "false";
    if (typeof value === "object" && value !== null) return JSON.stringify(value);
    return value === void 0 || value === null ? "" : String(value);
  }
  function coerce(key, value) {
    let def = DEFAULTS[key];
    if (typeof def === "boolean") {
      if (typeof value === "boolean") return value;
      if (value === "true" || value === 1 || value === "1") return true;
      if (value === "false" || value === 0 || value === "0") return false;
      return def;
    }
    if (typeof def === "number") {
      let num = Number(value);
      return isNaN(num) ? def : num;
    }
    if (typeof def === "object" && def !== null) {
      if (typeof value === "object" && value !== null) return value;
      try {
        return JSON.parse(value);
      } catch (e) {
        return def;
      }
    }
    if (value === void 0 || value === null) return def;
    return String(value);
  }
  function readRaw(key) {
    let L = window.Lampa;
    if (!L || !L.Storage) return DEFAULTS[key];
    try {
      return L.Storage.get(storageKey(key), serialize(DEFAULTS[key]));
    } catch (e) {
      log_default.error("settings read fail:", key, e);
      return DEFAULTS[key];
    }
  }
  function init() {
    cache = {};
  }
  function refresh(key) {
    let old = get(key);
    let value = coerce(key, readRaw(key));
    if (old === value) return value;
    cache[key] = value;
    if (listeners[key]) {
      listeners[key].forEach((cb) => {
        try {
          cb(value, old);
        } catch (e) {
          log_default.error("settings listener fail:", key, e);
        }
      });
    }
    return value;
  }
  function get(key, fallback) {
    if (Object.prototype.hasOwnProperty.call(cache, key)) return cache[key];
    let value = coerce(key, readRaw(key));
    cache[key] = value;
    if (fallback !== void 0 && (value === "" || value === void 0 || value === null)) return fallback;
    return value;
  }
  function set(key, value) {
    let old = get(key);
    let typed = coerce(key, value);
    cache[key] = typed;
    let L = window.Lampa;
    if (L && L.Storage) {
      try {
        L.Storage.set(storageKey(key), serialize(typed));
      } catch (e) {
        log_default.error("settings write fail:", key, e);
      }
    }
    if (old !== typed && listeners[key]) {
      listeners[key].forEach((cb) => {
        try {
          cb(typed, old);
        } catch (e) {
          log_default.error("settings listener fail:", key, e);
        }
      });
    }
    return typed;
  }
  function onChange(key, cb) {
    if (!listeners[key]) listeners[key] = [];
    listeners[key].push(cb);
    return () => {
      let list2 = listeners[key] || [];
      let index = list2.indexOf(cb);
      if (index >= 0) list2.splice(index, 1);
    };
  }
  function all() {
    let result = {};
    Object.keys(DEFAULTS).forEach((key) => {
      result[key] = get(key);
    });
    return result;
  }
  function reset() {
    Object.keys(DEFAULTS).forEach((key) => {
      set(key, DEFAULTS[key]);
    });
  }
  function getBool(key) {
    return !!get(key);
  }
  function getInt(key) {
    let value = Number(get(key));
    return isNaN(value) ? 0 : Math.round(value);
  }
  function getStr(key) {
    let value = get(key);
    return value === void 0 || value === null ? "" : String(value);
  }
  var settings_default = {
    PREFIX,
    DEFAULTS,
    init,
    refresh,
    get,
    set,
    getBool,
    getInt,
    getStr,
    all,
    reset,
    onChange,
    storageKey
  };

  // src/core/i18n.js
  var DICT = {
    lampa_vision_name: {
      ru: "Vision Player",
      en: "Vision Player",
      uk: "Vision Player"
    },
    lampa_vision_descr: {
      ru: "Внутренний плеер с транскодированием, HDR/Dolby Vision и субтитрами",
      en: "Internal player with transcoding, HDR/Dolby Vision and subtitles",
      uk: "Внутрішній плеєр з транскодуванням, HDR/Dolby Vision та субтитрами"
    },
    // меню и экран
    lampa_vision_menu: {
      ru: "Vision Player",
      en: "Vision Player",
      uk: "Vision Player"
    },
    lampa_vision_screen_title: {
      ru: "Vision Player",
      en: "Vision Player",
      uk: "Vision Player"
    },
    lampa_vision_section_general: {
      ru: "Основное",
      en: "General",
      uk: "Основне"
    },
    lampa_vision_section_gateway: {
      ru: "Шлюз транскодирования",
      en: "Transcoding gateway",
      uk: "Шлюз транскодування"
    },
    lampa_vision_section_video: {
      ru: "Видео",
      en: "Video",
      uk: "Відео"
    },
    lampa_vision_section_audio: {
      ru: "Звук",
      en: "Audio",
      uk: "Звук"
    },
    lampa_vision_section_subs: {
      ru: "Субтитры",
      en: "Subtitles",
      uk: "Субтитри"
    },
    lampa_vision_section_look: {
      ru: "Оформление",
      en: "Appearance",
      uk: "Оформлення"
    },
    // параметры
    lampa_vision_param_enabled: {
      ru: "Плагин включён",
      en: "Plugin enabled",
      uk: "Плагін увімкнено"
    },
    lampa_vision_param_debug: {
      ru: "Подробный лог",
      en: "Verbose log",
      uk: "Детальний лог"
    },
    lampa_vision_param_gateway_url: {
      ru: "Адрес шлюза",
      en: "Gateway address",
      uk: "Адреса шлюзу"
    },
    lampa_vision_param_gateway_local_url: {
      ru: "Локальный шлюз (приложение на приставке)",
      en: "Local gateway (app on the box)",
      uk: "Локальний шлюз (застосунок на приставці)"
    },
    lampa_vision_param_gateway_auto_local: {
      ru: "Искать шлюз на этой приставке автоматически",
      en: "Look for the gateway on this device automatically",
      uk: "Шукати шлюз на цій приставці автоматично"
    },
    lampa_vision_param_gateway_token: {
      ru: "Токен шлюза",
      en: "Gateway token",
      uk: "Токен шлюзу"
    },
    lampa_vision_param_mode: {
      ru: "Режим",
      en: "Mode",
      uk: "Режим"
    },
    lampa_vision_param_profile: {
      ru: "Профиль устройства",
      en: "Device profile",
      uk: "Профіль пристрою"
    },
    lampa_vision_param_video_codec: {
      ru: "Кодек видео",
      en: "Video codec",
      uk: "Кодек відео"
    },
    lampa_vision_param_max_height: {
      ru: "Максимум качества",
      en: "Max quality",
      uk: "Максимум якості"
    },
    lampa_vision_param_audio_codec: {
      ru: "Кодек звука",
      en: "Audio codec",
      uk: "Кодек звуку"
    },
    lampa_vision_param_audio_channels: {
      ru: "Каналы звука",
      en: "Audio channels",
      uk: "Канали звуку"
    },
    lampa_vision_param_hdr_mode: {
      ru: "Режим HDR",
      en: "HDR mode",
      uk: "Режим HDR"
    },
    lampa_vision_param_normalize: {
      ru: "Нормализация звука на шлюзе",
      en: "Normalize audio on gateway",
      uk: "Нормалізація звуку на шлюзі"
    },
    lampa_vision_param_lufs: {
      ru: "Целевая громкость (LUFS)",
      en: "Target loudness (LUFS)",
      uk: "Цільова гучність (LUFS)"
    },
    lampa_vision_param_true_peak: {
      ru: "Пик громкости (dBTP)",
      en: "True peak (dBTP)",
      uk: "Пік гучності (dBTP)"
    },
    lampa_vision_param_browser_normalize: {
      ru: "Нормализация в плеере",
      en: "Normalize in player",
      uk: "Нормалізація в плеєрі"
    },
    lampa_vision_param_normalize_amount: {
      ru: "Сила нормализации",
      en: "Normalization strength",
      uk: "Сила нормалізації"
    },
    lampa_vision_param_skin: {
      ru: "Дизайн плеера",
      en: "Player design",
      uk: "Дизайн плеєра"
    },
    lampa_vision_param_hud: {
      ru: "Показывать панель диагностики",
      en: "Show diagnostics panel",
      uk: "Показувати панель діагностики"
    },
    lampa_vision_param_subs_enabled: {
      ru: "Субтитры включены",
      en: "Subtitles enabled",
      uk: "Субтитри увімкнені"
    },
    lampa_vision_param_subs_engine: {
      ru: "Движок субтитров",
      en: "Subtitle engine",
      uk: "Движок субтитрів"
    },
    lampa_vision_param_subs_size: {
      ru: "Размер субтитров",
      en: "Subtitle size",
      uk: "Розмір субтитрів"
    },
    lampa_vision_param_subs_color: {
      ru: "Цвет субтитров",
      en: "Subtitle color",
      uk: "Колір субтитрів"
    },
    lampa_vision_param_subs_outline: {
      ru: "Обводка субтитров",
      en: "Subtitle outline",
      uk: "Обводка субтитрів"
    },
    lampa_vision_param_subs_background: {
      ru: "Фон субтитров",
      en: "Subtitle background",
      uk: "Тло субтитрів"
    },
    lampa_vision_param_subs_position: {
      ru: "Положение субтитров",
      en: "Subtitle position",
      uk: "Положення субтитрів"
    },
    lampa_vision_param_hdr_pass: {
      ru: "Не трогать HDR, если телевизор умеет",
      en: "Keep HDR if TV supports it",
      uk: "Не чіпати HDR, якщо телевізор вміє"
    },
    lampa_vision_param_tone_map: {
      ru: "Алгоритм тонмаппинга",
      en: "Tone mapping algorithm",
      uk: "Алгоритм тонмапінгу"
    },
    lampa_vision_param_retry: {
      ru: "Повторов при ошибке",
      en: "Retries on error",
      uk: "Повторів при помилці"
    },
    lampa_vision_param_torr_host: {
      ru: "Адрес TorrServer для шлюза",
      en: "TorrServer address for gateway",
      uk: "Адреса TorrServer для шлюзу"
    },
    lampa_vision_param_torrents_enabled: {
      ru: "Транскодировать торренты",
      en: "Transcode torrents",
      uk: "Транскодувати торренти"
    },
    lampa_vision_param_seek_restart: {
      ru: "Перезапускать сессию при перемотке",
      en: "Restart session on seek",
      uk: "Перезапускати сесію при перемотці"
    },
    // значения параметров
    lampa_vision_val_mode_auto: {
      ru: "Авто",
      en: "Auto",
      uk: "Авто"
    },
    lampa_vision_val_mode_native: {
      ru: "Без транскодирования",
      en: "No transcoding",
      uk: "Без транскодування"
    },
    lampa_vision_val_mode_transcode: {
      ru: "Всегда транскодировать",
      en: "Always transcode",
      uk: "Завжди транскодувати"
    },
    lampa_vision_val_hdr_auto: {
      ru: "Авто",
      en: "Auto",
      uk: "Авто"
    },
    lampa_vision_val_hdr_keep: {
      ru: "Оставить как есть",
      en: "Keep as is",
      uk: "Залишити як є"
    },
    lampa_vision_val_hdr_hdr10: {
      ru: "HDR10",
      en: "HDR10",
      uk: "HDR10"
    },
    lampa_vision_val_hdr_sdr: {
      ru: "Обычный SDR",
      en: "Standard SDR",
      uk: "Звичайний SDR"
    },
    lampa_vision_val_subs_lampa: {
      ru: "Встроенный",
      en: "Built-in",
      uk: "Вбудований"
    },
    lampa_vision_val_subs_vision: {
      ru: "Lampa Vision",
      en: "Lampa Vision",
      uk: "Lampa Vision"
    },
    lampa_vision_val_stereo: {
      ru: "Стерео",
      en: "Stereo",
      uk: "Стерео"
    },
    lampa_vision_val_surround: {
      ru: "5.1",
      en: "5.1",
      uk: "5.1"
    },
    lampa_vision_val_transparent: {
      ru: "Прозрачный",
      en: "Transparent",
      uk: "Прозорий"
    },
    lampa_vision_val_pos_bottom: {
      ru: "Снизу",
      en: "Bottom",
      uk: "Знизу"
    },
    lampa_vision_val_pos_top: {
      ru: "Сверху",
      en: "Top",
      uk: "Згори"
    },
    lampa_vision_val_pos_center: {
      ru: "По центру",
      en: "Center",
      uk: "По центру"
    },
    // уведомления
    lampa_vision_toast_gateway_ok: {
      ru: "Шлюз доступен: {version}",
      en: "Gateway available: {version}",
      uk: "Шлюз доступний: {version}"
    },
    lampa_vision_toast_gateway_fail: {
      ru: "Шлюз недоступен: {error}",
      en: "Gateway unavailable: {error}",
      uk: "Шлюз недоступний: {error}"
    },
    lampa_vision_toast_gateway_saved: {
      ru: "Адрес шлюза сохранён",
      en: "Gateway address saved",
      uk: "Адресу шлюзу збережено"
    },
    lampa_vision_toast_transcoding: {
      ru: "Запуск транскодирования: {codec}",
      en: "Starting transcoding: {codec}",
      uk: "Запуск транскодування: {codec}"
    },
    lampa_vision_toast_transcode_failed: {
      ru: "Транскодирование не удалось, включён исходный поток",
      en: "Transcoding failed, using source stream",
      uk: "Транскодування не вдалося, увімкнено вихідний потік"
    },
    lampa_vision_toast_gateway_required: {
      ru: "Укажите адрес шлюза в настройках Lampa Vision",
      en: "Set the gateway address in Lampa Vision settings",
      uk: "Вкажіть адресу шлюзу в налаштуваннях Lampa Vision"
    },
    lampa_vision_toast_local_ok: {
      ru: "Локальный шлюз найден: {url}",
      en: "Local gateway found: {url}",
      uk: "Локальний шлюз знайдено: {url}"
    },
    lampa_vision_toast_local_fail: {
      ru: "Локальный шлюз не отвечает: {url}",
      en: "Local gateway is not responding: {url}",
      uk: "Локальний шлюз не відповідає: {url}"
    },
    lampa_vision_toast_skin: {
      ru: "Дизайн: {skin}",
      en: "Design: {skin}",
      uk: "Дизайн: {skin}"
    },
    // экран диагностики
    lampa_vision_diag_title: {
      ru: "Диагностика",
      en: "Diagnostics",
      uk: "Діагностика"
    },
    lampa_vision_diag_device: {
      ru: "Устройство",
      en: "Device",
      uk: "Пристрій"
    },
    lampa_vision_diag_platform: {
      ru: "Платформа",
      en: "Platform",
      uk: "Платформа"
    },
    lampa_vision_diag_profile: {
      ru: "Профиль",
      en: "Profile",
      uk: "Профіль"
    },
    lampa_vision_diag_gateway: {
      ru: "Шлюз",
      en: "Gateway",
      uk: "Шлюз"
    },
    lampa_vision_diag_codecs: {
      ru: "Поддержка кодеков",
      en: "Codec support",
      uk: "Підтримка кодеків"
    },
    lampa_vision_diag_test: {
      ru: "Проверить шлюз",
      en: "Test gateway",
      uk: "Перевірити шлюз"
    },
    lampa_vision_diag_not_configured: {
      ru: "Не настроен",
      en: "Not configured",
      uk: "Не налаштовано"
    },
    lampa_vision_diag_ok: {
      ru: "Работает",
      en: "Working",
      uk: "Працює"
    },
    lampa_vision_diag_fail: {
      ru: "Не отвечает",
      en: "Not responding",
      uk: "Не відповідає"
    },
    lampa_vision_diag_ffmpeg: {
      ru: "FFmpeg",
      en: "FFmpeg",
      uk: "FFmpeg"
    },
    lampa_vision_diag_dovi: {
      ru: "Dolby Vision",
      en: "Dolby Vision",
      uk: "Dolby Vision"
    },
    lampa_vision_diag_available: {
      ru: "доступно",
      en: "available",
      uk: "доступно"
    },
    lampa_vision_diag_unavailable: {
      ru: "недоступно",
      en: "unavailable",
      uk: "недоступно"
    },
    // профили устройств
    lampa_vision_profile_lg_g5_oled: {
      ru: "LG G5 OLED (2025, webOS 25)",
      en: "LG G5 OLED (2025, webOS 25)",
      uk: "LG G5 OLED (2025, webOS 25)"
    },
    lampa_vision_profile_lg_webos_2021: {
      ru: "LG webOS 22/23 (2021–2024)",
      en: "LG webOS 22/23 (2021–2024)",
      uk: "LG webOS 22/23 (2021–2024)"
    },
    lampa_vision_profile_lg_webos_2018: {
      ru: "LG webOS 3.x–4.x",
      en: "LG webOS 3.x–4.x",
      uk: "LG webOS 3.x–4.x"
    },
    lampa_vision_profile_lg_webos_3x: {
      ru: "LG webOS 3.x (2016)",
      en: "LG webOS 3.x (2016)",
      uk: "LG webOS 3.x (2016)"
    },
    lampa_vision_profile_android_tv: {
      ru: "Android TV / ТВ-приставка",
      en: "Android TV / TV box",
      uk: "Android TV / ТВ-приставка"
    },
    lampa_vision_profile_samsung_tizen: {
      ru: "Samsung Tizen",
      en: "Samsung Tizen",
      uk: "Samsung Tizen"
    },
    lampa_vision_profile_generic_safe: {
      ru: "Универсальный (H.264 720p)",
      en: "Generic (H.264 720p)",
      uk: "Універсальний (H.264 720p)"
    },
    lampa_vision_profile_custom: {
      ru: "Свой профиль",
      en: "Custom profile",
      uk: "Власний профіль"
    },
    // скины
    lampa_vision_skin_vision: {
      ru: "Vision",
      en: "Vision",
      uk: "Vision"
    },
    lampa_vision_skin_neon: {
      ru: "Neon",
      en: "Neon",
      uk: "Neon"
    },
    lampa_vision_skin_minimal: {
      ru: "Minimal",
      en: "Minimal",
      uk: "Minimal"
    },
    lampa_vision_skin_cinema: {
      ru: "Cinema",
      en: "Cinema",
      uk: "Cinema"
    },
    lampa_vision_skin_retro: {
      ru: "Retro",
      en: "Retro",
      uk: "Retro"
    },
    lampa_vision_skin_anime: {
      ru: "Anime",
      en: "Anime",
      uk: "Anime"
    }
  };
  var added = false;
  function add() {
    if (added) return;
    let L = window.Lampa;
    if (!L || !L.Lang) return;
    try {
      L.Lang.add(DICT);
      added = true;
    } catch (e) {
      log_default.error("lang add fail:", e);
    }
  }
  function t(key, fallback) {
    let L = window.Lampa;
    if (L && L.Lang) {
      try {
        let result = L.Lang.translate(key);
        if (result && result !== key) return result;
      } catch (e) {
      }
    }
    if (fallback !== void 0) return fallback;
    let item = DICT[key];
    if (item) return item.ru || key;
    return key;
  }
  var i18n_default = {
    DICT,
    add,
    t
  };

  // src/gateway/client.js
  var TIMEOUT = 15e3;
  var base = "";
  function trim(url) {
    return (url || "").trim().replace(/\/+$/, "");
  }
  function setBase(url) {
    base = trim(url);
  }
  function getBase() {
    return base;
  }
  function isConfigured() {
    return base !== "";
  }
  function token() {
    return settings_default.getStr("gateway_token") || "";
  }
  function headers(extra) {
    let result = { "Content-Type": "application/json" };
    let t2 = token();
    if (t2) result["X-LV-Token"] = t2;
    if (extra) Object.keys(extra).forEach((key) => {
      result[key] = extra[key];
    });
    return result;
  }
  function request(method, path, body, timeout) {
    return requestAt(base, method, path, body, timeout);
  }
  function requestAt(baseUrl, method, path, body, timeout) {
    return new Promise((resolve, reject) => {
      let target = trim(baseUrl);
      if (!target) {
        reject(new Error("gateway_not_configured"));
        return;
      }
      let xhr2 = new XMLHttpRequest();
      let url = target + path;
      xhr2.open(method, url, true);
      xhr2.timeout = timeout || TIMEOUT;
      let responseHeaders = headers();
      Object.keys(responseHeaders).forEach((key) => {
        try {
          xhr2.setRequestHeader(key, responseHeaders[key]);
        } catch (e) {
        }
      });
      xhr2.onload = () => {
        let text = xhr2.responseText || "";
        let data = null;
        try {
          data = text ? JSON.parse(text) : {};
        } catch (e) {
          reject(new Error("invalid_json"));
          return;
        }
        if (xhr2.status >= 200 && xhr2.status < 300) {
          resolve(data);
          return;
        }
        let message = data && data.error ? data.error : "http_" + xhr2.status;
        let error = new Error(message);
        error.status = xhr2.status;
        error.data = data;
        reject(error);
      };
      xhr2.onerror = () => reject(new Error("network_error"));
      xhr2.ontimeout = () => reject(new Error("timeout"));
      xhr2.onabort = () => reject(new Error("aborted"));
      try {
        xhr2.send(body === void 0 ? null : JSON.stringify(body));
      } catch (e) {
        reject(new Error("send_fail"));
      }
    });
  }
  function health() {
    return request("GET", "/lv/health");
  }
  function probe(url, sourceHeaders) {
    return request("POST", "/lv/probe", {
      url,
      headers: sourceHeaders || {}
    });
  }
  function startSession(req) {
    return request("POST", "/lv/session", req);
  }
  function status(sessionId2) {
    return request("GET", "/lv/session/" + encodeURIComponent(sessionId2) + "/status");
  }
  function stopSession(sessionId2) {
    return request("DELETE", "/lv/session/" + encodeURIComponent(sessionId2));
  }
  function playlistUrl(sessionId2) {
    if (!isConfigured() || !sessionId2) return "";
    return base + "/lv/session/" + encodeURIComponent(sessionId2) + "/playlist.m3u8";
  }
  function healthAt(url, timeout) {
    return requestAt(url, "GET", "/lv/health", void 0, timeout || 5e3);
  }
  var localPromise = null;
  function localUrl() {
    return settings_default.getStr("gateway_local_url") || "";
  }
  function probeLocal() {
    let url = localUrl();
    if (!url) return Promise.reject(new Error("no_local_url"));
    return healthAt(url, 4e3).then((data) => {
      if (data && data.ok) setBase(url);
      return { url, ok: !!(data && data.ok), data };
    });
  }
  function ensureBase() {
    if (isConfigured()) return Promise.resolve(base);
    if (localPromise) return localPromise;
    if (!settings_default.getBool("gateway_auto_local")) return Promise.resolve("");
    localPromise = probeLocal().then((result) => {
      if (result.ok) log_default.log("local gateway found:", result.url);
      else localPromise = null;
      return base;
    }).catch(() => {
      localPromise = null;
      return base;
    });
    return localPromise;
  }
  var client_default = {
    setBase,
    getBase,
    isConfigured,
    health,
    healthAt,
    probeLocal,
    ensureBase,
    localUrl,
    probe,
    startSession,
    status,
    stopSession,
    playlistUrl
  };

  // src/core/capabilities.js
  var cached = null;
  function canPlayType(video, type) {
    try {
      if (!video || typeof video.canPlayType !== "function") return "";
      return video.canPlayType(type) || "";
    } catch (e) {
      return "";
    }
  }
  function probe2() {
    if (cached) return cached;
    let video = document.createElement("video");
    let audio = document.createElement("audio");
    let mse = false;
    try {
      mse = typeof window.MediaSource !== "undefined" || typeof window.ManagedMediaSource !== "undefined";
    } catch (e) {
    }
    let nativeHls = canPlayType(video, "application/vnd.apple.mpegurl") !== "" || canPlayType(video, "application/x-mpegURL") !== "";
    let h264 = canPlayType(video, 'video/mp4; codecs="avc1.42E01E"') !== "";
    let hevc = canPlayType(video, 'video/mp4; codecs="hvc1.1.6.L93.B0"') !== "";
    let hevcMain10 = canPlayType(video, 'video/mp4; codecs="hvc1.2.4.L120.B0"') !== "";
    let vp9 = canPlayType(video, 'video/webm; codecs="vp9"') !== "";
    let av1 = canPlayType(video, 'video/mp4; codecs="av01.0.05M.08"') !== "";
    let aac = canPlayType(audio, 'audio/mp4; codecs="mp4a.40.2"') !== "";
    let ac3 = canPlayType(audio, 'audio/mp4; codecs="ac-3"') !== "";
    let eac3 = canPlayType(audio, 'audio/mp4; codecs="ec-3"') !== "";
    let dts = canPlayType(audio, 'audio/mp4; codecs="dtsc"') !== "";
    let opus = canPlayType(audio, 'audio/ogg; codecs="opus"') !== "";
    let flac = canPlayType(audio, "audio/flac") !== "";
    let hdr = hevcMain10 || vp9;
    let dolbyVision = false;
    try {
      if (window.mediaCapabilities && window.mediaCapabilities.decodingInfo) {
        let info2 = window.mediaCapabilities.decodingInfo({
          type: "file",
          video: {
            contentType: 'video/mp4; codecs="hvc1.2.4.L120.B0"',
            width: 3840,
            height: 2160,
            bitrate: 2e7,
            framerate: 24
          }
        });
        dolbyVision = !!(info2 && info2.supported && info2.keySystemAccess);
      }
    } catch (e) {
    }
    let webAudio = false;
    try {
      let Ctx = window.AudioContext || window.webkitAudioContext;
      webAudio = typeof Ctx === "function";
    } catch (e) {
    }
    let pictureInPicture = false;
    try {
      pictureInPicture = !!document.pictureInPictureEnabled;
    } catch (e) {
    }
    cached = {
      mse,
      nativeHls,
      h264,
      hevc,
      hevcMain10,
      vp9,
      av1,
      aac,
      ac3,
      eac3,
      dts,
      opus,
      flac,
      hdr,
      dolbyVision,
      webAudio,
      pictureInPicture,
      userAgent: navigator.userAgent
    };
    log_default.log("capabilities:", cached);
    return cached;
  }
  function canPlay(codec) {
    let caps = probe2();
    switch (codec) {
      case "h264":
        return caps.h264;
      case "hevc":
        return caps.hevc;
      case "hevcMain10":
        return caps.hevcMain10;
      case "vp9":
        return caps.vp9;
      case "av1":
        return caps.av1;
      case "aac":
        return caps.aac;
      case "ac3":
        return caps.ac3;
      case "eac3":
        return caps.eac3;
      case "dts":
        return caps.dts;
      case "opus":
        return caps.opus;
      case "flac":
        return caps.flac;
      default:
        return false;
    }
  }
  function reset2() {
    cached = null;
  }
  var capabilities_default = {
    probe: probe2,
    canPlay,
    reset: reset2
  };

  // src/gateway/policy.js
  function heightName(height) {
    switch (height) {
      case 2160:
        return "2160p";
      case 1440:
        return "1440p";
      case 1080:
        return "1080p";
      case 720:
        return "720p";
      case 480:
        return "480p";
      default:
        return "source";
    }
  }
  function resolutionName(height) {
    let name = heightName(height);
    return name === "source" ? "1080p" : name;
  }
  function buildTarget(profile, probe3, options) {
    options = options || {};
    let audioOnly = !!options.audioOnly;
    let settings = settings_default.all();
    let codec = profile.video.codec || "h264";
    let maxHeight = profile.video.maxHeight || 1080;
    let channels = profile.audio.channels || 2;
    let hdrMode = settings.custom_hdr_mode || "auto";
    if (profile.id !== "custom") hdrMode = profile.hdr.mode || "auto";
    if (settings.hdr_pass_through) hdrMode = "keep";
    let normalize2 = {
      enabled: !!settings.normalize_audio,
      mode: "loudnorm",
      target_lufs: parseFloat(settings.normalize_lufs) || -16,
      true_peak: parseFloat(settings.normalize_true_peak) || -1.5,
      lra: 11
    };
    let target = {
      video: {
        codec,
        profile: profile.video.profile || "high",
        level: profile.video.level || "4.2",
        resolution: resolutionName(maxHeight),
        fps: "source",
        bitrate: "source"
      },
      hdr: {
        mode: hdrMode,
        tone_map: settings.tone_map || "hable",
        passthrough: settings.hdr_pass_through ? true : false
      },
      audio: {
        codec: profile.audio.codec || "aac",
        channels,
        bitrate: channels >= 6 ? 64e4 : 192e3,
        normalize: normalize2
      },
      subtitles: {
        mode: "none"
      },
      hls: {
        segment_seconds: parseInt(settings.preload_seconds, 10) > 0 ? 4 : 4,
        segment_type: "mpegts",
        playlist_type: "live",
        list_size: 8
      }
    };
    if (probe3 && probe3.video) {
      let sourceHeight = probe3.video.height || 0;
      let sourceCodec = probe3.video.codec_name || "";
      let hdrType = probe3.video.hdr && probe3.video.hdr.type || "sdr";
      if (!audioOnly && sourceHeight && sourceHeight < maxHeight) {
        target.video.resolution = heightName(sourceHeight);
      }
      if (audioOnly) {
        let canCopy = sourceCodec === codec || sourceCodec === "hevc" || sourceCodec === "h264";
        if (hdrType !== "sdr" && hdrMode !== "keep") canCopy = false;
        if (canCopy) target.video.codec = "copy";
      } else if (sourceCodec === codec && (!probe3.video.hdr || hdrMode === "keep")) {
        target.video.codec = "copy";
      }
      if (probe3.audio && probe3.audio.length) {
        let sourceAudio = probe3.audio[0];
        if (sourceAudio.codec_name === target.audio.codec && channels >= (sourceAudio.channels || 2)) {
          target.audio.codec = "copy";
        }
      }
    }
    return target;
  }
  var CAPS_AUDIO = {
    aac: "aac",
    ac3: "ac3",
    eac3: "eac3",
    dts: "dts",
    dtshd: "dts",
    flac: "flac",
    opus: "opus"
  };
  function canPlayVideo(profile, probe3) {
    if (!probe3 || !probe3.video) return true;
    let video = probe3.video;
    let codec = video.codec_name || "";
    let height = video.height || 0;
    let hevc = /hevc/.test(profile.video.codec || "");
    let h264 = /h264/.test(profile.video.codec || "") || hevc;
    if (codec === "h264") {
      if (!h264) return false;
    } else if (codec === "hevc") {
      if (!hevc) return false;
      let ten = /10/.test(video.profile || "") || /10/.test(video.pix_fmt || "");
      if (ten && profile.video.profile === "main") return false;
    } else if (codec === "vp9") {
      if (!hevc && profile.id !== "generic_safe") return false;
    } else if (codec === "av1") {
      if (!profile.video.av1) return false;
    } else if (codec) {
      return false;
    }
    if (height && height > (profile.video.maxHeight || 0)) {
      if (!hevc || profile.video.profile !== "main10") return false;
    }
    let hdr = video.hdr || {};
    if (hdr.type === "dolby_vision" && (profile.hdr.mode === "sdr" || profile.hdr.dolbyVision === false)) return false;
    if (hdr.type === "hdr10" && profile.hdr.mode === "sdr") return false;
    if (hdr.type === "hlg" && profile.hdr.mode === "sdr") return false;
    return true;
  }
  function canPlayAudio(profile, probe3, caps) {
    if (!probe3 || !probe3.audio || !probe3.audio.length) return true;
    let audio = probe3.audio[0];
    let codec = audio.codec_name || "";
    if (!codec) return true;
    let list2 = profile.audio && profile.audio.codecs || [];
    if (list2.indexOf(codec) >= 0) return true;
    if (codec === "truehd" || codec === "mlp") return false;
    let flag = CAPS_AUDIO[codec];
    if (flag && caps && caps[flag]) return true;
    return false;
  }
  function canPlayNative(profile, probe3, caps) {
    if (!canPlayVideo(profile, probe3)) return false;
    if (!canPlayAudio(profile, probe3, caps)) return false;
    return true;
  }
  function decide(ctx) {
    let settings = ctx.settings || settings_default.all();
    let profile = ctx.profile;
    let probe3 = ctx.probe;
    let caps = ctx.caps;
    if (settings.mode === "native") {
      return { mode: "native", reason: "forced_native", target: null };
    }
    if (!ctx.gatewayAvailable) {
      return { mode: "native", reason: "gateway_unavailable", target: null };
    }
    if (settings.mode === "transcode") {
      return { mode: "transcode", reason: "forced_transcode", target: buildTarget(profile, probe3) };
    }
    if (!probe3) {
      return { mode: "native", reason: "no_probe", target: null };
    }
    let videoOk = canPlayVideo(profile, probe3);
    let audioOk = canPlayAudio(profile, probe3, caps);
    if (videoOk && audioOk) {
      return { mode: "native", reason: "supported", target: null };
    }
    if (videoOk && !audioOk) {
      let target = buildTarget(profile, probe3, { audioOnly: true });
      if (target.video.codec === "copy") {
        log_default.log("policy: transcode audio only");
        return { mode: "transcode", reason: "unsupported_audio", target };
      }
    }
    log_default.log("policy: transcode, reason unsupported codec for profile", profile.id);
    return { mode: "transcode", reason: "unsupported_codec", target: buildTarget(profile, probe3) };
  }
  var policy_default = {
    decide,
    buildTarget,
    canPlayNative,
    canPlayVideo,
    canPlayAudio,
    resolutionName
  };

  // src/gateway/profiles.js
  var PROFILES = [
    {
      id: "lg_g5_oled",
      title: { ru: "LG G5 OLED (2025, webOS 25)", en: "LG G5 OLED (2025, webOS 25)" },
      video: { codec: "hevc", profile: "main10", level: "5.1", maxHeight: 2160, maxFps: 60, av1: true },
      audio: {
        codec: "eac3",
        channels: 6,
        allowAc3: true,
        allowEac3: true,
        // Dolby Digital, Dolby Digital Plus, AAC — DTS и TrueHD телевизор не декодирует
        codecs: ["aac", "ac3", "eac3"]
      },
      hdr: { mode: "keep", maxHeight: 2160, dolbyVision: true },
      notes: {
        ru: "4K HEVC Main10, Dolby Vision 5/7/8, HDR10/HLG. DTS и TrueHD не декодируются — шлюз нужен только для звука",
        en: "4K HEVC Main10, Dolby Vision 5/7/8, HDR10/HLG. DTS and TrueHD are not decoded — the gateway is only needed for audio"
      }
    },
    {
      id: "lg_webos_2021",
      title: { ru: "LG webOS 22/23 (2021–2024)", en: "LG webOS 22/23 (2021–2024)" },
      video: { codec: "hevc", profile: "main10", level: "5.1", maxHeight: 2160, maxFps: 60, av1: true },
      audio: {
        codec: "eac3",
        channels: 6,
        allowAc3: true,
        allowEac3: true,
        codecs: ["aac", "ac3", "eac3"]
      },
      hdr: { mode: "keep", maxHeight: 2160, dolbyVision: true },
      notes: {
        ru: "HEVC Main10 4K, HDR10, Dolby Vision 5/8.1 нативно",
        en: "HEVC Main10 4K, HDR10, Dolby Vision 5/8.1 natively"
      }
    },
    {
      id: "lg_webos_2018",
      title: { ru: "LG webOS 3.x–4.x (2017–2018)", en: "LG webOS 3.x–4.x (2017–2018)" },
      video: { codec: "hevc", profile: "main", level: "5.1", maxHeight: 1080, maxFps: 60 },
      audio: {
        codec: "aac",
        channels: 2,
        allowAc3: true,
        allowEac3: true,
        codecs: ["aac", "ac3", "eac3"]
      },
      hdr: { mode: "hdr10", maxHeight: 1080, dolbyVision: false },
      notes: {
        ru: "HEVC Main/Main10, HDR10 частично, Dolby Vision нет",
        en: "HEVC Main/Main10, partial HDR10, no Dolby Vision"
      }
    },
    {
      id: "lg_webos_3x",
      title: { ru: "LG webOS 3.x (2016, старые ТВ)", en: "LG webOS 3.x (2016, older TVs)" },
      video: { codec: "h264", profile: "high", level: "4.2", maxHeight: 1080, maxFps: 60 },
      audio: {
        codec: "aac",
        channels: 2,
        allowAc3: true,
        codecs: ["aac", "ac3"]
      },
      hdr: { mode: "sdr", maxHeight: 1080, dolbyVision: false },
      notes: {
        ru: "H.264 1080p, стерео, только SDR — нужен шлюз почти для всего",
        en: "H.264 1080p, stereo, SDR only — the gateway is needed for almost everything"
      }
    },
    {
      id: "android_tv",
      title: { ru: "Android TV / ТВ-приставка (Lampa APK)", en: "Android TV / TV box (Lampa APK)" },
      video: { codec: "hevc", profile: "main10", level: "5.1", maxHeight: 2160, maxFps: 60, av1: true },
      audio: {
        codec: "eac3",
        channels: 6,
        allowAc3: true,
        allowEac3: true,
        // у приставок часто есть аппаратный декодер DTS
        codecs: ["aac", "ac3", "eac3", "dts", "dtshd", "flac", "opus"]
      },
      hdr: { mode: "keep", maxHeight: 2160 },
      notes: {
        ru: "Локальный шлюз на самой приставке: http://127.0.0.1:8090 (приложение Vision Player Gateway)",
        en: "Local gateway on the box itself: http://127.0.0.1:8090 (Vision Player Gateway app)"
      }
    },
    {
      id: "samsung_tizen",
      title: { ru: "Samsung Tizen", en: "Samsung Tizen" },
      video: { codec: "hevc", profile: "main", level: "5.1", maxHeight: 1080, maxFps: 60 },
      audio: {
        codec: "aac",
        channels: 2,
        allowAc3: true,
        allowEac3: true,
        codecs: ["aac", "ac3", "eac3"]
      },
      hdr: { mode: "hdr10", maxHeight: 1080 },
      notes: {
        ru: "HEVC Main, HDR10 частично, Dolby Vision нет",
        en: "HEVC Main, partial HDR10, no Dolby Vision"
      }
    },
    {
      id: "generic_safe",
      title: { ru: "Универсальный (H.264 720p, стерео)", en: "Generic (H.264 720p, stereo)" },
      video: { codec: "h264", profile: "main", level: "3.1", maxHeight: 720, maxFps: 30 },
      audio: {
        codec: "aac",
        channels: 2,
        codecs: ["aac"]
      },
      hdr: { mode: "sdr", maxHeight: 720 },
      notes: {
        ru: "Работает на любом устройстве, качество снижено",
        en: "Works everywhere, quality is reduced"
      }
    },
    {
      id: "custom",
      title: { ru: "Свой профиль", en: "Custom profile" },
      video: { codec: "h264", profile: "high", level: "4.2", maxHeight: 1080, maxFps: 60 },
      audio: {
        codec: "aac",
        channels: 2,
        codecs: ["aac", "ac3", "eac3"]
      },
      hdr: { mode: "auto", maxHeight: 1080 },
      notes: {
        ru: "Настраивается вручную в настройках плагина",
        en: "Configured manually in plugin settings"
      }
    }
  ];
  function list() {
    return PROFILES.map((item) => ({
      id: item.id,
      title: item.title,
      notes: item.notes,
      video: item.video,
      audio: item.audio,
      hdr: item.hdr
    }));
  }
  function get2(id) {
    let found = PROFILES.find((item) => item.id === id);
    if (!found) return null;
    return JSON.parse(JSON.stringify(found));
  }
  function custom() {
    let codec = settings_default.getStr("custom_video_codec") || "h264";
    let height = settings_default.getStr("custom_max_height") || "1080p";
    let audio = settings_default.getStr("custom_audio_codec") || "aac";
    let channels = settings_default.getStr("custom_audio_channels") || "stereo";
    let hdr = settings_default.getStr("custom_hdr_mode") || "auto";
    let maxHeight = parseInt(height, 10);
    if (isNaN(maxHeight)) maxHeight = 1080;
    return {
      id: "custom",
      title: { ru: "Свой профиль", en: "Custom profile" },
      video: {
        codec,
        profile: codec === "hevc" ? "main" : "high",
        level: codec === "hevc" ? "5.1" : "4.2",
        maxHeight,
        maxFps: 60
      },
      audio: {
        codec: audio,
        channels: channels === "5.1" ? 6 : 2,
        allowAc3: audio === "ac3",
        allowEac3: audio === "eac3",
        codecs: audio === "aac" ? ["aac"] : [audio]
      },
      hdr: { mode: hdr, maxHeight },
      notes: {
        ru: "Настраивается вручную в настройках плагина",
        en: "Configured manually in plugin settings"
      }
    };
  }
  function detect(caps) {
    caps = caps || {};
    let userAgent = (caps.userAgent || "").toLowerCase();
    let isWebOS = /webos|web0s/.test(userAgent);
    let isTizen = /tizen/.test(userAgent);
    let isAndroid = /android/.test(userAgent);
    if (isWebOS) {
      if (caps.hevcMain10) return get2("lg_g5_oled");
      if (caps.hevc) return get2("lg_webos_2018");
      return get2("lg_webos_3x");
    }
    if (isTizen) return get2("samsung_tizen");
    if (isAndroid) return get2("android_tv");
    if (caps.hevcMain10) return get2("lg_g5_oled");
    if (caps.hevc) return get2("lg_webos_2018");
    return get2("generic_safe");
  }
  function current(caps) {
    let id = settings_default.getStr("device_profile") || "auto";
    if (id === "auto") {
      let detected = detect(caps);
      log_default.log("profile detected:", detected ? detected.id : "none");
      return detected;
    }
    if (id === "custom") return custom();
    let found = get2(id);
    return found || detect(caps);
  }
  var profiles_default = {
    list,
    get: get2,
    custom,
    detect,
    current
  };

  // src/player/engine.js
  var videoEl = null;
  var sessionId = null;
  var playlistUrl2 = "";
  var sourceUrl = "";
  var sessionState = "idle";
  var lastProbe = null;
  var lastDecision = null;
  var pollTimer = null;
  var retryTimer = null;
  var retries = 0;
  var events = {};
  var destroyed = false;
  var timeOffset = 0;
  var seekTimer = null;
  function emit(name, data) {
    let list2 = events[name] || [];
    list2.slice().forEach((cb) => {
      try {
        cb(data);
      } catch (e) {
        log_default.error("engine event fail:", name, e);
      }
    });
  }
  function setState(state2, data) {
    sessionState = state2;
    emit("state", Object.assign({ state: state2 }, data || {}));
  }
  function stopPolling() {
    if (pollTimer) {
      clearTimeout(pollTimer);
      pollTimer = null;
    }
  }
  function startPolling() {
    stopPolling();
    let tick2 = () => {
      if (!sessionId || destroyed) return;
      client_default.status(sessionId).then((data) => {
        if (!data || !data.ok) return;
        emit("progress", data);
        if (data.state === "running") {
          pollTimer = setTimeout(tick2, 2e3);
        } else if (data.state === "error") {
          setState("error", { error: data.error || "unknown" });
          emit("error", { error: data.error || "unknown" });
        } else if (data.state === "ended") {
          setState("ended", {});
        }
      }).catch((e) => {
        log_default.log("engine status fail:", e.message);
        pollTimer = setTimeout(tick2, 5e3);
      });
    };
    pollTimer = setTimeout(tick2, 1500);
  }
  function stopSession2() {
    stopPolling();
    if (!sessionId) return Promise.resolve();
    let id = sessionId;
    sessionId = null;
    playlistUrl2 = "";
    return client_default.stopSession(id).catch((e) => {
      log_default.log("engine stop fail:", e.message);
    });
  }
  function probeSource(url) {
    if (!client_default.isConfigured()) return Promise.resolve(null);
    return client_default.probe(url).then((data) => {
      if (!data || !data.ok) {
        log_default.log("engine probe fail:", data ? data.error : "no data");
        return null;
      }
      lastProbe = data;
      return data;
    }).catch((e) => {
      log_default.log("engine probe error:", e.message);
      return null;
    });
  }
  function load(url, opts) {
    opts = opts || {};
    if (!url) {
      return Promise.reject(new Error("no_url"));
    }
    sourceUrl = url;
    let settings = settings_default.all();
    let caps = capabilities_default.probe();
    let profile = profiles_default.current(caps);
    if (!profile) {
      return Promise.reject(new Error("no_profile"));
    }
    setState("probing", { url });
    return client_default.ensureBase().then(() => probeSource(url)).then((probe3) => {
      let decision = policy_default.decide({
        url,
        caps,
        capabilities: caps,
        profile,
        settings,
        gatewayAvailable: client_default.isConfigured(),
        probe: probe3
      });
      lastDecision = decision;
      log_default.log("engine decision:", decision.mode, decision.reason, profile.id);
      if (decision.mode !== "transcode") {
        timeOffset = 0;
        setState("native", { url, profile: profile.id });
        return {
          mode: "native",
          url,
          sessionId: null,
          probe: probe3,
          reason: decision.reason,
          profile
        };
      }
      if (!client_default.isConfigured()) {
        setState("native", { url, profile: profile.id });
        return {
          mode: "native",
          url,
          sessionId: null,
          probe: probe3,
          reason: "gateway_not_configured",
          profile
        };
      }
      setState("starting", { url, profile: profile.id });
      let request2 = {
        url,
        headers: opts.headers || {},
        start_offset: opts.startOffset || 0,
        target: decision.target
      };
      return client_default.startSession(request2).then((data) => {
        if (!data || !data.ok) {
          let error = new Error(data && data.error || "session_failed");
          setState("error", { error: error.message });
          throw error;
        }
        sessionId = data.session_id;
        playlistUrl2 = data.playlist_url || client_default.playlistUrl(sessionId);
        timeOffset = Math.max(0, parseFloat(opts.startOffset) || 0);
        retries = 0;
        setState("running", { url: playlistUrl2, sessionId, profile: profile.id });
        startPolling();
        return {
          mode: "transcode",
          url: playlistUrl2,
          sessionId,
          probe: data.probe || probe3,
          plan: data.plan || null,
          warnings: data.warnings || [],
          reason: decision.reason,
          profile
        };
      }).catch((e) => {
        setState("error", { error: e.message });
        throw e;
      });
    });
  }
  function restartAt(position) {
    if (!sourceUrl) return Promise.resolve(null);
    stopSession2();
    return load(sourceUrl, { startOffset: position }).then((result) => {
      if (!result) return null;
      emit("restart", {
        url: result.url,
        position,
        sessionId: result.sessionId || null
      });
      return result;
    }).catch((e) => {
      log_default.error("engine restart fail:", e.message);
      return null;
    });
  }
  function handleSeek() {
    if (!sessionId || !videoEl) return;
    if (!settings_default.getBool("seek_restart")) return;
    let target = videoEl.currentTime;
    if (!target || isNaN(target)) return;
    let buffered = videoEl.buffered;
    if (!buffered || !buffered.length) return;
    let inside = false;
    for (let i = 0; i < buffered.length; i++) {
      if (target >= buffered.start(i) - 1.5 && target <= buffered.end(i) + 1.5) {
        inside = true;
        break;
      }
    }
    if (inside) return;
    log_default.log("engine seek outside window:", target);
    if (seekTimer) clearTimeout(seekTimer);
    seekTimer = setTimeout(() => {
      restartAt(target);
    }, 300);
  }
  function handleFatal() {
    let limit = settings_default.getInt("retry_count");
    if (retries >= limit) return;
    retries++;
    if (retryTimer) clearTimeout(retryTimer);
    retryTimer = setTimeout(() => {
      let position = videoEl ? videoEl.currentTime : 0;
      log_default.log("engine retry", retries, "at", position);
      restartAt(position).then((result) => {
        if (result && result.url && videoEl) {
          try {
            videoEl.src = result.url;
            videoEl.play();
          } catch (e) {
          }
        }
      });
    }, 1e3 * retries);
  }
  function attach(el2) {
    videoEl = el2 || null;
    if (videoEl && !videoEl.__lampaVisionBound) {
      videoEl.__lampaVisionBound = true;
      videoEl.addEventListener("error", () => {
        if (!sessionId) return;
        let error = videoEl.error || {};
        if (error.code === 3 || error.code === 4) handleFatal();
      });
      videoEl.addEventListener("seeking", () => {
        handleSeek();
      });
    }
  }
  function detach() {
    videoEl = null;
  }
  function destroy() {
    destroyed = true;
    stopPolling();
    if (retryTimer) clearTimeout(retryTimer);
    stopSession2();
    sessionState = "idle";
  }
  function init2() {
    destroyed = false;
    client_default.setBase(settings_default.getStr("gateway_url"));
    settings_default.onChange("gateway_url", (value) => {
      client_default.setBase(value);
      log_default.log("engine gateway url changed:", value);
    });
  }
  var engine_default = {
    init: init2,
    attach,
    detach,
    load,
    destroy,
    restartAt,
    handleFatal,
    isActive: () => !!sessionId,
    getSessionId: () => sessionId,
    getPlaylistUrl: () => playlistUrl2,
    getSourceUrl: () => sourceUrl,
    getState: () => sessionState,
    getProbe: () => lastProbe,
    getDecision: () => lastDecision,
    getTimeOffset: () => timeOffset,
    stopSession: stopSession2,
    on: (name, cb) => {
      if (!events[name]) events[name] = [];
      events[name].push(cb);
    },
    off: (name, cb) => {
      let list2 = events[name] || [];
      let index = list2.indexOf(cb);
      if (index >= 0) list2.splice(index, 1);
    }
  };

  // src/player/torrent.js
  function lampa() {
    return window.Lampa || {};
  }
  function host() {
    let L = lampa();
    if (!L.Torserver) return "";
    try {
      return L.Torserver.ip() || "";
    } catch (e) {
      return "";
    }
  }
  function isTorrent(url) {
    if (!url || typeof url !== "string") return false;
    let th = host();
    if (th && url.indexOf(th) >= 0) {
      return /\/gst\//.test(url) || /\/stream\//.test(url);
    }
    return /\/gst\/[^?]+\/master\.m3u8/i.test(url) || /\/stream\/[^?]+\?link=/i.test(url);
  }
  function info(url) {
    if (!isTorrent(url)) return null;
    let result = {
      kind: /\/gst\//.test(url) ? "gst" : "stream",
      hash: "",
      index: -1,
      audio: 0,
      host: host()
    };
    let hash = /\/gst\/([^/?]+)/.exec(url);
    if (hash) result.hash = decodeURIComponent(hash[1]);
    let index = /[?&]index=(\d+)/.exec(url);
    if (index) result.index = parseInt(index[1], 10);
    let audio = /[?&]audio=(\d+)/.exec(url);
    if (audio) result.audio = parseInt(audio[1], 10);
    return result;
  }
  function rewrite(url) {
    if (!url || typeof url !== "string") return url;
    let replace = settings_default.getStr("torrserver_gateway_host");
    if (!replace) return url;
    replace = replace.trim().replace(/\/+$/, "");
    if (!replace) return url;
    let th = host();
    if (!th) return url;
    let pattern = new RegExp("^(https?:\\/\\/)([^\\/]+)", "i");
    let match = pattern.exec(url);
    if (!match) return url;
    return replace + url.substring(match[0].length);
  }
  function prepare(url) {
    let result = rewrite(url);
    log_default.log("torrent:", isTorrent(url) ? info(url) : "not a torrent");
    return result;
  }
  var torrent_default = {
    host,
    isTorrent,
    info,
    rewrite,
    prepare
  };

  // src/player/interceptor.js
  var original = null;
  var installed = false;
  var bypass = false;
  var pending = null;
  function isTranscodable(src) {
    if (!src || typeof src !== "string") return false;
    let L = window.Lampa;
    if (L && L.PlayerVideo && typeof L.PlayerVideo.verifyTube === "function") {
      try {
        if (L.PlayerVideo.verifyTube(src)) return false;
      } catch (e) {
      }
    }
    if (/youtube\.com|youtu\.be|vk\.com|vimeo\.com/.test(src)) return false;
    return true;
  }
  function onPlayerCreate(e) {
    if (!e || !e.data) return;
    pending = {
      url: e.data.url,
      ffprobe: e.data.ffprobe || null,
      torrentHash: e.data.torrent_hash || null,
      title: e.data.title || "",
      headers: {}
    };
    log_default.log("interceptor: player create", pending.url);
  }
  function onPlayerDestroy() {
    pending = null;
  }
  function probeFor(src) {
    let data = pending && pending.ffprobe;
    if (data) return Promise.resolve(data);
    return engine_default.getProbe ? Promise.resolve(engine_default.getProbe()) : Promise.resolve(null);
  }
  function patched(src, change_quality) {
    if (!installed || !original) return original ? original(src, change_quality) : void 0;
    if (bypass) return original(src, change_quality);
    let settings = settings_default.all();
    if (!settings.enabled || settings.mode === "native" || !isTranscodable(src)) {
      return original(src, change_quality);
    }
    if (torrent_default.isTorrent(src) && !settings.torrents_enabled) {
      return original(src, change_quality);
    }
    log_default.log("interceptor: url", src);
    let target = torrent_default.prepare(src);
    engine_default.load(target, { headers: pending && pending.headers }).then((result) => {
      if (!result || !result.url) {
        original(src, change_quality);
        return;
      }
      if (result.mode === "transcode") {
        log_default.log("interceptor: transcode url", result.url);
      }
      original(result.url, change_quality);
    }).catch((e) => {
      log_default.error("interceptor fail:", e.message);
      original(src, change_quality);
    });
  }
  function withBypass(fn) {
    bypass = true;
    try {
      fn();
    } finally {
      setTimeout(() => {
        bypass = false;
      }, 0);
    }
  }
  function install() {
    if (installed) return;
    let L = window.Lampa;
    if (!L || !L.PlayerVideo || typeof L.PlayerVideo.url !== "function") {
      log_default.warn("interceptor: PlayerVideo.url не найден");
      return;
    }
    original = L.PlayerVideo.url;
    L.PlayerVideo.url = function(src, change_quality) {
      return patched(src, change_quality);
    };
    L.Player.listener.follow("create", onPlayerCreate);
    L.Player.listener.follow("destroy", onPlayerDestroy);
    installed = true;
    log_default.log("interceptor installed");
  }
  function uninstall() {
    if (!installed) return;
    let L = window.Lampa;
    if (L && L.PlayerVideo && original) L.PlayerVideo.url = original;
    if (L && L.Player) {
      L.Player.listener.remove("create", onPlayerCreate);
      L.Player.listener.remove("destroy", onPlayerDestroy);
    }
    installed = false;
    original = null;
  }
  var interceptor_default = {
    install,
    uninstall,
    withBypass,
    isInstalled: () => installed,
    getPending: () => pending,
    probeFor
  };

  // src/player/hud.js
  var html = null;
  var visible = false;
  var lines = [];
  var videoEl2 = null;
  var timeHandler = null;
  var panelHandler = null;
  function tpl() {
    let L = window.Lampa;
    if (!L || !L.Template) return "";
    if (!L.Template.all() || !L.Template.all()["lampa_vision_hud"]) {
      L.Template.add("lampa_vision_hud", `
<div class="lv-hud">
    <div class="lv-hud__title">Lampa Vision</div>
    <div class="lv-hud__lines"></div>
</div>`);
    }
    return L.Template.get("lampa_vision_hud");
  }
  function container() {
    let L = window.Lampa;
    if (!L || !L.PlayerVideo) return null;
    let display = L.PlayerVideo.render().find(".player-video__display");
    if (display.length) return display;
    let player = L.Player.render ? L.Player.render() : null;
    if (player && player.length) return player;
    return $("body");
  }
  function render() {
    if (!html) return;
    let box = html.find(".lv-hud__lines");
    if (!box.length) return;
    box.empty();
    lines.forEach((line) => {
      box.append($('<div class="lv-hud__line"></div>').text(line));
    });
  }
  function setInfo(items) {
    lines = Array.isArray(items) ? items : [];
    render();
  }
  function collect() {
    let result = [];
    let caps = capabilities_default.probe();
    let profile = profiles_default.current(caps);
    let decision = engine_default.getDecision();
    let state2 = engine_default.getState();
    let probe3 = engine_default.getProbe();
    result.push("Профиль: " + (profile ? profile.title.ru || profile.id : "—"));
    result.push("Режим: " + (decision ? decision.mode + " (" + decision.reason + ")" : "—"));
    if (probe3 && probe3.video) {
      let v = probe3.video;
      result.push("Источник: " + v.codec_name + " " + (v.width || "?") + "x" + (v.height || "?"));
      let hdr = v.hdr && v.hdr.type || "sdr";
      if (hdr === "dolby_vision" && v.hdr.dolby_vision) {
        result.push("HDR: Dolby Vision профиль " + v.hdr.dolby_vision.profile);
      } else if (hdr !== "sdr") {
        result.push("HDR: " + hdr.toUpperCase());
      }
    }
    if (probe3 && probe3.audio && probe3.audio.length) {
      let a = probe3.audio[0];
      result.push("Звук: " + a.codec_name + " " + (a.channels || 2) + "ch");
    }
    if (engine_default.isActive()) {
      result.push("Шлюз: сессия активна (" + state2 + ")");
    }
    let torrent = torrent_default.info(engine_default.getSourceUrl() || "");
    if (torrent) {
      result.push("Торрент: " + (torrent.kind === "gst" ? "gstreamer" : "stream") + (torrent.index >= 0 ? ", файл " + torrent.index : "") + (torrent.audio ? ", дорожка " + torrent.audio : ""));
    }
    let offset = engine_default.getTimeOffset();
    if (offset) {
      result.push("Смещение: +" + Math.round(offset) + " c");
    }
    if (caps) {
      let list2 = [];
      if (caps.h264) list2.push("h264");
      if (caps.hevc) list2.push("hevc");
      if (caps.hevcMain10) list2.push("hevc10");
      if (caps.vp9) list2.push("vp9");
      if (caps.av1) list2.push("av1");
      if (caps.aac) list2.push("aac");
      if (caps.ac3) list2.push("ac3");
      if (caps.eac3) list2.push("eac3");
      if (caps.dts) list2.push("dts");
      result.push("ТВ умеет: " + (list2.length ? list2.join(", ") : "—"));
    }
    return result;
  }
  function updatePosition() {
    if (!visible || !settings_default.getBool("hud_show_info")) return;
    let el2 = videoEl2 || (window.Lampa && Lampa.PlayerVideo ? Lampa.PlayerVideo.video() : null);
    if (!el2) return;
    let lines2 = collect();
    if (el2.duration && !isNaN(el2.duration)) {
      let current3 = Math.floor(el2.currentTime || 0);
      let duration = Math.floor(el2.duration);
      lines2.push("Время: " + current3 + " / " + duration + " c");
    }
    setInfo(lines2);
  }
  function show() {
    if (!settings_default.getBool("hud_visible")) return;
    if (!html) html = tpl();
    if (!html || !html.length) return;
    let host2 = container();
    if (!host2) return;
    if (!html.parent().length) host2.append(html);
    visible = true;
    html.removeClass("lv-hud--hide");
    updatePosition();
  }
  function hide() {
    visible = false;
    if (html) html.addClass("lv-hud--hide");
  }
  function toggle() {
    if (visible) hide();
    else show();
  }
  function init3() {
    let L = window.Lampa;
    if (!L) return;
    html = tpl();
    if (html && html.length && !html.parent().length) {
      let host2 = container();
      if (host2) host2.append(html);
    }
    if (html) html.addClass("lv-hud--hide");
    timeHandler = (e) => {
      if (!visible) return;
      updatePosition();
    };
    panelHandler = (e) => {
      if (e.status) show();
      else hide();
    };
    L.PlayerVideo.listener.follow("timeupdate", timeHandler);
    L.PlayerPanel.listener.follow("visible", panelHandler);
    L.Player.listener.follow("start", () => {
      videoEl2 = L.PlayerVideo.video();
      show();
    });
    L.Player.listener.follow("destroy", () => {
      hide();
      videoEl2 = null;
    });
    engine_default.on("state", () => {
      if (visible) updatePosition();
    });
    log_default.log("hud init");
  }
  function destroy2() {
    let L = window.Lampa;
    if (L && L.PlayerVideo && timeHandler) L.PlayerVideo.listener.remove("timeupdate", timeHandler);
    if (L && L.PlayerPanel && panelHandler) L.PlayerPanel.listener.remove("visible", panelHandler);
    if (html) {
      html.remove();
      html = null;
    }
    visible = false;
  }
  var hud_default = {
    init: init3,
    show,
    hide,
    toggle,
    setInfo,
    updatePosition,
    destroy: destroy2,
    isVisible: () => visible
  };

  // src/subtitles/parser.js
  var RE_TIME_FULL = /^(\d+):(\d{1,2}):(\d{1,2})(?:[.,](\d{1,3}))?$/;
  var RE_TIME_SHORT = /^(\d{1,2}):(\d{1,2})(?:[.,](\d{1,3}))?$/;
  var RE_SECTION = /^\[\s*([^\]]+?)\s*\]$/;
  var RE_KEY_VALUE = /^([^:]+):([\s\S]*)$/;
  var DEFAULT_STYLE_FORMAT = [
    "Name",
    "Fontname",
    "Fontsize",
    "PrimaryColour",
    "SecondaryColour",
    "OutlineColour",
    "BackColour",
    "Bold",
    "Italic",
    "Underline",
    "StrikeOut",
    "ScaleX",
    "ScaleY",
    "Spacing",
    "Angle",
    "BorderStyle",
    "Outline",
    "Shadow",
    "Alignment",
    "MarginL",
    "MarginR",
    "MarginV",
    "Encoding"
  ];
  var DEFAULT_EVENT_FORMAT = [
    "Layer",
    "Start",
    "End",
    "Style",
    "Name",
    "MarginL",
    "MarginR",
    "MarginV",
    "Effect",
    "Text"
  ];
  function normalize(text) {
    return String(text).replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  }
  function hex2(value) {
    let str = value.toString(16);
    return str.length < 2 ? "0" + str : str;
  }
  function parseTime(value) {
    if (typeof value !== "string") return NaN;
    let src = value.trim();
    let m = RE_TIME_FULL.exec(src);
    if (m) {
      let frac = m[4] ? parseInt(m[4], 10) * Math.pow(10, 3 - m[4].length) : 0;
      return parseInt(m[1], 10) * 3600 + parseInt(m[2], 10) * 60 + parseInt(m[3], 10) + frac / 1e3;
    }
    m = RE_TIME_SHORT.exec(src);
    if (m) {
      let frac = m[3] ? parseInt(m[3], 10) * Math.pow(10, 3 - m[3].length) : 0;
      return parseInt(m[1], 10) * 60 + parseInt(m[2], 10) + frac / 1e3;
    }
    return NaN;
  }
  function decodeEntities(text) {
    return String(text).replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/&quot;/gi, '"').replace(/&apos;/gi, "'").replace(/&#0?39;/g, "'").replace(/&nbsp;/gi, " ").replace(/&#(\d+);/g, function(m, code) {
      let num = parseInt(code, 10);
      return !isNaN(num) && num > 0 && num < 65536 ? String.fromCharCode(num) : m;
    }).replace(/&#x([0-9a-f]+);/gi, function(m, code) {
      let num = parseInt(code, 16);
      return !isNaN(num) && num > 0 && num < 65536 ? String.fromCharCode(num) : m;
    }).replace(/&amp;/gi, "&");
  }
  function escapeHtml(text) {
    return String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function assColor(value) {
    if (!value) return null;
    let src = String(value).replace(/&/g, "").replace(/[hH]/g, "").trim();
    if (!/^[0-9a-fA-F]+$/.test(src)) return null;
    if (src.length === 6) src = "00" + src;
    if (src.length !== 8) return null;
    let alpha = parseInt(src.substr(0, 2), 16);
    let blue = parseInt(src.substr(2, 2), 16);
    let green = parseInt(src.substr(4, 2), 16);
    let red = parseInt(src.substr(6, 2), 16);
    if (isNaN(alpha) || isNaN(red) || isNaN(green) || isNaN(blue)) return null;
    return {
      color: "#" + hex2(red) + hex2(green) + hex2(blue),
      opacity: alpha >= 255 ? 0 : 1 - alpha / 255
    };
  }
  function splitFields(value) {
    let list2 = String(value).split(",");
    let out = [];
    for (let i = 0; i < list2.length; i++) out.push(list2[i].trim());
    return out;
  }
  function mapFields(columns, values) {
    let out = {};
    for (let i = 0; i < columns.length && i < values.length; i++) out[columns[i]] = values[i];
    return out;
  }
  function boolField(value) {
    if (value === void 0 || value === null) return false;
    let src = String(value).trim().toLowerCase();
    return src === "-1" || src === "1" || src === "true" || src === "yes";
  }
  function makeStyle(fields) {
    let style2 = {
      fontName: fields.Fontname || "",
      fontSize: parseFloat(fields.Fontsize) || 0,
      primary: "",
      primaryAlpha: 1,
      outline: "",
      outlineAlpha: 1,
      bold: boolField(fields.Bold),
      italic: boolField(fields.Italic),
      underline: boolField(fields.Underline),
      strike: boolField(fields.StrikeOut),
      align: 2
    };
    let primary = assColor(fields.PrimaryColour);
    if (primary) {
      style2.primary = primary.color;
      style2.primaryAlpha = primary.opacity;
    }
    let outline = assColor(fields.OutlineColour);
    if (outline) {
      style2.outline = outline.color;
      style2.outlineAlpha = outline.opacity;
    }
    let align = parseInt(fields.Alignment, 10);
    if (!isNaN(align)) style2.align = align;
    return style2;
  }
  function cloneState(state2) {
    return {
      bold: !!state2.bold,
      italic: !!state2.italic,
      underline: !!state2.underline,
      strike: !!state2.strike,
      color: state2.color || "",
      alpha: state2.alpha === void 0 ? 1 : state2.alpha,
      fontName: state2.fontName || "",
      fontSize: state2.fontSize || 0,
      align: state2.align || 0
    };
  }
  function stateCss(state2) {
    let css8 = "";
    if (state2.bold) css8 += "font-weight:bold;";
    if (state2.italic) css8 += "font-style:italic;";
    if (state2.underline) css8 += "text-decoration:underline;";
    if (state2.strike) css8 += "text-decoration:line-through;";
    if (state2.color) css8 += "color:" + state2.color + ";";
    if (state2.alpha !== void 0 && state2.alpha < 1) css8 += "opacity:" + state2.alpha + ";";
    if (state2.fontName) css8 += "font-family:" + state2.fontName + ";";
    return css8;
  }
  function applyAssTags(content, state2, base2) {
    let tokens = String(content).split("\\");
    for (let i = 0; i < tokens.length; i++) {
      let token2 = tokens[i];
      if (!token2) continue;
      let m = /^([a-zA-Z]+)([\s\S]*)$/.exec(token2);
      if (!m) continue;
      let name = m[1].toLowerCase();
      let arg = m[2];
      switch (name) {
        case "b":
          state2.bold = arg === "" ? true : arg !== "0";
          break;
        case "i":
          state2.italic = arg === "" ? true : arg !== "0";
          break;
        case "u":
          state2.underline = arg === "" ? true : arg !== "0";
          break;
        case "s":
          state2.strike = arg === "" ? true : arg !== "0";
          break;
        case "an":
        case "a": {
          let align = parseInt(arg, 10);
          if (!isNaN(align) && align > 0) state2.align = align;
          break;
        }
        case "c":
        case "1c": {
          let color = assColor(arg);
          if (color) {
            state2.color = color.color;
            state2.alpha = color.opacity;
          }
          break;
        }
        case "2c":
        case "3c": {
          let color = assColor(arg);
          if (color && name === "3c") {
            state2.outlineColor = color.color;
          }
          break;
        }
        case "alpha":
        case "1a": {
          let alpha = parseInt(String(arg).replace(/&/g, "").replace(/[hH]/g, ""), 16);
          if (!isNaN(alpha)) state2.alpha = alpha >= 255 ? 0 : 1 - alpha / 255;
          break;
        }
        case "fn":
          state2.fontName = arg.trim();
          break;
        case "fs": {
          let size = parseFloat(arg);
          if (!isNaN(size)) state2.fontSize = size;
          break;
        }
        case "r": {
          let reset5 = cloneState(base2);
          state2.bold = reset5.bold;
          state2.italic = reset5.italic;
          state2.underline = reset5.underline;
          state2.strike = reset5.strike;
          state2.color = reset5.color;
          state2.alpha = reset5.alpha;
          state2.fontName = reset5.fontName;
          state2.fontSize = reset5.fontSize;
          break;
        }
        default:
          break;
      }
    }
  }
  function buildAssLines(raw, base2) {
    let state2 = cloneState(base2);
    let html3 = [];
    let plain = [];
    let curHtml = "";
    let curPlain = "";
    let openCss = null;
    let isOpen = false;
    let align = null;
    function closeSpan() {
      if (isOpen) {
        curHtml += "</span>";
        isOpen = false;
      }
    }
    function syncSpan() {
      let css8 = stateCss(state2);
      if (css8 === openCss) return;
      closeSpan();
      openCss = css8;
      if (css8) {
        curHtml += '<span style="' + css8 + '">';
        isOpen = true;
      }
    }
    function pushLine() {
      closeSpan();
      html3.push(curHtml);
      plain.push(curPlain);
      curHtml = "";
      curPlain = "";
      openCss = null;
      isOpen = false;
    }
    let re = /\{([^}]*)\}|([^{]+)/g;
    let m;
    while ((m = re.exec(raw)) !== null) {
      if (m[1] !== void 0) {
        let before = state2.align;
        applyAssTags(m[1], state2, base2);
        if (align === null && state2.align !== before) align = state2.align;
        syncSpan();
        continue;
      }
      let chunk = m[2];
      let i = 0;
      while (i < chunk.length) {
        let ch = chunk.charAt(i);
        if (ch === "\\" && i + 1 < chunk.length) {
          let next = chunk.charAt(i + 1);
          if (next === "N" || next === "n") {
            pushLine();
            i += 2;
            continue;
          }
          if (next === "h") {
            curPlain += " ";
            curHtml += " ";
            i += 2;
            continue;
          }
          if (next === "\\" || next === "{" || next === "}") {
            curPlain += next;
            curHtml += escapeHtml(next);
            i += 2;
            continue;
          }
          curPlain += next;
          curHtml += escapeHtml(next);
          i += 2;
          continue;
        }
        curPlain += ch;
        curHtml += escapeHtml(ch);
        i++;
      }
    }
    pushLine();
    while (html3.length > 1 && plain[plain.length - 1].trim() === "") {
      html3.pop();
      plain.pop();
    }
    return { html: html3, plain, align };
  }
  var VTT_TAG_CSS = {
    b: "font-weight:bold;",
    i: "font-style:italic;",
    u: "text-decoration:underline;"
  };
  function vttToHtml(text) {
    let out = "";
    let stack = [];
    let last = 0;
    let re = /<([^>]*)>/g;
    let m;
    while ((m = re.exec(text)) !== null) {
      out += escapeHtml(text.slice(last, m.index));
      last = m.index + m[0].length;
      let tag = m[1].trim().toLowerCase();
      let isClose = tag.charAt(0) === "/";
      if (isClose) tag = tag.slice(1);
      if (!VTT_TAG_CSS[tag]) continue;
      if (isClose) {
        if (stack.length) {
          stack.pop();
          out += "</span>";
        }
        continue;
      }
      stack.push(tag);
      out += '<span style="' + VTT_TAG_CSS[tag] + '">';
    }
    out += escapeHtml(text.slice(last));
    while (stack.length) {
      stack.pop();
      out += "</span>";
    }
    return out;
  }
  function stripTags(text) {
    return String(text).replace(/<[^>]*>/g, "");
  }
  function buildPlainLines(text, withTags) {
    let lines2 = String(text).split("\n");
    let html3 = [];
    let plain = [];
    while (lines2.length > 1 && lines2[lines2.length - 1].trim() === "") lines2.pop();
    for (let i = 0; i < lines2.length; i++) {
      let value = decodeEntities(lines2[i]);
      if (withTags) {
        plain.push(stripTags(value));
        html3.push(vttToHtml(value));
      } else {
        plain.push(value);
        html3.push(escapeHtml(value));
      }
    }
    return { html: html3, plain };
  }
  function detect2(text) {
    if (typeof text !== "string" || !text.trim()) return "unknown";
    let src = text;
    if (/^\s*WEBVTT/m.test(src)) return "vtt";
    if (/\[Script Info\]|\[V4\+? Styles\]|\[Events\]/i.test(src)) return /\[V4\+ Styles\]/i.test(src) ? "ass" : "ssa";
    if (/^\s*Dialogue\s*:\s*\d+\s*[,;]/mi.test(src)) return /\[V4\+ Styles\]/i.test(src) ? "ass" : "ssa";
    if (/^\s*Dialogue\s*:/mi.test(src)) return "smi";
    if (/<sami|<sync/i.test(src)) return "smi";
    if (src.indexOf("-->") >= 0) {
      let m = /(\d{1,3}:\d{1,2}:\d{1,2}|\d{1,2}:\d{1,2})([.,])(\d{1,3})\s*-->/.exec(src);
      if (m) return m[2] === "," ? "srt" : "vtt";
      return "srt";
    }
    return "unknown";
  }
  function parseCueBlocks(text, isVtt) {
    let cues2 = [];
    let blocks = normalize(text).split(/\n{2,}/);
    for (let i = 0; i < blocks.length; i++) {
      let lines2 = blocks[i].split("\n");
      let head = lines2[0] ? lines2[0].trim() : "";
      if (isVtt && (/^WEBVTT/i.test(head) || /^NOTE(\s|$)/i.test(head) || /^STYLE(\s|$)/i.test(head) || /^REGION(\s|$)/i.test(head))) continue;
      let timeIndex = -1;
      for (let l = 0; l < lines2.length; l++) {
        if (lines2[l].indexOf("-->") >= 0) {
          timeIndex = l;
          break;
        }
      }
      if (timeIndex < 0) continue;
      let parts = lines2[timeIndex].split("-->");
      if (parts.length < 2) continue;
      let start = parseTime(parts[0]);
      let end = parseTime(parts[1].trim().split(/\s+/)[0]);
      if (!isFinite(start) || !isFinite(end) || end <= start) continue;
      let body = lines2.slice(timeIndex + 1).join("\n");
      let built = buildPlainLines(body, isVtt);
      cues2.push({
        start,
        end,
        text: built.plain.join("\n"),
        lines: built.plain,
        html: built.html
      });
    }
    return cues2;
  }
  function parseAss(text) {
    let cues2 = [];
    let styles = {};
    let section = "";
    let styleFormat = DEFAULT_STYLE_FORMAT.slice();
    let eventFormat = DEFAULT_EVENT_FORMAT.slice();
    let lines2 = normalize(text).split("\n");
    for (let i = 0; i < lines2.length; i++) {
      let line = lines2[i];
      let trimmed = line.trim();
      if (!trimmed) continue;
      if (trimmed.charAt(0) === "[") {
        let sectionMatch = RE_SECTION.exec(trimmed);
        if (sectionMatch) {
          section = sectionMatch[1].toLowerCase();
          continue;
        }
      }
      let kv = RE_KEY_VALUE.exec(trimmed);
      if (!kv) continue;
      let key = kv[1].trim().toLowerCase();
      let value = kv[2];
      if (section === "events") {
        if (key === "format") {
          eventFormat = splitFields(value);
          continue;
        }
        if (key !== "dialogue") continue;
        let textIndex = eventFormat.indexOf("Text");
        if (textIndex < 0) textIndex = eventFormat.length - 1;
        let parts = value.split(",");
        let head = parts.slice(0, textIndex);
        let body = parts.length > textIndex ? parts.slice(textIndex).join(",") : "";
        if (!body.trim()) continue;
        let fields = mapFields(eventFormat, head);
        let start = parseTime(fields.Start);
        let end = parseTime(fields.End);
        if (!isFinite(start) || !isFinite(end) || end <= start) continue;
        let base2 = styles[String(fields.Style || "").toLowerCase()] || styles.default || null;
        if (!base2) {
          base2 = {
            fontName: "",
            fontSize: 0,
            primary: "",
            primaryAlpha: 1,
            outline: "",
            outlineAlpha: 1,
            bold: false,
            italic: false,
            underline: false,
            strike: false,
            align: 2
          };
        }
        let built = buildAssLines(body, base2);
        let cueStyle = {};
        for (let key2 in base2) {
          if (base2.hasOwnProperty(key2)) cueStyle[key2] = base2[key2];
        }
        if (built.align !== null) cueStyle.align = built.align;
        cues2.push({
          start,
          end,
          text: built.plain.join("\n"),
          lines: built.plain,
          html: built.html,
          style: cueStyle
        });
        continue;
      }
      if (section === "v4 styles" || section === "v4+ styles") {
        if (key === "format") {
          styleFormat = splitFields(value);
          continue;
        }
        if (key !== "style") continue;
        let fields = mapFields(styleFormat, splitFields(value));
        let name = String(fields.Name || "").toLowerCase();
        if (name) styles[name] = makeStyle(fields);
      }
    }
    return cues2;
  }
  function parseSmi(text) {
    let src = normalize(text);
    if (/<sync/i.test(src)) return parseSami(src);
    let items = [];
    let lines2 = src.split("\n");
    for (let i = 0; i < lines2.length; i++) {
      let m = /^\s*Dialogue\s*:\s*([\s\S]*)$/i.exec(lines2[i]);
      if (!m) continue;
      let rest = m[1];
      let start = NaN;
      let end = NaN;
      let body = "";
      let tm = /^(\d{1,2}:\d{2}:\d{2}(?:[.,]\d{1,3})?)\s*(?:-->|->)\s*(\d{1,2}:\d{2}:\d{2}(?:[.,]\d{1,3})?)\s*([\s\S]*)$/.exec(rest);
      if (tm) {
        start = parseTime(tm[1]);
        end = parseTime(tm[2]);
        body = tm[3];
      } else {
        tm = /^(\d{1,2}:\d{2}:\d{2}(?:[.,]\d{1,3})?)\s*[,|]?\s*([\s\S]*)$/.exec(rest);
        if (tm) {
          start = parseTime(tm[1]);
          body = tm[2];
        } else {
          tm = /start\s*=\s*(\d{1,2}:\d{2}:\d{2}(?:[.,]\d{1,3})?)\s*[,|]?\s*([\s\S]*)$/i.exec(rest);
          if (tm) {
            start = parseTime(tm[1]);
            body = tm[2];
          } else {
            tm = /(\d{1,2}:\d{2}:\d{2}[.,]\d{1,3})/.exec(rest);
            if (tm) {
              start = parseTime(tm[1]);
              body = rest.replace(tm[1], " ");
            }
          }
        }
      }
      if (!isFinite(start)) continue;
      items.push({ start, end, body });
    }
    let cues2 = [];
    for (let i = 0; i < items.length; i++) {
      let item = items[i];
      if (!isFinite(item.end)) {
        let next = i + 1 < items.length ? items[i + 1].start : NaN;
        item.end = isFinite(next) && next > item.start ? next : item.start + 2;
      }
      if (item.end <= item.start) continue;
      let built = buildPlainLines(item.body, false);
      cues2.push({
        start: item.start,
        end: item.end,
        text: built.plain.join("\n"),
        lines: built.plain,
        html: built.html
      });
    }
    return cues2;
  }
  function parseSami(text) {
    let cues2 = [];
    let parts = text.split(/<sync/i);
    let items = [];
    for (let i = 1; i < parts.length; i++) {
      let m = /^\s*[^>]*?start\s*=\s*["']?(\d+)["']?[^>]*>([\s\S]*)$/i.exec(parts[i]);
      if (!m) continue;
      items.push({ time: parseInt(m[1], 10) / 1e3, body: m[2] });
    }
    for (let i = 0; i < items.length; i++) {
      let item = items[i];
      let end = i + 1 < items.length ? items[i + 1].time : item.time + 2;
      if (end <= item.time) continue;
      let body = item.body.replace(/<p[^>]*>/gi, "\n").replace(/<\/p>/gi, "").replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]*>/g, "");
      let built = buildPlainLines(body, false);
      cues2.push({
        start: item.time,
        end,
        text: built.plain.join("\n"),
        lines: built.plain,
        html: built.html
      });
    }
    return cues2;
  }
  function parse(text, format) {
    try {
      if (typeof text !== "string" || !text.trim()) return { cues: [], format: "unknown" };
      let wanted = typeof format === "string" ? format.trim().toLowerCase() : "auto";
      if (!wanted || wanted === "auto") wanted = detect2(text);
      if (wanted === "smil") wanted = "smi";
      if (wanted === "sub") wanted = "smi";
      let cues2 = [];
      switch (wanted) {
        case "srt":
          cues2 = parseCueBlocks(text, false);
          break;
        case "vtt":
          cues2 = parseCueBlocks(text, true);
          break;
        case "ass":
        case "ssa":
          cues2 = parseAss(text);
          break;
        case "smi":
          cues2 = parseSmi(text);
          break;
        default:
          cues2 = parseCueBlocks(text, false);
          break;
      }
      cues2.sort(function(a, b) {
        return a.start - b.start;
      });
      if (!cues2.length) return { cues: [], format: "unknown" };
      return { cues: cues2, format: wanted };
    } catch (e) {
      return { cues: [], format: "unknown" };
    }
  }
  var parser_default = {
    parse,
    detect: detect2
  };

  // src/subtitles/renderer.js
  var POSITIONS = ["bottom", "top", "center"];
  var POSITION_MARGIN = "clamp(3em, 8vh, 8em)";
  var DEFAULT_STYLE = {
    fontSize: 100,
    // % от базового размера
    color: "#ffffff",
    outline: "#000000",
    background: "transparent",
    position: "bottom",
    opacity: 1
  };
  var root = null;
  var parent = null;
  var cues = [];
  var shift = 0;
  var style = copyStyle(DEFAULT_STYLE);
  var currentIndex = -1;
  var cursor = 0;
  var cuePosition = null;
  var videoEl3 = null;
  var onTimeUpdate = null;
  var useFallbackLayout = false;
  var positionSigs = null;
  function jquery() {
    return typeof window !== "undefined" && window.$ ? window.$ : null;
  }
  function findFirst(selectors) {
    let $2 = jquery();
    if ($2) {
      for (let i = 0; i < selectors.length; i++) {
        let found = $2(selectors[i]);
        if (found && found.length) return found[0];
      }
      return null;
    }
    if (typeof document === "undefined") return null;
    for (let i = 0; i < selectors.length; i++) {
      let el2 = document.querySelector(selectors[i]);
      if (el2) return el2;
    }
    return null;
  }
  function toElement(value) {
    if (!value) return null;
    if (value.nodeType === 1) return value;
    if (typeof value.length === "number" && value[0] && value[0].nodeType === 1) return value[0];
    if (typeof value.get === "function") {
      let el2 = value.get(0);
      if (el2 && el2.nodeType === 1) return el2;
    }
    return null;
  }
  function computedStyle(el2) {
    try {
      if (typeof window === "undefined" || !window.getComputedStyle) return null;
      return window.getComputedStyle(el2);
    } catch (e) {
      return null;
    }
  }
  function escapeHtml2(text) {
    return String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function normalizePosition(value) {
    let pos = String(value || "").toLowerCase();
    return POSITIONS.indexOf(pos) >= 0 ? pos : "bottom";
  }
  function copyStyle(source) {
    let out = {};
    for (let key in source) {
      if (source.hasOwnProperty(key)) out[key] = source[key];
    }
    return out;
  }
  function outlineShadow(color, alpha) {
    if (!color || color === "transparent" || color === "none") return "none";
    let c = color;
    if (alpha !== void 0 && alpha !== null && alpha < 1) c = withAlpha(color, alpha);
    return "0 2px 1px " + c + ", 0 -2px 1px " + c + ", -2px 1px 0 " + c + ", 2px 0 0 " + c + ", -1px -1px 0 " + c + ", 1px 1px 0 " + c + ", -1px 1px 0 " + c + ", 1px -1px 0 " + c;
  }
  function withAlpha(color, alpha) {
    let m = /^#([0-9a-fA-F]{6})$/.exec(String(color));
    if (!m) return color;
    let value = parseInt(m[1], 16);
    return "rgba(" + (value >> 16 & 255) + "," + (value >> 8 & 255) + "," + (value & 255) + "," + alpha + ")";
  }
  function measureFont(el2) {
    let cs = computedStyle(el2);
    if (!cs || !cs.fontSize || cs.fontSize.indexOf("px") < 0) return 0;
    let value = parseFloat(cs.fontSize);
    return isFinite(value) && value > 0 ? value : 0;
  }
  function applyPositionClass() {
    if (!root) return;
    let pos = cuePosition ? cuePosition : normalizePosition(style.position);
    root.className = "lv-subs lv-subs--" + pos;
    applyPositionLayout();
  }
  function applyContainerStyle() {
    if (!root) return;
    let opacity = parseFloat(style.opacity);
    if (isFinite(opacity) && opacity >= 0 && opacity <= 1) root.style.opacity = String(opacity);
    root.style.pointerEvents = "none";
  }
  function ensureLayout() {
    if (!root) return;
    let cs = computedStyle(root);
    let position = cs && cs.position ? cs.position : "";
    useFallbackLayout = !position || position === "static";
    if (!useFallbackLayout) return;
    root.style.position = "fixed";
    root.style.left = "0";
    root.style.top = "0";
    root.style.width = "100%";
    root.style.height = "100%";
    root.style.overflow = "hidden";
    root.style.textAlign = "center";
  }
  function positionSignature() {
    let cs = computedStyle(root);
    if (!cs) return "";
    return [
      cs.top,
      cs.bottom,
      cs.height,
      cs.alignItems,
      cs.justifyContent,
      cs.flexDirection,
      cs.transform
    ].join("|");
  }
  function cssHandlesPosition(pos) {
    if (!root) return false;
    if (!positionSigs) {
      let saved = root.className;
      let names = ["bottom", "top", "center"];
      positionSigs = {};
      for (let i = 0; i < names.length; i++) {
        root.className = "lv-subs lv-subs--" + names[i];
        positionSigs[names[i]] = positionSignature();
      }
      root.className = saved;
    }
    return positionSigs[pos] !== positionSigs.bottom;
  }
  function applyPositionLayout() {
    if (!root) return;
    root.style.top = "";
    root.style.bottom = "";
    root.style.transform = "";
    let pos = cuePosition ? cuePosition : normalizePosition(style.position);
    if (cssHandlesPosition(pos)) return;
    if (pos === "top") {
      root.style.bottom = "auto";
      root.style.top = POSITION_MARGIN;
    } else if (pos === "center") {
      root.style.bottom = "auto";
      root.style.top = "50%";
      root.style.transform = "translateY(-50%)";
    } else {
      root.style.top = "auto";
    }
  }
  function applyLineLayout(line) {
    if (!line) return;
    let cs = computedStyle(line);
    let display = cs && cs.display ? cs.display : "";
    if (display !== "flex" && display !== "inline-flex" && display !== "grid") {
      line.style.display = "flex";
      line.style.flexDirection = "column";
      line.style.alignItems = "center";
    }
    if (!useFallbackLayout) return;
    line.style.position = "absolute";
    line.style.left = "0";
    line.style.right = "0";
    line.style.textAlign = "center";
    let pos = cuePosition ? cuePosition : normalizePosition(style.position);
    if (pos === "top") {
      line.style.top = "4%";
      line.style.bottom = "auto";
      line.style.transform = "none";
    } else if (pos === "center") {
      line.style.top = "50%";
      line.style.bottom = "auto";
      line.style.transform = "translateY(-50%)";
    } else {
      line.style.bottom = "4%";
      line.style.top = "auto";
      line.style.transform = "none";
    }
  }
  function clearLines() {
    if (!root) return;
    while (root.firstChild) root.removeChild(root.firstChild);
  }
  function applyTextStyle(el2, cue) {
    let cueStyle = cue.style || {};
    let color = style.color;
    if (cueStyle.primary) color = cueStyle.primary;
    if (color && color !== "transparent") el2.style.color = color;
    let outline = style.outline;
    if (cueStyle.outline) outline = cueStyle.outline;
    el2.style.textShadow = outlineShadow(outline, cueStyle.outlineAlpha);
    let background = style.background;
    el2.style.backgroundColor = background && background !== "transparent" && background !== "none" ? background : "transparent";
    if (cueStyle.bold !== void 0) el2.style.fontWeight = cueStyle.bold ? "bold" : "normal";
    if (cueStyle.italic !== void 0) el2.style.fontStyle = cueStyle.italic ? "italic" : "normal";
    applyFontSize(el2);
  }
  function applyFontSize(el2) {
    let scale = parseFloat(style.fontSize);
    if (!isFinite(scale) || scale <= 0) scale = 100;
    scale = scale / 100;
    if (scale === 1) {
      el2.style.fontSize = "";
      return;
    }
    let base2 = measureFont(el2);
    if (base2 > 0) el2.style.fontSize = base2 * scale + "px";
  }
  function positionFromAlign(align) {
    let value = parseInt(align, 10);
    if (isNaN(value)) return null;
    if (value === 8 || value === 9) return "top";
    if (value >= 4 && value <= 6) return "center";
    return null;
  }
  function renderCue(cue) {
    if (!root || !cue) return;
    clearLines();
    let line = document.createElement("div");
    line.className = "lv-subs__line";
    root.appendChild(line);
    let lines2 = cue.lines && cue.lines.length ? cue.lines : [cue.text || ""];
    let html3 = cue.html || null;
    for (let i = 0; i < lines2.length; i++) {
      let el2 = document.createElement("div");
      el2.className = "lv-subs__text";
      line.appendChild(el2);
      if (html3 && html3[i] !== void 0) el2.innerHTML = html3[i];
      else el2.innerHTML = escapeHtml2(lines2[i]);
      applyTextStyle(el2, cue);
    }
    cuePosition = positionFromAlign(cue.style ? cue.style.align : null);
    applyPositionClass();
    applyLineLayout(line);
  }
  function normalizeCues(list2) {
    let out = [];
    if (!list2 || typeof list2.length !== "number") return out;
    for (let i = 0; i < list2.length; i++) {
      let cue = list2[i];
      if (!cue) continue;
      let start = parseFloat(cue.start);
      let end = parseFloat(cue.end);
      if (!isFinite(start) || !isFinite(end) || end <= start) continue;
      out.push({
        start,
        end,
        text: typeof cue.text === "string" ? cue.text : "",
        lines: cue.lines,
        html: cue.html,
        style: cue.style
      });
    }
    out.sort(function(a, b) {
      return a.start - b.start;
    });
    return out;
  }
  function findCue(time) {
    if (!cues.length) return -1;
    if (cursor >= cues.length) cursor = 0;
    if (cues[cursor] && time < cues[cursor].start) cursor = 0;
    while (cursor < cues.length && cues[cursor].end <= time) cursor++;
    for (let i = cursor; i < cues.length; i++) {
      if (cues[i].start > time) break;
      if (time < cues[i].end) return i;
    }
    return -1;
  }
  function unbindVideo() {
    if (videoEl3 && onTimeUpdate && videoEl3.removeEventListener) {
      videoEl3.removeEventListener("timeupdate", onTimeUpdate, false);
    }
    videoEl3 = null;
    onTimeUpdate = null;
  }
  function bindVideo(video) {
    unbindVideo();
    videoEl3 = video;
    if (!videoEl3 || typeof videoEl3.addEventListener !== "function") return;
    onTimeUpdate = function() {
      update(videoEl3.currentTime);
    };
    videoEl3.addEventListener("timeupdate", onTimeUpdate, false);
  }
  function init4(container2, opts) {
    opts = opts || {};
    let target = toElement(container2) || findFirst([".player-video__display", ".player-video", ".player"]);
    if (!target && typeof document !== "undefined") target = document.body;
    if (!root) {
      root = document.createElement("div");
      root.className = "lv-subs";
      positionSigs = null;
    }
    if (target && root.parentNode !== target) target.appendChild(root);
    parent = target;
    ensureLayout();
    applyContainerStyle();
    applyPositionClass();
    if (opts.video) bindVideo(opts.video);
  }
  function setCues(list2, opts) {
    opts = opts || {};
    cues = normalizeCues(list2);
    cursor = 0;
    currentIndex = -1;
    cuePosition = null;
    clearLines();
    if (typeof opts.shift === "number" && isFinite(opts.shift)) shift = opts.shift;
    if (opts.style) setStyle(opts.style);
  }
  function setShift(seconds) {
    let value = parseFloat(seconds);
    shift = isFinite(value) ? value : 0;
  }
  function setStyle(newStyle) {
    if (!newStyle || typeof newStyle !== "object") return;
    for (let key in newStyle) {
      if (!newStyle.hasOwnProperty(key)) continue;
      style[key] = newStyle[key];
    }
    applyContainerStyle();
    applyPositionClass();
    if (currentIndex >= 0 && cues[currentIndex]) renderCue(cues[currentIndex]);
  }
  function update(currentTime) {
    if (!root) return;
    let time = parseFloat(currentTime);
    if (!isFinite(time)) return;
    let index = findCue(time - shift);
    if (index === currentIndex) return;
    currentIndex = index;
    if (index < 0) {
      cuePosition = null;
      clearLines();
      applyPositionClass();
      return;
    }
    renderCue(cues[index]);
  }
  function clear() {
    currentIndex = -1;
    cuePosition = null;
    clearLines();
    applyPositionClass();
  }
  function destroy3() {
    unbindVideo();
    clearLines();
    if (root && root.parentNode) root.parentNode.removeChild(root);
    root = null;
    parent = null;
    cues = [];
    currentIndex = -1;
    cursor = 0;
    cuePosition = null;
    shift = 0;
  }
  function isVisible() {
    return !!(root && currentIndex >= 0);
  }
  function getCues() {
    return cues;
  }
  function getCurrentCue() {
    return currentIndex >= 0 && cues[currentIndex] ? cues[currentIndex] : null;
  }
  var renderer_default = {
    init: init4,
    setCues,
    setShift,
    setStyle,
    update,
    clear,
    destroy: destroy3,
    isVisible,
    getCues,
    getCurrentCue
  };

  // src/player/subs-bridge.js
  var subs = [];
  var currentIndex2 = -1;
  var activeCues = [];
  var loadedUrl = "";
  var xhr = null;
  function shiftSeconds() {
    let L = window.Lampa;
    if (!L || !L.Storage) return 0;
    let shift2 = parseInt(L.Storage.get("player_subs_shift_time", "0"), 10);
    if (isNaN(shift2)) shift2 = 0;
    return -shift2;
  }
  function findSelected(list2) {
    let found = list2.find((item) => item.selected);
    if (found) return found;
    return list2.length ? list2[0] : null;
  }
  function clear2() {
    if (xhr) {
      try {
        xhr.abort();
      } catch (e) {
      }
      xhr = null;
    }
    activeCues = [];
    loadedUrl = "";
    renderer_default.clear();
  }
  function loadTrack(item) {
    if (!item || !item.url) return;
    if (item.url === loadedUrl) return;
    clear2();
    loadedUrl = item.url;
    xhr = new XMLHttpRequest();
    xhr.open("GET", item.url, true);
    xhr.onload = () => {
      let status2 = xhr ? xhr.status : 0;
      let text = xhr ? xhr.responseText || "" : "";
      xhr = null;
      if (status2 && status2 !== 200) return;
      if (!text) return;
      try {
        let parsed = parser_default.parse(text, "auto");
        activeCues = parsed.cues || [];
        renderer_default.setCues(activeCues, {
          format: parsed.format,
          shift: shiftSeconds()
        });
        log_default.log("subs bridge: loaded", activeCues.length, "cues", parsed.format);
      } catch (e) {
        log_default.error("subs bridge parse fail:", e.message);
      }
    };
    xhr.onerror = () => {
      xhr = null;
      log_default.log("subs bridge: load fail");
    };
    try {
      xhr.send();
    } catch (e) {
      xhr = null;
      log_default.log("subs bridge: send fail");
    }
  }
  function onSubs(e) {
    if (!e || !e.subs) return;
    subs = e.subs;
    if (!settings_default.getBool("subs_enabled")) {
      clear2();
      return;
    }
    if (settings_default.getStr("subs_engine") !== "vision") {
      clear2();
      return;
    }
    let item = findSelected(subs);
    if (!item) {
      clear2();
      return;
    }
    currentIndex2 = item.index;
    loadTrack(item);
  }
  function onTimeUpdate2(e) {
    if (!settings_default.getBool("subs_enabled")) return;
    if (settings_default.getStr("subs_engine") !== "vision") return;
    if (!activeCues.length) return;
    let time = e && typeof e.current === "number" ? e.current : 0;
    time += engine_default.getTimeOffset();
    renderer_default.update(time);
  }
  function onPlayerStart() {
    renderer_default.init();
    renderer_default.setStyle({
      fontSize: settings_default.getInt("subs_font_size"),
      color: settings_default.getStr("subs_color"),
      outline: settings_default.getStr("subs_outline"),
      background: settings_default.getStr("subs_background"),
      position: settings_default.getStr("subs_position"),
      opacity: parseFloat(settings_default.getStr("subs_opacity"))
    });
    renderer_default.setShift(shiftSeconds());
  }
  function onPlayerDestroy2() {
    clear2();
  }
  function init5() {
    let L = window.Lampa;
    if (!L) return;
    L.PlayerVideo.listener.follow("subs", onSubs);
    L.PlayerVideo.listener.follow("timeupdate", onTimeUpdate2);
    L.Player.listener.follow("start", onPlayerStart);
    L.Player.listener.follow("destroy", onPlayerDestroy2);
  }
  var subs_bridge_default = {
    init: init5,
    clear: clear2,
    getCues: () => activeCues,
    getSubs: () => subs
  };

  // src/skins/base.js
  var css = `
/* ============================================================
   Lampa Vision — база (общие стили плеера)
   ============================================================ */

:root {
    --lv-accent: #3b82f6;
    --lv-accent-2: #3b82f6;
    --lv-on-accent: #06101f;
    --lv-bg: #0d1117;
    --lv-fg: #eef2f7;
    --lv-muted: rgba(238, 242, 247, 0.64);
    --lv-border: rgba(255, 255, 255, 0.14);
    --lv-panel: rgba(13, 17, 23, 0.82);
    --lv-radius: 14px;
    --lv-radius-sm: 8px;
    --lv-blur: 14px;
    --lv-shadow: 0 18px 44px rgba(0, 0, 0, 0.55);
    --lv-speed: 0.22s;
    --lv-font: system-ui, -apple-system, "Segoe UI", Arial, sans-serif;
    --lv-font-mono: ui-monospace, "Cascadia Mono", Consolas, "Courier New", monospace;
}

/* --- Плеер: общая подложка и типографика --- */
.player {
    font-family: var(--lv-font);
    color: var(--lv-fg);
}

/* --- Панель управления (.player-panel) --- */
body .player-panel__body {
    padding: clamp(0.9em, 1.5vw, 1.6em);
    background: var(--lv-panel);
    border-top: 1px solid var(--lv-border);
    -webkit-backdrop-filter: blur(var(--lv-blur));
    backdrop-filter: blur(var(--lv-blur));
}

body .player-panel__timenow,
body .player-panel__timeend {
    font-variant-numeric: tabular-nums;
    letter-spacing: 0.05em;
    font-size: 1.05em;
    color: var(--lv-muted);
}

/* --- Таймлайн --- */
body .player-panel__timeline {
    height: 0.42em;
    background-color: rgba(255, 255, 255, 0.16);
    border-radius: 2em;
}

body .player-panel__peding {
    background-color: rgba(255, 255, 255, 0.28);
}

body .player-panel__position {
    background: linear-gradient(90deg, var(--lv-accent) 0%, var(--lv-accent-2) 100%);
}

body .player-panel__position > div::after {
    background-color: var(--lv-accent);
}

body .player-panel__timeline.focus {
    box-shadow: 0 0 0 0.12em var(--lv-accent);
}

body .player-panel__time {
    background: var(--lv-panel);
    color: var(--lv-fg);
    border: 1px solid var(--lv-border);
    border-radius: var(--lv-radius-sm);
    font-family: var(--lv-font-mono);
    font-size: 0.95em;
}

/* --- Кнопки (.player-panel .button) --- */
body .player-panel__box-buttons {
    background: rgba(255, 255, 255, 0.07);
    border: 1px solid var(--lv-border);
    border-radius: var(--lv-radius);
}

body .player-panel .button {
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid transparent;
    border-radius: var(--lv-radius);
    color: var(--lv-fg);
    transition: background-color var(--lv-speed), border-color var(--lv-speed),
        color var(--lv-speed), transform var(--lv-speed);
}

body .player-panel .button:hover {
    background: rgba(255, 255, 255, 0.12);
}

/* Фокус пульта ДУ: акцентная рамка вместо белой заливки Lampa */
body .player-panel .button.focus {
    background: var(--lv-accent);
    border-color: var(--lv-accent);
    color: var(--lv-on-accent);
    outline: 2px solid var(--lv-accent);
    outline-offset: 2px;
}

body .player-panel .button .tooltip {
    background: var(--lv-panel);
    border: 1px solid var(--lv-border);
    border-radius: var(--lv-radius-sm);
    color: var(--lv-fg);
}

body .player-panel__playpause {
    background: rgba(255, 255, 255, 0.1);
    border: 1px solid var(--lv-border);
    border-radius: 50%;
    color: var(--lv-fg);
}

body .player-panel__playpause:not(.focus) {
    background: rgba(255, 255, 255, 0.1);
}

body .player-panel__quality {
    background: rgba(255, 255, 255, 0.08);
    border: 1px solid var(--lv-border);
    border-radius: var(--lv-radius-sm) !important;
    color: var(--lv-fg);
    letter-spacing: 0.06em;
}

/* --- Ползунок громкости --- */
body .player-panel__volume-drop {
    background: var(--lv-panel);
    border: 1px solid var(--lv-border);
    border-radius: var(--lv-radius-sm);
}

body .player-panel__volume-range {
    accent-color: var(--lv-accent);
}

/* --- Инфо-блок (.player-info) --- */
body .player-info__name {
    color: var(--lv-muted);
}

body .player-info__values .value--size span {
    background: rgba(255, 255, 255, 0.1);
    border: 1px solid var(--lv-border);
}

body .player-info__time span {
    font-variant-numeric: tabular-nums;
    letter-spacing: 0.05em;
}

/* --- Видео и оверлей --- */
body .player-video__overlay {
    background: linear-gradient(180deg, rgba(0, 0, 0, 0.45) 0%, rgba(0, 0, 0, 0.25) 52%, rgba(0, 0, 0, 0.85) 100%);
}

body .player-video__paused,
body .player-video__loader {
    background: rgba(255, 255, 255, 0.08);
    box-shadow: 0 0 0 1px var(--lv-border);
}

/* --- Субтитры Lampa (subs_engine === 'lampa') --- */
body .player-video__subtitles {
    font-family: var(--lv-font);
    text-shadow: 0 2px 3px rgba(0, 0, 0, 0.9), 0 0 12px rgba(0, 0, 0, 0.7);
}

body .player-video__subtitles-text {
    background: rgba(0, 0, 0, 0.35);
    border-radius: var(--lv-radius-sm);
}

/* --- Нижняя панель (.player-footer) --- */
body .player-footer {
    background: var(--lv-panel);
    border-top: 1px solid var(--lv-border);
}

/* --- Токены темы для HUD и субтитров плагина --- */
.lv-hud {
    color: var(--lv-fg);
    background: var(--lv-panel);
    border-color: var(--lv-border);
    border-left-color: var(--lv-accent);
    border-radius: var(--lv-radius);
    box-shadow: var(--lv-shadow);
}

.lv-hud__line {
    color: var(--lv-muted);
}

.lv-subs__text {
    color: var(--lv-fg);
}

/* --- Доступность: меньше движения --- */
@media (prefers-reduced-motion: reduce) {
    body .player-panel,
    body .player-panel .button,
    body .player-info,
    body .player-footer,
    .lv-hud,
    .lv-subs {
        transition-duration: 0.01ms !important;
        animation-duration: 0.01ms !important;
    }
}
`;
  var base_default = {
    css
  };

  // src/skins/vision.js
  var css2 = `
/* ============================================================
   Скин Vision — базовый тёмный
   ============================================================ */

body.lv-skin-vision {
    --lv-accent: #3b82f6;
    --lv-accent-2: #60a5fa;
    --lv-on-accent: #06101f;
    --lv-bg: #0d1117;
    --lv-fg: #eef2f7;
    --lv-muted: rgba(238, 242, 247, 0.64);
    --lv-border: rgba(255, 255, 255, 0.14);
    --lv-panel: rgba(13, 17, 23, 0.82);
    --lv-radius: 14px;
    --lv-radius-sm: 8px;
    --lv-blur: 14px;
    --lv-shadow: 0 18px 44px rgba(0, 0, 0, 0.55);
}

/* панель-карточка с отступом от краёв */
body.lv-skin-vision .player-panel {
    padding: 0 clamp(0.7em, 1.6vw, 1.8em) clamp(0.7em, 1.6vw, 1.8em);
}

body.lv-skin-vision .player-panel__body {
    border: 1px solid var(--lv-border);
    border-radius: var(--lv-radius);
    background: linear-gradient(180deg, rgba(24, 32, 45, 0.92) 0%, rgba(13, 17, 23, 0.94) 100%);
    box-shadow: var(--lv-shadow);
}

body.lv-skin-vision .player-panel .button {
    border-radius: 50%;
}

body.lv-skin-vision .player-panel__playpause {
    box-shadow: 0 0 0 1px var(--lv-border);
}

body.lv-skin-vision .player-panel__timeline {
    height: 0.42em;
}

body.lv-skin-vision .player-info__title {
    font-weight: 600;
    letter-spacing: 0.01em;
}
`;
  var vision_default = {
    id: "vision",
    title: {
      ru: "Vision",
      en: "Vision"
    },
    preview: "Базовый тёмный скин: мягкие скругления, синий акцент, лёгкая тень.",
    css: css2,
    bodyClass: "lv-skin-vision",
    accent: "#3b82f6"
  };

  // src/skins/neon.js
  var css3 = `
/* ============================================================
   Скин Neon — киберпанк / терминал
   ============================================================ */

body.lv-skin-neon {
    --lv-accent: #00ffc3;
    --lv-accent-2: #ff2d95;
    --lv-on-accent: #00150f;
    --lv-bg: #04070a;
    --lv-fg: #d9fff4;
    --lv-muted: rgba(217, 255, 244, 0.62);
    --lv-border: rgba(0, 255, 195, 0.32);
    --lv-panel: rgba(4, 10, 12, 0.86);
    --lv-radius: 4px;
    --lv-radius-sm: 3px;
    --lv-blur: 10px;
    --lv-shadow: 0 0 1.4em rgba(0, 255, 195, 0.18);
}

/* панель-полоса во всю ширину, тонкие линии вместо скруглений */
body.lv-skin-neon .player-panel__body {
    border-top: 1px solid var(--lv-border);
    border-bottom: 1px solid var(--lv-border);
    background: linear-gradient(180deg, rgba(0, 32, 27, 0.72) 0%, rgba(4, 8, 12, 0.92) 100%);
    box-shadow: inset 0 0 2.5em rgba(0, 255, 195, 0.12), 0 0 1.2em rgba(0, 255, 195, 0.15);
}

body.lv-skin-neon .player-panel .button {
    background: rgba(0, 255, 195, 0.06);
    border: 1px solid rgba(0, 255, 195, 0.45);
    border-radius: 3px;
    color: #b8fff0;
}

body.lv-skin-neon .player-panel .button.focus {
    background: var(--lv-accent);
    border-color: var(--lv-accent);
    color: var(--lv-on-accent);
    outline: 2px solid var(--lv-accent);
    outline-offset: 2px;
    box-shadow: 0 0 0.9em rgba(0, 255, 195, 0.8);
}

body.lv-skin-neon .player-panel__box-buttons {
    background: transparent;
    border: 1px solid rgba(0, 255, 195, 0.28);
    border-radius: 3px;
}

body.lv-skin-neon .player-panel__playpause {
    background: rgba(0, 255, 195, 0.08);
    border: 1px solid rgba(0, 255, 195, 0.5);
    border-radius: 3px;
    color: #b8fff0;
}

/* терминальное моноширинное время */
body.lv-skin-neon .player-panel__timenow,
body.lv-skin-neon .player-panel__timeend {
    font-family: var(--lv-font-mono);
    letter-spacing: 0.12em;
    color: #7dffdc;
    text-shadow: 0 0 0.6em rgba(0, 255, 195, 0.75);
}

body.lv-skin-neon .player-panel__timeline {
    height: 0.3em;
    border: 1px solid rgba(0, 255, 195, 0.45);
    border-radius: 2px;
    background-color: rgba(0, 255, 195, 0.08);
}

body.lv-skin-neon .player-panel__position {
    background: linear-gradient(90deg, #00ffc3 0%, #ff2d95 100%);
    box-shadow: 0 0 0.8em rgba(0, 255, 195, 0.7);
}

body.lv-skin-neon .player-video__overlay {
    background: linear-gradient(180deg, rgba(0, 60, 50, 0.22) 0%, rgba(0, 0, 0, 0.24) 55%, rgba(22, 0, 26, 0.9) 100%);
}

body.lv-skin-neon .player-info__title {
    text-shadow: 0 0 0.8em rgba(0, 255, 195, 0.45);
}
`;
  var neon_default = {
    id: "neon",
    title: {
      ru: "Неон",
      en: "Neon"
    },
    preview: "Киберпанк: терминальный HUD, тонкие линии, свечение зелёно-розового.",
    css: css3,
    bodyClass: "lv-skin-neon",
    accent: "#00ffc3"
  };

  // src/skins/minimal.js
  var css4 = `
/* ============================================================
   Скин Minimal — без рамок, максимум воздуха
   ============================================================ */

body.lv-skin-minimal {
    --lv-accent: #5b8def;
    --lv-accent-2: #5b8def;
    --lv-on-accent: #ffffff;
    --lv-bg: #000000;
    --lv-fg: #f2f4f7;
    --lv-muted: rgba(242, 244, 247, 0.55);
    --lv-border: transparent;
    --lv-panel: transparent;
    --lv-radius: 2px;
    --lv-radius-sm: 2px;
    --lv-blur: 0px;
    --lv-shadow: none;
}

/* никакого фона у панели — только воздух */
body.lv-skin-minimal .player-panel__body {
    background: none;
    border-top: none;
    padding: clamp(1.5em, 2.6vw, 2.8em) clamp(1.5em, 4.5vw, 5em) clamp(1.5em, 2.6vw, 2.8em);
    -webkit-backdrop-filter: none;
    backdrop-filter: none;
}

body.lv-skin-minimal .player-panel .button {
    background: none;
    border: none;
    border-radius: 50%;
    color: var(--lv-muted);
    opacity: 0.72;
    transition: opacity var(--lv-speed), color var(--lv-speed);
}

body.lv-skin-minimal .player-panel .button:hover {
    background: none;
    color: var(--lv-fg);
    opacity: 1;
}

body.lv-skin-minimal .player-panel .button.focus {
    background: none;
    border: none;
    color: var(--lv-accent);
    opacity: 1;
    outline: 2px solid var(--lv-accent);
    outline-offset: 4px;
}

body.lv-skin-minimal .player-panel__box-buttons {
    background: none;
    border: none;
}

body.lv-skin-minimal .player-panel__playpause {
    background: none;
    border: none;
    color: var(--lv-fg);
}

/* волосяной таймлайн */
body.lv-skin-minimal .player-panel__timeline {
    height: 2px;
    border-radius: 0;
    background-color: rgba(255, 255, 255, 0.16);
}

body.lv-skin-minimal .player-panel__peding {
    background-color: rgba(255, 255, 255, 0.2);
}

body.lv-skin-minimal .player-panel__position {
    background: var(--lv-accent);
    border-radius: 0;
}

body.lv-skin-minimal .player-panel__timenow,
body.lv-skin-minimal .player-panel__timeend {
    font-weight: 300;
    letter-spacing: 0.14em;
    color: var(--lv-muted);
}

body.lv-skin-minimal .player-info__title {
    font-weight: 300;
    letter-spacing: 0.02em;
}

body.lv-skin-minimal .player-info__body {
    padding: clamp(1.6em, 3vw, 3em) clamp(1.5em, 4.5vw, 5em);
}
`;
  var minimal_default = {
    id: "minimal",
    title: {
      ru: "Минимализм",
      en: "Minimal"
    },
    preview: "Без рамок и заливок: тонкие шрифты, волосяной таймлайн, много свободного места.",
    css: css4,
    bodyClass: "lv-skin-minimal",
    accent: "#5b8def"
  };

  // src/skins/cinema.js
  var css5 = `
/* ============================================================
   Скин Cinema — кинематографичные пропорции
   ============================================================ */

body.lv-skin-cinema {
    --lv-accent: #e0b25c;
    --lv-accent-2: #f0d29a;
    --lv-on-accent: #1a1408;
    --lv-bg: #000000;
    --lv-fg: #f5f2ec;
    --lv-muted: rgba(245, 242, 236, 0.58);
    --lv-border: rgba(224, 178, 92, 0.24);
    --lv-panel: rgba(0, 0, 0, 0.58);
    --lv-radius: 2px;
    --lv-radius-sm: 2px;
    --lv-blur: 18px;
    --lv-shadow: 0 -10px 40px rgba(0, 0, 0, 0.7);
}

/* узкая полоса внизу экрана */
body.lv-skin-cinema .player-panel__body {
    padding: clamp(0.5em, 1vw, 0.9em) clamp(2em, 6vw, 7em) clamp(0.6em, 1.2vw, 1em);
    border-top: 1px solid rgba(224, 178, 92, 0.28);
    background: linear-gradient(180deg, rgba(0, 0, 0, 0.32) 0%, rgba(0, 0, 0, 0.72) 100%);
    -webkit-backdrop-filter: blur(var(--lv-blur));
    backdrop-filter: blur(var(--lv-blur));
    box-shadow: var(--lv-shadow);
}

/* крупные иконки */
body.lv-skin-cinema .player-panel .button {
    width: 4em;
    height: 4em;
    padding: 1.2em;
    background: none;
    border: none;
    border-radius: 50%;
    color: var(--lv-fg);
}

body.lv-skin-cinema .player-panel .button svg {
    width: 1.7em !important;
    height: 1.7em !important;
}

body.lv-skin-cinema .player-panel .button.focus {
    background: none;
    color: var(--lv-accent);
    outline: 2px solid var(--lv-accent);
    outline-offset: 3px;
}

body.lv-skin-cinema .player-panel__box-buttons {
    background: none;
    border: none;
}

body.lv-skin-cinema .player-panel__playpause {
    background: none;
    border: none;
    color: var(--lv-fg);
}

/* «кадрирование» таймера */
body.lv-skin-cinema .player-panel__timenow,
body.lv-skin-cinema .player-panel__timeend {
    text-transform: uppercase;
    letter-spacing: 0.24em;
    font-size: 0.95em;
    color: var(--lv-muted);
}

body.lv-skin-cinema .player-panel__timeline {
    height: 0.22em;
    border-radius: 0;
    background-color: rgba(245, 242, 236, 0.16);
}

body.lv-skin-cinema .player-panel__peding {
    background-color: rgba(245, 242, 236, 0.22);
}

body.lv-skin-cinema .player-panel__position {
    background: var(--lv-accent);
    border-radius: 0;
}

body.lv-skin-cinema .player-panel__line-two {
    margin-top: 0.6em;
}

body.lv-skin-cinema .player-info__body {
    padding: clamp(1.4em, 3vw, 3em) clamp(2em, 7vw, 8em);
}

body.lv-skin-cinema .player-info__title {
    font-weight: 400;
    letter-spacing: 0.06em;
}
`;
  var cinema_default = {
    id: "cinema",
    title: {
      ru: "Кино",
      en: "Cinema"
    },
    preview: "Кинематограф: чёрный фон, узкая полоса панели, крупные иконки, золотой акцент.",
    css: css5,
    bodyClass: "lv-skin-cinema",
    accent: "#e0b25c"
  };

  // src/skins/retro.js
  var css6 = `
/* ============================================================
   Скин Retro — CRT / аналог
   ============================================================ */

body.lv-skin-retro {
    --lv-accent: #33ff99;
    --lv-accent-2: #33ff99;
    --lv-on-accent: #001a0d;
    --lv-bg: #07130c;
    --lv-fg: #d6ffe8;
    --lv-muted: rgba(214, 255, 232, 0.6);
    --lv-border: rgba(51, 255, 153, 0.35);
    --lv-panel: rgba(4, 16, 10, 0.88);
    --lv-radius: 3px;
    --lv-radius-sm: 2px;
    --lv-blur: 6px;
    --lv-shadow: 0 0 1.6em rgba(51, 255, 153, 0.16);
}

/* полосы развёртки поверх самого видео (панель управления не затрагивается) */
body.lv-skin-retro .player-video__display::after {
    content: '';
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    pointer-events: none;
    background-image: repeating-linear-gradient(0deg,
        rgba(0, 0, 0, 0.34) 0px,
        rgba(0, 0, 0, 0.34) 1px,
        rgba(0, 0, 0, 0) 1px,
        rgba(0, 0, 0, 0) 3px);
    opacity: 0.5;
}

body.lv-skin-retro .player-panel__body {
    border-top: 1px solid var(--lv-border);
    background: linear-gradient(180deg, rgba(6, 22, 14, 0.7) 0%, rgba(3, 12, 8, 0.92) 100%);
    box-shadow: inset 0 0 2em rgba(51, 255, 153, 0.1);
}

body.lv-skin-retro .player-panel .button {
    background: rgba(51, 255, 153, 0.06);
    border: 1px solid rgba(51, 255, 153, 0.4);
    border-radius: 2px;
    color: #b6ffd4;
}

body.lv-skin-retro .player-panel .button.focus {
    background: var(--lv-accent);
    border-color: var(--lv-accent);
    color: var(--lv-on-accent);
    outline: 2px solid var(--lv-accent);
    outline-offset: 2px;
    box-shadow: 0 0 0.9em rgba(51, 255, 153, 0.8);
}

body.lv-skin-retro .player-panel__box-buttons {
    background: transparent;
    border: 1px solid rgba(51, 255, 153, 0.28);
    border-radius: 2px;
}

body.lv-skin-retro .player-panel__playpause {
    background: rgba(51, 255, 153, 0.08);
    border: 1px solid rgba(51, 255, 153, 0.45);
    border-radius: 2px;
    color: #b6ffd4;
}

/* «фосфорное» моноширинное время */
body.lv-skin-retro .player-panel__timenow,
body.lv-skin-retro .player-panel__timeend {
    font-family: var(--lv-font-mono);
    letter-spacing: 0.1em;
    color: #9dffcd;
    text-shadow: 0 0 0.5em rgba(51, 255, 153, 0.85);
}

body.lv-skin-retro .player-panel__timeline {
    height: 0.5em;
    border: 1px solid rgba(51, 255, 153, 0.45);
    border-radius: 2px;
    background-color: rgba(51, 255, 153, 0.08);
}

body.lv-skin-retro .player-panel__peding {
    background-color: rgba(51, 255, 153, 0.2);
}

body.lv-skin-retro .player-panel__position {
    background: var(--lv-accent);
    box-shadow: 0 0 0.7em rgba(51, 255, 153, 0.8);
}

body.lv-skin-retro .player-video__overlay {
    background: linear-gradient(180deg, rgba(0, 20, 10, 0.3) 0%, rgba(0, 0, 0, 0.3) 55%, rgba(0, 12, 6, 0.88) 100%);
}

body.lv-skin-retro .player-info__title {
    text-shadow: 0 0 0.7em rgba(51, 255, 153, 0.45);
}
`;
  var retro_default = {
    id: "retro",
    title: {
      ru: "Ретро",
      en: "Retro"
    },
    preview: "CRT-эстетика: полосы развёртки, зелёное свечение, моноширинное время.",
    css: css6,
    bodyClass: "lv-skin-retro",
    accent: "#33ff99"
  };

  // src/skins/anime.js
  var css7 = `
/* ============================================================
   Скин Anime — яркий, градиентный
   ============================================================ */

body.lv-skin-anime {
    --lv-accent: #ff5f9e;
    --lv-accent-2: #7c5cff;
    --lv-on-accent: #2a0a1a;
    --lv-bg: #120a16;
    --lv-fg: #fdf2f8;
    --lv-muted: rgba(253, 242, 248, 0.66);
    --lv-border: rgba(255, 95, 158, 0.34);
    --lv-panel: rgba(22, 12, 26, 0.84);
    --lv-radius: 22px;
    --lv-radius-sm: 14px;
    --lv-blur: 16px;
    --lv-shadow: 0 16px 40px rgba(124, 92, 255, 0.28);
}

body.lv-skin-anime .player-panel {
    padding: 0 clamp(0.6em, 1.4vw, 1.6em) clamp(0.8em, 1.8vw, 1.8em);
}

/* рамка-градиент через двойной фон */
body.lv-skin-anime .player-panel__body {
    border: 1px solid transparent;
    border-radius: var(--lv-radius);
    background:
        linear-gradient(180deg, rgba(38, 18, 44, 0.92) 0%, rgba(20, 10, 24, 0.94) 100%) padding-box,
        linear-gradient(135deg, var(--lv-accent) 0%, var(--lv-accent-2) 100%) border-box;
    box-shadow: var(--lv-shadow), 0 0 2.4em rgba(255, 95, 158, 0.18);
}

body.lv-skin-anime .player-panel .button {
    border: none;
    border-radius: 50%;
    background: linear-gradient(135deg, var(--lv-accent) 0%, var(--lv-accent-2) 100%);
    color: #ffffff;
    box-shadow: 0 6px 18px rgba(124, 92, 255, 0.35);
    transition: transform var(--lv-speed), box-shadow var(--lv-speed), filter var(--lv-speed);
}

body.lv-skin-anime .player-panel .button:hover {
    background: linear-gradient(135deg, var(--lv-accent) 0%, var(--lv-accent-2) 100%);
    filter: brightness(1.12);
}

body.lv-skin-anime .player-panel .button.focus {
    background: linear-gradient(135deg, #ffffff 0%, #ffe3ef 100%);
    color: var(--lv-on-accent);
    outline: 3px solid var(--lv-accent);
    outline-offset: 2px;
    transform: scale(1.08);
    box-shadow: 0 0 1.8em rgba(255, 95, 158, 0.8);
}

body.lv-skin-anime .player-panel__box-buttons {
    background: rgba(255, 255, 255, 0.1);
    border: 1px solid rgba(255, 255, 255, 0.18);
    border-radius: var(--lv-radius);
}

body.lv-skin-anime .player-panel__playpause {
    width: 4.4em;
    height: 4.4em;
    padding: 1.2em;
    border: none;
    background: linear-gradient(135deg, var(--lv-accent) 0%, var(--lv-accent-2) 100%);
    color: #ffffff;
    box-shadow: 0 8px 26px rgba(124, 92, 255, 0.45);
}

body.lv-skin-anime .player-panel__timeline {
    height: 0.55em;
    border-radius: 2em;
    background-color: rgba(255, 255, 255, 0.14);
}

body.lv-skin-anime .player-panel__position {
    background: linear-gradient(90deg, var(--lv-accent) 0%, var(--lv-accent-2) 100%);
}

body.lv-skin-anime .player-info__title {
    font-weight: 700;
    text-shadow: 0 0 1.2em rgba(255, 95, 158, 0.45);
}
`;
  var anime_default = {
    id: "anime",
    title: {
      ru: "Аниме",
      en: "Anime"
    },
    preview: "Яркий градиент: крупные скругления, розово-фиолетовые кнопки и подсветки.",
    css: css7,
    bodyClass: "lv-skin-anime",
    accent: "#ff5f9e"
  };

  // src/skins/registry.js
  var STYLE_ID = "lampa-vision-skin";
  var skins = {};
  var currentId = "";
  var appliedClass = "";
  function skinBodyClass(skin) {
    return skin.bodyClass || "lv-skin-" + skin.id;
  }
  function ensureStyle() {
    let el2 = document.getElementById(STYLE_ID);
    if (!el2) {
      el2 = document.createElement("style");
      el2.id = STYLE_ID;
      el2.type = "text/css";
      const parent2 = document.head || document.getElementsByTagName("head")[0];
      parent2.appendChild(el2);
    }
    return el2;
  }
  function setAccent(accent) {
    if (!accent) return;
    if (document.documentElement) {
      document.documentElement.style.setProperty("--lv-accent", accent);
    }
    if (document.body) {
      document.body.style.setProperty("--lv-accent", accent);
    }
  }
  var registry = {
    register(id, skin) {
      if (!id || !skin) return;
      skins[id] = skin;
    },
    get(id) {
      if (!Object.prototype.hasOwnProperty.call(skins, id)) return null;
      return skins[id];
    },
    list() {
      return Object.keys(skins).map((id) => {
        const skin = skins[id];
        return {
          id,
          title: skin.title || { ru: id, en: id },
          preview: skin.preview || ""
        };
      });
    },
    apply(id) {
      const skin = skins[id];
      if (!skin) return;
      if (typeof document === "undefined") return;
      const el2 = ensureStyle();
      el2.textContent = (base_default.css || "") + "\n" + (skin.css || "");
      if (document.body) {
        if (appliedClass) document.body.classList.remove(appliedClass);
        const cls = skinBodyClass(skin);
        document.body.classList.add(cls);
        appliedClass = cls;
      }
      setAccent(skin.accent);
      currentId = id;
    },
    current() {
      return currentId;
    }
  };
  registry.register("vision", vision_default);
  registry.register("neon", neon_default);
  registry.register("minimal", minimal_default);
  registry.register("cinema", cinema_default);
  registry.register("retro", retro_default);
  registry.register("anime", anime_default);
  var registry_default = registry;

  // src/audio/normalizer.js
  var TARGET_RMS = 0.18;
  var SILENCE_RMS = 5e-3;
  var MAX_GAIN = 4;
  var MIN_GAIN = 0.85;
  var LOW_BAND = 0.85;
  var HIGH_BAND = 1.2;
  var LEVEL_SMOOTH = 0.15;
  var GAIN_SMOOTH = 0.08;
  var UPDATE_MS = 50;
  var DEFAULT_AMOUNT = 0.5;
  var enabled = true;
  var amount = DEFAULT_AMOUNT;
  var chain = null;
  var level = 0;
  var gainValue = 1;
  var appliedGain = 1;
  var buffer = null;
  var lastUpdate = 0;
  var rafId = null;
  var timerId = null;
  function now() {
    try {
      if (typeof window !== "undefined" && window.performance && window.performance.now) return window.performance.now();
    } catch (e) {
    }
    return Date.now();
  }
  function stateFor(el2) {
    var st = el2.__lampaVisionAudio;
    if (!st) {
      st = { context: null, source: null, eq: null, norm: null, el: null };
      try {
        el2.__lampaVisionAudio = st;
      } catch (e) {
      }
    }
    st.el = el2;
    return st;
  }
  function getContext(el2) {
    var st = stateFor(el2);
    if (st.context) return st.context;
    var Ctor = null;
    try {
      Ctor = typeof window !== "undefined" ? window.AudioContext || window.webkitAudioContext : null;
    } catch (e) {
    }
    if (!Ctor) return null;
    try {
      st.context = new Ctor();
    } catch (e) {
      st.context = null;
    }
    return st.context;
  }
  function rebuild(st) {
    if (!st || !st.context || !st.source) return;
    var src = st.source;
    try {
      src.disconnect();
    } catch (e) {
    }
    if (st.eq && st.eq.nodes) {
      for (var i = 0; i < st.eq.nodes.length; i++) {
        try {
          st.eq.nodes[i].disconnect();
        } catch (e) {
        }
      }
    }
    var head = src;
    var eqOn = st.eq && st.eq.active && st.eq.nodes && st.eq.nodes.length;
    if (eqOn) {
      for (var j = 0; j < st.eq.nodes.length; j++) {
        try {
          head.connect(st.eq.nodes[j]);
        } catch (e) {
        }
        head = st.eq.nodes[j];
      }
    }
    if (st.norm && st.norm.input) {
      try {
        head.connect(st.norm.input);
      } catch (e) {
      }
    } else {
      try {
        head.connect(st.context.destination);
      } catch (e) {
      }
    }
    var destination = null;
    if (st.norm && st.norm.input) destination = st.norm.input;
    else if (eqOn) destination = st.eq.nodes[0];
    else destination = src;
    if (st.el) {
      try {
        st.el.__lampaVisionDestination = destination;
      } catch (e) {
      }
    }
  }
  function buildChain(ctx) {
    var analyser = null;
    try {
      analyser = ctx.createAnalyser();
    } catch (e) {
      return null;
    }
    if (!analyser) return null;
    try {
      analyser.fftSize = 2048;
    } catch (e) {
      try {
        analyser.fftSize = 1024;
      } catch (e2) {
      }
    }
    try {
      analyser.smoothingTimeConstant = 0;
    } catch (e) {
    }
    var head = analyser;
    var compressor = null;
    try {
      compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -3;
      compressor.knee.value = 3;
      compressor.ratio.value = 20;
      compressor.attack.value = 3e-3;
      compressor.release.value = 0.25;
      head.connect(compressor);
      head = compressor;
    } catch (e) {
      compressor = null;
    }
    var trim2 = null;
    try {
      trim2 = ctx.createGain();
      trim2.gain.value = 0.871;
      head.connect(trim2);
      head = trim2;
    } catch (e) {
      trim2 = null;
    }
    var gain = null;
    try {
      gain = ctx.createGain();
      gain.gain.value = 1;
      head.connect(gain);
    } catch (e) {
      return null;
    }
    try {
      gain.connect(ctx.destination);
    } catch (e) {
    }
    return { context: ctx, input: analyser, compressor, trim: trim2, gain };
  }
  function measure(analyser) {
    if (!analyser) return 0;
    var size = analyser.fftSize || 2048;
    if (!buffer || buffer.length !== size) {
      try {
        buffer = new Float32Array(size);
      } catch (e) {
        return 0;
      }
    }
    try {
      analyser.getFloatTimeDomainData(buffer);
    } catch (e) {
      return 0;
    }
    var sum = 0;
    for (var i = 0; i < buffer.length; i++) {
      var v = buffer[i];
      sum += v * v;
    }
    return Math.sqrt(sum / buffer.length);
  }
  function applyGain(value) {
    if (!chain || !chain.gain || !chain.gain.gain) return;
    if (Math.abs(value - appliedGain) < 2e-3) return;
    appliedGain = value;
    var param = chain.gain.gain;
    try {
      if (typeof param.setTargetAtTime === "function") {
        param.setTargetAtTime(value, chain.context.currentTime, 0.03);
      } else {
        param.value = value;
      }
    } catch (e) {
      try {
        param.value = value;
      } catch (e2) {
      }
    }
  }
  function update2() {
    if (!chain) return;
    var rms = measure(chain.analyser);
    level = level + (rms - level) * LEVEL_SMOOTH;
    if (level < 0) level = 0;
    if (level > 1) level = 1;
    if (!enabled || amount <= 0 || rms < SILENCE_RMS) {
      applyGain(1);
      return;
    }
    var ideal = 1;
    if (rms < TARGET_RMS * LOW_BAND) {
      ideal = TARGET_RMS / rms;
      if (ideal > MAX_GAIN) ideal = MAX_GAIN;
    } else if (rms > TARGET_RMS * HIGH_BAND) {
      ideal = TARGET_RMS / rms;
      if (ideal < MIN_GAIN) ideal = MIN_GAIN;
    }
    var target = 1 + (ideal - 1) * amount;
    gainValue = gainValue + (target - gainValue) * GAIN_SMOOTH;
    applyGain(gainValue);
  }
  function tick() {
    if (rafId !== null) rafId = null;
    if (!chain) return;
    var stamp = now();
    if (stamp - lastUpdate >= UPDATE_MS) {
      lastUpdate = stamp;
      update2();
    }
    schedule();
  }
  function schedule() {
    if (!chain) return;
    if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
      if (rafId === null) rafId = window.requestAnimationFrame(tick);
    } else {
      if (timerId === null) timerId = setInterval(tick, UPDATE_MS);
    }
  }
  function stopLoop() {
    if (rafId !== null) {
      try {
        if (typeof window !== "undefined" && typeof window.cancelAnimationFrame === "function") window.cancelAnimationFrame(rafId);
      } catch (e) {
      }
      rafId = null;
    }
    if (timerId !== null) {
      clearInterval(timerId);
      timerId = null;
    }
  }
  function startLoop() {
    stopLoop();
    lastUpdate = 0;
    schedule();
  }
  function resume(ctx) {
    if (!ctx || typeof ctx.resume !== "function") return;
    try {
      var result = ctx.resume();
      if (result && typeof result.catch === "function") {
        result.catch(function() {
        });
      }
    } catch (e) {
    }
  }
  function init6() {
    enabled = true;
    amount = DEFAULT_AMOUNT;
    level = 0;
    gainValue = 1;
    appliedGain = 1;
  }
  function attach2(videoEl5) {
    if (!videoEl5) return;
    var st = stateFor(videoEl5);
    if (chain && chain.el === videoEl5) {
      rebuild(chain.state);
      startLoop();
      return;
    }
    var ctx = getContext(videoEl5);
    if (!ctx) return;
    var source = videoEl5.__lampaVisionSource;
    if (!source) {
      try {
        source = ctx.createMediaElementSource(videoEl5);
      } catch (e) {
        return;
      }
      try {
        videoEl5.__lampaVisionSource = source;
      } catch (e) {
      }
    }
    st.source = source;
    if (!st.norm || st.norm.context !== ctx) {
      st.norm = buildChain(ctx);
    }
    if (!st.norm) return;
    chain = {
      el: videoEl5,
      state: st,
      context: ctx,
      source,
      analyser: st.norm.input,
      compressor: st.norm.compressor,
      trim: st.norm.trim,
      gain: st.norm.gain
    };
    gainValue = 1;
    appliedGain = 1;
    try {
      chain.gain.gain.value = 1;
    } catch (e) {
    }
    rebuild(st);
    startLoop();
    resume(ctx);
  }
  function detach2() {
    stopLoop();
    enabled = false;
    gainValue = 1;
    appliedGain = 0;
    if (chain && chain.gain) {
      try {
        chain.gain.gain.value = 1;
      } catch (e) {
      }
    }
    chain = null;
    level = 0;
  }
  function destroy4() {
    stopLoop();
    var st = chain ? chain.state : null;
    if (st && st.norm) {
      var norm = st.norm;
      try {
        norm.input.disconnect();
      } catch (e) {
      }
      if (norm.compressor) {
        try {
          norm.compressor.disconnect();
        } catch (e) {
        }
      }
      if (norm.trim) {
        try {
          norm.trim.disconnect();
        } catch (e) {
        }
      }
      if (norm.gain) {
        try {
          norm.gain.gain.value = 1;
        } catch (e) {
        }
        try {
          norm.gain.disconnect();
        } catch (e) {
        }
      }
      st.norm = null;
    }
    chain = null;
    enabled = false;
    level = 0;
    gainValue = 1;
    appliedGain = 1;
    if (st) rebuild(st);
  }
  function setEnabled(on) {
    enabled = !!on;
    if (!enabled) {
      gainValue = 1;
      applyGain(1);
    }
  }
  function setAmount(value) {
    var num = parseFloat(value);
    if (isNaN(num)) num = 0;
    if (num < 0) num = 0;
    if (num > 1) num = 1;
    amount = num;
    if (!amount) applyGain(1);
  }
  function isActive() {
    return !!chain && enabled && amount > 0;
  }
  function getLevel() {
    return level;
  }
  var normalizer_default = {
    init: init6,
    attach: attach2,
    detach: detach2,
    destroy: destroy4,
    setEnabled,
    setAmount,
    isActive,
    getLevel
  };

  // src/audio/equalizer.js
  var FREQS = [60, 170, 310, 600, 1e3, 3e3, 6e3, 12e3, 14e3, 16e3];
  var QS = [1, 1, 1.1, 1.1, 1.1, 1.2, 1.2, 1.3, 1.4, 1.4];
  var MIN_GAIN2 = -12;
  var MAX_GAIN2 = 12;
  var bands = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  var current2 = null;
  var el = null;
  function stateFor2(video) {
    var st = video.__lampaVisionAudio;
    if (!st) {
      st = { context: null, source: null, eq: null, norm: null, el: null };
      try {
        video.__lampaVisionAudio = st;
      } catch (e) {
      }
    }
    st.el = video;
    return st;
  }
  function getContext2(video) {
    var st = stateFor2(video);
    if (st.context) return st.context;
    var Ctor = null;
    try {
      Ctor = typeof window !== "undefined" ? window.AudioContext || window.webkitAudioContext : null;
    } catch (e) {
    }
    if (!Ctor) return null;
    try {
      st.context = new Ctor();
    } catch (e) {
      st.context = null;
    }
    return st.context;
  }
  function rebuild2(st) {
    if (!st || !st.context || !st.source) return;
    var src = st.source;
    try {
      src.disconnect();
    } catch (e) {
    }
    if (st.eq && st.eq.nodes) {
      for (var i = 0; i < st.eq.nodes.length; i++) {
        try {
          st.eq.nodes[i].disconnect();
        } catch (e) {
        }
      }
    }
    var head = src;
    var eqOn = st.eq && st.eq.active && st.eq.nodes && st.eq.nodes.length;
    if (eqOn) {
      for (var j = 0; j < st.eq.nodes.length; j++) {
        try {
          head.connect(st.eq.nodes[j]);
        } catch (e) {
        }
        head = st.eq.nodes[j];
      }
    }
    if (st.norm && st.norm.input) {
      try {
        head.connect(st.norm.input);
      } catch (e) {
      }
    } else {
      try {
        head.connect(st.context.destination);
      } catch (e) {
      }
    }
    var destination = null;
    if (st.norm && st.norm.input) destination = st.norm.input;
    else if (eqOn) destination = st.eq.nodes[0];
    else destination = src;
    if (st.el) {
      try {
        st.el.__lampaVisionDestination = destination;
      } catch (e) {
      }
    }
  }
  function setPeaking(node) {
    try {
      node.type = "peaking";
    } catch (e) {
    }
    if (node.type !== "peaking") {
      if (typeof node.PEAKING === "number") {
        try {
          node.type = node.PEAKING;
        } catch (e) {
        }
      }
    }
    return node.type === "peaking";
  }
  function buildNodes(ctx) {
    var nodes = [];
    var slots = [];
    var nyquist = ctx.sampleRate / 2;
    for (var i = 0; i < FREQS.length; i++) {
      var freq = FREQS[i];
      slots.push(null);
      if (freq >= nyquist) continue;
      var node = null;
      try {
        node = ctx.createBiquadFilter();
        if (!setPeaking(node)) {
          node = null;
        } else {
          node.frequency.value = freq;
          node.Q.value = QS[i];
          node.gain.value = bands[i];
        }
      } catch (e) {
        node = null;
      }
      if (!node) continue;
      nodes.push(node);
      slots[i] = node;
    }
    return { nodes, slots };
  }
  function applyBandGain(node, value) {
    if (!node || !node.gain) return;
    try {
      if (typeof node.gain.setTargetAtTime === "function" && current2 && current2.context) {
        node.gain.setTargetAtTime(value, current2.context.currentTime, 0.02);
      } else {
        node.gain.value = value;
      }
    } catch (e) {
      try {
        node.gain.value = value;
      } catch (e2) {
      }
    }
  }
  function init7() {
    for (var i = 0; i < bands.length; i++) {
      bands[i] = 0;
    }
    applyAll();
  }
  function applyAll() {
    if (!current2 || !current2.eq || !current2.eq.slots) return;
    for (var i = 0; i < bands.length; i++) {
      var node = current2.eq.slots[i];
      if (node) applyBandGain(node, bands[i]);
    }
  }
  function attach3(videoEl5) {
    if (!videoEl5) return;
    var st = stateFor2(videoEl5);
    var ctx = getContext2(videoEl5);
    if (!ctx) return;
    var source = videoEl5.__lampaVisionSource;
    if (!source) {
      try {
        source = ctx.createMediaElementSource(videoEl5);
      } catch (e) {
        return;
      }
      try {
        videoEl5.__lampaVisionSource = source;
      } catch (e) {
      }
    }
    st.source = source;
    if (!st.eq || st.eq.context !== ctx) {
      var built = buildNodes(ctx);
      st.eq = {
        context: ctx,
        nodes: built.nodes,
        slots: built.slots,
        tail: built.nodes.length ? built.nodes[built.nodes.length - 1] : null,
        active: true
      };
    }
    st.eq.active = true;
    current2 = st;
    el = videoEl5;
    rebuild2(st);
    applyAll();
  }
  function detach3() {
    if (current2 && current2.eq) {
      current2.eq.active = false;
      rebuild2(current2);
    }
  }
  function setBand(index, gainDb) {
    var i = parseInt(index, 10);
    if (isNaN(i)) return;
    if (i < 0) i = 0;
    if (i > FREQS.length - 1) i = FREQS.length - 1;
    var gain = parseFloat(gainDb);
    if (isNaN(gain)) gain = 0;
    if (gain < MIN_GAIN2) gain = MIN_GAIN2;
    if (gain > MAX_GAIN2) gain = MAX_GAIN2;
    bands[i] = gain;
    var node = null;
    if (current2 && current2.eq && current2.eq.slots) node = current2.eq.slots[i];
    if (node) applyBandGain(node, gain);
  }
  function getBands() {
    return bands.slice();
  }
  function reset3() {
    for (var i = 0; i < bands.length; i++) {
      bands[i] = 0;
    }
    applyAll();
  }
  var equalizer_default = {
    init: init7,
    attach: attach3,
    detach: detach3,
    setBand,
    getBands,
    reset: reset3,
    FREQS
  };

  // src/video/color.js
  var KEY_BRIGHTNESS = "lampa_vision_brightness";
  var KEY_CONTRAST = "lampa_vision_contrast";
  var KEY_SATURATION = "lampa_vision_saturation";
  var DEFAULTS2 = { brightness: 1, contrast: 1, saturation: 1 };
  var LIMITS = {
    brightness: { min: 0.5, max: 1.5 },
    contrast: { min: 0.5, max: 1.5 },
    saturation: { min: 0, max: 2 }
  };
  var state = { brightness: 1, contrast: 1, saturation: 1 };
  var loaded = false;
  var videoEl4 = null;
  function storage() {
    try {
      if (typeof window === "undefined") return null;
      var L = window.Lampa;
      if (!L || !L.Storage || typeof L.Storage.get !== "function") return null;
      return L.Storage;
    } catch (e) {
      return null;
    }
  }
  function clamp(value, limits) {
    var num = parseFloat(value);
    if (isNaN(num)) return limits.min;
    if (num < limits.min) return limits.min;
    if (num > limits.max) return limits.max;
    return num;
  }
  function readValue(key, fallback) {
    var S = storage();
    if (!S) return fallback;
    var raw = null;
    try {
      raw = S.get(key, String(fallback));
    } catch (e) {
      return fallback;
    }
    var num = parseFloat(raw);
    if (isNaN(num)) return fallback;
    return num;
  }
  function writeValue(key, value) {
    var S = storage();
    if (!S) return;
    try {
      S.set(key, String(value));
    } catch (e) {
    }
  }
  function load2() {
    state.brightness = clamp(readValue(KEY_BRIGHTNESS, DEFAULTS2.brightness), LIMITS.brightness);
    state.contrast = clamp(readValue(KEY_CONTRAST, DEFAULTS2.contrast), LIMITS.contrast);
    state.saturation = clamp(readValue(KEY_SATURATION, DEFAULTS2.saturation), LIMITS.saturation);
    loaded = true;
    return state;
  }
  function applyFilter() {
    if (!videoEl4) return;
    if (state.brightness === 1 && state.contrast === 1 && state.saturation === 1) {
      try {
        videoEl4.style.filter = "";
      } catch (e) {
      }
      try {
        videoEl4.style.webkitFilter = "";
      } catch (e) {
      }
      return;
    }
    var filter = "brightness(" + state.brightness + ") contrast(" + state.contrast + ") saturate(" + state.saturation + ")";
    try {
      videoEl4.style.filter = filter;
    } catch (e) {
    }
    try {
      videoEl4.style.webkitFilter = filter;
    } catch (e) {
    }
  }
  function apply(el2) {
    if (el2) videoEl4 = el2;
    if (!loaded) load2();
    applyFilter();
  }
  function setBrightness(value) {
    state.brightness = clamp(value, LIMITS.brightness);
    writeValue(KEY_BRIGHTNESS, state.brightness);
    applyFilter();
  }
  function setContrast(value) {
    state.contrast = clamp(value, LIMITS.contrast);
    writeValue(KEY_CONTRAST, state.contrast);
    applyFilter();
  }
  function setSaturation(value) {
    state.saturation = clamp(value, LIMITS.saturation);
    writeValue(KEY_SATURATION, state.saturation);
    applyFilter();
  }
  function reset4() {
    state.brightness = DEFAULTS2.brightness;
    state.contrast = DEFAULTS2.contrast;
    state.saturation = DEFAULTS2.saturation;
    writeValue(KEY_BRIGHTNESS, state.brightness);
    writeValue(KEY_CONTRAST, state.contrast);
    writeValue(KEY_SATURATION, state.saturation);
    applyFilter();
  }
  function getState() {
    if (!loaded) load2();
    return {
      brightness: state.brightness,
      contrast: state.contrast,
      saturation: state.saturation
    };
  }
  var color_default = {
    apply,
    setBrightness,
    setContrast,
    setSaturation,
    reset: reset4,
    getState
  };

  // src/ui/toast.js
  function show2(text, opts) {
    let L = window.Lampa;
    if (!L || !L.Noty) return;
    opts = opts || {};
    try {
      L.Noty.show(text, Object.assign({ time: 4e3 }, opts));
    } catch (e) {
      log_default.error("noty fail:", e.message);
    }
  }
  var toast_default = {
    show: show2
  };

  // src/ui/settings.js
  var COMPONENT = "lampa_vision";
  var registered = false;
  function icon() {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>';
  }
  function trigger(name, key, defaultValue, description) {
    return {
      component: COMPONENT,
      param: {
        name: settings_default.storageKey(name),
        type: "trigger",
        default: defaultValue
      },
      field: {
        name: i18n_default.t("lampa_vision_param_" + key),
        description: description || ""
      },
      onChange: (value) => {
        settings_default.set(name, value);
        apply2(name);
      }
    };
  }
  function select(name, key, values, defaultValue, description) {
    return {
      component: COMPONENT,
      param: {
        name: settings_default.storageKey(name),
        type: "select",
        values,
        default: defaultValue
      },
      field: {
        name: i18n_default.t("lampa_vision_param_" + key),
        description: description || ""
      },
      onChange: (value) => {
        settings_default.set(name, value);
        apply2(name);
      }
    };
  }
  function input(name, key, defaultValue, description) {
    return {
      component: COMPONENT,
      param: {
        name: settings_default.storageKey(name),
        type: "input",
        values: "",
        default: defaultValue || ""
      },
      field: {
        name: i18n_default.t("lampa_vision_param_" + key),
        description: description || ""
      },
      onChange: (value) => {
        settings_default.set(name, value);
        apply2(name);
      }
    };
  }
  function button(name, key, defaultValue) {
    return {
      component: COMPONENT,
      param: {
        name: settings_default.storageKey(name),
        type: "button",
        default: defaultValue
      },
      field: {
        name: i18n_default.t("lampa_vision_param_" + key)
      },
      onChange: () => {
        if (key == "test") testGateway();
        else if (key == "test_local") testLocalGateway();
        else if (key == "reset") resetSettings();
      }
    };
  }
  function apply2(name) {
    if (name == "skin") {
      registry_default.apply(settings_default.getStr("skin"));
      toast_default.show(i18n_default.t("lampa_vision_toast_skin", "").replace("{skin}", settings_default.getStr("skin")));
    }
    if (name == "gateway_url") {
      client_default.setBase(settings_default.getStr("gateway_url"));
      toast_default.show(i18n_default.t("lampa_vision_toast_gateway_saved"));
    }
    if (name == "debug") {
      log_default.setDebug(settings_default.getBool("debug"));
    }
  }
  function testGateway() {
    if (!client_default.isConfigured()) {
      toast_default.show(i18n_default.t("lampa_vision_toast_gateway_required"));
      return;
    }
    client_default.health().then((data) => {
      if (!data || !data.ok) {
        toast_default.show(i18n_default.t("lampa_vision_toast_gateway_fail", "").replace("{error}", data && data.error || "unknown"));
        return;
      }
      toast_default.show(i18n_default.t("lampa_vision_toast_gateway_ok", "").replace("{version}", data.version || "1.0"));
    }).catch((e) => {
      toast_default.show(i18n_default.t("lampa_vision_toast_gateway_fail", "").replace("{error}", e.message));
    });
  }
  function resetSettings() {
    settings_default.reset();
    client_default.setBase(settings_default.getStr("gateway_url"));
    registry_default.apply(settings_default.getStr("skin"));
    toast_default.show(i18n_default.t("lampa_vision_toast_skin", "").replace("{skin}", settings_default.getStr("skin")));
  }
  function testLocalGateway() {
    let url = client_default.localUrl();
    if (!url) {
      toast_default.show(i18n_default.t("lampa_vision_toast_local_fail", "").replace("{url}", "—"));
      return;
    }
    client_default.probeLocal().then((result) => {
      if (!result.ok) {
        toast_default.show(i18n_default.t("lampa_vision_toast_local_fail", "").replace("{url}", url));
        return;
      }
      toast_default.show(i18n_default.t("lampa_vision_toast_local_ok", "").replace("{url}", url));
    }).catch((e) => {
      toast_default.show(i18n_default.t("lampa_vision_toast_local_fail", "").replace("{url}", url));
    });
  }
  function modeValues() {
    return {
      auto: "lampa_vision_val_mode_auto",
      native: "lampa_vision_val_mode_native",
      transcode: "lampa_vision_val_mode_transcode"
    };
  }
  function profileValues() {
    let values = { auto: "lampa_vision_val_mode_auto" };
    profiles_default.list().forEach((item) => {
      values[item.id] = "lampa_vision_profile_" + item.id;
    });
    return values;
  }
  function skinValues() {
    let values = {};
    registry_default.list().forEach((item) => {
      values[item.id] = "lampa_vision_skin_" + item.id;
    });
    return values;
  }
  function register() {
    if (registered) return;
    let L = window.Lampa;
    if (!L || !L.SettingsApi) return;
    L.SettingsApi.addComponent({
      component: COMPONENT,
      name: i18n_default.t("lampa_vision_name"),
      icon: icon()
    });
    let params = [];
    params.push(trigger("enabled", "enabled", true));
    params.push(trigger("debug", "debug", false));
    params.push(select("mode", "mode", modeValues(), "auto"));
    params.push(select("device_profile", "profile", profileValues(), "auto"));
    params.push(input("gateway_url", "gateway_url", ""));
    params.push(input("gateway_local_url", "gateway_local_url", "http://127.0.0.1:8090"));
    params.push(trigger("gateway_auto_local", "gateway_auto_local", true));
    params.push(input("gateway_token", "gateway_token", ""));
    params.push(input("torrserver_gateway_host", "torr_host", ""));
    params.push(trigger("torrents_enabled", "torrents_enabled", true));
    params.push(trigger("seek_restart", "seek_restart", true));
    params.push(button("lampa_vision_test_gateway", "test", ""));
    params.push(button("lampa_vision_test_local", "test_local", ""));
    params.push(select("custom_video_codec", "video_codec", {
      h264: "H.264",
      hevc: "HEVC"
    }, "h264"));
    params.push(select("custom_max_height", "max_height", {
      "2160p": "2160p",
      "1080p": "1080p",
      "720p": "720p",
      "480p": "480p"
    }, "1080p"));
    params.push(select("custom_hdr_mode", "hdr_mode", {
      auto: "lampa_vision_val_hdr_auto",
      keep: "lampa_vision_val_hdr_keep",
      hdr10: "lampa_vision_val_hdr_hdr10",
      sdr: "lampa_vision_val_hdr_sdr"
    }, "auto"));
    params.push(trigger("hdr_pass_through", "hdr_pass", false));
    params.push(select("tone_map", "tone_map", {
      hable: "Hable",
      mobius: "Mobius",
      reinhard: "Reinhard",
      clip: "Clip",
      bt2390: "BT.2390"
    }, "hable"));
    params.push(select("custom_audio_codec", "audio_codec", {
      aac: "AAC",
      ac3: "AC3",
      eac3: "EAC3"
    }, "aac"));
    params.push(select("custom_audio_channels", "audio_channels", {
      stereo: "lampa_vision_val_stereo",
      "5.1": "lampa_vision_val_surround"
    }, "stereo"));
    params.push(trigger("normalize_audio", "normalize", false));
    params.push(input("normalize_lufs", "lufs", "-16"));
    params.push(input("normalize_true_peak", "true_peak", "-1.5"));
    params.push(trigger("browser_normalize", "browser_normalize", true));
    params.push(input("browser_normalize_amount", "normalize_amount", "0.5"));
    params.push(trigger("subs_enabled", "subs_enabled", true));
    params.push(select("subs_engine", "subs_engine", {
      lampa: "lampa_vision_val_subs_lampa",
      vision: "lampa_vision_val_subs_vision"
    }, "lampa"));
    params.push(input("subs_font_size", "subs_size", "100"));
    params.push(input("subs_color", "subs_color", "#ffffff"));
    params.push(input("subs_outline", "subs_outline", "#000000"));
    params.push(input("subs_background", "subs_background", "transparent"));
    params.push(select("subs_position", "subs_position", {
      bottom: "lampa_vision_val_pos_bottom",
      top: "lampa_vision_val_pos_top",
      center: "lampa_vision_val_pos_center"
    }, "bottom"));
    params.push(input("subs_opacity", "subs_opacity", "1"));
    params.push(select("skin", "skin", skinValues(), "vision"));
    params.push(trigger("hud_visible", "hud", true));
    params.push(trigger("hud_show_info", "hud", true));
    params.push(input("retry_count", "retry", "3"));
    params.forEach((param) => {
      try {
        L.SettingsApi.addParam(param);
      } catch (e) {
        log_default.error("settings param fail:", e && e.message);
      }
    });
    registered = true;
    log_default.log("settings registered");
  }
  var settings_default2 = {
    register,
    testGateway,
    testLocalGateway,
    resetSettings,
    COMPONENT
  };

  // src/ui/screen.js
  var html2 = null;
  function row(name, value) {
    return '<div class="lv-diag__row"><div class="lv-diag__name">' + name + '</div><div class="lv-diag__value">' + value + "</div></div>";
  }
  function platformName() {
    let L = window.Lampa;
    if (!L || !L.Platform) return "—";
    let list2 = ["webos", "tizen", "orsay", "android", "browser", "apple_tv"];
    for (let i in list2) {
      try {
        if (L.Platform.is(list2[i])) return list2[i];
      } catch (e) {
      }
    }
    return "—";
  }
  function codecList(caps) {
    let list2 = [];
    if (caps.h264) list2.push("H.264");
    if (caps.hevc) list2.push("HEVC");
    if (caps.hevcMain10) list2.push("HEVC Main10");
    if (caps.vp9) list2.push("VP9");
    if (caps.av1) list2.push("AV1");
    if (caps.aac) list2.push("AAC");
    if (caps.ac3) list2.push("AC3");
    if (caps.eac3) list2.push("EAC3");
    if (caps.dts) list2.push("DTS");
    if (caps.opus) list2.push("Opus");
    if (caps.flac) list2.push("FLAC");
    return list2.length ? list2.join(", ") : "—";
  }
  function build() {
    let caps = capabilities_default.probe();
    let profile = profiles_default.current(caps);
    let skin = registry_default.get(settings_default.getStr("skin"));
    let html3 = '<div class="lv-diag"><div class="lv-diag__title">' + i18n_default.t("lampa_vision_diag_title") + '</div><div class="lv-diag__list">' + row(i18n_default.t("lampa_vision_diag_platform"), platformName()) + row(i18n_default.t("lampa_vision_diag_device"), profile ? profile.title.ru : "—") + row(i18n_default.t("lampa_vision_diag_profile"), settings_default.getStr("device_profile")) + row(i18n_default.t("lampa_vision_diag_codecs"), codecList(caps)) + row(i18n_default.t("lampa_vision_diag_gateway"), client_default.getBase() || i18n_default.t("lampa_vision_diag_not_configured")) + row(i18n_default.t("lampa_vision_param_skin"), skin ? skin.title.ru : settings_default.getStr("skin")) + '</div><div class="lv-diag__actions"><div class="lv-diag__button selector" data-action="test">' + i18n_default.t("lampa_vision_diag_test") + '</div><div class="lv-diag__button selector" data-action="skin">' + i18n_default.t("lampa_vision_param_skin") + '</div></div><div class="lv-diag__status"></div></div>';
    return html3;
  }
  function bind() {
    if (!html2) return;
    html2.find(".lv-diag__button").on("hover:enter", (e) => {
      let action = $(e.currentTarget).data("action");
      if (action == "test") {
        let status2 = html2.find(".lv-diag__status");
        if (!client_default.isConfigured()) {
          status2.text(i18n_default.t("lampa_vision_toast_gateway_required"));
          return;
        }
        status2.text("...");
        client_default.health().then((data) => {
          if (!data || !data.ok) {
            status2.text(i18n_default.t("lampa_vision_toast_gateway_fail", "").replace("{error}", data && data.error || "unknown"));
            return;
          }
          let text = i18n_default.t("lampa_vision_toast_gateway_ok", "").replace("{version}", data.version || "1.0");
          if (data.ffmpeg && data.ffmpeg.version) text += " | FFmpeg " + data.ffmpeg.version;
          if (data.dovi && data.dovi.available) text += " | DV: " + i18n_default.t("lampa_vision_diag_available");
          status2.text(text);
        }).catch((err) => {
          status2.text(i18n_default.t("lampa_vision_toast_gateway_fail", "").replace("{error}", err.message));
        });
      }
      if (action == "skin") {
        let L = window.Lampa;
        if (!L || !L.Select) return;
        let items = registry_default.list().map((item) => ({
          title: item.title.ru,
          value: item.id,
          selected: item.id === settings_default.getStr("skin")
        }));
        let enabled2 = L.Controller.enabled();
        L.Select.show({
          title: i18n_default.t("lampa_vision_param_skin"),
          items,
          onBack: () => L.Controller.toggle(enabled2.name),
          onSelect: (item) => {
            settings_default.set("skin", item.value);
            registry_default.apply(item.value);
            L.Controller.toggle(enabled2.name);
            toast_default.show(i18n_default.t("lampa_vision_toast_skin", "").replace("{skin}", item.value));
          }
        });
      }
    });
  }
  function Screen(object) {
    let L = window.Lampa;
    html2 = L.Template.get("lampa_vision_screen", {});
    this.create = () => {
      html2.html(build());
      bind();
      return this.render();
    };
    this.start = () => {
    };
    this.stop = () => {
    };
    this.destroy = () => {
      html2.remove();
      html2 = null;
    };
    this.render = () => html2;
  }
  var screen_default = {
    Screen,
    register() {
      let L = window.Lampa;
      if (!L || !L.Template) return;
      L.Template.add("lampa_vision_screen", '<div class="lv-screen"></div>');
      L.Component.add("lampa_vision_screen", Screen);
    }
  };

  // css/lampa-vision.css
  var lampa_vision_default = '/* ============================================================\n   Lampa Vision — оверлей HUD и контейнер субтитров плагина.\n\n   Здесь только структура и типографика (позиции, размеры, поток,\n   шрифты, скролл, читаемость текста). Цвета, радиусы и тени берутся\n   из переменных скина (--lv-accent, --lv-bg, --lv-fg, --lv-radius,\n   --lv-blur) — их задаёт src/skins/base.js и конкретный скин.\n\n   Селекторы: .lv-hud, .lv-hud__line, .lv-subs, .lv-subs__line,\n   .lv-subs__text\n   ============================================================ */\n\n/* --- HUD: полупрозрачная панель в углу --- */\n.lv-hud {\n    position: fixed;\n    left: clamp(1em, 2vw, 3em);\n    bottom: clamp(7em, 14vh, 12em);\n    z-index: 60;\n\n    display: flex;\n    flex-direction: column;\n    gap: 0;\n\n    max-width: min(42vw, 34em);\n    max-height: min(46vh, 22em);\n    padding: 0.9em 1.1em;\n\n    overflow-y: auto;\n    overflow-x: hidden;\n\n    font-family: var(--lv-font-mono, ui-monospace, Consolas, "Courier New", monospace);\n    font-size: clamp(11px, 0.82vw, 18px);\n    line-height: 1.5;\n    color: var(--lv-fg, #eef2f7);\n    background: var(--lv-panel, rgba(13, 17, 23, 0.82));\n    border: 1px solid var(--lv-border, rgba(255, 255, 255, 0.14));\n    border-left: 3px solid var(--lv-accent, #3b82f6);\n    border-radius: var(--lv-radius, 14px);\n    box-shadow: var(--lv-shadow, 0 18px 44px rgba(0, 0, 0, 0.55));\n\n    -webkit-backdrop-filter: blur(var(--lv-blur, 14px));\n    backdrop-filter: blur(var(--lv-blur, 14px));\n\n    pointer-events: none;\n    word-break: break-word;\n}\n\n/* заголовок HUD */\n.lv-hud__title {\n    display: block;\n    margin: 0 0 0.4em;\n    font-size: 1.05em;\n    font-weight: 700;\n    letter-spacing: 0.1em;\n    text-transform: uppercase;\n    color: var(--lv-accent, #3b82f6);\n}\n\n/* колонка строк (каждая строка — .lv-hud__line) */\n.lv-hud__lines {\n    display: flex;\n    flex-direction: column;\n    gap: 0.25em;\n    min-width: 0;\n}\n\n/* скрытие HUD — модификатор от src/player/hud.js */\n.lv-hud--hide {\n    display: none !important;\n}\n\n.lv-hud__line {\n    display: block;\n    margin: 0;\n    white-space: pre-line;\n    font-variant-numeric: tabular-nums;\n    color: var(--lv-muted, rgba(238, 242, 247, 0.64));\n}\n\n/* --- Субтитры: по центру снизу --- */\n.lv-subs {\n    position: fixed;\n    left: 0;\n    right: 0;\n    bottom: clamp(3em, 8vh, 8em);\n    z-index: 55;\n\n    display: flex;\n    flex-direction: column;\n    align-items: center;\n    gap: 0.2em;\n\n    padding: 0 clamp(1em, 6vw, 8em);\n    text-align: center;\n    pointer-events: none;\n}\n\n.lv-subs__line {\n    display: block;\n    max-width: 100%;\n}\n\n.lv-subs__text {\n    display: inline-block;\n    margin: 0;\n\n    font-family: var(--lv-font, system-ui, "Segoe UI", Arial, sans-serif);\n    font-size: clamp(18px, 2.3vw, 54px);\n    font-weight: 600;\n    line-height: 1.28;\n    color: var(--lv-fg, #ffffff);\n\n    /* многострочные реплики ASS/SRT: \\n сохраняется */\n    white-space: pre-line;\n\n    text-shadow: 0 2px 4px rgba(0, 0, 0, 0.95),\n        0 0 18px rgba(0, 0, 0, 0.85),\n        0 0 2px rgba(0, 0, 0, 1);\n}\n\n/* --- Положение субтитров --- */\n.lv-subs--top {\n    bottom: auto;\n    top: clamp(3em, 8vh, 8em);\n}\n\n.lv-subs--center {\n    bottom: auto;\n    top: 50%;\n    transform: translateY(-50%);\n}\n\n/* --- Меньше движения по запросу системы --- */\n@media (prefers-reduced-motion: reduce) {\n    .lv-hud,\n    .lv-subs {\n        transition-duration: 0.01ms !important;\n        animation-duration: 0.01ms !important;\n    }\n}\n';

  // src/index.js
  var initialized = false;
  function watchStorage() {
    let L = window.Lampa;
    if (!L || !L.Storage || !L.Storage.listener) return;
    L.Storage.listener.follow("change", (e) => {
      if (!e || !e.name) return;
      let prefix2 = settings_default.PREFIX;
      if (e.name.indexOf(prefix2) !== 0) return;
      let key = e.name.substring(prefix2.length);
      settings_default.refresh(key);
    });
  }
  function attachMedia() {
    let L = window.Lampa;
    if (!L || !L.PlayerVideo) return;
    let video = L.PlayerVideo.video();
    if (!video) return;
    engine_default.attach(video);
    if (settings_default.getBool("browser_normalize")) {
      normalizer_default.setEnabled(true);
      normalizer_default.setAmount(parseFloat(settings_default.getStr("browser_normalize_amount")) || 0.5);
      normalizer_default.attach(video);
    }
    equalizer_default.attach(video);
    color_default.apply(video);
  }
  function onRestart(data) {
    let L = window.Lampa;
    if (!L || !L.PlayerVideo || !data || !data.url) return;
    log_default.log("restart session at", data.position);
    interceptor_default.withBypass(() => {
      try {
        L.PlayerVideo.destroy(true);
      } catch (e) {
      }
      L.PlayerVideo.url(data.url, true);
    });
  }
  function onPlayerStart2() {
    attachMedia();
  }
  function onPlayerDestroy3() {
    normalizer_default.detach();
    equalizer_default.detach();
  }
  function addMenuItem() {
    let L = window.Lampa;
    if (!L || !L.Activity) return;
    let button2 = $('<li class="menu__item selector"><div class="menu__ico"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg></div><div class="menu__text">' + i18n_default.t("lampa_vision_menu") + "</div></li>");
    button2.on("hover:enter", () => {
      L.Activity.push({
        url: "",
        title: i18n_default.t("lampa_vision_screen_title"),
        component: "lampa_vision_screen",
        page: 1
      });
    });
    let list2 = $(".menu .menu__list");
    if (list2.length) list2.eq(0).append(button2);
  }
  function injectCss() {
    if (document.getElementById("lampa-vision-css")) return;
    let style2 = document.createElement("style");
    style2.id = "lampa-vision-css";
    style2.type = "text/css";
    try {
      style2.appendChild(document.createTextNode(lampa_vision_default));
    } catch (e) {
      style2.textContent = lampa_vision_default;
    }
    document.head.appendChild(style2);
  }
  function init8() {
    if (initialized) return;
    initialized = true;
    log_default.init("VisionPlayer");
    i18n_default.add();
    settings_default.init();
    injectCss();
    log_default.setDebug(settings_default.getBool("debug"));
    watchStorage();
    client_default.setBase(settings_default.getStr("gateway_url"));
    registry_default.apply(settings_default.getStr("skin"));
    settings_default2.register();
    screen_default.register();
    addMenuItem();
    engine_default.init();
    interceptor_default.install();
    hud_default.init();
    subs_bridge_default.init();
    normalizer_default.init();
    equalizer_default.init();
    let L = window.Lampa;
    L.Player.listener.follow("start", onPlayerStart2);
    L.Player.listener.follow("destroy", onPlayerDestroy3);
    engine_default.on("restart", onRestart);
    if (client_default.isConfigured()) {
      client_default.health().then((data) => {
        if (!data || !data.ok) return;
        log_default.log("gateway ok:", data.version);
      }).catch(() => {
      });
    } else {
      client_default.probeLocal().then((result) => {
        if (!result.ok) return;
        log_default.log("local gateway detected:", result.url);
      }).catch(() => {
      });
    }
    log_default.log("init done");
  }
  function startVisionPlayer() {
    if (window.vision_player_ready) return;
    window.vision_player_ready = true;
    if (window.appready) init8();
    else window.Lampa.Listener.follow("app", (e) => {
      if (e.type == "ready") init8();
    });
  }
  startVisionPlayer();
})();
