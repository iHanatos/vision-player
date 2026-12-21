'use strict';

// Менеджер сессий транскодирования: создание, запуск ffmpeg, отслеживание
// прогресса, остановка и очистка временных файлов.

const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const https = require('https');
const crypto = require('crypto');
const { URL } = require('url');

const ffmpeg = require('./ffmpeg');
const dovi = require('./dovi');
const logger = require('./logger').createLogger('sessions');

const TMP_ROOT = path.join(os.tmpdir(), 'lampa-vision');
const MAX_LOG_TAIL = 20;
const CLEANUP_MS = Number(process.env.LV_CLEANUP_MS || 60000);
const PURGE_MS = Number(process.env.LV_PURGE_MS || 30 * 60 * 1000);

const sessions = new Map();

function newId() {
    return 's_' + crypto.randomBytes(4).toString('hex');
}

function ensureRoot() {
    try {
        fs.mkdirSync(TMP_ROOT, { recursive: true });
    } catch (err) {
        logger.error('не удалось создать каталог', TMP_ROOT, err && err.message);
    }
}

// --- Разбор прогресса ffmpeg (-progress pipe:1) ---

function parseTimeString(text) {
    const parts = String(text).split(':');
    if (parts.length < 2) return null;
    const seconds = Number(parts[parts.length - 1]);
    if (!Number.isFinite(seconds)) return null;
    let total = seconds;
    if (parts.length >= 2) total += Number(parts[parts.length - 2] || 0) * 60;
    if (parts.length >= 3) total += Number(parts[parts.length - 3] || 0) * 3600;
    return Number.isFinite(total) ? total : null;
}

// Извлечение позиции из строки прогресса. out_time_ms в ffmpeg фактически
// содержит микросекунды, поэтому приоритет у out_time/out_time_us.
function applyProgressLine(session, line) {
    const idx = line.indexOf('=');
    if (idx < 0) return;
    const key = line.slice(0, idx).trim();
    const value = line.slice(idx + 1).trim();

    switch (key) {
        case 'out_time':
            if (value !== 'N/A') {
                const t = parseTimeString(value);
                if (t !== null) session.position = t;
            }
            break;
        case 'out_time_us':
            if (value !== 'N/A') {
                const n = Number(value);
                if (Number.isFinite(n)) session.position = n / 1000000;
            }
            break;
        case 'out_time_ms':
            if (value !== 'N/A') {
                const n = Number(value);
                if (Number.isFinite(n)) session.position = n / 1000000;
            }
            break;
        case 'bitrate':
            if (value && value !== 'N/A') {
                const m = value.match(/([\d.]+)/);
                if (m) session.bitrate_kbps = Math.round(Number(m[1]));
            }
            break;
        case 'speed':
            if (value && value !== 'N/A') session.speed = value;
            break;
        default:
            break;
    }
}

// --- Загрузка файла субтитров ---

function downloadFile(url, dest, headers, redirects) {
    const maxRedirects = redirects === undefined ? 5 : redirects;
    return new Promise(function (resolve) {
        let parsed;
        try {
            parsed = new URL(String(url));
        } catch (err) {
            resolve({ ok: false, error: 'invalid subtitles url' });
            return;
        }
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
            resolve({ ok: false, error: 'unsupported subtitles url scheme' });
            return;
        }

        const client = parsed.protocol === 'https:' ? https : http;
        const options = {
            protocol: parsed.protocol,
            hostname: parsed.hostname,
            port: parsed.port || (parsed.protocol === 'https:' ? 443 : 80),
            path: parsed.pathname + parsed.search,
            method: 'GET',
            headers: Object.assign({}, headers || {})
        };
        options.headers['user-agent'] = options.headers['User-Agent'] || options.headers['user-agent'] || 'LampaVision/1.0';

        const request = client.get(options, function (response) {
            const status = response.statusCode || 0;
            if (status >= 300 && status < 400 && response.headers.location) {
                response.resume();
                if (maxRedirects <= 0) {
                    resolve({ ok: false, error: 'too many redirects' });
                    return;
                }
                downloadFile(new URL(response.headers.location, parsed).toString(), dest, headers, maxRedirects - 1)
                    .then(resolve);
                return;
            }
            if (status < 200 || status >= 300) {
                response.resume();
                resolve({ ok: false, error: 'HTTP ' + status });
                return;
            }
            const chunks = [];
            response.on('data', function (c) { chunks.push(c); });
            response.on('end', function () {
                try {
                    fs.writeFileSync(dest, Buffer.concat(chunks));
                    resolve({ ok: true, error: null });
                } catch (err) {
                    resolve({ ok: false, error: String((err && err.message) || err) });
                }
            });
            response.on('error', function (err) {
                resolve({ ok: false, error: String((err && err.message) || err) });
            });
        });

        request.on('error', function (err) {
            resolve({ ok: false, error: String((err && err.message) || err) });
        });
        request.setTimeout(30000, function () {
            request.destroy();
            resolve({ ok: false, error: 'timeout' });
        });
    });
}

// --- Создание и запуск сессии ---

function createSession(opts) {
    const options = opts || {};
    ensureRoot();

    const id = newId();
    const tmpDir = path.join(TMP_ROOT, id);
    fs.mkdirSync(tmpDir, { recursive: true });

    const probe = options.probe || {};
    const duration = probe.format ? probe.format.duration : null;

    const session = {
        id: id,
        url: options.url,
        headers: options.headers || {},
        start_offset: Number(options.startOffset || 0),
        target: options.target || {},
        probe: probe,
        plan: options.plan || {},
        ops: options.ops || {},
        warnings: (options.warnings || []).slice(),
        created_at: Date.now(),
        state: 'starting',
        ready: false,
        position: 0,
        duration: duration,
        percent: 0,
        speed: null,
        bitrate_kbps: null,
        segments_ready: 0,
        error: null,
        log_tail: [],
        tmp_dir: tmpDir,
        playlist_path: options.ops && options.ops.hls ? options.ops.hls.playlistPath : path.join(tmpDir, 'index.m3u8'),
        subtitle_streams: probe.subtitle || [],
        child: null,
        sub_child: null,
        cleanup_timer: null,
        ended_at: null
    };

    sessions.set(id, session);
    return session;
}

// Удаление фильтра subtitles из цепочки, если файл скачать не удалось.
function stripSubtitleFilter(session) {
    const filter = session.ops && session.ops.videoFilter;
    if (!filter) return;
    const parts = String(filter).split(',');
    const kept = parts.filter(function (p) { return !/^subtitles=/.test(p); });
    session.ops.videoFilter = kept.length ? kept.join(',') : null;
}

async function startSession(session) {
    try {
        // 1. Файл субтитров для burn-режима.
        const subtitle = session.ops.subtitle || {};
        if (subtitle.mode === 'burn' && subtitle.file && subtitle.url) {
            const res = await downloadFile(subtitle.url, subtitle.file, session.headers);
            if (!res.ok) {
                session.warnings.push('failed to download subtitles (' + res.error + '): burn is skipped');
                stripSubtitleFilter(session);
            }
        }

        // 2. Предобработка Dolby Vision через dovi_tool.
        let inputUrl = session.ops.input.url;
        const prepass = session.ops.dv && session.ops.dv.prepass;
        if (prepass) {
            const output = path.join(session.tmp_dir, 'dv_base.mkv');
            logger.info('DV prepass', session.id, 'mode', prepass.mode);
            const res = await dovi.convert(inputUrl, output, { mode: prepass.mode, discard: prepass.discard });
            if (res.ok) {
                inputUrl = output;
            } else {
                session.warnings.push('Dolby Vision conversion failed (' + res.error + '): the base layer is used');
            }
        }

        // 3. Запуск ffmpeg.
        const ops = Object.assign({}, session.ops, {
            input: Object.assign({}, session.ops.input, { url: inputUrl })
        });
        const args = ffmpeg.buildArgs(ops);
        session.args = args;
        logger.info('ffmpeg запущен для сессии', session.id, '| args:', args.length);

        session.child = ffmpeg.run(args, {
            onProgress: function (line) { applyProgressLine(session, line); },
            onStderr: function (line) {
                session.log_tail.push(line);
                if (session.log_tail.length > MAX_LOG_TAIL) session.log_tail.shift();
                logger.debug('[' + session.id + ']', line);
            },
            onError: function (err) {
                session.state = 'error';
                session.error = 'ffmpeg error: ' + String((err && err.message) || err);
            },
            onClose: function (code, signal) {
                session.child = null;
                session.ended_at = Date.now();
                if (session.sub_child) {
                    ffmpeg.kill(session.sub_child);
                    session.sub_child = null;
                }
                if (session.state !== 'stopped') {
                    session.state = code === 0 ? 'ended' : 'error';
                }
                if (code !== 0 && session.state === 'error') {
                    session.error = session.error || ('ffmpeg exited with code ' + code +
                        (signal ? ' (' + signal + ')' : '') + (session.log_tail.length ? ': ' + session.log_tail.slice(-3).join(' | ') : ''));
                }
                logger.info('сессия', session.id, 'завершена, код', code, 'состояние', session.state);
                scheduleCleanup(session);
            }
        });

        if (session.child) session.state = 'running';

        // 4. Отдельный процесс для VTT-дорожки: дополнительный выход в том же
        // процессе ffmpeg обрывал бы основной HLS-поток в конце дорожки.
        const subtitleInfo = session.ops.subtitle || {};
        if (subtitleInfo.mode === 'stream' && subtitleInfo.vttPath && subtitleInfo.streamIndex !== null) {
            const subArgs = ['-hide_banner', '-nostdin', '-loglevel', 'error', '-nostats', '-y'];
            const offset = Number(session.ops.input.startOffset || 0);
            if (offset > 0) subArgs.push('-ss', String(offset));
            const headerArgs = ffmpeg.buildHeaderArgs(inputUrl, session.headers);
            for (const a of headerArgs) subArgs.push(a);
            subArgs.push('-i', inputUrl, '-map', '0:' + subtitleInfo.streamIndex, '-c:s', 'webvtt', subtitleInfo.vttPath);
            session.sub_child = ffmpeg.run(subArgs, {
                onStderr: function (line) { logger.debug('[' + session.id + ':subs]', line); }
            });
        }
    } catch (err) {
        session.state = 'error';
        session.error = String((err && err.message) || err);
        logger.error('не удалось запустить сессию', session.id, session.error);
        scheduleCleanup(session);
    }
}

// --- Обслуживание ---

function countSegments(session) {
    let count = 0;
    try {
        for (const name of fs.readdirSync(session.tmp_dir)) {
            if (/^seg\d+\.(ts|m4s)$/.test(name)) count++;
        }
    } catch (err) {
        return 0;
    }
    return count;
}

// Суммарный размер готовых сегментов, байт.
function segmentsBytes(session) {
    let total = 0;
    try {
        for (const name of fs.readdirSync(session.tmp_dir)) {
            if (!/^seg\d+\.(ts|m4s)$/.test(name)) continue;
            try {
                total += fs.statSync(path.join(session.tmp_dir, name)).size;
            } catch (err) {
                // файл мог быть удалён муксером — пропускаем
            }
        }
    } catch (err) {
        return 0;
    }
    return total;
}

function scheduleCleanup(session) {
    if (session.cleanup_timer) clearTimeout(session.cleanup_timer);
    session.cleanup_timer = setTimeout(function () {
        removeFiles(session);
    }, CLEANUP_MS);
    if (session.cleanup_timer.unref) session.cleanup_timer.unref();
}

function removeFiles(session) {
    try {
        fs.rmSync(session.tmp_dir, { recursive: true, force: true });
        logger.info('временные файлы сессии', session.id, 'удалены');
    } catch (err) {
        logger.warn('не удалось удалить временные файлы сессии', session.id, err && err.message);
    }
}

function status(session) {
    const segments = countSegments(session);
    session.segments_ready = segments;
    if (segments > 0) session.ready = true;

    let percent = 0;
    if (session.duration && session.duration > 0 && session.position > 0) {
        percent = (session.position / session.duration) * 100;
    }

    // Муксер HLS отдаёт bitrate=N/A, поэтому считаем его по готовым сегментам.
    let bitrate = session.bitrate_kbps;
    if (!bitrate && session.position > 0) {
        const bytes = segmentsBytes(session);
        if (bytes > 0) bitrate = Math.round((bytes * 8) / session.position);
    }

    return {
        ok: true,
        state: session.state,
        ready: session.ready,
        position: Math.round((session.position || 0) * 100) / 100,
        duration: session.duration,
        percent: Math.round(percent * 100) / 100,
        speed: session.speed,
        bitrate_kbps: bitrate,
        segments_ready: session.segments_ready,
        error: session.error,
        log_tail: session.log_tail.slice()
    };
}

function list() {
    const out = [];
    for (const session of sessions.values()) {
        out.push({
            session_id: session.id,
            state: session.state,
            url: session.url,
            created_at: session.created_at
        });
    }
    return out;
}

function get(id) {
    return sessions.get(id) || null;
}

function activeCount() {
    let count = 0;
    for (const session of sessions.values()) {
        if (session.state === 'running' || session.state === 'starting') count++;
    }
    return count;
}

function stop(id) {
    const session = sessions.get(id);
    if (!session) return null;
    if (session.child) {
        ffmpeg.kill(session.child);
        session.child = null;
    }
    if (session.sub_child) {
        ffmpeg.kill(session.sub_child);
        session.sub_child = null;
    }
    session.state = 'stopped';
    session.ready = false;
    if (session.cleanup_timer) {
        clearTimeout(session.cleanup_timer);
        session.cleanup_timer = null;
    }
    removeFiles(session);
    return session;
}

// Пересборка плейлиста с абсолютными ссылками на сегменты.
function playlistText(session, baseUrl) {
    let raw = null;
    try {
        raw = fs.readFileSync(session.playlist_path, 'utf8');
    } catch (err) {
        return null;
    }
    const prefix = String(baseUrl || '').replace(/\/+$/, '') + '/lv/session/' + session.id + '/segment/';
    const lines = raw.split(/\r?\n/);
    const out = [];

    for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) {
            out.push(line);
            continue;
        }
        if (trimmed.charAt(0) === '#') {
            const m = trimmed.match(/URI="([^"]+)"/);
            if (m) {
                // В плейлисте имя может быть относительным или абсолютным —
                // берём только имя файла.
                const name = path.basename(m[1].replace(/\\/g, '/'));
                out.push(trimmed.replace(m[1], prefix + encodeURIComponent(name)));
            } else out.push(line);
            continue;
        }
        out.push(prefix + encodeURIComponent(path.basename(trimmed.replace(/\\/g, '/'))));
    }

    return out.join('\n');
}

// Путь к файлу сегмента с защитой от выхода за пределы каталога сессии.
function segmentPath(session, name) {
    const clean = String(name || '');
    if (!/^[A-Za-z0-9._-]+$/.test(clean)) return null;
    const full = path.join(session.tmp_dir, clean);
    const base = path.resolve(session.tmp_dir) + path.sep;
    if (!path.resolve(full).startsWith(base)) return null;
    return full;
}

// Путь к VTT-дорожке: index — либо глобальный индекс потока, либо его порядковый номер.
function subtitlePath(session, index) {
    const n = Number(index);
    if (!Number.isFinite(n)) return null;

    let streamIndex = null;
    const direct = session.subtitle_streams.find(function (s) { return s.index === n; });
    if (direct) streamIndex = direct.index;
    else if (n >= 0 && n < session.subtitle_streams.length) streamIndex = session.subtitle_streams[n].index;
    if (streamIndex === null) return null;

    const file = path.join(session.tmp_dir, 'subs_' + streamIndex + '.vtt');
    if (!fs.existsSync(file)) return null;
    return file;
}

function purgeOld() {
    const now = Date.now();
    for (const session of sessions.values()) {
        if (session.ended_at && now - session.ended_at > PURGE_MS) {
            sessions.delete(session.id);
        }
    }
}

function cleanupAll() {
    for (const session of sessions.values()) {
        if (session.child) ffmpeg.kill(session.child);
        if (session.sub_child) ffmpeg.kill(session.sub_child);
        removeFiles(session);
    }
    sessions.clear();
}

module.exports = {
    createSession: createSession,
    startSession: startSession,
    get: get,
    list: list,
    status: status,
    stop: stop,
    activeCount: activeCount,
    playlistText: playlistText,
    segmentPath: segmentPath,
    subtitlePath: subtitlePath,
    removeFiles: removeFiles,
    cleanupAll: cleanupAll,
    purgeOld: purgeOld,
    downloadFile: downloadFile,
    TMP_ROOT: TMP_ROOT,
    CLEANUP_MS: CLEANUP_MS
};
