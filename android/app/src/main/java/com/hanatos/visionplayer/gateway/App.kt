package com.hanatos.visionplayer.gateway

import android.app.Application
import com.hanatos.visionplayer.gateway.core.Logger

/**
 * Точка входа процесса: инициализирует состояние шлюза до создания
 * Activity и службы. Канал уведомлений создаётся здесь же, чтобы
 * foreground-служба могла сразу показать уведомление.
 */
class App : Application() {

    override fun onCreate() {
        super.onCreate()

        GatewayRuntime.init(this)
        GatewayService.createChannel(this)

        Logger.i("Vision Player Gateway запущен на ${android.os.Build.MANUFACTURER} ${android.os.Build.MODEL}")
    }
}
