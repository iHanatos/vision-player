package com.hanatos.visionplayer.gateway.ffmpeg

import com.hanatos.visionplayer.gateway.core.Json
import org.json.JSONArray
import org.json.JSONObject

/** Общая информация о контейнере. */
data class ProbeFormat(
    val duration: Double? = null,
    val bitRate: Double? = null,
    val formatName: String? = null,
    val size: Double? = null
)

/** Данные о Dolby Vision в потоке. */
data class DolbyVisionInfo(
    val profile: Int? = null,
    val level: Int? = null,
    val compatId: Int? = null,
    val rpuPresent: Boolean = false
)

/** Mastering display (HDR10). */
data class MasterDisplay(
    val redX: Double? = null,
    val redY: Double? = null,
    val greenX: Double? = null,
    val greenY: Double? = null,
    val blueX: Double? = null,
    val blueY: Double? = null,
    val whiteX: Double? = null,
    val whiteY: Double? = null,
    val minLuminance: Double? = null,
    val maxLuminance: Double? = null
)

/** Content light level (HDR10). */
data class ContentLightLevel(
    val maxCll: Double? = null,
    val maxFall: Double? = null
)

/** Метаданные HDR10. */
data class Hdr10Info(
    val present: Boolean = false,
    val masterDisplay: MasterDisplay? = null,
    val cll: ContentLightLevel? = null
)

/** Тип HDR: sdr | hdr10 | hlg | dolby_vision. */
data class HdrInfo(
    val type: String = "sdr",
    val dolbyVision: DolbyVisionInfo = DolbyVisionInfo(),
    val hdr10: Hdr10Info = Hdr10Info(),
    val hlg: Boolean = false
)

/** Видеопоток источника. */
data class ProbeVideo(
    val index: Int? = null,
    val codecName: String? = null,
    val profile: String? = null,
    val level: Int? = null,
    val width: Int? = null,
    val height: Int? = null,
    val pixFmt: String? = null,
    val bitsPerRawSample: Int? = null,
    val rFrameRate: String? = null,
    val avgFrameRate: String? = null,
    val bitRate: Double? = null,
    val colorRange: String? = null,
    val colorSpace: String? = null,
    val colorTransfer: String? = null,
    val colorPrimaries: String? = null,
    val hdr: HdrInfo = HdrInfo()
)

/** Аудиодорожка источника. */
data class ProbeAudio(
    val index: Int? = null,
    val codecName: String? = null,
    val profile: String? = null,
    val channels: Int? = null,
    val channelLayout: String? = null,
    val sampleRate: Int? = null,
    val bitRate: Double? = null,
    val language: String? = null,
    val title: String? = null
)

/** Дорожка субтитров источника. */
data class ProbeSubtitle(
    val index: Int? = null,
    val codecName: String? = null,
    val language: String? = null,
    val title: String? = null
)

/**
 * Результат пробы источника — приведён к формату контракта
 * docs/GATEWAY.md, раздел 2.
 */
data class ProbeResult(
    val ok: Boolean = false,
    val error: String? = null,
    val format: ProbeFormat = ProbeFormat(),
    val video: ProbeVideo? = null,
    val audio: List<ProbeAudio> = emptyList(),
    val subtitle: List<ProbeSubtitle> = emptyList(),
    val warnings: List<String> = emptyList()
) {

    /** JSON-представление результата пробы (без служебного поля ok). */
    fun toJson(): JSONObject {
        val result = JSONObject()
        result.put("format", format.toJson())
        result.put("video", video?.toJson() ?: JSONObject.NULL)
        result.put("audio", Json.objects(audio.map { it.toJson() }))
        result.put("subtitle", Json.objects(subtitle.map { it.toJson() }))
        result.put("warnings", Json.strings(warnings))
        return result
    }

    /** Глобальный индекс видеопотока (нужен для -map). */
    val videoIndex: Int? get() = video?.index
}

/** JSON для блока format. */
private fun ProbeFormat.toJson(): JSONObject {
    val result = JSONObject()
    Json.put(result, "duration", duration)
    Json.put(result, "bit_rate", bitRate)
    Json.put(result, "format_name", formatName)
    Json.put(result, "size", size)
    return result
}

/** JSON для видеопотока. */
private fun ProbeVideo.toJson(): JSONObject {
    val result = JSONObject()
    Json.put(result, "index", index)
    Json.put(result, "codec_name", codecName)
    Json.put(result, "profile", profile)
    Json.put(result, "level", level)
    Json.put(result, "width", width)
    Json.put(result, "height", height)
    Json.put(result, "pix_fmt", pixFmt)
    Json.put(result, "bits_per_raw_sample", bitsPerRawSample)
    Json.put(result, "r_frame_rate", rFrameRate)
    Json.put(result, "avg_frame_rate", avgFrameRate)
    Json.put(result, "bit_rate", bitRate)
    Json.put(result, "color_range", colorRange)
    Json.put(result, "color_space", colorSpace)
    Json.put(result, "color_transfer", colorTransfer)
    Json.put(result, "color_primaries", colorPrimaries)
    result.put("hdr", hdr.toJson())
    return result
}

/** JSON для блока hdr. */
private fun HdrInfo.toJson(): JSONObject {
    val result = JSONObject()
    result.put("type", type)

    val dvJson = JSONObject()
    Json.put(dvJson, "profile", dolbyVision.profile)
    Json.put(dvJson, "level", dolbyVision.level)
    Json.put(dvJson, "compat_id", dolbyVision.compatId)
    dvJson.put("rpu_present", dolbyVision.rpuPresent)
    result.put("dolby_vision", dvJson)

    val hdr10Json = JSONObject()
    hdr10Json.put("present", hdr10.present)
    hdr10Json.put("master_display", hdr10.masterDisplay?.toJson() ?: JSONObject.NULL)
    hdr10Json.put("cll", hdr10.cll?.toJson() ?: JSONObject.NULL)
    result.put("hdr10", hdr10Json)

    result.put("hlg", hlg)
    return result
}

/** JSON для mastering display. */
private fun MasterDisplay.toJson(): JSONObject {
    val result = JSONObject()
    Json.put(result, "red_x", redX)
    Json.put(result, "red_y", redY)
    Json.put(result, "green_x", greenX)
    Json.put(result, "green_y", greenY)
    Json.put(result, "blue_x", blueX)
    Json.put(result, "blue_y", blueY)
    Json.put(result, "white_x", whiteX)
    Json.put(result, "white_y", whiteY)
    Json.put(result, "min_luminance", minLuminance)
    Json.put(result, "max_luminance", maxLuminance)
    return result
}

/** JSON для content light level. */
private fun ContentLightLevel.toJson(): JSONObject {
    val result = JSONObject()
    Json.put(result, "max_cll", maxCll)
    Json.put(result, "max_fall", maxFall)
    return result
}

/** JSON для аудиодорожки. */
private fun ProbeAudio.toJson(): JSONObject {
    val result = JSONObject()
    Json.put(result, "index", index)
    Json.put(result, "codec_name", codecName)
    Json.put(result, "profile", profile)
    Json.put(result, "channels", channels)
    Json.put(result, "channel_layout", channelLayout)
    Json.put(result, "sample_rate", sampleRate)
    Json.put(result, "bit_rate", bitRate)
    Json.put(result, "language", language)
    Json.put(result, "title", title)
    return result
}

/** JSON для дорожки субтитров. */
private fun ProbeSubtitle.toJson(): JSONObject {
    val result = JSONObject()
    Json.put(result, "index", index)
    Json.put(result, "codec_name", codecName)
    Json.put(result, "language", language)
    Json.put(result, "title", title)
    return result
}

/**
 * Проба источника через ffprobe и нормализация результата
 * в формат контракта docs/GATEWAY.md (раздел 2).
 */
object Probe {

    /** Проба источника. */
    fun probe(
        url: String,
        headers: Map<String, String>,
        ffprobePath: String,
        timeoutMs: Long,
        hasDovi: Boolean
    ): ProbeResult {
        if (url.isBlank()) {
            return ProbeResult(ok = false, error = "url is required")
        }
        if (!url.startsWith("http://") && !url.startsWith("https://")) {
            return ProbeResult(
                ok = false,
                error = "unsupported url scheme (only http/https are supported)"
            )
        }

        val args = mutableListOf(
            "-v", "error",
            "-print_format", "json",
            "-show_format",
            "-show_streams"
        )
        args.addAll(FfmpegArgs.buildHeaderArgs(url, headers))
        args.add(url)

        val result = Proc.exec(ffprobePath, args, timeoutMs)

        if (result.spawnError != null) {
            return ProbeResult(
                ok = false,
                error = "ffprobe is not available: ${result.spawnError}"
            )
        }
        if (result.timedOut) {
            return ProbeResult(ok = false, error = "probe timeout after $timeoutMs ms")
        }
        if (result.code != 0) {
            val tail = result.stderr.trim().split("\r\n", "\n")
                .filter { it.isNotBlank() }
                .takeLast(3)
                .joinToString("; ")
            return ProbeResult(
                ok = false,
                error = "probe failed: ${tail.ifEmpty { "ffprobe exited with code ${result.code}" }}"
            )
        }

        val parsed = try {
            JSONObject(result.stdout)
        } catch (error: Exception) {
            return ProbeResult(ok = false, error = "probe failed: cannot parse ffprobe output")
        }

        val normalized = normalize(parsed, hasDovi)
        return normalized.copy(ok = true)
    }

    /** Нормализация сырого ответа ffprobe в формат контракта. */
    fun normalize(raw: JSONObject, hasDovi: Boolean): ProbeResult {
        val warnings = mutableListOf<String>()
        val streams = raw.optJSONArray("streams") ?: JSONArray()
        val formatJson = raw.optJSONObject("format") ?: JSONObject()

        val format = ProbeFormat(
            duration = number(formatJson.opt("duration")),
            bitRate = number(formatJson.opt("bit_rate")),
            formatName = formatJson.optString("format_name").ifEmpty { null },
            size = number(formatJson.opt("size"))
        )

        val streamList = mutableListOf<JSONObject>()
        for (index in 0 until streams.length()) {
            streamList.add(streams.optJSONObject(index) ?: JSONObject())
        }

        val videoStream = pickVideoStream(streamList)
        val audioStreams = streamList.filter { it.optString("codec_type") == "audio" }
        val subtitleStreams = streamList.filter { it.optString("codec_type") == "subtitle" }

        var video: ProbeVideo? = null
        if (videoStream != null) {
            val dv = detectDolbyVision(videoStream)
            val hdr10Meta = detectHdr10Metadata(videoStream)
            val hdrType = detectHdrType(videoStream, dv)

            video = ProbeVideo(
                index = integer(videoStream.opt("index")),
                codecName = videoStream.optString("codec_name").ifEmpty { null },
                profile = videoStream.optString("profile").ifEmpty { null },
                level = integer(videoStream.opt("level")),
                width = integer(videoStream.opt("width")),
                height = integer(videoStream.opt("height")),
                pixFmt = videoStream.optString("pix_fmt").ifEmpty { null },
                bitsPerRawSample = integer(videoStream.opt("bits_per_raw_sample")),
                rFrameRate = videoStream.optString("r_frame_rate").ifEmpty { null },
                avgFrameRate = videoStream.optString("avg_frame_rate").ifEmpty { null },
                bitRate = number(videoStream.opt("bit_rate")),
                colorRange = videoStream.optString("color_range").ifEmpty { null },
                colorSpace = videoStream.optString("color_space").ifEmpty { null },
                colorTransfer = videoStream.optString("color_transfer").ifEmpty { null },
                colorPrimaries = videoStream.optString("color_primaries").ifEmpty { null },
                hdr = HdrInfo(
                    type = hdrType,
                    dolbyVision = DolbyVisionInfo(
                        profile = if (dv.detected) dv.profile else null,
                        level = if (dv.detected) dv.level else null,
                        compatId = if (dv.detected) dv.compatId else null,
                        rpuPresent = dv.detected && dv.rpuPresent
                    ),
                    hdr10 = Hdr10Info(
                        present = hdrType == "hdr10",
                        masterDisplay = hdr10Meta.masterDisplay,
                        cll = hdr10Meta.cll
                    ),
                    hlg = hdrType == "hlg"
                )
            )

            if (dv.detected) {
                if (!hasDovi) {
                    warnings.add(
                        "Dolby Vision profile ${dv.profile ?: "unknown"} detected without dovi_tool: " +
                            "conversion to HDR10 unavailable"
                    )
                } else if (dv.profile != null && dv.profile !in listOf(5, 7, 8)) {
                    warnings.add(
                        "Dolby Vision profile ${dv.profile} is not one of the supported profiles (5, 7, 8)"
                    )
                }
                if (dv.profile == null) {
                    warnings.add("Dolby Vision detected but profile could not be determined")
                }
            }
        } else {
            warnings.add("no video stream found")
        }

        val audio = audioStreams.map { stream ->
            val tags = stream.optJSONObject("tags") ?: JSONObject()
            ProbeAudio(
                index = integer(stream.opt("index")),
                codecName = stream.optString("codec_name").ifEmpty { null },
                profile = stream.optString("profile").ifEmpty { null },
                channels = integer(stream.opt("channels")),
                channelLayout = stream.optString("channel_layout").ifEmpty { null },
                sampleRate = integer(stream.opt("sample_rate")),
                bitRate = number(stream.opt("bit_rate")),
                language = tags.optString("language").ifEmpty { null },
                title = tags.optString("title").ifEmpty { null }
            )
        }

        val subtitles = subtitleStreams.map { stream ->
            val tags = stream.optJSONObject("tags") ?: JSONObject()
            ProbeSubtitle(
                index = integer(stream.opt("index")),
                codecName = stream.optString("codec_name").ifEmpty { null },
                language = tags.optString("language").ifEmpty { null },
                title = tags.optString("title").ifEmpty { null }
            )
        }

        if (audio.isEmpty()) {
            warnings.add("no audio streams found")
        }

        return ProbeResult(
            format = format,
            video = video,
            audio = audio,
            subtitle = subtitles,
            warnings = warnings
        )
    }

    /** Результат поиска Dolby Vision в потоке. */
    class DolbyVision(
        val detected: Boolean,
        val profile: Int?,
        val level: Int?,
        val compatId: Int?,
        val rpuPresent: Boolean
    )

    /** Результат поиска метаданных HDR10. */
    class Hdr10Metadata(
        val masterDisplay: MasterDisplay?,
        val cll: ContentLightLevel?
    )

    /**
     * Поиск Dolby Vision: и в side_data_list, и в плоских полях
     * новых версий ffprobe.
     */
    fun detectDolbyVision(stream: JSONObject?): DolbyVision {
        if (stream == null) {
            return DolbyVision(false, null, null, null, false)
        }

        var detected = false
        var profile: Int? = null
        var level: Int? = null
        var compatId: Int? = null
        var rpuPresent = false
        var sawSideData = false

        val sideData = stream.optJSONArray("side_data_list")
        if (sideData != null) {
            for (index in 0 until sideData.length()) {
                val item = sideData.optJSONObject(index) ?: continue
                val type = item.optString("side_data_type")
                if (type.contains("dovi", ignoreCase = true)) {
                    sawSideData = true
                    profile = integer(item.opt("dv_profile")) ?: profile
                    level = integer(item.opt("dv_level")) ?: level
                    compatId = integer(item.opt("dv_compat_id"))
                        ?: integer(item.opt("dv_bl_signal_compat_id"))
                        ?: compatId
                    if (item.has("rpu_present")) {
                        rpuPresent = (number(item.opt("rpu_present")) ?: 0.0) != 0.0
                    }
                }
            }
        }

        // Плоские поля (ffmpeg 7/8).
        if (stream.has("dv_profile")) {
            profile = integer(stream.opt("dv_profile"))
        }
        if (stream.has("dv_level")) {
            level = integer(stream.opt("dv_level"))
        }
        if (stream.has("dv_compat_id")) {
            compatId = integer(stream.opt("dv_compat_id"))
        }
        if (stream.has("rpu_present")) {
            rpuPresent = (number(stream.opt("rpu_present")) ?: 0.0) != 0.0
        }

        val tag = stream.optString("codec_tag_string").lowercase()
        val codecName = stream.optString("codec_name").lowercase()

        if (codecName == "dovi") {
            detected = true
        }
        if (tag == "dvhe" || tag == "dvh1") {
            detected = true
        }
        // hvc1 — обычный HEVC; признаком DV он считается только вместе
        // с DV-метаданными.
        if (sawSideData) {
            detected = true
        }
        if (profile != null) {
            detected = true
        }

        return DolbyVision(detected, profile, level, compatId, rpuPresent)
    }

    /** Метаданные HDR10: mastering display и content light level. */
    fun detectHdr10Metadata(stream: JSONObject?): Hdr10Metadata {
        if (stream == null) return Hdr10Metadata(null, null)

        var master: MasterDisplay? = null
        var cll: ContentLightLevel? = null

        val sideData = stream.optJSONArray("side_data_list")
        if (sideData != null) {
            for (index in 0 until sideData.length()) {
                val item = sideData.optJSONObject(index) ?: continue
                val type = item.optString("side_data_type")
                if (type.contains("mastering display", ignoreCase = true)) {
                    master = MasterDisplay(
                        redX = number(item.opt("red_x")),
                        redY = number(item.opt("red_y")),
                        greenX = number(item.opt("green_x")),
                        greenY = number(item.opt("green_y")),
                        blueX = number(item.opt("blue_x")),
                        blueY = number(item.opt("blue_y")),
                        whiteX = number(item.opt("white_x")),
                        whiteY = number(item.opt("white_y")),
                        minLuminance = number(item.opt("min_luminance")),
                        maxLuminance = number(item.opt("max_luminance"))
                    )
                } else if (type.contains("content light", ignoreCase = true)) {
                    cll = ContentLightLevel(
                        maxCll = number(item.opt("max_cll")) ?: number(item.opt("MaxCLL")),
                        maxFall = number(item.opt("max_fall")) ?: number(item.opt("MaxFALL"))
                    )
                }
            }
        }

        return Hdr10Metadata(master, cll)
    }

    /** Определение типа HDR: dolby_vision | hdr10 | hlg | sdr. */
    fun detectHdrType(stream: JSONObject, dv: DolbyVision): String {
        if (dv.detected) return "dolby_vision"

        val transfer = stream.optString("color_transfer").lowercase()
        val primaries = stream.optString("color_primaries").lowercase()

        if (transfer == "smpte2084" && (primaries == "bt2020" || primaries.isEmpty())) {
            return "hdr10"
        }
        if (transfer == "arib-std-b67") return "hlg"
        return "sdr"
    }

    /**
     * Основной видеопоток — первый с наибольшим числом кадров/разрешением.
     * Картинки (attached pic) пропускаются, если есть обычный видеопоток.
     */
    private fun pickVideoStream(streams: List<JSONObject>): JSONObject? {
        val hasPlainVideo = streams.any {
            it.optString("codec_type") == "video" && !isAttachedPicture(it)
        }

        var best: JSONObject? = null
        var bestScore = -1L

        streams.forEach { stream ->
            if (stream.optString("codec_type") != "video") return@forEach
            if (hasPlainVideo && isAttachedPicture(stream)) return@forEach
            val width = (integer(stream.opt("width")) ?: 0).toLong()
            val height = (integer(stream.opt("height")) ?: 0).toLong()
            val score = width * height
            if (score > bestScore) {
                bestScore = score
                best = stream
            }
        }

        return best
    }

    private fun isAttachedPicture(stream: JSONObject): Boolean {
        val disposition = stream.optJSONObject("disposition") ?: return false
        return (number(disposition.opt("attached_pic")) ?: 0.0) == 1.0
    }

    /** Приведение значения к числу (строки тоже считаются числами). */
    private fun number(value: Any?): Double? {
        return when (value) {
            null -> null
            is Number -> value.toDouble()
            is String -> value.trim().toDoubleOrNull()
            else -> null
        }
    }

    /** Приведение значения к целому числу. */
    private fun integer(value: Any?): Int? {
        val parsed = number(value) ?: return null
        if (parsed.isNaN() || parsed.isInfinite()) return null
        return parsed.toInt()
    }
}
