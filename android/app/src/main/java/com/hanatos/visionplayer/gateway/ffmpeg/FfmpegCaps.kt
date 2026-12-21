package com.hanatos.visionplayer.gateway.ffmpeg

/**
 * Возможности установленного ffmpeg: версия, кодеры, фильтры.
 *
 * Определяются один раз при старте шлюза и используются планировщиком
 * транскодирования (Plan) как единственный источник истины.
 */
class FfmpegCaps {

    @Volatile
    var available: Boolean = false

    @Volatile
    var path: String? = null

    @Volatile
    var version: String? = null

    @Volatile
    var error: String? = null

    @Volatile
    var encoders: List<String> = emptyList()

    @Volatile
    var filters: List<String> = emptyList()

    @Volatile
    var hasLibplacebo: Boolean = false

    @Volatile
    var hasLibass: Boolean = false

    @Volatile
    var hasZscale: Boolean = false

    @Volatile
    var hasTonemap: Boolean = false

    @Volatile
    var hasSubtitles: Boolean = false

    @Volatile
    var hasLoudnorm: Boolean = false

    @Volatile
    var hasDynaudnorm: Boolean = false

    @Volatile
    var hasSetparams: Boolean = false

    @Volatile
    var hasDoviRpu: Boolean = false

    /**
     * В ffmpeg 8 опция filename у фильтра subtitles стала read-only,
     * и имя файла нужно передавать через алиас f=.
     */
    @Volatile
    var subtitlesFAlias: Boolean = false

    /**
     * Имя опции тонмаппинга в libplacebo различается между версиями ffmpeg:
     * до 7.x — tone_mapping, начиная с 8.x — tonemapping.
     */
    @Volatile
    var libplaceboOption: String = "tonemapping"

    /** Соответствие «имя алгоритма → значение enum» для libplacebo. */
    @Volatile
    var libplaceboMaps: Map<String, String> = emptyMap()

    fun hasEncoder(name: String): Boolean = encoders.contains(name)

    fun hasFilter(name: String): Boolean = filters.contains(name)

    companion object {

        /** Кодеры, которые реально использует шлюз. */
        private val INTERESTING_ENCODERS = listOf("libx264", "libx265", "aac", "ac3", "eac3")

        /** Фильтры, которые реально использует шлюз. */
        private val INTERESTING_FILTERS = listOf(
            "zscale", "tonemap", "libplacebo", "subtitles", "scale",
            "format", "loudnorm", "dynaudnorm", "setparams"
        )

        /**
         * Определяет возможности бинаря ffmpeg.
         * Возвращает готовый объект; при ошибке в нём выставлены
         * available = false и текст ошибки.
         */
        fun detect(bin: String): FfmpegCaps {
            val caps = FfmpegCaps()
            caps.path = bin

            val version = Proc.exec(bin, listOf("-version"), 15000)
            if (version.spawnError != null) {
                caps.error = "ffmpeg не найден ($bin): ${version.spawnError}"
                return caps
            }
            if (version.code != 0) {
                caps.error = "ffmpeg -version завершился с кодом ${version.code}"
                return caps
            }

            caps.available = true
            caps.version = parseVersion(version.stdout)

            val filters = Proc.exec(bin, listOf("-hide_banner", "-filters"), 15000)
            val allFilters = parseFilters(filters.stdout)
            caps.filters = INTERESTING_FILTERS.filter { allFilters.contains(it) }
            caps.hasLibplacebo = allFilters.contains("libplacebo")
            caps.hasZscale = allFilters.contains("zscale")
            caps.hasTonemap = allFilters.contains("tonemap")
            caps.hasSubtitles = allFilters.contains("subtitles")
            caps.hasLibass = caps.hasSubtitles
            caps.hasLoudnorm = allFilters.contains("loudnorm")
            caps.hasDynaudnorm = allFilters.contains("dynaudnorm")
            caps.hasSetparams = allFilters.contains("setparams")

            val encoders = Proc.exec(bin, listOf("-hide_banner", "-encoders"), 15000)
            val allEncoders = parseEncoders(encoders.stdout)
            caps.encoders = INTERESTING_ENCODERS.filter { allEncoders.contains(it) }

            val bsfs = Proc.exec(bin, listOf("-hide_banner", "-bsfs"), 15000)
            caps.hasDoviRpu = Regex("\\bdovi_rpu\\b").containsMatchIn(bsfs.stdout)

            val libplacebo = Proc.exec(bin, listOf("-hide_banner", "-h", "filter=libplacebo"), 15000)
            val parsed = parseLibplaceboOptions(libplacebo.stdout)
            caps.libplaceboOption = parsed.first ?: defaultLibplaceboOption(caps.version)
            caps.libplaceboMaps = parsed.second

            if (caps.hasSubtitles) {
                val subtitles = Proc.exec(bin, listOf("-hide_banner", "-h", "filter=subtitles"), 15000)
                caps.subtitlesFAlias = Regex("^\\s+f\\s+<string>", RegexOption.MULTILINE)
                    .containsMatchIn(subtitles.stdout)
            }

            return caps
        }

        /** Версия ffmpeg из вывода `ffmpeg -version`. */
        fun parseVersion(text: String): String? {
            val match = Regex("version\\s+n?(\\d+(?:\\.\\d+)*)", RegexOption.IGNORE_CASE)
                .find(text)
            return match?.groupValues?.getOrNull(1)
        }

        /**
         * Строки вида " ... zscale  V->V  Adjust brightness..." —
         * имя фильтра стоит перед стрелкой.
         */
        fun parseFilters(text: String): List<String> {
            val names = mutableListOf<String>()
            text.split("\r\n", "\n").forEach { raw ->
                val parts = raw.trim().split(Regex("\\s+"))
                for (index in 0 until parts.size - 1) {
                    val name = parts[index]
                    val arrow = parts[index + 1]
                    if (Regex("^[A-Za-z0-9_]+$").matches(name) &&
                        Regex("^[A-Za-z|]+->[A-Za-z|]+$").matches(arrow)
                    ) {
                        if (!names.contains(name)) names.add(name)
                        break
                    }
                }
            }
            return names
        }

        /** Строки вида " V....D libx264  libx264 H.264 / AVC ...". */
        fun parseEncoders(text: String): List<String> {
            val names = mutableListOf<String>()
            text.split("\r\n", "\n").forEach { raw ->
                val match = Regex("^\\s*([A-Z.]{6})\\s+(\\S+)").find(raw) ?: return@forEach
                val name = match.groupValues[2]
                if (!names.contains(name)) names.add(name)
            }
            return names
        }

        /**
         * Разбор `ffmpeg -h filter=libplacebo`: имя опции тонмаппинга
         * и её enum-значения.
         */
        fun parseLibplaceboOptions(text: String): Pair<String?, Map<String, String>> {
            var option: String? = null
            val maps = mutableMapOf<String, String>()
            var inSection = false

            text.split("\r\n", "\n").forEach { line ->
                val opt = Regex("^\\s*(tone_?mapping)\\s+<int>", RegexOption.IGNORE_CASE)
                    .find(line)
                if (opt != null) {
                    option = if (opt.groupValues[1].lowercase() == "tonemapping") {
                        "tonemapping"
                    } else {
                        "tone_mapping"
                    }
                    inSection = true
                    return@forEach
                }
                if (!inSection) return@forEach

                val value = Regex("^\\s+([A-Za-z0-9_.\\-]+)\\s+(-?\\d+)\\s+\\.\\.")
                    .find(line)
                if (value != null) {
                    maps[normalizeMapName(value.groupValues[1])] = value.groupValues[1]
                    return@forEach
                }
                if (line.trim().isEmpty()) return@forEach
                inSection = false
            }

            return Pair(option, maps)
        }

        /** Имя алгоритма приводится к виду, используемому в ключах карты. */
        private fun normalizeMapName(name: String): String =
            name.lowercase().replace(Regex("[^a-z0-9]"), "")

        /** Имя опции libplacebo по версии ffmpeg. */
        private fun defaultLibplaceboOption(version: String?): String {
            val major = version?.substringBefore(".")?.toDoubleOrNull()
            return if (major != null && major >= 8) "tonemapping" else "tone_mapping"
        }
    }
}
