/**
 * Клиент шлюза транскодирования.
 *
 * Используется XMLHttpRequest, а не fetch: на старых webOS (3.x) fetch
 * в движке отсутствует, а XHR работает везде — в том числе на LG G5 (2025).
 */

import Settings from '../core/settings.js'
import Log from '../core/log.js'

const TIMEOUT = 15000

let base = ''

function trim(url){
    return (url || '').trim().replace(/\/+$/, '')
}

function setBase(url){
    base = trim(url)
}

function getBase(){
    return base
}

function isConfigured(){
    return base !== ''
}

function token(){
    return Settings.getStr('gateway_token') || ''
}

function headers(extra){
    let result = { 'Content-Type': 'application/json' }

    let t = token()

    if(t) result['X-LV-Token'] = t

    if(extra) Object.keys(extra).forEach(key=>{ result[key] = extra[key] })

    return result
}

function request(method, path, body, timeout){
    return requestAt(base, method, path, body, timeout)
}

function requestAt(baseUrl, method, path, body, timeout){
    return new Promise((resolve, reject)=>{
        let target = trim(baseUrl)

        if(!target){
            reject(new Error('gateway_not_configured'))
            return
        }

        let xhr = new XMLHttpRequest()

        let url = target + path

        xhr.open(method, url, true)

        xhr.timeout = timeout || TIMEOUT

        let responseHeaders = headers()

        Object.keys(responseHeaders).forEach(key=>{
            try{ xhr.setRequestHeader(key, responseHeaders[key]) }
            catch(e){}
        })

        xhr.onload = ()=>{
            let text = xhr.responseText || ''

            let data = null

            try{ data = text ? JSON.parse(text) : {} }
            catch(e){
                reject(new Error('invalid_json'))
                return
            }

            if(xhr.status >= 200 && xhr.status < 300){
                resolve(data)
                return
            }

            let message = (data && data.error) ? data.error : ('http_' + xhr.status)

            let error = new Error(message)

            error.status = xhr.status
            error.data = data

            reject(error)
        }

        xhr.onerror = ()=>reject(new Error('network_error'))
        xhr.ontimeout = ()=>reject(new Error('timeout'))
        xhr.onabort = ()=>reject(new Error('aborted'))

        try{
            xhr.send(body === undefined ? null : JSON.stringify(body))
        }
        catch(e){
            reject(new Error('send_fail'))
        }
    })
}

function health(){
    return request('GET', '/lv/health')
}

function probe(url, sourceHeaders){
    return request('POST', '/lv/probe', {
        url: url,
        headers: sourceHeaders || {}
    })
}

function startSession(req){
    return request('POST', '/lv/session', req)
}

function status(sessionId){
    return request('GET', '/lv/session/' + encodeURIComponent(sessionId) + '/status')
}

function stopSession(sessionId){
    return request('DELETE', '/lv/session/' + encodeURIComponent(sessionId))
}

function playlistUrl(sessionId){
    if(!isConfigured() || !sessionId) return ''

    return base + '/lv/session/' + encodeURIComponent(sessionId) + '/playlist.m3u8'
}

/**
 * Проверка шлюза по конкретному адресу (без смены основного).
 */
function healthAt(url, timeout){
    return requestAt(url, 'GET', '/lv/health', undefined, timeout || 5000)
}

/**
 * Локальный шлюз — приложение Vision Player Gateway на той же приставке.
 * Если адрес шлюза не задан, пробуем найти его сами.
 */
let localPromise = null

function localUrl(){
    return Settings.getStr('gateway_local_url') || ''
}

function probeLocal(){
    let url = localUrl()

    if(!url) return Promise.reject(new Error('no_local_url'))

    return healthAt(url, 4000).then(data=>{
        if(data && data.ok) setBase(url)

        return { url: url, ok: !!(data && data.ok), data: data }
    })
}

/**
 * Убедиться, что адрес шлюза есть: задан пользователем или найден локально.
 */
function ensureBase(){
    if(isConfigured()) return Promise.resolve(base)

    if(localPromise) return localPromise

    if(!Settings.getBool('gateway_auto_local')) return Promise.resolve('')

    localPromise = probeLocal().then(result=>{
        if(result.ok) Log.log('local gateway found:', result.url)
        else localPromise = null

        return base
    }).catch(()=>{
        localPromise = null

        return base
    })

    return localPromise
}

export default {
    setBase,
    getBase,
    isConfigured,
    health,
    healthAt,
    probeLocal,
    ensureBase,
    localUrl,
    probe,
    startSession,
    status,
    stopSession,
    playlistUrl
}
