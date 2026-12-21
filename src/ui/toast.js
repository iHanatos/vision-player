/**
 * Уведомления плагина.
 */

import Log from '../core/log.js'

function show(text, opts){
    let L = window.Lampa

    if(!L || !L.Noty) return

    opts = opts || {}

    try{
        L.Noty.show(text, Object.assign({ time: 4000 }, opts))
    }
    catch(e){
        Log.error('noty fail:', e.message)
    }
}

export default {
    show
}
