/**
 * Политика выбора режима воспроизведения.
 *
 * Решает, играть поток как есть (нативный декодер телевизора)
 * или отдать его на шлюз транскодирования.
 */

import Settings from '../core/settings.js'
import Log from '../core/log.js'

function heightName(height){
    switch(height){
        case 2160: return '2160p'
        case 1440: return '1440p'
        case 1080: return '1080p'
        case 720: return '720p'
        case 480: return '480p'
        default: return 'source'
    }
}

function resolutionName(height){
    let name = heightName(height)

    return name === 'source' ? '1080p' : name
}

/**
 * Собрать параметры транскодирования под профиль устройства.
 */
function buildTarget(profile, probe){
    let settings = Settings.all()

    let codec    = profile.video.codec || 'h264'
    let maxHeight = profile.video.maxHeight || 1080
    let channels = profile.audio.channels || 2

    let hdrMode = settings.custom_hdr_mode || 'auto'

    if(profile.id !== 'custom') hdrMode = profile.hdr.mode || 'auto'

    if(settings.hdr_pass_through) hdrMode = 'keep'

    let normalize = {
        enabled: !!settings.normalize_audio,
        mode: 'loudnorm',
        target_lufs: parseFloat(settings.normalize_lufs) || -16,
        true_peak: parseFloat(settings.normalize_true_peak) || -1.5,
        lra: 11
    }

    let target = {
        video: {
            codec: codec,
            profile: profile.video.profile || 'high',
            level: profile.video.level || '4.2',
            resolution: resolutionName(maxHeight),
            fps: 'source',
            bitrate: 'source'
        },
        hdr: {
            mode: hdrMode,
            tone_map: settings.tone_map || 'hable',
            passthrough: settings.hdr_pass_through ? true : false
        },
        audio: {
            codec: profile.audio.codec || 'aac',
            channels: channels,
            bitrate: channels >= 6 ? 640000 : 192000,
            normalize: normalize
        },
        subtitles: {
            mode: 'none'
        },
        hls: {
            segment_seconds: parseInt(settings.preload_seconds, 10) > 0 ? 4 : 4,
            segment_type: 'mpegts',
            playlist_type: 'live',
            list_size: 8
        }
    }

    // Если источник известен и он проще цели — не понижаем качество зря
    if(probe && probe.video){
        let sourceHeight = probe.video.height || 0

        if(sourceHeight && sourceHeight < maxHeight){
            target.video.resolution = heightName(sourceHeight)
        }

        let sourceCodec = probe.video.codec_name || ''

        if(sourceCodec === codec && !probe.video.hdr){
            target.video.codec = 'copy'
        }

        if(probe.audio && probe.audio.length){
            let sourceAudio = probe.audio[0]

            if(sourceAudio.codec_name === target.audio.codec && channels >= (sourceAudio.channels || 2)){
                target.audio.codec = 'copy'
            }
        }
    }

    return target
}

/**
 * Умеет ли устройство поток без транскодирования.
 */
function canPlayNative(profile, probe){
    if(!probe || !probe.video) return true

    let video = probe.video

    let codec = video.codec_name || ''

    if(codec === 'h264'){
        if(!profile.video.codec.match(/h264/)) return false
    }
    else if(codec === 'hevc'){
        if(!profile.video.codec.match(/hevc/)) return false

        let ten = /10/.test(video.profile || '') || /10/.test(video.pix_fmt || '')

        if(ten && profile.video.profile === 'main') return false
    }
    else if(codec === 'vp9'){
        if(profile.id !== 'generic_safe' && profile.video.codec !== 'hevc') return false
    }
    else if(codec && codec !== 'av1'){
        // Неизвестный видеокодек безопаснее транскодировать
        return false
    }

    if(probe.audio && probe.audio.length){
        let audio = probe.audio[0]

        let audioCodec = audio.codec_name || ''

        let unsupported = ['dts','dtshd','truehd','mlp','flac','opus','pcm_s16le','pcm_s24le','vorbis','wmav2'].indexOf(audioCodec) >= 0

        if(unsupported) return false

        if(audioCodec === 'ac3' && !profile.audio.allowAc3) return false
        if(audioCodec === 'eac3' && !profile.audio.allowEac3) return false

        let channels = audio.channels || 2

        if(channels > (profile.audio.channels || 2) && !profile.audio.allowAc3) return false
    }

    // HDR, который телевизор не умеет
    let hdr = video.hdr || {}

    if(hdr.type === 'dolby_vision' && profile.hdr.mode === 'sdr') return false

    if(hdr.type === 'hdr10' && profile.hdr.mode === 'sdr') return false

    if(hdr.type === 'hlg' && profile.hdr.mode === 'sdr') return false

    return true
}

/**
 * Главное решение: native или transcode.
 */
function decide(ctx){
    let settings = ctx.settings || Settings.all()

    let profile = ctx.profile
    let probe  = ctx.probe

    if(settings.mode === 'native'){
        return { mode: 'native', reason: 'forced_native', target: null }
    }

    if(!ctx.gatewayAvailable){
        return { mode: 'native', reason: 'gateway_unavailable', target: null }
    }

    if(settings.mode === 'transcode'){
        return { mode: 'transcode', reason: 'forced_transcode', target: buildTarget(profile, probe) }
    }

    if(!probe){
        // Без пробы не знаем кодеков источника — безопаснее нативно,
        // шлюз всё равно может быть включён принудительно
        return { mode: 'native', reason: 'no_probe', target: null }
    }

    if(canPlayNative(profile, probe)){
        return { mode: 'native', reason: 'supported', target: null }
    }

    Log.log('policy: transcode, reason unsupported codec for profile', profile.id)

    return { mode: 'transcode', reason: 'unsupported_codec', target: buildTarget(profile, probe) }
}

export default {
    decide,
    buildTarget,
    canPlayNative,
    resolutionName
}
