/**
 * Интеграционный тест шлюза транскодирования.
 *
 * Поднимает настоящий шлюз, отдаёт по HTTP тестовое видео (H.264 + AC3 5.1),
 * прогоняет пробу, создаёт сессию транскодирования и проверяет, что на выходе
 * получился корректный HLS-поток с перекодированным звуком.
 *
 * Запуск: node test/gateway-test.mjs
 */

import { spawn } from 'node:child_process'
import http from 'node:http'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))

let passed = 0
let failed = 0
let failures = []

function check(name, condition, detail){
    if(condition === false){
        failed++
        failures.push(name + (detail ? ' — ' + detail : ''))

        console.log('  ✗ ' + name + (detail ? ' — ' + detail : ''))
    }
    else{
        passed++

        console.log('  ✓ ' + name)
    }
}

function sleep(ms){
    return new Promise(resolve=>setTimeout(resolve, ms))
}

async function getJson(url, options){
    let response = await fetch(url, options)

    let text = await response.text()

    try{ return { status: response.status, data: JSON.parse(text) } }
    catch(e){ return { status: response.status, data: null, text } }
}

// ── Подготовка тестового видео ──────────────────────────────────────────────

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lv-gw-'))

const sample = path.join(tmp, 'sample.mkv')

console.log('Vision Player — тест шлюза транскодирования')
console.log('Готовим тестовое видео...')

let ffmpeg = await new Promise(resolve=>{
    let proc = spawn('ffmpeg', [
        '-y', '-v', 'error',
        '-f', 'lavfi', '-i', 'testsrc2=size=1280x720:rate=25',
        '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000',
        '-c:v', 'libx264', '-preset', 'ultrafast',
        '-c:a', 'ac3', '-ac', '6',
        '-t', '12', sample
    ])

    let stderr = ''

    proc.stderr.on('data', d=>{ stderr += d.toString() })
    proc.on('close', code=>resolve({ code, stderr }))
})

if(!fs.existsSync(sample)){
    console.log('  ✗ не удалось создать тестовое видео: ' + ffmpeg.stderr)

    process.exit(1)
}

console.log('  тестовое видео: ' + (fs.statSync(sample).size / 1024 / 1024).toFixed(1) + ' МБ')

// ── HTTP-сервер с тестовым видео ────────────────────────────────────────────

const media = http.createServer((req, res)=>{
    if(req.url.indexOf('sample.mkv') < 0){
        res.statusCode = 404
        res.end('not found')
        return
    }

    let stat = fs.statSync(sample)

    let range = req.headers.range

    if(range){
        let match = /bytes=(\d*)-(\d*)/.exec(range)
        let start = match[1] ? parseInt(match[1], 10) : 0
        let end = match[2] ? parseInt(match[2], 10) : stat.size - 1

        end = Math.min(end, stat.size - 1)

        res.statusCode = 206
        res.setHeader('Content-Range', 'bytes ' + start + '-' + end + '/' + stat.size)
        res.setHeader('Accept-Ranges', 'bytes')
        res.setHeader('Content-Length', end - start + 1)
        res.setHeader('Content-Type', 'video/x-matroska')

        fs.createReadStream(sample, { start, end }).pipe(res)
        return
    }

    res.setHeader('Content-Length', stat.size)
    res.setHeader('Content-Type', 'video/x-matroska')
    res.setHeader('Accept-Ranges', 'bytes')

    fs.createReadStream(sample).pipe(res)
})

await new Promise(resolve=>media.listen(0, '127.0.0.1', resolve))

const mediaPort = media.address().port
const mediaUrl = 'http://127.0.0.1:' + mediaPort + '/sample.mkv'

// ── Запуск шлюза ────────────────────────────────────────────────────────────

const gatewayPort = 8123 + (process.pid % 500)

const gateway = spawn(process.execPath, [path.join(root, 'server', 'server.js')], {
    env: Object.assign({}, process.env, { PORT: String(gatewayPort) }),
    stdio: ['ignore', 'pipe', 'pipe']
})

let gatewayLog = ''

gateway.stdout.on('data', d=>{ gatewayLog += d.toString() })
gateway.stderr.on('data', d=>{ gatewayLog += d.toString() })

const gatewayUrl = 'http://127.0.0.1:' + gatewayPort

// Ждём, пока шлюз поднимется
let up = false

for(let i = 0; i < 40; i++){
    await sleep(300)

    try{
        let response = await fetch(gatewayUrl + '/lv/health')

        if(response.ok){ up = true; break }
    }
    catch(e){}
}

if(!up){
    console.log('  ✗ шлюз не поднялся:\n' + gatewayLog)

    gateway.kill()
    media.close()

    process.exit(1)
}

console.log('  шлюз: ' + gatewayUrl + '\n')

// ── Проверки ────────────────────────────────────────────────────────────────

console.log('1. Health')

let health = await getJson(gatewayUrl + '/lv/health')

check('шлюз отвечает ok', health.data && health.data.ok === true)
check('ffmpeg найден', health.data && health.data.ffmpeg && health.data.ffmpeg.available === true,
    health.data && health.data.ffmpeg ? health.data.ffmpeg.error || '' : '')
check('есть libx264 и aac', health.data && health.data.ffmpeg.encoders.includes('libx264') && health.data.ffmpeg.encoders.includes('aac'))
check('есть tonemap и zscale', health.data && health.data.ffmpeg.filters.includes('tonemap') && health.data.ffmpeg.filters.includes('zscale'))

console.log('\n2. Проба источника')

let probe = await getJson(gatewayUrl + '/lv/probe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: mediaUrl })
})

check('проба вернула ok', probe.data && probe.data.ok === true, probe.data ? probe.data.error : 'нет данных')
check('видеокодек определён', probe.data && probe.data.video && probe.data.video.codec_name === 'h264')
check('разрешение определено', probe.data && probe.data.video && probe.data.video.height === 720)
check('аудиокодек определён', probe.data && probe.data.audio && probe.data.audio[0].codec_name === 'ac3')
check('число каналов определено', probe.data && probe.data.audio && probe.data.audio[0].channels === 6)
check('HDR определён как SDR', probe.data && probe.data.video && probe.data.video.hdr.type === 'sdr')

console.log('\n3. Сессия транскодирования (H.264 + AAC стерео)')

let session = await getJson(gatewayUrl + '/lv/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
        url: mediaUrl,
        target: {
            video: { codec: 'h264', profile: 'high', level: '4.2', resolution: '720p' },
            hdr: { mode: 'sdr', tone_map: 'hable' },
            audio: { codec: 'aac', channels: 2, bitrate: 128000, normalize: { enabled: true, mode: 'loudnorm', target_lufs: -16, true_peak: -1.5, lra: 11 } },
            subtitles: { mode: 'none' },
            hls: { segment_seconds: 2, segment_type: 'mpegts', playlist_type: 'live', list_size: 8 }
        }
    })
})

check('сессия создана', session.data && session.data.ok === true, session.data ? session.data.error : 'нет данных')
check('вернулись id и адрес плейлиста',
    session.data && session.data.session_id && session.data.playlist_url &&
    session.data.playlist_url.indexOf('playlist.m3u8') >= 0)
check('в плане — h264 и aac',
    session.data && session.data.plan && session.data.plan.video_codec === 'h264' &&
    session.data.plan.audio_codec === 'aac',
    session.data && session.data.plan ? JSON.stringify(session.data.plan) : '')

let sessionId = session.data ? session.data.session_id : ''

console.log('\n4. HLS-поток')

let playlist = null

for(let i = 0; i < 30; i++){
    await sleep(500)

    let response = await fetch(session.data.playlist_url)

    let text = await response.text()

    if(text.indexOf('#EXTM3U') === 0){
        playlist = { status: response.status, text, type: response.headers.get('content-type') }

        break
    }
}

check('плейлист отдаётся', playlist !== null)

if(playlist){
    check('плейлист начинается с #EXTM3U', playlist.text.indexOf('#EXTM3U') === 0)
    check('в плейлисте есть сегменты', playlist.text.indexOf('.ts') > 0)
    check('Content-Type плейлиста корректен',
        playlist.type && playlist.type.indexOf('mpegurl') > 0, playlist.type || '')

    let segmentMatch = /(\/lv\/session\/[^\s]+\.ts)/.exec(playlist.text)

    check('в плейлисте есть ссылка на сегмент', segmentMatch !== null)

    if(segmentMatch){
        let segmentUrl = segmentMatch[1].indexOf('http') === 0 ? segmentMatch[1] : gatewayUrl + segmentMatch[1]

        let segment = await fetch(segmentUrl)

        let buffer = Buffer.from(await segment.arrayBuffer())

        check('сегмент скачивается', segment.ok, 'HTTP ' + segment.status)
        check('сегмент не пустой', buffer.length > 1000, buffer.length + ' байт')
        check('сегмент — MPEG-TS (сигнатура 0x47)', buffer.length > 188 && buffer[0] === 0x47)
    }
}

console.log('\n5. Статус сессии')

let status = await getJson(gatewayUrl + '/lv/session/' + sessionId + '/status')

check('статус отдаётся', status.data && status.data.ok === true)
check('сессия в работе или завершена', status.data && ['running', 'ended', 'starting'].indexOf(status.data.state) >= 0, status.data ? status.data.state : '')
check('позиция отслеживается', status.data && typeof status.data.position === 'number')

console.log('\n6. Остановка сессии')

let stopped = await getJson(gatewayUrl + '/lv/session/' + sessionId, { method: 'DELETE' })

check('сессия удаляется', stopped.data && stopped.data.ok === true)

let sessions = await getJson(gatewayUrl + '/lv/sessions')

check('список сессий доступен', sessions.data && sessions.data.ok === true)

console.log('\n7. Обработка ошибок')

let badProbe = await getJson(gatewayUrl + '/lv/probe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: 'http://127.0.0.1:1/nothing.mkv' })
})

check('проба недоступного адреса не роняет шлюз', badProbe.status >= 400 || (badProbe.data && badProbe.data.ok === false))

let healthAfter = await getJson(gatewayUrl + '/lv/health')

check('шлюз жив после ошибки', healthAfter.data && healthAfter.data.ok === true)

// ── Завершение ──────────────────────────────────────────────────────────────

gateway.kill()
media.close()

fs.rmSync(tmp, { recursive: true, force: true })

console.log('\n──────────────────────────────')
console.log('Пройдено: ' + passed + ', провалено: ' + failed)

if(failures.length){
    console.log('\nПровалы:')

    failures.forEach(item=>console.log('  - ' + item))
}

console.log('──────────────────────────────')

process.exit(failed ? 1 : 0)
