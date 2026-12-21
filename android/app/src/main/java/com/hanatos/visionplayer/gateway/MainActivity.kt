package com.hanatos.visionplayer.gateway

import android.Manifest
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.View
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import com.hanatos.visionplayer.gateway.core.Prefs
import com.hanatos.visionplayer.gateway.ffmpeg.FfmpegInstaller
import com.hanatos.visionplayer.gateway.session.Session

/**
 * Главный экран приложения: состояние шлюза, адрес для плагина,
 * активные сессии и установка FFmpeg.
 */
class MainActivity : AppCompatActivity() {

    private lateinit var textStatusIndicator: TextView
    private lateinit var textStatusReason: TextView
    private lateinit var textAddress: TextView
    private lateinit var textPort: TextView
    private lateinit var textToken: TextView
    private lateinit var textFfmpeg: TextView
    private lateinit var textFfprobe: TextView
    private lateinit var textSessionsCount: TextView
    private lateinit var textUptime: TextView
    private lateinit var buttonStartStop: Button
    private lateinit var buttonDownloadFfmpeg: Button
    private lateinit var progressDownload: ProgressBar
    private lateinit var textDownload: TextView
    private lateinit var textSessionsEmpty: TextView
    private lateinit var containerSessions: LinearLayout

    private val handler = Handler(Looper.getMainLooper())
    private var renderedSignature = ""

    private val ticker = object : Runnable {
        override fun run() {
            render()
            handler.postDelayed(this, REFRESH_MS)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        bindViews()

        buttonStartStop.setOnClickListener {
            if (GatewayRuntime.isRunning()) stopGateway() else startGateway()
        }

        findViewById<Button>(R.id.buttonCopy).setOnClickListener { copyAddress() }

        findViewById<Button>(R.id.buttonSettings).setOnClickListener {
            startActivity(Intent(this, SettingsActivity::class.java))
        }

        buttonDownloadFfmpeg.setOnClickListener { downloadFfmpeg() }

        requestNotificationPermission()
        render()
    }

    override fun onResume() {
        super.onResume()

        handler.removeCallbacks(ticker)
        handler.post(ticker)
    }

    override fun onPause() {
        handler.removeCallbacks(ticker)
        super.onPause()
    }

    private fun bindViews() {
        textStatusIndicator = findViewById(R.id.textStatusIndicator)
        textStatusReason = findViewById(R.id.textStatusReason)
        textAddress = findViewById(R.id.textAddress)
        textPort = findViewById(R.id.textPort)
        textToken = findViewById(R.id.textToken)
        textFfmpeg = findViewById(R.id.textFfmpeg)
        textFfprobe = findViewById(R.id.textFfprobe)
        textSessionsCount = findViewById(R.id.textSessionsCount)
        textUptime = findViewById(R.id.textUptime)
        buttonStartStop = findViewById(R.id.buttonStartStop)
        buttonDownloadFfmpeg = findViewById(R.id.buttonDownloadFfmpeg)
        progressDownload = findViewById(R.id.progressDownload)
        textDownload = findViewById(R.id.textDownload)
        textSessionsEmpty = findViewById(R.id.textSessionsEmpty)
        containerSessions = findViewById(R.id.containerSessions)
    }

    // --- Состояние ---

    private fun render() {
        val prefs = Prefs.get(this)

        textAddress.text = Net.gatewayUrl(prefs.port)
        textPort.text = prefs.port.toString()
        textToken.text = if (prefs.token.isEmpty()) {
            getString(R.string.label_token_none)
        } else {
            getString(R.string.label_token_set)
        }

        renderStatus(prefs)
        renderBinaries()
        renderSessions()

        val count = safeSessionCount()
        textSessionsCount.text = count.toString()
        textUptime.text = formatUptime(GatewayRuntime.uptimeSeconds())
    }

    private fun renderStatus(prefs: Prefs) {
        when (GatewayRuntime.state) {
            GatewayRuntime.STATE_RUNNING -> {
                textStatusIndicator.setText(R.string.status_running)
                textStatusReason.text = if (GatewayRuntime.caps.available) {
                    Net.gatewayUrl(prefs.port)
                } else {
                    getString(R.string.value_checking)
                }
                buttonStartStop.setText(R.string.action_stop)
            }

            GatewayRuntime.STATE_STARTING -> {
                textStatusIndicator.setText(R.string.status_starting)
                textStatusReason.text = ""
                buttonStartStop.setText(R.string.action_stop)
            }

            GatewayRuntime.STATE_ERROR -> {
                textStatusIndicator.setText(R.string.status_error)
                textStatusReason.text = GatewayRuntime.lastError ?: getString(R.string.value_unknown)
                buttonStartStop.setText(R.string.action_start)
            }

            else -> {
                textStatusIndicator.setText(R.string.status_stopped)
                textStatusReason.text = ""
                buttonStartStop.setText(R.string.action_start)
            }
        }
    }

    private fun renderBinaries() {
        val ffmpeg = GatewayRuntime.ffmpegPath
        val ffprobe = GatewayRuntime.ffprobePath
        val version = GatewayRuntime.caps.version

        textFfmpeg.text = when {
            ffmpeg == null -> getString(R.string.value_no)
            version != null -> getString(R.string.value_yes) + " · " + version
            else -> getString(R.string.value_yes)
        }

        textFfprobe.text = if (ffprobe == null) {
            getString(R.string.value_no)
        } else {
            getString(R.string.value_yes)
        }
    }

    private fun renderSessions() {
        val sessions = try {
            GatewayRuntime.sessions.list()
        } catch (error: Exception) {
            emptyList()
        }

        val signature = sessions.joinToString("|") { it.id + ":" + it.state }

        if (signature == renderedSignature) return

        renderedSignature = signature

        containerSessions.removeAllViews()

        textSessionsEmpty.visibility = if (sessions.isEmpty()) View.VISIBLE else View.GONE

        sessions.forEach { session ->
            containerSessions.addView(sessionRow(session))
        }
    }

    private fun sessionRow(session: Session): View {
        val row = layoutInflater.inflate(R.layout.item_session, containerSessions, false)

        val title = row.findViewById<TextView>(R.id.textSessionTitle)
        val url = row.findViewById<TextView>(R.id.textSessionUrl)
        val stop = row.findViewById<Button>(R.id.buttonStopSession)

        val shortId = if (session.id.length > 8) session.id.substring(0, 8) else session.id

        title.text = getString(R.string.session_row, shortId, session.state)
        url.text = getString(R.string.session_url, session.url)

        stop.setOnClickListener {
            GatewayRuntime.worker.execute(Runnable {
                try {
                    GatewayRuntime.sessions.stop(session.id)
                } catch (error: Exception) {
                    // сессия могла уже завершиться
                }

                handler.post { render() }
            })
        }

        return row
    }

    private fun formatUptime(seconds: Long): String {
        if (seconds <= 0L) return "—"

        val minutes = seconds / 60L

        return if (minutes < 60L) {
            getString(R.string.uptime_minutes, minutes.toInt())
        } else {
            getString(R.string.uptime_hours, (minutes / 60L).toInt(), (minutes % 60L).toInt())
        }
    }

    private fun safeSessionCount(): Int {
        return try {
            GatewayRuntime.sessions.activeCount()
        } catch (error: Exception) {
            0
        }
    }

    // --- Действия ---

    private fun startGateway() {
        requestNotificationPermission()
        GatewayService.start(this)
    }

    private fun stopGateway() {
        GatewayService.stop(this)
    }

    private fun copyAddress() {
        val manager = getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager ?: return

        manager.setPrimaryClip(ClipData.newPlainText(getString(R.string.label_gateway_address), textAddress.text))
        Toast.makeText(this, R.string.action_copy_done, Toast.LENGTH_SHORT).show()
    }

    private fun downloadFfmpeg() {
        val prefs = Prefs.get(this)
        val installer = FfmpegInstaller(this, prefs)
        val abi = installer.detectAbi() ?: Build.SUPPORTED_ABIS.firstOrNull() ?: "?"

        buttonDownloadFfmpeg.isEnabled = false
        progressDownload.visibility = View.VISIBLE
        progressDownload.progress = 0
        textDownload.visibility = View.VISIBLE
        textDownload.text = getString(R.string.download_started, abi)

        Thread({
            val result = installer.install { message ->
                val percent = parsePercent(message)

                runOnUiThread {
                    if (percent != null) {
                        progressDownload.progress = percent
                        textDownload.text = getString(R.string.download_progress, percent)
                    } else {
                        textDownload.text = message
                    }
                }
            }

            if (result.ok) {
                prefs.ffmpegPath = result.ffmpegPath ?: ""
                GatewayRuntime.worker.execute(Runnable { GatewayRuntime.reloadBinaries(this) })
            }

            runOnUiThread {
                progressDownload.visibility = View.GONE
                buttonDownloadFfmpeg.isEnabled = true
                textDownload.text = if (result.ok) {
                    getString(R.string.download_done, result.ffmpegPath ?: "")
                } else {
                    getString(R.string.download_failed, result.message)
                }

                render()
            }
        }, "ffmpeg-installer").start()
    }

    private fun parsePercent(message: String): Int? {
        val match = PERCENT_PATTERN.find(message) ?: return null
        return match.groupValues[1].toIntOrNull()
    }

    private fun requestNotificationPermission() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return

        val granted = ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) ==
            PackageManager.PERMISSION_GRANTED

        if (!granted) {
            ActivityCompat.requestPermissions(
                this,
                arrayOf(Manifest.permission.POST_NOTIFICATIONS),
                REQUEST_NOTIFICATIONS
            )
        }
    }

    private companion object {
        const val REFRESH_MS = 1000L
        const val REQUEST_NOTIFICATIONS = 100

        val PERCENT_PATTERN = Regex("Downloaded\\s+(\\d+)%")
    }
}
