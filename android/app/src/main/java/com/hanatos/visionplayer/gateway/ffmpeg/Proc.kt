package com.hanatos.visionplayer.gateway.ffmpeg

import java.io.BufferedReader
import java.io.InputStream
import java.io.InputStreamReader

/**
 * Запуск внешних процессов (ffmpeg, ffprobe).
 *
 * Особенность Android: в публичном API java.lang.Process нет «мягкого»
 * завершения — Process.destroy() отправляет SIGKILL, а Process.waitFor(timeout)
 * появился только в API 26. Поэтому ожидание с таймаутом реализовано опросом
 * exitValue(), а остановка процесса — через destroy().
 */
object Proc {

    /** Результат разового запуска с ожиданием завершения. */
    class ExecResult(
        val code: Int,
        val stdout: String,
        val stderr: String,
        val spawnError: String? = null,
        val timedOut: Boolean = false
    )

    /** Обработчики живого процесса (ffmpeg в режиме стриминга). */
    class Handlers(
        val onStdout: ((String) -> Unit)? = null,
        val onStderr: ((String) -> Unit)? = null,
        val onClose: ((Int) -> Unit)? = null,
        val onError: ((String) -> Unit)? = null
    )

    /**
     * Запускает команду и ждёт её завершения.
     *
     * @param timeoutMs предельное время ожидания; 0 — ждать бесконечно.
     */
    fun exec(bin: String, args: List<String>, timeoutMs: Long): ExecResult {
        var process: Process? = null
        return try {
            val builder = ProcessBuilder(listOf(bin) + args)
            builder.redirectErrorStream(false)
            process = builder.start()

            val stdout = StringBuilder()
            val stderr = StringBuilder()
            val outThread = pump(process.inputStream, stdout, null)
            val errThread = pump(process.errorStream, stderr, null)

            val deadline = if (timeoutMs > 0) System.currentTimeMillis() + timeoutMs else 0L
            var timedOut = false
            var exited = false
            var code = -1

            while (true) {
                try {
                    code = process.exitValue()
                    exited = true
                    break
                } catch (ignored: IllegalThreadStateException) {
                    // процесс ещё работает
                }
                if (deadline > 0 && System.currentTimeMillis() >= deadline) {
                    timedOut = true
                    process.destroy()
                    break
                }
                Thread.sleep(30)
            }

            if (timedOut) {
                // короткое ожидание фактического завершения после kill
                val killDeadline = System.currentTimeMillis() + 2000
                while (System.currentTimeMillis() < killDeadline) {
                    try {
                        code = process.exitValue()
                        exited = true
                        break
                    } catch (ignored: IllegalThreadStateException) {
                        Thread.sleep(30)
                    }
                }
            }

            outThread.join(500)
            errThread.join(500)

            ExecResult(
                code = if (exited) code else -1,
                stdout = stdout.toString(),
                stderr = stderr.toString(),
                spawnError = null,
                timedOut = timedOut
            )
        } catch (error: Exception) {
            ExecResult(
                code = -1,
                stdout = "",
                stderr = "",
                spawnError = error.message ?: error.toString(),
                timedOut = false
            )
        } finally {
            // Если процесс не отработал до конца — снимаем его, чтобы не держать зомби.
            // Process.isAlive() появился только в API 26, поэтому состояние
            // проверяем через exitValue().
            try {
                if (process != null) {
                    try {
                        process.exitValue()
                    } catch (ignored: IllegalThreadStateException) {
                        process.destroy()
                    }
                }
            } catch (ignored: Exception) {
                // процесс уже мёртв
            }
        }
    }

    /**
     * Запускает команду в фоне и возвращает живой процесс.
     *
     * stdout/stderr читаются отдельными потоками, чтобы поток ffmpeg
     * не блокировался на заполнении буфера пайпа.
     */
    fun start(bin: String, args: List<String>, handlers: Handlers): Process? {
        return try {
            val builder = ProcessBuilder(listOf(bin) + args)
            builder.redirectErrorStream(false)
            val process = builder.start()

            pump(process.inputStream, null, handlers.onStdout)
            pump(process.errorStream, null, handlers.onStderr)

            Thread({
                val code = try {
                    process.waitFor()
                } catch (error: Exception) {
                    -1
                }
                handlers.onClose?.invoke(code)
            }, "lv-proc-wait").apply { isDaemon = true }.start()

            process
        } catch (error: Exception) {
            handlers.onError?.invoke(error.message ?: error.toString())
            null
        }
    }

    /**
     * Останавливает процесс. На Android это SIGKILL, поэтому ffmpeg не успевает
     * дописать последний сегмент — уже записанные сегменты остаются валидными.
     */
    fun stop(process: Process?) {
        try {
            process?.destroy()
        } catch (ignored: Exception) {
            // процесс уже мёртв
        }
    }

    /**
     * Читает поток построчно. Если задан onLine — строка передаётся обработчику,
     * иначе накапливается в buffer.
     */
    private fun pump(stream: InputStream, buffer: StringBuilder?, onLine: ((String) -> Unit)?): Thread {
        val thread = Thread({
            try {
                BufferedReader(InputStreamReader(stream, Charsets.UTF_8)).use { reader ->
                    while (true) {
                        val line = reader.readLine() ?: break
                        if (onLine != null) {
                            onLine(line)
                        } else if (buffer != null) {
                            buffer.append(line).append('\n')
                        }
                    }
                }
            } catch (error: Exception) {
                // поток закрыт вместе с процессом — это штатная ситуация
            }
        }, "lv-proc-io")
        thread.isDaemon = true
        thread.start()
        return thread
    }
}
