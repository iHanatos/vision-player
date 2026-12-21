'use strict';

// Обёртки над dovi_tool: определение доступности и конвертация Dolby Vision.
// Используется только если бинарь реально установлен в системе.

const { spawn } = require('child_process');
const logger = require('./logger').createLogger('dovi');

const state = {
    available: false,
    version: null,
    path: null,
    error: null
};

function parseVersion(text) {
    const m = String(text || '').match(/(\d+\.\d+\.\d+)/);
    return m ? m[1] : null;
}

function run(args, timeout) {
    return new Promise(function (resolve) {
        const bin = state.path || process.env.DOVI_PATH || 'dovi_tool';
        let child = null;
        try {
            child = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
        } catch (err) {
            resolve({ code: -1, stdout: '', stderr: String((err && err.message) || err), spawnError: err });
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
            finish({ code: -1, stdout: out, stderr: errOut + '\n' + String((err && err.message) || err), spawnError: err });
        });
        child.on('close', function (code) {
            finish({ code: code === null ? -1 : code, stdout: out, stderr: errOut, timedOut: timedOut });
        });
    });
}

// Проверка `dovi_tool --version`. Вызывается один раз при старте шлюза.
async function detect() {
    state.path = process.env.DOVI_PATH || 'dovi_tool';
    state.available = false;
    state.version = null;
    state.error = null;

    const res = await run(['--version'], 10000);
    if (res.spawnError) {
        state.error = 'dovi_tool не найден (' + state.path + ')';
        logger.info(state.error);
        return info();
    }
    if (res.code !== 0) {
        state.error = 'dovi_tool --version завершился с кодом ' + res.code;
        logger.info(state.error);
        return info();
    }
    state.available = true;
    state.version = parseVersion(res.stdout + '\n' + res.stderr);
    logger.info('dovi_tool доступен, версия', state.version || 'неизвестна');
    return info();
}

function info() {
    return {
        available: state.available,
        version: state.version,
        path: state.path,
        error: state.error
    };
}

// Конвертация DV.
// mode 2 + --discard — базовый слой без enhancement layer (профили 7/8);
// mode 3 — перевод RPU в профиль 8.1 (профиль 5).
async function convert(input, output, opts) {
    const options = opts || {};
    const mode = Number(options.mode || 2);
    const args = ['-m', String(mode), 'convert'];
    if (options.discard !== false) args.push('--discard');
    args.push('-i', String(input), '-o', String(output));

    logger.info('dovi_tool', args.join(' '));
    const res = await run(args, Number(options.timeout || 0));
    if (res.code !== 0) {
        const tail = String(res.stderr || '').trim().split(/\r?\n/).slice(-3).join('; ');
        return { ok: false, error: 'dovi_tool failed: ' + (tail || ('exit code ' + res.code)), code: res.code };
    }
    return { ok: true, error: null, code: 0 };
}

module.exports = {
    detect: detect,
    info: info,
    convert: convert,
    run: run
};
