package com.hanatos.visionplayer.gateway.ffmpeg

import java.io.File

/**
 * Сборка командной строки ffmpeg.
 * Порт server/lib/ffmpeg.js (buildArgs / buildHeaderArgs).
 */
object FfmpegArgs {

    /**
     * Заголовки запроса → аргумент -headers для ffmpeg/ffprobe.
     * Заголовки передаются только для http(s)-источников.
     */
    fun buildHeaderArgs(url: String, headers: Map<String, String>): List<String> {
        val lines = mutableListOf<String>()
        headers.forEach { (key, value) ->
            if (value.isEmpty()) return@forEach
            lines.add("$key: $value")
        }
        if (lines.isEmpty()) return emptyList()
        if (!url.startsWith("http://") && !url.startsWith("https://")) return emptyList()
        return listOf("-headers", lines.joinToString("\r\n") + "\r\n")
    }

    /**
     * Полная командная строка ffmpeg для плана сессии.
     */
    fun buildArgs(ops: Ops): List<String> {
        val args = mutableListOf(
            "-hide_banner",
            "-nostdin",
            "-loglevel", "error",
            "-nostats",
            "-progress", "pipe:1",
            "-y"
        )

        if (ops.startOffset > 0) {
            args.add("-ss")
            args.add(formatSeconds(ops.startOffset))
        }

        args.addAll(buildHeaderArgs(ops.inputUrl, ops.inputHeaders))
        args.add("-i")
        args.add(ops.inputUrl)

        ops.maps.forEach { args.add("-map"); args.add(it) }
        args.addAll(ops.videoCodecArgs)
        ops.videoFilter?.let {
            args.add("-vf")
            args.add(it)
        }
        args.addAll(ops.audioCodecArgs)
        ops.audioFilter?.let {
            args.add("-af")
            args.add(it)
        }

        // --- HLS ---
        val hls = ops.hls
        args.add("-f")
        args.add("hls")
        args.add("-hls_time")
        args.add(formatSeconds(hls.segmentSeconds))

        if (hls.playlistType == "vod") {
            args.add("-hls_playlist_type")
            args.add("vod")
            args.add("-hls_list_size")
            args.add("0")
        } else {
            args.add("-hls_list_size")
            args.add(hls.listSize.toString())
        }

        args.add("-hls_flags")
        args.add(hls.flags)
        args.add("-hls_segment_type")
        args.add(hls.segmentType)

        if (hls.segmentType == "fmp4") {
            // Имя init-файла указывается абсолютным (иначе файл создаётся
            // в рабочем каталоге процесса).
            args.add("-hls_fmp4_init_filename")
            args.add(File(hls.tmpDir, "init.mp4").absolutePath)
        }

        args.add("-hls_segment_filename")
        args.add(hls.segmentPattern)
        args.add(hls.playlistPath)

        return args
    }

    /** Время в секундах без лишних знаков. */
    private fun formatSeconds(value: Double): String {
        return if (value == Math.floor(value) && !value.isInfinite()) {
            value.toLong().toString()
        } else {
            value.toString()
        }
    }
}
