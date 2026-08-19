use std::collections::HashMap;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use tokio::sync::Mutex;
use tauri::Emitter;

/// 文件夹上传的子任务句柄（按 taskId 取消）
pub struct UploadTask {
    pub cancelled: AtomicBool,
}

pub struct UploadManager {
    tasks: Mutex<HashMap<String, Arc<UploadTask>>>,
}

impl UploadManager {
    pub fn new() -> Self {
        Self { tasks: Mutex::new(HashMap::new()) }
    }

    pub async fn register(&self, task_id: String) -> Arc<UploadTask> {
        let task = Arc::new(UploadTask { cancelled: AtomicBool::new(false) });
        self.tasks.lock().await.insert(task_id, task.clone());
        task
    }

    pub async fn cancel(&self, task_id: &str) -> bool {
        if let Some(task) = self.tasks.lock().await.get(task_id) {
            task.cancelled.store(true, Ordering::Relaxed);
            true
        } else {
            false
        }
    }

    pub async fn remove(&self, task_id: &str) {
        self.tasks.lock().await.remove(task_id);
    }
}

const CHUNK_SIZE: usize = 4 * 1024 * 1024; // 4MB，与服务端分片上传约定一致

/// 执行单文件上传（小文件单次 / 大文件 4MB 分片），全程阻塞直至完成。
/// 通过 `upload-progress` 事件上报进度（200ms 节流）；取消时返回 Err("已取消")。
/// 无论成败，结束后删除缓存文件。
pub async fn execute_upload(
    url: String,
    token: String,
    file_path: String,
    file_name: String,
    task_id: String,
    task: Arc<UploadTask>,
    app: tauri::AppHandle,
) -> Result<(), String> {
    use tokio::io::AsyncReadExt;

    let result = async {
        let meta = tokio::fs::metadata(&file_path).await
            .map_err(|e| format!("读取文件失败: {}", e))?;
        let total = meta.len();
        let mut file = tokio::fs::File::open(&file_path).await
            .map_err(|e| format!("打开文件失败: {}", e))?;

        let client = reqwest::Client::new();
        let total_chunks: u64 = if total == 0 { 1 } else { total.div_ceil(CHUNK_SIZE as u64) };
        let chunked = total_chunks > 1;

        let _ = app.emit("upload-progress", serde_json::json!({
            "taskId": &task_id,
            "totalBytes": total,
            "transferredBytes": 0u64,
        }));

        let mut transferred: u64 = 0;
        let mut last_emit = std::time::Instant::now();

        for i in 0..total_chunks {
            if task.cancelled.load(Ordering::Relaxed) {
                return Err("已取消".to_string());
            }

            let want = if chunked {
                std::cmp::min(CHUNK_SIZE as u64, total - i * CHUNK_SIZE as u64) as usize
            } else {
                total as usize
            };
            let mut buf = vec![0u8; want];
            file.read_exact(&mut buf).await
                .map_err(|e| format!("读取文件失败: {}", e))?;

            let chunk_url = if chunked {
                format!("{}&chunk={}&chunks={}", url, i, total_chunks)
            } else {
                url.clone()
            };

            let part = reqwest::multipart::Part::bytes(buf).file_name(file_name.clone());
            let form = reqwest::multipart::Form::new().part("file", part);
            let resp = client
                .post(&chunk_url)
                .header("Authorization", format!("Bearer {}", token))
                .multipart(form)
                .send()
                .await
                .map_err(|e| format!("上传请求失败: {}", e))?;

            let status = resp.status();
            if !status.is_success() {
                let code = status.as_u16();
                let body = resp.text().await.unwrap_or_default();
                let msg = if body.is_empty() { format!("上传失败: HTTP {}", code) } else { body };
                return Err(msg);
            }

            transferred += want as u64;
            if last_emit.elapsed().as_millis() >= 200 || transferred == total {
                let _ = app.emit("upload-progress", serde_json::json!({
                    "taskId": &task_id,
                    "totalBytes": total,
                    "transferredBytes": transferred,
                }));
                last_emit = std::time::Instant::now();
            }
        }

        Ok(())
    }.await;

    // 上传用的缓存副本无论成败都清理
    let _ = tokio::fs::remove_file(&file_path).await;
    result
}
