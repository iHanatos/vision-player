package com.hanatos.visionplayer.gateway.core

import android.util.Log as AndroidLog

/**
 * Логирование приложения.
 *
 * Уровень отладки включается из настроек шлюза (Prefs.debugEnabled).
 * Тег один на всё приложение — в журнал попадают сообщения шлюза,
 * сессий и HTTP-слоя.
 */
object Logger {

    private const val TAG = "VisionGateway"

    @Volatile
    var debugEnabled: Boolean = false

    /** Отладочное сообщение — печатается только при включённом debug. */
    fun d(message: String) {
        if (debugEnabled) {
            AndroidLog.d(TAG, message)
        }
    }

    fun i(message: String) {
        AndroidLog.i(TAG, message)
    }

    fun w(message: String, error: Throwable? = null) {
        AndroidLog.w(TAG, message, error)
    }

    fun e(message: String, error: Throwable? = null) {
        AndroidLog.e(TAG, message, error)
    }
}
