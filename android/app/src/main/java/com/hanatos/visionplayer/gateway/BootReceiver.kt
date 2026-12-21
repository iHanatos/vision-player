package com.hanatos.visionplayer.gateway

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import com.hanatos.visionplayer.gateway.core.Logger
import com.hanatos.visionplayer.gateway.core.Prefs

/**
 * Автозапуск шлюза после загрузки приставки.
 *
 * На ТВ-приставке приложение почти никогда не открывают вручную:
 * шлюз должен подняться сам и работать до выключения питания.
 */
class BootReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        val action = intent.action
        if (action != Intent.ACTION_BOOT_COMPLETED && action != Intent.ACTION_MY_PACKAGE_REPLACED) {
            return
        }

        val prefs = Prefs.get(context)
        if (!prefs.autoStart) {
            Logger.i("автозапуск выключен в настройках")
            return
        }

        Logger.i("автозапуск шлюза после $action")

        try {
            GatewayService.start(context)
        } catch (error: Exception) {
            Logger.e("не удалось запустить службу после загрузки", error)
        }
    }
}
