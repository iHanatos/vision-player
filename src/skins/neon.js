// Скин Neon — киберпанк: терминальный HUD, тонкие линии, свечение, два акцента.

const css = `
/* ============================================================
   Скин Neon — киберпанк / терминал
   ============================================================ */

body.lv-skin-neon {
    --lv-accent: #00ffc3;
    --lv-accent-2: #ff2d95;
    --lv-on-accent: #00150f;
    --lv-bg: #04070a;
    --lv-fg: #d9fff4;
    --lv-muted: rgba(217, 255, 244, 0.62);
    --lv-border: rgba(0, 255, 195, 0.32);
    --lv-panel: rgba(4, 10, 12, 0.86);
    --lv-radius: 4px;
    --lv-radius-sm: 3px;
    --lv-blur: 10px;
    --lv-shadow: 0 0 1.4em rgba(0, 255, 195, 0.18);
}

/* панель-полоса во всю ширину, тонкие линии вместо скруглений */
body.lv-skin-neon .player-panel__body {
    border-top: 1px solid var(--lv-border);
    border-bottom: 1px solid var(--lv-border);
    background: linear-gradient(180deg, rgba(0, 32, 27, 0.72) 0%, rgba(4, 8, 12, 0.92) 100%);
    box-shadow: inset 0 0 2.5em rgba(0, 255, 195, 0.12), 0 0 1.2em rgba(0, 255, 195, 0.15);
}

body.lv-skin-neon .player-panel .button {
    background: rgba(0, 255, 195, 0.06);
    border: 1px solid rgba(0, 255, 195, 0.45);
    border-radius: 3px;
    color: #b8fff0;
}

body.lv-skin-neon .player-panel .button.focus {
    background: var(--lv-accent);
    border-color: var(--lv-accent);
    color: var(--lv-on-accent);
    outline: 2px solid var(--lv-accent);
    outline-offset: 2px;
    box-shadow: 0 0 0.9em rgba(0, 255, 195, 0.8);
}

body.lv-skin-neon .player-panel__box-buttons {
    background: transparent;
    border: 1px solid rgba(0, 255, 195, 0.28);
    border-radius: 3px;
}

body.lv-skin-neon .player-panel__playpause {
    background: rgba(0, 255, 195, 0.08);
    border: 1px solid rgba(0, 255, 195, 0.5);
    border-radius: 3px;
    color: #b8fff0;
}

/* терминальное моноширинное время */
body.lv-skin-neon .player-panel__timenow,
body.lv-skin-neon .player-panel__timeend {
    font-family: var(--lv-font-mono);
    letter-spacing: 0.12em;
    color: #7dffdc;
    text-shadow: 0 0 0.6em rgba(0, 255, 195, 0.75);
}

body.lv-skin-neon .player-panel__timeline {
    height: 0.3em;
    border: 1px solid rgba(0, 255, 195, 0.45);
    border-radius: 2px;
    background-color: rgba(0, 255, 195, 0.08);
}

body.lv-skin-neon .player-panel__position {
    background: linear-gradient(90deg, #00ffc3 0%, #ff2d95 100%);
    box-shadow: 0 0 0.8em rgba(0, 255, 195, 0.7);
}

body.lv-skin-neon .player-video__overlay {
    background: linear-gradient(180deg, rgba(0, 60, 50, 0.22) 0%, rgba(0, 0, 0, 0.24) 55%, rgba(22, 0, 26, 0.9) 100%);
}

body.lv-skin-neon .player-info__title {
    text-shadow: 0 0 0.8em rgba(0, 255, 195, 0.45);
}
`

export default {
    id: 'neon',
    title: {
        ru: 'Неон',
        en: 'Neon'
    },
    preview: 'Киберпанк: терминальный HUD, тонкие линии, свечение зелёно-розового.',
    css: css,
    bodyClass: 'lv-skin-neon',
    accent: '#00ffc3'
}
