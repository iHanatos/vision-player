/**
 * Локализация плагина.
 * Ключи регистрируются в Lampa.Lang, поэтому доступны и в интерфейсе Lampa.
 */

import Log from './log.js'

const DICT = {
    lampa_vision_name: {
        ru: 'Vision Player',
        en: 'Vision Player',
        uk: 'Vision Player'
    },
    lampa_vision_descr: {
        ru: 'Внутренний плеер с транскодированием, HDR/Dolby Vision и субтитрами',
        en: 'Internal player with transcoding, HDR/Dolby Vision and subtitles',
        uk: 'Внутрішній плеєр з транскодуванням, HDR/Dolby Vision та субтитрами'
    },

    // меню и экран
    lampa_vision_menu: {
        ru: 'Vision Player',
        en: 'Vision Player',
        uk: 'Vision Player'
    },
    lampa_vision_screen_title: {
        ru: 'Vision Player',
        en: 'Vision Player',
        uk: 'Vision Player'
    },
    lampa_vision_section_general: {
        ru: 'Основное',
        en: 'General',
        uk: 'Основне'
    },
    lampa_vision_section_gateway: {
        ru: 'Шлюз транскодирования',
        en: 'Transcoding gateway',
        uk: 'Шлюз транскодування'
    },
    lampa_vision_section_video: {
        ru: 'Видео',
        en: 'Video',
        uk: 'Відео'
    },
    lampa_vision_section_audio: {
        ru: 'Звук',
        en: 'Audio',
        uk: 'Звук'
    },
    lampa_vision_section_subs: {
        ru: 'Субтитры',
        en: 'Subtitles',
        uk: 'Субтитри'
    },
    lampa_vision_section_look: {
        ru: 'Оформление',
        en: 'Appearance',
        uk: 'Оформлення'
    },

    // параметры
    lampa_vision_param_enabled: {
        ru: 'Плагин включён',
        en: 'Plugin enabled',
        uk: 'Плагін увімкнено'
    },
    lampa_vision_param_debug: {
        ru: 'Подробный лог',
        en: 'Verbose log',
        uk: 'Детальний лог'
    },
    lampa_vision_param_gateway_url: {
        ru: 'Адрес шлюза',
        en: 'Gateway address',
        uk: 'Адреса шлюзу'
    },
    lampa_vision_param_gateway_local_url: {
        ru: 'Локальный шлюз (приложение на приставке)',
        en: 'Local gateway (app on the box)',
        uk: 'Локальний шлюз (застосунок на приставці)'
    },
    lampa_vision_param_gateway_auto_local: {
        ru: 'Искать шлюз на этой приставке автоматически',
        en: 'Look for the gateway on this device automatically',
        uk: 'Шукати шлюз на цій приставці автоматично'
    },
    lampa_vision_param_gateway_token: {
        ru: 'Токен шлюза',
        en: 'Gateway token',
        uk: 'Токен шлюзу'
    },
    lampa_vision_param_mode: {
        ru: 'Режим',
        en: 'Mode',
        uk: 'Режим'
    },
    lampa_vision_param_profile: {
        ru: 'Профиль устройства',
        en: 'Device profile',
        uk: 'Профіль пристрою'
    },
    lampa_vision_param_video_codec: {
        ru: 'Кодек видео',
        en: 'Video codec',
        uk: 'Кодек відео'
    },
    lampa_vision_param_max_height: {
        ru: 'Максимум качества',
        en: 'Max quality',
        uk: 'Максимум якості'
    },
    lampa_vision_param_audio_codec: {
        ru: 'Кодек звука',
        en: 'Audio codec',
        uk: 'Кодек звуку'
    },
    lampa_vision_param_audio_channels: {
        ru: 'Каналы звука',
        en: 'Audio channels',
        uk: 'Канали звуку'
    },
    lampa_vision_param_hdr_mode: {
        ru: 'Режим HDR',
        en: 'HDR mode',
        uk: 'Режим HDR'
    },
    lampa_vision_param_normalize: {
        ru: 'Нормализация звука на шлюзе',
        en: 'Normalize audio on gateway',
        uk: 'Нормалізація звуку на шлюзі'
    },
    lampa_vision_param_lufs: {
        ru: 'Целевая громкость (LUFS)',
        en: 'Target loudness (LUFS)',
        uk: 'Цільова гучність (LUFS)'
    },
    lampa_vision_param_true_peak: {
        ru: 'Пик громкости (dBTP)',
        en: 'True peak (dBTP)',
        uk: 'Пік гучності (dBTP)'
    },
    lampa_vision_param_browser_normalize: {
        ru: 'Нормализация в плеере',
        en: 'Normalize in player',
        uk: 'Нормалізація в плеєрі'
    },
    lampa_vision_param_normalize_amount: {
        ru: 'Сила нормализации',
        en: 'Normalization strength',
        uk: 'Сила нормалізації'
    },
    lampa_vision_param_skin: {
        ru: 'Дизайн плеера',
        en: 'Player design',
        uk: 'Дизайн плеєра'
    },
    lampa_vision_param_hud: {
        ru: 'Показывать панель диагностики',
        en: 'Show diagnostics panel',
        uk: 'Показувати панель діагностики'
    },
    lampa_vision_param_subs_enabled: {
        ru: 'Субтитры включены',
        en: 'Subtitles enabled',
        uk: 'Субтитри увімкнені'
    },
    lampa_vision_param_subs_engine: {
        ru: 'Движок субтитров',
        en: 'Subtitle engine',
        uk: 'Движок субтитрів'
    },
    lampa_vision_param_subs_size: {
        ru: 'Размер субтитров',
        en: 'Subtitle size',
        uk: 'Розмір субтитрів'
    },
    lampa_vision_param_subs_color: {
        ru: 'Цвет субтитров',
        en: 'Subtitle color',
        uk: 'Колір субтитрів'
    },
    lampa_vision_param_subs_outline: {
        ru: 'Обводка субтитров',
        en: 'Subtitle outline',
        uk: 'Обводка субтитрів'
    },
    lampa_vision_param_subs_background: {
        ru: 'Фон субтитров',
        en: 'Subtitle background',
        uk: 'Тло субтитрів'
    },
    lampa_vision_param_subs_position: {
        ru: 'Положение субтитров',
        en: 'Subtitle position',
        uk: 'Положення субтитрів'
    },
    lampa_vision_param_hdr_pass: {
        ru: 'Не трогать HDR, если телевизор умеет',
        en: 'Keep HDR if TV supports it',
        uk: 'Не чіпати HDR, якщо телевізор вміє'
    },
    lampa_vision_param_tone_map: {
        ru: 'Алгоритм тонмаппинга',
        en: 'Tone mapping algorithm',
        uk: 'Алгоритм тонмапінгу'
    },
    lampa_vision_param_retry: {
        ru: 'Повторов при ошибке',
        en: 'Retries on error',
        uk: 'Повторів при помилці'
    },
    lampa_vision_param_torr_host: {
        ru: 'Адрес TorrServer для шлюза',
        en: 'TorrServer address for gateway',
        uk: 'Адреса TorrServer для шлюзу'
    },
    lampa_vision_param_torrents_enabled: {
        ru: 'Транскодировать торренты',
        en: 'Transcode torrents',
        uk: 'Транскодувати торренти'
    },
    lampa_vision_param_seek_restart: {
        ru: 'Перезапускать сессию при перемотке',
        en: 'Restart session on seek',
        uk: 'Перезапускати сесію при перемотці'
    },

    // значения параметров
    lampa_vision_val_mode_auto: {
        ru: 'Авто',
        en: 'Auto',
        uk: 'Авто'
    },
    lampa_vision_val_mode_native: {
        ru: 'Без транскодирования',
        en: 'No transcoding',
        uk: 'Без транскодування'
    },
    lampa_vision_val_mode_transcode: {
        ru: 'Всегда транскодировать',
        en: 'Always transcode',
        uk: 'Завжди транскодувати'
    },
    lampa_vision_val_hdr_auto: {
        ru: 'Авто',
        en: 'Auto',
        uk: 'Авто'
    },
    lampa_vision_val_hdr_keep: {
        ru: 'Оставить как есть',
        en: 'Keep as is',
        uk: 'Залишити як є'
    },
    lampa_vision_val_hdr_hdr10: {
        ru: 'HDR10',
        en: 'HDR10',
        uk: 'HDR10'
    },
    lampa_vision_val_hdr_sdr: {
        ru: 'Обычный SDR',
        en: 'Standard SDR',
        uk: 'Звичайний SDR'
    },
    lampa_vision_val_subs_lampa: {
        ru: 'Встроенный',
        en: 'Built-in',
        uk: 'Вбудований'
    },
    lampa_vision_val_subs_vision: {
        ru: 'Lampa Vision',
        en: 'Lampa Vision',
        uk: 'Lampa Vision'
    },
    lampa_vision_val_stereo: {
        ru: 'Стерео',
        en: 'Stereo',
        uk: 'Стерео'
    },
    lampa_vision_val_surround: {
        ru: '5.1',
        en: '5.1',
        uk: '5.1'
    },
    lampa_vision_val_transparent: {
        ru: 'Прозрачный',
        en: 'Transparent',
        uk: 'Прозорий'
    },
    lampa_vision_val_pos_bottom: {
        ru: 'Снизу',
        en: 'Bottom',
        uk: 'Знизу'
    },
    lampa_vision_val_pos_top: {
        ru: 'Сверху',
        en: 'Top',
        uk: 'Згори'
    },
    lampa_vision_val_pos_center: {
        ru: 'По центру',
        en: 'Center',
        uk: 'По центру'
    },

    // уведомления
    lampa_vision_toast_gateway_ok: {
        ru: 'Шлюз доступен: {version}',
        en: 'Gateway available: {version}',
        uk: 'Шлюз доступний: {version}'
    },
    lampa_vision_toast_gateway_fail: {
        ru: 'Шлюз недоступен: {error}',
        en: 'Gateway unavailable: {error}',
        uk: 'Шлюз недоступний: {error}'
    },
    lampa_vision_toast_gateway_saved: {
        ru: 'Адрес шлюза сохранён',
        en: 'Gateway address saved',
        uk: 'Адресу шлюзу збережено'
    },
    lampa_vision_toast_transcoding: {
        ru: 'Запуск транскодирования: {codec}',
        en: 'Starting transcoding: {codec}',
        uk: 'Запуск транскодування: {codec}'
    },
    lampa_vision_toast_transcode_failed: {
        ru: 'Транскодирование не удалось, включён исходный поток',
        en: 'Transcoding failed, using source stream',
        uk: 'Транскодування не вдалося, увімкнено вихідний потік'
    },
    lampa_vision_toast_gateway_required: {
        ru: 'Укажите адрес шлюза в настройках Lampa Vision',
        en: 'Set the gateway address in Lampa Vision settings',
        uk: 'Вкажіть адресу шлюзу в налаштуваннях Lampa Vision'
    },
    lampa_vision_toast_local_ok: {
        ru: 'Локальный шлюз найден: {url}',
        en: 'Local gateway found: {url}',
        uk: 'Локальний шлюз знайдено: {url}'
    },
    lampa_vision_toast_local_fail: {
        ru: 'Локальный шлюз не отвечает: {url}',
        en: 'Local gateway is not responding: {url}',
        uk: 'Локальний шлюз не відповідає: {url}'
    },
    lampa_vision_toast_skin: {
        ru: 'Дизайн: {skin}',
        en: 'Design: {skin}',
        uk: 'Дизайн: {skin}'
    },

    // экран диагностики
    lampa_vision_diag_title: {
        ru: 'Диагностика',
        en: 'Diagnostics',
        uk: 'Діагностика'
    },
    lampa_vision_diag_device: {
        ru: 'Устройство',
        en: 'Device',
        uk: 'Пристрій'
    },
    lampa_vision_diag_platform: {
        ru: 'Платформа',
        en: 'Platform',
        uk: 'Платформа'
    },
    lampa_vision_diag_profile: {
        ru: 'Профиль',
        en: 'Profile',
        uk: 'Профіль'
    },
    lampa_vision_diag_gateway: {
        ru: 'Шлюз',
        en: 'Gateway',
        uk: 'Шлюз'
    },
    lampa_vision_diag_codecs: {
        ru: 'Поддержка кодеков',
        en: 'Codec support',
        uk: 'Підтримка кодеків'
    },
    lampa_vision_diag_test: {
        ru: 'Проверить шлюз',
        en: 'Test gateway',
        uk: 'Перевірити шлюз'
    },
    lampa_vision_diag_not_configured: {
        ru: 'Не настроен',
        en: 'Not configured',
        uk: 'Не налаштовано'
    },
    lampa_vision_diag_ok: {
        ru: 'Работает',
        en: 'Working',
        uk: 'Працює'
    },
    lampa_vision_diag_fail: {
        ru: 'Не отвечает',
        en: 'Not responding',
        uk: 'Не відповідає'
    },
    lampa_vision_diag_ffmpeg: {
        ru: 'FFmpeg',
        en: 'FFmpeg',
        uk: 'FFmpeg'
    },
    lampa_vision_diag_dovi: {
        ru: 'Dolby Vision',
        en: 'Dolby Vision',
        uk: 'Dolby Vision'
    },
    lampa_vision_diag_available: {
        ru: 'доступно',
        en: 'available',
        uk: 'доступно'
    },
    lampa_vision_diag_unavailable: {
        ru: 'недоступно',
        en: 'unavailable',
        uk: 'недоступно'
    },

    // профили устройств
    lampa_vision_profile_lg_g5_oled: {
        ru: 'LG G5 OLED (2025, webOS 25)',
        en: 'LG G5 OLED (2025, webOS 25)',
        uk: 'LG G5 OLED (2025, webOS 25)'
    },
    lampa_vision_profile_lg_webos_2021: {
        ru: 'LG webOS 22/23 (2021–2024)',
        en: 'LG webOS 22/23 (2021–2024)',
        uk: 'LG webOS 22/23 (2021–2024)'
    },
    lampa_vision_profile_lg_webos_2018: {
        ru: 'LG webOS 3.x–4.x',
        en: 'LG webOS 3.x–4.x',
        uk: 'LG webOS 3.x–4.x'
    },
    lampa_vision_profile_lg_webos_3x: {
        ru: 'LG webOS 3.x (2016)',
        en: 'LG webOS 3.x (2016)',
        uk: 'LG webOS 3.x (2016)'
    },
    lampa_vision_profile_android_tv: {
        ru: 'Android TV / ТВ-приставка',
        en: 'Android TV / TV box',
        uk: 'Android TV / ТВ-приставка'
    },
    lampa_vision_profile_samsung_tizen: {
        ru: 'Samsung Tizen',
        en: 'Samsung Tizen',
        uk: 'Samsung Tizen'
    },
    lampa_vision_profile_generic_safe: {
        ru: 'Универсальный (H.264 720p)',
        en: 'Generic (H.264 720p)',
        uk: 'Універсальний (H.264 720p)'
    },
    lampa_vision_profile_custom: {
        ru: 'Свой профиль',
        en: 'Custom profile',
        uk: 'Власний профіль'
    },

    // скины
    lampa_vision_skin_vision: {
        ru: 'Vision',
        en: 'Vision',
        uk: 'Vision'
    },
    lampa_vision_skin_neon: {
        ru: 'Neon',
        en: 'Neon',
        uk: 'Neon'
    },
    lampa_vision_skin_minimal: {
        ru: 'Minimal',
        en: 'Minimal',
        uk: 'Minimal'
    },
    lampa_vision_skin_cinema: {
        ru: 'Cinema',
        en: 'Cinema',
        uk: 'Cinema'
    },
    lampa_vision_skin_retro: {
        ru: 'Retro',
        en: 'Retro',
        uk: 'Retro'
    },
    lampa_vision_skin_anime: {
        ru: 'Anime',
        en: 'Anime',
        uk: 'Anime'
    }
}

let added = false

function add(){
    if(added) return

    let L = window.Lampa

    if(!L || !L.Lang) return

    try{
        L.Lang.add(DICT)
        added = true
    }
    catch(e){
        Log.error('lang add fail:', e)
    }
}

function t(key, fallback){
    let L = window.Lampa

    if(L && L.Lang){
        try{
            let result = L.Lang.translate(key)

            if(result && result !== key) return result
        }
        catch(e){}
    }

    if(fallback !== undefined) return fallback

    let item = DICT[key]

    if(item) return item.ru || key

    return key
}

export default {
    DICT,
    add,
    t
}
