/**
 * Ядро внутреннего плеера.
 *
 * Отвечает за жизненный цикл сессии шлюза: проба источника, выбор режима,
 * запуск транскодирования, опрос состояния и восстановление после ошибки.
 *
 * Саму загрузку потока в <video> делает штатный механизм Lampa: в интерсепторе
 * мы подменяем исходный URL на HLS-адрес шлюза, а Lampa сама выбирает
 * между hls.js и нативным HLS (на webOS 3.x hls.js может быть недоступен).
 */

import Settings from '../core/settings.js'
import Capabilities from '../core/capabilities.js'
import Log from '../core/log.js'
import Client from '../gateway/client.js'
import Policy from '../gateway/policy.js'
import Profiles from '../gateway/profiles.js'

let videoEl = null
let sessionId = null
let playlistUrl = ''
let sourceUrl = ''
let sessionState = 'idle'
let lastProbe = null
let lastDecision = null
let pollTimer = null
let retryTimer = null
let retries = 0
let events = {}
let destroyed = false

// Смещение таймлайна: после перезапуска сессии с позиции T новый поток
// начинается с нуля, а исходное время = currentTime + T
let timeOffset = 0
let seekTimer = null

function emit(name, data){
    let list = events[name] || []

    list.slice().forEach(cb=>{
        try{ cb(data) }
        catch(e){ Log.error('engine event fail:', name, e) }
    })
}

function setState(state, data){
    sessionState = state

    emit('state', Object.assign({ state: state }, data || {}))
}

function stopPolling(){
    if(pollTimer){
        clearTimeout(pollTimer)
        pollTimer = null
    }
}

function startPolling(){
    stopPolling()

    let tick = ()=>{
        if(!sessionId || destroyed) return

        Client.status(sessionId).then(data=>{
            if(!data || !data.ok) return

            emit('progress', data)

            if(data.state === 'running'){
                pollTimer = setTimeout(tick, 2000)
            }
            else if(data.state === 'error'){
                setState('error', { error: data.error || 'unknown' })

                emit('error', { error: data.error || 'unknown' })
            }
            else if(data.state === 'ended'){
                setState('ended', {})
            }
        }).catch(e=>{
            Log.log('engine status fail:', e.message)

            pollTimer = setTimeout(tick, 5000)
        })
    }

    pollTimer = setTimeout(tick, 1500)
}

function stopSession(){
    stopPolling()

    if(!sessionId) return Promise.resolve()

    let id = sessionId

    sessionId = null
    playlistUrl = ''

    return Client.stopSession(id).catch(e=>{
        Log.log('engine stop fail:', e.message)
    })
}

/**
 * Проба источника через шлюз.
 */
function probeSource(url){
    if(!Client.isConfigured()) return Promise.resolve(null)

    return Client.probe(url).then(data=>{
        if(!data || !data.ok){
            Log.log('engine probe fail:', data ? data.error : 'no data')

            return null
        }

        lastProbe = data

        return data
    }).catch(e=>{
        Log.log('engine probe error:', e.message)

        return null
    })
}

/**
 * Загрузить источник.
 * Возвращает { mode, url, sessionId, probe, reason }.
 */
function load(url, opts){
    opts = opts || {}

    if(!url){
        return Promise.reject(new Error('no_url'))
    }

    sourceUrl = url

    let settings = Settings.all()

    let caps = Capabilities.probe()

    let profile = Profiles.current(caps)

    if(!profile){
        return Promise.reject(new Error('no_profile'))
    }

    setState('probing', { url: url })

    // Шлюз мог быть не указан в настройках — пробуем найти локальный
    // (приложение Vision Player Gateway на этой же приставке)
    return Client.ensureBase().then(()=>probeSource(url)).then(probe=>{
        let decision = Policy.decide({
            url: url,
            caps: caps,
            capabilities: caps,
            profile: profile,
            settings: settings,
            gatewayAvailable: Client.isConfigured(),
            probe: probe
        })

        lastDecision = decision

        Log.log('engine decision:', decision.mode, decision.reason, profile.id)

        if(decision.mode !== 'transcode'){
            timeOffset = 0

            setState('native', { url: url, profile: profile.id })

            return {
                mode: 'native',
                url: url,
                sessionId: null,
                probe: probe,
                reason: decision.reason,
                profile: profile
            }
        }

        if(!Client.isConfigured()){
            setState('native', { url: url, profile: profile.id })

            return {
                mode: 'native',
                url: url,
                sessionId: null,
                probe: probe,
                reason: 'gateway_not_configured',
                profile: profile
            }
        }

        setState('starting', { url: url, profile: profile.id })

        let request = {
            url: url,
            headers: opts.headers || {},
            start_offset: opts.startOffset || 0,
            target: decision.target
        }

        return Client.startSession(request).then(data=>{
            if(!data || !data.ok){
                let error = new Error((data && data.error) || 'session_failed')

                setState('error', { error: error.message })

                throw error
            }

            sessionId = data.session_id
            playlistUrl = data.playlist_url || Client.playlistUrl(sessionId)

            timeOffset = Math.max(0, parseFloat(opts.startOffset) || 0)

            retries = 0

            setState('running', { url: playlistUrl, sessionId: sessionId, profile: profile.id })

            startPolling()

            return {
                mode: 'transcode',
                url: playlistUrl,
                sessionId: sessionId,
                probe: data.probe || probe,
                plan: data.plan || null,
                warnings: data.warnings || [],
                reason: decision.reason,
                profile: profile
            }
        }).catch(e=>{
            setState('error', { error: e.message })

            throw e
        })
    })
}

/**
 * Перезапустить сессию с указанной позиции.
 */
function restartAt(position){
    if(!sourceUrl) return Promise.resolve(null)

    stopSession()

    return load(sourceUrl, { startOffset: position }).then(result=>{
        if(!result) return null

        emit('restart', {
            url: result.url,
            position: position,
            sessionId: result.sessionId || null
        })

        return result
    }).catch(e=>{
        Log.error('engine restart fail:', e.message)

        return null
    })
}

/**
 * Перемотка за пределы окна HLS: перезапускаем сессию с новой позиции.
 *
 * Окно live-HLS ограничено несколькими сегментами, поэтому обычная перемотка
 * внутри окна работает сама, а вот прыжок на 40 минут вперёд требует
 * перезапуска транскодирования с этой точки.
 */
function handleSeek(){
    if(!sessionId || !videoEl) return

    if(!Settings.getBool('seek_restart')) return

    let target = videoEl.currentTime

    if(!target || isNaN(target)) return

    let buffered = videoEl.buffered

    if(!buffered || !buffered.length) return

    let inside = false

    for(let i = 0; i < buffered.length; i++){
        if(target >= buffered.start(i) - 1.5 && target <= buffered.end(i) + 1.5){
            inside = true
            break
        }
    }

    if(inside) return

    Log.log('engine seek outside window:', target)

    if(seekTimer) clearTimeout(seekTimer)

    seekTimer = setTimeout(()=>{
        restartAt(target)
    }, 300)
}

/**
 * Обработка фатальной ошибки видео: пробуем перезапустить сессию.
 */
function handleFatal(){
    let limit = Settings.getInt('retry_count')

    if(retries >= limit) return

    retries++

    if(retryTimer) clearTimeout(retryTimer)

    retryTimer = setTimeout(()=>{
        let position = videoEl ? videoEl.currentTime : 0

        Log.log('engine retry', retries, 'at', position)

        restartAt(position).then(result=>{
            if(result && result.url && videoEl){
                try{
                    videoEl.src = result.url
                    videoEl.play()
                }
                catch(e){}
            }
        })
    }, 1000 * retries)
}

function attach(el){
    videoEl = el || null

    if(videoEl && !videoEl.__lampaVisionBound){
        videoEl.__lampaVisionBound = true

        videoEl.addEventListener('error', ()=>{
            if(!sessionId) return

            let error = videoEl.error || {}

            if(error.code === 3 || error.code === 4) handleFatal()
        })

        videoEl.addEventListener('seeking', ()=>{
            handleSeek()
        })
    }
}

function detach(){
    videoEl = null
}

function destroy(){
    destroyed = true

    stopPolling()

    if(retryTimer) clearTimeout(retryTimer)

    stopSession()

    sessionState = 'idle'
}

function init(){
    destroyed = false

    Client.setBase(Settings.getStr('gateway_url'))

    Settings.onChange('gateway_url', value=>{
        Client.setBase(value)

        Log.log('engine gateway url changed:', value)
    })
}

export default {
    init,
    attach,
    detach,
    load,
    destroy,
    restartAt,
    handleFatal,
    isActive: ()=>!!sessionId,
    getSessionId: ()=>sessionId,
    getPlaylistUrl: ()=>playlistUrl,
    getSourceUrl: ()=>sourceUrl,
    getState: ()=>sessionState,
    getProbe: ()=>lastProbe,
    getDecision: ()=>lastDecision,
    getTimeOffset: ()=>timeOffset,
    stopSession,
    on: (name, cb)=>{
        if(!events[name]) events[name] = []

        events[name].push(cb)
    },
    off: (name, cb)=>{
        let list = events[name] || []

        let index = list.indexOf(cb)

        if(index >= 0) list.splice(index, 1)
    }
}
