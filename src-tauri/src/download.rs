use std::collections::HashMap;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use tokio::sync::Mutex;
use tauri::{Emitter, Manager};

use crate::mediastore::MediaStore;

pub struct DownloadTask {
    pub cancelled: AtomicBool,
    pub paused: Arc<tokio::sync::Notify>,
    pub is_paused: AtomicBool,
    pub transferred: AtomicU64,
    pub total: AtomicU64,
}

pub struct DownloadManager {
    tasks: Mutex<HashMap<String, Arc<DownloadTask>>>,
}

impl DownloadManager {
    pub fn new() -> Self {
        Self { tasks: Mutex::new(HashMap::new()) }
    }

    pub async fn register(&self, task_id: String) -> Arc<DownloadTask> {
        let task = Arc::new(DownloadTask {
            cancelled: AtomicBool::new(false),
            paused: Arc::new(tokio::sync::Notify::new()),
            is_paused: AtomicBool::new(false),
            transferred: AtomicU64::new(0),
            total: AtomicU64::new(0),
        });
        self.tasks.lock().await.insert(task_id, task.clone());
        task
    }

    pub async fn cancel(&self, task_id: &str) -> bool {
        if let Some(task) = self.tasks.lock().await.get(task_id) {
            task.cancelled.store(true, Ordering::Relaxed);
            if task.is_paused.load(Ordering::Relaxed) {
                task.paused.notify_one();
            }
            true
        } else {
            false
        }
    }

    pub async fn pause(&self, task_id: &str) -> bool {
        if let Some(task) = self.tasks.lock().await.get(task_id) {
            task.is_paused.store(true, Ordering::Relaxed);
            true
        } else {
            false
        }
    }

    pub async fn resume(&self, task_id: &str) -> bool {
        if let Some(task) = self.tasks.lock().await.get(task_id) {
            task.is_paused.store(false, Ordering::Relaxed);
            task.paused.notify_one();
            true
        } else {
            false
        }
    }

    pub async fn remove(&self, task_id: &str) {
        self.tasks.lock().await.remove(task_id);
    }
}

pub async fn execute_download(
    url: String,
    save_path: String,
    task_id: String,
    task: Arc<DownloadTask>,
    app: tauri::AppHandle,
    manager: Arc<DownloadManager>,
    file_name: String,
    file_type: String,
) {
    use tokio::io::AsyncWriteExt;
    use futures::StreamExt;

    let result = async {
        let client = reqwest::Client::new();

        let part_path = format!("{}.part", &save_path);
        let already_downloaded = tokio::fs::metadata(&part_path).await.map(|m| m.len()).unwrap_or(0);

        let mut req = client.get(&url);
        if already_downloaded > 0 {
            req = req.header("Range", format!("bytes={}-", already_downloaded));
        }

        let resp = req.send().await.map_err(|e| format!("下载请求失败: {}", e))?;

        if !resp.status().is_success() && resp.status().as_u16() != 206 {
            return Err(format!("下载失败: HTTP {}", resp.status()));
        }

        let is_partial = resp.status().as_u16() == 206;
        let content_length = resp.content_length().unwrap_or(0);
        let total = if is_partial { already_downloaded + content_length } else { content_length };

        task.total.store(total, Ordering::Relaxed);
        task.transferred.store(already_downloaded, Ordering::Relaxed);

        let _ = app.emit("download-progress", serde_json::json!({
            "taskId": &task_id,
            "totalBytes": total,
            "transferredBytes": already_downloaded,
        }));

        let mut file = if already_downloaded > 0 && is_partial {
            tokio::fs::OpenOptions::new().append(true).open(&part_path).await
                .map_err(|e| format!("打开临时文件失败: {}", e))?
        } else {
            if let Some(parent) = std::path::Path::new(&part_path).parent() {
                tokio::fs::create_dir_all(parent).await.ok();
            }
            tokio::fs::File::create(&part_path).await
                .map_err(|e| format!("创建文件失败: {}", e))?
        };

        let mut stream = resp.bytes_stream();
        let mut transferred = already_downloaded;
        let mut last_emit = std::time::Instant::now();

        let pause_notify = task.paused.clone();

        loop {
            if task.cancelled.load(Ordering::Relaxed) {
                file.flush().await.ok();
                return Err("已取消".into());
            }

            if task.is_paused.load(Ordering::Relaxed) {
                file.flush().await.ok();
                let _ = app.emit("download-status", serde_json::json!({
                    "taskId": &task_id,
                    "status": "paused",
                }));
                pause_notify.notified().await;
                if task.cancelled.load(Ordering::Relaxed) {
                    return Err("已取消".into());
                }
                let _ = app.emit("download-status", serde_json::json!({
                    "taskId": &task_id,
                    "status": "active",
                }));
                continue;
            }

            tokio::select! {
                chunk_result = stream.next() => {
                    match chunk_result {
                        Some(Ok(chunk)) => {
                            file.write_all(&chunk).await
                                .map_err(|e| format!("写入文件失败: {}", e))?;
                            transferred += chunk.len() as u64;
                            task.transferred.store(transferred, Ordering::Relaxed);

                            if last_emit.elapsed().as_millis() >= 200 || transferred == total {
                                let _ = app.emit("download-progress", serde_json::json!({
                                    "taskId": &task_id,
                                    "totalBytes": total,
                                    "transferredBytes": transferred,
                                }));
                                last_emit = std::time::Instant::now();
                            }
                        }
                        Some(Err(e)) => {
                            file.flush().await.ok();
                            return Err(format!("读取数据失败: {}", e));
                        }
                        None => break,
                    }
                }
                _ = pause_notify.notified() => {
                    continue;
                }
            }
        }

        file.flush().await.map_err(|e| format!("刷新文件失败: {}", e))?;
        drop(file);
        tokio::fs::rename(&part_path, &save_path).await
            .map_err(|e| format!("重命名文件失败: {}", e))?;

        // Move from cache to public media directory via MediaStore
        if let Some(media_store) = app.try_state::<MediaStore<tauri::Wry>>() {
            match media_store.save_file(&save_path, &file_name, &file_type) {
                Ok(public_path) => {
                    let _ = app.emit("download-saved", serde_json::json!({
                        "taskId": &task_id,
                        "publicPath": public_path,
                    }));
                }
                Err(e) => {
                    let _ = app.emit("download-status", serde_json::json!({
                        "taskId": &task_id,
                        "status": "completed",
                        "warning": format!("文件已下载但保存到公共目录失败: {}", e),
                    }));
                }
            }
        }

        Ok(())
    }.await;

    match &result {
        Ok(()) => {
            let _ = app.emit("download-status", serde_json::json!({
                "taskId": &task_id,
                "status": "completed",
            }));
        }
        Err(e) => {
            let _ = app.emit("download-status", serde_json::json!({
                "taskId": &task_id,
                "status": "failed",
                "error": e,
            }));
        }
    }

    manager.remove(&task_id).await;
}
