/**
 * Нормализация громкости в браузере через WebAudio.
 *
 * Цепочка:
 *   MediaElementAudioSourceNode → AnalyserNode (RMS) → DynamicsCompressorNode (лимитер)
 *   → GainNode (срез makeup gain компрессора) → GainNode (нормализация) → destination
 *
 * Ключевые ограничения и принятые решения:
 *  - createMediaElementSource() для одного элемента можно вызвать ТОЛЬКО ОДИН РАЗ
 *    (второй вызов бросает InvalidStateError). Поэтому источник хранится на самом
 *    элементе: videoEl.__lampaVisionSource. Повторный attach() переиспользует его,
 *    а не создаёт заново.
 *  - Как только MediaElementAudioSourceNode создан, элемент сам звук НЕ выводит —
 *    звук идёт ТОЛЬКО через граф. Поэтому detach() НЕ обрывает цепочку (иначе пропадёт
 *    звук), а выставляет gain = 1 и снимает эффект нормализации.
 *    Полное уничтожение — отдельный метод destroy(): он убирает цепочку нормализатора
 *    из графа и пересобирает путь так, чтобы звук снова шёл (source → [eq] → destination).
 *  - Нет WebAudio или createMediaElementSource бросил — модуль молча выключается
 *    (isActive() → false), звук не ломается.
 *  - AudioContext создаётся НЕ в init(), а при первом attach(): на ТВ из-за
 *    автоплей-политик контекст может стартовать в состоянии suspended, и раннее
 *    создание только зря расходует ресурсы.
 *
 * Синтаксис ES5 (var/function) — старые webOS.
 */

// целевой уровень RMS (~-15 дБFS)
var TARGET_RMS = 0.18
// ниже этого уровня считаем тишиной и НЕ усиливаем
var SILENCE_RMS = 0.005
// пределы коррекции
var MAX_GAIN = 4    // +12 дБ
var MIN_GAIN = 0.85 // максимальный срез при слишком громком сигнале
// «заметно» отличается от цели: ниже 15% / выше 20%
var LOW_BAND = 0.85
var HIGH_BAND = 1.2
// экспоненциальное сглаживание (не дёргается между кадрами)
var LEVEL_SMOOTH = 0.15
var GAIN_SMOOTH = 0.08
// анализ не чаще 20 раз в секунду
var UPDATE_MS = 50
// значение по умолчанию (ядро переопределяет через setEnabled/setAmount)
var DEFAULT_AMOUNT = 0.5

var enabled = true
var amount = DEFAULT_AMOUNT

var chain = null      // { state, context, source, analyser, compressor, trim, gain }
var level = 0         // сглаженный RMS 0..1 (для HUD)
var gainValue = 1
var appliedGain = 1
var buffer = null
var lastUpdate = 0
var rafId = null
var timerId = null

function now(){
    try{
        if(typeof window !== 'undefined' && window.performance && window.performance.now) return window.performance.now()
    }
    catch(e){}

    return Date.now()
}

/**
 * Общее состояние аудио на элементе. Его используют оба модуля (normalizer/equalizer),
 * поэтому источник и контекст у них всегда одни и те же.
 */
function stateFor(el){
    var st = el.__lampaVisionAudio

    if(!st){
        st = { context: null, source: null, eq: null, norm: null, el: null }

        try{ el.__lampaVisionAudio = st }
        catch(e){}
    }

    st.el = el

    return st
}

/**
 * Контекст живёт в состоянии элемента: MediaElementSource может работать только
 * в одном AudioContext, а AudioContext можно создать для элемента один раз.
 */
function getContext(el){
    var st = stateFor(el)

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
 * но строят общий граф по общему состоянию на элементе. Пересборка идемпотентна:
 * старые соединения снимаются, лишних путей (двойного звука) не остаётся.
 */
function rebuild(st){
    if(!st || !st.context || !st.source) return

    var src = st.source

    // разрываем только те соединения, которые строим сами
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
 * Собрать цепочку нормализатора. Хвост (gain) всегда подключён к destination:
 * разрыв звука здесь недопустим.
 */
function buildChain(ctx){
    var analyser = null

    try{ analyser = ctx.createAnalyser() }
    catch(e){ return null }

    if(!analyser) return null

    try{ analyser.fftSize = 2048 }
    catch(e){
        try{ analyser.fftSize = 1024 }
        catch(e2){}
    }

    try{ analyser.smoothingTimeConstant = 0 }
    catch(e){}

    var head = analyser
    var compressor = null

    // лимитер: громкие пики не должны хрипеть после подъёма тихих фрагментов
    try{
        compressor = ctx.createDynamicsCompressor()

        compressor.threshold.value = -3
        compressor.knee.value = 3
        compressor.ratio.value = 20
        compressor.attack.value = 0.003
        compressor.release.value = 0.25

        head.connect(compressor)

        head = compressor
    }
    catch(e){ compressor = null }

    // Компрессор по спецификации добавляет makeup gain (~+1.2 дБ при этих параметрах),
    // его срезаем, чтобы лимитер не менял общую громкость.
    var trim = null

    try{
        trim = ctx.createGain()

        trim.gain.value = 0.871

        head.connect(trim)

        head = trim
    }
    catch(e){ trim = null }

    var gain = null

    try{
        gain = ctx.createGain()

        gain.gain.value = 1

        head.connect(gain)
    }
    catch(e){ return null }

    try{ gain.connect(ctx.destination) }
    catch(e){}

    return { context: ctx, input: analyser, compressor: compressor, trim: trim, gain: gain }
}

/**
 * RMS по getFloatTimeDomainData.
 */
function measure(analyser){
    if(!analyser) return 0

    var size = analyser.fftSize || 2048

    if(!buffer || buffer.length !== size){
        try{ buffer = new Float32Array(size) }
        catch(e){ return 0 }
    }

    try{ analyser.getFloatTimeDomainData(buffer) }
    catch(e){ return 0 }

    var sum = 0

    for(var i = 0; i < buffer.length; i++){
        var v = buffer[i]

        sum += v * v
    }

    return Math.sqrt(sum / buffer.length)
}

/**
 * Плавно выставить усиление (без ступенек — иначе слышен треск).
 */
function applyGain(value){
    if(!chain || !chain.gain || !chain.gain.gain) return

    if(Math.abs(value - appliedGain) < 0.002) return

    appliedGain = value

    var param = chain.gain.gain

    try{
        if(typeof param.setTargetAtTime === 'function'){
            param.setTargetAtTime(value, chain.context.currentTime, 0.03)
        }
        else{
            param.value = value
        }
    }
    catch(e){
        try{ param.value = value }
        catch(e2){}
    }
}

/**
 * Основной цикл: измерение → сглаживание → коррекция усиления.
 */
function update(){
    if(!chain) return

    var rms = measure(chain.analyser)

    // экспоненциальное сглаживание уровня: полоска в HUD не дёргается между кадрами
    level = level + (rms - level) * LEVEL_SMOOTH

    if(level < 0) level = 0
    if(level > 1) level = 1

    if(!enabled || amount <= 0 || rms < SILENCE_RMS){
        // тишину не усиливаем
        applyGain(1)

        return
    }

    var ideal = 1

    if(rms < TARGET_RMS * LOW_BAND){
        // заметно тише цели — поднимаем (до предела)
        ideal = TARGET_RMS / rms

        if(ideal > MAX_GAIN) ideal = MAX_GAIN
    }
    else if(rms > TARGET_RMS * HIGH_BAND){
        // громче цели — слегка срезаем, остальное делает лимитер
        ideal = TARGET_RMS / rms

        if(ideal < MIN_GAIN) ideal = MIN_GAIN
    }

    // сила нормализации: 0 — не трогаем громкость, 1 — полная коррекция
    var target = 1 + (ideal - 1) * amount

    gainValue = gainValue + (target - gainValue) * GAIN_SMOOTH

    applyGain(gainValue)
}

function tick(){
    if(rafId !== null) rafId = null

    if(!chain) return

    var stamp = now()

    if(stamp - lastUpdate >= UPDATE_MS){
        lastUpdate = stamp

        update()
    }

    schedule()
}

function schedule(){
    if(!chain) return

    if(typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function'){
        if(rafId === null) rafId = window.requestAnimationFrame(tick)
    }
    else{
        if(timerId === null) timerId = setInterval(tick, UPDATE_MS)
    }
}

function stopLoop(){
    if(rafId !== null){
        try{
            if(typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') window.cancelAnimationFrame(rafId)
        }
        catch(e){}

        rafId = null
    }

    if(timerId !== null){
        clearInterval(timerId)

        timerId = null
    }
}

function startLoop(){
    stopLoop()

    lastUpdate = 0

    schedule()
}

/**
 * Контекст может стартовать suspended (политика автоплека) — просим продолжить.
 */
function resume(ctx){
    if(!ctx || typeof ctx.resume !== 'function') return

    try{
        var result = ctx.resume()

        if(result && typeof result.catch === 'function'){
            result.catch(function(){})
        }
    }
    catch(e){}
}

function init(){
    enabled = true
    amount = DEFAULT_AMOUNT

    level = 0
    gainValue = 1
    appliedGain = 1
}

function attach(videoEl){
    if(!videoEl) return

    var st = stateFor(videoEl)

    // уже привязаны к этому элементу — просто пересобираем граф
    if(chain && chain.el === videoEl){
        rebuild(chain.state)

        startLoop()

        return
    }

    var ctx = getContext(videoEl)

    if(!ctx) return // WebAudio недоступен — молча выключаемся

    var source = videoEl.__lampaVisionSource

    if(!source){
        try{
            source = ctx.createMediaElementSource(videoEl)
        }
        catch(e){
            // InvalidStateError или нет поддержки — модуль выключается, звук не трогаем
            return
        }

        try{ videoEl.__lampaVisionSource = source }
        catch(e){}
    }

    st.source = source

    if(!st.norm || st.norm.context !== ctx){
        st.norm = buildChain(ctx)
    }

    if(!st.norm) return

    chain = {
        el: videoEl,
        state: st,
        context: ctx,
        source: source,
        analyser: st.norm.input,
        compressor: st.norm.compressor,
        trim: st.norm.trim,
        gain: st.norm.gain
    }

    gainValue = 1
    appliedGain = 1

    try{ chain.gain.gain.value = 1 }catch(e){}

    rebuild(st)

    startLoop()

    resume(ctx)
}

/**
 * Звук не обрываем: gain = 1 и эффект нормализации снят.
 * Полное уничтожение — destroy().
 */
function detach(){
    stopLoop()

    enabled = false

    gainValue = 1
    appliedGain = 0

    if(chain && chain.gain){
        try{ chain.gain.gain.value = 1 }catch(e){}
    }

    chain = null

    level = 0
}

function destroy(){
    stopLoop()

    var st = chain ? chain.state : null

    if(st && st.norm){
        var norm = st.norm

        try{ norm.input.disconnect() }catch(e){}

        if(norm.compressor){
            try{ norm.compressor.disconnect() }catch(e){}
        }

        if(norm.trim){
            try{ norm.trim.disconnect() }catch(e){}
        }

        if(norm.gain){
            try{ norm.gain.gain.value = 1 }catch(e){}
            try{ norm.gain.disconnect() }catch(e){}
        }

        st.norm = null
    }

    chain = null

    enabled = false
    level = 0
    gainValue = 1
    appliedGain = 1

    // источник остаётся жить: элемент уже не умеет звучать сам, звук идёт через граф
    if(st) rebuild(st)
}

function setEnabled(on){
    enabled = !!on

    if(!enabled){
        gainValue = 1

        applyGain(1)
    }
}

function setAmount(value){
    var num = parseFloat(value)

    if(isNaN(num)) num = 0

    if(num < 0) num = 0
    if(num > 1) num = 1

    amount = num

    if(!amount) applyGain(1)
}

function isActive(){
    return !!chain && enabled && amount > 0
}

function getLevel(){
    return level
}

export default {
    init: init,
    attach: attach,
    detach: detach,
    destroy: destroy,
    setEnabled: setEnabled,
    setAmount: setAmount,
    isActive: isActive,
    getLevel: getLevel
}
