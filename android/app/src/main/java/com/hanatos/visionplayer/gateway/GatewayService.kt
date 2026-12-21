package com.hanatos.visionplayer.gateway

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import com.hanatos.visionplayer.gateway.core.Logger
import com.hanatos.visionplayer.gateway.core.Prefs

/**
 * Foreground-служба шлюза.
 *
 * Держит HTTP-сервер и сессии транскодирования живыми, даже когда
 * Activity закрыта: на приставке шлюз должен работать постоянно.
 * Постоянное уведомление показывает состояние и даёт кнопки
 * «Стоп» и «Обновить».
 */
class GatewayService : Service() {

    private val handler = Handler(Looper.getMainLooper())
    private var lastSessionCount = -1

    private val ticker = object : Runnable {
        override fun run() {
            updateNotification()

            if (GatewayRuntime.isRunning()) {
                handler.postDelayed(this, NOTIFICATION_REFRESH_MS)
            }
        }
    }

    override fun onCreate() {
        super.onCreate()

        createChannel(this)
        startForegroundCompat(buildNotification())

        Logger.i("служба шлюза создана")
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> stopGateway()
            ACTION_REFRESH -> refresh()
            ACTION_RESTART -> restartGateway()
            ACTION_START, null -> startGateway()
            else -> startGateway()
        }

        return START_STICKY
    }

    override fun onDestroy() {
        handler.removeCallbacks(ticker)
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    // --- Управление ---

    private fun startGateway() {
        updateNotification()

        GatewayRuntime.worker.execute(Runnable {
            val ok = try {
                GatewayRuntime.start(this)
            } catch (error: Exception) {
                Logger.e("не удалось запустить шлюз", error)
                false
            }

            handler.post {
                updateNotification()

                if (ok) {
                    handler.removeCallbacks(ticker)
                    handler.post(ticker)
                }
            }
        })
    }

    private fun stopGateway() {
        handler.removeCallbacks(ticker)

        try {
            GatewayRuntime.stop()
        } catch (error: Exception) {
            Logger.w("ошибка остановки шлюза: ${error.message}")
        }

        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    private fun restartGateway() {
        handler.removeCallbacks(ticker)

        try {
            GatewayRuntime.stop()
        } catch (error: Exception) {
            Logger.w("ошибка остановки перед перезапуском: ${error.message}")
        }

        startGateway()
    }

    private fun refresh() {        updateNotification()

        GatewayRuntime.worker.execute(Runnable {
            GatewayRuntime.reloadBinaries(this)

            handler.post { updateNotification() }
        })
    }

    // --- Уведомление ---

    private fun updateNotification() {
        if (GatewayRuntime.state == GatewayRuntime.STATE_STOPPED) return

        val count = try {
            GatewayRuntime.sessions.activeCount()
        } catch (error: Exception) {
            0
        }

        // Перерисовываем уведомление только при изменении числа сессий,
        // чтобы не дёргать NotificationManager каждую секунду.
        if (count == lastSessionCount && GatewayRuntime.isRunning()) return

        lastSessionCount = count
        notificationManager()?.notify(NOTIFICATION_ID, buildNotification())
    }

    private fun buildNotification(): Notification {
        val prefs = Prefs.get(this)
        val open = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java),
            pendingFlags()
        )

        val stop = PendingIntent.getBroadcast(
            this,
            1,
            Intent(this, ActionReceiver::class.java).setAction(ACTION_STOP),
            pendingFlags()
        )

        val refresh = PendingIntent.getBroadcast(
            this,
            2,
            Intent(this, ActionReceiver::class.java).setAction(ACTION_REFRESH),
            pendingFlags()
        )

        val sessions = try {
            GatewayRuntime.sessions.activeCount()
        } catch (error: Exception) {
            0
        }

        val text = when {
            GatewayRuntime.state == GatewayRuntime.STATE_ERROR ->
                GatewayRuntime.lastError ?: getString(R.string.status_error)

            !GatewayRuntime.isRunning() ->
                getString(R.string.notification_text, prefs.port)

            GatewayRuntime.caps.available && sessions > 0 ->
                getString(R.string.notification_text_sessions, prefs.port, sessions)

            GatewayRuntime.caps.available ->
                getString(R.string.notification_text, prefs.port)

            else ->
                getString(R.string.notification_ffmpeg_missing)
        }

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(getString(R.string.notification_title))
            .setContentText(text)
            .setStyle(NotificationCompat.BigTextStyle().bigText(text))
            .setContentIntent(open)
            .setOngoing(GatewayRuntime.isRunning())
            .setOnlyAlertOnce(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .addAction(0, getString(R.string.action_refresh), refresh)
            .addAction(0, getString(R.string.action_stop), stop)
            .build()
    }

    private fun startForegroundCompat(notification: Notification) {
        val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
        } else {
            0
        }

        ServiceCompat.startForeground(this, NOTIFICATION_ID, notification, type)
    }

    private fun notificationManager(): NotificationManager? {
        return getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
    }

    private fun pendingFlags(): Int {
        var flags = PendingIntent.FLAG_UPDATE_CURRENT
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags = flags or PendingIntent.FLAG_IMMUTABLE
        }
        return flags
    }

    companion object {
        const val ACTION_START = "com.hanatos.visionplayer.gateway.action.START"
        const val ACTION_STOP = "com.hanatos.visionplayer.gateway.action.STOP"
        const val ACTION_REFRESH = "com.hanatos.visionplayer.gateway.action.REFRESH"
        const val ACTION_RESTART = "com.hanatos.visionplayer.gateway.action.RESTART"

        const val CHANNEL_ID = "vision_gateway"
        const val NOTIFICATION_ID = 1001

        private const val NOTIFICATION_REFRESH_MS = 5000L

        /** Запуск службы (в том числе из фона на Android 8+). */
        fun start(context: Context) {
            val intent = Intent(context, GatewayService::class.java).setAction(ACTION_START)

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                ContextCompat.startForegroundService(context, intent)
            } else {
                context.startService(intent)
            }
        }

        /** Остановка шлюза из Activity. */
        fun stop(context: Context) {
            val intent = Intent(context, GatewayService::class.java).setAction(ACTION_STOP)
            context.startService(intent)
        }

        /** Перезапуск определения возможностей FFmpeg. */
        fun refresh(context: Context) {
            val intent = Intent(context, GatewayService::class.java).setAction(ACTION_REFRESH)
            context.startService(intent)
        }

        /** Перезапуск шлюза с новыми настройками (например, после смены порта). */
        fun restart(context: Context) {
            val intent = Intent(context, GatewayService::class.java).setAction(ACTION_RESTART)
            context.startService(intent)
        }

        /** Канал уведомлений (создаётся один раз). */
        fun createChannel(context: Context) {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return

            val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
                ?: return

            if (manager.getNotificationChannel(CHANNEL_ID) != null) return

            val channel = NotificationChannel(
                CHANNEL_ID,
                context.getString(R.string.notification_channel),
                NotificationManager.IMPORTANCE_LOW
            )

            channel.description = context.getString(R.string.notification_channel_description)
            channel.setShowBadge(false)

            manager.createNotificationChannel(channel)
        }
    }
}
