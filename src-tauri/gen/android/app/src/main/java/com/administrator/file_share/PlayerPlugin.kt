package com.administrator.file_share

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.ActivityInfo
import android.media.AudioManager
import android.net.Uri
import android.view.WindowManager
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin

@InvokeArg
class VolumeArgs {
    var volume: Double = 1.0
}

@InvokeArg
class OrientationArgs {
    lateinit var mode: String
}

@InvokeArg
class KeepScreenOnArgs {
    var on: Boolean = false
}

@InvokeArg
class ExternalPlayerArgs {
    lateinit var url: String
    var mimeType: String = "video/*"
}

@TauriPlugin
class PlayerPlugin(private val activity: Activity) : Plugin(activity) {

    private val audioManager = activity.getSystemService(Context.AUDIO_SERVICE) as AudioManager

    @Command
    fun getVolume(invoke: Invoke) {
        val max = audioManager.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
        val cur = audioManager.getStreamVolume(AudioManager.STREAM_MUSIC)
        val result = JSObject()
        result.put("volume", if (max > 0) cur.toDouble() / max else 1.0)
        invoke.resolve(result)
    }

    @Command
    fun setVolume(invoke: Invoke) {
        val args = invoke.parseArgs(VolumeArgs::class.java)
        val max = audioManager.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
        val target = (args.volume.coerceIn(0.0, 1.0) * max).toInt().coerceIn(0, max)
        audioManager.setStreamVolume(AudioManager.STREAM_MUSIC, target, 0)
        val result = JSObject()
        result.put("volume", if (max > 0) target.toDouble() / max else 1.0)
        invoke.resolve(result)
    }

    @Command
    fun setOrientation(invoke: Invoke) {
        val args = invoke.parseArgs(OrientationArgs::class.java)
        activity.runOnUiThread {
            activity.requestedOrientation = when (args.mode) {
                "landscape" -> ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
                "portrait" -> ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT
                else -> ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
            }
        }
        invoke.resolve(JSObject())
    }

    @Command
    fun keepScreenOn(invoke: Invoke) {
        val args = invoke.parseArgs(KeepScreenOnArgs::class.java)
        activity.runOnUiThread {
            if (args.on) {
                activity.window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            } else {
                activity.window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            }
        }
        invoke.resolve(JSObject())
    }

    @Command
    fun openExternalPlayer(invoke: Invoke) {
        try {
            val args = invoke.parseArgs(ExternalPlayerArgs::class.java)
            val intent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(Uri.parse(args.url), args.mimeType)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            activity.startActivity(intent)
            invoke.resolve(JSObject())
        } catch (ex: Exception) {
            invoke.reject("没有可用的播放器: ${ex.message}")
        }
    }
}
