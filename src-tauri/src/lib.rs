mod download;
mod mediastore;
mod discovery;

use download::{DownloadManager, execute_download};
use std::sync::Arc;
use tauri::Manager;

#[tauri::command]
async fn download_start(
    url: String,
    file_name: String,
    task_id: String,
    file_type: Option<String>,
    app: tauri::AppHandle,
    state: tauri::State<'_, Arc<DownloadManager>>,
) -> Result<String, String> {
    let cache_dir = app.path().cache_dir()
        .map_err(|e| format!("获取缓存目录失败: {}", e))?;

    let save_dir = cache_dir.join("downloads");
    std::fs::create_dir_all(&save_dir)
        .map_err(|e| format!("创建下载目录失败: {}", e))?;

    let save_path = save_dir.join(&file_name);
    let save_path_str = save_path.to_string_lossy().to_string();

    let manager = state.inner().clone();
    let task = manager.register(task_id.clone()).await;
    let task_id_clone = task_id.clone();
    let app_clone = app.clone();
    let manager_clone = manager.clone();
    let file_type_clone = file_type.unwrap_or_else(|| "other".to_string());
    let file_name_clone = file_name.clone();

    tokio::spawn(async move {
        execute_download(
            url,
            save_path_str,
            task_id_clone,
            task,
            app_clone,
            manager_clone,
            file_name_clone,
            file_type_clone,
        ).await;
    });

    Ok(save_dir.to_string_lossy().to_string())
}

#[tauri::command]
async fn download_pause(task_id: String, state: tauri::State<'_, Arc<DownloadManager>>) -> Result<(), String> {
    state.pause(&task_id).await;
    Ok(())
}

#[tauri::command]
async fn download_resume(task_id: String, state: tauri::State<'_, Arc<DownloadManager>>) -> Result<(), String> {
    state.resume(&task_id).await;
    Ok(())
}

#[tauri::command]
async fn download_cancel(task_id: String, state: tauri::State<'_, Arc<DownloadManager>>) -> Result<(), String> {
    state.cancel(&task_id).await;
    Ok(())
}

#[tauri::command]
fn exit_app(app: tauri::AppHandle) {
    app.exit(0);
}

#[tauri::command]
async fn open_file(path: String, app: tauri::AppHandle) -> Result<(), String> {
    #[cfg(target_os = "android")]
    {
        if let Some(media_store) = app.try_state::<mediastore::MediaStore<tauri::Wry>>() {
            media_store.open_file(&path)
        } else {
            Err("MediaStore plugin not available".to_string())
        }
    }
    #[cfg(not(target_os = "android"))]
    {
        open::that(&path).map_err(|e| format!("打开文件失败: {}", e))
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(mediastore::init())
        .manage(Arc::new(DownloadManager::new()))
        .invoke_handler(tauri::generate_handler![
            download_start,
            download_pause,
            download_resume,
            download_cancel,
            exit_app,
            open_file,
            discovery::discover_servers,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
