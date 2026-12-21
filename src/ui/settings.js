/**
 * Раздел настроек плагина в интерфейсе Lampa.
 *
 * Все параметры регистрируются через Lampa.SettingsApi, ключи в localStorage
 * имеют префикс lampa_vision_.
 */

import Settings from '../core/settings.js'
import I18n from '../core/i18n.js'
import Log from '../core/log.js'
import Client from '../gateway/client.js'
import Profiles from '../gateway/profiles.js'
import Skins from '../skins/registry.js'
import Toast from './toast.js'

const COMPONENT = 'lampa_vision'

let registered = false

function icon(){
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>'
}

function trigger(name, key, defaultValue, description){
    return {
        component: COMPONENT,
        param: {
            name: Settings.storageKey(name),
            type: 'trigger',
            default: defaultValue
        },
        field: {
            name: I18n.t('lampa_vision_param_' + key),
            description: description || ''
        },
        onChange: (value)=>{
            Settings.set(name, value)

            apply(name)
        }
    }
}

function select(name, key, values, defaultValue, description){
    return {
        component: COMPONENT,
        param: {
            name: Settings.storageKey(name),
            type: 'select',
            values: values,
            default: defaultValue
        },
        field: {
            name: I18n.t('lampa_vision_param_' + key),
            description: description || ''
        },
        onChange: (value)=>{
            Settings.set(name, value)

            apply(name)
        }
    }
}

function input(name, key, defaultValue, description){
    return {
        component: COMPONENT,
        param: {
            name: Settings.storageKey(name),
            type: 'input',
            values: '',
            default: defaultValue || ''
        },
        field: {
            name: I18n.t('lampa_vision_param_' + key),
            description: description || ''
        },
        onChange: (value)=>{
            Settings.set(name, value)

            apply(name)
        }
    }
}

function button(name, key, defaultValue){
    return {
        component: COMPONENT,
        param: {
            name: Settings.storageKey(name),
            type: 'button',
            default: defaultValue
        },
        field: {
            name: I18n.t('lampa_vision_param_' + key)
        },
        onChange: ()=>{
            if(key == 'test') testGateway()
            else if(key == 'test_local') testLocalGateway()
            else if(key == 'reset') resetSettings()
        }
    }
}

function apply(name){
    if(name == 'skin'){
        Skins.apply(Settings.getStr('skin'))

        Toast.show(I18n.t('lampa_vision_toast_skin', '').replace('{skin}', Settings.getStr('skin')))
    }

    if(name == 'gateway_url'){
        Client.setBase(Settings.getStr('gateway_url'))

        Toast.show(I18n.t('lampa_vision_toast_gateway_saved'))
    }

    if(name == 'debug'){
        Log.setDebug(Settings.getBool('debug'))
    }
}

function testGateway(){
    if(!Client.isConfigured()){
        Toast.show(I18n.t('lampa_vision_toast_gateway_required'))

        return
    }

    Client.health().then(data=>{
        if(!data || !data.ok){
            Toast.show(I18n.t('lampa_vision_toast_gateway_fail', '').replace('{error}', (data && data.error) || 'unknown'))

            return
        }

        Toast.show(I18n.t('lampa_vision_toast_gateway_ok', '').replace('{version}', data.version || '1.0'))
    }).catch(e=>{
        Toast.show(I18n.t('lampa_vision_toast_gateway_fail', '').replace('{error}', e.message))
    })
}

function resetSettings(){
    Settings.reset()

    Client.setBase(Settings.getStr('gateway_url'))

    Skins.apply(Settings.getStr('skin'))

    Toast.show(I18n.t('lampa_vision_toast_skin', '').replace('{skin}', Settings.getStr('skin')))
}

/**
 * Проверка локального шлюза — приложение Vision Player Gateway,
 * установленное на этой же приставке.
 */
function testLocalGateway(){
    let url = Client.localUrl()

    if(!url){
        Toast.show(I18n.t('lampa_vision_toast_local_fail', '').replace('{url}', '—'))

        return
    }

    Client.probeLocal().then(result=>{
        if(!result.ok){
            Toast.show(I18n.t('lampa_vision_toast_local_fail', '').replace('{url}', url))

            return
        }

        Toast.show(I18n.t('lampa_vision_toast_local_ok', '').replace('{url}', url))
    }).catch(e=>{
        Toast.show(I18n.t('lampa_vision_toast_local_fail', '').replace('{url}', url))
    })
}

function modeValues(){
    return {
        auto: 'lampa_vision_val_mode_auto',
        native: 'lampa_vision_val_mode_native',
        transcode: 'lampa_vision_val_mode_transcode'
    }
}

function profileValues(){
    let values = { auto: 'lampa_vision_val_mode_auto' }

    Profiles.list().forEach(item=>{
        values[item.id] = 'lampa_vision_profile_' + item.id
    })

    return values
}

function skinValues(){
    let values = {}

    Skins.list().forEach(item=>{
        values[item.id] = 'lampa_vision_skin_' + item.id
    })

    return values
}

function register(){
    if(registered) return

    let L = window.Lampa

    if(!L || !L.SettingsApi) return

    L.SettingsApi.addComponent({
        component: COMPONENT,
        name: I18n.t('lampa_vision_name'),
        icon: icon()
    })

    let params = []

    // Основное
    params.push(trigger('enabled', 'enabled', true))
    params.push(trigger('debug', 'debug', false))
    params.push(select('mode', 'mode', modeValues(), 'auto'))
    params.push(select('device_profile', 'profile', profileValues(), 'auto'))

    // Шлюз
    params.push(input('gateway_url', 'gateway_url', ''))
    params.push(input('gateway_local_url', 'gateway_local_url', 'http://127.0.0.1:8090'))
    params.push(trigger('gateway_auto_local', 'gateway_auto_local', true))
    params.push(input('gateway_token', 'gateway_token', ''))
    params.push(input('torrserver_gateway_host', 'torr_host', ''))
    params.push(trigger('torrents_enabled', 'torrents_enabled', true))
    params.push(trigger('seek_restart', 'seek_restart', true))
    params.push(button('lampa_vision_test_gateway', 'test', ''))
    params.push(button('lampa_vision_test_local', 'test_local', ''))

    // Видео
    params.push(select('custom_video_codec', 'video_codec', {
        h264: 'H.264',
        hevc: 'HEVC'
    }, 'h264'))
    params.push(select('custom_max_height', 'max_height', {
        '2160p': '2160p',
        '1080p': '1080p',
        '720p': '720p',
        '480p': '480p'
    }, '1080p'))
    params.push(select('custom_hdr_mode', 'hdr_mode', {
        auto: 'lampa_vision_val_hdr_auto',
        keep: 'lampa_vision_val_hdr_keep',
        hdr10: 'lampa_vision_val_hdr_hdr10',
        sdr: 'lampa_vision_val_hdr_sdr'
    }, 'auto'))
    params.push(trigger('hdr_pass_through', 'hdr_pass', false))
    params.push(select('tone_map', 'tone_map', {
        hable: 'Hable',
        mobius: 'Mobius',
        reinhard: 'Reinhard',
        clip: 'Clip',
        bt2390: 'BT.2390'
    }, 'hable'))

    // Звук
    params.push(select('custom_audio_codec', 'audio_codec', {
        aac: 'AAC',
        ac3: 'AC3',
        eac3: 'EAC3'
    }, 'aac'))
    params.push(select('custom_audio_channels', 'audio_channels', {
        stereo: 'lampa_vision_val_stereo',
        '5.1': 'lampa_vision_val_surround'
    }, 'stereo'))
    params.push(trigger('normalize_audio', 'normalize', false))
    params.push(input('normalize_lufs', 'lufs', '-16'))
    params.push(input('normalize_true_peak', 'true_peak', '-1.5'))
    params.push(trigger('browser_normalize', 'browser_normalize', true))
    params.push(input('browser_normalize_amount', 'normalize_amount', '0.5'))

    // Субтитры
    params.push(trigger('subs_enabled', 'subs_enabled', true))
    params.push(select('subs_engine', 'subs_engine', {
        lampa: 'lampa_vision_val_subs_lampa',
        vision: 'lampa_vision_val_subs_vision'
    }, 'lampa'))
    params.push(input('subs_font_size', 'subs_size', '100'))
    params.push(input('subs_color', 'subs_color', '#ffffff'))
    params.push(input('subs_outline', 'subs_outline', '#000000'))
    params.push(input('subs_background', 'subs_background', 'transparent'))
    params.push(select('subs_position', 'subs_position', {
        bottom: 'lampa_vision_val_pos_bottom',
        top: 'lampa_vision_val_pos_top',
        center: 'lampa_vision_val_pos_center'
    }, 'bottom'))
    params.push(input('subs_opacity', 'subs_opacity', '1'))

    // Оформление
    params.push(select('skin', 'skin', skinValues(), 'vision'))
    params.push(trigger('hud_visible', 'hud', true))
    params.push(trigger('hud_show_info', 'hud', true))

    params.push(input('retry_count', 'retry', '3'))

    params.forEach(param=>{
        try{ L.SettingsApi.addParam(param) }
        catch(e){ Log.error('settings param fail:', e && e.message) }
    })

    registered = true

    Log.log('settings registered')
}

export default {
    register,
    testGateway,
    testLocalGateway,
    resetSettings,
    COMPONENT
}
