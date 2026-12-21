'use strict';

// Lampa Vision — шлюз транскодирования.
// Отдельный процесс Node.js без внешних зависимостей (контракт: docs/GATEWAY.md).

const http = require('http');

const ffmpeg = require('./lib/ffmpeg');
const dovi = require('./lib/dovi');
const probeLib = require('./lib/probe');
const planLib = require('./lib/plan');
const sessions = require('./lib/sessions');
const httpLib = require('./lib/http');
const logger = require('./lib/logger').createLogger('server');

const PORT = Number(process.env.PORT || 8090);
const HOST = process.env.HOST || '0.0.0.0';
const TOKEN = String(process.env.LV_TOKEN || '');
const MAX_SESSIONS = Number(process.env.LV_MAX_SESSIONS || 4);
const MAX_CONCURRENCY = Number(process.env.LV_MAX_CONCURRENCY || 2);
const PROBE_TIMEOUT = Number(process.env.LV_PROBE_TIMEOUT || 20000);

let VERSION = '1.0.0';
try {
    VERSION = require('./package.json').version || VERSION;
} catch (err) {
    // package.json недоступен — остаётся значение по умолчанию.
}

const router = httpLib.createRouter();

// --- Возможности шлюза ---

function capabilities() {
    const info = ffmpeg.info();
    return Object.assign({}, info, { dovi: dovi.info() });
}

// --- Маршруты ---

router.add('GET', /^\/lv\/health$/, function (req, res) {
    httpLib.sendJson(res, 200, {
        ok: true,
        name: 'Vision Player Transcoder',
        version: VERSION,
        uptime: Math.floor(process.uptime()),
        ffmpeg: {
            available: ffmpeg.info().available,
            path: ffmpeg.info().path,
            version: ffmpeg.info().version,
            error: ffmpeg.info().error,
            encoders: ffmpeg.info().encoders,
            filters: ffmpeg.info().filters,
            has_libplacebo: ffmpeg.info().has_libplacebo,
            has_libass: ffmpeg.info().has_libass
        },
        dovi: {
            available: dovi.info().available,
            version: dovi.info().version,
            error: dovi.info().error
        },
        limits: {
            max_sessions: MAX_SESSIONS,
            max_concurrency: MAX_CONCURRENCY
        },
        sessions: sessions.activeCount()
    });
});

router.add('POST', /^\/lv\/probe$/, async function (req, res) {
    let body;
    try {
        body = await httpLib.readJsonBody(req);
    } catch (err) {
        httpLib.sendError(res, 400, err && err.message === 'invalid json' ? 'invalid json' : 'cannot read request body');
        return;
    }

    const url = String(body.url || '');
    if (!url) {
        httpLib.sendError(res, 400, 'url is required');
        return;
    }
    if (!/^https?:\/\//i.test(url)) {
        httpLib.sendError(res, 400, 'unsupported url scheme (only http/https are supported)');
        return;
    }

    const result = await probeLib.probe(url, {
        headers: body.headers && typeof body.headers === 'object' ? body.headers : {},
        timeout: Number(body.timeout || PROBE_TIMEOUT),
        hasDovi: dovi.info().available
    });

    if (!result.ok) {
        httpLib.sendError(res, 502, result.error || 'probe failed');
        return;
    }

    httpLib.sendJson(res, 200, {
        ok: true,
        format: result.format,
        video: result.video,
        audio: result.audio,
        subtitle: result.subtitle,
        warnings: result.warnings
    });
});

router.add('POST', /^\/lv\/session$/, async function (req, res) {
    let body;
    try {
        body = await httpLib.readJsonBody(req);
    } catch (err) {
        httpLib.sendError(res, 400, err && err.message === 'invalid json' ? 'invalid json' : 'cannot read request body');
        return;
    }

    const url = String(body.url || '');
    if (!url) {
        httpLib.sendError(res, 400, 'url is required');
        return;
    }
    if (!/^https?:\/\//i.test(url)) {
        httpLib.sendError(res, 400, 'unsupported url scheme (only http/https are supported)');
        return;
    }
    if (!ffmpeg.info().available) {
        httpLib.sendError(res, 503, 'ffmpeg is not available: ' + (ffmpeg.info().error || 'unknown error'));
        return;
    }
    if (sessions.list().length >= MAX_SESSIONS) {
        httpLib.sendError(res, 503, 'too many sessions (limit: ' + MAX_SESSIONS + ')');
        return;
    }
    if (sessions.activeCount() >= MAX_CONCURRENCY) {
        httpLib.sendError(res, 503, 'too many concurrent sessions (limit: ' + MAX_CONCURRENCY + ')');
        return;
    }

    const headers = body.headers && typeof body.headers === 'object' ? body.headers : {};
    const startOffset = Number(body.start_offset || 0);

    const probe = await probeLib.probe(url, {
        headers: headers,
        timeout: PROBE_TIMEOUT,
        hasDovi: dovi.info().available
    });
    if (!probe.ok) {
        httpLib.sendError(res, 502, probe.error || 'probe failed');
        return;
    }

    const session = sessions.createSession({
        url: url,
        headers: headers,
        startOffset: startOffset,
        target: body.target || {},
        probe: probe
    });

    const built = planLib.buildPlan({
        target: body.target || {},
        probeResult: probe,
        caps: capabilities(),
        tmpDir: session.tmp_dir,
        url: url,
        headers: headers,
        startOffset: startOffset
    });

    session.plan = built.plan;
    session.ops = built.ops;
    session.warnings = probe.warnings.concat(built.warnings);

    const base = httpLib.baseUrl(req);
    httpLib.sendJson(res, 200, {
        ok: true,
        session_id: session.id,
        playlist_url: base + '/lv/session/' + session.id + '/playlist.m3u8',
        status_url: base + '/lv/session/' + session.id + '/status',
        probe: {
            format: probe.format,
            video: probe.video,
            audio: probe.audio,
            subtitle: probe.subtitle,
            warnings: probe.warnings
        },
        plan: built.plan,
        warnings: session.warnings
    });

    // Запуск асинхронный — session_id уже отдан клиенту.
    sessions.startSession(session);
});

router.add('GET', /^\/lv\/session\/([^/]+)\/status$/, function (req, res, params) {
    const session = sessions.get(params[0]);
    if (!session) {
        httpLib.sendError(res, 404, 'session not found');
        return;
    }
    httpLib.sendJson(res, 200, sessions.status(session));
});

router.add('GET', /^\/lv\/session\/([^/]+)\/playlist\.m3u8$/, function (req, res, params) {
    const session = sessions.get(params[0]);
    if (!session) {
        httpLib.sendError(res, 404, 'session not found');
        return;
    }
    const text = sessions.playlistText(session, httpLib.baseUrl(req));
    if (text === null) {
        httpLib.sendError(res, 404, 'playlist is not ready yet');
        return;
    }
    httpLib.sendText(res, 200, text, 'application/vnd.apple.mpegurl');
});

router.add('GET', /^\/lv\/session\/([^/]+)\/segment\/([^/]+)$/, function (req, res, params) {
    const session = sessions.get(params[0]);
    if (!session) {
        httpLib.sendError(res, 404, 'session not found');
        return;
    }
    const file = sessions.segmentPath(session, params[1]);
    if (!file) {
        httpLib.sendError(res, 400, 'invalid segment name');
        return;
    }
    const lower = file.toLowerCase();
    const type = (lower.endsWith('.ts')) ? 'video/mp2t' : 'video/mp4';
    httpLib.sendFile(req, res, file, type);
});

router.add('GET', /^\/lv\/session\/([^/]+)\/subs\/([^/]+)\.vtt$/, function (req, res, params) {
    const session = sessions.get(params[0]);
    if (!session) {
        httpLib.sendError(res, 404, 'session not found');
        return;
    }
    const file = sessions.subtitlePath(session, params[1]);
    if (!file) {
        httpLib.sendError(res, 404, 'subtitle track not found');
        return;
    }
    httpLib.sendFile(req, res, file, 'text/vtt; charset=utf-8');
});

router.add('DELETE', /^\/lv\/session\/([^/]+)$/, function (req, res, params) {
    const session = sessions.stop(params[0]);
    if (!session) {
        httpLib.sendError(res, 404, 'session not found');
        return;
    }
    httpLib.sendJson(res, 200, { ok: true });
});

router.add('GET', /^\/lv\/sessions$/, function (req, res) {
    httpLib.sendJson(res, 200, { ok: true, sessions: sessions.list() });
});

// --- Запуск ---

const server = http.createServer(function (req, res) {
    if (TOKEN && req.method !== 'OPTIONS') {
        const provided = req.headers['x-lv-token'];
        if (provided !== TOKEN) {
            httpLib.sendError(res, 401, 'unauthorized');
            return;
        }
    }
    router.handle(req, res).catch(function (err) {
        logger.error('необработанная ошибка', err && err.message);
        if (!res.headersSent) httpLib.sendError(res, 500, 'internal error');
    });
});

server.on('clientError', function (err, socket) {
    logger.warn('ошибка клиента', err && err.message);
    try { socket.end('HTTP/1.1 400 Bad Request\r\n\r\n'); } catch (e) { /* сокет закрыт */ }
});

async function main() {
    logger.info('запуск Vision Player, версия', VERSION);
    await ffmpeg.init();
    await dovi.detect();

    server.listen(PORT, HOST, function () {
        logger.info('шлюз слушает http://' + HOST + ':' + PORT + (TOKEN ? ' (авторизация включена)' : ''));
    });

    // Периодическая очистка старых сессий из памяти.
    const purgeTimer = setInterval(function () { sessions.purgeOld(); }, 60000);
    if (purgeTimer.unref) purgeTimer.unref();
}

function shutdown(signal) {
    logger.info('получен сигнал', signal + ', останавливаюсь');
    try { sessions.cleanupAll(); } catch (err) { /* игнорируем */ }
    server.close(function () { process.exit(0); });
    setTimeout(function () { process.exit(0); }, 3000).unref();
}

process.on('SIGINT', function () { shutdown('SIGINT'); });
process.on('SIGTERM', function () { shutdown('SIGTERM'); });
process.on('uncaughtException', function (err) {
    logger.error('uncaughtException:', err && err.stack ? err.stack : err);
});
process.on('unhandledRejection', function (err) {
    logger.error('unhandledRejection:', err && err.stack ? err.stack : err);
});

main().catch(function (err) {
    logger.error('не удалось запустить шлюз:', err && err.stack ? err.stack : err);
    process.exit(1);
});
