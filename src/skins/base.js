// Базовые стили плеера Lampa Vision — общие для всех скинов.
// Экспорт: Skin-подобный объект только с полем css (без id/bodyClass).
// registry.js склеивает этот css первым, затем добавляет css конкретного скина.
// Все переопределения — только через CSS поверх реальных классов Lampa,
// DOM Lampa не трогаем.

const css = `
/* ============================================================
   Lampa Vision — база (общие стили плеера)
   ============================================================ */

:root {
    --lv-accent: #3b82f6;
    --lv-accent-2: #3b82f6;
    --lv-on-accent: #06101f;
    --lv-bg: #0d1117;
    --lv-fg: #eef2f7;
    --lv-muted: rgba(238, 242, 247, 0.64);
    --lv-border: rgba(255, 255, 255, 0.14);
    --lv-panel: rgba(13, 17, 23, 0.82);
    --lv-radius: 14px;
    --lv-radius-sm: 8px;
    --lv-blur: 14px;
    --lv-shadow: 0 18px 44px rgba(0, 0, 0, 0.55);
    --lv-speed: 0.22s;
    --lv-font: system-ui, -apple-system, "Segoe UI", Arial, sans-serif;
    --lv-font-mono: ui-monospace, "Cascadia Mono", Consolas, "Courier New", monospace;
}

/* --- Плеер: общая подложка и типографика --- */
.player {
    font-family: var(--lv-font);
    color: var(--lv-fg);
}

/* --- Панель управления (.player-panel) --- */
body .player-panel__body {
    padding: clamp(0.9em, 1.5vw, 1.6em);
    background: var(--lv-panel);
    border-top: 1px solid var(--lv-border);
    -webkit-backdrop-filter: blur(var(--lv-blur));
    backdrop-filter: blur(var(--lv-blur));
}

body .player-panel__timenow,
body .player-panel__timeend {
    font-variant-numeric: tabular-nums;
    letter-spacing: 0.05em;
    font-size: 1.05em;
    color: var(--lv-muted);
}

/* --- Таймлайн --- */
body .player-panel__timeline {
    height: 0.42em;
    background-color: rgba(255, 255, 255, 0.16);
    border-radius: 2em;
}

body .player-panel__peding {
    background-color: rgba(255, 255, 255, 0.28);
}

body .player-panel__position {
    background: linear-gradient(90deg, var(--lv-accent) 0%, var(--lv-accent-2) 100%);
}

body .player-panel__position > div::after {
    background-color: var(--lv-accent);
}

body .player-panel__timeline.focus {
    box-shadow: 0 0 0 0.12em var(--lv-accent);
}

body .player-panel__time {
    background: var(--lv-panel);
    color: var(--lv-fg);
    border: 1px solid var(--lv-border);
    border-radius: var(--lv-radius-sm);
    font-family: var(--lv-font-mono);
    font-size: 0.95em;
}

/* --- Кнопки (.player-panel .button) --- */
body .player-panel__box-buttons {
    background: rgba(255, 255, 255, 0.07);
    border: 1px solid var(--lv-border);
    border-radius: var(--lv-radius);
}

body .player-panel .button {
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid transparent;
    border-radius: var(--lv-radius);
    color: var(--lv-fg);
    transition: background-color var(--lv-speed), border-color var(--lv-speed),
        color var(--lv-speed), transform var(--lv-speed);
}

body .player-panel .button:hover {
    background: rgba(255, 255, 255, 0.12);
}

/* Фокус пульта ДУ: акцентная рамка вместо белой заливки Lampa */
body .player-panel .button.focus {
    background: var(--lv-accent);
    border-color: var(--lv-accent);
    color: var(--lv-on-accent);
    outline: 2px solid var(--lv-accent);
    outline-offset: 2px;
}

body .player-panel .button .tooltip {
    background: var(--lv-panel);
    border: 1px solid var(--lv-border);
    border-radius: var(--lv-radius-sm);
    color: var(--lv-fg);
}

body .player-panel__playpause {
    background: rgba(255, 255, 255, 0.1);
    border: 1px solid var(--lv-border);
    border-radius: 50%;
    color: var(--lv-fg);
}

body .player-panel__playpause:not(.focus) {
    background: rgba(255, 255, 255, 0.1);
}

body .player-panel__quality {
    background: rgba(255, 255, 255, 0.08);
    border: 1px solid var(--lv-border);
    border-radius: var(--lv-radius-sm) !important;
    color: var(--lv-fg);
    letter-spacing: 0.06em;
}

/* --- Ползунок громкости --- */
body .player-panel__volume-drop {
    background: var(--lv-panel);
    border: 1px solid var(--lv-border);
    border-radius: var(--lv-radius-sm);
}

body .player-panel__volume-range {
    accent-color: var(--lv-accent);
}

/* --- Инфо-блок (.player-info) --- */
body .player-info__name {
    color: var(--lv-muted);
}

body .player-info__values .value--size span {
    background: rgba(255, 255, 255, 0.1);
    border: 1px solid var(--lv-border);
}

body .player-info__time span {
    font-variant-numeric: tabular-nums;
    letter-spacing: 0.05em;
}

/* --- Видео и оверлей --- */
body .player-video__overlay {
    background: linear-gradient(180deg, rgba(0, 0, 0, 0.45) 0%, rgba(0, 0, 0, 0.25) 52%, rgba(0, 0, 0, 0.85) 100%);
}

body .player-video__paused,
body .player-video__loader {
    background: rgba(255, 255, 255, 0.08);
    box-shadow: 0 0 0 1px var(--lv-border);
}

/* --- Субтитры Lampa (subs_engine === 'lampa') --- */
body .player-video__subtitles {
    font-family: var(--lv-font);
    text-shadow: 0 2px 3px rgba(0, 0, 0, 0.9), 0 0 12px rgba(0, 0, 0, 0.7);
}

body .player-video__subtitles-text {
    background: rgba(0, 0, 0, 0.35);
    border-radius: var(--lv-radius-sm);
}

/* --- Нижняя панель (.player-footer) --- */
body .player-footer {
    background: var(--lv-panel);
    border-top: 1px solid var(--lv-border);
}

/* --- Токены темы для HUD и субтитров плагина --- */
.lv-hud {
    color: var(--lv-fg);
    background: var(--lv-panel);
    border-color: var(--lv-border);
    border-left-color: var(--lv-accent);
    border-radius: var(--lv-radius);
    box-shadow: var(--lv-shadow);
}

.lv-hud__line {
    color: var(--lv-muted);
}

.lv-subs__text {
    color: var(--lv-fg);
}

/* --- Доступность: меньше движения --- */
@media (prefers-reduced-motion: reduce) {
    body .player-panel,
    body .player-panel .button,
    body .player-info,
    body .player-footer,
    .lv-hud,
    .lv-subs {
        transition-duration: 0.01ms !important;
        animation-duration: 0.01ms !important;
    }
}
`

export default {
    css: css
}
