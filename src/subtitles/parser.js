/**
 * Парсер субтитров Lampa Vision.
 *
 * Поддерживаемые форматы: SRT, VTT, ASS/SSA, SMI (базовый).
 * Формат определяется по содержимому, если не задан явно.
 *
 * Cue = {
 *   start: number, end: number,       // секунды
 *   text: string,                     // текст без тегов (для логов)
 *   lines: string[],                  // строки реплики без тегов
 *   html: string[],                   // строки реплики в HTML (экранированный текст + span'ы)
 *   style?: object                    // стиль реплики (ASS/SSA)
 * }
 */

const RE_TIME_FULL = /^(\d+):(\d{1,2}):(\d{1,2})(?:[.,](\d{1,3}))?$/
const RE_TIME_SHORT = /^(\d{1,2}):(\d{1,2})(?:[.,](\d{1,3}))?$/
const RE_SECTION = /^\[\s*([^\]]+?)\s*\]$/
const RE_KEY_VALUE = /^([^:]+):([\s\S]*)$/

const DEFAULT_STYLE_FORMAT = ['Name', 'Fontname', 'Fontsize', 'PrimaryColour', 'SecondaryColour',
    'OutlineColour', 'BackColour', 'Bold', 'Italic', 'Underline', 'StrikeOut', 'ScaleX', 'ScaleY',
    'Spacing', 'Angle', 'BorderStyle', 'Outline', 'Shadow', 'Alignment', 'MarginL', 'MarginR',
    'MarginV', 'Encoding']

const DEFAULT_EVENT_FORMAT = ['Layer', 'Start', 'End', 'Style', 'Name', 'MarginL', 'MarginR',
    'MarginV', 'Effect', 'Text']

// --- вспомогательные функции ---

function normalize(text){
    return String(text).replace(/\r\n/g, '\n').replace(/\r/g, '\n')
}

function hex2(value){
    let str = value.toString(16)
    return str.length < 2 ? '0' + str : str
}

/**
 * Время в строке → секунды. Поддерживает ч:мм:сс.ммм, мм:сс.ммм и любой разделитель дробной части.
 */
function parseTime(value){
    if(typeof value !== 'string') return NaN

    let src = value.trim()
    let m = RE_TIME_FULL.exec(src)

    if(m){
        let frac = m[4] ? parseInt(m[4], 10) * Math.pow(10, 3 - m[4].length) : 0
        return parseInt(m[1], 10) * 3600 + parseInt(m[2], 10) * 60 + parseInt(m[3], 10) + frac / 1000
    }

    m = RE_TIME_SHORT.exec(src)

    if(m){
        let frac = m[3] ? parseInt(m[3], 10) * Math.pow(10, 3 - m[3].length) : 0
        return parseInt(m[1], 10) * 60 + parseInt(m[2], 10) + frac / 1000
    }

    return NaN
}

/**
 * Раскрыть HTML-сущности.
 */
function decodeEntities(text){
    return String(text)
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&quot;/gi, '"')
        .replace(/&apos;/gi, "'")
        .replace(/&#0?39;/g, "'")
        .replace(/&nbsp;/gi, '\u00a0')
        .replace(/&#(\d+);/g, function(m, code){
            let num = parseInt(code, 10)
            return (!isNaN(num) && num > 0 && num < 65536) ? String.fromCharCode(num) : m
        })
        .replace(/&#x([0-9a-f]+);/gi, function(m, code){
            let num = parseInt(code, 16)
            return (!isNaN(num) && num > 0 && num < 65536) ? String.fromCharCode(num) : m
        })
        .replace(/&amp;/gi, '&')
}

/**
 * Экранирование текста для вставки через innerHTML.
 */
function escapeHtml(text){
    return String(text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
}

/**
 * Цвет ASS (&HAABBGGRR) → { color: '#rrggbb', opacity: 0..1 }
 */
function assColor(value){
    if(!value) return null

    let src = String(value).replace(/&/g, '').replace(/[hH]/g, '').trim()

    if(!/^[0-9a-fA-F]+$/.test(src)) return null
    if(src.length === 6) src = '00' + src
    if(src.length !== 8) return null

    let alpha = parseInt(src.substr(0, 2), 16)
    let blue = parseInt(src.substr(2, 2), 16)
    let green = parseInt(src.substr(4, 2), 16)
    let red = parseInt(src.substr(6, 2), 16)

    if(isNaN(alpha) || isNaN(red) || isNaN(green) || isNaN(blue)) return null

    return {
        color: '#' + hex2(red) + hex2(green) + hex2(blue),
        opacity: alpha >= 255 ? 0 : 1 - alpha / 255
    }
}

function splitFields(value){
    let list = String(value).split(',')
    let out = []

    for(let i = 0; i < list.length; i++) out.push(list[i].trim())

    return out
}

function mapFields(columns, values){
    let out = {}

    for(let i = 0; i < columns.length && i < values.length; i++) out[columns[i]] = values[i]

    return out
}

function boolField(value){
    if(value === undefined || value === null) return false
    let src = String(value).trim().toLowerCase()
    return src === '-1' || src === '1' || src === 'true' || src === 'yes'
}

/**
 * Стиль ASS/SSA из строки Style:.
 */
function makeStyle(fields){
    let style = {
        fontName: fields.Fontname || '',
        fontSize: parseFloat(fields.Fontsize) || 0,
        primary: '',
        primaryAlpha: 1,
        outline: '',
        outlineAlpha: 1,
        bold: boolField(fields.Bold),
        italic: boolField(fields.Italic),
        underline: boolField(fields.Underline),
        strike: boolField(fields.StrikeOut),
        align: 2
    }

    let primary = assColor(fields.PrimaryColour)

    if(primary){
        style.primary = primary.color
        style.primaryAlpha = primary.opacity
    }

    let outline = assColor(fields.OutlineColour)

    if(outline){
        style.outline = outline.color
        style.outlineAlpha = outline.opacity
    }

    let align = parseInt(fields.Alignment, 10)

    if(!isNaN(align)) style.align = align

    return style
}

// --- inline-теги ASS ---

function cloneState(state){
    return {
        bold: !!state.bold,
        italic: !!state.italic,
        underline: !!state.underline,
        strike: !!state.strike,
        color: state.color || '',
        alpha: state.alpha === undefined ? 1 : state.alpha,
        fontName: state.fontName || '',
        fontSize: state.fontSize || 0,
        align: state.align || 0
    }
}

function stateCss(state){
    let css = ''

    if(state.bold) css += 'font-weight:bold;'
    if(state.italic) css += 'font-style:italic;'
    if(state.underline) css += 'text-decoration:underline;'
    if(state.strike) css += 'text-decoration:line-through;'
    if(state.color) css += 'color:' + state.color + ';'
    if(state.alpha !== undefined && state.alpha < 1) css += 'opacity:' + state.alpha + ';'
    if(state.fontName) css += 'font-family:' + state.fontName + ';'

    return css
}

/**
 * Применить содержимое блока тегов {...} к состоянию оформления.
 */
function applyAssTags(content, state, base){
    let tokens = String(content).split('\\')

    for(let i = 0; i < tokens.length; i++){
        let token = tokens[i]

        if(!token) continue

        let m = /^([a-zA-Z]+)([\s\S]*)$/.exec(token)

        if(!m) continue

        let name = m[1].toLowerCase()
        let arg = m[2]

        switch(name){
            case 'b': state.bold = arg === '' ? true : arg !== '0'; break
            case 'i': state.italic = arg === '' ? true : arg !== '0'; break
            case 'u': state.underline = arg === '' ? true : arg !== '0'; break
            case 's': state.strike = arg === '' ? true : arg !== '0'; break
            case 'an':
            case 'a': {
                let align = parseInt(arg, 10)
                if(!isNaN(align) && align > 0) state.align = align
                break
            }
            case 'c':
            case '1c': {
                let color = assColor(arg)
                if(color){
                    state.color = color.color
                    state.alpha = color.opacity
                }
                break
            }
            case '2c':
            case '3c': {
                let color = assColor(arg)
                if(color && name === '3c'){
                    state.outlineColor = color.color
                }
                break
            }
            case 'alpha':
            case '1a': {
                let alpha = parseInt(String(arg).replace(/&/g, '').replace(/[hH]/g, ''), 16)
                if(!isNaN(alpha)) state.alpha = alpha >= 255 ? 0 : 1 - alpha / 255
                break
            }
            case 'fn': state.fontName = arg.trim(); break
            case 'fs': {
                let size = parseFloat(arg)
                if(!isNaN(size)) state.fontSize = size
                break
            }
            case 'r': {
                let reset = cloneState(base)
                state.bold = reset.bold
                state.italic = reset.italic
                state.underline = reset.underline
                state.strike = reset.strike
                state.color = reset.color
                state.alpha = reset.alpha
                state.fontName = reset.fontName
                state.fontSize = reset.fontSize
                break
            }
            default: break // прочие теги (pos, move, org, fsc, …) игнорируем
        }
    }
}

/**
 * Текст ASS → { html: string[], plain: string[], align: number }
 */
function buildAssLines(raw, base){
    let state = cloneState(base)
    let html = []
    let plain = []
    let curHtml = ''
    let curPlain = ''
    let openCss = null
    let isOpen = false
    let align = null

    function closeSpan(){
        if(isOpen){
            curHtml += '</span>'
            isOpen = false
        }
    }

    function syncSpan(){
        let css = stateCss(state)

        if(css === openCss) return

        closeSpan()

        openCss = css

        if(css){
            curHtml += '<span style="' + css + '">'
            isOpen = true
        }
    }

    function pushLine(){
        closeSpan()

        html.push(curHtml)
        plain.push(curPlain)

        curHtml = ''
        curPlain = ''
        openCss = null
        isOpen = false
    }

    let re = /\{([^}]*)\}|([^{]+)/g
    let m

    while((m = re.exec(raw)) !== null){
        if(m[1] !== undefined){
            let before = state.align

            applyAssTags(m[1], state, base)

            if(align === null && state.align !== before) align = state.align

            syncSpan()

            continue
        }

        let chunk = m[2]
        let i = 0

        while(i < chunk.length){
            let ch = chunk.charAt(i)

            if(ch === '\\' && i + 1 < chunk.length){
                let next = chunk.charAt(i + 1)

                if(next === 'N' || next === 'n'){
                    pushLine()
                    i += 2
                    continue
                }

                if(next === 'h'){
                    curPlain += '\u00a0'
                    curHtml += '\u00a0'
                    i += 2
                    continue
                }

                if(next === '\\' || next === '{' || next === '}'){
                    curPlain += next
                    curHtml += escapeHtml(next)
                    i += 2
                    continue
                }

                curPlain += next
                curHtml += escapeHtml(next)
                i += 2
                continue
            }

            curPlain += ch
            curHtml += escapeHtml(ch)
            i++
        }
    }

    pushLine()

    // хвостовые пустые строки — мусор от \N в конце реплики
    while(html.length > 1 && plain[plain.length - 1].trim() === ''){
        html.pop()
        plain.pop()
    }

    return { html: html, plain: plain, align: align }
}

// --- VTT/простой текст ---

const VTT_TAG_CSS = {
    b: 'font-weight:bold;',
    i: 'font-style:italic;',
    u: 'text-decoration:underline;'
}

/**
 * Строка VTT → HTML с поддержкой <b>, <i>, <u>.
 */
function vttToHtml(text){
    let out = ''
    let stack = []
    let last = 0
    let re = /<([^>]*)>/g
    let m

    while((m = re.exec(text)) !== null){
        out += escapeHtml(text.slice(last, m.index))
        last = m.index + m[0].length

        let tag = m[1].trim().toLowerCase()
        let isClose = tag.charAt(0) === '/'

        if(isClose) tag = tag.slice(1)

        if(!VTT_TAG_CSS[tag]) continue

        if(isClose){
            if(stack.length){
                stack.pop()
                out += '</span>'
            }

            continue
        }

        stack.push(tag)
        out += '<span style="' + VTT_TAG_CSS[tag] + '">'
    }

    out += escapeHtml(text.slice(last))

    while(stack.length){
        stack.pop()
        out += '</span>'
    }

    return out
}

/**
 * Убрать теги VTT из текста (для чистого text/lines).
 */
function stripTags(text){
    return String(text).replace(/<[^>]*>/g, '')
}

/**
 * Текст реплики (SRT/VTT/SMI) → { html: string[], plain: string[] }
 */
function buildPlainLines(text, withTags){
    let lines = String(text).split('\n')
    let html = []
    let plain = []

    // хвостовые пустые строки — мусор от разделителей блоков
    while(lines.length > 1 && lines[lines.length - 1].trim() === '') lines.pop()

    for(let i = 0; i < lines.length; i++){
        let value = decodeEntities(lines[i])

        if(withTags){
            plain.push(stripTags(value))
            html.push(vttToHtml(value))
        }
        else{
            plain.push(value)
            html.push(escapeHtml(value))
        }
    }

    return { html: html, plain: plain }
}

// --- разбор форматов ---

/**
 * Определить формат по содержимому.
 */
function detect(text){
    if(typeof text !== 'string' || !text.trim()) return 'unknown'

    let src = text

    if(/^\s*WEBVTT/m.test(src)) return 'vtt'
    if(/\[Script Info\]|\[V4\+? Styles\]|\[Events\]/i.test(src)) return /\[V4\+ Styles\]/i.test(src) ? 'ass' : 'ssa'
    // Dialogue: 0,0:00:01.00,… — признак ASS/SSA даже без секций
    if(/^\s*Dialogue\s*:\s*\d+\s*[,;]/mi.test(src)) return /\[V4\+ Styles\]/i.test(src) ? 'ass' : 'ssa'
    if(/^\s*Dialogue\s*:/mi.test(src)) return 'smi'
    if(/<sami|<sync/i.test(src)) return 'smi'

    if(src.indexOf('-->') >= 0){
        // SRT отделяет миллисекунды запятой, VTT — точкой
        let m = /(\d{1,3}:\d{1,2}:\d{1,2}|\d{1,2}:\d{1,2})([.,])(\d{1,3})\s*-->/.exec(src)

        if(m) return m[2] === ',' ? 'srt' : 'vtt'

        return 'srt'
    }

    return 'unknown'
}

/**
 * SRT и VTT — общий разбор блоков с таймингом.
 */
function parseCueBlocks(text, isVtt){
    let cues = []
    let blocks = normalize(text).split(/\n{2,}/)

    for(let i = 0; i < blocks.length; i++){
        let lines = blocks[i].split('\n')
        let head = lines[0] ? lines[0].trim() : ''

        if(isVtt && (/^WEBVTT/i.test(head) || /^NOTE(\s|$)/i.test(head) ||
            /^STYLE(\s|$)/i.test(head) || /^REGION(\s|$)/i.test(head))) continue

        let timeIndex = -1

        for(let l = 0; l < lines.length; l++){
            if(lines[l].indexOf('-->') >= 0){
                timeIndex = l
                break
            }
        }

        if(timeIndex < 0) continue

        let parts = lines[timeIndex].split('-->')

        if(parts.length < 2) continue

        let start = parseTime(parts[0])
        let end = parseTime(parts[1].trim().split(/\s+/)[0])

        if(!isFinite(start) || !isFinite(end) || end <= start) continue

        let body = lines.slice(timeIndex + 1).join('\n')
        let built = buildPlainLines(body, isVtt)

        cues.push({
            start: start,
            end: end,
            text: built.plain.join('\n'),
            lines: built.plain,
            html: built.html
        })
    }

    return cues
}

/**
 * ASS / SSA.
 */
function parseAss(text){
    let cues = []
    let styles = {}
    let section = ''
    let styleFormat = DEFAULT_STYLE_FORMAT.slice()
    let eventFormat = DEFAULT_EVENT_FORMAT.slice()
    let lines = normalize(text).split('\n')

    for(let i = 0; i < lines.length; i++){
        let line = lines[i]
        let trimmed = line.trim()

        if(!trimmed) continue

        if(trimmed.charAt(0) === '['){
            let sectionMatch = RE_SECTION.exec(trimmed)

            if(sectionMatch){
                section = sectionMatch[1].toLowerCase()
                continue
            }
        }

        let kv = RE_KEY_VALUE.exec(trimmed)

        if(!kv) continue

        let key = kv[1].trim().toLowerCase()
        let value = kv[2]

        if(section === 'events'){
            if(key === 'format'){
                eventFormat = splitFields(value)
                continue
            }

            if(key !== 'dialogue') continue

            let textIndex = eventFormat.indexOf('Text')

            if(textIndex < 0) textIndex = eventFormat.length - 1

            let parts = value.split(',')
            let head = parts.slice(0, textIndex)
            let body = parts.length > textIndex ? parts.slice(textIndex).join(',') : ''

            if(!body.trim()) continue

            let fields = mapFields(eventFormat, head)
            let start = parseTime(fields.Start)
            let end = parseTime(fields.End)

            if(!isFinite(start) || !isFinite(end) || end <= start) continue

            let base = styles[String(fields.Style || '').toLowerCase()] || styles.default || null

            if(!base){
                base = {
                    fontName: '', fontSize: 0, primary: '', primaryAlpha: 1,
                    outline: '', outlineAlpha: 1, bold: false, italic: false,
                    underline: false, strike: false, align: 2
                }
            }

            let built = buildAssLines(body, base)
            let cueStyle = {}

            for(let key2 in base){
                if(base.hasOwnProperty(key2)) cueStyle[key2] = base[key2]
            }

            if(built.align !== null) cueStyle.align = built.align

            cues.push({
                start: start,
                end: end,
                text: built.plain.join('\n'),
                lines: built.plain,
                html: built.html,
                style: cueStyle
            })

            continue
        }

        if(section === 'v4 styles' || section === 'v4+ styles'){
            if(key === 'format'){
                styleFormat = splitFields(value)
                continue
            }

            if(key !== 'style') continue

            let fields = mapFields(styleFormat, splitFields(value))
            let name = String(fields.Name || '').toLowerCase()

            if(name) styles[name] = makeStyle(fields)
        }
    }

    return cues
}

/**
 * SMI: строка "Dialogue: ч:мм:сс.кк текст" или SAMI <SYNC Start=…>.
 */
function parseSmi(text){
    let src = normalize(text)

    if(/<sync/i.test(src)) return parseSami(src)

    let items = []
    let lines = src.split('\n')

    for(let i = 0; i < lines.length; i++){
        let m = /^\s*Dialogue\s*:\s*([\s\S]*)$/i.exec(lines[i])

        if(!m) continue

        let rest = m[1]
        let start = NaN
        let end = NaN
        let body = ''
        let tm = /^(\d{1,2}:\d{2}:\d{2}(?:[.,]\d{1,3})?)\s*(?:-->|->)\s*(\d{1,2}:\d{2}:\d{2}(?:[.,]\d{1,3})?)\s*([\s\S]*)$/.exec(rest)

        if(tm){
            start = parseTime(tm[1])
            end = parseTime(tm[2])
            body = tm[3]
        }
        else{
            tm = /^(\d{1,2}:\d{2}:\d{2}(?:[.,]\d{1,3})?)\s*[,|]?\s*([\s\S]*)$/.exec(rest)

            if(tm){
                start = parseTime(tm[1])
                body = tm[2]
            }
            else{
                tm = /start\s*=\s*(\d{1,2}:\d{2}:\d{2}(?:[.,]\d{1,3})?)\s*[,|]?\s*([\s\S]*)$/i.exec(rest)

                if(tm){
                    start = parseTime(tm[1])
                    body = tm[2]
                }
                else{
                    tm = /(\d{1,2}:\d{2}:\d{2}[.,]\d{1,3})/.exec(rest)

                    if(tm){
                        start = parseTime(tm[1])
                        body = rest.replace(tm[1], ' ')
                    }
                }
            }
        }

        if(!isFinite(start)) continue

        items.push({ start: start, end: end, body: body })
    }

    let cues = []

    for(let i = 0; i < items.length; i++){
        let item = items[i]

        if(!isFinite(item.end)){
            let next = (i + 1 < items.length) ? items[i + 1].start : NaN
            item.end = (isFinite(next) && next > item.start) ? next : item.start + 2
        }

        if(item.end <= item.start) continue

        let built = buildPlainLines(item.body, false)

        cues.push({
            start: item.start,
            end: item.end,
            text: built.plain.join('\n'),
            lines: built.plain,
            html: built.html
        })
    }

    return cues
}

/**
 * SAMI (<SYNC Start=…><P>…</P>).
 */
function parseSami(text){
    let cues = []
    let parts = text.split(/<sync/i)
    let items = []

    for(let i = 1; i < parts.length; i++){
        let m = /^\s*[^>]*?start\s*=\s*["']?(\d+)["']?[^>]*>([\s\S]*)$/i.exec(parts[i])

        if(!m) continue

        items.push({ time: parseInt(m[1], 10) / 1000, body: m[2] })
    }

    for(let i = 0; i < items.length; i++){
        let item = items[i]
        let end = (i + 1 < items.length) ? items[i + 1].time : item.time + 2

        if(end <= item.time) continue

        let body = item.body
            .replace(/<p[^>]*>/gi, '\n')
            .replace(/<\/p>/gi, '')
            .replace(/<br\s*\/?>/gi, '\n')
            .replace(/<[^>]*>/g, '')

        let built = buildPlainLines(body, false)

        cues.push({
            start: item.time,
            end: end,
            text: built.plain.join('\n'),
            lines: built.plain,
            html: built.html
        })
    }

    return cues
}

// --- публичный API ---

/**
 * Разобрать субтитры.
 * @param {string} text
 * @param {string} [format] 'auto' | 'srt' | 'vtt' | 'ass' | 'ssa' | 'smi'
 * @returns {{cues: Array, format: string}}
 */
function parse(text, format){
    try{
        if(typeof text !== 'string' || !text.trim()) return { cues: [], format: 'unknown' }

        let wanted = typeof format === 'string' ? format.trim().toLowerCase() : 'auto'

        if(!wanted || wanted === 'auto') wanted = detect(text)
        if(wanted === 'smil') wanted = 'smi'
        if(wanted === 'sub') wanted = 'smi'

        let cues = []

        switch(wanted){
            case 'srt': cues = parseCueBlocks(text, false); break
            case 'vtt': cues = parseCueBlocks(text, true); break
            case 'ass':
            case 'ssa': cues = parseAss(text); break
            case 'smi': cues = parseSmi(text); break
            default: cues = parseCueBlocks(text, false); break
        }

        cues.sort(function(a, b){ return a.start - b.start })

        if(!cues.length) return { cues: [], format: 'unknown' }

        return { cues: cues, format: wanted }
    }
    catch(e){
        return { cues: [], format: 'unknown' }
    }
}

export default {
    parse: parse,
    detect: detect
}
