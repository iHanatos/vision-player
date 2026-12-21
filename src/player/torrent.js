/**
 * Поддержка торрентов (TorrServer).
 *
 * Lampa играет торренты двумя способами:
 *   - gstreamer: {ts}/gst/{hash}/master.m3u8?index=N&audio=K — HLS с выбором дорожки;
 *   - обычный:   {ts}/stream/{file}?link={hash}&index=N&play — прогрессивный поток.
 *
 * Выбор аудиодорожки меняет параметр audio в адресе и перезапускает видео через
 * Video.url() — то есть через наш перехватчик. Поэтому отдельная дорожка
 * выбирается автоматически: шлюз получает тот же URL.
 *
 * Перемотка — отдельная история: HLS-окно ограничено, поэтому за пределами
 * окна сессия перезапускается с новой позиции (см. engine.js).
 */

import Settings from '../core/settings.js'
import Log from '../core/log.js'

function lampa(){
    return window.Lampa || {}
}

/**
 * Хост TorrServer из настроек Lampa.
 */
function host(){
    let L = lampa()

    if(!L.Torserver) return ''

    try{
        return L.Torserver.ip() || ''
    }
    catch(e){
        return ''
    }
}

/**
 * Ссылка ведёт на поток TorrServer.
 */
function isTorrent(url){
    if(!url || typeof url !== 'string') return false

    let th = host()

    if(th && url.indexOf(th) >= 0){
        return /\/gst\//.test(url) || /\/stream\//.test(url)
    }

    return /\/gst\/[^?]+\/master\.m3u8/i.test(url) || /\/stream\/[^?]+\?link=/i.test(url)
}

/**
 * Разбор ссылки на детали потока.
 */
function info(url){
    if(!isTorrent(url)) return null

    let result = {
        kind: /\/gst\//.test(url) ? 'gst' : 'stream',
        hash: '',
        index: -1,
        audio: 0,
        host: host()
    }

    let hash = /\/gst\/([^/?]+)/.exec(url)

    if(hash) result.hash = decodeURIComponent(hash[1])

    let index = /[?&]index=(\d+)/.exec(url)

    if(index) result.index = parseInt(index[1], 10)

    let audio = /[?&]audio=(\d+)/.exec(url)

    if(audio) result.audio = parseInt(audio[1], 10)

    return result
}

/**
 * Заменить адрес TorrServer на тот, который видит шлюз.
 *
 * Нужно, когда телевизор обращается к TorrServer по имени из локального DNS,
 * а шлюз запущен в другой сети или в Docker с другим именем.
 */
function rewrite(url){
    if(!url || typeof url !== 'string') return url

    let replace = Settings.getStr('torrserver_gateway_host')

    if(!replace) return url

    replace = replace.trim().replace(/\/+$/, '')

    if(!replace) return url

    let th = host()

    if(!th) return url

    // Меняем только схему+хост, путь и параметры оставляем как есть
    let pattern = new RegExp('^(https?:\\/\\/)([^\\/]+)', 'i')

    let match = pattern.exec(url)

    if(!match) return url

    return replace + url.substring(match[0].length)
}

/**
 * Подготовить адрес для шлюза.
 */
function prepare(url){
    let result = rewrite(url)

    Log.log('torrent:', isTorrent(url) ? info(url) : 'not a torrent')

    return result
}

export default {
    host,
    isTorrent,
    info,
    rewrite,
    prepare
}
