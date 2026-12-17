package com.buzztill.ecommerce

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import androidx.core.content.ContextCompat
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.bridge.UiThreadUtil
import com.facebook.react.bridge.WritableMap
import com.facebook.react.uimanager.ViewManager

/**
 * Order by voice: the phone's own speech recognition, words only. Nothing is
 * recorded or stored. Sends VoiceRecognizerText { text, final, alternatives },
 * VoiceRecognizerLevel { level } and VoiceRecognizerError { code }, where code
 * is one of noMatch, noSpeech, denied, unavailable, other
 * (src/features/voiceOrder/nativeSpeech.ts).
 *
 * `start` takes the menu's names: on Android 13+ the recognizer is biased
 * towards them, and the final text comes with its other guesses so the app
 * can pick the one that fits the menu ("fries", not "price").
 *
 * SpeechRecognizer must be used from the main thread, so every call hops there.
 */
class VoiceRecognizerModule(context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  private var recognizer: SpeechRecognizer? = null
  /** The latest partial text: delivered as final if the recognizer ends without results. */
  private var lastText = ""
  private var lastLevelAt = 0L

  override fun getName() = "VoiceRecognizer"

  @ReactMethod
  fun start(locale: String, hints: ReadableArray?) {
    val names = ArrayList<String>()
    for (i in 0 until (hints?.size() ?: 0)) {
      hints?.getString(i)?.takeIf { it.isNotBlank() }?.let(names::add)
    }
    UiThreadUtil.runOnUiThread { begin(locale, names) }
  }

  /** Stop listening; what was heard arrives as the final text. */
  @ReactMethod
  fun stop() {
    UiThreadUtil.runOnUiThread { recognizer?.stopListening() }
  }

  /** Stop listening and send nothing more. */
  @ReactMethod
  fun abort() {
    UiThreadUtil.runOnUiThread { release() }
  }

  // NativeEventEmitter calls these.
  @ReactMethod
  fun addListener(@Suppress("UNUSED_PARAMETER") eventName: String) {}

  @ReactMethod
  fun removeListeners(@Suppress("UNUSED_PARAMETER") count: Double) {}

  override fun invalidate() {
    UiThreadUtil.runOnUiThread { release() }
    super.invalidate()
  }

  private fun begin(locale: String, hints: ArrayList<String>) {
    release()
    val context = reactApplicationContext
    if (!SpeechRecognizer.isRecognitionAvailable(context)) {
      sendError("unavailable")
      return
    }
    if (ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
      sendError("denied")
      return
    }
    val created = SpeechRecognizer.createSpeechRecognizer(context)
    recognizer = created
    lastText = ""
    created.setRecognitionListener(Listener(created))
    val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
      putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
      putExtra(RecognizerIntent.EXTRA_LANGUAGE, locale)
      putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
      putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, MAX_GUESSES)
      if (hints.isNotEmpty() && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        putStringArrayListExtra(RecognizerIntent.EXTRA_BIASING_STRINGS, hints)
      }
      putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, SILENCE_MS)
      putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, SILENCE_MS)
    }
    created.startListening(intent)
  }

  private fun release() {
    recognizer?.let {
      it.cancel()
      it.destroy()
    }
    recognizer = null
  }

  private inner class Listener(private val owner: SpeechRecognizer) : RecognitionListener {
    /** Callbacks for a recognizer that was replaced or released are ignored. */
    private fun current() = recognizer === owner

    override fun onPartialResults(partialResults: Bundle?) {
      if (!current()) return
      val text = best(partialResults)
      if (text.isNotBlank()) {
        lastText = text
        sendText(text, false)
      }
    }

    override fun onResults(results: Bundle?) {
      if (!current()) return
      val guesses = guesses(results)
      val text = guesses.firstOrNull() ?: lastText
      release()
      sendText(text, true, guesses.drop(1))
    }

    override fun onError(error: Int) {
      if (!current()) return
      release()
      val endedQuietly = error == SpeechRecognizer.ERROR_NO_MATCH ||
        error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT ||
        error == SpeechRecognizer.ERROR_CLIENT
      if (endedQuietly && lastText.isNotBlank()) {
        sendText(lastText, true)
        return
      }
      sendError(
        when (error) {
          SpeechRecognizer.ERROR_NO_MATCH -> "noMatch"
          SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "noSpeech"
          SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "denied"
          ERROR_LANGUAGE_NOT_SUPPORTED, ERROR_LANGUAGE_UNAVAILABLE -> "unavailable"
          else -> "other"
        },
      )
    }

    override fun onRmsChanged(rmsdB: Float) {
      if (!current()) return
      val now = SystemClock.uptimeMillis()
      if (now - lastLevelAt < LEVEL_EVERY_MS) return
      lastLevelAt = now
      val level = ((rmsdB - RMS_QUIET) / (RMS_LOUD - RMS_QUIET)).coerceIn(0f, 1f)
      send("VoiceRecognizerLevel", Arguments.createMap().apply { putDouble("level", level.toDouble()) })
    }

    override fun onReadyForSpeech(params: Bundle?) {}
    override fun onBeginningOfSpeech() {}
    override fun onBufferReceived(buffer: ByteArray?) {}
    override fun onEndOfSpeech() {}
    override fun onEvent(eventType: Int, params: Bundle?) {}
  }

  /** What the recognizer heard, best guess first. */
  private fun guesses(bundle: Bundle?): List<String> =
    bundle?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION).orEmpty().map { it.trim() }.filter { it.isNotEmpty() }

  private fun best(bundle: Bundle?): String = guesses(bundle).firstOrNull().orEmpty()

  private fun sendText(text: String, final: Boolean, alternatives: List<String> = emptyList()) =
    send("VoiceRecognizerText", Arguments.createMap().apply {
      putString("text", text)
      putBoolean("final", final)
      putArray("alternatives", Arguments.fromList(alternatives))
    })

  private fun sendError(code: String) =
    send("VoiceRecognizerError", Arguments.createMap().apply { putString("code", code) })

  private fun send(event: String, payload: WritableMap) {
    if (reactApplicationContext.hasActiveReactInstance()) {
      reactApplicationContext.emitDeviceEvent(event, payload)
    }
  }

  private companion object {
    const val SILENCE_MS = 2000L
    /** Guesses asked for: the best, and others to read against the menu. */
    const val MAX_GUESSES = 5
    const val LEVEL_EVERY_MS = 60L
    /** Typical onRmsChanged range: about -2 dB in a quiet room, 10 dB for loud speech. */
    const val RMS_QUIET = -2f
    const val RMS_LOUD = 10f
    // SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED / ERROR_LANGUAGE_UNAVAILABLE (API 31); minSdk is 24.
    const val ERROR_LANGUAGE_NOT_SUPPORTED = 12
    const val ERROR_LANGUAGE_UNAVAILABLE = 13
  }
}

class VoiceRecognizerPackage : ReactPackage {
  override fun createNativeModules(context: ReactApplicationContext): List<NativeModule> =
    listOf(VoiceRecognizerModule(context))

  override fun createViewManagers(context: ReactApplicationContext): List<ViewManager<*, *>> = emptyList()
}
