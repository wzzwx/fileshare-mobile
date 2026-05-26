package com.administrator.file_share

import android.os.Build
import android.os.Bundle
import android.view.WindowInsets
import android.view.WindowInsetsAnimation
import android.webkit.WebView
import androidx.activity.OnBackPressedCallback
import androidx.activity.enableEdgeToEdge

class MainActivity : TauriActivity() {
  private var webViewRef: WebView? = null

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)

    onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
      override fun handleOnBackPressed() {
        val wv = webViewRef
        if (wv != null) {
          wv.evaluateJavascript(
            "window.dispatchEvent(new Event('android-back'))",
            null
          )
        } else {
          isEnabled = false
          onBackPressedDispatcher.onBackPressed()
        }
      }
    })

    // Edge-to-edge disables adjustResize, so we detect keyboard height
    // via WindowInsetsAnimation and dispatch it to the WebView.
    // Subtract systemBars bottom to get keyboard height above nav bar.
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      window.decorView.setWindowInsetsAnimationCallback(
        object : WindowInsetsAnimation.Callback(DISPATCH_MODE_CONTINUE_ON_SUBTREE) {
          override fun onPrepare(animation: WindowInsetsAnimation) {}

          override fun onStart(
            animation: WindowInsetsAnimation,
            bounds: WindowInsetsAnimation.Bounds
          ): WindowInsetsAnimation.Bounds {
            return bounds
          }

          override fun onProgress(
            insets: WindowInsets,
            runningAnimations: MutableList<WindowInsetsAnimation>
          ): WindowInsets {
            val imeBottom = insets.getInsets(WindowInsets.Type.ime()).bottom
            val navBottom = insets.getInsets(WindowInsets.Type.systemBars()).bottom
            val keyboardHeight = maxOf(0, imeBottom - navBottom)
            val wv = webViewRef
            if (wv != null) {
              wv.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('keyboard-height', {detail: $keyboardHeight}))",
                null
              )
            }
            return insets
          }

          override fun onEnd(animation: WindowInsetsAnimation) {}
        }
      )
    }
  }

  override fun onWebViewCreate(webView: WebView) {
    webViewRef = webView
  }
}
