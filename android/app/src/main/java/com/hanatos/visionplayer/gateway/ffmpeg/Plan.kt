package com.hanatos.visionplayer.gateway.ffmpeg

import org.json.JSONObject
import java.io.File

/**
 * Построение плана транскодирования по target из запроса POST /lv/session.
 *
 * Порт server/lib/plan.js: возвращает публичный объект plan (контракт
 * docs/GATEWAY.md, раздел 3) и внутренний ops — конкретные аргументы ffmpeg.
 */

// Параметры видео.
data class VideoTarget(
    val codec: String,
    val profile: String?,
    val level: String?,
    val resolution: String,
    val fpsIsSource: Boolean,
    val fpsValue: Double?,
    val bitrate: Int?,
    val crf: Int?,
    val preset: String
)

// Параметры HDR.
data class HdrTarget(
    val mode: String,
    val toneMap: String,
    val peakNits: Int,
    val passthrough: Boolean
)

// Нормализация громкости.
data class NormalizeTarget(
    val enabled: Boolean,
    val mode: String,
    val targetLufs: Double,
    val truePeak: Double,
    val lra: Double
)

// Параметры аудио.
data class AudioTarget(
    val codec: String,
    val channels: Int,
    val bitrate: Int,
    val normalize: NormalizeTarget
)

// Параметры субтитров.
data class SubtitleTarget(
    val mode: String,
    val burnIndex: Int,
    val font: String,
    val fontSize: Int,
    val url: String?
)

// Параметры HLS.
data class HlsTarget(
    val segmentSeconds: Double,
    val segmentType: String,
    val playlistType: String,
    val listSize: Int
)

// Нормализованный target.
data class Target(
    val video: VideoTarget,
    val hdr: HdrTarget,
    val audio: AudioTarget,
    val subtitles: SubtitleTarget,
    val hls: HlsTarget
)

// Публичный план (контракт docs/GATEWAY.md, раздел 3).
data class PlanInfo(
    val videoCodec: String,
    val resolution: String,
    val fps: Double?,
    val hdrOut: String,
    val audioCodec: String,
    val audioChannels: Int,
    val normalize: Boolean,
    val dvConversion: String?,
    val ffmpegArgsPreview: List<String>
)

// Данные по субтитрам для запуска.
data class SubtitleOps(
    val mode: String,
    val file: File?,
    val url: String?,
    val streamIndex: Int?,
    val vttPath: File?
)

// Данные по Dolby Vision.
data class DvOps(
    val detected: Boolean,
    val profile: Int?,
    val prepass: DvPrepass?
)

// Предобработка Dolby Vision через dovi_tool (на Android недоступна).
data class DvPrepass(
    val tool: String,
    val mode: Int,
    val discard: Boolean
)

// Параметры HLS-муксера.
data class HlsOps(
    val tmpDir: File,
    val segmentSeconds: Double,
    val segmentType: String,
    val playlistType: String,
    val listSize: Int,
    val flags: String,
    val segmentPattern: String,
    val playlistPath: String
)

// Внутренние данные для запуска ffmpeg.
data class Ops(
    val inputUrl: String,
    val inputHeaders: Map<String, String>,
    val startOffset: Double,
    val maps: List<String>,
    val videoCodecArgs: List<String>,
    val videoFilter: String?,
    val audioCodecArgs: List<String>,
    val audioFilter: String?,
    val subtitle: SubtitleOps,
    val dv: DvOps,
    val hls: HlsOps
)

// Результат построения плана.
data class PlanResult(
    val plan: PlanInfo,
    val ops: Ops,
    val warnings: List<String>,
    val target: Target
)

// Входные данные для построения плана.
class PlanContext(
    val url: String,
    val headers: Map<String, String>,
    val startOffset: Double,
    val targetJson: JSONObject,
    val probe: ProbeResult,
    val caps: FfmpegCaps,
    val tmpDir: File
)

/**
 * Построитель плана транскодирования.
 */
object Plan {

    /** Соответствие «имя разрешения → размеры кадра». */
    private val RESOLUTIONS = mapOf(
        "2160p" to intArrayOf(3840, 2160),
        "1440p" to intArrayOf(2560, 1440),
        "1080p" to intArrayOf(1920, 1080),
        "720p" to intArrayOf(1280, 720),
        "480p" to intArrayOf(854, 480)
    )

    /**
     * Алгоритмы фильтра tonemap: bt2390 есть только в libplacebo,
     * поэтому в этом списке его нет.
     */
    private val TONEMAP_FILTER_ALGOS =
        listOf("none", "linear", "gamma", "clip", "reinhard", "hable", "mobius")

    /**
     * Применяет режим транскодирования шлюза к target плагина.
     *
     *  - auto — target не меняется;
     *  - audio_only — видео копируется (важный режим для ТВ: DV/HDR телевизор
     *    уже умеет, но не умеет DTS/TrueHD);
     *  - always — полное перекодирование в H.264/SDR;
     *  - disabled — обрабатывается на уровне HTTP (ответ 503).
     */
    fun applyGatewayMode(target: JSONObject, mode: String): JSONObject {
        val result = copy(target)
        when (mode) {
            "audio_only" -> {
                result.put("video", copy(result.optJSONObject("video") ?: JSONObject()))
                result.getJSONObject("video").put("codec", "copy")
                result.put("hdr", copy(result.optJSONObject("hdr") ?: JSONObject()))
                result.getJSONObject("hdr").put("mode", "keep")
            }
            "always" -> {
                result.put("video", copy(result.optJSONObject("video") ?: JSONObject()))
                result.getJSONObject("video").put("codec", "h264")
                result.put("hdr", copy(result.optJSONObject("hdr") ?: JSONObject()))
                result.getJSONObject("hdr").put("mode", "sdr")
            }
            else -> Unit
        }
        return result
    }

    /**
     * Применяет настройки нормализации громкости шлюза.
     * Они имеют приоритет над target плагина.
     */
    fun applyLoudnorm(target: JSONObject, enabled: Boolean, targetLufs: Double): JSONObject {
        val result = copy(target)
        val audio = copy(result.optJSONObject("audio") ?: JSONObject())
        val normalize = copy(audio.optJSONObject("normalize") ?: JSONObject())

        if (enabled) {
            normalize.put("enabled", true)
            normalize.put("mode", "loudnorm")
            normalize.put("target_lufs", targetLufs)
        } else {
            normalize.put("enabled", false)
        }

        audio.put("normalize", normalize)
        result.put("audio", audio)
        return result
    }

    /** Глубокая копия JSON-объекта. */
    private fun copy(source: JSONObject): JSONObject = JSONObject(source.toString())

    /**
     * Приведение target к допустимым значениям (контракт, раздел 3).
     * Возвращает пару: нормализованный target и список предупреждений.
     */
    fun normalizeTarget(target: JSONObject?): Pair<Target, List<String>> {
        val warnings = mutableListOf<String>()
        val src = target ?: JSONObject()

        val video = src.optJSONObject("video") ?: JSONObject()
        val hdr = src.optJSONObject("hdr") ?: JSONObject()
        val audio = src.optJSONObject("audio") ?: JSONObject()
        val subs = src.optJSONObject("subtitles") ?: JSONObject()
        val hls = src.optJSONObject("hls") ?: JSONObject()
        val norm = audio.optJSONObject("normalize") ?: JSONObject()

        // Частота кадров: 'source' или число.
        var fpsIsSource = true
        var fpsValue: Double? = null
        val rawFps = video.opt("fps")
        if (rawFps != null && rawFps != JSONObject.NULL && rawFps.toString() != "") {
            val numeric = when (rawFps) {
                is Number -> rawFps.toDouble()
                is String -> rawFps.trim().toDoubleOrNull()
                else -> null
            }
            if (numeric != null) {
                fpsIsSource = false
                fpsValue = numeric
            } else if (rawFps.toString().lowercase() != "source") {
                warnings.add("video.fps: unsupported value \"$rawFps\", using \"source\"")
            }
        }

        // Каналы аудио.
        val rawChannels = audio.opt("channels")
        var channels = 2
        if (rawChannels != null && rawChannels != JSONObject.NULL) {
            val parsed = toDouble(rawChannels)
            if (parsed != null && (parsed == 1.0 || parsed == 2.0 || parsed == 6.0)) {
                channels = parsed.toInt()
            } else {
                warnings.add("audio.channels: unsupported value \"$rawChannels\", using 2")
            }
        }

        var normalizeEnabled = norm.opt("enabled") == true
        val normalizeMode = pickEnum(
            norm.opt("mode"), listOf("loudnorm", "dynaudnorm", "none"), "loudnorm", warnings, "audio.normalize.mode"
        )
        if (normalizeMode == "none") {
            normalizeEnabled = false
        }

        val result = Target(
            video = VideoTarget(
                codec = pickEnum(
                    video.opt("codec"), listOf("h264", "hevc", "copy"), "h264", warnings, "video.codec"
                ),
                profile = text(video.opt("profile")),
                level = text(video.opt("level")),
                resolution = pickEnum(
                    video.opt("resolution"),
                    listOf("source", "2160p", "1440p", "1080p", "720p", "480p"),
                    "source", warnings, "video.resolution"
                ),
                fpsIsSource = fpsIsSource,
                fpsValue = fpsValue,
                bitrate = toPositiveInt(video.opt("bitrate")),
                crf = toPositiveInt(video.opt("crf")),
                preset = text(video.opt("preset")) ?: "veryfast"
            ),
            hdr = HdrTarget(
                mode = pickEnum(
                    hdr.opt("mode"), listOf("auto", "keep", "hdr10", "sdr"), "auto", warnings, "hdr.mode"
                ),
                toneMap = pickEnum(
                    hdr.opt("tone_map"),
                    listOf("hable", "mobius", "reinhard", "clip", "bt2390"),
                    "hable", warnings, "hdr.tone_map"
                ),
                peakNits = toPositiveInt(hdr.opt("peak_nits")) ?: 1000,
                passthrough = hdr.opt("passthrough") == true
            ),
            audio = AudioTarget(
                codec = pickEnum(
                    audio.opt("codec"), listOf("aac", "ac3", "eac3", "copy"), "aac", warnings, "audio.codec"
                ),
                channels = channels,
                bitrate = toPositiveInt(audio.opt("bitrate")) ?: 192000,
                normalize = NormalizeTarget(
                    enabled = normalizeEnabled,
                    mode = normalizeMode,
                    targetLufs = toDouble(norm.opt("target_lufs")) ?: -16.0,
                    truePeak = toDouble(norm.opt("true_peak")) ?: -1.5,
                    lra = toDouble(norm.opt("lra")) ?: 11.0
                )
            ),
            subtitles = SubtitleTarget(
                mode = pickEnum(
                    subs.opt("mode"), listOf("none", "burn", "stream"), "none", warnings, "subtitles.mode"
                ),
                burnIndex = toInt(subs.opt("burn_index")) ?: -1,
                font = text(subs.opt("font")) ?: "Noto Sans",
                fontSize = toPositiveInt(subs.opt("font_size")) ?: 24,
                url = text(subs.opt("url"))
            ),
            hls = HlsTarget(
                segmentSeconds = clampNumber(hls.opt("segment_seconds"), 1.0, 30.0, 4.0),
                segmentType = pickEnum(
                    hls.opt("segment_type"), listOf("mpegts", "fmp4"), "mpegts", warnings, "hls.segment_type"
                ),
                playlistType = pickEnum(
                    hls.opt("playlist_type"), listOf("live", "vod"), "live", warnings, "hls.playlist_type"
                ),
                listSize = clampNumber(hls.opt("list_size"), 1.0, 100.0, 8.0).toInt()
            )
        )

        return Pair(result, warnings)
    }

    /**
     * Основная функция построения плана.
     */
    fun buildPlan(context: PlanContext): PlanResult {
        val caps = context.caps
        val probeResult = context.probe
        val normalized = normalizeTarget(context.targetJson)
        val t = normalized.first
        val warnings = normalized.second.toMutableList()

        val video = probeResult.video
        val srcHdr = video?.hdr?.type ?: "sdr"
        val dvInfo = video?.hdr?.dolbyVision
        val dvProfile = dvInfo?.profile
        val dvDetected = srcHdr == "dolby_vision"

        // dovi_tool на Android нет: конвертация DV недоступна.
        val hasDovi = false

        // --- Режим HDR ---
        var hdrMode = t.hdr.mode
        if (hdrMode == "auto") {
            hdrMode = if (srcHdr == "sdr") "sdr" else if (t.hdr.passthrough) "keep" else "sdr"
            warnings.add("hdr.mode=auto resolved to \"$hdrMode\" (source type: $srcHdr)")
        }

        var videoCodec = t.video.codec
        if (hdrMode == "keep" && videoCodec != "copy") {
            warnings.add("hdr.mode=keep requires a video stream copy: video codec changed to copy")
            videoCodec = "copy"
        }
        if (videoCodec == "copy" && hdrMode != "keep") {
            warnings.add("video codec copy cannot be combined with hdr.mode=$hdrMode: re-encoding is required")
            videoCodec = "h264"
        }

        var hdrOut: String
        hdrOut = when {
            hdrMode == "keep" -> srcHdr
            hdrMode == "hdr10" -> {
                if (srcHdr == "sdr") {
                    warnings.add("hdr.mode=hdr10 is ignored: the source is SDR")
                    "sdr"
                } else {
                    "hdr10"
                }
            }
            else -> "sdr"
        }
        if (videoCodec == "copy") {
            hdrOut = if (srcHdr == "dolby_vision") "dolby_vision" else srcHdr
        }

        // --- Dolby Vision: лестница возможностей ---
        var dvConversion: String? = null
        var dvPrepass: DvPrepass? = null
        if (dvDetected && hdrOut != "dolby_vision") {
            if (hasDovi) {
                if (dvProfile == 5) {
                    dvPrepass = DvPrepass("dovi_tool", 3, false)
                    dvConversion = "dovi_tool -m 3 convert"
                } else {
                    dvPrepass = DvPrepass("dovi_tool", 2, true)
                    dvConversion = "dovi_tool -m 2 convert --discard"
                }
            } else {
                warnings.add(
                    "Dolby Vision detected without dovi_tool: the base layer is used and colors may be inaccurate"
                )
            }
        }

        // --- Тонмаппинг ---
        var tonemapChain: String? = null
        val needTonemap = hdrOut == "sdr" &&
            (srcHdr == "hdr10" || srcHdr == "hlg" || srcHdr == "dolby_vision")
        if (needTonemap) {
            tonemapChain = buildTonemapChain(t.hdr.toneMap, video, caps, warnings)
            if (dvDetected && !hasDovi) {
                warnings.add(
                    "Dolby Vision was tonemapped without dovi_tool: the result may have inaccurate colors"
                )
            }
        } else if (dvDetected && hdrOut == "dolby_vision") {
            dvConversion = dvConversion ?: "copy (Dolby Vision metadata preserved)"
        }

        // --- Разрешение и масштабирование ---
        val srcW = video?.width
        val srcH = video?.height
        var resolutionLabel = "source"
        var scaleChain: String? = null
        if (t.video.resolution != "source" && RESOLUTIONS.containsKey(t.video.resolution)) {
            val box = RESOLUTIONS.getValue(t.video.resolution)
            if (srcH == null || srcH > box[1]) {
                resolutionLabel = "${box[0]}x${box[1]}"
                scaleChain = "scale=w=${box[0]}:h=${box[1]}" +
                    ":force_original_aspect_ratio=decrease:force_divisible_by=2:flags=lanczos"
            } else {
                // Апскейл не делаем — выход остаётся в исходном разрешении.
                resolutionLabel = "${srcW ?: box[0]}x${srcH ?: box[1]}"
                warnings.add(
                    "the source is smaller than ${t.video.resolution}: " +
                        "the output resolution stays $resolutionLabel"
                )
            }
        } else if (srcW != null && srcH != null) {
            resolutionLabel = "${srcW}x${srcH}"
        }

        // --- Частота кадров ---
        var fpsValue: Double? = null
        val fpsArgs = mutableListOf<String>()
        val requestedFps = t.video.fpsValue
        if (!t.video.fpsIsSource && requestedFps != null) {
            fpsValue = requestedFps
            fpsArgs.add("-r")
            fpsArgs.add(formatDouble(requestedFps))
        } else {
            fpsValue = video?.avgFrameRate?.let { parseRate(it) }
        }

        // --- Кодек видео ---
        var videoArgs = buildVideoArgs(videoCodec, t.video, hdrOut, video, caps, warnings)
        videoCodec = videoArgs.first

        if (fpsArgs.isNotEmpty()) {
            videoArgs = Pair(videoArgs.first, videoArgs.second + fpsArgs)
        }

        val videoCodecArgs = videoArgs.second.toMutableList()

        // Выравнивание ключевых кадров по длине сегмента: иначе HLS-сегменты
        // получаются длиннее hls_time (муксер режет только по ключевым кадрам).
        if (videoCodec != "copy") {
            val segmentSeconds = t.hls.segmentSeconds
            val frames = fpsValue
            if (frames != null && frames > 0) {
                val gop = maxOf(1, Math.round(frames * segmentSeconds).toInt())
                videoCodecArgs.addAll(listOf("-g", gop.toString()))
            }
            videoCodecArgs.addAll(listOf(
                "-force_key_frames",
                "expr:gte(t,n_forced*$segmentSeconds)"
            ))
        }

        if (videoCodec == "copy") {
            // Поток копируется: ни фильтров, ни конвертации HDR/DV быть не может.
            if (tonemapChain != null || scaleChain != null) {
                warnings.add("the video stream is copied: HDR conversion and rescaling are not possible")
            }
            tonemapChain = null
            scaleChain = null
            resolutionLabel = if (srcW != null && srcH != null) "${srcW}x${srcH}" else "source"
            hdrOut = if (srcHdr == "dolby_vision") "dolby_vision" else srcHdr
        }

        // --- Аудио ---
        val audioArgs = buildAudioArgs(t.audio, probeResult, caps, warnings)

        // --- Субтитры ---
        val subtitleStreams = probeResult.subtitle
        var subtitleStreamIndex: Int? = null
        if (t.subtitles.mode == "stream") {
            // Дорожка берётся из самого источника.
            if (t.subtitles.burnIndex >= 0) {
                val found = subtitleStreams.firstOrNull { it.index == t.subtitles.burnIndex }
                if (found != null) {
                    subtitleStreamIndex = found.index
                }
            }
            if (subtitleStreamIndex == null && subtitleStreams.isNotEmpty()) {
                subtitleStreamIndex = subtitleStreams.first().index
            }
            if (subtitleStreamIndex == null) {
                warnings.add("subtitles.mode=stream is ignored: the source has no subtitle streams")
            }
        }

        var subtitleFile: File? = null
        var subtitleVttPath: File? = null
        val filters = mutableListOf<String>()
        scaleChain?.let { filters.add(it) }
        tonemapChain?.let { filters.add(it) }

        if (t.subtitles.mode == "burn") {
            val subtitleUrl = t.subtitles.url
            if (subtitleUrl.isNullOrEmpty()) {
                warnings.add("subtitles.mode=burn is ignored: subtitles.url is not provided")
            } else if (videoCodec == "copy") {
                warnings.add(
                    "subtitles.mode=burn is ignored: the video stream is copied, subtitles cannot be rendered"
                )
            } else if (!caps.hasSubtitles) {
                warnings.add(
                    "subtitles.mode=burn is ignored: the subtitles filter is not available in this ffmpeg build"
                )
            } else {
                val file = File(context.tmpDir, "subs" + subtitleExtension(subtitleUrl))
                subtitleFile = file
                val style = "FontName=${t.subtitles.font},FontSize=${t.subtitles.fontSize}"
                // В ffmpeg 8 опция filename у фильтра read-only —
                // имя передаётся через алиас f=.
                val nameArg = if (caps.subtitlesFAlias) "f=" else ""
                filters.add(
                    "subtitles=$nameArg'" + escapeFilterPath(file.absolutePath) +
                        "':force_style='" + style + "'"
                )
            }
        } else if (t.subtitles.mode == "stream" && subtitleStreamIndex != null) {
            // VTT готовится отдельным процессом ffmpeg: дополнительный выход
            // в том же процессе обрывал бы основной HLS-поток в конце дорожки.
            subtitleVttPath = File(context.tmpDir, "subs_${subtitleStreamIndex}.vtt")
        }

        val videoFilter = if (filters.isEmpty()) null else filters.joinToString(",")

        // --- Потоки ---
        val maps = mutableListOf<String>()
        val videoIndex = probeResult.videoIndex
        val audioIndex = probeResult.audio.firstOrNull()?.index
        if (videoIndex != null) maps.add("0:$videoIndex")
        if (audioIndex != null) maps.add("0:$audioIndex")

        val tmpDir = context.tmpDir
        val segmentExt = if (t.hls.segmentType == "fmp4") ".m4s" else ".ts"
        val hls = HlsOps(
            tmpDir = tmpDir,
            segmentSeconds = t.hls.segmentSeconds,
            segmentType = t.hls.segmentType,
            playlistType = t.hls.playlistType,
            listSize = t.hls.listSize,
            flags = "delete_segments+independent_segments+program_date_time",
            segmentPattern = File(tmpDir, "seg%05d$segmentExt").absolutePath,
            playlistPath = File(tmpDir, "index.m3u8").absolutePath
        )

        val ops = Ops(
            inputUrl = context.url,
            inputHeaders = context.headers,
            startOffset = context.startOffset,
            maps = maps,
            videoCodecArgs = videoCodecArgs,
            videoFilter = videoFilter,
            audioCodecArgs = audioArgs.second,
            audioFilter = audioArgs.third,
            subtitle = SubtitleOps(
                mode = t.subtitles.mode,
                file = subtitleFile,
                url = t.subtitles.url,
                streamIndex = subtitleStreamIndex,
                vttPath = subtitleVttPath
            ),
            dv = DvOps(detected = dvDetected, profile = dvProfile, prepass = dvPrepass),
            hls = hls
        )

        val argsPreview = FfmpegArgs.buildArgs(ops)

        val plan = PlanInfo(
            videoCodec = videoCodec,
            resolution = resolutionLabel,
            fps = fpsValue,
            hdrOut = hdrOut,
            audioCodec = audioArgs.first,
            audioChannels = t.audio.channels,
            normalize = audioArgs.third != null,
            dvConversion = dvConversion,
            ffmpegArgsPreview = argsPreview
        )

        return PlanResult(plan = plan, ops = ops, warnings = warnings, target = t)
    }

    /**
     * Цепочка фильтров для HDR→SDR (контракт, раздел 9).
     */
    fun buildTonemapChain(
        toneMap: String,
        video: ProbeVideo?,
        caps: FfmpegCaps,
        warnings: MutableList<String>
    ): String? {
        if (caps.hasLibplacebo) {
            val key = toneMap.lowercase().replace(Regex("[^a-z0-9]"), "")
            val enumName = caps.libplaceboMaps[key] ?: toneMap
            return "libplacebo=colorspace=bt709:${caps.libplaceboOption}=$enumName"
        }

        if (!caps.hasZscale || !caps.hasTonemap) {
            warnings.add(
                "neither libplacebo nor zscale/tonemap is available: HDR to SDR conversion is not possible"
            )
            return null
        }

        var algo = toneMap.lowercase()
        if (!TONEMAP_FILTER_ALGOS.contains(algo)) {
            warnings.add("tone map \"$toneMap\" requires libplacebo: hable is used instead")
            algo = "hable"
        }

        // Явные входные параметры цвета: без них zscale не может построить
        // путь конвертации, если контейнер не содержит color_transfer.
        val chain = mutableListOf<String>()
        if (caps.hasSetparams) {
            val primaries = video?.colorPrimaries ?: "bt2020"
            val transfer = video?.colorTransfer ?: "smpte2084"
            val matrix = video?.colorSpace ?: "bt2020nc"
            val range = video?.colorRange ?: "tv"
            chain.add(
                "setparams=color_primaries=$primaries:color_trc=$transfer" +
                    ":colorspace=$matrix:range=$range"
            )
        }

        chain.add("zscale=t=linear:npl=100")
        chain.add("format=gbrpf32le")
        chain.add("zscale=p=bt709")
        chain.add("tonemap=tonemap=$algo:desat=0")
        chain.add("zscale=t=bt709:m=bt709:r=tv")
        chain.add("format=yuv420p")

        return chain.joinToString(",")
    }

    /**
     * Аргументы видеокодера.
     * Возвращает пару: имя кодера и список аргументов.
     */
    private fun buildVideoArgs(
        codec: String,
        t: VideoTarget,
        hdrOut: String,
        video: ProbeVideo?,
        caps: FfmpegCaps,
        warnings: MutableList<String>
    ): Pair<String, List<String>> {
        var use = codec
        val args = mutableListOf<String>()

        if (use == "hevc" && !caps.hasEncoder("libx265")) {
            warnings.add("libx265 is not available: libx264 is used instead")
            use = "h264"
        }
        if (use == "h264" && !caps.hasEncoder("libx264")) {
            warnings.add("libx264 is not available: the video stream is copied")
            return Pair("copy", listOf("-c:v", "copy"))
        }
        if (use == "copy") {
            return Pair("copy", listOf("-c:v", "copy"))
        }

        if (use == "hevc") {
            args.addAll(listOf("-c:v", "libx265", "-preset", t.preset, "-tag:v", "hvc1"))
            if (t.profile == "main10") {
                args.addAll(listOf("-profile:v", "main10"))
            } else if (t.profile != null && t.profile != "main") {
                warnings.add("video.profile \"${t.profile}\" is not applicable to HEVC: ignored")
            }
            if (t.crf != null) {
                args.addAll(listOf("-crf", t.crf.toString()))
            } else if (t.bitrate != null) {
                args.addAll(listOf("-b:v", t.bitrate.toString()))
            }
            if (t.level != null) {
                args.addAll(listOf("-level:v", t.level))
            }
            if (hdrOut == "hdr10") {
                args.addAll(listOf("-pix_fmt", "yuv420p10le"))
                args.addAll(
                    listOf(
                        "-color_primaries", "bt2020",
                        "-color_trc", "smpte2084",
                        "-colorspace", "bt2020nc"
                    )
                )
                val master = video?.hdr?.hdr10?.masterDisplay
                val cll = video?.hdr?.hdr10?.cll
                if (master != null && master.whiteX != null) {
                    val masterDisplay = "--master-display=G(${master.greenX},${master.greenY})" +
                        "B(${master.blueX},${master.blueY})R(${master.redX},${master.redY})" +
                        "WP(${master.whiteX},${master.whiteY})" +
                        "L(${master.maxLuminance},${master.minLuminance})"
                    val params = mutableListOf(masterDisplay)
                    if (cll != null && cll.maxCll != null) {
                        params.add("max-cll=${cll.maxCll},${cll.maxFall ?: 0.0}")
                    }
                    args.addAll(listOf("-x265-params", params.joinToString(",")))
                }
            } else {
                args.addAll(listOf("-pix_fmt", "yuv420p"))
                if (hdrOut == "sdr") {
                    args.addAll(
                        listOf(
                            "-color_primaries", "bt709",
                            "-color_trc", "bt709",
                            "-colorspace", "bt709"
                        )
                    )
                }
            }
        } else {
            args.addAll(listOf("-c:v", "libx264", "-preset", t.preset))
            if (t.profile != null) {
                args.addAll(listOf("-profile:v", t.profile))
            } else {
                args.addAll(listOf("-profile:v", "high"))
            }
            if (t.crf != null) {
                args.addAll(listOf("-crf", t.crf.toString()))
            } else if (t.bitrate != null) {
                args.addAll(listOf("-b:v", t.bitrate.toString()))
            }
            if (t.level != null) {
                args.addAll(listOf("-level:v", t.level))
            }
            args.addAll(listOf("-pix_fmt", "yuv420p"))
            if (hdrOut == "sdr") {
                args.addAll(
                    listOf(
                        "-color_primaries", "bt709",
                        "-color_trc", "bt709",
                        "-colorspace", "bt709"
                    )
                )
            }
        }

        return Pair(use, args)
    }

    /**
     * Аргументы аудиокодера.
     * Возвращает тройку: имя кодера, аргументы, фильтр нормализации.
     */
    private fun buildAudioArgs(
        t: AudioTarget,
        probeResult: ProbeResult,
        caps: FfmpegCaps,
        warnings: MutableList<String>
    ): Triple<String, List<String>, String?> {
        val args = mutableListOf<String>()
        val srcAudio = probeResult.audio.firstOrNull()
        var codec = t.codec

        if (codec == "copy" && t.normalize.enabled) {
            warnings.add("audio normalization requires re-encoding: audio codec changed to aac")
            codec = "aac"
        }
        if (codec != "copy" && !caps.hasEncoder(codec)) {
            warnings.add("audio encoder \"$codec\" is not available: aac is used instead")
            codec = "aac"
        }
        if (codec == "copy") {
            return Triple("copy", listOf("-c:a", "copy"), null)
        }

        args.addAll(listOf("-c:a", codec))
        if (codec == "aac") {
            args.addAll(listOf("-b:a", "${Math.round(t.bitrate / 1000.0)}k"))
        } else {
            args.addAll(listOf("-b:a", "640k"))
        }

        val srcChannels = srcAudio?.channels
        if (srcChannels != null && srcChannels != t.channels) {
            args.addAll(listOf("-ac", t.channels.toString()))
        }

        var filter: String? = null
        if (t.normalize.enabled) {
            if (t.normalize.mode == "loudnorm") {
                if (!caps.hasLoudnorm) {
                    warnings.add("loudnorm is not available: normalization is disabled")
                } else {
                    filter = "loudnorm=I=${t.normalize.targetLufs}:TP=${t.normalize.truePeak}:LRA=${t.normalize.lra}"
                }
            } else if (t.normalize.mode == "dynaudnorm") {
                if (!caps.hasDynaudnorm) {
                    warnings.add("dynaudnorm is not available: normalization is disabled")
                } else {
                    filter = "dynaudnorm=f=150:g=15:p=0.9"
                }
            }
        }

        return Triple(codec, args, filter)
    }

    /**
     * Экранирование пути для фильтра subtitles. Путь всегда подставляется
     * в одинарные кавычки: внутри них бэкслеш сохраняется до разбора опций,
     * поэтому экранированное двоеточие (диск Windows) не разрывает цепочку.
     */
    fun escapeFilterPath(value: String): String {
        return value.replace('\\', '/').replace("'", "").replace(":", "\\:")
    }

    /** Расширение файла субтитров по URL. */
    fun subtitleExtension(url: String?): String {
        val clean = (url ?: "").split("?", "#").firstOrNull() ?: ""
        val ext = clean.substringAfterLast('.', "")
        val lower = ext.lowercase()
        return if (lower in listOf("srt", "ass", "ssa", "vtt", "sub") && clean.contains('.')) {
            ".$lower"
        } else {
            ".srt"
        }
    }

    /** Разбор «число/число» в частоту кадров. */
    fun parseRate(text: String?): Double? {
        if (text.isNullOrEmpty()) return null
        val parts = text.split("/")
        val num = parts[0].toDoubleOrNull() ?: return null
        val den = if (parts.size > 1) parts[1].toDoubleOrNull() ?: return null else 1.0
        if (den == 0.0) return null
        val value = num / den
        if (!value.isFinite()) return null
        return Math.round(value * 1000.0) / 1000.0
    }

    // --- Вспомогательные функции приведения типов ---

    /** Значение enum из списка допустимых; иначе — значение по умолчанию. */
    private fun pickEnum(
        value: Any?,
        allowed: List<String>,
        fallback: String,
        warnings: MutableList<String>,
        field: String
    ): String {
        if (value == null || value == JSONObject.NULL || value.toString() == "") return fallback
        val text = value.toString().lowercase()
        if (allowed.contains(text)) return text
        warnings.add("$field: unsupported value \"$value\", using \"$fallback\"")
        return fallback
    }

    /** Строка или null. */
    private fun text(value: Any?): String? {
        if (value == null || value == JSONObject.NULL) return null
        val result = value.toString()
        return if (result.isEmpty()) null else result
    }

    /** Число или null. */
    private fun toDouble(value: Any?): Double? {
        return when (value) {
            null -> null
            is Number -> value.toDouble()
            is String -> value.trim().toDoubleOrNull()
            else -> null
        }
    }

    /** Целое число или null. */
    private fun toInt(value: Any?): Int? {
        val parsed = toDouble(value) ?: return null
        if (!parsed.isFinite()) return null
        return parsed.toInt()
    }

    /** Положительное целое число или null. */
    private fun toPositiveInt(value: Any?): Int? {
        val parsed = toDouble(value) ?: return null
        if (!parsed.isFinite() || parsed <= 0) return null
        return parsed.toInt()
    }

    /** Число в диапазоне; иначе — значение по умолчанию. */
    private fun clampNumber(value: Any?, min: Double, max: Double, fallback: Double): Double {
        val parsed = toDouble(value) ?: return fallback
        if (!parsed.isFinite()) return fallback
        return minOf(max, maxOf(min, parsed))
    }

    /** Форматирование числа без лишних нулей после запятой. */
    private fun formatDouble(value: Double): String {
        return if (value == Math.floor(value) && !value.isInfinite()) {
            value.toLong().toString()
        } else {
            value.toString()
        }
    }
}
