package com.administrator.file_share

import android.app.Activity
import android.content.Intent
import android.net.Uri
import androidx.activity.result.ActivityResult
import androidx.documentfile.provider.DocumentFile
import app.tauri.annotation.ActivityCallback
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.UUID

@InvokeArg
class ListFolderFilesArgs {
    lateinit var treeUri: String
}

@InvokeArg
class PrepareFolderFileArgs {
    lateinit var treeUri: String
    lateinit var relPath: String
}

/**
 * 文件夹上传支撑：SAF 选目录 / 递归遍历目录树 / 把 SAF 文档拷贝到应用缓存。
 * 上传本身由 Rust 侧 folder_upload_file 完成（读取缓存文件分片 POST）。
 */
@TauriPlugin
class FolderPlugin(private val activity: Activity) : Plugin(activity) {

    @Command
    fun pickFolder(invoke: Invoke) {
        try {
            val intent = Intent(Intent.ACTION_OPEN_DOCUMENT_TREE)
            startActivityForResult(invoke, intent, "pickFolderResult")
        } catch (ex: Exception) {
            invoke.reject("无法打开系统文件夹选择器: ${ex.message ?: ex}")
        }
    }

    @ActivityCallback
    fun pickFolderResult(invoke: Invoke, result: ActivityResult) {
        if (result.resultCode != Activity.RESULT_OK) {
            invoke.reject("未选择文件夹")
            return
        }
        val uri = result.data?.data
        if (uri == null) {
            invoke.reject("未选择文件夹")
            return
        }
        try {
            activity.contentResolver.takePersistableUriPermission(
                uri,
                Intent.FLAG_GRANT_READ_URI_PERMISSION
            )
        } catch (_: Exception) {
            // 部分文档提供者不支持持久授权，临时权限在本次会话内仍可用
        }
        val root = DocumentFile.fromTreeUri(activity, uri)
        val obj = JSObject()
        obj.put("treeUri", uri.toString())
        obj.put("name", root?.name ?: "文件夹")
        invoke.resolve(obj)
    }

    /** 递归遍历目录树，输出 entries: [{relPath, name, size, isDir}]（目录也输出，用于保留空文件夹） */
    @Command
    fun listFiles(invoke: Invoke) {
        try {
            val args = invoke.parseArgs(ListFolderFilesArgs::class.java)
            val root = DocumentFile.fromTreeUri(activity, Uri.parse(args.treeUri))
            if (root == null || !root.isDirectory) {
                invoke.reject("无法访问该文件夹")
                return
            }
            val entries = JSONArray()
            walk(root, "", entries)
            val obj = JSObject()
            obj.put("entries", entries)
            invoke.resolve(obj)
        } catch (ex: Exception) {
            invoke.reject(ex.message ?: "遍历文件夹失败")
        }
    }

    private fun walk(dir: DocumentFile, relBase: String, out: JSONArray) {
        for (child in dir.listFiles()) {
            val name = child.name ?: continue
            val rel = if (relBase.isEmpty()) name else "$relBase/$name"
            val entry = JSONObject()
            entry.put("relPath", rel)
            entry.put("name", name)
            if (child.isDirectory) {
                entry.put("size", 0)
                entry.put("isDir", true)
                out.put(entry)
                walk(child, rel, out)
            } else {
                entry.put("size", child.length())
                entry.put("isDir", false)
                out.put(entry)
            }
        }
    }

    /** 把目录树中的一个文档拷贝到应用缓存，返回 {path, size} */
    @Command
    fun prepareFile(invoke: Invoke) {
        try {
            val args = invoke.parseArgs(PrepareFolderFileArgs::class.java)
            val root = DocumentFile.fromTreeUri(activity, Uri.parse(args.treeUri))
            if (root == null || !root.isDirectory) {
                invoke.reject("无法访问该文件夹")
                return
            }
            var target: DocumentFile? = root
            for (seg in args.relPath.split("/")) {
                target = target?.findFile(seg)
                if (target == null) break
            }
            val doc = target
            if (doc == null || !doc.isFile) {
                invoke.reject("文件不存在: ${args.relPath}")
                return
            }
            val dir = File(activity.cacheDir, "folder_upload")
            dir.mkdirs()
            val outFile = File(dir, UUID.randomUUID().toString())
            val copied = activity.contentResolver.openInputStream(doc.uri)?.use { input ->
                outFile.outputStream().use { output -> input.copyTo(output) }
            }
            if (copied == null) {
                invoke.reject("读取文件失败: ${args.relPath}")
                return
            }
            val obj = JSObject()
            obj.put("path", outFile.absolutePath)
            obj.put("size", outFile.length())
            invoke.resolve(obj)
        } catch (ex: Exception) {
            invoke.reject(ex.message ?: "准备文件失败")
        }
    }
}
