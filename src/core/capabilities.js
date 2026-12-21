/**
 * Определение возможностей устройства.
 *
 * Плеер умеет работать на самых разных платформах (webOS 3.x … webOS 22,
 * Tizen, Android, десктоп), поэтому список поддерживаемых кодеков
 * определяется в runtime через canPlayType, а не по вендору.
 */

import Log from './log.js'

let cached = null

function canPlayType(video, type){
    try{
        if(!video || typeof video.canPlayType !== 'function') return ''

        return video.canPlayType(type) || ''
    }
    catch(e){
        return ''
    }
}

function probe(){
    if(cached) return cached

    let video = document.createElement('video')
    let audio = document.createElement('audio')

    let mse = false

    try{ mse = typeof window.MediaSource !== 'undefined' || typeof window.ManagedMediaSource !== 'undefined' }
    catch(e){}

    let nativeHls = canPlayType(video, 'application/vnd.apple.mpegurl') !== '' ||
                    canPlayType(video, 'application/x-mpegURL') !== ''

    let h264 = canPlayType(video, 'video/mp4; codecs="avc1.42E01E"') !== ''
    let hevc = canPlayType(video, 'video/mp4; codecs="hvc1.1.6.L93.B0"') !== ''
    let hevcMain10 = canPlayType(video, 'video/mp4; codecs="hvc1.2.4.L120.B0"') !== ''
    let vp9 = canPlayType(video, 'video/webm; codecs="vp9"') !== ''
    let av1 = canPlayType(video, 'video/mp4; codecs="av01.0.05M.08"') !== ''

    let aac = canPlayType(audio, 'audio/mp4; codecs="mp4a.40.2"') !== ''
    let ac3 = canPlayType(audio, 'audio/mp4; codecs="ac-3"') !== ''
    let eac3 = canPlayType(audio, 'audio/mp4; codecs="ec-3"') !== ''
    let dts = canPlayType(audio, 'audio/mp4; codecs="dtsc"') !== ''
    let opus = canPlayType(audio, 'audio/ogg; codecs="opus"') !== ''
    let flac = canPlayType(audio, 'audio/flac') !== ''

    // HDR требует PQ и bt2020 в WebKit-подобных движках, в Chromium проверяем
    // через поддержку HEVC Main10 и наличие расширения mediaCapabilities
    let hdr = hevcMain10 || vp9

    let dolbyVision = false

    try{
        if(window.mediaCapabilities && window.mediaCapabilities.decodingInfo){
            let info = window.mediaCapabilities.decodingInfo({
                type: 'file',
                video: {
                    contentType: 'video/mp4; codecs="hvc1.2.4.L120.B0"',
                    width: 3840,
                    height: 2160,
                    bitrate: 20000000,
                    framerate: 24
                }
            })

            dolbyVision = !!(info && info.supported && info.keySystemAccess)
        }
    }
    catch(e){}

    let webAudio = false

    try{
        let Ctx = window.AudioContext || window.webkitAudioContext

        webAudio = typeof Ctx === 'function'
    }
    catch(e){}

    let pictureInPicture = false

    try{ pictureInPicture = !!document.pictureInPictureEnabled }
    catch(e){}

    cached = {
        mse,
        nativeHls,
        h264,
        hevc,
        hevcMain10,
        vp9,
        av1,
        aac,
        ac3,
        eac3,
        dts,
        opus,
        flac,
        hdr,
        dolbyVision,
        webAudio,
        pictureInPicture,
        userAgent: navigator.userAgent
    }

    Log.log('capabilities:', cached)

    return cached
}

function canPlay(codec){
    let caps = probe()

    switch(codec){
        case 'h264': return caps.h264
        case 'hevc': return caps.hevc
        case 'hevcMain10': return caps.hevcMain10
        case 'vp9': return caps.vp9
        case 'av1': return caps.av1
        case 'aac': return caps.aac
        case 'ac3': return caps.ac3
        case 'eac3': return caps.eac3
        case 'dts': return caps.dts
        case 'opus': return caps.opus
        case 'flac': return caps.flac
        default: return false
    }
}

function reset(){
    cached = null
}

export default {
    probe,
    canPlay,
    reset
}
