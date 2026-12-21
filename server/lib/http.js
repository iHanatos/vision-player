'use strict';

// HTTP-слой шлюза: роутинг, CORS, разбор JSON и отдача файлов с поддержкой Range.

const fs = require('fs');
const nodeUrl = require('url');
const logger = require('./logger').createLogger('http');

const JSON_TYPE = 'application/json; charset=utf-8';

function applyCors(res) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-LV-Token');
    res.setHeader('Access-Control-Expose-Headers', 'Content-Length, Content-Range');
    res.setHeader('Access-Control-Max-Age', '600');
}

function sendJson(res, code, payload) {
    const body = Buffer.from(JSON.stringify(payload === undefined ? null : payload), 'utf8');
    res.writeHead(code, {
        'Content-Type': JSON_TYPE,
        'Content-Length': body.length,
        'Cache-Control': 'no-store'
    });
    res.end(body);
}

function sendError(res, code, message) {
    sendJson(res, code, { ok: false, error: String(message) });
}

function sendText(res, code, text, contentType) {
    const body = Buffer.from(String(text), 'utf8');
    res.writeHead(code, {
        'Content-Type': contentType || 'text/plain; charset=utf-8',
        'Content-Length': body.length,
        'Cache-Control': 'no-store'
    });
    res.end(body);
}

// Чтение JSON-тела запроса. При ошибке разбора пробрасывается исключение
// с текстом "invalid json" — вызывающий код отвечает 400.
function readJsonBody(req, limit) {
    const max = limit || 1024 * 1024;
    return new Promise(function (resolve, reject) {
        const chunks = [];
        let size = 0;
        let done = false;

        function fail(err) {
            if (done) return;
            done = true;
            reject(err);
        }

        req.on('data', function (chunk) {
            size += chunk.length;
            if (size > max) {
                fail(new Error('request body too large'));
                try { req.destroy(); } catch (err) { /* уже закрыт */ }
                return;
            }
            chunks.push(chunk);
        });
        req.on('end', function () {
            if (done) return;
            done = true;
            const raw = Buffer.concat(chunks).toString('utf8').trim();
            if (!raw.length) {
                resolve({});
                return;
            }
            try {
                const parsed = JSON.parse(raw);
                if (parsed === null || typeof parsed !== 'object') {
                    reject(new Error('invalid json'));
                    return;
                }
                resolve(parsed);
            } catch (err) {
                reject(new Error('invalid json'));
            }
        });
        req.on('error', function (err) { fail(err); });
    });
}

// Отдача файла с поддержкой Range-запросов.
function sendFile(req, res, filePath, contentType) {
    let stat = null;
    try {
        stat = fs.statSync(filePath);
    } catch (err) {
        sendError(res, 404, 'not found');
        return;
    }
    if (!stat.isFile()) {
        sendError(res, 404, 'not found');
        return;
    }

    const total = stat.size;
    const range = req.headers ? req.headers['range'] : null;

    if (range) {
        const m = /^bytes=(\d*)-(\d*)$/.exec(String(range).trim());
        if (m) {
            let start = m[1] === '' ? null : parseInt(m[1], 10);
            let end = m[2] === '' ? null : parseInt(m[2], 10);
            if (start === null && end !== null) {
                start = Math.max(0, total - end);
                end = total - 1;
            } else {
                if (start === null) start = 0;
                if (end === null || end >= total) end = total - 1;
            }
            if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= total) {
                res.writeHead(416, { 'Content-Range': 'bytes */' + total, 'Accept-Ranges': 'bytes' });
                res.end();
                return;
            }
            res.writeHead(206, {
                'Content-Type': contentType,
                'Content-Length': end - start + 1,
                'Content-Range': 'bytes ' + start + '-' + end + '/' + total,
                'Accept-Ranges': 'bytes'
            });
            const stream = fs.createReadStream(filePath, { start: start, end: end });
            stream.on('error', function () { try { res.end(); } catch (err) { /* уже закрыт */ } });
            stream.pipe(res);
            return;
        }
    }

    res.writeHead(200, {
        'Content-Type': contentType,
        'Content-Length': total,
        'Accept-Ranges': 'bytes'
    });
    const stream = fs.createReadStream(filePath);
    stream.on('error', function () { try { res.end(); } catch (err) { /* уже закрыт */ } });
    stream.pipe(res);
}

// Абсолютный базовый URL шлюза (по заголовку Host) — нужен для playlist_url.
function baseUrl(req) {
    const headers = req.headers || {};
    const forwarded = String(headers['x-forwarded-proto'] || '').split(',')[0].trim();
    const proto = forwarded || 'http';
    let host = headers.host;
    if (!host) host = 'localhost:' + (process.env.PORT || 8090);
    return proto + '://' + host;
}

// Простой роутер: список маршрутов вида (method, regexp, handler).
function createRouter() {
    const routes = [];

    function add(method, pattern, handler) {
        routes.push({ method: method, pattern: pattern, handler: handler });
    }

    function match(req, pathname) {
        for (const route of routes) {
            if (route.method !== req.method) continue;
            const m = route.pattern.exec(pathname);
            if (m) return { route: route, params: m.slice(1) };
        }
        return null;
    }

    async function handle(req, res) {
        applyCors(res);

        if (req.method === 'OPTIONS') {
            res.writeHead(204);
            res.end();
            return;
        }

        let pathname = '/';
        try {
            pathname = nodeUrl.parse(req.url || '/').pathname || '/';
            pathname = decodeURIComponent(pathname);
        } catch (err) {
            sendError(res, 400, 'invalid request path');
            return;
        }

        const found = match(req, pathname);
        if (!found) {
            sendError(res, 404, 'not found');
            return;
        }

        try {
            await found.route.handler(req, res, found.params, pathname);
        } catch (err) {
            logger.error('ошибка обработчика', pathname, err && err.message);
            if (!res.headersSent) sendError(res, 500, 'internal error: ' + String((err && err.message) || err));
            else {
                try { res.end(); } catch (e) { /* уже закрыт */ }
            }
        }
    }

    return { add: add, handle: handle, routes: routes };
}

module.exports = {
    applyCors: applyCors,
    sendJson: sendJson,
    sendError: sendError,
    sendText: sendText,
    readJsonBody: readJsonBody,
    sendFile: sendFile,
    baseUrl: baseUrl,
    createRouter: createRouter
};
