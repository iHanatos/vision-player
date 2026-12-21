/**
 * Перехват воспроизведения.
 *
 * Lampa не имеет реестра «фильтров URL», поэтому единственная точка,
 * через которую проходит ВСЁ видео (старт, смена качества, резервная
 * ссылка при ошибке) — это Lampa.PlayerVideo.url(src, change_quality).
 *
 * Мы подменяем её на обёртку: если поток нужно транскодировать, запускаем
 * сессию на шлюзе и отдаём Lampa HLS-адрес шлюза. Всё остальное — панель,
 * таймлайн, субтитры, качество, плейлист — продолжает работать штатно.
 */

import Settings from '../core/settings.js'
import Log from '../core/log.js'
import Engine from './engine.js'
import Torrent from './torrent.js'

let original = null
let installed = false
let bypass = false

// Данные текущего воспроизведения, которые Lampa передаёт в Player.play()
// и которые позволяют решить без сетевого запроса к шлюзу
let pending = null

function isTranscodable(src){
    if(!src || typeof src !== 'string') return false

    // YouTube и прочие Tube-источники не трогаем
    let L = window.Lampa

    if(L && L.PlayerVideo && typeof L.PlayerVideo.verifyTube === 'function'){
        try{
            if(L.PlayerVideo.verifyTube(src)) return false
        }
        catch(e){}
    }

    if(/youtube\.com|youtu\.be|vk\.com|vimeo\.com/.test(src)) return false

    return true
}

function onPlayerCreate(e){
    if(!e || !e.data) return

    pending = {
        url: e.data.url,
        ffprobe: e.data.ffprobe || null,
        torrentHash: e.data.torrent_hash || null,
        title: e.data.title || '',
        headers: {}
    }

    Log.log('interceptor: player create', pending.url)
}

function onPlayerDestroy(){
    pending = null
}

/**
 * Проба, если Lampa не передала ffprobe.
 */
function probeFor(src){
    let data = pending && pending.ffprobe

    if(data) return Promise.resolve(data)

    return Engine.getProbe ? Promise.resolve(Engine.getProbe()) : Promise.resolve(null)
}

function patched(src, change_quality){
    if(!installed || !original) return original ? original(src, change_quality) : undefined

    // Внутренний перезапуск сессии — идёт напрямую, без повторного транскодирования
    if(bypass) return original(src, change_quality)

    let settings = Settings.all()

    if(!settings.enabled || settings.mode === 'native' || !isTranscodable(src)){
        return original(src, change_quality)
    }

    // Торренты можно оставить без транскодирования
    if(Torrent.isTorrent(src) && !settings.torrents_enabled){
        return original(src, change_quality)
    }

    Log.log('interceptor: url', src)

    let target = Torrent.prepare(src)

    Engine.load(target, { headers: pending && pending.headers }).then(result=>{
        if(!result || !result.url){
            original(src, change_quality)
            return
        }

        if(result.mode === 'transcode'){
            Log.log('interceptor: transcode url', result.url)
        }

        original(result.url, change_quality)
    }).catch(e=>{
        Log.error('interceptor fail:', e.message)

        original(src, change_quality)
    })
}

/**
 * Выполнить функцию в обход перехватчика.
 * Используется при внутреннем перезапуске сессии.
 */
function withBypass(fn){
    bypass = true

    try{
        fn()
    }
    finally{
        setTimeout(()=>{ bypass = false }, 0)
    }
}

function install(){
    if(installed) return

    let L = window.Lampa

    if(!L || !L.PlayerVideo || typeof L.PlayerVideo.url !== 'function'){
        Log.warn('interceptor: PlayerVideo.url не найден')
        return
    }

    original = L.PlayerVideo.url

    L.PlayerVideo.url = function(src, change_quality){
        return patched(src, change_quality)
    }

    L.Player.listener.follow('create', onPlayerCreate)
    L.Player.listener.follow('destroy', onPlayerDestroy)

    installed = true

    Log.log('interceptor installed')
}

function uninstall(){
    if(!installed) return

    let L = window.Lampa

    if(L && L.PlayerVideo && original) L.PlayerVideo.url = original

    if(L && L.Player){
        L.Player.listener.remove('create', onPlayerCreate)
        L.Player.listener.remove('destroy', onPlayerDestroy)
    }

    installed = false
    original = null
}

export default {
    install,
    uninstall,
    withBypass,
    isInstalled: ()=>installed,
    getPending: ()=>pending,
    probeFor
}
