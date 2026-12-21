/**
 * Vision Player — внутренний плеер для Lampa.
 *
 * Что делает плагин:
 *  - перехватывает воспроизведение и при необходимости отдаёт поток
 *    через шлюз транскодирования (DTS, TrueHD, Dolby Vision, 4K HEVC → H.264);
 *  - добавляет свой дизайн плеера (несколько скинов);
 *  - добавляет собственный рендер субтитров с поддержкой ASS/SSA;
 *  - нормализует громкость в браузере (WebAudio) и на шлюзе (loudnorm);
 *  - показывает техническую информацию о потоке.
 *
 * Плагин устанавливается в Lampa по ссылке на один JS-файл:
 * Настройки → Расширения → Добавить плагин.
 */

import Log from './core/log.js'
import Settings from './core/settings.js'
import I18n from './core/i18n.js'
import Client from './gateway/client.js'
import Engine from './player/engine.js'
import Interceptor from './player/interceptor.js'
import Hud from './player/hud.js'
import SubsBridge from './player/subs-bridge.js'
import Skins from './skins/registry.js'
import Normalizer from './audio/normalizer.js'
import Equalizer from './audio/equalizer.js'
import Color from './video/color.js'
import SettingsUi from './ui/settings.js'
import Screen from './ui/screen.js'
import LvCss from '../css/lampa-vision.css'

let initialized = false

/**
 * Сброс кеша настроек при изменении из интерфейса Lampa.
 */
function watchStorage(){
    let L = window.Lampa

    if(!L || !L.Storage || !L.Storage.listener) return

    L.Storage.listener.follow('change', (e)=>{
        if(!e || !e.name) return

        let prefix = Settings.PREFIX

        if(e.name.indexOf(prefix) !== 0) return

        let key = e.name.substring(prefix.length)

        Settings.refresh(key)
    })
}

/**
 * Нормализация звука и цветокоррекция — цепляем к элементу видео.
 */
function attachMedia(){
    let L = window.Lampa

    if(!L || !L.PlayerVideo) return

    let video = L.PlayerVideo.video()

    if(!video) return

    Engine.attach(video)

    if(Settings.getBool('browser_normalize')){
        Normalizer.setEnabled(true)
        Normalizer.setAmount(parseFloat(Settings.getStr('browser_normalize_amount')) || 0.5)
        Normalizer.attach(video)
    }

    Equalizer.attach(video)

    Color.apply(video)
}

/**
 * Перезапуск сессии после перемотки за пределы окна HLS.
 *
 * Новый поток начинается с нуля, поэтому видео перезагружается заново,
 * а содержимое продолжается с нужного места.
 */
function onRestart(data){
    let L = window.Lampa

    if(!L || !L.PlayerVideo || !data || !data.url) return

    Log.log('restart session at', data.position)

    Interceptor.withBypass(()=>{
        try{ L.PlayerVideo.destroy(true) }
        catch(e){}

        L.PlayerVideo.url(data.url, true)
    })
}

function onPlayerStart(){
    attachMedia()
}

function onPlayerDestroy(){
    Normalizer.detach()
    Equalizer.detach()
}

/**
 * Пункт в боковом меню.
 */
function addMenuItem(){
    let L = window.Lampa

    if(!L || !L.Activity) return

    let button = $('<li class="menu__item selector">' +
        '<div class="menu__ico"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg></div>' +
        '<div class="menu__text">' + I18n.t('lampa_vision_menu') + '</div>' +
    '</li>')

    button.on('hover:enter', ()=>{
        L.Activity.push({
            url: '',
            title: I18n.t('lampa_vision_screen_title'),
            component: 'lampa_vision_screen',
            page: 1
        })
    })

    let list = $('.menu .menu__list')

    if(list.length) list.eq(0).append(button)
}

function injectCss(){
    if(document.getElementById('lampa-vision-css')) return

    let style = document.createElement('style')

    style.id = 'lampa-vision-css'
    style.type = 'text/css'

    try{
        style.appendChild(document.createTextNode(LvCss))
    }
    catch(e){
        style.textContent = LvCss
    }

    document.head.appendChild(style)
}

function init(){
    if(initialized) return

    initialized = true

    Log.init('VisionPlayer')

    I18n.add()

    Settings.init()

    injectCss()

    Log.setDebug(Settings.getBool('debug'))

    watchStorage()

    Client.setBase(Settings.getStr('gateway_url'))

    // Скины
    Skins.apply(Settings.getStr('skin'))

    // Настройки в интерфейсе Lampa
    SettingsUi.register()

    // Экран диагностики
    Screen.register()

    addMenuItem()

    // Плеер
    Engine.init()
    Interceptor.install()
    Hud.init()
    SubsBridge.init()
    Normalizer.init()
    Equalizer.init()

    let L = window.Lampa

    L.Player.listener.follow('start', onPlayerStart)
    L.Player.listener.follow('destroy', onPlayerDestroy)

    Engine.on('restart', onRestart)

    // Проверка шлюза при старте, но тихо.
    // Если адрес не задан — ищем локальный шлюз (приложение на приставке).
    if(Client.isConfigured()){
        Client.health().then(data=>{
            if(!data || !data.ok) return

            Log.log('gateway ok:', data.version)
        }).catch(()=>{})
    }
    else{
        Client.probeLocal().then(result=>{
            if(!result.ok) return

            Log.log('local gateway detected:', result.url)
        }).catch(()=>{})
    }

    Log.log('init done')
}

function startVisionPlayer(){
    if(window.vision_player_ready) return

    window.vision_player_ready = true

    if(window.appready) init()
    else window.Lampa.Listener.follow('app', (e)=>{
        if(e.type == 'ready') init()
    })
}

startVisionPlayer()
