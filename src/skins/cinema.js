// Скин Cinema — чёрный, кинематографичные пропорции: узкая полоса панели внизу, крупные иконки,
// приглушённый золотой акцент, лёгкий blur фона панели.

const css = `
/* ============================================================
   Скин Cinema — кинематографичные пропорции
   ============================================================ */

body.lv-skin-cinema {
    --lv-accent: #e0b25c;
    --lv-accent-2: #f0d29a;
    --lv-on-accent: #1a1408;
    --lv-bg: #000000;
    --lv-fg: #f5f2ec;
    --lv-muted: rgba(245, 242, 236, 0.58);
    --lv-border: rgba(224, 178, 92, 0.24);
    --lv-panel: rgba(0, 0, 0, 0.58);
    --lv-radius: 2px;
    --lv-radius-sm: 2px;
    --lv-blur: 18px;
    --lv-shadow: 0 -10px 40px rgba(0, 0, 0, 0.7);
}

/* узкая полоса внизу экрана */
body.lv-skin-cinema .player-panel__body {
    padding: clamp(0.5em, 1vw, 0.9em) clamp(2em, 6vw, 7em) clamp(0.6em, 1.2vw, 1em);
    border-top: 1px solid rgba(224, 178, 92, 0.28);
    background: linear-gradient(180deg, rgba(0, 0, 0, 0.32) 0%, rgba(0, 0, 0, 0.72) 100%);
    -webkit-backdrop-filter: blur(var(--lv-blur));
    backdrop-filter: blur(var(--lv-blur));
    box-shadow: var(--lv-shadow);
}

/* крупные иконки */
body.lv-skin-cinema .player-panel .button {
    width: 4em;
    height: 4em;
    padding: 1.2em;
    background: none;
    border: none;
    border-radius: 50%;
    color: var(--lv-fg);
}

body.lv-skin-cinema .player-panel .button svg {
    width: 1.7em !important;
    height: 1.7em !important;
}

body.lv-skin-cinema .player-panel .button.focus {
    background: none;
    color: var(--lv-accent);
    outline: 2px solid var(--lv-accent);
    outline-offset: 3px;
}

body.lv-skin-cinema .player-panel__box-buttons {
    background: none;
    border: none;
}

body.lv-skin-cinema .player-panel__playpause {
    background: none;
    border: none;
    color: var(--lv-fg);
}

/* «кадрирование» таймера */
body.lv-skin-cinema .player-panel__timenow,
body.lv-skin-cinema .player-panel__timeend {
    text-transform: uppercase;
    letter-spacing: 0.24em;
    font-size: 0.95em;
    color: var(--lv-muted);
}

body.lv-skin-cinema .player-panel__timeline {
    height: 0.22em;
    border-radius: 0;
    background-color: rgba(245, 242, 236, 0.16);
}

body.lv-skin-cinema .player-panel__peding {
    background-color: rgba(245, 242, 236, 0.22);
}

body.lv-skin-cinema .player-panel__position {
    background: var(--lv-accent);
    border-radius: 0;
}

body.lv-skin-cinema .player-panel__line-two {
    margin-top: 0.6em;
}

body.lv-skin-cinema .player-info__body {
    padding: clamp(1.4em, 3vw, 3em) clamp(2em, 7vw, 8em);
}

body.lv-skin-cinema .player-info__title {
    font-weight: 400;
    letter-spacing: 0.06em;
}
`

export default {
    id: 'cinema',
    title: {
        ru: 'Кино',
        en: 'Cinema'
    },
    preview: 'Кинематограф: чёрный фон, узкая полоса панели, крупные иконки, золотой акцент.',
    css: css,
    bodyClass: 'lv-skin-cinema',
    accent: '#e0b25c'
}
