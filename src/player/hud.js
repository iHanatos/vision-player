/**
 * Панель диагностики (HUD).
 *
 * Показывает, что происходит с потоком: режим, профиль устройства,
 * исходные и выходные кодеки, состояние шлюза, позицию и битрейт.
 */

import Settings from '../core/settings.js'
import Log from '../core/log.js'
import Engine from './engine.js'
import Capabilities from '../core/capabilities.js'
import Profiles from '../gateway/profiles.js'
import Hdr from '../video/hdr.js'
import Torrent from './torrent.js'

let html = null
let visible = false
let lines = []
let videoEl = null
let timeHandler = null
let panelHandler = null

function tpl(){
    let L = window.Lampa

    if(!L || !L.Template) return ''

    if(!L.Template.all() || !L.Template.all()['lampa_vision_hud']){
        L.Template.add('lampa_vision_hud', `
<div class="lv-hud">
    <div class="lv-hud__title">Lampa Vision</div>
    <div class="lv-hud__lines"></div>
</div>`)
    }

    return L.Template.get('lampa_vision_hud')
}

function container(){
    let L = window.Lampa

    if(!L || !L.PlayerVideo) return null

    let display = L.PlayerVideo.render().find('.player-video__display')

    if(display.length) return display

    let player = L.Player.render ? L.Player.render() : null

    if(player && player.length) return player

    return $('body')
}

function render(){
    if(!html) return

    let box = html.find('.lv-hud__lines')

    if(!box.length) return

    box.empty()

    lines.forEach(line=>{
        box.append($('<div class="lv-hud__line"></div>').text(line))
    })
}

function setInfo(items){
    lines = Array.isArray(items) ? items : []

    render()
}

function collect(){
    let result = []

    let caps = Capabilities.probe()

    let profile = Profiles.current(caps)

    let decision = Engine.getDecision()

    let state = Engine.getState()

    let probe = Engine.getProbe()

    result.push('Профиль: ' + (profile ? (profile.title.ru || profile.id) : '—'))
    result.push('Режим: ' + (decision ? decision.mode + ' (' + decision.reason + ')' : '—'))

    if(probe && probe.video){
        let v = probe.video

        result.push('Источник: ' + v.codec_name + ' ' + (v.width || '?') + 'x' + (v.height || '?'))

        let hdr = (v.hdr && v.hdr.type) || 'sdr'

        if(hdr === 'dolby_vision' && v.hdr.dolby_vision){
            result.push('HDR: Dolby Vision профиль ' + v.hdr.dolby_vision.profile)
        }
        else if(hdr !== 'sdr'){
            result.push('HDR: ' + hdr.toUpperCase())
        }
    }

    if(probe && probe.audio && probe.audio.length){
        let a = probe.audio[0]

        result.push('Звук: ' + a.codec_name + ' ' + (a.channels || 2) + 'ch')
    }

    if(Engine.isActive()){
        result.push('Шлюз: сессия активна (' + state + ')')
    }

    let torrent = Torrent.info(Engine.getSourceUrl() || '')

    if(torrent){
        result.push('Торрент: ' + (torrent.kind === 'gst' ? 'gstreamer' : 'stream') +
                    (torrent.index >= 0 ? ', файл ' + torrent.index : '') +
                    (torrent.audio ? ', дорожка ' + torrent.audio : ''))
    }

    let offset = Engine.getTimeOffset()

    if(offset){
        result.push('Смещение: +' + Math.round(offset) + ' c')
    }

    if(caps){
        let list = []

        if(caps.h264) list.push('h264')
        if(caps.hevc) list.push('hevc')
        if(caps.hevcMain10) list.push('hevc10')
        if(caps.vp9) list.push('vp9')
        if(caps.av1) list.push('av1')
        if(caps.aac) list.push('aac')
        if(caps.ac3) list.push('ac3')
        if(caps.eac3) list.push('eac3')
        if(caps.dts) list.push('dts')

        result.push('ТВ умеет: ' + (list.length ? list.join(', ') : '—'))
    }

    return result
}

function updatePosition(){
    if(!visible || !Settings.getBool('hud_show_info')) return

    let el = videoEl || (window.Lampa && Lampa.PlayerVideo ? Lampa.PlayerVideo.video() : null)

    if(!el) return

    let lines = collect()

    if(el.duration && !isNaN(el.duration)){
        let current = Math.floor(el.currentTime || 0)
        let duration = Math.floor(el.duration)

        lines.push('Время: ' + current + ' / ' + duration + ' c')
    }

    setInfo(lines)
}

function show(){
    if(!Settings.getBool('hud_visible')) return

    if(!html) html = tpl()

    if(!html || !html.length) return

    let host = container()

    if(!host) return

    if(!html.parent().length) host.append(html)

    visible = true

    html.removeClass('lv-hud--hide')

    updatePosition()
}

function hide(){
    visible = false

    if(html) html.addClass('lv-hud--hide')
}

function toggle(){
    if(visible) hide()
    else show()
}

function init(){
    let L = window.Lampa

    if(!L) return

    html = tpl()

    if(html && html.length && !html.parent().length){
        let host = container()

        if(host) host.append(html)
    }

    if(html) html.addClass('lv-hud--hide')

    timeHandler = (e)=>{
        if(!visible) return

        updatePosition()
    }

    panelHandler = (e)=>{
        if(e.status) show()
        else hide()
    }

    L.PlayerVideo.listener.follow('timeupdate', timeHandler)
    L.PlayerPanel.listener.follow('visible', panelHandler)

    L.Player.listener.follow('start', ()=>{
        videoEl = L.PlayerVideo.video()

        show()
    })

    L.Player.listener.follow('destroy', ()=>{
        hide()

        videoEl = null
    })

    Engine.on('state', ()=>{
        if(visible) updatePosition()
    })

    Log.log('hud init')
}

function destroy(){
    let L = window.Lampa

    if(L && L.PlayerVideo && timeHandler) L.PlayerVideo.listener.remove('timeupdate', timeHandler)
    if(L && L.PlayerPanel && panelHandler) L.PlayerPanel.listener.remove('visible', panelHandler)

    if(html){
        html.remove()
        html = null
    }

    visible = false
}

export default {
    init,
    show,
    hide,
    toggle,
    setInfo,
    updatePosition,
    destroy,
    isVisible: ()=>visible
}
