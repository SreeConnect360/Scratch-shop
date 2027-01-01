package com.reevibes.app

import android.content.Intent
import android.content.res.Configuration
import android.os.Build
import android.os.Bundle
import android.view.WindowInsets
import android.view.WindowManager
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

/** What the app needs from Android itself: tapped shop links, invoices, screen protection and a smooth screen. */
class MainActivity : FlutterActivity() {
    private var links: MethodChannel? = null
    private var documents: Documents? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        useFastestScreen()
    }

    /** A foldable has two screens, each with its own speeds. */
    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        useFastestScreen()
    }

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        val messenger = flutterEngine.dartExecutor.binaryMessenger
        links = MethodChannel(messenger, "com.reevibes.app/links").apply {
            setMethodCallHandler { call, result ->
                if (call.method == "first") result.success(linkOf(intent)) else result.notImplemented()
            }
        }
        documents = Documents(this).also {
            MethodChannel(messenger, "com.reevibes.app/documents").setMethodCallHandler(it)
        }
        MethodChannel(messenger, "com.reevibes.app/screen").setMethodCallHandler { call, result ->
            when (call.method) {
                "protect" -> {
                    protect(call.arguments == true)
                    result.success(null)
                }
                "hasKeys" -> result.success(hasKeys())
                else -> result.notImplemented()
            }
        }
    }

    override fun cleanUpFlutterEngine(flutterEngine: FlutterEngine) {
        documents?.close()
        super.cleanUpFlutterEngine(flutterEngine)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        linkOf(intent)?.let { links?.invokeMethod("open", it) }
    }

    /** Android then shows nothing of the app in screenshots, recordings and shared screens. */
    private fun protect(isOn: Boolean) {
        if (isOn) window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        else window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
    }

    /** Whether something can be tapped at the bottom: Back, Home and Recents, and not only the line for gestures. */
    private fun hasKeys(): Boolean {
        val insets = window.decorView.rootWindowInsets ?: return false
        return when {
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.R -> insets.getInsets(WindowInsets.Type.tappableElement()).bottom > 0
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q -> @Suppress("DEPRECATION") (insets.tappableElementInsets.bottom > 0)
            // There were no gestures before Android 10.
            else -> true
        }
    }

    /** Many phones draw apps at 60 pictures a second unless the app asks for the 90 or 120 their screen can do. */
    private fun useFastestScreen() {
        @Suppress("DEPRECATION")
        val screen = (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) display else windowManager.defaultDisplay) ?: return
        val now = screen.mode
        val fastest = screen.supportedModes
            .filter { it.physicalWidth == now.physicalWidth && it.physicalHeight == now.physicalHeight }
            .maxByOrNull { it.refreshRate } ?: return
        if (fastest.modeId == now.modeId) return
        window.attributes = window.attributes.apply { preferredDisplayModeId = fastest.modeId }
    }

    private fun linkOf(intent: Intent): String? =
        intent.dataString.takeIf { intent.action == Intent.ACTION_VIEW }
}
