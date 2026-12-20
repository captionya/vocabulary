package com.captionya.vocab;

import android.speech.tts.TextToSpeech;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Locale;

/**
 * 本地朗读插件：封装安卓系统 TextToSpeech，不依赖第三方 npm 包。
 * JS 侧只经 src/speech.js 调用。
 */
@CapacitorPlugin(name = "Speak")
public class SpeakPlugin extends Plugin {

    private TextToSpeech tts;
    private volatile boolean ready = false;
    private volatile boolean failed = false;

    @Override
    public void load() {
        try {
            tts = new TextToSpeech(getContext(), status -> {
                if (status == TextToSpeech.SUCCESS) {
                    ready = true;
                } else {
                    failed = true;
                }
            });
        } catch (Exception e) {
            failed = true;
        }
    }

    @PluginMethod
    public void speak(PluginCall call) {
        if (failed || tts == null) {
            call.reject("unavailable");
            return;
        }
        if (!ready) {
            call.reject("notReady");
            return;
        }
        String text = call.getString("text", "").trim();
        if (text.isEmpty()) {
            call.reject("empty");
            return;
        }
        String lang = call.getString("lang", "en-US");
        float rate = call.getFloat("rate", 1.0f);
        if (rate < 0.5f) rate = 0.5f;
        if (rate > 2.0f) rate = 2.0f;

        int result = tts.setLanguage(Locale.forLanguageTag(lang));
        if (result == TextToSpeech.LANG_MISSING_DATA || result == TextToSpeech.LANG_NOT_SUPPORTED) {
            result = tts.setLanguage(Locale.US);
            if (result == TextToSpeech.LANG_MISSING_DATA || result == TextToSpeech.LANG_NOT_SUPPORTED) {
                call.reject("noEnglishVoice");
                return;
            }
        }
        tts.setSpeechRate(rate);
        int speakResult = tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "vocab-" + System.nanoTime());
        if (speakResult != TextToSpeech.SUCCESS) {
            call.reject("failed");
            return;
        }
        call.resolve();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        if (tts != null) tts.stop();
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        if (tts != null) {
            tts.stop();
            tts.shutdown();
            tts = null;
        }
        super.handleOnDestroy();
    }
}