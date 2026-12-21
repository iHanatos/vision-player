package com.hanatos.visionplayer.gateway

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import com.hanatos.visionplayer.gateway.core.Logger

/**
 * Кнопки постоянного уведомления: «Стоп» и «Обновить».
 */
class ActionReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        when (intent.action) {
            GatewayService.ACTION_STOP -> GatewayService.stop(context)
            GatewayService.ACTION_REFRESH -> GatewayService.refresh(context)
            else -> Logger.w("ActionReceiver: неизвестное действие ${intent.action}")
        }
    }
}
