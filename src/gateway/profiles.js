/**
 * Профили устройств.
 *
 * Каждый профиль описывает, что телевизор умеет декодировать сам,
 * а что придётся отдавать через шлюз транскодирования.
 *
 * Важно: профили описывают РЕАЛЬНЫЕ возможности телевизора, а не год
 * выпуска. Например, LG G5 OLED — флагман 2025 года на webOS 25:
 * он держит Dolby Vision 5/7/8 и HDR10/HLG нативно, но не декодирует
 * DTS и TrueHD (LG убрала DTS из линейки 2025 года), поэтому шлюз ему
 * нужен только для звука.
 */

import Settings from '../core/settings.js'
import Log from '../core/log.js'

const PROFILES = [
    {
        id: 'lg_g5_oled',
        title: { ru: 'LG G5 OLED (2025, webOS 25)', en: 'LG G5 OLED (2025, webOS 25)' },
        video: { codec: 'hevc', profile: 'main10', level: '5.1', maxHeight: 2160, maxFps: 60, av1: true },
        audio: {
            codec: 'eac3',
            channels: 6,
            allowAc3: true,
            allowEac3: true,
            // Dolby Digital, Dolby Digital Plus, AAC — DTS и TrueHD телевизор не декодирует
            codecs: ['aac', 'ac3', 'eac3']
        },
        hdr: { mode: 'keep', maxHeight: 2160, dolbyVision: true },
        notes: {
            ru: '4K HEVC Main10, Dolby Vision 5/7/8, HDR10/HLG. DTS и TrueHD не декодируются — шлюз нужен только для звука',
            en: '4K HEVC Main10, Dolby Vision 5/7/8, HDR10/HLG. DTS and TrueHD are not decoded — the gateway is only needed for audio'
        }
    },
    {
        id: 'lg_webos_2021',
        title: { ru: 'LG webOS 22/23 (2021–2024)', en: 'LG webOS 22/23 (2021–2024)' },
        video: { codec: 'hevc', profile: 'main10', level: '5.1', maxHeight: 2160, maxFps: 60, av1: true },
        audio: {
            codec: 'eac3',
            channels: 6,
            allowAc3: true,
            allowEac3: true,
            codecs: ['aac', 'ac3', 'eac3']
        },
        hdr: { mode: 'keep', maxHeight: 2160, dolbyVision: true },
        notes: {
            ru: 'HEVC Main10 4K, HDR10, Dolby Vision 5/8.1 нативно',
            en: 'HEVC Main10 4K, HDR10, Dolby Vision 5/8.1 natively'
        }
    },
    {
        id: 'lg_webos_2018',
        title: { ru: 'LG webOS 3.x–4.x (2017–2018)', en: 'LG webOS 3.x–4.x (2017–2018)' },
        video: { codec: 'hevc', profile: 'main', level: '5.1', maxHeight: 1080, maxFps: 60 },
        audio: {
            codec: 'aac',
            channels: 2,
            allowAc3: true,
            allowEac3: true,
            codecs: ['aac', 'ac3', 'eac3']
        },
        hdr: { mode: 'hdr10', maxHeight: 1080, dolbyVision: false },
        notes: {
            ru: 'HEVC Main/Main10, HDR10 частично, Dolby Vision нет',
            en: 'HEVC Main/Main10, partial HDR10, no Dolby Vision'
        }
    },
    {
        id: 'lg_webos_3x',
        title: { ru: 'LG webOS 3.x (2016, старые ТВ)', en: 'LG webOS 3.x (2016, older TVs)' },
        video: { codec: 'h264', profile: 'high', level: '4.2', maxHeight: 1080, maxFps: 60 },
        audio: {
            codec: 'aac',
            channels: 2,
            allowAc3: true,
            codecs: ['aac', 'ac3']
        },
        hdr: { mode: 'sdr', maxHeight: 1080, dolbyVision: false },
        notes: {
            ru: 'H.264 1080p, стерео, только SDR — нужен шлюз почти для всего',
            en: 'H.264 1080p, stereo, SDR only — the gateway is needed for almost everything'
        }
    },
    {
        id: 'android_tv',
        title: { ru: 'Android TV / ТВ-приставка (Lampa APK)', en: 'Android TV / TV box (Lampa APK)' },
        video: { codec: 'hevc', profile: 'main10', level: '5.1', maxHeight: 2160, maxFps: 60, av1: true },
        audio: {
            codec: 'eac3',
            channels: 6,
            allowAc3: true,
            allowEac3: true,
            // у приставок часто есть аппаратный декодер DTS
            codecs: ['aac', 'ac3', 'eac3', 'dts', 'dtshd', 'flac', 'opus']
        },
        hdr: { mode: 'keep', maxHeight: 2160 },
        notes: {
            ru: 'Локальный шлюз на самой приставке: http://127.0.0.1:8090 (приложение Vision Player Gateway)',
            en: 'Local gateway on the box itself: http://127.0.0.1:8090 (Vision Player Gateway app)'
        }
    },
    {
        id: 'samsung_tizen',
        title: { ru: 'Samsung Tizen', en: 'Samsung Tizen' },
        video: { codec: 'hevc', profile: 'main', level: '5.1', maxHeight: 1080, maxFps: 60 },
        audio: {
            codec: 'aac',
            channels: 2,
            allowAc3: true,
            allowEac3: true,
            codecs: ['aac', 'ac3', 'eac3']
        },
        hdr: { mode: 'hdr10', maxHeight: 1080 },
        notes: {
            ru: 'HEVC Main, HDR10 частично, Dolby Vision нет',
            en: 'HEVC Main, partial HDR10, no Dolby Vision'
        }
    },
    {
        id: 'generic_safe',
        title: { ru: 'Универсальный (H.264 720p, стерео)', en: 'Generic (H.264 720p, stereo)' },
        video: { codec: 'h264', profile: 'main', level: '3.1', maxHeight: 720, maxFps: 30 },
        audio: {
            codec: 'aac',
            channels: 2,
            codecs: ['aac']
        },
        hdr: { mode: 'sdr', maxHeight: 720 },
        notes: {
            ru: 'Работает на любом устройстве, качество снижено',
            en: 'Works everywhere, quality is reduced'
        }
    },
    {
        id: 'custom',
        title: { ru: 'Свой профиль', en: 'Custom profile' },
        video: { codec: 'h264', profile: 'high', level: '4.2', maxHeight: 1080, maxFps: 60 },
        audio: {
            codec: 'aac',
            channels: 2,
            codecs: ['aac', 'ac3', 'eac3']
        },
        hdr: { mode: 'auto', maxHeight: 1080 },
        notes: {
            ru: 'Настраивается вручную в настройках плагина',
            en: 'Configured manually in plugin settings'
        }
    }
]

function list(){
    return PROFILES.map(item=>({
        id: item.id,
        title: item.title,
        notes: item.notes,
        video: item.video,
        audio: item.audio,
        hdr: item.hdr
    }))
}

function get(id){
    let found = PROFILES.find(item=>item.id === id)

    if(!found) return null

    // Профиль не должен отдаваться наружу мутабельным — возвращаем копию
    return JSON.parse(JSON.stringify(found))
}

function custom(){
    let codec    = Settings.getStr('custom_video_codec') || 'h264'
    let height   = Settings.getStr('custom_max_height') || '1080p'
    let audio    = Settings.getStr('custom_audio_codec') || 'aac'
    let channels = Settings.getStr('custom_audio_channels') || 'stereo'
    let hdr      = Settings.getStr('custom_hdr_mode') || 'auto'

    let maxHeight = parseInt(height, 10)

    if(isNaN(maxHeight)) maxHeight = 1080

    return {
        id: 'custom',
        title: { ru: 'Свой профиль', en: 'Custom profile' },
        video: {
            codec: codec,
            profile: codec === 'hevc' ? 'main' : 'high',
            level: codec === 'hevc' ? '5.1' : '4.2',
            maxHeight: maxHeight,
            maxFps: 60
        },
        audio: {
            codec: audio,
            channels: channels === '5.1' ? 6 : 2,
            allowAc3: audio === 'ac3',
            allowEac3: audio === 'eac3',
            codecs: audio === 'aac' ? ['aac'] : [audio]
        },
        hdr: { mode: hdr, maxHeight: maxHeight },
        notes: {
            ru: 'Настраивается вручную в настройках плагина',
            en: 'Configured manually in plugin settings'
        }
    }
}

/**
 * Подобрать профиль под реальные возможности устройства.
 *
 * Определяем по движку и пробе кодеков, а не по названию модели:
 * webOS 25 (LG G5 OLED 2025) и webOS 22/23 умеют одинаково много,
 * но профиль у них разный по Dolby Vision.
 */
function detect(caps){
    caps = caps || {}

    let userAgent = (caps.userAgent || '').toLowerCase()

    let isWebOS = /webos|web0s/.test(userAgent)
    let isTizen = /tizen/.test(userAgent)
    let isAndroid = /android/.test(userAgent)

    if(isWebOS){
        if(caps.hevcMain10) return get('lg_g5_oled')
        if(caps.hevc) return get('lg_webos_2018')

        return get('lg_webos_3x')
    }

    if(isTizen) return get('samsung_tizen')

    if(isAndroid) return get('android_tv')

    if(caps.hevcMain10) return get('lg_g5_oled')
    if(caps.hevc) return get('lg_webos_2018')

    return get('generic_safe')
}

/**
 * Профиль по идентификатору настройки, с учётом 'auto' и 'custom'.
 */
function current(caps){
    let id = Settings.getStr('device_profile') || 'auto'

    if(id === 'auto'){
        let detected = detect(caps)

        Log.log('profile detected:', detected ? detected.id : 'none')

        return detected
    }

    if(id === 'custom') return custom()

    let found = get(id)

    return found || detect(caps)
}

export default {
    list,
    get,
    custom,
    detect,
    current
}
