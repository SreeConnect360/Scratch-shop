package com.reevibes.app

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.ContentValues
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.ParcelFileDescriptor
import android.provider.MediaStore
import androidx.annotation.RequiresApi
import io.flutter.plugin.common.MethodCall
import io.flutter.plugin.common.MethodChannel
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.IOException
import java.util.concurrent.Executors

/** Draws a PDF as pictures and keeps it in the phone's Downloads, with Android's own tools and no permission. */
class Documents(private val activity: Activity) : MethodChannel.MethodCallHandler {
    private val worker = Executors.newSingleThreadExecutor()

    override fun onMethodCall(call: MethodCall, result: MethodChannel.Result) {
        when (call.method) {
            "pages" -> inBackground(result) { pages(call.argument("file")!!, call.argument("width")!!) }
            "save" -> inBackground(result) {
                // Older phones need a permission for this; the app shares the file there instead.
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) null
                else save(call.argument("file")!!, call.argument("name")!!)
            }
            "open" -> open(call.arguments as String, result)
            else -> result.notImplemented()
        }
    }

    fun close() = worker.shutdown()

    private fun inBackground(result: MethodChannel.Result, work: () -> Any?) = worker.execute {
        val answer = runCatching(work)
        activity.runOnUiThread {
            answer.fold(result::success) { result.error("document", it.message, null) }
        }
    }

    private fun pages(file: ByteArray, width: Int): List<ByteArray> {
        // Android draws PDFs only from a file. It is removed again at once.
        val copy = File.createTempFile("invoice", ".pdf", activity.cacheDir)
        try {
            copy.writeBytes(file)
            ParcelFileDescriptor.open(copy, ParcelFileDescriptor.MODE_READ_ONLY).use { opened ->
                PdfRenderer(opened).use { document -> return List(document.pageCount) { draw(document, it, width) } }
            }
        } finally {
            copy.delete()
        }
    }

    private fun draw(document: PdfRenderer, index: Int, width: Int): ByteArray = document.openPage(index).use { page ->
        val picture = Bitmap.createBitmap(width, width * page.height / page.width, Bitmap.Config.ARGB_8888)
        picture.eraseColor(Color.WHITE)
        page.render(picture, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
        ByteArrayOutputStream().use { bytes ->
            picture.compress(Bitmap.CompressFormat.PNG, 100, bytes)
            picture.recycle()
            bytes.toByteArray()
        }
    }

    @RequiresApi(Build.VERSION_CODES.Q)
    private fun save(file: ByteArray, name: String): String {
        val files = activity.contentResolver
        val details = ContentValues().apply {
            put(MediaStore.Downloads.DISPLAY_NAME, name)
            put(MediaStore.Downloads.MIME_TYPE, PDF)
            put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
        }
        val place = files.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, details) ?: throw IOException("No place for the file")
        try {
            (files.openOutputStream(place) ?: throw IOException("The file could not be opened")).use { it.write(file) }
        } catch (problem: IOException) {
            files.delete(place, null, null)
            throw problem
        }
        return place.toString()
    }

    private fun open(place: String, result: MethodChannel.Result) {
        val view = Intent(Intent.ACTION_VIEW)
            .setDataAndType(Uri.parse(place), PDF)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        try {
            activity.startActivity(view)
            result.success(true)
        } catch (problem: ActivityNotFoundException) {
            result.success(false)
        }
    }

    private companion object {
        const val PDF = "application/pdf"
    }
}
