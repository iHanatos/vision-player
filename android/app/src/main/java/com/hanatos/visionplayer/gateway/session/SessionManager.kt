package com.hanatos.visionplayer.gateway.session

import com.hanatos.visionplayer.gateway.core.Json
import com.hanatos.visionplayer.gateway.core.Logger
import com.hanatos.visionplayer.gateway.ffmpeg.FfmpegArgs
import com.hanatos.visionplayer.gateway.ffmpeg.Ops
import com.hanatos.visionplayer.gateway.ffmpeg.PlanInfo
import com.hanatos.visionplayer.gateway.ffmpeg.ProbeResult
import com.hanatos.visionplayer.gateway.ffmpeg.Proc
import com.hanatos.visionplayer.gateway.ffmpeg.Target
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledExecutorService
import java.util.concurrent.ThreadFactory
import java.util.concurrent.TimeUnit

/**
 * Менеджер сессий транскодирования: создание, запуск ffmpeg, отслеживание
 * прогресса, остановка и очистка временных файлов.
 *
 * Порт server/lib/sessions.js с учётом ограничений Android:
 *  - дочерние файлы создаются в приватном каталоге приложения;
 *  - остановка процесса выполняется через Process.destroy() (SIGKILL).
 */
class SessionManager(private val tmpRoot: File) {

    private val sessions = ConcurrentHashMap<String, Session>()
    private val scheduler: ScheduledExecutorService =
        Executors.newSingleThreadScheduledExecutor(
            ThreadFactory { runnable ->
                val thread = Thread(runnable, "lv-scheduler")
                thread.isDaemon = true
                thread
            }
        )

    /** Создание сессии (без запуска ffmpeg). */
    fun create(
        url: String,
        headers: Map<String, String>,
        startOffset: Double,
        target: Target,
        probe: ProbeResult,
        plan: PlanInfo?,
        ops: Ops?
    ): Session {
        val id = newId()
        val tmpDir = File(tmpRoot, id)
        tmpDir.mkdirs()

        val session = Session(
            id = id,
            url = url,
            headers = headers,
            startOffset = startOffset,
            target = target,
            tmpDir = tmpDir,
            createdAt = System.currentTimeMillis()
        )
        session.probe = probe
        session.plan = plan
        session.ops = ops
        session.duration = probe.format.duration
        session.subtitleStreams = probe.subtitle
        session.playlistPath = ops?.hls?.let { File(it.playlistPath) } ?: File(tmpDir, "index.m3u8")

        sessions[id] = session
        return session
    }

    /**
     * Запуск ffmpeg для сессии. При немедленном падении процесса
     * выполняется несколько попыток старта.
     */
    fun start(session: Session, ffmpegPath: String) {
        val ops = session.ops ?: return
        launch(session, ops, ffmpegPath)
    }

    /** Запуск основного процесса ffmpeg. */
    private fun launch(session: Session, ops: Ops, ffmpegPath: String) {
        val startedAt = System.currentTimeMillis()
        session.startAttempts += 1

        val args = FfmpegArgs.buildArgs(ops)
        Logger.i("ffmpeg запущен для сессии ${session.id}: аргументов ${args.size}")

        val handlers = Proc.Handlers(
            onStdout = { line -> applyProgressLine(session, line) },
            onStderr = { line ->
                session.logTail.add(line)
                while (session.logTail.size > MAX_LOG_TAIL) {
                    session.logTail.removeAt(0)
                }
                Logger.d("[${session.id}] $line")
            },
            onError = { error ->
                session.state = Session.STATE_ERROR
                session.error = "ffmpeg error: $error"
            },
            onClose = { code ->
                session.child = null
                session.endedAt = System.currentTimeMillis()
                Proc.stop(session.subtitleChild)
                session.subtitleChild = null

                val failedFast = code != 0 &&
                    (System.currentTimeMillis() - startedAt) < FAST_FAIL_MS &&
                    session.state != Session.STATE_STOPPED

                if (failedFast && session.startAttempts < MAX_START_ATTEMPTS) {
                    // Не удалось запустить — пробуем ещё раз.
                    Logger.w("сессия ${session.id}: ffmpeg завершился с кодом $code, перезапуск")
                    session.error = null
                    session.state = Session.STATE_STARTING
                    scheduler.schedule(
                        Runnable { launch(session, ops, ffmpegPath) },
                        RETRY_DELAY_MS,
                        TimeUnit.MILLISECONDS
                    )
                } else {
                    if (session.state != Session.STATE_STOPPED) {
                        session.state = if (code == 0) Session.STATE_ENDED else Session.STATE_ERROR
                    }
                    if (code != 0 && session.state == Session.STATE_ERROR) {
                        val tail = session.logTail.takeLast(3).joinToString(" | ")
                        session.error = session.error ?: (
                            "ffmpeg exited with code $code" + (if (tail.isEmpty()) "" else ": $tail")
                            )
                    }
                    Logger.i("сессия ${session.id} завершена, код $code, состояние ${session.state}")
                    scheduleCleanup(session)
                }
            }
        )

        val process = Proc.start(ffmpegPath, args, handlers)
        if (process == null) {
            session.state = Session.STATE_ERROR
            session.error = "не удалось запустить ffmpeg ($ffmpegPath)"
            scheduleCleanup(session)
            return
        }

        session.child = process
        if (session.state == Session.STATE_STARTING) {
            session.state = Session.STATE_RUNNING
        }

        // Отдельный процесс для VTT-дорожки: дополнительный выход в том же
        // процессе ffmpeg обрывал бы основной HLS-поток в конце дорожки.
        startSubtitleProcess(session, ops, ffmpegPath)
    }

    /** Отдельный процесс ffmpeg, генерирующий VTT-дорожку субтитров. */
    private fun startSubtitleProcess(session: Session, ops: Ops, ffmpegPath: String) {
        val subtitle = ops.subtitle
        if (subtitle.mode != "stream") return
        val vttPath = subtitle.vttPath ?: return
        val streamIndex = subtitle.streamIndex ?: return

        val args = mutableListOf(
            "-hide_banner", "-nostdin", "-loglevel", "error", "-nostats", "-y"
        )
        if (ops.startOffset > 0) {
            args.add("-ss")
            args.add(ops.startOffset.toString())
        }
        args.addAll(FfmpegArgs.buildHeaderArgs(ops.inputUrl, ops.inputHeaders))
        args.add("-i")
        args.add(ops.inputUrl)
        args.add("-map")
        args.add("0:$streamIndex")
        args.add("-c:s")
        args.add("webvtt")
        args.add(vttPath.absolutePath)

        val handlers = Proc.Handlers(
            onStderr = { line -> Logger.d("[${session.id}:subs] $line") }
        )
        session.subtitleChild = Proc.start(ffmpegPath, args, handlers)
    }

    /** Разбор строки прогресса ffmpeg (-progress pipe:1). */
    private fun applyProgressLine(session: Session, line: String) {
        val index = line.indexOf('=')
        if (index < 0) return
        val key = line.substring(0, index).trim()
        val value = line.substring(index + 1).trim()

        when (key) {
            "out_time" -> {
                if (value != "N/A") {
                    parseTimeString(value)?.let { session.position = it }
                }
            }
            "out_time_us" -> {
                if (value != "N/A") {
                    value.toDoubleOrNull()?.let { session.position = it / 1000000.0 }
                }
            }
            "out_time_ms" -> {
                if (value != "N/A") {
                    value.toDoubleOrNull()?.let { session.position = it / 1000000.0 }
                }
            }
            "bitrate" -> {
                if (value.isNotEmpty() && value != "N/A") {
                    Regex("([\\d.]+)").find(value)?.let {
                        session.bitrateKbps = Math.round(it.groupValues[1].toDouble()).toInt()
                    }
                }
            }
            "speed" -> {
                if (value.isNotEmpty() && value != "N/A") {
                    session.speed = value
                }
            }
        }
    }

    /** Разбор времени вида 00:01:02.5. */
    private fun parseTimeString(text: String): Double? {
        val parts = text.split(":")
        if (parts.size < 2) return null
        val seconds = parts[parts.size - 1].toDoubleOrNull() ?: return null
        var total = seconds
        if (parts.size >= 2) total += (parts[parts.size - 2].toDoubleOrNull() ?: 0.0) * 60
        if (parts.size >= 3) total += (parts[parts.size - 3].toDoubleOrNull() ?: 0.0) * 3600
        return if (total.isFinite()) total else null
    }

    /** Скачивание файла субтитров для режима burn. */
    fun downloadSubtitles(url: String, dest: File, headers: Map<String, String>): Boolean {
        var connection: HttpURLConnection? = null
        return try {
            connection = URL(url).openConnection() as HttpURLConnection
            connection.connectTimeout = 15000
            connection.readTimeout = 30000
            connection.instanceFollowRedirects = true
            connection.requestMethod = "GET"
            headers.forEach { (key, value) -> connection.setRequestProperty(key, value) }
            if (connection.responseCode !in 200..299) {
                return false
            }
            connection.inputStream.use { input ->
                FileOutputStream(dest).use { output ->
                    val buffer = ByteArray(16384)
                    while (true) {
                        val read = input.read(buffer)
                        if (read < 0) break
                        output.write(buffer, 0, read)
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

    /** Удаление фильтра subtitles из цепочки, если файл скачать не удалось. */
    fun stripSubtitleFilter(session: Session) {
        val ops = session.ops ?: return
        val filter = ops.videoFilter ?: return
        val kept = filter.split(",").filter { !it.startsWith("subtitles=") }
        session.ops = ops.copy(videoFilter = if (kept.isEmpty()) null else kept.joinToString(","))
    }

    /** Состояние сессии (контракт docs/GATEWAY.md, раздел 4). */
    fun status(session: Session): JSONObject {
        val segments = countSegments(session)
        session.segmentsReady = segments
        if (segments > 0) {
            session.ready = true
        }

        var percent = 0.0
        val duration = session.duration
        if (duration != null && duration > 0 && session.position > 0) {
            percent = session.position / duration * 100.0
        }
        session.percent = percent

        // Муксер HLS отдаёт bitrate=N/A, поэтому считаем его по готовым сегментам.
        var bitrate = session.bitrateKbps
        if (bitrate == null && session.position > 0) {
            val bytes = segmentsBytes(session)
            if (bytes > 0) {
                bitrate = Math.round(bytes * 8.0 / session.position).toInt()
            }
        }

        val result = session.statusJson()
        Json.put(result, "percent", Math.round(percent * 100.0) / 100.0)
        Json.put(result, "bitrate_kbps", bitrate)
        return result
    }

    /** Список сессий. */
    fun list(): List<Session> = sessions.values.toList()

    /** Число работающих сессий. */
    fun activeCount(): Int {
        return sessions.values.count {
            it.state == Session.STATE_RUNNING || it.state == Session.STATE_STARTING
        }
    }

    /** Получить сессию по идентификатору. */
    fun get(id: String): Session? = sessions[id]

    /** Остановка сессии: убить процессы и удалить временные файлы. */
    fun stop(id: String): Session? {
        val session = sessions[id] ?: return null
        Proc.stop(session.child)
        session.child = null
        Proc.stop(session.subtitleChild)
        session.subtitleChild = null
        session.state = Session.STATE_STOPPED
        session.ready = false
        removeFiles(session)
        return session
    }

    /**
     * Пересборка плейлиста с абсолютными ссылками на сегменты.
     * Возвращает null, если плейлист ещё не создан.
     */
    fun playlistText(session: Session, baseUrl: String): String? {
        val raw = try {
            if (!session.playlistPath.isFile) return null
            session.playlistPath.readText()
        } catch (error: Exception) {
            return null
        }

        val prefix = baseUrl.trimEnd('/') + "/lv/session/" + session.id + "/segment/"
        val output = StringBuilder()

        raw.split("\r\n", "\n").forEach { line ->
            val trimmed = line.trim()
            if (trimmed.isEmpty()) {
                output.append(line).append('\n')
                return@forEach
            }
            if (trimmed.startsWith("#")) {
                val match = Regex("URI=\"([^\"]+)\"").find(trimmed)
                if (match != null) {
                    val name = File(match.groupValues[1].replace('\\', '/')).name
                    output.append(trimmed.replace(match.groupValues[1], prefix + encode(name))).append('\n')
                } else {
                    output.append(line).append('\n')
                }
                return@forEach
            }
            val name = File(trimmed.replace('\\', '/')).name
            output.append(prefix + encode(name)).append('\n')
        }

        return output.toString()
    }

    /** Экранирование имени файла для URL. */
    private fun encode(name: String): String {
        return try {
            java.net.URLEncoder.encode(name, "UTF-8").replace("+", "%20")
        } catch (error: Exception) {
            name
        }
    }

    /** Путь к файлу сегмента с защитой от выхода за пределы каталога сессии. */
    fun segmentFile(session: Session, name: String): File? {
        if (!Regex("^[A-Za-z0-9._-]+$").matches(name)) return null
        val file = File(session.tmpDir, name)
        val base = session.tmpDir.canonicalFile
        val full = file.canonicalFile
        if (!full.path.startsWith(base.path + File.separator)) return null
        return file
    }

    /**
     * Путь к VTT-дорожке: index — либо глобальный индекс потока,
     * либо его порядковый номер.
     */
    fun subtitleFile(session: Session, index: String): File? {
        val number = index.toIntOrNull() ?: return null

        var streamIndex: Int? = null
        session.subtitleStreams.firstOrNull { it.index == number }?.let { streamIndex = it.index }
        if (streamIndex == null && number >= 0 && number < session.subtitleStreams.size) {
            streamIndex = session.subtitleStreams[number].index
        }
        val resolved = streamIndex ?: return null

        val file = File(session.tmpDir, "subs_$resolved.vtt")
        return if (file.isFile) file else null
    }

    /** Число готовых сегментов. */
    private fun countSegments(session: Session): Int {
        val children = session.tmpDir.listFiles() ?: return 0
        return children.count {
            it.isFile && Regex("^seg\\d+\\.(ts|m4s)$").matches(it.name)
        }
    }

    /** Суммарный размер готовых сегментов, байт. */
    private fun segmentsBytes(session: Session): Long {
        val children = session.tmpDir.listFiles() ?: return 0
        var total = 0L
        children.forEach {
            if (it.isFile && Regex("^seg\\d+\\.(ts|m4s)$").matches(it.name)) {
                total += it.length()
            }
        }
        return total
    }

    /** Удаление временных файлов сессии. */
    fun removeFiles(session: Session) {
        try {
            deleteTree(session.tmpDir)
        } catch (error: Exception) {
            Logger.w("не удалось удалить временные файлы сессии ${session.id}: ${error.message}")
        }
    }

    /** Плановое удаление временных файлов после завершения сессии. */
    private fun scheduleCleanup(session: Session) {
        scheduler.schedule(
            Runnable { removeFiles(session) },
            CLEANUP_DELAY_MS,
            TimeUnit.MILLISECONDS
        )
    }

    /** Очистка всех сессий (остановка шлюза). */
    fun cleanupAll() {
        sessions.values.forEach { session ->
            Proc.stop(session.child)
            Proc.stop(session.subtitleChild)
            removeFiles(session)
        }
        sessions.clear()
    }

    /** Удаление из памяти давно завершённых сессий. */
    fun purgeOld() {
        val now = System.currentTimeMillis()
        sessions.values.forEach { session ->
            val ended = session.endedAt
            if (ended != null && now - ended > PURGE_DELAY_MS) {
                sessions.remove(session.id)
            }
        }
    }

    /** Периодическая очистка старых сессий. */
    fun startPurgeTask() {
        scheduler.scheduleAtFixedRate(
            Runnable {
                try {
                    purgeOld()
                } catch (error: Exception) {
                    Logger.w("purgeOld: ${error.message}")
                }
            },
            PURGE_INTERVAL_MS, PURGE_INTERVAL_MS, TimeUnit.MILLISECONDS
        )
    }

    /** Остановка фонового планировщика. */
    fun shutdown() {
        scheduler.shutdownNow()
    }

    // --- Служебное ---

    /** Идентификатор сессии: s_ + 8 hex-символов. */
    private fun newId(): String {
        val bytes = ByteArray(4)
        val random = java.security.SecureRandom()
        random.nextBytes(bytes)
        val hex = bytes.joinToString("") { "%02x".format(it.toInt() and 0xFF) }
        return "s_$hex"
    }

    private fun deleteTree(dir: File) {
        if (!dir.exists()) return
        dir.listFiles()?.forEach { child ->
            if (child.isDirectory) deleteTree(child) else child.delete()
        }
        dir.delete()
    }

    companion object {
        /** Максимум строк в log_tail. */
        const val MAX_LOG_TAIL = 20

        /** Через сколько миллисекунд после завершения удалять временные файлы. */
        const val CLEANUP_DELAY_MS = 60_000L

        /** Через сколько миллисекунд завершённая сессия удаляется из памяти. */
        const val PURGE_DELAY_MS = 30 * 60 * 1000L

        /** Период очистки списка сессий. */
        const val PURGE_INTERVAL_MS = 60_000L

        /** Попыток перезапуска ffmpeg при немедленном падении. */
        const val MAX_START_ATTEMPTS = 3

        /** Падение быстрее этого времени считается ошибкой старта. */
        const val FAST_FAIL_MS = 4000L

        /** Пауза между попытками старта. */
        const val RETRY_DELAY_MS = 1500L
    }
}
