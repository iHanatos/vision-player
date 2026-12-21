/**
 * Рендер субтитров Lampa Vision.
 *
 * Свой DOM-оверлей поверх видео (без <track>): div.lv-subs → div.lv-subs__line → div.lv-subs__text.
 * Позиция — классами .lv-subs--bottom / .lv-subs--top / .lv-subs--center.
 * Модуль ничего не знает про Lampa: работает только с DOM.
 */

const POSITIONS = ['bottom', 'top', 'center']

// отступ оверлея от края, пока позицию размещает сам рендерер
const POSITION_MARGIN = 'clamp(3em, 8vh, 8em)'

const DEFAULT_STYLE = {
    fontSize: 100,        // % от базового размера
    color: '#ffffff',
    outline: '#000000',
    background: 'transparent',
    position: 'bottom',
    opacity: 1
}

let root = null            // div.lv-subs
let parent = null          // узел, куда вставлен root
let cues = []              // активные реплики
let shift = 0              // сдвиг времени, сек (положительное = позже)
let style = copyStyle(DEFAULT_STYLE)
let currentIndex = -1      // индекс показанной реплики
let cursor = 0             // указатель поиска реплики
let cuePosition = null     // позиция, заданная тегом \an в реплике
let videoEl = null
let onTimeUpdate = null
let useFallbackLayout = false
let positionSigs = null

// --- DOM-помощники ---

function jquery(){
    return (typeof window !== 'undefined' && window.$) ? window.$ : null
}

function findFirst(selectors){
    let $ = jquery()

    if($){
        for(let i = 0; i < selectors.length; i++){
            let found = $(selectors[i])
            if(found && found.length) return found[0]
        }

        return null
    }

    if(typeof document === 'undefined') return null

    for(let i = 0; i < selectors.length; i++){
        let el = document.querySelector(selectors[i])
        if(el) return el
    }

    return null
}

/**
 * Привести аргумент к DOM-узлу (принимаем HTMLElement или jQuery-объект).
 */
function toElement(value){
    if(!value) return null
    if(value.nodeType === 1) return value

    if(typeof value.length === 'number' && value[0] && value[0].nodeType === 1) return value[0]

    if(typeof value.get === 'function'){
        let el = value.get(0)
        if(el && el.nodeType === 1) return el
    }

    return null
}

function computedStyle(el){
    try{
        if(typeof window === 'undefined' || !window.getComputedStyle) return null
        return window.getComputedStyle(el)
    }
    catch(e){
        return null
    }
}

function escapeHtml(text){
    return String(text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
}

function normalizePosition(value){
    let pos = String(value || '').toLowerCase()

    return POSITIONS.indexOf(pos) >= 0 ? pos : 'bottom'
}

/**
 * Копия настроек стиля (без Object.assign — старые webOS).
 */
function copyStyle(source){
    let out = {}

    for(let key in source){
        if(source.hasOwnProperty(key)) out[key] = source[key]
    }

    return out
}

/**
 * Тень-обводка текста (старые webOS не знают -webkit-text-stroke).
 */
function outlineShadow(color, alpha){
    if(!color || color === 'transparent' || color === 'none') return 'none'

    let c = color

    if(alpha !== undefined && alpha !== null && alpha < 1) c = withAlpha(color, alpha)

    return '0 2px 1px ' + c + ', 0 -2px 1px ' + c + ', -2px 1px 0 ' + c + ', 2px 0 0 ' + c +
        ', -1px -1px 0 ' + c + ', 1px 1px 0 ' + c + ', -1px 1px 0 ' + c + ', 1px -1px 0 ' + c
}

/**
 * #rrggbb + прозрачность → rgba().
 */
function withAlpha(color, alpha){
    let m = /^#([0-9a-fA-F]{6})$/.exec(String(color))

    if(!m) return color

    let value = parseInt(m[1], 16)

    return 'rgba(' + ((value >> 16) & 255) + ',' + ((value >> 8) & 255) + ',' + (value & 255) + ',' + alpha + ')'
}

/**
 * Базовый размер шрифта элемента в px (по CSS, до применения нашего масштаба).
 */
function measureFont(el){
    let cs = computedStyle(el)

    if(!cs || !cs.fontSize || cs.fontSize.indexOf('px') < 0) return 0

    let value = parseFloat(cs.fontSize)

    return (isFinite(value) && value > 0) ? value : 0
}

// --- состояние ---

function applyPositionClass(){
    if(!root) return

    let pos = cuePosition ? cuePosition : normalizePosition(style.position)

    root.className = 'lv-subs lv-subs--' + pos

    applyPositionLayout()
}

function applyContainerStyle(){
    if(!root) return

    let opacity = parseFloat(style.opacity)

    if(isFinite(opacity) && opacity >= 0 && opacity <= 1) root.style.opacity = String(opacity)

    root.style.pointerEvents = 'none'
}

/**
 * Если CSS не задаёт позиционирование оверлея — включаем собственный минимальный макет.
 */
function ensureLayout(){
    if(!root) return

    let cs = computedStyle(root)
    let position = cs && cs.position ? cs.position : ''

    useFallbackLayout = !position || position === 'static'

    if(!useFallbackLayout) return

    root.style.position = 'fixed'
    root.style.left = '0'
    root.style.top = '0'
    root.style.width = '100%'
    root.style.height = '100%'
    root.style.overflow = 'hidden'
    root.style.textAlign = 'center'
}

/**
 * Отпечаток раскладки для класса позиции: нужно понять, размещает ли CSS
 * позиции сам — тогда управление отдаём CSS и ничего не ставим инлайном.
 */
function positionSignature(){
    let cs = computedStyle(root)

    if(!cs) return ''

    return [cs.top, cs.bottom, cs.height, cs.alignItems, cs.justifyContent,
        cs.flexDirection, cs.transform].join('|')
}

function cssHandlesPosition(pos){
    if(!root) return false

    if(!positionSigs){
        let saved = root.className
        let names = ['bottom', 'top', 'center']

        positionSigs = {}

        for(let i = 0; i < names.length; i++){
            root.className = 'lv-subs lv-subs--' + names[i]
            positionSigs[names[i]] = positionSignature()
        }

        root.className = saved
    }

    return positionSigs[pos] !== positionSigs.bottom
}

/**
 * Позиция bottom/top/center. Основной механизм — класс .lv-subs--*,
 * но пока в CSS нет правил под эти классы, размещаем оверлей сами.
 */
function applyPositionLayout(){
    if(!root) return

    // сбрасываем прошлые значения — замер должен отражать чистый CSS
    root.style.top = ''
    root.style.bottom = ''
    root.style.transform = ''

    let pos = cuePosition ? cuePosition : normalizePosition(style.position)

    if(cssHandlesPosition(pos)) return

    if(pos === 'top'){
        root.style.bottom = 'auto'
        root.style.top = POSITION_MARGIN
    }
    else if(pos === 'center'){
        root.style.bottom = 'auto'
        root.style.top = '50%'
        root.style.transform = 'translateY(-50%)'
    }
    else{
        root.style.top = 'auto'
    }
}

/**
 * Строки реплики кладём друг под другом (в CSS .lv-subs__text бывает inline-block).
 */
function applyLineLayout(line){
    if(!line) return

    let cs = computedStyle(line)
    let display = cs && cs.display ? cs.display : ''

    if(display !== 'flex' && display !== 'inline-flex' && display !== 'grid'){
        line.style.display = 'flex'
        line.style.flexDirection = 'column'
        line.style.alignItems = 'center'
    }

    if(!useFallbackLayout) return

    line.style.position = 'absolute'
    line.style.left = '0'
    line.style.right = '0'
    line.style.textAlign = 'center'

    let pos = cuePosition ? cuePosition : normalizePosition(style.position)

    if(pos === 'top'){
        line.style.top = '4%'
        line.style.bottom = 'auto'
        line.style.transform = 'none'
    }
    else if(pos === 'center'){
        line.style.top = '50%'
        line.style.bottom = 'auto'
        line.style.transform = 'translateY(-50%)'
    }
    else{
        line.style.bottom = '4%'
        line.style.top = 'auto'
        line.style.transform = 'none'
    }
}

// --- рендер реплики ---

function clearLines(){
    if(!root) return

    while(root.firstChild) root.removeChild(root.firstChild)
}

function applyTextStyle(el, cue){
    let cueStyle = cue.style || {}

    // цвет
    let color = style.color

    if(cueStyle.primary) color = cueStyle.primary

    if(color && color !== 'transparent') el.style.color = color

    // обводка
    let outline = style.outline

    if(cueStyle.outline) outline = cueStyle.outline

    el.style.textShadow = outlineShadow(outline, cueStyle.outlineAlpha)

    // фон
    let background = style.background

    el.style.backgroundColor = (background && background !== 'transparent' && background !== 'none')
        ? background
        : 'transparent'

    // начертание — только если формат его задал
    if(cueStyle.bold !== undefined) el.style.fontWeight = cueStyle.bold ? 'bold' : 'normal'
    if(cueStyle.italic !== undefined) el.style.fontStyle = cueStyle.italic ? 'italic' : 'normal'

    // размер шрифта: % от базового
    applyFontSize(el)
}

function applyFontSize(el){
    let scale = parseFloat(style.fontSize)

    if(!isFinite(scale) || scale <= 0) scale = 100

    scale = scale / 100

    if(scale === 1){
        el.style.fontSize = ''
        return
    }

    let base = measureFont(el)

    if(base > 0) el.style.fontSize = (base * scale) + 'px'
}

/**
 * Позиция реплики по тегу \an (8-9 — верх, 4-6 — центр, остальное — низ).
 */
function positionFromAlign(align){
    let value = parseInt(align, 10)

    if(isNaN(value)) return null
    if(value === 8 || value === 9) return 'top'
    if(value >= 4 && value <= 6) return 'center'

    return null
}

function renderCue(cue){
    if(!root || !cue) return

    clearLines()

    let line = document.createElement('div')

    line.className = 'lv-subs__line'

    root.appendChild(line)

    let lines = (cue.lines && cue.lines.length) ? cue.lines : [cue.text || '']
    let html = cue.html || null

    for(let i = 0; i < lines.length; i++){
        let el = document.createElement('div')

        el.className = 'lv-subs__text'

        line.appendChild(el)

        if(html && html[i] !== undefined) el.innerHTML = html[i]
        else el.innerHTML = escapeHtml(lines[i])

        applyTextStyle(el, cue)
    }

    cuePosition = positionFromAlign(cue.style ? cue.style.align : null)

    applyPositionClass()
    applyLineLayout(line)
}

// --- поиск реплики ---

function normalizeCues(list){
    let out = []

    if(!list || typeof list.length !== 'number') return out

    for(let i = 0; i < list.length; i++){
        let cue = list[i]

        if(!cue) continue

        let start = parseFloat(cue.start)
        let end = parseFloat(cue.end)

        if(!isFinite(start) || !isFinite(end) || end <= start) continue

        out.push({
            start: start,
            end: end,
            text: typeof cue.text === 'string' ? cue.text : '',
            lines: cue.lines,
            html: cue.html,
            style: cue.style
        })
    }

    out.sort(function(a, b){ return a.start - b.start })

    return out
}

function findCue(time){
    if(!cues.length) return -1

    if(cursor >= cues.length) cursor = 0
    if(cues[cursor] && time < cues[cursor].start) cursor = 0

    while(cursor < cues.length && cues[cursor].end <= time) cursor++

    for(let i = cursor; i < cues.length; i++){
        if(cues[i].start > time) break
        if(time < cues[i].end) return i
    }

    return -1
}

// --- привязка к видео ---

function unbindVideo(){
    if(videoEl && onTimeUpdate && videoEl.removeEventListener){
        videoEl.removeEventListener('timeupdate', onTimeUpdate, false)
    }

    videoEl = null
    onTimeUpdate = null
}

function bindVideo(video){
    unbindVideo()

    videoEl = video

    if(!videoEl || typeof videoEl.addEventListener !== 'function') return

    onTimeUpdate = function(){
        update(videoEl.currentTime)
    }

    videoEl.addEventListener('timeupdate', onTimeUpdate, false)
}

// --- публичный API ---

/**
 * Подготовить оверлей. Контейнер по умолчанию — .player-video__display (иначе .player-video / .player / body).
 */
function init(container, opts){
    opts = opts || {}

    let target = toElement(container) || findFirst(['.player-video__display', '.player-video', '.player'])

    if(!target && typeof document !== 'undefined') target = document.body

    if(!root){
        root = document.createElement('div')
        root.className = 'lv-subs'

        positionSigs = null
    }

    if(target && root.parentNode !== target) target.appendChild(root)

    parent = target

    ensureLayout()
    applyContainerStyle()
    applyPositionClass()

    if(opts.video) bindVideo(opts.video)
}

/**
 * Задать реплики.
 */
function setCues(list, opts){
    opts = opts || {}

    cues = normalizeCues(list)
    cursor = 0
    currentIndex = -1
    cuePosition = null

    clearLines()

    if(typeof opts.shift === 'number' && isFinite(opts.shift)) shift = opts.shift
    if(opts.style) setStyle(opts.style)
}

/**
 * Сдвиг времени: положительное значение = показывать позже.
 */
function setShift(seconds){
    let value = parseFloat(seconds)

    shift = isFinite(value) ? value : 0
}

/**
 * Стили из настроек плагина: { fontSize, color, outline, background, position, opacity }.
 */
function setStyle(newStyle){
    if(!newStyle || typeof newStyle !== 'object') return

    for(let key in newStyle){
        if(!newStyle.hasOwnProperty(key)) continue
        style[key] = newStyle[key]
    }

    applyContainerStyle()
    applyPositionClass()

    if(currentIndex >= 0 && cues[currentIndex]) renderCue(cues[currentIndex])
}

/**
 * Обновление по текущему времени (вызывается на timeupdate).
 */
function update(currentTime){
    if(!root) return

    let time = parseFloat(currentTime)

    if(!isFinite(time)) return

    let index = findCue(time - shift)

    if(index === currentIndex) return

    currentIndex = index

    if(index < 0){
        cuePosition = null

        clearLines()
        applyPositionClass()

        return
    }

    renderCue(cues[index])
}

/**
 * Убрать текст.
 */
function clear(){
    currentIndex = -1
    cuePosition = null

    clearLines()
    applyPositionClass()
}

/**
 * Снять слушатели и убрать контейнер.
 */
function destroy(){
    unbindVideo()

    clearLines()

    if(root && root.parentNode) root.parentNode.removeChild(root)

    root = null
    parent = null
    cues = []
    currentIndex = -1
    cursor = 0
    cuePosition = null
    shift = 0
}

/**
 * Показывается ли сейчас реплика.
 */
function isVisible(){
    return !!(root && currentIndex >= 0)
}

/**
 * Текущий список реплик (для отладки).
 */
function getCues(){
    return cues
}

/**
 * Текущая показанная реплика (для отладки).
 */
function getCurrentCue(){
    return (currentIndex >= 0 && cues[currentIndex]) ? cues[currentIndex] : null
}

export default {
    init: init,
    setCues: setCues,
    setShift: setShift,
    setStyle: setStyle,
    update: update,
    clear: clear,
    destroy: destroy,
    isVisible: isVisible,
    getCues: getCues,
    getCurrentCue: getCurrentCue
}
