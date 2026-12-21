'use strict';

// Слой доступа к ffmpeg: поиск бинарей, определение версии и возможностей,
// сборка аргументов командной строки и запуск процесса.
// Зависимостей нет — только встроенные модули Node.

const { spawn } = require('child_process');
const path = require('path');
const logger = require('./logger').createLogger('ffmpeg');

// Только те фильтры/кодеры, которые реально использует шлюз.
const INTERESTING_FILTERS = [
    'zscale', 'tonemap', 'libplacebo', 'subtitles', 'scale', 'format',
    'loudnorm', 'dynaudnorm', 'setparams'
];

const INTERESTING_ENCODERS = ['libx264', 'libx265', 'aac', 'ac3', 'eac3'];

const caps = {
    available: false,
    path: null,
    version: null,
    error: null,
    encoders: [],
    filters: [],
    has_libplacebo: false,
    has_libass: false,
    has_zscale: false,
    has_tonemap: false,
    has_subtitles: false,
    has_loudnorm: false,
    has_dynaudnorm: false,
    has_setparams: false,
    has_dovi_rpu: false,
    // Алиас f= у фильтра subtitles: в ffmpeg 8 опция filename стала read-only,
    // и имя файла нужно передавать через алиас.
    subtitles_f_alias: false,
    // Имя опции тонмаппинга в libplacebo различается между версиями ffmpeg:
    // до 7.x — tone_mapping, начиная с 8.x — tonemapping.
    libplacebo: { option: 'tonemapping', maps: {} }
};

// Запуск команды с сбором вывода и ограничением по времени.
function exec(cmd, args, opts) {
    const options = opts || {};
    const timeout = Number(options.timeout === undefined ? 15000 : options.timeout);
    const maxBuffer = Number(options.maxBuffer || 8 * 1024 * 1024);

    return new Promise(function (resolve) {
        let child = null;
        try {
            child = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
        } catch (err) {
            resolve({ code: -1, stdout: '', stderr: String((err && err.message) || err), spawnError: err, timedOut: false });
            return;
        }

        let out = '';
        let errOut = '';
        let timedOut = false;
        let settled = false;

        const timer = timeout > 0 ? setTimeout(function () {
            timedOut = true;
            try { child.kill('SIGKILL'); } catch (err) { /* процесс уже мёртв */ }
        }, timeout) : null;

        if (child.stdout) {
            child.stdout.on('data', function (d) {
                if (out.length < maxBuffer) out += d.toString('utf8');
            });
        }
        if (child.stderr) {
            child.stderr.on('data', function (d) {
                if (errOut.length < maxBuffer) errOut += d.toString('utf8');
            });
        }

        function done(result) {
            if (settled) return;
            settled = true;
            if (timer) clearTimeout(timer);
            resolve(result);
        }

        child.on('error', function (err) {
            done({ code: -1, stdout: out, stderr: errOut + '\n' + String((err && err.message) || err), spawnError: err, timedOut: timedOut });
        });
        child.on('close', function (code, signal) {
            done({
                code: code === null || code === undefined ? -1 : code,
                signal: signal || null,
                stdout: out,
                stderr: errOut,
                timedOut: timedOut
            });
        });
    });
}

function parseVersion(text) {
    const m = String(text || '').match(/version\s+n?(\d+(?:\.\d+)*)/i);
    return m ? m[1] : null;
}

// Строки вида " ... zscale  V->V  Adjust brightness..." — имя фильтра перед стрелкой.
function parseFilters(text) {
    const names = [];
    for (const raw of String(text || '').split(/\r?\n/)) {
        const parts = raw.trim().split(/\s+/);
        for (let i = 0; i < parts.length - 1; i++) {
            if (/^[A-Za-z0-9_]+$/.test(parts[i]) && /^[A-Za-z|]+->[A-Za-z|]+$/.test(parts[i + 1])) {
                if (names.indexOf(parts[i]) === -1) names.push(parts[i]);
                break;
            }
        }
    }
    return names;
}

// Строки вида " V....D libx264  libx264 H.264 / AVC ..."
function parseEncoders(text) {
    const names = [];
    for (const raw of String(text || '').split(/\r?\n/)) {
        const m = raw.match(/^\s*([A-Z.]{6})\s+(\S+)/);
        if (m && names.indexOf(m[2]) === -1) names.push(m[2]);
    }
    return names;
}

function normalizeMapName(name) {
    return String(name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

// Разбор `ffmpeg -h filter=libplacebo`: имя опции тонмаппинга и её enum-значения.
function parseLibplaceboOptions(text) {
    const result = { option: null, maps: {} };
    const lines = String(text || '').split(/\r?\n/);
    let inSection = false;

    for (const line of lines) {
        const opt = line.match(/^\s*(tone_?mapping)\s+<int>/i);
        if (opt) {
            result.option = opt[1].toLowerCase() === 'tonemapping' ? 'tonemapping' : 'tone_mapping';
            inSection = true;
            continue;
        }
        if (!inSection) continue;
        const val = line.match(/^\s+([A-Za-z0-9_.\-]+)\s+(-?\d+)\s+\.\./);
        if (val) {
            result.maps[normalizeMapName(val[1])] = val[1];
            continue;
        }
        if (line.trim() === '') continue;
        inSection = false;
    }

    return result;
}

// Определение возможностей ffmpeg. Вызывается один раз при старте шлюза.
async function init() {
    const bin = process.env.FFMPEG_PATH || 'ffmpeg';
    caps.path = bin;
    caps.encoders = [];
    caps.filters = [];

    const version = await exec(bin, ['-version'], { timeout: 15000 });
    if (version.spawnError) {
        caps.available = false;
        caps.error = 'ffmpeg не найден (' + bin + '): ' + String((version.spawnError && version.spawnError.code) || version.spawnError.message);
        logger.warn(caps.error);
        return caps;
    }
    if (version.code !== 0) {
        caps.available = false;
        caps.error = 'ffmpeg -version завершился с кодом ' + version.code;
        logger.warn(caps.error);
        return caps;
    }

    caps.available = true;
    caps.version = parseVersion(version.stdout);
    caps.error = null;

    const filters = await exec(bin, ['-hide_banner', '-filters'], { timeout: 15000 });
    const allFilters = parseFilters(filters.stdout);
    caps.filters = INTERESTING_FILTERS.filter(function (f) { return allFilters.indexOf(f) !== -1; });
    caps.has_libplacebo = allFilters.indexOf('libplacebo') !== -1;
    caps.has_zscale = allFilters.indexOf('zscale') !== -1;
    caps.has_tonemap = allFilters.indexOf('tonemap') !== -1;
    caps.has_subtitles = allFilters.indexOf('subtitles') !== -1;
    caps.has_libass = caps.has_subtitles;
    caps.has_loudnorm = allFilters.indexOf('loudnorm') !== -1;
    caps.has_dynaudnorm = allFilters.indexOf('dynaudnorm') !== -1;
    caps.has_setparams = allFilters.indexOf('setparams') !== -1;

    const encoders = await exec(bin, ['-hide_banner', '-encoders'], { timeout: 15000 });
    const allEncoders = parseEncoders(encoders.stdout);
    caps.encoders = INTERESTING_ENCODERS.filter(function (e) { return allEncoders.indexOf(e) !== -1; });

    const bsfs = await exec(bin, ['-hide_banner', '-bsfs'], { timeout: 15000 });
    caps.has_dovi_rpu = /\bdovi_rpu\b/.test(bsfs.stdout);

    const lp = await exec(bin, ['-hide_banner', '-h', 'filter=libplacebo'], { timeout: 15000 });
    const lpOpts = parseLibplaceboOptions(lp.stdout);
    caps.libplacebo = {
        option: lpOpts.option || (caps.version && parseFloat(caps.version) >= 8 ? 'tonemapping' : 'tone_mapping'),
        maps: lpOpts.maps
    };

    if (caps.has_subtitles) {
        const sub = await exec(bin, ['-hide_banner', '-h', 'filter=subtitles'], { timeout: 15000 });
        caps.subtitles_f_alias = /^\s+f\s+<string>/m.test(sub.stdout);
    }

    logger.info('ffmpeg', caps.version, '| фильтры:', caps.filters.join(', ') || 'нет',
        '| кодеры:', caps.encoders.join(', ') || 'нет',
        '| libplacebo:', caps.has_libplacebo, '(' + caps.libplacebo.option + ')');
    return caps;
}

function info() {
    return {
        available: caps.available,
        path: caps.path,
        version: caps.version,
        error: caps.error,
        encoders: caps.encoders.slice(),
        filters: caps.filters.slice(),
        has_libplacebo: caps.has_libplacebo,
        has_libass: caps.has_libass,
        has_zscale: caps.has_zscale,
        has_tonemap: caps.has_tonemap,
        has_subtitles: caps.has_subtitles,
        has_loudnorm: caps.has_loudnorm,
        has_dynaudnorm: caps.has_dynaudnorm,
        has_setparams: caps.has_setparams,
        has_dovi_rpu: caps.has_dovi_rpu,
        subtitles_f_alias: caps.subtitles_f_alias
    };
}

function hasFilter(name) {
    return caps.filters.indexOf(name) !== -1;
}

function hasEncoder(name) {
    return caps.encoders.indexOf(name) !== -1;
}

// Заголовки запроса → аргумент -headers для ffmpeg/ffprobe.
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

// Сборка полной командной строки ffmpeg.
function buildArgs(spec) {
    const s = spec || {};
    const args = [
        '-hide_banner',
        '-nostdin',
        '-loglevel', 'error',
        '-nostats',
        '-progress', 'pipe:1',
        '-y'
    ];

    const input = s.input || {};
    const url = String(input.url || '');
    const offset = Number(input.startOffset || 0);
    if (offset > 0) args.push('-ss', String(offset));

    const headerArgs = buildHeaderArgs(url, input.headers);
    for (const a of headerArgs) args.push(a);

    args.push('-i', url);

    (s.inputArgs || []).forEach(function (a) { args.push(a); });
    (s.maps || []).forEach(function (m) { args.push('-map', m); });
    (s.videoCodecArgs || []).forEach(function (a) { args.push(a); });
    if (s.videoFilter) args.push('-vf', s.videoFilter);
    (s.audioCodecArgs || []).forEach(function (a) { args.push(a); });
    if (s.audioFilter) args.push('-af', s.audioFilter);
    (s.extraOutputArgs || []).forEach(function (a) { args.push(a); });

    const hls = s.hls || {};
    args.push('-f', 'hls');
    if (hls.segmentSeconds) args.push('-hls_time', String(hls.segmentSeconds));
    if (hls.playlistType === 'vod') {
        args.push('-hls_playlist_type', 'vod');
        args.push('-hls_list_size', '0');
    } else {
        args.push('-hls_list_size', String(hls.listSize || 8));
    }
    args.push('-hls_flags', hls.flags || 'delete_segments+independent_segments+program_date_time');
    args.push('-hls_segment_type', hls.segmentType || 'mpegts');
    if ((hls.segmentType || 'mpegts') === 'fmp4') {
        // Имя init-файла указывается абсолютным (иначе файл создаётся в рабочем
        // каталоге процесса); в плейлист его имя попадает как есть, но при
        // отдаче плейлиста путь заменяется на ссылку /lv/session/:id/segment/.
        args.push('-hls_fmp4_init_filename', path.join(hls.tmpDir, 'init.mp4'));
    }
    args.push('-hls_segment_filename', hls.segmentPattern);
    args.push(hls.playlistPath);

    return args;
}

// Запуск ffmpeg. stdout — прогресс (-progress pipe:1), stderr — лог.
function run(args, handlers) {
    const h = handlers || {};
    const bin = caps.path || process.env.FFMPEG_PATH || 'ffmpeg';

    let child = null;
    try {
        child = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    } catch (err) {
        logger.error('не удалось запустить ffmpeg:', err && err.message);
        if (h.onError) h.onError(err);
        return null;
    }

    let outBuf = '';
    let errBuf = '';

    if (child.stdout) {
        child.stdout.setEncoding('utf8');
        child.stdout.on('data', function (chunk) {
            outBuf += chunk;
            let idx;
            while ((idx = outBuf.indexOf('\n')) >= 0) {
                const line = outBuf.slice(0, idx).trim();
                outBuf = outBuf.slice(idx + 1);
                if (line && h.onProgress) h.onProgress(line);
            }
        });
    }

    if (child.stderr) {
        child.stderr.setEncoding('utf8');
        child.stderr.on('data', function (chunk) {
            errBuf += chunk;
            let idx;
            while ((idx = errBuf.indexOf('\n')) >= 0) {
                const line = errBuf.slice(0, idx).trim();
                errBuf = errBuf.slice(idx + 1);
                if (line && h.onStderr) h.onStderr(line);
            }
        });
    }

    child.on('error', function (err) {
        logger.error('ошибка процесса ffmpeg:', err && err.message);
        if (h.onError) h.onError(err);
    });

    child.on('close', function (code, signal) {
        if (h.onClose) h.onClose(code, signal);
    });

    return child;
}

// Мягкая остановка процесса с последующим форсированным убийством.
function kill(child) {
    if (!child || child.killed) return;
    try { child.kill('SIGTERM'); } catch (err) { /* уже мёртв */ }
    const timer = setTimeout(function () {
        try { if (!child.killed) child.kill('SIGKILL'); } catch (err) { /* уже мёртв */ }
    }, 3000);
    if (timer.unref) timer.unref();
}

module.exports = {
    init: init,
    info: info,
    hasFilter: hasFilter,
    hasEncoder: hasEncoder,
    buildArgs: buildArgs,
    buildHeaderArgs: buildHeaderArgs,
    run: run,
    kill: kill,
    exec: exec,
    parseFilters: parseFilters,
    parseEncoders: parseEncoders
};
