/**
 * Экран диагностики Lampa Vision.
 *
 * Показывает capabilities устройства, выбранный профиль, состояние шлюза
 * и позволяет быстро переключить дизайн плеера.
 */

import I18n from '../core/i18n.js'
import Settings from '../core/settings.js'
import Capabilities from '../core/capabilities.js'
import Profiles from '../gateway/profiles.js'
import Client from '../gateway/client.js'
import Skins from '../skins/registry.js'
import Toast from './toast.js'
import Log from '../core/log.js'

let html = null

function row(name, value){
    return '<div class="lv-diag__row">' +
        '<div class="lv-diag__name">' + name + '</div>' +
        '<div class="lv-diag__value">' + value + '</div>' +
    '</div>'
}

function platformName(){
    let L = window.Lampa

    if(!L || !L.Platform) return '—'

    let list = ['webos', 'tizen', 'orsay', 'android', 'browser', 'apple_tv']

    for(let i in list){
        try{
            if(L.Platform.is(list[i])) return list[i]
        }
        catch(e){}
    }

    return '—'
}

function codecList(caps){
    let list = []

    if(caps.h264) list.push('H.264')
    if(caps.hevc) list.push('HEVC')
    if(caps.hevcMain10) list.push('HEVC Main10')
    if(caps.vp9) list.push('VP9')
    if(caps.av1) list.push('AV1')
    if(caps.aac) list.push('AAC')
    if(caps.ac3) list.push('AC3')
    if(caps.eac3) list.push('EAC3')
    if(caps.dts) list.push('DTS')
    if(caps.opus) list.push('Opus')
    if(caps.flac) list.push('FLAC')

    return list.length ? list.join(', ') : '—'
}

function build(){
    let caps = Capabilities.probe()

    let profile = Profiles.current(caps)

    let skin = Skins.get(Settings.getStr('skin'))

    let html = '<div class="lv-diag">' +
        '<div class="lv-diag__title">' + I18n.t('lampa_vision_diag_title') + '</div>' +
        '<div class="lv-diag__list">' +
            row(I18n.t('lampa_vision_diag_platform'), platformName()) +
            row(I18n.t('lampa_vision_diag_device'), profile ? profile.title.ru : '—') +
            row(I18n.t('lampa_vision_diag_profile'), Settings.getStr('device_profile')) +
            row(I18n.t('lampa_vision_diag_codecs'), codecList(caps)) +
            row(I18n.t('lampa_vision_diag_gateway'), Client.getBase() || I18n.t('lampa_vision_diag_not_configured')) +
            row(I18n.t('lampa_vision_param_skin'), skin ? skin.title.ru : Settings.getStr('skin')) +
        '</div>' +
        '<div class="lv-diag__actions">' +
            '<div class="lv-diag__button selector" data-action="test">' + I18n.t('lampa_vision_diag_test') + '</div>' +
            '<div class="lv-diag__button selector" data-action="skin">' + I18n.t('lampa_vision_param_skin') + '</div>' +
        '</div>' +
        '<div class="lv-diag__status"></div>' +
    '</div>'

    return html
}

function bind(){
    if(!html) return

    html.find('.lv-diag__button').on('hover:enter', (e)=>{
        let action = $(e.currentTarget).data('action')

        if(action == 'test'){
            let status = html.find('.lv-diag__status')

            if(!Client.isConfigured()){
                status.text(I18n.t('lampa_vision_toast_gateway_required'))
                return
            }

            status.text('...')

            Client.health().then(data=>{
                if(!data || !data.ok){
                    status.text(I18n.t('lampa_vision_toast_gateway_fail', '').replace('{error}', (data && data.error) || 'unknown'))
                    return
                }

                let text = I18n.t('lampa_vision_toast_gateway_ok', '').replace('{version}', data.version || '1.0')

                if(data.ffmpeg && data.ffmpeg.version) text += ' | FFmpeg ' + data.ffmpeg.version
                if(data.dovi && data.dovi.available) text += ' | DV: ' + I18n.t('lampa_vision_diag_available')

                status.text(text)
            }).catch(err=>{
                status.text(I18n.t('lampa_vision_toast_gateway_fail', '').replace('{error}', err.message))
            })
        }

        if(action == 'skin'){
            let L = window.Lampa

            if(!L || !L.Select) return

            let items = Skins.list().map(item=>({
                title: item.title.ru,
                value: item.id,
                selected: item.id === Settings.getStr('skin')
            }))

            let enabled = L.Controller.enabled()

            L.Select.show({
                title: I18n.t('lampa_vision_param_skin'),
                items: items,
                onBack: ()=>L.Controller.toggle(enabled.name),
                onSelect: (item)=>{
                    Settings.set('skin', item.value)

                    Skins.apply(item.value)

                    L.Controller.toggle(enabled.name)

                    Toast.show(I18n.t('lampa_vision_toast_skin', '').replace('{skin}', item.value))
                }
            })
        }
    })
}

function Screen(object){
    let L = window.Lampa

    html = L.Template.get('lampa_vision_screen', {})

    this.create = ()=>{
        html.html(build())

        bind()

        return this.render()
    }

    this.start = ()=>{}

    this.stop = ()=>{}

    this.destroy = ()=>{
        html.remove()

        html = null
    }

    this.render = ()=>html
}

export default {
    Screen,
    register(){
        let L = window.Lampa

        if(!L || !L.Template) return

        L.Template.add('lampa_vision_screen', '<div class="lv-screen"></div>')

        L.Component.add('lampa_vision_screen', Screen)
    }
}
