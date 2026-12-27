package com.reevibes.app

import android.content.Intent
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

/** Hands shop links that were tapped in other apps to the shop screen. */
class MainActivity : FlutterActivity() {
    private var links: MethodChannel? = null

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        links = MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "com.reevibes.app/links").apply {
            setMethodCallHandler { call, result ->
                if (call.method == "first") result.success(linkOf(intent)) else result.notImplemented()
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        linkOf(intent)?.let { links?.invokeMethod("open", it) }
    }

    private fun linkOf(intent: Intent): String? =
        intent.dataString.takeIf { intent.action == Intent.ACTION_VIEW }
}
