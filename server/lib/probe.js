'use strict';

// Проба исходника через ffprobe и нормализация результата в формат контракта
// docs/GATEWAY.md (раздел 2). Зависимостей нет.

const { spawn } = require('child_process');
const logger = require('./logger').createLogger('probe');

function toNum(value) {
    if (value === undefined || value === null || value === '') return null;
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
}

function toInt(value) {
    const n = toNum(value);
    return n === null ? null : Math.trunc(n);
}

function firstDefined() {
    for (let i = 0; i < arguments.length; i++) {
        if (arguments[i] !== undefined && arguments[i] !== null) return arguments[i];
    }
    return null;
}

// Поиск Dolby Vision: и в side_data_list, и в плоских полях новых ffprobe.
function detectDolbyVision(stream) {
    const res = {
        detected: false,
        profile: null,
        level: null,
        compat_id: null,
        rpu_present: false,
        signals: []
    };
    if (!stream) return res;

    const sideData = Array.isArray(stream.side_data_list) ? stream.side_data_list : [];
    let sawDvSideData = false;

    for (const item of sideData) {
        const type = String(item.side_data_type || '');
        if (/dovi/i.test(type)) {
            sawDvSideData = true;
            res.signals.push('side_data');
            res.profile = toInt(firstDefined(item.dv_profile, res.profile));
            res.level = toInt(firstDefined(item.dv_level, res.level));
            res.compat_id = toInt(firstDefined(
                item.dv_compat_id,
                item.dv_bl_signal_compat_id,
                res.compat_id
            ));
            if (item.rpu_present !== undefined && item.rpu_present !== null) {
                res.rpu_present = !!Number(item.rpu_present);
            }
        }
    }

    // Плоские поля (ffmpeg 7/8): dv_profile, dv_level, dv_compat_id.
    if (stream.dv_profile !== undefined && stream.dv_profile !== null) {
        res.profile = toInt(stream.dv_profile);
        res.signals.push('flat_dv_profile');
    }
    if (stream.dv_level !== undefined && stream.dv_level !== null) res.level = toInt(stream.dv_level);
    if (stream.dv_compat_id !== undefined && stream.dv_compat_id !== null) res.compat_id = toInt(stream.dv_compat_id);
    if (stream.rpu_present !== undefined && stream.rpu_present !== null) {
        res.rpu_present = !!Number(stream.rpu_present);
    }

    const tag = String(stream.codec_tag_string || '').toLowerCase();
    const codecName = String(stream.codec_name || '').toLowerCase();

    if (codecName === 'dovi') {
        res.signals.push('codec_dovi');
        res.detected = true;
    }
    if (tag === 'dvhe' || tag === 'dvh1') {
        res.signals.push('codec_tag_' + tag);
        res.detected = true;
    } else if (tag === 'hvc1') {
        // hvc1 — неоднозначный тег: это обычный HEVC. Как признак DV он
        // засчитывается только вместе с DV-метаданными (side_data/flat dv_profile),
        // иначе HDR10-файлы ошибочно считались бы Dolby Vision.
        res.signals.push('codec_tag_hvc1');
    }

    if (sawDvSideData) res.detected = true;
    if (res.profile !== null) res.detected = true;

    return res;
}

// Метаданные HDR10: mastering display и content light level из side_data.
function detectHdr10Metadata(stream) {
    const meta = { master_display: null, cll: null };
    if (!stream) return meta;

    const sideData = Array.isArray(stream.side_data_list) ? stream.side_data_list : [];
    for (const item of sideData) {
        const type = String(item.side_data_type || '');
        if (/mastering display/i.test(type)) {
            meta.master_display = {
                red_x: toNum(item.red_x),
                red_y: toNum(item.red_y),
                green_x: toNum(item.green_x),
                green_y: toNum(item.green_y),
                blue_x: toNum(item.blue_x),
                blue_y: toNum(item.blue_y),
                white_x: toNum(item.white_x),
                white_y: toNum(item.white_y),
                min_luminance: toNum(item.min_luminance),
                max_luminance: toNum(item.max_luminance)
            };
        } else if (/content light/i.test(type)) {
            meta.cll = {
                max_cll: toNum(firstDefined(item.max_cll, item.MaxCLL)),
                max_fall: toNum(firstDefined(item.max_fall, item.MaxFALL))
            };
        }
    }
    return meta;
}

// Определение типа HDR: dolby_vision | hdr10 | hlg | sdr.
function detectHdrType(stream, dv) {
    const transfer = stream ? String(stream.color_transfer || '').toLowerCase() : '';
    const primaries = stream ? String(stream.color_primaries || '').toLowerCase() : '';

    if (dv.detected) return 'dolby_vision';
    if (transfer === 'smpte2084' && (primaries === 'bt2020' || primaries === '')) return 'hdr10';
    if (transfer === 'arib-std-b67') return 'hlg';
    return 'sdr';
}

function pickVideoStream(streams) {
    // Основной видеопоток — первый с наибольшим числом кадров/разрешением.
    let best = null;
    let bestScore = -1;
    for (const s of streams) {
        if (s.codec_type !== 'video') continue;
        // Картинки (attached pic) пропускаем, если есть обычный видеопоток.
        if (s.disposition && Number(s.disposition.attached_pic) === 1 && streams.some(function (x) {
            return x.codec_type === 'video' && !(x.disposition && Number(x.disposition.attached_pic) === 1);
        })) continue;
        const score = (Number(s.width) || 0) * (Number(s.height) || 0);
        if (score > bestScore) {
            bestScore = score;
            best = s;
        }
    }
    return best;
}

// Нормализация сырого ответа ffprobe в формат контракта.
function normalize(raw, ctx) {
    const context = ctx || {};
    const warnings = [];
    const streams = Array.isArray(raw.streams) ? raw.streams : [];
    const fmt = raw.format || {};

    const format = {
        duration: toNum(fmt.duration),
        bit_rate: toNum(fmt.bit_rate),
        format_name: fmt.format_name ? String(fmt.format_name) : null,
        size: toNum(fmt.size)
    };

    const videoStream = pickVideoStream(streams);
    const audioStreams = streams.filter(function (s) { return s.codec_type === 'audio'; });
    const subtitleStreams = streams.filter(function (s) { return s.codec_type === 'subtitle'; });

    let video = null;
    if (videoStream) {
        const dv = detectDolbyVision(videoStream);
        const hdr10 = detectHdr10Metadata(videoStream);
        const hdrType = detectHdrType(videoStream, dv);

        video = {
            index: toInt(videoStream.index),
            codec_name: videoStream.codec_name ? String(videoStream.codec_name) : null,
            profile: videoStream.profile ? String(videoStream.profile) : null,
            level: toInt(videoStream.level),
            width: toInt(videoStream.width),
            height: toInt(videoStream.height),
            pix_fmt: videoStream.pix_fmt ? String(videoStream.pix_fmt) : null,
            bits_per_raw_sample: toInt(videoStream.bits_per_raw_sample),
            r_frame_rate: videoStream.r_frame_rate ? String(videoStream.r_frame_rate) : null,
            avg_frame_rate: videoStream.avg_frame_rate ? String(videoStream.avg_frame_rate) : null,
            bit_rate: toNum(videoStream.bit_rate),
            color_range: videoStream.color_range ? String(videoStream.color_range) : null,
            color_space: videoStream.color_space ? String(videoStream.color_space) : null,
            color_transfer: videoStream.color_transfer ? String(videoStream.color_transfer) : null,
            color_primaries: videoStream.color_primaries ? String(videoStream.color_primaries) : null,
            hdr: {
                type: hdrType,
                dolby_vision: {
                    profile: dv.detected ? dv.profile : null,
                    level: dv.detected ? dv.level : null,
                    compat_id: dv.detected ? dv.compat_id : null,
                    rpu_present: dv.detected ? dv.rpu_present : false
                },
                hdr10: {
                    present: hdrType === 'hdr10',
                    master_display: hdr10.master_display,
                    cll: hdr10.cll
                },
                hlg: hdrType === 'hlg'
            }
        };

        if (dv.detected) {
            if (!context.hasDovi) {
                warnings.push('Dolby Vision profile ' + (dv.profile === null ? 'unknown' : dv.profile) +
                    ' detected without dovi_tool: conversion to HDR10 unavailable');
            } else if (dv.profile !== null && [5, 7, 8].indexOf(dv.profile) === -1) {
                warnings.push('Dolby Vision profile ' + dv.profile + ' is not one of the supported profiles (5, 7, 8)');
            }
            if (dv.profile === null) {
                warnings.push('Dolby Vision detected but profile could not be determined');
            }
        }
    } else {
        warnings.push('no video stream found');
    }

    const audio = audioStreams.map(function (s) {
        const tags = s.tags || {};
        return {
            index: toInt(s.index),
            codec_name: s.codec_name ? String(s.codec_name) : null,
            profile: s.profile ? String(s.profile) : null,
            channels: toInt(s.channels),
            channel_layout: s.channel_layout ? String(s.channel_layout) : null,
            sample_rate: toInt(s.sample_rate),
            bit_rate: toNum(s.bit_rate),
            language: tags.language ? String(tags.language) : null,
            title: tags.title ? String(tags.title) : null
        };
    });

    const subtitle = subtitleStreams.map(function (s) {
        const tags = s.tags || {};
        return {
            index: toInt(s.index),
            codec_name: s.codec_name ? String(s.codec_name) : null,
            language: tags.language ? String(tags.language) : null,
            title: tags.title ? String(tags.title) : null
        };
    });

    if (!audio.length) warnings.push('no audio streams found');

    return {
        format: format,
        video: video,
        audio: audio,
        subtitle: subtitle,
        warnings: warnings,
        // Внутренние данные (в контракт не входят, но нужны планировщику).
        _dv_signals: video ? detectDolbyVision(videoStream).signals : [],
        _stream_index_map: {
            video: video ? video.index : null,
            audio: audio.map(function (a) { return a.index; }),
            subtitle: subtitle.map(function (s) { return s.index; })
        }
    };
}

function buildHeaderArgs(url, headers) {
    const lines = [];
    const src = headers || {};
    for (const key of Object.keys(src)) {
        const value = src[key];
        if (value === undefined || value === null) continue;
        const text = String(value);
        if (!text.length) continue;
        lines.push(key + ': ' + text);
    }
    if (!lines.length) return [];
    if (!/^https?:\/\//i.test(String(url || ''))) return [];
    return ['-headers', lines.join('\r\n') + '\r\n'];
}

// Проба источника. Возвращает { ok:true, ... } либо { ok:false, error }.
function probe(url, opts) {
    const options = opts || {};
    const target = String(url || '');
    const timeout = Number(options.timeout || 20000);
    const ffprobe = options.ffprobePath || process.env.FFPROBE_PATH || 'ffprobe';

    if (!target) return Promise.resolve({ ok: false, error: 'url is required' });
    if (!/^https?:\/\//i.test(target)) {
        return Promise.resolve({ ok: false, error: 'unsupported url scheme (only http/https are supported)' });
    }

    const args = ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams'];
    const headerArgs = buildHeaderArgs(target, options.headers);
    for (const a of headerArgs) args.push(a);
    args.push(target);

    return new Promise(function (resolve) {
        let child = null;
        try {
            child = spawn(ffprobe, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
        } catch (err) {
            resolve({ ok: false, error: 'failed to spawn ffprobe: ' + String((err && err.message) || err) });
            return;
        }

        let out = '';
        let errOut = '';
        let timedOut = false;
        let settled = false;

        const timer = timeout > 0 ? setTimeout(function () {
            timedOut = true;
            try { child.kill('SIGKILL'); } catch (err) { /* уже мёртв */ }
        }, timeout) : null;

        if (child.stdout) {
            child.stdout.setEncoding('utf8');
            child.stdout.on('data', function (d) { out += d.toString('utf8'); });
        }
        if (child.stderr) {
            child.stderr.setEncoding('utf8');
            child.stderr.on('data', function (d) { errOut += d.toString('utf8'); });
        }

        function finish(result) {
            if (settled) return;
            settled = true;
            if (timer) clearTimeout(timer);
            resolve(result);
        }

        child.on('error', function (err) {
            finish({ ok: false, error: 'ffprobe is not available: ' + String((err && err.message) || err) });
        });

        child.on('close', function (code) {
            if (timedOut) {
                finish({ ok: false, error: 'probe timeout after ' + timeout + ' ms' });
                return;
            }
            if (code !== 0) {
                const message = errOut.trim().split(/\r?\n/).slice(-3).join('; ') || 'ffprobe exited with code ' + code;
                finish({ ok: false, error: 'probe failed: ' + message });
                return;
            }
            let parsed = null;
            try {
                parsed = JSON.parse(out);
            } catch (err) {
                finish({ ok: false, error: 'probe failed: cannot parse ffprobe output' });
                return;
            }
            const normalized = normalize(parsed, { hasDovi: !!options.hasDovi });
            normalized.ok = true;
            finish(normalized);
        });
    });
}

module.exports = {
    probe: probe,
    normalize: normalize,
    detectDolbyVision: detectDolbyVision,
    detectHdrType: detectHdrType,
    buildHeaderArgs: buildHeaderArgs
};
