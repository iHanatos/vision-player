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
 *
 * options.audioOnly — видео устройство тянет само, перекодируем только звук.
 */
function buildTarget(profile, probe, options){
    options = options || {}

    let audioOnly = !!options.audioOnly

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
        let sourceCodec = probe.video.codec_name || ''
        let hdrType = (probe.video.hdr && probe.video.hdr.type) || 'sdr'

        if(!audioOnly && sourceHeight && sourceHeight < maxHeight){
            target.video.resolution = heightName(sourceHeight)
        }

        if(audioOnly){
            // Видео копируем как есть: ТВ его и так играет.
            // Если в потоке HDR, а профиль требует его переделать — так нельзя.
            let canCopy = sourceCodec === codec || sourceCodec === 'hevc' || sourceCodec === 'h264'

            if(hdrType !== 'sdr' && hdrMode !== 'keep') canCopy = false

            if(canCopy) target.video.codec = 'copy'
        }
        else if(sourceCodec === codec && (!probe.video.hdr || hdrMode === 'keep')){
            // Кодек тот же и HDR трогать не нужно — поток копируем как есть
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
 * Соответствие аудиокодеков тому, что браузер умеет декодировать.
 */
const CAPS_AUDIO = {
    aac: 'aac',
    ac3: 'ac3',
    eac3: 'eac3',
    dts: 'dts',
    dtshd: 'dts',
    flac: 'flac',
    opus: 'opus'
}

/**
 * Умеет ли устройство декодировать видеокодек и HDR без шлюза.
 *
 * Профиль описывает возможности ТВ, а не целевой кодек:
 * если ТВ умеет HEVC, то H.264 он тоже умеет.
 */
function canPlayVideo(profile, probe){
    if(!probe || !probe.video) return true

    let video = probe.video

    let codec = video.codec_name || ''
    let height = video.height || 0

    let hevc = /hevc/.test(profile.video.codec || '')
    let h264 = /h264/.test(profile.video.codec || '') || hevc

    if(codec === 'h264'){
        if(!h264) return false
    }
    else if(codec === 'hevc'){
        if(!hevc) return false

        let ten = /10/.test(video.profile || '') || /10/.test(video.pix_fmt || '')

        if(ten && profile.video.profile === 'main') return false
    }
    else if(codec === 'vp9'){
        if(!hevc && profile.id !== 'generic_safe') return false
    }
    else if(codec === 'av1'){
        if(!profile.video.av1) return false
    }
    else if(codec){
        // Неизвестный видеокодек безопаснее транскодировать
        return false
    }

    // Разрешение выше, чем устройство тянет
    if(height && height > (profile.video.maxHeight || 0)){
        if(!hevc || profile.video.profile !== 'main10') return false
    }

    // HDR, который телевизор не умеет
    let hdr = video.hdr || {}

    if(hdr.type === 'dolby_vision' && (profile.hdr.mode === 'sdr' || profile.hdr.dolbyVision === false)) return false

    if(hdr.type === 'hdr10' && profile.hdr.mode === 'sdr') return false

    if(hdr.type === 'hlg' && profile.hdr.mode === 'sdr') return false

    return true
}

/**
 * Умеет ли устройство декодировать аудиокодек.
 *
 * Список кодеков берётся из профиля устройства (у LG 2025 года, например,
 * нет DTS), а если движок реально умеет — доверяем пробе canPlayType.
 */
function canPlayAudio(profile, probe, caps){
    if(!probe || !probe.audio || !probe.audio.length) return true

    let audio = probe.audio[0]

    let codec = audio.codec_name || ''

    if(!codec) return true

    let list = (profile.audio && profile.audio.codecs) || []

    if(list.indexOf(codec) >= 0) return true

    // TrueHD и MLP браузер не декодирует никогда
    if(codec === 'truehd' || codec === 'mlp') return false

    let flag = CAPS_AUDIO[codec]

    if(flag && caps && caps[flag]) return true

    return false
}

/**
 * Умеет ли устройство поток без транскодирования.
 */
function canPlayNative(profile, probe, caps){
    if(!canPlayVideo(profile, probe)) return false

    if(!canPlayAudio(profile, probe, caps)) return false

    return true
}

/**
 * Главное решение: native или transcode.
 */
function decide(ctx){
    let settings = ctx.settings || Settings.all()

    let profile = ctx.profile
    let probe  = ctx.probe
    let caps   = ctx.caps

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

    let videoOk = canPlayVideo(profile, probe)
    let audioOk = canPlayAudio(profile, probe, caps)

    if(videoOk && audioOk){
        return { mode: 'native', reason: 'supported', target: null }
    }

    // Видео телевизор играет сам — перекодируем только звук.
    // Так работает LG G5 OLED: Dolby Vision держит нативно, а DTS не умеет.
    if(videoOk && !audioOk){
        let target = buildTarget(profile, probe, { audioOnly: true })

        if(target.video.codec === 'copy'){
            Log.log('policy: transcode audio only')

            return { mode: 'transcode', reason: 'unsupported_audio', target: target }
        }
    }

    Log.log('policy: transcode, reason unsupported codec for profile', profile.id)

    return { mode: 'transcode', reason: 'unsupported_codec', target: buildTarget(profile, probe) }
}

export default {
    decide,
    buildTarget,
    canPlayNative,
    canPlayVideo,
    canPlayAudio,
    resolutionName
}
