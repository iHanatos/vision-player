package com.hanatos.visionplayer.gateway.session

import com.hanatos.visionplayer.gateway.core.Json
import com.hanatos.visionplayer.gateway.ffmpeg.Ops
import com.hanatos.visionplayer.gateway.ffmpeg.PlanInfo
import com.hanatos.visionplayer.gateway.ffmpeg.ProbeResult
import com.hanatos.visionplayer.gateway.ffmpeg.ProbeSubtitle
import com.hanatos.visionplayer.gateway.ffmpeg.Target
import org.json.JSONObject
import java.io.File
import java.util.concurrent.CopyOnWriteArrayList

/**
 * Сессия транскодирования: один источник — один процесс ffmpeg.
 *
 * Сессия живёт независимо от Activity: её держит служба шлюза.
 * Все изменяемые поля — volatile, потому что к ним обращаются потоки
 * HTTP-сервера, поток ffmpeg и поток очистки.
 */
class Session(
    val id: String,
    val url: String,
    val headers: Map<String, String>,
    val startOffset: Double,
    val target: Target,
    val tmpDir: File,
    val createdAt: Long
) {

    @Volatile
    var state: String = STATE_STARTING

    @Volatile
    var ready: Boolean = false

    @Volatile
    var position: Double = 0.0

    @Volatile
    var duration: Double? = null

    @Volatile
    var percent: Double = 0.0

    @Volatile
    var speed: String? = null

    @Volatile
    var bitrateKbps: Int? = null

    @Volatile
    var segmentsReady: Int = 0

    @Volatile
    var error: String? = null

    @Volatile
    var endedAt: Long? = null

    @Volatile
    var probe: ProbeResult = ProbeResult()

    @Volatile
    var plan: PlanInfo? = null

    /** Аргументы запуска ffmpeg (могут измениться, если скачались не субтитры). */
    @Volatile
    var ops: Ops? = null

    @Volatile
    var playlistPath: File = File(tmpDir, "index.m3u8")

    /** Дорожки субтитров источника — для endpoint /subs/:index.vtt. */
    var subtitleStreams: List<ProbeSubtitle> = emptyList()

    /** Предупреждения пробы и плана. */
    val warnings: MutableList<String> = CopyOnWriteArrayList()

    /** Последние строки stderr от ffmpeg. */
    val logTail: MutableList<String> = CopyOnWriteArrayList()

    /** Основной процесс ffmpeg. */
    @Volatile
    var child: Process? = null

    /** Отдельный процесс ffmpeg для VTT-дорожки субтитров. */
    @Volatile
    var subtitleChild: Process? = null

    /** Счётчик попыток перезапуска ffmpeg при ошибке старта. */
    @Volatile
    var startAttempts: Int = 0

    /** JSON-ответ состояния сессии (контракт docs/GATEWAY.md, раздел 4). */
    fun statusJson(): JSONObject {
        val result = JSONObject()
        result.put("ok", true)
        result.put("state", state)
        result.put("ready", ready)
        Json.put(result, "position", round2(position))
        Json.put(result, "duration", duration)
        Json.put(result, "percent", round2(percent))
        Json.put(result, "speed", speed)
        Json.put(result, "bitrate_kbps", bitrateKbps)
        result.put("segments_ready", segmentsReady)
        Json.put(result, "error", error)
        result.put("log_tail", Json.strings(logTail.toList()))
        return result
    }

    /** Краткое описание сессии для списка /lv/sessions. */
    fun summaryJson(): JSONObject {
        val result = JSONObject()
        result.put("session_id", id)
        result.put("state", state)
        result.put("url", url)
        result.put("created_at", createdAt)
        return result
    }

    companion object {
        const val STATE_STARTING = "starting"
        const val STATE_RUNNING = "running"
        const val STATE_ENDED = "ended"
        const val STATE_ERROR = "error"
        const val STATE_STOPPED = "stopped"

        private fun round2(value: Double): Double = Math.round(value * 100.0) / 100.0
    }
}
