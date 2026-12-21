'use strict';

// Минимальный логгер без внешних зависимостей.
// Уровень задаётся через LV_LOG_LEVEL (error|warn|info|debug) или LV_DEBUG=1.

const LEVELS = { error: 0, warn: 1, info: 2, debug: 3 };
const NAMES = ['error', 'warn', 'info', 'debug'];

function detectLevel() {
    const raw = String(process.env.LV_LOG_LEVEL || '').trim().toLowerCase();
    if (raw && Object.prototype.hasOwnProperty.call(LEVELS, raw)) return LEVELS[raw];
    const dbg = String(process.env.LV_DEBUG || '').trim().toLowerCase();
    if (dbg === '1' || dbg === 'true' || dbg === 'yes' || dbg === 'on') return LEVELS.debug;
    return LEVELS.info;
}

let current = detectLevel();

function stamp() {
    return new Date().toISOString();
}

function emit(level, scope, args) {
    if (LEVELS[level] > current) return;
    const line = '[' + stamp() + '] [' + level.toUpperCase() + '] [' + scope + ']';
    const stream = level === 'error' ? console.error : (level === 'warn' ? console.warn : console.log);
    try {
        stream.apply(console, [line].concat(args));
    } catch (err) {
        // Логирование не должно никогда ронять процесс.
    }
}

function createLogger(scope) {
    return {
        error: function () { emit('error', scope, Array.prototype.slice.call(arguments)); },
        warn: function () { emit('warn', scope, Array.prototype.slice.call(arguments)); },
        info: function () { emit('info', scope, Array.prototype.slice.call(arguments)); },
        debug: function () { emit('debug', scope, Array.prototype.slice.call(arguments)); },
        child: function (sub) { return createLogger(scope + ':' + sub); }
    };
}

function setLevel(name) {
    const key = String(name || '').trim().toLowerCase();
    if (Object.prototype.hasOwnProperty.call(LEVELS, key)) {
        current = LEVELS[key];
        return true;
    }
    return false;
}

function getLevel() {
    return NAMES[current];
}

module.exports = {
    createLogger: createLogger,
    setLevel: setLevel,
    getLevel: getLevel,
    LEVELS: LEVELS
};
