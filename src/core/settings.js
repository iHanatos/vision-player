/**
 * Настройки плагина.
 *
 * Все ключи хранятся в Lampa.Storage с префиксом lampa_vision_.
 * Значения приводятся к типу, заданному в DEFAULTS, независимо от того,
 * как именно Lampa.Storage их сериализовал.
 */

import Log from './log.js'

const PREFIX = 'lampa_vision_'

const DEFAULTS = {
    // общее
    enabled: true,
    debug: false,

    // шлюз транскодирования
    gateway_url: '',
    gateway_local_url: 'http://127.0.0.1:8090',
    gateway_auto_local: true,
    gateway_token: '',
    torrserver_gateway_host: '',

    // торренты
    torrents_enabled: true,
    seek_restart: true,

    // режим работы
    mode: 'auto',
    device_profile: 'auto',

    // пользовательский профиль
    custom_video_codec: 'h264',
    custom_max_height: '1080p',
    custom_audio_codec: 'aac',
    custom_audio_channels: 'stereo',
    custom_hdr_mode: 'auto',

    // звук
    normalize_audio: false,
    normalize_lufs: '-16',
    normalize_true_peak: '-1.5',
    browser_normalize: true,
    browser_normalize_amount: '0.5',

    // оформление
    skin: 'vision',
    hud_visible: true,
    hud_show_info: true,

    // субтитры
    subs_enabled: true,
    subs_engine: 'lampa',
    subs_font_size: '100',
    subs_color: '#ffffff',
    subs_outline: '#000000',
    subs_background: 'transparent',
    subs_position: 'bottom',
    subs_opacity: '1',

    // видео
    hdr_pass_through: false,
    tone_map: 'hable',
    brightness: '1',
    contrast: '1',
    saturation: '1',

    // прочее
    preload_seconds: '2',
    retry_count: '3'
}

let cache    = {}
let listeners = {}

function storageKey(key){
    return PREFIX + key
}

function serialize(value){
    if(typeof value === 'boolean') return value ? 'true' : 'false'

    if(typeof value === 'object' && value !== null) return JSON.stringify(value)

    return value === undefined || value === null ? '' : String(value)
}

function coerce(key, value){
    let def = DEFAULTS[key]

    if(typeof def === 'boolean'){
        if(typeof value === 'boolean') return value
        if(value === 'true' || value === 1 || value === '1') return true
        if(value === 'false' || value === 0 || value === '0') return false

        return def
    }

    if(typeof def === 'number'){
        let num = Number(value)

        return isNaN(num) ? def : num
    }

    if(typeof def === 'object' && def !== null){
        if(typeof value === 'object' && value !== null) return value

        try{ return JSON.parse(value) }
        catch(e){ return def }
    }

    if(value === undefined || value === null) return def

    return String(value)
}

function readRaw(key){
    let L = window.Lampa

    if(!L || !L.Storage) return DEFAULTS[key]

    try{
        return L.Storage.get(storageKey(key), serialize(DEFAULTS[key]))
    }
    catch(e){
        Log.error('settings read fail:', key, e)

        return DEFAULTS[key]
    }
}

function init(){
    cache = {}
}

/**
 * Перечитать значение из хранилища без записи обратно.
 * Используется, когда настройку изменили через интерфейс Lampa.
 */
function refresh(key){
    let old = get(key)

    let value = coerce(key, readRaw(key))

    if(old === value) return value

    cache[key] = value

    if(listeners[key]){
        listeners[key].forEach(cb=>{
            try{ cb(value, old) }
            catch(e){ Log.error('settings listener fail:', key, e) }
        })
    }

    return value
}

function get(key, fallback){
    if(Object.prototype.hasOwnProperty.call(cache, key)) return cache[key]

    let value = coerce(key, readRaw(key))

    cache[key] = value

    if(fallback !== undefined && (value === '' || value === undefined || value === null)) return fallback

    return value
}

function set(key, value){
    let old = get(key)

    let typed = coerce(key, value)

    cache[key] = typed

    let L = window.Lampa

    if(L && L.Storage){
        try{ L.Storage.set(storageKey(key), serialize(typed)) }
        catch(e){ Log.error('settings write fail:', key, e) }
    }

    if(old !== typed && listeners[key]){
        listeners[key].forEach(cb=>{
            try{ cb(typed, old) }
            catch(e){ Log.error('settings listener fail:', key, e) }
        })
    }

    return typed
}

function onChange(key, cb){
    if(!listeners[key]) listeners[key] = []

    listeners[key].push(cb)

    return ()=>{
        let list = listeners[key] || []

        let index = list.indexOf(cb)

        if(index >= 0) list.splice(index, 1)
    }
}

function all(){
    let result = {}

    Object.keys(DEFAULTS).forEach(key=>{
        result[key] = get(key)
    })

    return result
}

function reset(){
    Object.keys(DEFAULTS).forEach(key=>{
        set(key, DEFAULTS[key])
    })
}

function getBool(key){
    return !!get(key)
}

function getInt(key){
    let value = Number(get(key))

    return isNaN(value) ? 0 : Math.round(value)
}

function getStr(key){
    let value = get(key)

    return value === undefined || value === null ? '' : String(value)
}

export default {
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
}
