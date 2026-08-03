package com.cognifyai

import android.content.Intent
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer

import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class SpeechModule(
    private val reactContext: ReactApplicationContext
) : ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String {
        return "SpeechModule"
    }

    private var speechRecognizer: SpeechRecognizer? = null

    @ReactMethod
    fun startListening(promise: Promise) {

        Handler(Looper.getMainLooper()).post {

            try {

                // 🔴 STOP OLD INSTANCE SAFELY
                speechRecognizer?.destroy()
                speechRecognizer = null

                if (!SpeechRecognizer.isRecognitionAvailable(reactContext)) {
                    promise.reject("ERROR", "Speech Recognition not available")
                    return@post
                }

                speechRecognizer =
                    SpeechRecognizer.createSpeechRecognizer(reactContext)

                val sr = speechRecognizer!!

                val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                intent.putExtra(
                    RecognizerIntent.EXTRA_LANGUAGE_MODEL,
                    RecognizerIntent.LANGUAGE_MODEL_FREE_FORM
                )
                intent.putExtra(
                    RecognizerIntent.EXTRA_LANGUAGE,
                    "en-US"
                )
                intent.putExtra(
                    RecognizerIntent.EXTRA_MAX_RESULTS,
                    1
                )

                sr.setRecognitionListener(object : RecognitionListener {

                    override fun onReadyForSpeech(params: Bundle?) {}
                    override fun onBeginningOfSpeech() {}
                    override fun onRmsChanged(rmsdB: Float) {}
                    override fun onBufferReceived(buffer: ByteArray?) {}
                    override fun onPartialResults(partialResults: Bundle?) {}
                    override fun onEvent(eventType: Int, params: Bundle?) {}

                    override fun onEndOfSpeech() {}

                    override fun onResults(results: Bundle?) {

                        val matches =
                            results?.getStringArrayList(
                                SpeechRecognizer.RESULTS_RECOGNITION
                            )

                        val text = if (!matches.isNullOrEmpty()) {
                            matches[0]
                        } else {
                            ""
                        }

                        promise.resolve(text)

                        sr.destroy()
                        speechRecognizer = null
                    }

                    override fun onError(error: Int) {

                        val message = when (error) {
                            SpeechRecognizer.ERROR_AUDIO -> "ERROR_AUDIO"
                            SpeechRecognizer.ERROR_CLIENT -> "ERROR_CLIENT"
                            SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "NO_PERMISSION"
                            SpeechRecognizer.ERROR_NETWORK -> "NETWORK_ERROR"
                            SpeechRecognizer.ERROR_NETWORK_TIMEOUT -> "NETWORK_TIMEOUT"
                            SpeechRecognizer.ERROR_NO_MATCH -> "NO_MATCH"
                            SpeechRecognizer.ERROR_RECOGNIZER_BUSY -> "BUSY"
                            SpeechRecognizer.ERROR_SERVER -> "SERVER_ERROR"
                            SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "TIMEOUT"
                            else -> "UNKNOWN_ERROR_$error"
                        }

                        promise.reject("ERROR", message)

                        sr.destroy()
                        speechRecognizer = null
                    }
                })

                sr.startListening(intent)

            } catch (e: Exception) {
                speechRecognizer?.destroy()
                speechRecognizer = null

                promise.reject("ERROR", e.message ?: "Unknown Error")
            }
        }
    }
}