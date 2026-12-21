/**
 * Минимальная реализация API Lampa для автотестов.
 *
 * Повторяет поведение настоящего приложения в объёме, необходимом плагину:
 * хранилище с типизацией значений, шина событий, переводы, шаблоны,
 * настройки, плеер и панель плеера.
 */

export function createBus(){
    let map = {}

    return {
        follow(type, cb){
            let list = type.split(',')

            list.forEach(name=>{
                if(!map[name]) map[name] = []

                map[name].push(cb)
            })
        },

        add(type, cb){
            if(!map[type]) map[type] = []

            map[type].push(cb)
        },

        send(type, event){
            let list = map[type] || []

            list.slice().forEach(cb=>{
                try{ cb(event === undefined ? {} : event) }
                catch(e){ console.error('bus error', type, e) }
            })
        },

        remove(type, cb){
            let list = map[type] || []

            let index = list.indexOf(cb)

            if(index >= 0) list.splice(index, 1)
        },

        has(type, cb){
            return (map[type] || []).indexOf(cb) >= 0
        },

        destroy(){
            map = {}
        }
    }
}

function storageGet(name, empty){
    let value = window.localStorage.getItem(name)

    if(value === null) value = empty === undefined ? '' : empty

    if(value === '' && empty !== undefined && empty !== '') value = empty

    if(!value && value !== false && value !== 0) value = empty || ''

    if(value === 'true' || value === 'false') return value === 'true'

    if(/^\d+$/.test(value)) return parseInt(value, 10)

    let i = typeof value === 'string' ? value[0] : ''

    if(i === '[' || i === '{'){
        try{ return JSON.parse(value) }
        catch(e){}
    }

    return value
}

export function createLampa(){
    let paramsValues = {}
    let paramsDefaults = {}

    let templates = {}
    let components = {}
    let settingsComponents = {}
    let settingsParams = []
    let langs = { ru: {}, en: {}, uk: {} }

    let storageBus = createBus()

    let storage = {
        listener: storageBus,

        get(name, empty){
            return storageGet(name, empty)
        },

        value(name, empty){
            let value = window.localStorage.getItem(name)

            return value === null ? (empty || '') : value
        },

        set(name, value, nolisten){
            let write = (value !== null && typeof value === 'object') ? JSON.stringify(value) : String(value)

            window.localStorage.setItem(name, write)

            if(!nolisten) storageBus.send('change', { name, value })
        },

        field(name){
            return storageGet(name, paramsDefaults[name] !== undefined ? paramsDefaults[name] + '' : '')
        },

        erase(name){
            window.localStorage.removeItem(name)
        },

        keys(){
            return Object.keys(window.localStorage)
        }
    }

    let Lampa = {
        Listener: createBus(),
        Subscribe: createBus,

        Storage: storage,

        Lang: {
            add(data){
                for(let name in data){
                    for(let code in data[name]){
                        if(langs[code]) langs[code][name] = data[name][code]
                    }
                }
            },

            translate(name){
                let code = window.localStorage.getItem('language') || 'ru'

                if(!langs[code]) code = 'ru'

                return (langs[code] && langs[code][name]) || (langs.ru && langs.ru[name]) || name
            }
        },

        Template: {
            add(name, html){
                templates[name] = html
            },

            get(name, vars){
                vars = vars || {}

                let tpl = templates[name]

                if(tpl === undefined) throw 'Template [' + name + '] not found'

                Object.keys(vars).forEach(key=>{
                    tpl = tpl.split('{' + key + '}').join(vars[key])
                })

                return window.$(tpl)
            },

            all(){ return templates },
            string(name){ return templates[name] || '' }
        },

        Params: {
            select(name, values, def){
                paramsValues[name] = values
                paramsDefaults[name] = def
            },

            trigger(name, def){
                paramsValues[name] = { 'true': 'yes', 'false': 'no' }
                paramsDefaults[name] = def
            }
        },

        SettingsApi: {
            addComponent(data){ settingsComponents[data.component] = data },
            addParam(data){
                settingsParams.push(data)

                if(data.param.type === 'select' || data.param.type === 'input'){
                    paramsValues[data.param.name] = data.param.values
                    paramsDefaults[data.param.name] = data.param.default
                }

                if(data.param.type === 'trigger'){
                    paramsValues[data.param.name] = { 'true': 'yes', 'false': 'no' }
                    paramsDefaults[data.param.name] = data.param.default
                }
            },
            allComponents(){ return settingsComponents },
            allParams(){ return settingsParams }
        },

        Component: {
            add(name, comp){ components[name] = comp },
            get(name){ return components[name] || null }
        },

        Activity: {
            pushed: [],
            push(data){ Lampa.Activity.pushed.push(data) }
        },

        Noty: {
            shown: [],
            show(text){ Lampa.Noty.shown.push(text) }
        },

        Select: {
            show(data){ Lampa.Select.last = data }
        },

        Modal: {
            open(){}
        },

        Controller: {
            current: 'content',
            enabled(){ return { name: Lampa.Controller.current, controller: {} } },
            toggle(name){ Lampa.Controller.current = name },
            add(){}
        },

        Platform: {
            userAgent: 'Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36',
            is(name){
                let ua = Lampa.Platform.userAgent.toLowerCase()

                if(name === 'webos') return /web0s|webos/.test(ua)
                if(name === 'tizen') return /tizen/.test(ua)
                if(name === 'android') return /android/.test(ua)
                if(name === 'browser') return !/web0s|webos|tizen|android/.test(ua)

                return false
            },
            chromeVersion(){ return 120 }
        },

        Player: {
            listener: createBus(),

            play(){},

            render(){ return window.$('<div class="player"></div>') },

            close(){}
        },

        PlayerVideo: {
            listener: createBus(),

            calls: [],

            url(src){
                Lampa.PlayerVideo.calls.push(src)
            },

            video(){ return Lampa.PlayerVideo.element },

            render(){ return window.$('<div class="player-video"><div class="player-video__display"></div></div>') },

            verifyTube(){ return false },

            registerTube(){},

            destroy(){}
        },

        PlayerPanel: {
            listener: createBus(),
            render(){ return window.$('<div class="player-panel"></div>') },
            setTracks(){}, setSubs(){}, setLevels(){}
        },

        Utils: {
            protocol(){ return 'https://' }
        },

        Torserver: {
            ip(){ return 'http://192.168.1.50:8080' },
            url(){ return 'http://192.168.1.50:8080' },
            toPlayUrl(url){ return url },
            gstWork(){ return true }
        },

        Manifest: {
            app_version: '3.2.8',
            app_digital: 328
        }
    }

    return Lampa
}
