/**
 * Профили устройств.
 *
 * Каждый профиль описывает, что телевизор умеет декодировать сам,
 * а что придётся отдавать через шлюз транскодирования.
 */

import Settings from '../core/settings.js'
import Log from '../core/log.js'

const PROFILES = [
    {
        id: 'lg_g5',
        title: { ru: 'LG G5 OLED (webOS 3.0, 2016)', en: 'LG G5 OLED (webOS 3.0, 2016)' },
        video: { codec: 'h264', profile: 'high', level: '4.2', maxHeight: 1080, maxFps: 60 },
        audio: { codec: 'aac', channels: 2, allowAc3: true },
        hdr: { mode: 'sdr', maxHeight: 1080 },
        notes: {
            ru: 'Нет Dolby Vision и HDR10, DTS и TrueHD не декодируются',
            en: 'No Dolby Vision or HDR10, DTS and TrueHD are not decoded'
        }
    },
    {
        id: 'lg_webos_2018',
        title: { ru: 'LG webOS 3.x–4.x (2017–2018)', en: 'LG webOS 3.x–4.x (2017–2018)' },
        video: { codec: 'hevc', profile: 'main', level: '5.1', maxHeight: 1080, maxFps: 60 },
        audio: { codec: 'aac', channels: 2, allowAc3: true, allowEac3: true },
        hdr: { mode: 'hdr10', maxHeight: 1080 },
        notes: {
            ru: 'HEVC Main/Main10, HDR10 частично, Dolby Vision нет',
            en: 'HEVC Main/Main10, partial HDR10, no Dolby Vision'
        }
    },
    {
        id: 'lg_webos_2021',
        title: { ru: 'LG webOS 22+ (2021 и новее)', en: 'LG webOS 22+ (2021 and newer)' },
        video: { codec: 'hevc', profile: 'main10', level: '5.1', maxHeight: 2160, maxFps: 60 },
        audio: { codec: 'eac3', channels: 6, allowAc3: true, allowEac3: true },
        hdr: { mode: 'hdr10', maxHeight: 2160 },
        notes: {
            ru: 'HEVC Main10 4K, HDR10, Dolby Vision 5/8.1 в HDR-режиме',
            en: 'HEVC Main10 4K, HDR10, Dolby Vision 5/8.1 in HDR mode'
        }
    },
    {
        id: 'samsung_tizen',
        title: { ru: 'Samsung Tizen', en: 'Samsung Tizen' },
        video: { codec: 'hevc', profile: 'main', level: '5.1', maxHeight: 1080, maxFps: 60 },
        audio: { codec: 'aac', channels: 2, allowAc3: true, allowEac3: true },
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
        audio: { codec: 'aac', channels: 2 },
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
        audio: { codec: 'aac', channels: 2 },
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
            allowEac3: audio === 'eac3'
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
 */
function detect(caps){
    caps = caps || {}

    let userAgent = (caps.userAgent || '').toLowerCase()

    let isWebOS = /webos|web0s/.test(userAgent)
    let isTizen = /tizen/.test(userAgent)

    if(isWebOS){
        if(caps.hevcMain10 && caps.hdr) return get('lg_webos_2021')
        if(caps.hevc) return get('lg_webos_2018')

        return get('lg_g5')
    }

    if(isTizen) return get('samsung_tizen')

    if(caps.hevcMain10) return get('lg_webos_2021')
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
