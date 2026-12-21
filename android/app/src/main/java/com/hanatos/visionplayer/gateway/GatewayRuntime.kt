package com.hanatos.visionplayer.gateway

import android.content.Context
import com.hanatos.visionplayer.gateway.core.Json
import com.hanatos.visionplayer.gateway.core.Logger
import com.hanatos.visionplayer.gateway.core.Prefs
import com.hanatos.visionplayer.gateway.ffmpeg.FfmpegCaps
import com.hanatos.visionplayer.gateway.ffmpeg.FfmpegLocator
import com.hanatos.visionplayer.gateway.http.GatewayServer
import com.hanatos.visionplayer.gateway.session.SessionManager
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors
import java.util.concurrent.ThreadFactory

/**
 * Состояние шлюза в процессе приложения.
 *
 * Служба (GatewayService) владеет HTTP-сервером и сессиями, экран (MainActivity)
 * читает состояние отсюда. Сессии живут независимо от Activity.
 */
object GatewayRuntime {

    const val STATE_STOPPED = "stopped"
    const val STATE_STARTING = "starting"
    const val STATE_RUNNING = "running"
    const val STATE_ERROR = "error"

    private var appContext: Context? = null

    /** Менеджер сессий транскодирования. */
    val sessions: SessionManager by lazy {
        val context = appContext
            ?: throw IllegalStateException("GatewayRuntime.init() has not been called")
        SessionManager(File(context.cacheDir, "lampa-vision"))
    }

    /** Поток, на котором запускаются асинхронные операции (старт сессии). */
    val worker = Executors.newSingleThreadExecutor(
        ThreadFactory { runnable ->
            val thread = Thread(runnable, "lv-worker")
            thread.isDaemon = true
            thread
        }
    )

    @Volatile
    var state: String = STATE_STOPPED
        private set

    @Volatile
    var lastError: String? = null
        private set

    @Volatile
    var startedAt: Long = 0L
        private set

    /** Возможности ffmpeg (заполняются при старте и по кнопке «Обновить»). */
    @Volatile
    var caps: FfmpegCaps = FfmpegCaps()
        private set

    @Volatile
    var ffmpegPath: String? = null
        private set

    @Volatile
    var ffprobePath: String? = null
        private set

    @Volatile
    var server: GatewayServer? = null
        private set

    /** Инициализация при старте процесса приложения. */
    fun init(context: Context) {
        appContext = context.applicationContext
    }

    fun isRunning(): Boolean = state == STATE_RUNNING

    fun uptimeSeconds(): Long {
        if (startedAt <= 0L) return 0L
        return (System.currentTimeMillis() - startedAt) / 1000L
    }

    /**
     * Запуск шлюза: поиск бинарей, подъём HTTP-сервера и определение
     * возможностей ffmpeg.
     *
     * @return true, если сервер поднялся и отвечает.
     */
    fun start(context: Context): Boolean {
        if (server != null) return true

        val prefs = Prefs.get(context)
        Logger.debugEnabled = prefs.debug
        state = STATE_STARTING
        lastError = null

        // Бинари ищем всегда: сервер должен подняться даже без ffmpeg,
        // чтобы /lv/health честно сообщал о проблеме.
        val binaries = FfmpegLocator(context, prefs).locate()
        ffmpegPath = binaries.ffmpeg
        ffprobePath = binaries.ffprobe

        val newServer = try {
            GatewayServer(prefs, sessions)
        } catch (error: Exception) {
            state = STATE_ERROR
            lastError = "не удалось создать HTTP-сервер: ${error.message}"
            Logger.e(lastError!!, error)
            return false
        }

        try {
            // Адрес прослушивания задаётся в конструкторе GatewayServer:
            // шлюз должен быть доступен и с самой приставки, и с телевизора в LAN.
            newServer.start(SOCKET_TIMEOUT, true)
        } catch (error: Exception) {
            state = STATE_ERROR
            lastError = "не удалось запустить HTTP-сервер на порту ${prefs.port}: ${error.message}"
            Logger.e(lastError!!, error)
            return false
        }
        server = newServer

        if (!selfCheck(prefs.port)) {
            state = STATE_ERROR
            lastError = "HTTP-сервер не отвечает на порту ${prefs.port}"
            Logger.e(lastError!!)
            stopServer()
            return false
        }

        state = STATE_RUNNING
        startedAt = System.currentTimeMillis()
        sessions.startPurgeTask()
        Logger.i("шлюз слушает http://0.0.0.0:${prefs.port}")

        // Возможности ffmpeg определяем в фоне, чтобы не задерживать старт.
        worker.execute(Runnable { refreshCapabilities() })
        return true
    }

    /** Остановка шлюза и всех сессий. */
    fun stop() {
        stopServer()

        // stop() может прийти из уведомления до первого старта —
        // тогда менеджер сессий ещё не создан и трогать его не нужно.
        if (appContext != null) {
            try {
                sessions.cleanupAll()
            } catch (error: Exception) {
                Logger.w("ошибка очистки сессий: ${error.message}")
            }
        }

        state = STATE_STOPPED
        startedAt = 0L
        lastError = null
        Logger.i("шлюз остановлен")
    }

    private fun stopServer() {
        val current = server
        server = null
        try {
            current?.stop()
        } catch (error: Exception) {
            Logger.w("ошибка остановки HTTP-сервера: ${error.message}")
        }
    }

    /**
     * Повторный поиск бинарей (после установки FFmpeg или смены пути
     * в настройках) и обновление их возможностей.
     */
    fun reloadBinaries(context: Context) {
        val prefs = Prefs.get(context)
        val binaries = FfmpegLocator(context, prefs).locate()

        ffmpegPath = binaries.ffmpeg
        ffprobePath = binaries.ffprobe

        Logger.i("ffmpeg: ${binaries.ffmpeg ?: "не найден"} (${binaries.source})")

        refreshCapabilities()
    }

    /** Повторное определение возможностей ffmpeg. */
    fun refreshCapabilities() {
        val bin = ffmpegPath
        if (bin == null) {
            caps = FfmpegCaps().also { it.error = "ffmpeg не найден" }
            return
        }
        val detected = FfmpegCaps.detect(bin)
        caps = detected
        if (detected.available) {
            Logger.i(
                "ffmpeg ${detected.version} | кодеры: ${detected.encoders.joinToString(", ")}" +
                    " | фильтры: ${detected.filters.joinToString(", ")}"
            )
        } else {
            Logger.w("ffmpeg недоступен: ${detected.error}")
        }
    }

    /** Проверка, что HTTP-сервер действительно слушает порт. */
    private fun selfCheck(port: Int): Boolean {
        var connection: HttpURLConnection? = null
        return try {
            connection = URL("http://127.0.0.1:$port/lv/health").openConnection() as HttpURLConnection
            connection.connectTimeout = 3000
            connection.readTimeout = 3000
            connection.requestMethod = "GET"
            val code = connection.responseCode
            code in 200..299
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

    /** Сводка состояния для экрана приложения и /lv/status. */
    fun summaryJson(prefs: Prefs): JSONObject {
        val result = JSONObject()
        result.put("ok", true)
        result.put("running", isRunning())
        result.put("state", state)
        Json.put(result, "error", lastError)
        result.put("port", prefs.port)
        result.put("token_enabled", prefs.token.isNotEmpty())
        result.put("mode", prefs.transcodeMode)
        result.put("loudnorm_enabled", prefs.loudnormEnabled)
        result.put("loudnorm_lufs", prefs.loudnormLufs)
        result.put("sessions", sessions.activeCount())
        result.put("uptime", uptimeSeconds())
        return result
    }

    private const val SOCKET_TIMEOUT = 15000
}
