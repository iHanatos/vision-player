package com.hanatos.visionplayer.gateway

import android.os.Bundle
import android.view.View
import android.widget.ArrayAdapter
import android.widget.Button
import android.widget.CheckBox
import android.widget.EditText
import android.widget.Spinner
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import com.hanatos.visionplayer.gateway.core.Prefs

/**
 * Настройки шлюза: порт, токен, автозапуск, режим транскодирования,
 * нормализация громкости и пути к бинарям FFmpeg.
 */
class SettingsActivity : AppCompatActivity() {

    private lateinit var editPort: EditText
    private lateinit var editToken: EditText
    private lateinit var checkAutoStart: CheckBox
    private lateinit var spinnerMode: Spinner
    private lateinit var checkLoudnorm: CheckBox
    private lateinit var editLufs: EditText
    private lateinit var editFfmpegPath: EditText
    private lateinit var editDownloadUrl: EditText
    private lateinit var textSettingsHint: TextView

    private val modeLabels = listOf(
        R.string.settings_mode_auto,
        R.string.settings_mode_audio_only,
        R.string.settings_mode_always,
        R.string.settings_mode_disabled
    )

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_settings)

        editPort = findViewById(R.id.editPort)
        editToken = findViewById(R.id.editToken)
        checkAutoStart = findViewById(R.id.checkAutoStart)
        spinnerMode = findViewById(R.id.spinnerMode)
        checkLoudnorm = findViewById(R.id.checkLoudnorm)
        editLufs = findViewById(R.id.editLufs)
        editFfmpegPath = findViewById(R.id.editFfmpegPath)
        editDownloadUrl = findViewById(R.id.editDownloadUrl)
        textSettingsHint = findViewById(R.id.textSettingsHint)

        setupModeSpinner()
        load()

        findViewById<Button>(R.id.buttonSave).setOnClickListener { save() }
    }

    private fun setupModeSpinner() {
        val labels = modeLabels.map { getString(it) }
        val adapter = ArrayAdapter(this, android.R.layout.simple_spinner_item, labels)
        adapter.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item)
        spinnerMode.adapter = adapter
    }

    private fun load() {
        val prefs = Prefs.get(this)

        editPort.setText(prefs.port.toString())
        editToken.setText(prefs.token)
        checkAutoStart.isChecked = prefs.autoStart
        checkLoudnorm.isChecked = prefs.loudnormEnabled
        editLufs.setText(prefs.loudnormLufs.toString())
        editFfmpegPath.setText(prefs.ffmpegPath)
        editDownloadUrl.setText(prefs.downloadUrl)

        val index = Prefs.MODES.indexOf(prefs.transcodeMode)
        spinnerMode.setSelection(if (index >= 0) index else 0)

        textSettingsHint.visibility = View.GONE
    }

    private fun save() {
        val prefs = Prefs.get(this)

        val port = editPort.text.toString().trim().toIntOrNull()
        if (port == null || port !in 1..65535) {
            toast(R.string.settings_invalid_port)
            return
        }

        val lufs = editLufs.text.toString().trim().replace(',', '.').toDoubleOrNull()
        if (lufs == null || lufs < -70.0 || lufs > -5.0) {
            toast(R.string.settings_invalid_lufs)
            return
        }

        val oldPort = prefs.port
        val oldFfmpeg = prefs.ffmpegPath

        prefs.port = port
        prefs.token = editToken.text.toString()
        prefs.autoStart = checkAutoStart.isChecked
        prefs.loudnormEnabled = checkLoudnorm.isChecked
        prefs.loudnormLufs = lufs
        prefs.ffmpegPath = editFfmpegPath.text.toString()
        prefs.downloadUrl = editDownloadUrl.text.toString()

        val modeIndex = spinnerMode.selectedItemPosition.coerceIn(0, Prefs.MODES.size - 1)
        prefs.transcodeMode = Prefs.MODES[modeIndex]

        val running = GatewayRuntime.isRunning()

        if (running && oldPort != port) {
            // Порт меняется только перезапуском HTTP-сервера.
            GatewayService.restart(this)
            textSettingsHint.setText(R.string.settings_hint_restart)
            textSettingsHint.visibility = View.VISIBLE
        } else if (running && oldFfmpeg != prefs.ffmpegPath) {
            GatewayService.refresh(this)
        }

        toast(R.string.settings_saved)
        finish()
    }

    private fun toast(resource: Int) {
        Toast.makeText(this, resource, Toast.LENGTH_SHORT).show()
    }
}
