package com.spottventures.onus.player

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.AudioPlaybackConfiguration
import android.os.Handler
import android.os.Looper
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

/**
 * OnusOther: pause and play for a song that plays in another site's own player inside a page (src/app/embed.ts).
 * That player takes no orders from ONUS and says nothing, so both go through Android, the way a phone call does it:
 * pause() asks for the sound for a moment, which makes the web view pause what it plays, and play() gives it back.
 * "sound" events say whether any music sounds on the phone. Nothing here reads, records or changes the sound.
 */
@CapacitorPlugin(name = "OnusOther")
class OnusOtherPlugin : Plugin() {

    private val main = Handler(Looper.getMainLooper())
    private val audio by lazy { context.getSystemService(Context.AUDIO_SERVICE) as AudioManager }
    private var watching = false
    private var held = false

    private val ask by lazy {
        AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
            .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build())
            .setOnAudioFocusChangeListener({ change -> if (change < 0) held = false }, main)
            .build()
    }

    private val players = object : AudioManager.AudioPlaybackCallback() {
        override fun onPlaybackConfigChanged(configs: MutableList<AudioPlaybackConfiguration>) = tell(configs)
    }

    private fun sounds(configs: List<AudioPlaybackConfiguration>) =
        configs.any { it.audioAttributes.usage == AudioAttributes.USAGE_MEDIA || it.audioAttributes.usage == AudioAttributes.USAGE_UNKNOWN }

    private fun tell(configs: List<AudioPlaybackConfiguration>) {
        notifyListeners("sound", JSObject().put("on", sounds(configs)).put("held", held))
    }

    @PluginMethod
    fun watch(call: PluginCall) {
        if (!watching) audio.registerAudioPlaybackCallback(players, main)
        watching = true
        call.resolve(JSObject().put("on", sounds(audio.activePlaybackConfigurations)).put("held", held))
    }

    @PluginMethod
    fun unwatch(call: PluginCall) {
        stop()
        call.resolve()
    }

    @PluginMethod
    fun pause(call: PluginCall) {
        held = audio.requestAudioFocus(ask) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED
        call.resolve(JSObject().put("held", held))
    }

    @PluginMethod
    fun play(call: PluginCall) {
        giveBack()
        call.resolve()
    }

    private fun giveBack() {
        audio.abandonAudioFocusRequest(ask)
        held = false
    }

    private fun stop() {
        if (watching) audio.unregisterAudioPlaybackCallback(players)
        watching = false
        giveBack()
    }

    override fun handleOnDestroy() = stop()
}
