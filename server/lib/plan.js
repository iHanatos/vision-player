'use strict';

// Построение плана транскодирования по target из запроса POST /lv/session.
// Возвращает публичный объект plan (контракт docs/GATEWAY.md, раздел 3)
// и внутренний ops — конкретные аргументы для ffmpeg.

const path = require('path');
const ffmpeg = require('./ffmpeg');
const logger = require('./logger').createLogger('plan');

const RESOLUTIONS = {
    '2160p': [3840, 2160],
    '1440p': [2560, 1440],
    '1080p': [1920, 1080],
    '720p': [1280, 720],
    '480p': [854, 480]
};

// Алгоритмы фильтра tonemap (в нём нет bt2390 — он есть только в libplacebo).
const TONEMAP_FILTER_ALGOS = ['none', 'linear', 'gamma', 'clip', 'reinhard', 'hable', 'mobius'];

// Проверки возможностей идут по переданным caps — источник истины один.
function hasEncoder(caps, name) {
    if (!caps || !Array.isArray(caps.encoders)) return ffmpeg.hasEncoder(name);
    return caps.encoders.indexOf(name) !== -1;
}

function hasFilter(caps, name) {
    if (!caps || !Array.isArray(caps.filters)) return ffmpeg.hasFilter(name);
    return caps.filters.indexOf(name) !== -1;
}

function toNum(value, fallback) {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
}

function toPosInt(value) {
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0) return null;
    return Math.trunc(n);
}

function clampNum(value, min, max, fallback) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
}

function pickEnum(value, allowed, fallback, warnings, field) {
    if (value === undefined || value === null || value === '') return fallback;
    const text = String(value).toLowerCase();
    if (allowed.indexOf(text) !== -1) return text;
    warnings.push(field + ': unsupported value "' + value + '", using "' + fallback + '"');
    return fallback;
}

function parseRate(text) {
    if (!text) return null;
    const parts = String(text).split('/');
    const num = Number(parts[0]);
    const den = parts.length > 1 ? Number(parts[1]) : 1;
    if (!Number.isFinite(num) || !Number.isFinite(den) || den === 0) return null;
    const value = num / den;
    return Number.isFinite(value) ? Math.round(value * 1000) / 1000 : null;
}

// Приведение target к допустимым значениям (контракт, раздел 3).
function normalizeTarget(target) {
    const warnings = [];
    const src = target && typeof target === 'object' ? target : {};
    const video = src.video || {};
    const hdr = src.hdr || {};
    const audio = src.audio || {};
    const subs = src.subtitles || {};
    const hls = src.hls || {};
    const norm = audio.normalize || {};

    let fps = 'source';
    if (video.fps !== undefined && video.fps !== null && video.fps !== '') {
        if (typeof video.fps === 'number' || /^\d+(\.\d+)?$/.test(String(video.fps))) {
            fps = Number(video.fps);
        } else if (String(video.fps).toLowerCase() !== 'source') {
            warnings.push('video.fps: unsupported value "' + video.fps + '", using "source"');
        }
    }

    const out = {
        video: {
            codec: pickEnum(video.codec, ['h264', 'hevc', 'copy'], 'h264', warnings, 'video.codec'),
            profile: video.profile ? String(video.profile) : null,
            level: video.level ? String(video.level) : null,
            resolution: pickEnum(video.resolution, ['source', '2160p', '1440p', '1080p', '720p', '480p'], 'source', warnings, 'video.resolution'),
            fps: fps,
            bitrate: toPosInt(video.bitrate),
            crf: toPosInt(video.crf),
            preset: video.preset ? String(video.preset) : 'veryfast'
        },
        hdr: {
            mode: pickEnum(hdr.mode, ['auto', 'keep', 'hdr10', 'sdr'], 'auto', warnings, 'hdr.mode'),
            tone_map: pickEnum(hdr.tone_map, ['hable', 'mobius', 'reinhard', 'clip', 'bt2390'], 'hable', warnings, 'hdr.tone_map'),
            peak_nits: toPosInt(hdr.peak_nits) || 1000,
            passthrough: hdr.passthrough === true
        },
        audio: {
            codec: pickEnum(audio.codec, ['aac', 'ac3', 'eac3', 'copy'], 'aac', warnings, 'audio.codec'),
            channels: (function () {
                const n = Number(audio.channels);
                if ([1, 2, 6].indexOf(n) !== -1) return n;
                if (audio.channels !== undefined && audio.channels !== null) {
                    warnings.push('audio.channels: unsupported value "' + audio.channels + '", using 2');
                }
                return 2;
            })(),
            bitrate: toPosInt(audio.bitrate) || 192000,
            normalize: {
                enabled: norm.enabled === true,
                mode: pickEnum(norm.mode, ['loudnorm', 'dynaudnorm', 'none'], 'loudnorm', warnings, 'audio.normalize.mode'),
                target_lufs: toNum(norm.target_lufs, -16),
                true_peak: toNum(norm.true_peak, -1.5),
                lra: toNum(norm.lra, 11)
            }
        },
        subtitles: {
            mode: pickEnum(subs.mode, ['none', 'burn', 'stream'], 'none', warnings, 'subtitles.mode'),
            burn_index: Number.isFinite(Number(subs.burn_index)) ? Math.trunc(Number(subs.burn_index)) : -1,
            font: subs.font ? String(subs.font) : 'Noto Sans',
            font_size: toPosInt(subs.font_size) || 24,
            url: subs.url ? String(subs.url) : null
        },
        hls: {
            segment_seconds: clampNum(hls.segment_seconds, 1, 30, 4),
            segment_type: pickEnum(hls.segment_type, ['mpegts', 'fmp4'], 'mpegts', warnings, 'hls.segment_type'),
            playlist_type: pickEnum(hls.playlist_type, ['live', 'vod'], 'live', warnings, 'hls.playlist_type'),
            list_size: clampNum(hls.list_size, 1, 100, 8)
        }
    };

    if (out.audio.normalize.mode === 'none') out.audio.normalize.enabled = false;
    return { target: out, warnings: warnings };
}

// Экранирование пути для фильтра subtitles. Путь всегда подставляется в
// одинарные кавычки: внутри них бэкслеш сохраняется до разбора опций,
// поэтому экранированное двоеточие (диск Windows) не разрывает цепочку.
function escapeFilterPath(value) {
    return String(value)
        .replace(/\\/g, '/')
        .replace(/'/g, '')
        .replace(/:/g, '\\:');
}

function subtitleExtension(url) {
    const clean = String(url || '').split(/[?#]/)[0];
    const ext = path.extname(clean).toLowerCase();
    if (['.srt', '.ass', '.ssa', '.vtt', '.sub'].indexOf(ext) !== -1) return ext;
    return '.srt';
}

// Цепочка фильтров для HDR→SDR (контракт, раздел 9).
function buildTonemapChain(toneMap, video, caps, warnings) {
    const lp = caps.libplacebo || { option: 'tonemapping', maps: {} };
    if (caps.has_libplacebo) {
        const key = String(toneMap).toLowerCase().replace(/[^a-z0-9]/g, '');
        const enumName = lp.maps[key] || toneMap;
        return 'libplacebo=colorspace=bt709:' + lp.option + '=' + enumName;
    }

    if (!caps.has_zscale || !caps.has_tonemap) {
        warnings.push('neither libplacebo nor zscale/tonemap is available: HDR to SDR conversion is not possible');
        return null;
    }

    let algo = String(toneMap).toLowerCase();
    if (TONEMAP_FILTER_ALGOS.indexOf(algo) === -1) {
        warnings.push('tone map "' + toneMap + '" requires libplacebo: hable is used instead');
        algo = 'hable';
    }

    // Явные входные параметры цвета: без них zscale не может построить путь
    // конвертации, если контейнер не содержит color_transfer/color_primaries.
    const setparams = [];
    if (caps.has_setparams) {
        const primaries = (video && video.color_primaries) || 'bt2020';
        const transfer = (video && video.color_transfer) || 'smpte2084';
        const matrix = (video && video.color_space) || 'bt2020nc';
        const range = (video && video.color_range) || 'tv';
        setparams.push('setparams=color_primaries=' + primaries + ':color_trc=' + transfer +
            ':colorspace=' + matrix + ':range=' + range);
    }

    return setparams.concat([
        'zscale=t=linear:npl=100',
        'format=gbrpf32le',
        'zscale=p=bt709',
        'tonemap=tonemap=' + algo + ':desat=0',
        'zscale=t=bt709:m=bt709:r=tv',
        'format=yuv420p'
    ]).join(',');
}

function buildVideoArgs(codec, t, hdrOut, video, caps, warnings) {
    const args = [];
    let use = codec;

    if (use === 'hevc' && !hasEncoder(caps, 'libx265')) {
        warnings.push('libx265 is not available: libx264 is used instead');
        use = 'h264';
    }
    if (use === 'h264' && !hasEncoder(caps, 'libx264')) {
        warnings.push('libx264 is not available: the video stream is copied');
        return { args: ['-c:v', 'copy'], codec: 'copy' };
    }

    if (use === 'copy') return { args: ['-c:v', 'copy'], codec: 'copy' };

    if (use === 'hevc') {
        args.push('-c:v', 'libx265', '-preset', t.preset, '-tag:v', 'hvc1');
        if (t.profile === 'main10') args.push('-profile:v', 'main10');
        else if (t.profile && t.profile !== 'main') {
            warnings.push('video.profile "' + t.profile + '" is not applicable to HEVC: ignored');
        }
        if (t.crf !== null) args.push('-crf', String(t.crf));
        else if (t.bitrate !== null) args.push('-b:v', String(t.bitrate));
        if (t.level) args.push('-level:v', t.level);
        if (hdrOut === 'hdr10') {
            args.push('-pix_fmt', 'yuv420p10le');
            args.push('-color_primaries', 'bt2020', '-color_trc', 'smpte2084', '-colorspace', 'bt2020nc');
            const md = video && video.hdr ? video.hdr.hdr10.master_display : null;
            const cll = video && video.hdr ? video.hdr.hdr10.cll : null;
            if (md && md.white_x !== null && md.white_x !== undefined) {
                const master = '--master-display=G(' + md.green_x + ',' + md.green_y + ')B(' + md.blue_x + ',' +
                    md.blue_y + ')R(' + md.red_x + ',' + md.red_y + ')WP(' + md.white_x + ',' + md.white_y +
                    ')L(' + md.max_luminance + ',' + md.min_luminance + ')';
                const params = [master];
                if (cll && cll.max_cll !== null && cll.max_cll !== undefined) {
                    params.push('max-cll=' + cll.max_cll + ',' + (cll.max_fall !== null && cll.max_fall !== undefined ? cll.max_fall : 0));
                }
                args.push('-x265-params', params.join(','));
            }
        } else {
            args.push('-pix_fmt', 'yuv420p');
            if (hdrOut === 'sdr') {
                args.push('-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709');
            }
        }
    } else {
        args.push('-c:v', 'libx264', '-preset', t.preset);
        if (t.profile) args.push('-profile:v', t.profile);
        else args.push('-profile:v', 'high');
        if (t.crf !== null) args.push('-crf', String(t.crf));
        else if (t.bitrate !== null) args.push('-b:v', String(t.bitrate));
        if (t.level) args.push('-level:v', t.level);
        args.push('-pix_fmt', 'yuv420p');
        if (hdrOut === 'sdr') {
            args.push('-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709');
        }
    }

    return { args: args, codec: use };
}

function buildAudioArgs(t, probeResult, caps, warnings) {
    const args = [];
    const srcAudio = (probeResult.audio && probeResult.audio.length) ? probeResult.audio[0] : null;
    let codec = t.codec;

    if (codec === 'copy' && t.normalize.enabled) {
        warnings.push('audio normalization requires re-encoding: audio codec changed to aac');
        codec = 'aac';
    }
    if (codec !== 'copy' && !hasEncoder(caps, codec)) {
        warnings.push('audio encoder "' + codec + '" is not available: aac is used instead');
        codec = 'aac';
    }

    if (codec === 'copy') return { args: ['-c:a', 'copy'], codec: 'copy', filter: null };

    args.push('-c:a', codec);
    if (codec === 'aac') args.push('-b:a', Math.round(t.bitrate / 1000) + 'k');
    else args.push('-b:a', '640k');

    const srcChannels = srcAudio ? srcAudio.channels : null;
    if (t.channels && srcChannels !== t.channels) args.push('-ac', String(t.channels));

    let filter = null;
    if (t.normalize.enabled) {
        if (t.normalize.mode === 'loudnorm') {
            if (!caps.has_loudnorm) warnings.push('loudnorm is not available: normalization is disabled');
            else filter = 'loudnorm=I=' + t.normalize.target_lufs + ':TP=' + t.normalize.true_peak + ':LRA=' + t.normalize.lra;
        } else if (t.normalize.mode === 'dynaudnorm') {
            if (!caps.has_dynaudnorm) warnings.push('dynaudnorm is not available: normalization is disabled');
            else filter = 'dynaudnorm=f=150:g=15:p=0.9';
        }
    }

    return { args: args, codec: codec, filter: filter };
}

// Основная функция построения плана.
function buildPlan(ctx) {
    const context = ctx || {};
    const caps = context.caps || {};
    const probeResult = context.probeResult || {};
    const normalized = normalizeTarget(context.target);
    const t = normalized.target;
    const warnings = normalized.warnings.slice();

    const video = probeResult.video || null;
    const srcHdr = video ? video.hdr.type : 'sdr';
    const dvInfo = video ? video.hdr.dolby_vision : { profile: null };
    const dvProfile = dvInfo ? dvInfo.profile : null;
    const dvDetected = srcHdr === 'dolby_vision';
    const hasDovi = !!(caps.dovi && caps.dovi.available);

    // --- Режим HDR ---
    let hdrMode = t.hdr.mode;
    if (hdrMode === 'auto') {
        hdrMode = (srcHdr === 'sdr') ? 'sdr' : (t.hdr.passthrough ? 'keep' : 'sdr');
        warnings.push('hdr.mode=auto resolved to "' + hdrMode + '" (source type: ' + srcHdr + ')');
    }

    let videoCodec = t.video.codec;
    if (hdrMode === 'keep' && videoCodec !== 'copy') {
        warnings.push('hdr.mode=keep requires a video stream copy: video codec changed to copy');
        videoCodec = 'copy';
    }
    if (videoCodec === 'copy' && hdrMode !== 'keep') {
        warnings.push('video codec copy cannot be combined with hdr.mode=' + hdrMode + ': re-encoding is required');
        videoCodec = 'h264';
    }

    let hdrOut;
    if (hdrMode === 'keep') hdrOut = srcHdr;
    else if (hdrMode === 'hdr10') {
        if (srcHdr === 'sdr') {
            warnings.push('hdr.mode=hdr10 is ignored: the source is SDR');
            hdrOut = 'sdr';
        } else {
            hdrOut = 'hdr10';
        }
    } else {
        hdrOut = 'sdr';
    }
    if (videoCodec === 'copy') hdrOut = srcHdr === 'dolby_vision' ? 'dolby_vision' : srcHdr;

    // --- Dolby Vision: лестница возможностей ---
    let dvConversion = null;
    let dvPrepass = null;
    if (dvDetected && hdrOut !== 'dolby_vision') {
        if (hasDovi) {
            if (dvProfile === 5) {
                dvPrepass = { tool: 'dovi_tool', mode: 3, discard: false };
                dvConversion = 'dovi_tool -m 3 convert';
            } else {
                dvPrepass = { tool: 'dovi_tool', mode: 2, discard: true };
                dvConversion = 'dovi_tool -m 2 convert --discard';
            }
        } else {
            warnings.push('Dolby Vision detected without dovi_tool: the base layer is used and colors may be inaccurate');
        }
    }

    // --- Тонмаппинг ---
    let tonemapChain = null;
    const needTonemap = hdrOut === 'sdr' && (srcHdr === 'hdr10' || srcHdr === 'hlg' || srcHdr === 'dolby_vision');
    if (needTonemap) {
        tonemapChain = buildTonemapChain(t.hdr.tone_map, video, caps, warnings);
        if (dvDetected && !hasDovi) {
            warnings.push('Dolby Vision was tonemapped without dovi_tool: the result may have inaccurate colors');
        }
    } else if (dvDetected && hdrOut === 'dolby_vision') {
        dvConversion = dvConversion || 'copy (Dolby Vision metadata preserved)';
    }

    // --- Разрешение и масштабирование ---
    const srcW = video ? video.width : null;
    const srcH = video ? video.height : null;
    let resolutionLabel = 'source';
    let scaleChain = null;
    if (t.video.resolution !== 'source' && RESOLUTIONS[t.video.resolution]) {
        const box = RESOLUTIONS[t.video.resolution];
        if (srcH === null || srcH > box[1]) {
            resolutionLabel = box[0] + 'x' + box[1];
            scaleChain = 'scale=w=' + box[0] + ':h=' + box[1] +
                ':force_original_aspect_ratio=decrease:force_divisible_by=2:flags=lanczos';
        } else {
            // Апскейл не делаем — выход остаётся в исходном разрешении.
            resolutionLabel = (srcW || box[0]) + 'x' + (srcH || box[1]);
            warnings.push('the source is smaller than ' + t.video.resolution +
                ': the output resolution stays ' + resolutionLabel);
        }
    } else if (srcW && srcH) {
        resolutionLabel = srcW + 'x' + srcH;
    }

    // --- Частота кадров ---
    let fpsValue = null;
    let fpsArgs = [];
    if (typeof t.video.fps === 'number') {
        fpsValue = t.video.fps;
        fpsArgs = ['-r', String(t.video.fps)];
    } else {
        fpsValue = video ? parseRate(video.avg_frame_rate) : null;
    }

    // --- Кодек видео ---
    const videoArgs = buildVideoArgs(videoCodec, t.video, hdrOut, video, caps, warnings);
    videoCodec = videoArgs.codec;

    // Заданная частота кадров.
    if (fpsArgs.length) videoArgs.args = videoArgs.args.concat(fpsArgs);

    // Выравнивание ключевых кадров по длине сегмента: иначе HLS-сегменты
    // получаются длиннее hls_time (муxer режет только по ключевым кадрам).
    if (videoCodec !== 'copy') {
        const segmentSeconds = t.hls.segment_seconds;
        if (fpsValue) {
            const gop = Math.max(1, Math.round(fpsValue * segmentSeconds));
            videoArgs.args.push('-g', String(gop));
        }
        videoArgs.args.push('-force_key_frames', 'expr:gte(t,n_forced*' + segmentSeconds + ')');
    }

    if (videoCodec === 'copy') {
        // Поток копируется: ни фильтров, ни конвертации HDR/DV быть не может.
        if (tonemapChain || scaleChain) {
            warnings.push('the video stream is copied: HDR conversion and rescaling are not possible');
        }
        tonemapChain = null;
        scaleChain = null;
        resolutionLabel = (srcW && srcH) ? srcW + 'x' + srcH : 'source';
        hdrOut = srcHdr === 'dolby_vision' ? 'dolby_vision' : srcHdr;
    }

    // --- Аудио ---
    const audioArgs = buildAudioArgs(t.audio, probeResult, caps, warnings);

    // --- Субтитры ---
    const subtitleStreams = probeResult.subtitle || [];
    let subtitleStreamIndex = null;
    if (t.subtitles.mode === 'stream') {
        // Дорожка берётся из самого источника.
        if (t.subtitles.burn_index >= 0) {
            const found = subtitleStreams.find(function (s) { return s.index === t.subtitles.burn_index; });
            if (found) subtitleStreamIndex = found.index;
        }
        if (subtitleStreamIndex === null && subtitleStreams.length) subtitleStreamIndex = subtitleStreams[0].index;
        if (subtitleStreamIndex === null) {
            warnings.push('subtitles.mode=stream is ignored: the source has no subtitle streams');
        }
    }

    let subtitleFile = null;
    let subtitleVttPath = null;
    const filters = [];
    if (scaleChain) filters.push(scaleChain);
    if (tonemapChain) filters.push(tonemapChain);

    if (t.subtitles.mode === 'burn') {
        if (!t.subtitles.url) {
            warnings.push('subtitles.mode=burn is ignored: subtitles.url is not provided');
        } else if (videoCodec === 'copy') {
            warnings.push('subtitles.mode=burn is ignored: the video stream is copied, subtitles cannot be rendered');
        } else if (!caps.has_subtitles) {
            warnings.push('subtitles.mode=burn is ignored: the subtitles filter is not available in this ffmpeg build');
        } else {
            subtitleFile = path.join(context.tmpDir, 'subs' + subtitleExtension(t.subtitles.url));
            const style = 'FontName=' + t.subtitles.font + ',FontSize=' + t.subtitles.font_size;
            // В ffmpeg 8 опция filename у фильтра read-only — имя передаётся через алиас f=.
            const nameArg = caps.subtitles_f_alias ? 'f=' : '';
            filters.push('subtitles=' + nameArg + '\'' + escapeFilterPath(subtitleFile) +
                '\':force_style=\'' + style + '\'');
        }
    } else if (t.subtitles.mode === 'stream' && subtitleStreamIndex !== null) {
        // VTT готовится отдельным процессом ffmpeg: дополнительный выход в том же
        // процессе обрывал бы основной HLS-поток на конце дорожки субтитров.
        subtitleVttPath = path.join(context.tmpDir, 'subs_' + subtitleStreamIndex + '.vtt');
    }

    const videoFilter = filters.length ? filters.join(',') : null;

    // --- Потоки ---
    const maps = [];
    const videoIndex = probeResult._stream_index_map ? probeResult._stream_index_map.video : null;
    const audioIndex = probeResult.audio && probeResult.audio.length ? probeResult.audio[0].index : null;
    if (videoIndex !== null && videoIndex !== undefined) maps.push('0:' + videoIndex);
    if (audioIndex !== null && audioIndex !== undefined) maps.push('0:' + audioIndex);

    const tmpDir = context.tmpDir;
    const segmentExt = t.hls.segment_type === 'fmp4' ? '.m4s' : '.ts';
    const hls = {
        tmpDir: tmpDir,
        segmentSeconds: t.hls.segment_seconds,
        segmentType: t.hls.segment_type,
        playlistType: t.hls.playlist_type,
        listSize: t.hls.list_size,
        flags: 'delete_segments+independent_segments+program_date_time',
        segmentPattern: path.join(tmpDir, 'seg%05d' + segmentExt),
        playlistPath: path.join(tmpDir, 'index.m3u8')
    };

    const ops = {
        input: {
            url: context.url,
            headers: context.headers || {},
            startOffset: Number(context.startOffset || 0)
        },
        maps: maps,
        videoCodecArgs: videoArgs.args,
        videoFilter: videoFilter,
        audioCodecArgs: audioArgs.args,
        audioFilter: audioArgs.filter,
        subtitle: {
            mode: t.subtitles.mode,
            file: subtitleFile,
            url: t.subtitles.url,
            streamIndex: subtitleStreamIndex,
            vttPath: subtitleVttPath
        },
        dv: {
            detected: dvDetected,
            profile: dvProfile,
            prepass: dvPrepass
        },
        hls: hls
    };

    const argsPreview = ffmpeg.buildArgs(ops);

    const plan = {
        video_codec: videoCodec,
        resolution: resolutionLabel,
        fps: fpsValue,
        hdr_out: hdrOut,
        audio_codec: audioArgs.codec,
        audio_channels: t.audio.channels,
        normalize: !!audioArgs.filter,
        dv_conversion: dvConversion,
        ffmpeg_args_preview: argsPreview
    };

    logger.debug('план готов:', JSON.stringify({ plan: plan, warnings: warnings }));

    return { plan: plan, ops: ops, warnings: warnings, target: t };
}

module.exports = {
    buildPlan: buildPlan,
    normalizeTarget: normalizeTarget,
    buildTonemapChain: buildTonemapChain,
    escapeFilterPath: escapeFilterPath,
    RESOLUTIONS: RESOLUTIONS
};
