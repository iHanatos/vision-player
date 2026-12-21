package com.hanatos.visionplayer.gateway.core

import android.content.Context
import android.content.SharedPreferences

/**
 * Настройки шлюза (SharedPreferences).
 *
 * Хранятся в приватном файле приложения vision_gateway. Значения читаются
 * и пишся из разных потоков (служба, HTTP-сервер, Activity), поэтому
 * используется apply() — запись асинхронная, но консистентная.
 */
class Prefs private constructor(context: Context) {

    private val sp: SharedPreferences =
        context.applicationContext.getSharedPreferences(NAME, Context.MODE_PRIVATE)

    /** Порт HTTP-сервера шлюза. */
    var port: Int
        get() = sp.getInt(KEY_PORT, DEFAULT_PORT)
        set(value) = sp.edit().putInt(KEY_PORT, value).apply()

    /** Токен доступа. Если пустой — авторизация выключена. */
    var token: String
        get() = sp.getString(KEY_TOKEN, "").orEmpty()
        set(value) = sp.edit().putString(KEY_TOKEN, value.trim()).apply()

    /** Автозапуск шлюза после загрузки устройства. */
    var autoStart: Boolean
        get() = sp.getBoolean(KEY_AUTOSTART, true)
        set(value) = sp.edit().putBoolean(KEY_AUTOSTART, value).apply()

    /** Режим транскодирования шлюза: см. Prefs.MODE_*. */
    var transcodeMode: String
        get() = sp.getString(KEY_MODE, MODE_AUTO) ?: MODE_AUTO
        set(value) = sp.edit().putString(KEY_MODE, value).apply()

    /** Нормализация громкости (loudnorm) — принудительно включается шлюзом. */
    var loudnormEnabled: Boolean
        get() = sp.getBoolean(KEY_LOUDNORM, true)
        set(value) = sp.edit().putBoolean(KEY_LOUDNORM, value).apply()

    /** Целевая громкость loudnorm, LUFS. */
    var loudnormLufs: Double
        get() = (sp.getString(KEY_LOUDNORM_LUFS, null) ?: DEFAULT_LUFS.toString()).toDoubleOrNull()
            ?: DEFAULT_LUFS
        set(value) = sp.edit().putString(KEY_LOUDNORM_LUFS, value.toString()).apply()

    /** Явный путь к ffmpeg. Пусто — искать автоматически. */
    var ffmpegPath: String
        get() = sp.getString(KEY_FFMPEG_PATH, "").orEmpty()
        set(value) = sp.edit().putString(KEY_FFMPEG_PATH, value.trim()).apply()

    /** URL сборки FFmpeg для скачивания; &lt;abi&gt; заменяется на архитектуру. */
    var downloadUrl: String
        get() = sp.getString(KEY_DOWNLOAD_URL, DEFAULT_DOWNLOAD_URL) ?: DEFAULT_DOWNLOAD_URL
        set(value) = sp.edit().putString(KEY_DOWNLOAD_URL, value.trim()).apply()

    /** Подробный журнал. */
    var debug: Boolean
        get() = sp.getBoolean(KEY_DEBUG, false)
        set(value) = sp.edit().putBoolean(KEY_DEBUG, value).apply()

    companion object {
        /** Имя файла настроек. */
        const val NAME = "vision_gateway"

        const val DEFAULT_PORT = 8090
        const val DEFAULT_LUFS = -16.0

        /** Режим «как просит плагин». */
        const val MODE_AUTO = "auto"

        /** Режим «только аудио»: видео копируется, аудио перекодируется. */
        const val MODE_AUDIO_ONLY = "audio_only"

        /** Режим «всегда»: полное перекодирование в H.264/SDR. */
        const val MODE_ALWAYS = "always"

        /** Режим «выключен»: шлюз отвечает 503 на запросы сессий. */
        const val MODE_DISABLED = "disabled"

        /** Все поддерживаемые режимы — в том же порядке, что и в настройках. */
        val MODES = listOf(MODE_AUTO, MODE_AUDIO_ONLY, MODE_ALWAYS, MODE_DISABLED)

        const val DEFAULT_DOWNLOAD_URL =
            "https://github.com/iHanatos/vision-player/releases/latest/download/ffmpeg-android-<abi>.tar.gz"

        private const val KEY_PORT = "port"
        private const val KEY_TOKEN = "token"
        private const val KEY_AUTOSTART = "auto_start"
        private const val KEY_MODE = "transcode_mode"
        private const val KEY_LOUDNORM = "loudnorm"
        private const val KEY_LOUDNORM_LUFS = "loudnorm_lufs"
        private const val KEY_FFMPEG_PATH = "ffmpeg_path"
        private const val KEY_DOWNLOAD_URL = "download_url"
        private const val KEY_DEBUG = "debug"

        @Volatile
        private var instance: Prefs? = null

        /** Единый экземпляр настроек на процесс приложения. */
        fun get(context: Context): Prefs {
            return instance ?: synchronized(this) {
                instance ?: Prefs(context).also { instance = it }
            }
        }
    }
}
