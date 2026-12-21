// Скин Anime — яркий: крупные скругления, градиентные кнопки, розово-фиолетовые подсветки.

const css = `
/* ============================================================
   Скин Anime — яркий, градиентный
   ============================================================ */

body.lv-skin-anime {
    --lv-accent: #ff5f9e;
    --lv-accent-2: #7c5cff;
    --lv-on-accent: #2a0a1a;
    --lv-bg: #120a16;
    --lv-fg: #fdf2f8;
    --lv-muted: rgba(253, 242, 248, 0.66);
    --lv-border: rgba(255, 95, 158, 0.34);
    --lv-panel: rgba(22, 12, 26, 0.84);
    --lv-radius: 22px;
    --lv-radius-sm: 14px;
    --lv-blur: 16px;
    --lv-shadow: 0 16px 40px rgba(124, 92, 255, 0.28);
}

body.lv-skin-anime .player-panel {
    padding: 0 clamp(0.6em, 1.4vw, 1.6em) clamp(0.8em, 1.8vw, 1.8em);
}

/* рамка-градиент через двойной фон */
body.lv-skin-anime .player-panel__body {
    border: 1px solid transparent;
    border-radius: var(--lv-radius);
    background:
        linear-gradient(180deg, rgba(38, 18, 44, 0.92) 0%, rgba(20, 10, 24, 0.94) 100%) padding-box,
        linear-gradient(135deg, var(--lv-accent) 0%, var(--lv-accent-2) 100%) border-box;
    box-shadow: var(--lv-shadow), 0 0 2.4em rgba(255, 95, 158, 0.18);
}

body.lv-skin-anime .player-panel .button {
    border: none;
    border-radius: 50%;
    background: linear-gradient(135deg, var(--lv-accent) 0%, var(--lv-accent-2) 100%);
    color: #ffffff;
    box-shadow: 0 6px 18px rgba(124, 92, 255, 0.35);
    transition: transform var(--lv-speed), box-shadow var(--lv-speed), filter var(--lv-speed);
}

body.lv-skin-anime .player-panel .button:hover {
    background: linear-gradient(135deg, var(--lv-accent) 0%, var(--lv-accent-2) 100%);
    filter: brightness(1.12);
}

body.lv-skin-anime .player-panel .button.focus {
    background: linear-gradient(135deg, #ffffff 0%, #ffe3ef 100%);
    color: var(--lv-on-accent);
    outline: 3px solid var(--lv-accent);
    outline-offset: 2px;
    transform: scale(1.08);
    box-shadow: 0 0 1.8em rgba(255, 95, 158, 0.8);
}

body.lv-skin-anime .player-panel__box-buttons {
    background: rgba(255, 255, 255, 0.1);
    border: 1px solid rgba(255, 255, 255, 0.18);
    border-radius: var(--lv-radius);
}

body.lv-skin-anime .player-panel__playpause {
    width: 4.4em;
    height: 4.4em;
    padding: 1.2em;
    border: none;
    background: linear-gradient(135deg, var(--lv-accent) 0%, var(--lv-accent-2) 100%);
    color: #ffffff;
    box-shadow: 0 8px 26px rgba(124, 92, 255, 0.45);
}

body.lv-skin-anime .player-panel__timeline {
    height: 0.55em;
    border-radius: 2em;
    background-color: rgba(255, 255, 255, 0.14);
}

body.lv-skin-anime .player-panel__position {
    background: linear-gradient(90deg, var(--lv-accent) 0%, var(--lv-accent-2) 100%);
}

body.lv-skin-anime .player-info__title {
    font-weight: 700;
    text-shadow: 0 0 1.2em rgba(255, 95, 158, 0.45);
}
`

export default {
    id: 'anime',
    title: {
        ru: 'Аниме',
        en: 'Anime'
    },
    preview: 'Яркий градиент: крупные скругления, розово-фиолетовые кнопки и подсветки.',
    css: css,
    bodyClass: 'lv-skin-anime',
    accent: '#ff5f9e'
}
