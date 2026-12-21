/**
 * Логирование плагина.
 * Подробный вывод включается настройкой debug и переключается на лету.
 */

let prefix = 'LampaVision'
let debug  = false

export default {
    init(name){
        if(name) prefix = name
    },

    setDebug(on){
        debug = !!on
    },

    isDebug(){
        return debug
    },

    log(...args){
        if(!debug) return

        try{ console.log(prefix, ...args) }
        catch(e){}
    },

    warn(...args){
        try{ console.warn(prefix, ...args) }
        catch(e){}
    },

    error(...args){
        try{ console.error(prefix, ...args) }
        catch(e){}
    }
}
