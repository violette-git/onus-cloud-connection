package test.othersound;

import android.app.Activity;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioTrack;
import android.os.Bundle;
import android.util.Log;

/** Takes the phone's sound, for a moment (--ez moment true), over the others (--ez chirp true) or for good, plays a hum for --ei seconds, and leaves. */
public class Main extends Activity {
    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        final int seconds = getIntent().getIntExtra("seconds", 15);
        final boolean moment = getIntent().getBooleanExtra("moment", false);
        final boolean chirp = getIntent().getBooleanExtra("chirp", false);
        final AudioManager audio = getSystemService(AudioManager.class);
        final AudioAttributes music = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build();
        final AudioFocusRequest ask = new AudioFocusRequest.Builder(chirp ? AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK : moment ? AudioManager.AUDIOFOCUS_GAIN_TRANSIENT : AudioManager.AUDIOFOCUS_GAIN).setAudioAttributes(music).setOnAudioFocusChangeListener(c -> Log.i("OtherSound", "focus " + c)).build();
        Log.i("OtherSound", "asked, answer " + audio.requestAudioFocus(ask));
        new Thread(() -> {
            AudioTrack t = new AudioTrack.Builder().setAudioAttributes(music).setAudioFormat(new AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT).setSampleRate(44100).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build()).setBufferSizeInBytes(44100).build();
            short[] hum = new short[4410];
            for (int i = 0; i < hum.length; i++) hum[i] = (short) (3000 * Math.sin(i * 2 * Math.PI * 440 / 44100));
            t.play();
            for (int i = 0; i < seconds * 10; i++) t.write(hum, 0, hum.length);
            t.stop(); t.release();
            audio.abandonAudioFocusRequest(ask);
            Log.i("OtherSound", "over");
            runOnUiThread(this::finish);
        }).start();
    }
}
