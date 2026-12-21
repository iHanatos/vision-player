package com.hanatos.visionplayer.gateway.ffmpeg

import android.content.Context
import android.os.Build
import com.hanatos.visionplayer.gateway.core.Prefs
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL

/**
 * Установка FFmpeg на устройство.
 *
 * Приложение скачивает статическую сборку под архитектуру устройства
 * (arm64-v8a / armeabi-v7a / x86_64), распаковывает её и проверяет запуск
 * командой `ffmpeg -version`.
 *
 * Куда распаковывать — неочевидный вопрос: на Android 10+ запуск файлов
 * из домашнего каталога приложения (filesDir) запрещён. Поэтому сначала
 * пробуется nativeLibraryDir (официально рекомендованное место), затем
 * filesDir. Каталог выбирается тот, в котором бинарь реально запустился.
 */
class FfmpegInstaller(context: Context, private val prefs: Prefs) {

    /** Результат установки. */
    class Result(
        val ok: Boolean,
        val ffmpegPath: String?,
        val message: String
    )

    private val appContext = context.applicationContext

    /**
     * Скачивает и устанавливает FFmpeg.
     *
     * @param onProgress сообщение о ходе установки (вызывается из рабочего потока).
     */
    fun install(onProgress: (String) -> Unit): Result {
        val abi = detectAbi()
        if (abi == null) {
            return Result(
                false, null,
                "unsupported ABI: ${Build.SUPPORTED_ABIS.joinToString(", ")}"
            )
        }

        val template = prefs.downloadUrl
        if (template.isEmpty()) {
            return Result(false, null, "download URL is not configured")
        }
        val url = template.replace("<abi>", abi)

        onProgress("Downloading $url")

        val archive = File(appContext.cacheDir, "ffmpeg-$abi.tar.gz")
        if (!download(url, archive, onProgress)) {
            archive.delete()
            return Result(false, null, "cannot download $url")
        }

        val unpacked = File(appContext.cacheDir, "ffmpeg-$abi-unpacked")
        deleteTree(unpacked)
        if (!TarGz.extract(archive, unpacked)) {
            archive.delete()
            return Result(false, null, "cannot unpack the archive (not a tar.gz?)")
        }
        archive.delete()

        val ffmpeg = TarGz.find(unpacked, "ffmpeg")
        val ffprobe = TarGz.find(unpacked, "ffprobe")
        if (ffmpeg == null) {
            deleteTree(unpacked)
            return Result(false, null, "the archive does not contain the ffmpeg binary")
        }

        // Пробуем каталоги по очереди: первый, где бинарь реально запускается.
        val candidates = mutableListOf<File>()
        val nativeDir = appContext.applicationInfo.nativeLibraryDir
        if (!nativeDir.isNullOrEmpty()) {
            candidates.add(File(nativeDir, "vision_ffmpeg"))
        }
        candidates.add(File(appContext.filesDir, "ffmpeg/bin"))

        var lastError = ""
        for (target in candidates) {
            val installed = installInto(target, ffmpeg, ffprobe, onProgress)
            if (installed != null) {
                deleteTree(unpacked)
                return Result(true, installed.absolutePath, "installed into ${installed.parentFile}")
            }
            lastError = "cannot execute binaries in ${target.absolutePath}"
        }

        deleteTree(unpacked)
        return Result(
            false, null,
            "$lastError. On Android 10+ binaries must be placed in nativeLibraryDir"
        )
    }

    /** Архитектура устройства, для которой есть готовая сборка. */
    fun detectAbi(): String? {
        // SUPPORTED_ABIS доступен с API 21 — это и есть minSdk приложения.
        Build.SUPPORTED_ABIS.forEach { abi ->
            if (FfmpegLocator.SUPPORTED_ABIS.contains(abi)) return abi
        }
        return null
    }

    /** Копирование бинарей в каталог и проверка запуска. */
    private fun installInto(
        target: File,
        ffmpeg: File,
        ffprobe: File?,
        onProgress: (String) -> Unit
    ): File? {
        return try {
            if (!target.exists() && !target.mkdirs()) return null

            val ffmpegTarget = File(target, "ffmpeg")
            ffmpeg.copyTo(ffmpegTarget, overwrite = true)
            ffmpegTarget.setExecutable(true, false)
            ffmpegTarget.setReadable(true, false)

            if (ffprobe != null) {
                val probeTarget = File(target, "ffprobe")
                ffprobe.copyTo(probeTarget, overwrite = true)
                probeTarget.setExecutable(true, false)
                probeTarget.setReadable(true, false)
            }

            onProgress("Checking the ffmpeg binary…")
            val check = Proc.exec(ffmpegTarget.absolutePath, listOf("-version"), 20000)
            if (check.spawnError != null || check.code != 0) {
                // Каталог не подходит (например, запрещён запуск из filesDir).
                ffmpegTarget.delete()
                File(target, "ffprobe").delete()
                null
            } else {
                ffmpegTarget
            }
        } catch (error: Exception) {
            null
        }
    }

    /** Скачивание файла с отчётом о прогрессе (в процентах). */
    private fun download(url: String, target: File, onProgress: (String) -> Unit): Boolean {
        var connection: HttpURLConnection? = null
        return try {
            connection = URL(url).openConnection() as HttpURLConnection
            connection.connectTimeout = 15000
            connection.readTimeout = 30000
            connection.instanceFollowRedirects = true
            connection.requestMethod = "GET"
            connection.setRequestProperty("User-Agent", "VisionPlayerGateway/1.0")

            val code = connection.responseCode
            if (code !in 200..299) {
                return false
            }

            val total = connection.contentLength
            connection.inputStream.use { input ->
                FileOutputStream(target).use { output ->
                    val buffer = ByteArray(16384)
                    var downloaded = 0L
                    var lastPercent = -1
                    while (true) {
                        val read = input.read(buffer)
                        if (read < 0) break
                        output.write(buffer, 0, read)
                        downloaded += read
                        if (total > 0) {
                            val percent = (downloaded * 100L / total).toInt()
                            if (percent != lastPercent) {
                                lastPercent = percent
                                onProgress("Downloaded $percent%")
                            }
                        }
                    }
                }
            }
            true
        } catch (error: Exception) {
            false
        } finally {
            try {
                connection?.disconnect()
            } catch (ignored: Exception) {
                // соединение уже закрыто
            }
        }
    }

    /** Удаление каталога с содержимым. */
    private fun deleteTree(dir: File) {
        try {
            if (!dir.exists()) return
            dir.listFiles()?.forEach { child ->
                if (child.isDirectory) deleteTree(child) else child.delete()
            }
            dir.delete()
        } catch (ignored: Exception) {
            // файл может быть занят — не критично
        }
    }
}
