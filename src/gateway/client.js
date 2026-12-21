/**
 * Клиент шлюза транскодирования.
 *
 * Используется XMLHttpRequest, а не fetch: на webOS 3.x (LG G5 OLED)
 * fetch в движке отсутствует, а XHR работает везде.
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
    return new Promise((resolve, reject)=>{
        if(!isConfigured()){
            reject(new Error('gateway_not_configured'))
            return
        }

        let xhr = new XMLHttpRequest()

        let url = base + path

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

export default {
    setBase,
    getBase,
    isConfigured,
    health,
    probe,
    startSession,
    status,
    stopSession,
    playlistUrl
}
