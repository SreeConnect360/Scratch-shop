package com.reevibes.app

import android.content.Context
import android.content.Intent
import android.print.PrintAttributes
import android.print.PrintManager
import android.webkit.WebView
import android.webkit.WebViewClient
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

/** Hands tapped shop links to the app, and invoices to Android's own "print or save as PDF" screen. */
class MainActivity : FlutterActivity() {
    private var links: MethodChannel? = null

    /** Android drops the document if nothing holds on to it while the print screen is open. */
    private var printing: WebView? = null

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        val messenger = flutterEngine.dartExecutor.binaryMessenger
        links = MethodChannel(messenger, "com.reevibes.app/links").apply {
            setMethodCallHandler { call, result ->
                if (call.method == "first") result.success(linkOf(intent)) else result.notImplemented()
            }
        }
        MethodChannel(messenger, "com.reevibes.app/documents").setMethodCallHandler { call, result ->
            val html = call.argument<String>("html")
            if (call.method != "print" || html == null) return@setMethodCallHandler result.notImplemented()
            print(html, call.argument<String>("name") ?: "ReeVibes")
            result.success(null)
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        linkOf(intent)?.let { links?.invokeMethod("open", it) }
    }

    /** Lays the page out off screen, with scripts off, only to hand it to the printer. */
    private fun print(html: String, name: String) {
        printing = WebView(this).apply {
            settings.javaScriptEnabled = false
            settings.allowFileAccess = false
            webViewClient = object : WebViewClient() {
                override fun onPageFinished(view: WebView, url: String?) {
                    val manager = getSystemService(Context.PRINT_SERVICE) as PrintManager
                    manager.print(name, view.createPrintDocumentAdapter(name), PrintAttributes.Builder().build())
                    printing = null
                }
            }
            loadDataWithBaseURL(null, html, "text/html", "utf-8", null)
        }
    }

    private fun linkOf(intent: Intent): String? =
        intent.dataString.takeIf { intent.action == Intent.ACTION_VIEW }
}
