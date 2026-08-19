package com.administrator.file_share

import android.app.Activity
import android.content.ContentValues
import android.content.Intent
import android.media.MediaScannerConnection
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.webkit.MimeTypeMap
import androidx.core.content.FileProvider
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import java.io.File

@InvokeArg
class SaveFileArgs {
    lateinit var srcPath: String
    lateinit var fileName: String
    lateinit var fileType: String
}

@InvokeArg
class OpenFileArgs {
    lateinit var uri: String
}

@TauriPlugin
class MediaStorePlugin(private val activity: Activity) : Plugin(activity) {

    @Command
    fun saveFile(invoke: Invoke) {
        try {
            val args = invoke.parseArgs(SaveFileArgs::class.java)
            val src = File(args.srcPath)
            if (!src.exists()) {
                invoke.reject("Source file not found: ${args.srcPath}")
                return
            }

            val savedPath = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                saveViaMediaStore(src, args.fileName, args.fileType)
            } else {
                saveToPublicDir(src, args.fileName, args.fileType)
            }

            val result = JSObject()
            result.put("path", savedPath)
            invoke.resolve(result)
        } catch (ex: Exception) {
            invoke.reject(ex.message ?: "MediaStore save failed")
        }
    }

    private fun saveViaMediaStore(src: File, fileName: String, fileType: String): String {
        // fileName 允许携带相对子目录（文件夹下载），拆成 DISPLAY_NAME + RELATIVE_PATH
        val slash = fileName.lastIndexOf('/')
        val displayName = if (slash >= 0) fileName.substring(slash + 1) else fileName
        val subDir = if (slash >= 0) fileName.substring(0, slash) else ""

        val (uri, basePath, mimeType) = when (fileType) {
            "image" -> Triple(
                MediaStore.Images.Media.EXTERNAL_CONTENT_URI,
                "${Environment.DIRECTORY_PICTURES}/file-share",
                guessMimeType(displayName, "image/*")
            )
            "video" -> Triple(
                MediaStore.Video.Media.EXTERNAL_CONTENT_URI,
                "${Environment.DIRECTORY_MOVIES}/file-share",
                guessMimeType(displayName, "video/*")
            )
            "audio" -> Triple(
                MediaStore.Audio.Media.EXTERNAL_CONTENT_URI,
                "${Environment.DIRECTORY_MUSIC}/file-share",
                guessMimeType(displayName, "audio/*")
            )
            else -> Triple(
                MediaStore.Downloads.EXTERNAL_CONTENT_URI,
                "${Environment.DIRECTORY_DOWNLOADS}/file-share",
                "application/octet-stream"
            )
        }
        val relativePath = if (subDir.isNotEmpty()) "$basePath/$subDir" else basePath

        val values = ContentValues().apply {
            put(MediaStore.MediaColumns.DISPLAY_NAME, displayName)
            put(MediaStore.MediaColumns.MIME_TYPE, mimeType)
            put(MediaStore.MediaColumns.RELATIVE_PATH, relativePath)
            put(MediaStore.MediaColumns.IS_PENDING, 1)
        }

        val resolver = activity.contentResolver
        val itemUri = resolver.insert(uri, values)
            ?: throw Exception("MediaStore insert returned null")

        resolver.openOutputStream(itemUri)?.use { out ->
            src.inputStream().use { it.copyTo(out) }
        } ?: throw Exception("Failed to open output stream")

        values.clear()
        values.put(MediaStore.MediaColumns.IS_PENDING, 0)
        resolver.update(itemUri, values, null, null)

        src.delete()
        return itemUri.toString()
    }

    @Suppress("DEPRECATION")
    private fun saveToPublicDir(src: File, fileName: String, fileType: String): String {
        val baseDir = when (fileType) {
            "image" -> Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES)
            "video" -> Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_MOVIES)
            "audio" -> Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_MUSIC)
            else -> Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
        }
        // fileName 允许携带相对子目录（文件夹下载）
        val dst = File(baseDir, "file-share/$fileName")
        dst.parentFile?.mkdirs()
        src.copyTo(dst, overwrite = true)
        src.delete()

        MediaScannerConnection.scanFile(activity, arrayOf(dst.absolutePath), null, null)
        return dst.absolutePath
    }

    @Command
    fun openFile(invoke: Invoke) {
        try {
            val args = invoke.parseArgs(OpenFileArgs::class.java)
            val uriStr = args.uri

            val uri: Uri
            val mimeType: String?

            if (uriStr.startsWith("content://")) {
                uri = Uri.parse(uriStr)
                mimeType = activity.contentResolver.getType(uri)
            } else {
                val file = File(uriStr)
                if (!file.exists()) {
                    invoke.reject("File not found: $uriStr")
                    return
                }
                uri = FileProvider.getUriForFile(
                    activity,
                    "${activity.packageName}.fileprovider",
                    file
                )
                val ext = file.extension.lowercase()
                mimeType = MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext)
                    ?: MIME_MAP[ext]
                    ?: "application/octet-stream"
            }

            val intent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(uri, mimeType)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            activity.startActivity(intent)
            invoke.resolve(JSObject())
        } catch (ex: Exception) {
            invoke.reject("打开文件失败: ${ex.message}")
        }
    }

    private fun guessMimeType(fileName: String, fallback: String): String {
        val ext = fileName.substringAfterLast('.', "").lowercase()
        return MIME_MAP[ext] ?: fallback
    }

    companion object {
        private val MIME_MAP = mapOf(
            "jpg" to "image/jpeg", "jpeg" to "image/jpeg", "png" to "image/png",
            "gif" to "image/gif", "webp" to "image/webp", "bmp" to "image/bmp",
            "mp4" to "video/mp4", "mkv" to "video/x-matroska", "avi" to "video/x-msvideo",
            "mov" to "video/quicktime", "webm" to "video/webm",
            "mp3" to "audio/mpeg", "flac" to "audio/flac", "wav" to "audio/wav",
            "aac" to "audio/aac", "ogg" to "audio/ogg",
            "pdf" to "application/pdf", "zip" to "application/zip",
            "doc" to "application/msword", "docx" to "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "xls" to "application/vnd.ms-excel", "xlsx" to "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "txt" to "text/plain"
        )
    }
}
