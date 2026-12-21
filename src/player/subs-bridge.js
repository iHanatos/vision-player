/**
 * Мост между субтитрами Lampa и собственным рендерером Lampa Vision.
 *
 * Lampa отдаёт список дорожек через Lampa.PlayerVideo.listener 'subs'.
 * Мы выбираем активную дорожку, сами скачиваем файл, разбираем его
 * собственным парсером (в том числе ASS с оформлением) и рисуем сами.
 */

import Settings from '../core/settings.js'
import Log from '../core/log.js'
import Parser from '../subtitles/parser.js'
import Renderer from '../subtitles/renderer.js'
import Engine from './engine.js'

let subs = []
let currentIndex = -1
let activeCues = []
let loadedUrl = ''
let xhr = null

function shiftSeconds(){
    let L = window.Lampa

    if(!L || !L.Storage) return 0

    // В Lampa положительное значение player_subs_shift_time сдвигает
    // субтитры НАЗАД (раньше). Наш рендерер трактует положительное
    // значение как «позже», поэтому инвертируем.
    let shift = parseInt(L.Storage.get('player_subs_shift_time', '0'), 10)

    if(isNaN(shift)) shift = 0

    return -shift
}

function findSelected(list){
    let found = list.find(item=>item.selected)

    if(found) return found

    return list.length ? list[0] : null
}

function clear(){
    if(xhr){
        try{ xhr.abort() }
        catch(e){}

        xhr = null
    }

    activeCues = []
    loadedUrl = ''

    Renderer.clear()
}

function loadTrack(item){
    if(!item || !item.url) return

    if(item.url === loadedUrl) return

    clear()

    loadedUrl = item.url

    xhr = new XMLHttpRequest()

    xhr.open('GET', item.url, true)

    xhr.onload = ()=>{
        let status = xhr ? xhr.status : 0
        let text = xhr ? (xhr.responseText || '') : ''

        xhr = null

        if(status && status !== 200) return

        if(!text) return

        try{
            let parsed = Parser.parse(text, 'auto')

            activeCues = parsed.cues || []

            Renderer.setCues(activeCues, {
                format: parsed.format,
                shift: shiftSeconds()
            })

            Log.log('subs bridge: loaded', activeCues.length, 'cues', parsed.format)
        }
        catch(e){
            Log.error('subs bridge parse fail:', e.message)
        }
    }

    xhr.onerror = ()=>{
        xhr = null

        Log.log('subs bridge: load fail')
    }

    try{
        xhr.send()
    }
    catch(e){
        xhr = null

        Log.log('subs bridge: send fail')
    }
}

function onSubs(e){
    if(!e || !e.subs) return

    subs = e.subs

    if(!Settings.getBool('subs_enabled')){
        clear()
        return
    }

    if(Settings.getStr('subs_engine') !== 'vision'){
        clear()
        return
    }

    let item = findSelected(subs)

    if(!item){
        clear()
        return
    }

    currentIndex = item.index

    loadTrack(item)
}

function onTimeUpdate(e){
    if(!Settings.getBool('subs_enabled')) return
    if(Settings.getStr('subs_engine') !== 'vision') return

    if(!activeCues.length) return

    let time = e && typeof e.current === 'number' ? e.current : 0

    // После перезапуска сессии поток начинается с нуля — добавляем смещение,
    // иначе субтитры отстают на длину перемотки
    time += Engine.getTimeOffset()

    Renderer.update(time)
}

function onPlayerStart(){
    Renderer.init()

    Renderer.setStyle({
        fontSize: Settings.getInt('subs_font_size'),
        color: Settings.getStr('subs_color'),
        outline: Settings.getStr('subs_outline'),
        background: Settings.getStr('subs_background'),
        position: Settings.getStr('subs_position'),
        opacity: parseFloat(Settings.getStr('subs_opacity'))
    })

    Renderer.setShift(shiftSeconds())
}

function onPlayerDestroy(){
    clear()
}

function init(){
    let L = window.Lampa

    if(!L) return

    L.PlayerVideo.listener.follow('subs', onSubs)
    L.PlayerVideo.listener.follow('timeupdate', onTimeUpdate)

    L.Player.listener.follow('start', onPlayerStart)
    L.Player.listener.follow('destroy', onPlayerDestroy)
}

export default {
    init,
    clear,
    getCues: ()=>activeCues,
    getSubs: ()=>subs
}
