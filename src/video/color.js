/**
 * Цветокоррекция видео через CSS-фильтр.
 *
 * Значения хранятся в Lampa.Storage под ключами:
 *   lampa_vision_brightness, lampa_vision_contrast, lampa_vision_saturation
 * (строки). Читаем и пишем через window.Lampa.Storage с защитной проверкой:
 * без Lampa модуль работает на значениях по умолчанию и ничего не ломает.
 *
 * Диапазоны: яркость 0.5..1.5, контраст 0.5..1.5, насыщенность 0..2.
 *
 * Синтаксис ES5 (var/function) — старые webOS.
 */

var KEY_BRIGHTNESS = 'lampa_vision_brightness'
var KEY_CONTRAST = 'lampa_vision_contrast'
var KEY_SATURATION = 'lampa_vision_saturation'

var DEFAULTS = { brightness: 1, contrast: 1, saturation: 1 }
var LIMITS = {
    brightness: { min: 0.5, max: 1.5 },
    contrast: { min: 0.5, max: 1.5 },
    saturation: { min: 0, max: 2 }
}

var state = { brightness: 1, contrast: 1, saturation: 1 }
var loaded = false
var videoEl = null

/**
 * Доступ к хранилищу Lampa (может отсутствовать).
 */
function storage(){
    try{
        if(typeof window === 'undefined') return null

        var L = window.Lampa

        if(!L || !L.Storage || typeof L.Storage.get !== 'function') return null

        return L.Storage
    }
    catch(e){
        return null
    }
}

function clamp(value, limits){
    var num = parseFloat(value)

    if(isNaN(num)) return limits.min

    if(num < limits.min) return limits.min
    if(num > limits.max) return limits.max

    return num
}

function readValue(key, fallback){
    var S = storage()

    if(!S) return fallback

    var raw = null

    try{ raw = S.get(key, String(fallback)) }
    catch(e){ return fallback }

    var num = parseFloat(raw)

    if(isNaN(num)) return fallback

    return num
}

function writeValue(key, value){
    var S = storage()

    if(!S) return

    try{ S.set(key, String(value)) }
    catch(e){}
}

/**
 * Прочитать сохранённые значения.
 */
function load(){
    state.brightness = clamp(readValue(KEY_BRIGHTNESS, DEFAULTS.brightness), LIMITS.brightness)
    state.contrast = clamp(readValue(KEY_CONTRAST, DEFAULTS.contrast), LIMITS.contrast)
    state.saturation = clamp(readValue(KEY_SATURATION, DEFAULTS.saturation), LIMITS.saturation)

    loaded = true

    return state
}

/**
 * Применить фильтр к элементу.
 */
function applyFilter(){
    if(!videoEl) return

    // значения по умолчанию — фильтр не нужен (на ТВ лишний слой GPU только мешает)
    if(state.brightness === 1 && state.contrast === 1 && state.saturation === 1){
        try{ videoEl.style.filter = '' }catch(e){}
        try{ videoEl.style.webkitFilter = '' }catch(e){}

        return
    }

    var filter = 'brightness(' + state.brightness + ') contrast(' + state.contrast + ') saturate(' + state.saturation + ')'

    try{ videoEl.style.filter = filter }catch(e){}
    try{ videoEl.style.webkitFilter = filter }catch(e){}
}

/**
 * Применить сохранённые значения к элементу видео.
 * Ссылка на элемент запоминается, чтобы можно было применить повторно.
 */
function apply(el){
    if(el) videoEl = el

    if(!loaded) load()

    applyFilter()
}

function setBrightness(value){
    state.brightness = clamp(value, LIMITS.brightness)

    writeValue(KEY_BRIGHTNESS, state.brightness)

    applyFilter()
}

function setContrast(value){
    state.contrast = clamp(value, LIMITS.contrast)

    writeValue(KEY_CONTRAST, state.contrast)

    applyFilter()
}

function setSaturation(value){
    state.saturation = clamp(value, LIMITS.saturation)

    writeValue(KEY_SATURATION, state.saturation)

    applyFilter()
}

function reset(){
    state.brightness = DEFAULTS.brightness
    state.contrast = DEFAULTS.contrast
    state.saturation = DEFAULTS.saturation

    writeValue(KEY_BRIGHTNESS, state.brightness)
    writeValue(KEY_CONTRAST, state.contrast)
    writeValue(KEY_SATURATION, state.saturation)

    applyFilter()
}

function getState(){
    if(!loaded) load()

    return {
        brightness: state.brightness,
        contrast: state.contrast,
        saturation: state.saturation
    }
}

export default {
    apply: apply,
    setBrightness: setBrightness,
    setContrast: setContrast,
    setSaturation: setSaturation,
    reset: reset,
    getState: getState
}
