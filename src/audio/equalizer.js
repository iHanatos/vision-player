/**
 * 10-полосный эквалайзер на WebAudio.
 *
 * Цепочка: MediaElementAudioSourceNode → eq[0] → eq[1] → … → eq[9] → (нормализатор) → destination
 *
 * Согласование с normalizer.js:
 *  - Источник — общий: videoEl.__lampaVisionSource. Если источник уже создан
 *    (например, эквалайзером подключился первым), он ПЕРЕИСПОЛЬЗУЕТСЯ, второй раз
 *    createMediaElementSource() не вызывается (иначе InvalidStateError).
 *  - Контекст и узлы хранятся в общем состоянии элемента videoEl.__lampaVisionAudio,
 *    поэтому оба модуля всегда работают в одном AudioContext.
 *  - Если цепочка нормализатора уже собрана, эквалайзер встраивается ПЕРЕД ней:
 *    source → eq → нормализатор. Если нормализатора нет — eq → destination.
 *  - Полосы с частотой выше/равной половине частоты дискретизации (nyquist)
 *    не создаются вовсе: createBiquadFilter() на такой частоте бросает исключение.
 *    getBands() при этом всегда возвращает 10 значений.
 *
 * Синтаксис ES5 (var/function) — старые webOS.
 */

// частоты полос, Гц
var FREQS = [60, 170, 310, 600, 1000, 3000, 6000, 12000, 14000, 16000]
// добротность фильтров
var QS = [1.0, 1.0, 1.1, 1.1, 1.1, 1.2, 1.2, 1.3, 1.4, 1.4]
// пределы усиления полосы, дБ
var MIN_GAIN = -12
var MAX_GAIN = 12

var bands = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] // усиления всех 10 полос
var current = null   // общее состояние элемента (videoEl.__lampaVisionAudio)
var el = null         // текущий элемент

/**
 * Общее состояние аудио на элементе — то же, что использует normalizer.js.
 */
function stateFor(video){
    var st = video.__lampaVisionAudio

    if(!st){
        st = { context: null, source: null, eq: null, norm: null, el: null }

        try{ video.__lampaVisionAudio = st }
        catch(e){}
    }

    st.el = video

    return st
}

/**
 * Контекст — общий с normalizer.js: источник медиаэлемента работает только
 * в одном AudioContext.
 */
function getContext(video){
    var st = stateFor(video)

    if(st.context) return st.context

    var Ctor = null

    try{
        Ctor = (typeof window !== 'undefined') ? (window.AudioContext || window.webkitAudioContext) : null
    }
    catch(e){}

    if(!Ctor) return null

    try{ st.context = new Ctor() }
    catch(e){ st.context = null }

    return st.context
}

/**
 * Пересобрать путь сигнала: source → [eq] → [нормализатор] → destination.
 *
 * Логика намеренно одинакова в normalizer.js и equalizer.js: модули независимы,
 * но строят общий граф по общему состоянию на элементе.
 */
function rebuild(st){
    if(!st || !st.context || !st.source) return

    var src = st.source

    try{ src.disconnect() }catch(e){}

    if(st.eq && st.eq.nodes){
        for(var i = 0; i < st.eq.nodes.length; i++){
            try{ st.eq.nodes[i].disconnect() }catch(e){}
        }
    }

    var head = src
    var eqOn = st.eq && st.eq.active && st.eq.nodes && st.eq.nodes.length

    if(eqOn){
        for(var j = 0; j < st.eq.nodes.length; j++){
            try{ head.connect(st.eq.nodes[j]) }catch(e){}

            head = st.eq.nodes[j]
        }
    }

    if(st.norm && st.norm.input){
        try{ head.connect(st.norm.input) }catch(e){}
    }
    else{
        try{ head.connect(st.context.destination) }catch(e){}
    }

    // Публичная точка входа в цепочку: сюда подключается следующий модуль.
    // При наличии нормализатора это вход его цепочки, иначе — вход eq-цепочки.
    var destination = null

    if(st.norm && st.norm.input) destination = st.norm.input
    else if(eqOn) destination = st.eq.nodes[0]
    else destination = src

    if(st.el){
        try{ st.el.__lampaVisionDestination = destination }catch(e){}
    }
}

/**
 * Тип фильтра 'peaking'. В старом webkit — числовая константа.
 */
function setPeaking(node){
    try{ node.type = 'peaking' }
    catch(e){}

    if(node.type !== 'peaking'){
        if(typeof node.PEAKING === 'number'){
            try{ node.type = node.PEAKING }
            catch(e){}
        }
    }

    return node.type === 'peaking'
}

/**
 * Создать узлы полос. Полосы с частотой >= sampleRate/2 пропускаются:
 * такой фильтр движок создать не даст.
 */
function buildNodes(ctx){
    var nodes = []
    var slots = []

    var nyquist = ctx.sampleRate / 2

    for(var i = 0; i < FREQS.length; i++){
        var freq = FREQS[i]

        slots.push(null)

        if(freq >= nyquist) continue

        var node = null

        try{
            node = ctx.createBiquadFilter()

            if(!setPeaking(node)){
                node = null
            }
            else{
                node.frequency.value = freq
                node.Q.value = QS[i]
                node.gain.value = bands[i]
            }
        }
        catch(e){
            node = null
        }

        if(!node) continue

        nodes.push(node)

        slots[i] = node
    }

    return { nodes: nodes, slots: slots }
}

/**
 * Плавно выставить усиление полосы (без ступенек).
 */
function applyBandGain(node, value){
    if(!node || !node.gain) return

    try{
        if(typeof node.gain.setTargetAtTime === 'function' && current && current.context){
            node.gain.setTargetAtTime(value, current.context.currentTime, 0.02)
        }
        else{
            node.gain.value = value
        }
    }
    catch(e){
        try{ node.gain.value = value }
        catch(e2){}
    }
}

function init(){
    for(var i = 0; i < bands.length; i++){
        bands[i] = 0
    }

    applyAll()
}

function applyAll(){
    if(!current || !current.eq || !current.eq.slots) return

    for(var i = 0; i < bands.length; i++){
        var node = current.eq.slots[i]

        if(node) applyBandGain(node, bands[i])
    }
}

function attach(videoEl){
    if(!videoEl) return

    var st = stateFor(videoEl)

    var ctx = getContext(videoEl)

    if(!ctx) return // WebAudio недоступен — модуль молча выключается

    var source = videoEl.__lampaVisionSource

    if(!source){
        try{
            source = ctx.createMediaElementSource(videoEl)
        }
        catch(e){
            // InvalidStateError или нет поддержки — молча выключаемся
            return
        }

        try{ videoEl.__lampaVisionSource = source }
        catch(e){}
    }

    st.source = source

    // узлы создаются один раз на контекст и дальше переиспользуются
    if(!st.eq || st.eq.context !== ctx){
        var built = buildNodes(ctx)

        st.eq = {
            context: ctx,
            nodes: built.nodes,
            slots: built.slots,
            tail: built.nodes.length ? built.nodes[built.nodes.length - 1] : null,
            active: true
        }
    }

    st.eq.active = true

    current = st
    el = videoEl

    rebuild(st)

    applyAll()
}

/**
 * Эквалайзер убирается из цепочки, звук при этом не пропадает:
 * цепочка пересобирается в обход полос. Настройки полос сохраняются,
 * повторный attach() вернёт их.
 */
function detach(){
    if(current && current.eq){
        current.eq.active = false

        rebuild(current)
    }
}

function setBand(index, gainDb){
    var i = parseInt(index, 10)

    if(isNaN(i)) return

    if(i < 0) i = 0
    if(i > FREQS.length - 1) i = FREQS.length - 1

    var gain = parseFloat(gainDb)

    if(isNaN(gain)) gain = 0

    if(gain < MIN_GAIN) gain = MIN_GAIN
    if(gain > MAX_GAIN) gain = MAX_GAIN

    bands[i] = gain

    var node = null

    if(current && current.eq && current.eq.slots) node = current.eq.slots[i]

    if(node) applyBandGain(node, gain)
}

function getBands(){
    return bands.slice()
}

function reset(){
    for(var i = 0; i < bands.length; i++){
        bands[i] = 0
    }

    applyAll()
}

export default {
    init: init,
    attach: attach,
    detach: detach,
    setBand: setBand,
    getBands: getBands,
    reset: reset,
    FREQS: FREQS
}
