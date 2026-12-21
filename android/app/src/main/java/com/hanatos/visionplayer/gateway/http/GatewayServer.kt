package com.hanatos.visionplayer.gateway.http

import com.hanatos.visionplayer.gateway.GatewayRuntime
import com.hanatos.visionplayer.gateway.core.Json
import com.hanatos.visionplayer.gateway.core.Logger
import com.hanatos.visionplayer.gateway.core.Prefs
import com.hanatos.visionplayer.gateway.ffmpeg.Plan
import com.hanatos.visionplayer.gateway.ffmpeg.PlanContext
import com.hanatos.visionplayer.gateway.ffmpeg.PlanInfo
import com.hanatos.visionplayer.gateway.ffmpeg.Probe
import com.hanatos.visionplayer.gateway.ffmpeg.ProbeResult
import com.hanatos.visionplayer.gateway.session.Session
import com.hanatos.visionplayer.gateway.session.SessionManager
import fi.iki.elonen.NanoHTTPD
import fi.iki.elonen.NanoHTTPD.IHTTPSession
import fi.iki.elonen.NanoHTTPD.Method
import fi.iki.elonen.NanoHTTPD.Response
import org.json.JSONObject
import java.io.File
import java.io.FileInputStream
import java.io.InputStream

/**
 * HTTP-шлюз транскодирования на самой приставке.
 *
 * Контракт полностью совпадает с Node.js-шлюзом (docs/GATEWAY.md):
 *  - GET    /lv/health
 *  - POST   /lv/probe
 *  - POST   /lv/session
 *  - GET    /lv/session/:id/status
 *  - GET    /lv/session/:id/playlist.m3u8
 *  - GET    /lv/session/:id/segment/:name   (с поддержкой Range)
 *  - GET    /lv/session/:id/subs/:index.vtt
 *  - DELETE /lv/session/:id
 *  - GET    /lv/sessions
 *
 * Плагин на телевизоре не различает, где работает шлюз — на приставке
 * или на компьютере, поэтому здесь тот же самый протокол и CORS.
 */
class GatewayServer(
    private val prefs: Prefs,
    private val sessions: SessionManager
) : NanoHTTPD(HOST, prefs.port) {

    override fun serve(session: IHTTPSession): Response {
        // Preflight и обычные CORS-запросы: плагин живёт на другом origin
        // (страница Lampa на телевизоре), поэтому без этих заголовков
        // браузер заблокирует и POST, и чтение HLS.
        if (session.method == Method.OPTIONS) {
            return cors(newFixedLengthResponse(Response.Status.NO_CONTENT, MIME_PLAINTEXT, ""))
        }

        val token = prefs.token
        if (token.isNotEmpty() && session.headers["x-lv-token"] != token) {
            return error(Response.Status.UNAUTHORIZED, "unauthorized")
        }

        val uri = session.uri ?: "/"
        val method = session.method

        return try {
            route(session, method, uri)
        } catch (error: Exception) {
            Logger.e("необработанная ошибка HTTP: $uri", error)
            error(Response.Status.INTERNAL_ERROR, "internal error")
        }
    }

    private fun route(session: IHTTPSession, method: Method, uri: String): Response {
        if (method == Method.GET && uri == "/lv/health") {
            return json(Response.Status.OK, healthJson())
        }

        if (method == Method.POST && uri == "/lv/probe") {
            return handleProbe(session)
        }

        if (method == Method.POST && uri == "/lv/session") {
            return handleCreateSession(session)
        }

        if (method == Method.GET && uri == "/lv/sessions") {
            return json(Response.Status.OK, sessionsJson())
        }

        val statusMatch = STATUS_PATTERN.matchEntire(uri)
        if (method == Method.GET && statusMatch != null) {
            val found = sessions.get(statusMatch.groupValues[1])
                ?: return error(Response.Status.NOT_FOUND, "session not found")

            return json(Response.Status.OK, sessions.status(found))
        }

        val playlistMatch = PLAYLIST_PATTERN.matchEntire(uri)
        if (method == Method.GET && playlistMatch != null) {
            val found = sessions.get(playlistMatch.groupValues[1])
                ?: return error(Response.Status.NOT_FOUND, "session not found")

            val text = sessions.playlistText(found, baseUrl(session))
                ?: return error(Response.Status.NOT_FOUND, "playlist is not ready yet")

            return cors(
                newFixedLengthResponse(
                    Response.Status.OK,
                    "application/vnd.apple.mpegurl",
                    text
                )
            )
        }

        val segmentMatch = SEGMENT_PATTERN.matchEntire(uri)
        if (method == Method.GET && segmentMatch != null) {
            val found = sessions.get(segmentMatch.groupValues[1])
                ?: return error(Response.Status.NOT_FOUND, "session not found")

            val file = sessions.segmentFile(found, segmentMatch.groupValues[2])
                ?: return error(Response.Status.BAD_REQUEST, "invalid segment name")

            return fileResponse(session, file, segmentMime(file.name))
        }

        val subtitleMatch = SUBS_PATTERN.matchEntire(uri)
        if (method == Method.GET && subtitleMatch != null) {
            val found = sessions.get(subtitleMatch.groupValues[1])
                ?: return error(Response.Status.NOT_FOUND, "session not found")

            val file = sessions.subtitleFile(found, subtitleMatch.groupValues[2])
                ?: return error(Response.Status.NOT_FOUND, "subtitle track not found")

            return fileResponse(session, file, "text/vtt; charset=utf-8")
        }

        val deleteMatch = SESSION_PATTERN.matchEntire(uri)
        if (method == Method.DELETE && deleteMatch != null) {
            sessions.stop(deleteMatch.groupValues[1])
                ?: return error(Response.Status.NOT_FOUND, "session not found")

            return json(Response.Status.OK, JSONObject().put("ok", true))
        }

        return error(Response.Status.NOT_FOUND, "not found")
    }

    // --- Маршруты ---

    private fun healthJson(): JSONObject {
        val caps = GatewayRuntime.caps
        val ffmpeg = JSONObject()
        ffmpeg.put("available", caps.available)
        Json.put(ffmpeg, "path", GatewayRuntime.ffmpegPath)
        Json.put(ffmpeg, "version", caps.version)
        Json.put(ffmpeg, "error", caps.error)
        ffmpeg.put("encoders", Json.strings(caps.encoders))
        ffmpeg.put("filters", Json.strings(caps.filters))
        ffmpeg.put("has_libplacebo", caps.hasLibplacebo)
        ffmpeg.put("has_libass", caps.hasLibass)

        // dovi_tool в Android-приложении не поставляется: конвертация
        // Dolby Vision выполняется только серверным шлюзом.
        val dovi = JSONObject()
        dovi.put("available", false)
        dovi.put("version", JSONObject.NULL)
        dovi.put("error", "dovi_tool is not bundled with the Android gateway")

        val limits = JSONObject()
        limits.put("max_sessions", MAX_SESSIONS)
        limits.put("max_concurrency", MAX_CONCURRENCY)

        val result = JSONObject()
        result.put("ok", true)
        result.put("name", "Vision Player Gateway (Android)")
        result.put("version", VERSION)
        result.put("uptime", GatewayRuntime.uptimeSeconds())
        result.put("platform", "android")
        result.put("ffmpeg", ffmpeg)
        result.put("dovi", dovi)
        result.put("limits", limits)
        result.put("sessions", sessions.activeCount())
        result.put("mode", prefs.transcodeMode)
        return result
    }

    private fun sessionsJson(): JSONObject {
        val result = JSONObject()
        result.put("ok", true)
        result.put("sessions", Json.objects(sessions.list().map { it.summaryJson() }))
        return result
    }

    private fun handleProbe(session: IHTTPSession): Response {
        val body = try {
            readJson(session)
        } catch (error: Exception) {
            return error(Response.Status.BAD_REQUEST, "invalid json")
        }

        val url = body.optString("url", "")
        if (url.isBlank()) return error(Response.Status.BAD_REQUEST, "url is required")
        if (!isHttpUrl(url)) {
            return error(
                Response.Status.BAD_REQUEST,
                "unsupported url scheme (only http/https are supported)"
            )
        }

        val ffprobe = GatewayRuntime.ffprobePath
            ?: return error(Response.Status.SERVICE_UNAVAILABLE, "ffprobe is not available")

        val probe = Probe.probe(
            url = url,
            headers = headersFrom(body),
            ffprobePath = ffprobe,
            timeoutMs = PROBE_TIMEOUT,
            hasDovi = false
        )

        if (!probe.ok) {
            return error(BAD_GATEWAY, probe.error ?: "probe failed")
        }

        val payload = probe.toJson()
        val result = JSONObject()
        result.put("ok", true)
        result.put("format", payload.opt("format"))
        result.put("video", payload.opt("video"))
        result.put("audio", payload.opt("audio"))
        result.put("subtitle", payload.opt("subtitle"))
        result.put("warnings", payload.opt("warnings"))
        return json(Response.Status.OK, result)
    }

    private fun handleCreateSession(session: IHTTPSession): Response {
        if (prefs.transcodeMode == Prefs.MODE_DISABLED) {
            return error(Response.Status.SERVICE_UNAVAILABLE, "gateway is disabled in settings")
        }

        val body = try {
            readJson(session)
        } catch (error: Exception) {
            return error(Response.Status.BAD_REQUEST, "invalid json")
        }

        val url = body.optString("url", "")
        if (url.isBlank()) return error(Response.Status.BAD_REQUEST, "url is required")
        if (!isHttpUrl(url)) {
            return error(
                Response.Status.BAD_REQUEST,
                "unsupported url scheme (only http/https are supported)"
            )
        }

        val ffmpeg = GatewayRuntime.ffmpegPath
            ?: return error(
                Response.Status.SERVICE_UNAVAILABLE,
                "ffmpeg is not available: " + (GatewayRuntime.caps.error ?: "not installed")
            )
        val ffprobe = GatewayRuntime.ffprobePath
            ?: return error(Response.Status.SERVICE_UNAVAILABLE, "ffprobe is not available")

        if (sessions.list().size >= MAX_SESSIONS) {
            return error(
                Response.Status.SERVICE_UNAVAILABLE,
                "too many sessions (limit: $MAX_SESSIONS)"
            )
        }
        if (sessions.activeCount() >= MAX_CONCURRENCY) {
            return error(
                Response.Status.SERVICE_UNAVAILABLE,
                "too many concurrent sessions (limit: $MAX_CONCURRENCY)"
            )
        }

        val headers = headersFrom(body)
        val startOffset = body.optDouble("start_offset", 0.0).takeIf { !it.isNaN() } ?: 0.0

        val probe = Probe.probe(
            url = url,
            headers = headers,
            ffprobePath = ffprobe,
            timeoutMs = PROBE_TIMEOUT,
            hasDovi = false
        )
        if (!probe.ok) {
            return error(BAD_GATEWAY, probe.error ?: "probe failed")
        }

        var targetJson = body.optJSONObject("target") ?: JSONObject()
        targetJson = Plan.applyGatewayMode(targetJson, prefs.transcodeMode)
        targetJson = Plan.applyLoudnorm(targetJson, prefs.loudnormEnabled, prefs.loudnormLufs)

        val normalized = Plan.normalizeTarget(targetJson)

        // Сессия создаётся до плана: планировщику нужен её временный каталог
        // (туда скачиваются субтитры и пишутся сегменты HLS).
        val created = sessions.create(
            url = url,
            headers = headers,
            startOffset = startOffset,
            target = normalized.first,
            probe = probe,
            plan = null,
            ops = null
        )

        val built = try {
            Plan.buildPlan(
                PlanContext(
                    url = url,
                    headers = headers,
                    startOffset = startOffset,
                    targetJson = targetJson,
                    probe = probe,
                    caps = GatewayRuntime.caps,
                    tmpDir = created.tmpDir
                )
            )
        } catch (error: Exception) {
            sessions.stop(created.id)
            Logger.e("не удалось построить план транскодирования", error)
            return error(Response.Status.INTERNAL_ERROR, "cannot build transcode plan")
        }

        created.plan = built.plan
        created.ops = built.ops
        created.playlistPath = File(built.ops.hls.playlistPath)
        created.subtitleStreams = probe.subtitle
        created.warnings.addAll(probe.warnings)
        created.warnings.addAll(built.warnings)
        created.warnings.addAll(normalized.second)

        val base = baseUrl(session)

        val result = JSONObject()
        result.put("ok", true)
        result.put("session_id", created.id)
        result.put("playlist_url", base + "/lv/session/" + created.id + "/playlist.m3u8")
        result.put("status_url", base + "/lv/session/" + created.id + "/status")
        result.put("probe", probe.toJson())
        result.put("plan", planJson(built.plan))
        result.put("warnings", Json.strings(created.warnings.toList()))

        // Ответ отдаётся сразу, ffmpeg стартует в фоне — как в Node-шлюзе.
        GatewayRuntime.worker.execute(Runnable {
            try {
                sessions.start(created, ffmpeg)
            } catch (error: Exception) {
                created.state = Session.STATE_ERROR
                created.error = "cannot start ffmpeg: ${error.message}"
                Logger.e("не удалось запустить ffmpeg для сессии ${created.id}", error)
            }
        })

        return json(Response.Status.OK, result)
    }

    // --- Вспомогательные методы ---

    private fun planJson(plan: PlanInfo): JSONObject {
        val result = JSONObject()
        result.put("video_codec", plan.videoCodec)
        result.put("resolution", plan.resolution)
        Json.put(result, "fps", plan.fps)
        result.put("hdr_out", plan.hdrOut)
        result.put("audio_codec", plan.audioCodec)
        result.put("audio_channels", plan.audioChannels)
        result.put("normalize", plan.normalize)
        Json.put(result, "dv_conversion", plan.dvConversion)
        result.put("ffmpeg_args_preview", Json.strings(plan.ffmpegArgsPreview))
        return result
    }

    private fun headersFrom(body: JSONObject): Map<String, String> {
        val source = body.optJSONObject("headers") ?: return emptyMap()
        val result = LinkedHashMap<String, String>()
        val keys = source.keys()
        while (keys.hasNext()) {
            val key = keys.next()
            val value = source.opt(key)
            if (value != null && value != JSONObject.NULL) {
                result[key] = value.toString()
            }
        }
        return result
    }

    private fun readJson(session: IHTTPSession): JSONObject {
        val raw = readBody(session).trim()
        if (raw.isEmpty()) return JSONObject()
        val parsed = JSONObject(raw)
        if (parsed === JSONObject.NULL) throw IllegalArgumentException("invalid json")
        return parsed
    }

    private fun readBody(session: IHTTPSession): String {
        val length = session.headers["content-length"]?.toLongOrNull() ?: 0L
        if (length <= 0L) return ""

        val size = minOf(length, MAX_BODY_BYTES).toInt()
        val buffer = ByteArray(size)
        var offset = 0
        val input = session.inputStream
        while (offset < size) {
            val read = input.read(buffer, offset, size - offset)
            if (read <= 0) break
            offset += read
        }
        return String(buffer, 0, offset, Charsets.UTF_8)
    }

    /** Адрес шлюза так, как его видит клиент: из заголовка Host. */
    private fun baseUrl(session: IHTTPSession): String {
        val host = session.headers["host"]
        if (!host.isNullOrBlank()) return "http://" + host.trimEnd('/')
        return "http://127.0.0.1:" + prefs.port
    }

    private fun isHttpUrl(url: String): Boolean {
        val lower = url.lowercase()
        return lower.startsWith("http://") || lower.startsWith("https://")
    }

    private fun segmentMime(name: String): String {
        val lower = name.lowercase()
        return when {
            lower.endsWith(".ts") -> "video/mp2t"
            lower.endsWith(".m4s") || lower.endsWith(".mp4") -> "video/mp4"
            lower.endsWith(".aac") -> "audio/aac"
            else -> "application/octet-stream"
        }
    }

    private fun fileResponse(session: IHTTPSession, file: File, mime: String): Response {
        if (!file.isFile) {
            return error(Response.Status.NOT_FOUND, "file not found")
        }

        val length = file.length()
        val range = session.headers["range"]

        if (!range.isNullOrBlank() && range.startsWith("bytes=")) {
            val parsed = parseRange(range, length)
            if (parsed == null) {
                val response = newFixedLengthResponse(
                    Response.Status.RANGE_NOT_SATISFIABLE,
                    MIME_PLAINTEXT,
                    "range not satisfiable"
                )
                response.addHeader("Content-Range", "bytes */$length")
                return cors(response)
            }

            val (start, end) = parsed
            val stream = FileInputStream(file)
            stream.channel.position(start)

            val response = newFixedLengthResponse(
                Response.Status.PARTIAL_CONTENT,
                mime,
                stream,
                end - start + 1
            )
            response.addHeader("Content-Range", "bytes $start-$end/$length")
            response.addHeader("Accept-Ranges", "bytes")
            return cors(response)
        }

        val response = newFixedLengthResponse(
            Response.Status.OK,
            mime,
            FileInputStream(file),
            length
        )
        response.addHeader("Accept-Ranges", "bytes")
        return cors(response)
    }

    /** Разбор заголовка Range: поддерживаются формы `bytes=a-b` и `bytes=a-`. */
    private fun parseRange(header: String, length: Long): Pair<Long, Long>? {
        if (length <= 0L) return null

        val value = header.removePrefix("bytes=").trim()
        val parts = value.split("-", limit = 2)
        if (parts.size != 2) return null

        val start = parts[0].trim().toLongOrNull()
        val endRaw = parts[1].trim()

        if (start == null) {
            // Суффиксная форма: bytes=-N — последние N байт.
            val suffix = endRaw.toLongOrNull() ?: return null
            if (suffix <= 0L) return null
            val from = maxOf(0L, length - suffix)
            return from to (length - 1)
        }

        if (start < 0L || start >= length) return null

        val end = if (endRaw.isEmpty()) length - 1 else (endRaw.toLongOrNull() ?: return null)

        if (end < start) return null

        return start to minOf(end, length - 1)
    }

    private fun json(status: Response.IStatus, payload: JSONObject): Response {
        val response = newFixedLengthResponse(
            status,
            "application/json; charset=utf-8",
            payload.toString()
        )
        response.addHeader("Cache-Control", "no-store")
        return cors(response)
    }

    private fun error(status: Response.IStatus, message: String): Response {
        val payload = JSONObject()
        payload.put("ok", false)
        payload.put("error", message)
        return json(status, payload)
    }

    private fun cors(response: Response): Response {
        response.addHeader("Access-Control-Allow-Origin", "*")
        response.addHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS")
        response.addHeader("Access-Control-Allow-Headers", "Content-Type, X-LV-Token")
        response.addHeader("Access-Control-Expose-Headers", "Content-Length, Content-Range")
        response.addHeader("Access-Control-Max-Age", "600")
        return response
    }

    private companion object {
        const val HOST = "0.0.0.0"
        const val VERSION = "1.0.0"

        // Встроенный enum NanoHTTPD не содержит 502 — задаём статус сами.
        val BAD_GATEWAY = object : Response.IStatus {
            override fun getDescription(): String = "Bad Gateway"
            override fun getRequestStatus(): Int = 502
        }

        const val MAX_SESSIONS = 4
        const val MAX_CONCURRENCY = 2
        const val PROBE_TIMEOUT = 20000L
        const val MAX_BODY_BYTES = 1024L * 1024L

        val STATUS_PATTERN = Regex("^/lv/session/([^/]+)/status$")
        val PLAYLIST_PATTERN = Regex("^/lv/session/([^/]+)/playlist\\.m3u8$")
        val SEGMENT_PATTERN = Regex("^/lv/session/([^/]+)/segment/([^/]+)$")
        val SUBS_PATTERN = Regex("^/lv/session/([^/]+)/subs/([^/]+)\\.vtt$")
        val SESSION_PATTERN = Regex("^/lv/session/([^/]+)$")
    }
}
