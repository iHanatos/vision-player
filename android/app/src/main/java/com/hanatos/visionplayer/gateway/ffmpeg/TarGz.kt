package com.hanatos.visionplayer.gateway.ffmpeg

import java.io.BufferedInputStream
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.InputStream
import java.io.OutputStream
import java.util.zip.GZIPInputStream

/**
 * Минимальный распаковщик tar.gz — без внешних зависимостей.
 *
 * Поддерживаются: обычные файлы, каталоги, расширенные заголовки GNU
 * (тип 'L' — длинное имя) и Pax-заголовки (типы 'x'/'g' — пропускаются).
 * Имена файлов проверяются на выход за пределы каталога распаковки.
 */
object TarGz {

    private const val BLOCK = 512

    /**
     * Распаковывает архив в каталог target.
     *
     * @return true, если архив прочитан целиком и без ошибок.
     */
    fun extract(archive: File, target: File): Boolean {
        if (!archive.isFile) return false
        if (!target.exists() && !target.mkdirs()) return false

        return try {
            GZIPInputStream(BufferedInputStream(FileInputStream(archive))).use { input ->
                val header = ByteArray(BLOCK)
                var longName: String? = null

                while (true) {
                    if (!readFully(input, header)) break
                    if (isZeroBlock(header)) break

                    val type = header[156].toInt().toChar()
                    val size = parseOctal(header, 124, 12)

                    if (type == 'L') {
                        // GNU long name: содержимое записи — само имя файла.
                        val data = ByteArray(size.toInt())
                        readFully(input, data)
                        longName = String(data, Charsets.UTF_8).trim { it <= ' ' }
                        continue
                    }

                    if (type == 'x' || type == 'g') {
                        // Pax-заголовки — метаданные, содержимое не нужно.
                        skipFully(input, size)
                        continue
                    }

                    val rawName = longName ?: nameOf(header)
                    longName = null

                    val destination = safeTarget(target, rawName)
                    if (destination == null) {
                        // Имя вне каталога — пропускаем запись целиком.
                        skipFully(input, size + padding(size))
                        continue
                    }

                    if (type == '5') {
                        destination.mkdirs()
                        skipFully(input, size + padding(size))
                    } else if (type == '0' || type == '\u0000') {
                        destination.parentFile?.mkdirs()
                        FileOutputStream(destination).use { out ->
                            copyExactly(input, out, size)
                        }
                        skipFully(input, padding(size))
                    } else {
                        // Симлинки и прочие типы не поддерживаем — пропускаем.
                        skipFully(input, size + padding(size))
                    }
                }
            }
            true
        } catch (error: Exception) {
            false
        }
    }

    /**
     * Ищет в каталоге файл с заданным именем (включая подкаталоги).
     * Возвращает первый найденный файл.
     */
    fun find(root: File, name: String, maxDepth: Int = 6): File? {
        if (!root.isDirectory) return null
        var level = listOf(root)
        var depth = 0
        while (level.isNotEmpty() && depth <= maxDepth) {
            for (dir in level) {
                val children = dir.listFiles() ?: continue
                children.forEach { child ->
                    if (child.isFile && child.name == name) {
                        return child
                    }
                }
            }
            level = level.flatMap { dir -> dir.listFiles()?.filter { it.isDirectory } ?: emptyList() }
            depth++
        }
        return null
    }

    /** Собирает путь внутри каталога и отсекает выход за его пределы. */
    private fun safeTarget(base: File, name: String): File? {
        val cleaned = name.replace('\\', '/').trimStart('/')
        if (cleaned.isEmpty()) return null
        val parts = cleaned.split('/').filter { it.isNotEmpty() && it != "." }
        if (parts.any { it == ".." }) return null
        var current = base
        for (part in parts) {
            current = File(current, part)
        }
        return current
    }

    private fun nameOf(header: ByteArray): String {
        val name = string(header, 0, 100)
        val prefix = string(header, 345, 155)
        return if (prefix.isEmpty()) name else "$prefix/$name"
    }

    private fun string(buffer: ByteArray, offset: Int, length: Int): String {
        var end = offset
        val limit = offset + length
        while (end < limit && buffer[end].toInt() != 0) {
            end++
        }
        return String(buffer, offset, end - offset, Charsets.UTF_8).trim()
    }

    private fun parseOctal(buffer: ByteArray, offset: Int, length: Int): Long {
        var value = 0L
        var index = offset
        val limit = offset + length
        // Ведущие пробелы и нули пропускаем.
        while (index < limit && (buffer[index] == 32.toByte() || buffer[index] == 48.toByte())) {
            index++
        }
        while (index < limit) {
            val digit = buffer[index] - 48
            if (digit < 0 || digit > 7) break
            value = value * 8 + digit
            index++
        }
        return value
    }

    private fun isZeroBlock(block: ByteArray): Boolean {
        for (byte in block) {
            if (byte.toInt() != 0) return false
        }
        return true
    }

    private fun padding(size: Long): Long {
        val rest = size % BLOCK
        return if (rest == 0L) 0L else BLOCK - rest
    }

    private fun readFully(input: InputStream, buffer: ByteArray): Boolean {
        var offset = 0
        while (offset < buffer.size) {
            val read = input.read(buffer, offset, buffer.size - offset)
            if (read < 0) return false
            offset += read
        }
        return true
    }

    private fun skipFully(input: InputStream, count: Long) {
        var left = count
        val scratch = ByteArray(4096)
        while (left > 0) {
            val read = input.read(scratch, 0, minOf(scratch.size.toLong(), left).toInt())
            if (read < 0) return
            left -= read
        }
    }

    private fun copyExactly(input: InputStream, output: OutputStream, count: Long) {
        var left = count
        val scratch = ByteArray(8192)
        while (left > 0) {
            val read = input.read(scratch, 0, minOf(scratch.size.toLong(), left).toInt())
            if (read < 0) return
            output.write(scratch, 0, read)
            left -= read
        }
    }
}
