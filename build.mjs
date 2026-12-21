/**
 * Сборка плагина Lampa Vision в один IIFE-файл.
 *
 * Итоговый dist/lampa-vision.js — это то, что ставится в Lampa по ссылке:
 * Настройки → Расширения → Добавить плагин.
 *
 * Важно: сборка НЕ минифицируется. В файле должна оставаться подстрока
 * «Lampa.», по которой Lampa проверяет, что загруженный скрипт — рабочий
 * плагин (src/interaction/extensions/extension.js).
 */

import { build, context } from 'esbuild'
import { readFileSync, writeFileSync, copyFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = dirname(fileURLToPath(import.meta.url))

const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))

const banner = `/*!
 * Vision Player ${pkg.version}
 * Внутренний плеер для Lampa: транскодирование, HDR/Dolby Vision, субтитры, скины.
 * Файл самодостаточный, ставится в Lampa по ссылке.
 */`

const options = {
    entryPoints: [join(root, 'src', 'index.js')],
    bundle: true,
    format: 'iife',
    target: ['es2017'],
    platform: 'browser',
    outfile: join(root, 'dist', 'vision-player.js'),
    loader: {
        '.css': 'text'
    },
    charset: 'utf8',
    legalComments: 'none',
    banner: { js: banner },
    logLevel: 'info'
}

async function run(){
    if(process.argv.includes('--watch')){
        let ctx = await context(options)

        await ctx.watch()

        console.log('Vision Player: слежу за изменениями...')

        return
    }

    await build(options)

    let out = readFileSync(options.outfile, 'utf8')

    let size = (Buffer.byteLength(out, 'utf8') / 1024).toFixed(1)

    if(!/Lampa\./.test(out)){
        console.error('ОШИБКА: в сборке нет подстроки "Lampa." — Lampa посчитает файл нерабочим плагином.')
        process.exit(1)
    }

    // Лендинг GitHub Pages кладём рядом с плагином: site/index.html -> dist/index.html
    let siteFile = join(root, 'site', 'index.html')

    if(existsSync(siteFile)){
        copyFileSync(siteFile, join(root, 'dist', 'index.html'))
    }

    console.log(`Vision Player: сборка готова — dist/vision-player.js (${size} КБ)`)
}

run().catch(e=>{
    console.error(e.message || e)
    process.exit(1)
})
