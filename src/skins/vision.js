// Скин Vision — базовый тёмный: аккуратные скругления, синий акцент, лёгкая тень.
// Панель управления вынесена в отдельную «карточку» над краем экрана.

const css = `
/* ============================================================
   Скин Vision — базовый тёмный
   ============================================================ */

body.lv-skin-vision {
    --lv-accent: #3b82f6;
    --lv-accent-2: #60a5fa;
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
}

/* панель-карточка с отступом от краёв */
body.lv-skin-vision .player-panel {
    padding: 0 clamp(0.7em, 1.6vw, 1.8em) clamp(0.7em, 1.6vw, 1.8em);
}

body.lv-skin-vision .player-panel__body {
    border: 1px solid var(--lv-border);
    border-radius: var(--lv-radius);
    background: linear-gradient(180deg, rgba(24, 32, 45, 0.92) 0%, rgba(13, 17, 23, 0.94) 100%);
    box-shadow: var(--lv-shadow);
}

body.lv-skin-vision .player-panel .button {
    border-radius: 50%;
}

body.lv-skin-vision .player-panel__playpause {
    box-shadow: 0 0 0 1px var(--lv-border);
}

body.lv-skin-vision .player-panel__timeline {
    height: 0.42em;
}

body.lv-skin-vision .player-info__title {
    font-weight: 600;
    letter-spacing: 0.01em;
}
`

export default {
    id: 'vision',
    title: {
        ru: 'Vision',
        en: 'Vision'
    },
    preview: 'Базовый тёмный скин: мягкие скругления, синий акцент, лёгкая тень.',
    css: css,
    bodyClass: 'lv-skin-vision',
    accent: '#3b82f6'
}
