// Реестр скинов плеера Lampa Vision.
// Контракт — docs/SPEC.md §11.
//
// apply(id) вставляет/обновляет один <style id="lampa-vision-skin"> в <head>:
// содержимое = base.css + skin.css. Класс предыдущего скина снимается с <body>,
// класс нового ставится. CSS-переменная --lv-accent выставляется на :root и <body>.

import base from './base.js'
import vision from './vision.js'
import neon from './neon.js'
import minimal from './minimal.js'
import cinema from './cinema.js'
import retro from './retro.js'
import anime from './anime.js'

const STYLE_ID = 'lampa-vision-skin'

const skins = {}
let currentId = ''
let appliedClass = ''

// Класс на body для скина (явный bodyClass или собственный по id).
function skinBodyClass(skin) {
    return skin.bodyClass || ('lv-skin-' + skin.id)
}

// Единственный <style> плагина — создаём при первом применении.
function ensureStyle() {
    let el = document.getElementById(STYLE_ID)

    if (!el) {
        el = document.createElement('style')
        el.id = STYLE_ID
        el.type = 'text/css'

        const parent = document.head || document.getElementsByTagName('head')[0]
        parent.appendChild(el)
    }

    return el
}

// Акцент скина в CSS-переменную --lv-accent.
function setAccent(accent) {
    if (!accent) return

    if (document.documentElement) {
        document.documentElement.style.setProperty('--lv-accent', accent)
    }

    if (document.body) {
        document.body.style.setProperty('--lv-accent', accent)
    }
}

const registry = {
    register(id, skin) {
        if (!id || !skin) return

        skins[id] = skin
    },

    get(id) {
        if (!Object.prototype.hasOwnProperty.call(skins, id)) return null

        return skins[id]
    },

    list() {
        return Object.keys(skins).map((id) => {
            const skin = skins[id]

            return {
                id: id,
                title: skin.title || { ru: id, en: id },
                preview: skin.preview || ''
            }
        })
    },

    apply(id) {
        const skin = skins[id]

        if (!skin) return
        if (typeof document === 'undefined') return

        const el = ensureStyle()
        el.textContent = (base.css || '') + '\n' + (skin.css || '')

        if (document.body) {
            if (appliedClass) document.body.classList.remove(appliedClass)

            const cls = skinBodyClass(skin)
            document.body.classList.add(cls)
            appliedClass = cls
        }

        setAccent(skin.accent)
        currentId = id
    },

    current() {
        return currentId
    }
}

// Все шесть скинов — регистрируются автоматически при импорте реестра.
registry.register('vision', vision)
registry.register('neon', neon)
registry.register('minimal', minimal)
registry.register('cinema', cinema)
registry.register('retro', retro)
registry.register('anime', anime)

export default registry
