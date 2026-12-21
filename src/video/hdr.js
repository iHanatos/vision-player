/**
 * Определение HDR / Dolby Vision.
 *
 * Источник данных — результат пробы шлюза. Ядро плагина выкладывает его в
 * window.LampaVisionProbe (формат ответа POST /lv/probe, см. docs/GATEWAY.md):
 *
 *   { video: { color_space, color_transfer,
 *              hdr: { type: 'sdr'|'hdr10'|'hlg'|'dolby_vision',
 *                     dolby_vision: { profile, level, compat_id } } } }
 *
 * Если пробы нет — считаем поток SDR. Никаких других глобальных зависимостей.
 *
 * Синтаксис ES5 (var/function) — старые webOS.
 */

// переводы описания
var TEXT = {
    ru: {
        sdr: 'SDR',
        hdr10: 'HDR10 (PQ)',
        hdr10Plain: 'HDR10',
        hlg: 'HLG',
        dv: 'Dolby Vision профиль {profile}{suffix}',
        compatHdr: ' (совместим с HDR10)',
        compatSdr: ' (совместим с SDR)',
        compatNone: ' (не совместим с HDR10)'
    },
    en: {
        sdr: 'SDR',
        hdr10: 'HDR10 (PQ)',
        hdr10Plain: 'HDR10',
        hlg: 'HLG',
        dv: 'Dolby Vision profile {profile}{suffix}',
        compatHdr: ' (HDR10 compatible)',
        compatSdr: ' (SDR compatible)',
        compatNone: ' (not HDR10 compatible)'
    },
    uk: {
        sdr: 'SDR',
        hdr10: 'HDR10 (PQ)',
        hdr10Plain: 'HDR10',
        hlg: 'HLG',
        dv: 'Dolby Vision профіль {profile}{suffix}',
        compatHdr: ' (сумісно з HDR10)',
        compatSdr: ' (сумісно з SDR)',
        compatNone: ' (не сумісно з HDR10)'
    }
}

var last = null // результат последнего detect()

function sdrResult(){
    return {
        isHdr: false,
        type: 'sdr',
        dvProfile: null,
        dvCompat: null,
        colorSpace: null,
        transfer: null
    }
}

function numOrNull(value){
    if(value === undefined || value === null || value === '') return null

    var num = parseFloat(value)

    if(isNaN(num)) return null

    return num
}

function normalizeType(value){
    var type = String(value === undefined || value === null ? '' : value).toLowerCase()

    if(type === 'dolby_vision' || type === 'dolbyvision' || type === 'dv' || type === 'dovi') return 'dv'
    if(type === 'hdr10' || type === 'hdr' || type === 'pq' || type === 'smpte2084') return 'hdr10'
    if(type === 'hlg' || type === 'arib-std-b67') return 'hlg'

    return 'sdr'
}

/**
 * Проба из глобального окна. Защищённая проверка: без window тоже должно работать.
 */
function getProbe(){
    try{
        if(typeof window === 'undefined') return null

        return window.LampaVisionProbe || null
    }
    catch(e){
        return null
    }
}

/**
 * Разбор пробы в нормализованный вид.
 */
function parse(probe){
    if(!probe || typeof probe !== 'object') return sdrResult()

    var video = probe.video || {}
    var hdr = video.hdr || probe.hdr || {}

    var type = normalizeType(hdr.type || probe.type)

    // тип не задан — пытаемся вывести его из флагов пробы
    if(type === 'sdr'){
        if(hdr.dolby_vision || hdr.dolbyVision) type = 'dv'
        else if(hdr.hdr10 && hdr.hdr10.present) type = 'hdr10'
        else if(hdr.hlg) type = 'hlg'
    }

    var dv = hdr.dolby_vision || hdr.dolbyVision || hdr.dv || {}

    var profile = numOrNull(
        dv.profile !== undefined ? dv.profile :
        (dv.dv_profile !== undefined ? dv.dv_profile :
        (hdr.dv_profile !== undefined ? hdr.dv_profile : probe.dv_profile))
    )

    var compat = numOrNull(
        dv.compat_id !== undefined ? dv.compat_id :
        (dv.compatId !== undefined ? dv.compatId :
        (dv.compat !== undefined ? dv.compat :
        (hdr.dv_compat !== undefined ? hdr.dv_compat : probe.dv_compat)))
    )

    var colorSpace = video.color_space || probe.color_space || null
    var transfer = video.color_transfer || probe.color_transfer || null

    return {
        isHdr: type !== 'sdr',
        type: type,
        dvProfile: profile,
        dvCompat: compat,
        colorSpace: colorSpace,
        transfer: transfer
    }
}

/**
 * Определение HDR/DV по пробе шлюза.
 */
function detect(){
    return new Promise(function(resolve){
        var probe = getProbe()

        if(probe && typeof probe.then === 'function'){
            probe.then(function(data){
                last = parse(data)

                resolve(last)
            }, function(){
                last = sdrResult()

                resolve(last)
            })

            return
        }

        last = parse(probe)

        resolve(last)
    })
}

/**
 * Человекочитаемое описание для HUD.
 * info — результат detect(); если не передан, берётся последний результат.
 * lang — код языка ('ru'|'en'|'uk'), по умолчанию 'ru'.
 */
function describe(info, lang){
    var data = info

    if(!data || typeof data !== 'object'){
        data = last || sdrResult()
    }

    var code = String(lang || 'ru').toLowerCase().slice(0, 2)

    var dict = TEXT[code] || TEXT.ru

    var type = normalizeType(data.type)

    if(type === 'dv'){
        var profile = numOrNull(data.dvProfile)
        var compat = numOrNull(data.dvCompat)

        var name = profile === null ? '—' : String(profile)

        // dv_compat_id: 1 — совместим с HDR10 (профиль 8.1), 2 — совместим с SDR (8.2),
        // 0 — не совместим (8.4)
        if(profile !== null && compat !== null){
            if(compat === 1) name += '.1'
            else if(compat === 2) name += '.2'
            else if(compat === 0) name += '.4'
        }

        var suffix = ''

        if(compat === 1) suffix = dict.compatHdr
        else if(compat === 2) suffix = dict.compatSdr
        else if(compat === 0) suffix = dict.compatNone

        return dict.dv.split('{profile}').join(name).split('{suffix}').join(suffix)
    }

    if(type === 'hdr10'){
        var transfer = data.transfer ? String(data.transfer).toLowerCase() : ''

        if(transfer === 'smpte2084' || transfer === 'pq') return dict.hdr10

        return dict.hdr10Plain
    }

    if(type === 'hlg') return dict.hlg

    return dict.sdr
}

export default {
    detect: detect,
    describe: describe
}
