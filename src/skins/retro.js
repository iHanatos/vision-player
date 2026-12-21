// Скин Retro — CRT/аналог: полосы развёртки, мягкое свечение, малые скругления, моноширинное время.

const css = `
/* ============================================================
   Скин Retro — CRT / аналог
   ============================================================ */

body.lv-skin-retro {
    --lv-accent: #33ff99;
    --lv-accent-2: #33ff99;
    --lv-on-accent: #001a0d;
    --lv-bg: #07130c;
    --lv-fg: #d6ffe8;
    --lv-muted: rgba(214, 255, 232, 0.6);
    --lv-border: rgba(51, 255, 153, 0.35);
    --lv-panel: rgba(4, 16, 10, 0.88);
    --lv-radius: 3px;
    --lv-radius-sm: 2px;
    --lv-blur: 6px;
    --lv-shadow: 0 0 1.6em rgba(51, 255, 153, 0.16);
}

/* полосы развёртки поверх самого видео (панель управления не затрагивается) */
body.lv-skin-retro .player-video__display::after {
    content: '';
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    pointer-events: none;
    background-image: repeating-linear-gradient(0deg,
        rgba(0, 0, 0, 0.34) 0px,
        rgba(0, 0, 0, 0.34) 1px,
        rgba(0, 0, 0, 0) 1px,
        rgba(0, 0, 0, 0) 3px);
    opacity: 0.5;
}

body.lv-skin-retro .player-panel__body {
    border-top: 1px solid var(--lv-border);
    background: linear-gradient(180deg, rgba(6, 22, 14, 0.7) 0%, rgba(3, 12, 8, 0.92) 100%);
    box-shadow: inset 0 0 2em rgba(51, 255, 153, 0.1);
}

body.lv-skin-retro .player-panel .button {
    background: rgba(51, 255, 153, 0.06);
    border: 1px solid rgba(51, 255, 153, 0.4);
    border-radius: 2px;
    color: #b6ffd4;
}

body.lv-skin-retro .player-panel .button.focus {
    background: var(--lv-accent);
    border-color: var(--lv-accent);
    color: var(--lv-on-accent);
    outline: 2px solid var(--lv-accent);
    outline-offset: 2px;
    box-shadow: 0 0 0.9em rgba(51, 255, 153, 0.8);
}

body.lv-skin-retro .player-panel__box-buttons {
    background: transparent;
    border: 1px solid rgba(51, 255, 153, 0.28);
    border-radius: 2px;
}

body.lv-skin-retro .player-panel__playpause {
    background: rgba(51, 255, 153, 0.08);
    border: 1px solid rgba(51, 255, 153, 0.45);
    border-radius: 2px;
    color: #b6ffd4;
}

/* «фосфорное» моноширинное время */
body.lv-skin-retro .player-panel__timenow,
body.lv-skin-retro .player-panel__timeend {
    font-family: var(--lv-font-mono);
    letter-spacing: 0.1em;
    color: #9dffcd;
    text-shadow: 0 0 0.5em rgba(51, 255, 153, 0.85);
}

body.lv-skin-retro .player-panel__timeline {
    height: 0.5em;
    border: 1px solid rgba(51, 255, 153, 0.45);
    border-radius: 2px;
    background-color: rgba(51, 255, 153, 0.08);
}

body.lv-skin-retro .player-panel__peding {
    background-color: rgba(51, 255, 153, 0.2);
}

body.lv-skin-retro .player-panel__position {
    background: var(--lv-accent);
    box-shadow: 0 0 0.7em rgba(51, 255, 153, 0.8);
}

body.lv-skin-retro .player-video__overlay {
    background: linear-gradient(180deg, rgba(0, 20, 10, 0.3) 0%, rgba(0, 0, 0, 0.3) 55%, rgba(0, 12, 6, 0.88) 100%);
}

body.lv-skin-retro .player-info__title {
    text-shadow: 0 0 0.7em rgba(51, 255, 153, 0.45);
}
`

export default {
    id: 'retro',
    title: {
        ru: 'Ретро',
        en: 'Retro'
    },
    preview: 'CRT-эстетика: полосы развёртки, зелёное свечение, моноширинное время.',
    css: css,
    bodyClass: 'lv-skin-retro',
    accent: '#33ff99'
}
