// Скин Minimal — почти без рамок, тонкие шрифты, много воздуха, акцент только на активных элементах.

const css = `
/* ============================================================
   Скин Minimal — без рамок, максимум воздуха
   ============================================================ */

body.lv-skin-minimal {
    --lv-accent: #5b8def;
    --lv-accent-2: #5b8def;
    --lv-on-accent: #ffffff;
    --lv-bg: #000000;
    --lv-fg: #f2f4f7;
    --lv-muted: rgba(242, 244, 247, 0.55);
    --lv-border: transparent;
    --lv-panel: transparent;
    --lv-radius: 2px;
    --lv-radius-sm: 2px;
    --lv-blur: 0px;
    --lv-shadow: none;
}

/* никакого фона у панели — только воздух */
body.lv-skin-minimal .player-panel__body {
    background: none;
    border-top: none;
    padding: clamp(1.5em, 2.6vw, 2.8em) clamp(1.5em, 4.5vw, 5em) clamp(1.5em, 2.6vw, 2.8em);
    -webkit-backdrop-filter: none;
    backdrop-filter: none;
}

body.lv-skin-minimal .player-panel .button {
    background: none;
    border: none;
    border-radius: 50%;
    color: var(--lv-muted);
    opacity: 0.72;
    transition: opacity var(--lv-speed), color var(--lv-speed);
}

body.lv-skin-minimal .player-panel .button:hover {
    background: none;
    color: var(--lv-fg);
    opacity: 1;
}

body.lv-skin-minimal .player-panel .button.focus {
    background: none;
    border: none;
    color: var(--lv-accent);
    opacity: 1;
    outline: 2px solid var(--lv-accent);
    outline-offset: 4px;
}

body.lv-skin-minimal .player-panel__box-buttons {
    background: none;
    border: none;
}

body.lv-skin-minimal .player-panel__playpause {
    background: none;
    border: none;
    color: var(--lv-fg);
}

/* волосяной таймлайн */
body.lv-skin-minimal .player-panel__timeline {
    height: 2px;
    border-radius: 0;
    background-color: rgba(255, 255, 255, 0.16);
}

body.lv-skin-minimal .player-panel__peding {
    background-color: rgba(255, 255, 255, 0.2);
}

body.lv-skin-minimal .player-panel__position {
    background: var(--lv-accent);
    border-radius: 0;
}

body.lv-skin-minimal .player-panel__timenow,
body.lv-skin-minimal .player-panel__timeend {
    font-weight: 300;
    letter-spacing: 0.14em;
    color: var(--lv-muted);
}

body.lv-skin-minimal .player-info__title {
    font-weight: 300;
    letter-spacing: 0.02em;
}

body.lv-skin-minimal .player-info__body {
    padding: clamp(1.6em, 3vw, 3em) clamp(1.5em, 4.5vw, 5em);
}
`

export default {
    id: 'minimal',
    title: {
        ru: 'Минимализм',
        en: 'Minimal'
    },
    preview: 'Без рамок и заливок: тонкие шрифты, волосяной таймлайн, много свободного места.',
    css: css,
    bodyClass: 'lv-skin-minimal',
    accent: '#5b8def'
}
