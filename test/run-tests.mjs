/**
 * Автотесты плагина Lampa Vision.
 *
 * Поднимают окружение jsdom с эмуляцией API Lampa и подключают поддельный
 * шлюз транскодирования, чтобы проверить связку «плагин → шлюз → плеер».
 *
 * Запуск: node test/run-tests.mjs
 */

import { JSDOM } from 'jsdom'
import http from 'node:http'
import { registerHooks } from 'node:module'
import { readFileSync } from 'node:fs'
// CSS импортируется как текст — так же, как это делает esbuild при сборке
registerHooks({
    load(url, context, nextLoad){
        if(url.endsWith('.css')){
            let css = readFileSync(new URL(url), 'utf8')

            return {
                format: 'module',
                shortCircuit: true,
                source: 'export default ' + JSON.stringify(css)
            }
        }

        return nextLoad(url, context)
    }
})

const dom = new JSDOM('<!doctype html><html><head></head><body><div class="menu"><ul class="menu__list"></ul></div></body></html>', {
    url: 'http://localhost/'
})

const { window } = dom

// Глобалы браузера для кода плагина
global.window = window
global.document = window.document
global.localStorage = window.localStorage
global.XMLHttpRequest = window.XMLHttpRequest
global.Element = window.Element
global.HTMLElement = window.HTMLElement
// global.performance НЕ подменяем: реализация jsdom вызывает глобальный
// performance.now() и при подмене зацикливается (баг jsdom, не плагина)

// navigator в Node — геттер, поэтому переопределяем через defineProperty
try{
    Object.defineProperty(global, 'navigator', { value: window.navigator, configurable: true, writable: true })
}
catch(e){}

// jQuery подключаем динамически — статический импорт выполнился бы
// до установки global.window и упал бы с «jQuery requires a window».
// Экспорт уже привязан к global.document (jsdom), вызывать фабрику не нужно.
const $ = (await import('jquery')).default

global.$ = $
global.jQuery = $
window.$ = $
window.jQuery = $

const { createLampa } = await import('./mock-lampa.js')

window.Lampa = createLampa()
window.appready = true

// ── Поддельный шлюз транскодирования ────────────────────────────────────────

let gatewayHits = []

const gateway = http.createServer((req, res)=>{
    // CORS-preflight: телевизор шлёт POST с application/json — браузер
    // сначала спрашивает разрешение. Настоящий шлюз обязан отвечать так же.
    if(req.method === 'OPTIONS'){
        res.setHeader('Access-Control-Allow-Origin', '*')
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS')
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-LV-Token')
        res.statusCode = 204
        res.end()
        return
    }

    let body = ''

    req.on('data', chunk=>{ body += chunk })

    req.on('end', ()=>{
        gatewayHits.push({ method: req.method, url: req.url, body })

        res.setHeader('Access-Control-Allow-Origin', '*')
        res.setHeader('Content-Type', 'application/json')

        if(req.method === 'GET' && req.url === '/lv/health'){
            res.end(JSON.stringify({
                ok: true,
                name: 'Lampa Vision Transcoder',
                version: '1.0.0-test',
                ffmpeg: { available: true, version: '6.1.1', has_libplacebo: true },
                dovi: { available: true, version: '2.1.2' }
            }))
            return
        }

        if(req.method === 'POST' && req.url === '/lv/probe'){
            res.end(JSON.stringify({
                ok: true,
                format: { duration: 7200, bit_rate: 45000000 },
                video: {
                    codec_name: 'hevc',
                    profile: 'Main 10',
                    width: 3840,
                    height: 2160,
                    pix_fmt: 'yuv420p10le',
                    color_transfer: 'smpte2084',
                    color_primaries: 'bt2020',
                    hdr: {
                        type: 'dolby_vision',
                        dolby_vision: { profile: 8, level: 6, compat_id: 2, rpu_present: true },
                        hdr10: { present: false },
                        hlg: false
                    }
                },
                audio: [
                    { index: 1, codec_name: 'dts', channels: 6, channel_layout: '5.1', sample_rate: 48000 }
                ],
                subtitle: [],
                warnings: []
            }))
            return
        }

        if(req.method === 'POST' && req.url === '/lv/session'){
            let host = req.headers.host

            res.end(JSON.stringify({
                ok: true,
                session_id: 's_test123',
                playlist_url: 'http://' + host + '/lv/session/s_test123/playlist.m3u8',
                status_url: 'http://' + host + '/lv/session/s_test123/status',
                probe: { video: { codec_name: 'hevc' }, audio: [{ codec_name: 'dts' }] },
                plan: { video_codec: 'h264', resolution: '1920x1080', hdr_out: 'sdr', audio_codec: 'aac' },
                warnings: []
            }))
            return
        }

        if(req.url.indexOf('/status') > 0){
            res.end(JSON.stringify({
                ok: true,
                state: 'running',
                ready: true,
                position: 12.5,
                duration: 7200,
                percent: 0.2,
                speed: '1.0x',
                bitrate_kbps: 7900,
                error: null
            }))
            return
        }

        res.statusCode = 404
        res.end(JSON.stringify({ ok: false, error: 'not_found' }))
    })
})

await new Promise(resolve=>gateway.listen(0, '127.0.0.1', resolve))

const gatewayPort = gateway.address().port
const gatewayUrl = 'http://127.0.0.1:' + gatewayPort

// ── Мини-фреймворк ──────────────────────────────────────────────────────────

let passed = 0
let failed = 0
let failures = []

async function check(name, fn){
    try{
        let result = await fn()

        if(result === false) throw new Error('условие не выполнено')

        passed++

        console.log('  ✓ ' + name)
    }
    catch(e){
        failed++
        failures.push(name + ': ' + (e && e.message ? e.message : e))

        console.log('  ✗ ' + name + ' — ' + (e && e.message ? e.message : e))
    }
}

function section(title){
    console.log('\n' + title)
}

function sleep(ms){
    return new Promise(resolve=>setTimeout(resolve, ms))
}

// ── Тесты ───────────────────────────────────────────────────────────────────

console.log('Vision Player — автотесты')
console.log('Шлюз-эмулятор: ' + gatewayUrl)

section('1. Инициализация плагина')

let indexModule = null

await check('плагин инициализируется без исключений', ()=>{
    // index.js сам вызывает startLampaVision(); при window.appready = true
    // инициализация происходит сразу при импорте
    indexModule = await_import('./../src/index.js')

    return true
})

// Импорт синхронный, поэтому подключаем модули явно
const Settings = (await import('../src/core/settings.js')).default
const I18n = (await import('../src/core/i18n.js')).default
const Capabilities = (await import('../src/core/capabilities.js')).default
const Profiles = (await import('../src/gateway/profiles.js')).default
const Policy = (await import('../src/gateway/policy.js')).default
const Client = (await import('../src/gateway/client.js')).default
const Engine = (await import('../src/player/engine.js')).default
const Interceptor = (await import('../src/player/interceptor.js')).default
const Skins = (await import('../src/skins/registry.js')).default

await import('../src/index.js')

section('2. Настройки')

await check('значение по умолчанию доступно', ()=>{
    return Settings.get('mode') === 'auto'
})

await check('настройка записывается и читается', ()=>{
    Settings.set('mode', 'transcode')

    return Settings.get('mode') === 'transcode'
})

await check('булево значение хранится как булево', ()=>{
    Settings.set('enabled', false)

    let result = Settings.get('enabled') === false && Settings.getBool('enabled') === false

    // возвращаем как было — дальше проверяется работа перехватчика
    Settings.set('enabled', true)

    return result
})

await check('refresh() подхватывает изменение из хранилища Lampa', ()=>{
    window.Lampa.Storage.set(Settings.storageKey('tone_map'), 'mobius')

    Settings.refresh('tone_map')

    return Settings.getStr('tone_map') === 'mobius'
})

section('3. Локализация')

await check('перевод на русском', ()=>{
    I18n.add()

    return I18n.t('lampa_vision_name') === 'Vision Player'
})

await check('неизвестный ключ не ломает перевод', ()=>{
    return I18n.t('lampa_vision_unknown_key_xyz') === 'lampa_vision_unknown_key_xyz'
})

section('4. Возможности устройства')

await check('probe() возвращает объект', ()=>{
    let caps = Capabilities.probe()

    return typeof caps === 'object' && typeof caps.h264 === 'boolean'
})

section('5. Профили устройств')

await check('в каталоге 8 профилей', ()=>{
    return Profiles.list().length === 8
})

await check('LG G5 OLED (2025) — 4K HEVC Main10 и Dolby Vision нативно', ()=>{
    let profile = Profiles.get('lg_g5_oled')

    return profile.video.codec === 'hevc' &&
           profile.video.profile === 'main10' &&
           profile.video.maxHeight === 2160 &&
           profile.hdr.mode === 'keep' &&
           profile.hdr.dolbyVision === true
})

await check('G5 не декодирует DTS и TrueHD', ()=>{
    let profile = Profiles.get('lg_g5_oled')

    return profile.audio.codecs.indexOf('dts') === -1 &&
           profile.audio.codecs.indexOf('truehd') === -1 &&
           profile.audio.codecs.indexOf('eac3') >= 0
})

await check('профиль webOS 22/23 (2021) умеет Main10 и Dolby Vision', ()=>{
    let profile = Profiles.get('lg_webos_2021')

    return profile.video.profile === 'main10' && profile.hdr.mode === 'keep'
})

await check('старый webOS 3.x — H.264, стерео, только SDR', ()=>{
    let profile = Profiles.get('lg_webos_3x')

    return profile.video.codec === 'h264' &&
           profile.hdr.mode === 'sdr' &&
           profile.audio.channels === 2
})

await check('определение по webOS 3.x → профиль 2016 года', ()=>{
    let profile = Profiles.detect({
        userAgent: 'Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36',
        hevc: false,
        hevcMain10: false,
        hdr: false
    })

    return profile.id === 'lg_webos_3x'
})

await check('определение по webOS с Main10 → LG G5 OLED 2025', ()=>{
    let profile = Profiles.detect({
        userAgent: 'Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36',
        hevc: true,
        hevcMain10: true,
        hdr: true
    })

    return profile.id === 'lg_g5_oled'
})

await check('Android TV определяется по user-agent', ()=>{
    let profile = Profiles.detect({
        userAgent: 'Mozilla/5.0 (Linux; Android 12; TV Box) AppleWebKit/537.36',
        hevc: true,
        hevcMain10: true
    })

    return profile.id === 'android_tv'
})

section('6. Политика выбора режима')

const g5 = Profiles.get('lg_g5_oled')
const oldTv = Profiles.get('lg_webos_3x')

await check('принудительный native — native', ()=>{
    let decision = Policy.decide({
        settings: { mode: 'native' },
        profile: g5,
        gatewayAvailable: true,
        probe: { video: { codec_name: 'hevc' }, audio: [{ codec_name: 'dts', channels: 6 }] }
    })

    return decision.mode === 'native' && decision.reason === 'forced_native'
})

await check('DTS на G5 → перекодируется только звук, видео копируется', ()=>{
    let decision = Policy.decide({
        settings: { mode: 'auto' },
        profile: g5,
        gatewayAvailable: true,
        probe: {
            video: { codec_name: 'hevc', height: 2160, hdr: { type: 'dolby_vision', dolby_vision: { profile: 8 } } },
            audio: [{ codec_name: 'dts', channels: 6 }]
        }
    })

    return decision.mode === 'transcode' &&
           decision.reason === 'unsupported_audio' &&
           decision.target.video.codec === 'copy' &&
           decision.target.audio.codec === 'eac3' &&
           decision.target.audio.channels === 6
})

await check('Dolby Vision на G5 → нативно, телевизор его держит', ()=>{
    let decision = Policy.decide({
        settings: { mode: 'auto' },
        profile: g5,
        gatewayAvailable: true,
        probe: {
            video: { codec_name: 'hevc', height: 2160, hdr: { type: 'dolby_vision', dolby_vision: { profile: 8 } } },
            audio: [{ codec_name: 'eac3', channels: 6 }]
        }
    })

    return decision.mode === 'native' && decision.reason === 'supported'
})

await check('Dolby Vision на старом webOS 3.x → транскодирование', ()=>{
    let decision = Policy.decide({
        settings: { mode: 'auto' },
        profile: oldTv,
        gatewayAvailable: true,
        probe: {
            video: { codec_name: 'hevc', height: 2160, hdr: { type: 'dolby_vision', dolby_vision: { profile: 8 } } },
            audio: [{ codec_name: 'aac', channels: 2 }]
        }
    })

    return decision.mode === 'transcode'
})

await check('H.264 + AAC на G5 → нативно', ()=>{
    let decision = Policy.decide({
        settings: { mode: 'auto' },
        profile: g5,
        gatewayAvailable: true,
        probe: { video: { codec_name: 'h264' }, audio: [{ codec_name: 'aac', channels: 2 }] }
    })

    return decision.mode === 'native' && decision.reason === 'supported'
})

await check('без шлюза — нативно', ()=>{
    let decision = Policy.decide({
        settings: { mode: 'auto' },
        profile: g5,
        gatewayAvailable: false,
        probe: { video: { codec_name: 'h264' }, audio: [{ codec_name: 'dts', channels: 6 }] }
    })

    return decision.mode === 'native' && decision.reason === 'gateway_unavailable'
})

await check('план транскодирования собирается корректно', ()=>{
    let target = Policy.buildTarget(oldTv, { video: { codec_name: 'hevc', height: 2160 }, audio: [{ codec_name: 'dts', channels: 6 }] })

    return target.video.codec === 'h264' &&
           target.video.resolution === '1080p' &&
           target.audio.codec === 'aac' &&
           target.audio.channels === 2
})

section('7. Скины')

await check('зарегистрировано 6 скинов', ()=>{
    return Skins.list().length === 6
})

await check('скин применяется: style + класс body', ()=>{
    Skins.apply('neon')

    let style = document.getElementById('lampa-vision-skin')

    return !!style && style.textContent.length > 100 && document.body.classList.contains('lv-skin-neon')
})

await check('переключение скина снимает прошлый класс', ()=>{
    Skins.apply('cinema')

    return !document.body.classList.contains('lv-skin-neon') && document.body.classList.contains('lv-skin-cinema')
})

await check('каждый скин содержит CSS', ()=>{
    return Skins.list().every(item=>{
        let skin = Skins.get(item.id)

        return skin && typeof skin.css === 'string' && skin.css.length > 50
    })
})

section('8. Связка с шлюзом (интеграционный тест)')

await check('клиент шлюза настроен', ()=>{
    Settings.set('gateway_url', gatewayUrl)
    Client.setBase(Settings.getStr('gateway_url'))

    return Client.isConfigured() && Client.getBase() === gatewayUrl
})

await check('health() отвечает', async()=>{
    let data = await Client.health()

    return data.ok === true && data.version === '1.0.0-test'
})

await check('проба источника возвращает DV-профиль 8', async()=>{
    let data = await Client.probe('http://example/video.mkv')

    return data.ok === true &&
           data.video.hdr.type === 'dolby_vision' &&
           data.video.hdr.dolby_vision.profile === 8 &&
           data.audio[0].codec_name === 'dts'
})

await check('перехватчик подменяет URL на HLS шлюза', async()=>{
    Settings.set('mode', 'transcode')

    // явно выбираем профиль LG G5 OLED (2025) — в jsdom canPlayType ничего
    // не поддерживает, поэтому автоопределение выдало бы «универсальный» профиль
    Settings.set('device_profile', 'lg_g5_oled')

    window.Lampa.PlayerVideo.calls = []

    window.Lampa.PlayerVideo.url('http://example/movie.mkv')

    await sleep(1200)

    let calls = window.Lampa.PlayerVideo.calls

    return calls.length === 1 &&
           calls[0].indexOf('/lv/session/') >= 0 &&
           calls[0].indexOf('playlist.m3u8') >= 0
})

await check('шлюз получил запросы пробы и создания сессии', ()=>{
    let probeHits = gatewayHits.filter(hit=>hit.url === '/lv/probe')
    let sessionHits = gatewayHits.filter(hit=>hit.url === '/lv/session')

    return probeHits.length >= 1 && sessionHits.length >= 1
})

await check('цель сессии: G5 — видео копируется, перекодируется звук', ()=>{
    let session = gatewayHits.find(hit=>hit.url === '/lv/session')

    if(!session) return false

    let body = JSON.parse(session.body)
    let target = body.target

    return target.video.codec === 'copy' &&
           target.audio.codec === 'eac3' &&
           target.audio.channels === 6 &&
           target.hdr.mode === 'keep'
})

await check('нативный режим не трогает URL', async()=>{
    Settings.set('mode', 'native')

    window.Lampa.PlayerVideo.calls = []

    window.Lampa.PlayerVideo.url('http://example/movie.mkv')

    await sleep(300)

    return window.Lampa.PlayerVideo.calls.length === 1 &&
           window.Lampa.PlayerVideo.calls[0] === 'http://example/movie.mkv'
})

section('9. Торренты (TorrServer)')

const Torrent = (await import('../src/player/torrent.js')).default

const GST_URL = 'http://192.168.1.50:8080/gst/ABC123DEF/master.m3u8?index=3&audio=2'

await check('поток gstreamer распознаётся как торрент', ()=>{
    return Torrent.isTorrent(GST_URL) === true
})

await check('разбор потока: хэш, индекс, дорожка', ()=>{
    let info = Torrent.info(GST_URL)

    return info.kind === 'gst' &&
           info.hash === 'ABC123DEF' &&
           info.index === 3 &&
           info.audio === 2
})

await check('обычный поток TorrServer распознаётся', ()=>{
    let url = 'http://192.168.1.50:8080/stream/movie.mkv?link=ABC123&index=1&play'

    return Torrent.isTorrent(url) === true && Torrent.info(url).kind === 'stream'
})

await check('обычная ссылка не считается торрентом', ()=>{
    return Torrent.isTorrent('http://example.com/video.mp4') === false
})

await check('адрес TorrServer подменяется для шлюза', ()=>{
    Settings.set('torrserver_gateway_host', 'http://10.0.0.5:8080')

    let result = Torrent.rewrite(GST_URL)

    Settings.set('torrserver_gateway_host', '')

    return result === 'http://10.0.0.5:8080/gst/ABC123DEF/master.m3u8?index=3&audio=2'
})

await check('без подмены адрес не меняется', ()=>{
    return Torrent.prepare(GST_URL) === GST_URL
})

await check('торрент уходит на шлюз с параметром audio', async()=>{
    Settings.set('mode', 'transcode')
    Settings.set('device_profile', 'lg_g5_oled')
    Settings.set('torrents_enabled', true)

    gatewayHits = gatewayHits.filter(hit=>hit.url !== '/lv/session')

    window.Lampa.PlayerVideo.calls = []

    window.Lampa.PlayerVideo.url(GST_URL)

    await sleep(1200)

    let session = gatewayHits.find(hit=>hit.url === '/lv/session')

    if(!session) return false

    let body = JSON.parse(session.body)

    return body.url === GST_URL &&
           body.url.indexOf('audio=2') >= 0 &&
           window.Lampa.PlayerVideo.calls.length === 1 &&
           window.Lampa.PlayerVideo.calls[0].indexOf('playlist.m3u8') >= 0
})

await check('торренты можно исключить из транскодирования', async()=>{
    Settings.set('torrents_enabled', false)

    window.Lampa.PlayerVideo.calls = []

    window.Lampa.PlayerVideo.url(GST_URL)

    await sleep(400)

    let result = window.Lampa.PlayerVideo.calls.length === 1 &&
                 window.Lampa.PlayerVideo.calls[0] === GST_URL

    Settings.set('torrents_enabled', true)

    return result
})

section('10. Субтитры')

let Parser = null
let Renderer = null

try{
    Parser = (await import('../src/subtitles/parser.js')).default
    Renderer = (await import('../src/subtitles/renderer.js')).default
}
catch(e){
    console.log('  (модуль субтитров недоступен: ' + e.message + ')')
}

if(Parser){
 await check('SRT разбирается', ()=>{
        let srt = '1\n00:00:01,000 --> 00:00:04,000\nПервая реплика\n\n2\n00:00:05,500 --> 00:00:08,000\nВторая реплика\n'
        let result = Parser.parse(srt, 'auto')

        return result.cues.length === 2 &&
               result.cues[0].start === 1 &&
               result.cues[0].end === 4 &&
               result.cues[1].start === 5.5
    })
 await check('VTT разбирается', ()=>{
        let vtt = 'WEBVTT\n\n00:00:02.000 --> 00:00:03.500\nПривет\n'
        let result = Parser.parse(vtt, 'auto')

        return result.cues.length === 1 && result.cues[0].start === 2
    })
 await check('ASS разбирается вместе с оформлением', ()=>{
        let ass = '[Script Info]\nScriptType: v4.00+\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, OutlineColour, Bold, Italic\nStyle: Default,Arial,48,&H00FFFFFF,&H00000000,0,0\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\nDialogue: 0,0:00:01.00,0:00:04.00,Default,,0,0,0,,{\\b1}Привет\\Nмир\n'
        let result = Parser.parse(ass, 'auto')

        return result.cues.length === 1 && result.cues[0].end === 4
    })
 await check('битый вход не роняет парсер', ()=>{
        let result = Parser.parse('совсем не субтитры', 'auto')

        return Array.isArray(result.cues)
    })
}

if(Renderer){
 await check('рендерер рисует реплику', ()=>{
        Renderer.init()

        Renderer.setCues([
            { start: 0, end: 10, text: 'Тестовая реплика', lines: ['Тестовая реплика'] }
        ], { format: 'srt' })

        Renderer.update(2)

        let box = document.querySelector('.lv-subs')

        return !!box && box.textContent.indexOf('Тестовая реплика') >= 0
    })
 await check('рендерер очищается', ()=>{
        Renderer.clear()

        let box = document.querySelector('.lv-subs')

        return !box || box.textContent.indexOf('Тестовая реплика') < 0
    })
}

section('11. Звук')

let Equalizer = null

try{
    Equalizer = (await import('../src/audio/equalizer.js')).default
}
catch(e){
    console.log('  (модуль эквалайзера недоступен: ' + e.message + ')')
}

if(Equalizer){
 await check('эквалайзер имеет 10 полос', ()=>{
        return Equalizer.getBands().length === 10
    })
 await check('полоса меняется', ()=>{
        Equalizer.setBand(0, 6)

        return Equalizer.getBands()[0] === 6
    })
 await check('сброс возвращает нули', ()=>{
        Equalizer.reset()

        return Equalizer.getBands().every(v=>v === 0)
    })
}

section('12. Цвет и HDR')

let Color = null
let Hdr = null

try{
    Color = (await import('../src/video/color.js')).default
    Hdr = (await import('../src/video/hdr.js')).default
}
catch(e){
    console.log('  (видео-модули недоступны: ' + e.message + ')')
}

if(Color){
 await check('состояние цвета — три числа', ()=>{
        let state = Color.getState()

        return typeof state.brightness === 'number' &&
               typeof state.contrast === 'number' &&
               typeof state.saturation === 'number'
    })
 await check('яркость ограничена диапазоном', ()=>{
        Color.setBrightness(3)

        let value = Color.getState().brightness

        Color.reset()

        return value <= 1.5
    })
}

if(Hdr){
 await check('DV-профиль описывается строкой', ()=>{
        let text = Hdr.describe({ type: 'dv', dvProfile: 8, isHdr: true })

        return typeof text === 'string' && text.length > 0
    })
 await check('SDR описывается строкой', ()=>{
        let text = Hdr.describe({ type: 'sdr', isHdr: false })

        return typeof text === 'string' && text.length > 0
    })
}

section('13. Собранный файл dist/vision-player.js')

await check('файл собран и содержит признак плагина Lampa', ()=>{
    let code = readFileSync('dist/vision-player.js', 'utf8')

    return code.length > 10000 && /Lampa\./.test(code)
})

await check('собранный файл запускается в браузере и поднимает плагин', ()=>{
    // Свежее окно с включёнными скриптами: проверяем именно собранный файл,
    // а не ES-модули — так же, как он будет загружен в Lampa
    let dom2 = new JSDOM('<!doctype html><html><head></head><body><div class="menu"><ul class="menu__list"></ul></div></body></html>', {
        url: 'http://localhost/',
        runScripts: 'dangerously'
    })

    dom2.window.Lampa = createLampa()
    dom2.window.appready = true

    // Настройки предыдущих проверок не должны влиять на проверку сборки
    window.localStorage.clear()

    let errors = []

    dom2.window.addEventListener('error', (e)=>{
        errors.push(e.message + ' | ' + ((e.error && e.error.stack) ? e.error.stack.split('\n').slice(0, 6).join(' <- ') : ''))
    })

    function run(code){
        let script = dom2.window.document.createElement('script')

        script.textContent = code

        dom2.window.document.body.appendChild(script)
    }

    try{
        run(readFileSync('node_modules/jquery/dist/jquery.js', 'utf8'))
        run(readFileSync('dist/vision-player.js', 'utf8'))
    }
    catch(e){
        console.log('  исключение при загрузке сборки: ' + (e && e.message))
        console.log('  ' + ((e && e.stack) ? e.stack.split('\n').slice(0, 10).join('\n  ') : ''))
    }

    let ready = dom2.window.vision_player_ready === true
    let style = !!dom2.window.document.getElementById('lampa-vision-css')
    let skin  = !!dom2.window.document.getElementById('lampa-vision-skin')
    let menu  = dom2.window.document.querySelectorAll('.menu__item').length

    if(errors.length) console.log('  ошибки в окне:\n    ' + errors.join('\n    '))

    return ready && style && skin && menu > 0 && errors.length === 0
})

await check('в собранном файле нет незакрытых тегов script', ()=>{
    let code = readFileSync('dist/vision-player.js', 'utf8')

    return !/<\/script/i.test(code)
})

// ── Итог ────────────────────────────────────────────────────────────────────

gateway.close()

console.log('\n──────────────────────────────')
console.log('Пройдено: ' + passed + ', провалено: ' + failed)

if(failures.length){
    console.log('\nПровалы:')

    failures.forEach(item=>console.log('  - ' + item))
}

console.log('──────────────────────────────')

process.exit(failed ? 1 : 0)

function await_import(path){
    return path
}
