package com.hanatos.visionplayer.gateway.ffmpeg

import android.content.Context
import com.hanatos.visionplayer.gateway.core.Prefs
import java.io.File

/**
 * Поиск бинарей ffmpeg и ffprobe на устройстве.
 *
 * Порядок поиска (первый подходящий выигрывает):
 *
 *  1. Явный путь из настроек шлюза.
 *  2. Приватная папка приложения filesDir/ffmpeg/bin.
 *  3. nativeLibraryDir — на Android 10+ из домашнего каталога приложения
 *     запускать файлы запрещено, а nativeLibraryDir — официально
 *     рекомендованное место для исполняемых файлов.
 *  4. Установленный Termux (/data/data/com.termux/files/usr/bin) — доступен
 *     только на устройствах с root-доступом.
 *  5. Каталоги из переменной окружения PATH.
 */
class FfmpegLocator(context: Context, private val prefs: Prefs) {

    /** Найденные бинари и источник, где они найдены. */
    class Binaries(
        val ffmpeg: String?,
        val ffprobe: String?,
        val source: String
    )

    private val appContext = context.applicationContext

    fun locate(): Binaries {
        // 1. Явный путь из настроек.
        val custom = prefs.ffmpegPath
        if (custom.isNotEmpty()) {
            val file = File(custom)
            if (file.isFile) {
                val probe = sibling(file, "ffprobe")
                return Binaries(file.absolutePath, probe, "custom")
            }
        }

        // 2. Приватная папка приложения.
        val appDir = File(appContext.filesDir, "ffmpeg/bin")
        val appFfmpeg = File(appDir, "ffmpeg")
        if (appFfmpeg.isFile) {
            return Binaries(
                appFfmpeg.absolutePath,
                sibling(appFfmpeg, "ffprobe"),
                "app"
            )
        }

        // 3. nativeLibraryDir — единственное место, где Android 10+ разрешает
        //    запуск файлов, положенных приложением. Бинарь из APK (jniLibs)
        //    называется libffmpeg.so, поэтому проверяем и это имя.
        val nativeDir = appContext.applicationInfo.nativeLibraryDir
        if (!nativeDir.isNullOrEmpty()) {
            val bundled = File(nativeDir, "libffmpeg.so")
            if (bundled.isFile) {
                val probe = File(nativeDir, "libffprobe.so")
                return Binaries(
                    bundled.absolutePath,
                    if (probe.isFile) probe.absolutePath else null,
                    "native"
                )
            }

            listOf(
                File(nativeDir, "vision_ffmpeg/ffmpeg"),
                File(nativeDir, "ffmpeg/ffmpeg"),
                File(nativeDir, "bin/ffmpeg")
            ).forEach { candidate ->
                if (candidate.isFile) {
                    return Binaries(
                        candidate.absolutePath,
                        sibling(candidate, "ffprobe"),
                        "native"
                    )
                }
            }
        }

        // 4. Termux (нужен root, иначе каталог закрыт правами).
        val termux = File(TERMUX_BIN, "ffmpeg")
        if (termux.isFile) {
            return Binaries(
                termux.absolutePath,
                sibling(termux, "ffprobe"),
                "termux"
            )
        }

        // 5. PATH.
        val path = System.getenv("PATH").orEmpty()
        path.split(":").filter { it.isNotBlank() }.forEach { dir ->
            val candidate = File(dir, "ffmpeg")
            if (candidate.isFile) {
                return Binaries(
                    candidate.absolutePath,
                    sibling(candidate, "ffprobe"),
                    "path"
                )
            }
        }

        return Binaries(null, null, "none")
    }

    /** Путь к соседнему бинарю (ffprobe рядом с ffmpeg). */
    private fun sibling(ffmpeg: File, name: String): String? {
        val candidate = File(ffmpeg.parentFile, name)
        return if (candidate.isFile) candidate.absolutePath else null
    }

    companion object {
        const val TERMUX_BIN = "/data/data/com.termux/files/usr/bin"

        /** Поддерживаемые архитектуры для готовых сборок FFmpeg. */
        val SUPPORTED_ABIS = listOf("arm64-v8a", "armeabi-v7a", "x86_64")
    }
}
