mod download;
mod mediastore;
mod discovery;
mod folder;
mod player;
mod upload;

use download::{DownloadManager, execute_download};
use upload::UploadManager;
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

/// 文件夹上传：上传缓存目录中的单个文件，阻塞至完成
#[tauri::command]
async fn folder_upload_file(
    url: String,
    token: String,
    file_path: String,
    file_name: String,
    task_id: String,
    app: tauri::AppHandle,
    state: tauri::State<'_, Arc<UploadManager>>,
) -> Result<(), String> {
    let manager = state.inner().clone();
    let task = manager.register(task_id.clone()).await;
    let result = upload::execute_upload(
        url,
        token,
        file_path,
        file_name,
        task_id.clone(),
        task,
        app,
    ).await;
    manager.remove(&task_id).await;
    result
}

#[tauri::command]
async fn folder_upload_cancel(
    task_id: String,
    state: tauri::State<'_, Arc<UploadManager>>,
) -> Result<(), String> {
    state.cancel(&task_id).await;
    Ok(())
}

/// SAF 选择文件夹（阻塞至用户选择/取消）
#[tauri::command]
async fn folder_pick(app: tauri::AppHandle) -> Result<folder::PickResult, String> {
    let plugin = app
        .try_state::<folder::FolderPlugin<tauri::Wry>>()
        .ok_or("folder 插件不可用")?;
    plugin.pick_folder()
}

/// 递归遍历 SAF 目录树
#[tauri::command]
async fn folder_list_files(app: tauri::AppHandle, tree_uri: String) -> Result<folder::ListResult, String> {
    let plugin = app
        .try_state::<folder::FolderPlugin<tauri::Wry>>()
        .ok_or("folder 插件不可用")?;
    plugin.list_files(&tree_uri)
}

/// 把 SAF 文档拷贝到应用缓存，返回 {path, size}
#[tauri::command]
async fn folder_prepare_file(
    app: tauri::AppHandle,
    tree_uri: String,
    rel_path: String,
) -> Result<folder::PrepareResult, String> {
    let plugin = app
        .try_state::<folder::FolderPlugin<tauri::Wry>>()
        .ok_or("folder 插件不可用")?;
    plugin.prepare_file(&tree_uri, &rel_path)
}

/// 检测远程服务器端口是否在线（TCP connect，2秒超时）
#[tauri::command]
async fn ping_server(address: String) -> Result<bool, String> {
    use tokio::net::TcpStream;
    match tokio::time::timeout(
        std::time::Duration::from_secs(2),
        TcpStream::connect(&address),
    ).await {
        Ok(Ok(_)) => Ok(true),
        _ => Ok(false),
    }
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

/// 获取系统媒体音量（0~1）
#[tauri::command]
async fn get_volume(app: tauri::AppHandle) -> Result<f64, String> {
    let plugin = app
        .try_state::<player::Player<tauri::Wry>>()
        .ok_or("player 插件不可用")?;
    plugin.get_volume()
}

/// 设置系统媒体音量（0~1），返回实际音量
#[tauri::command]
async fn set_volume(app: tauri::AppHandle, volume: f64) -> Result<f64, String> {
    let plugin = app
        .try_state::<player::Player<tauri::Wry>>()
        .ok_or("player 插件不可用")?;
    plugin.set_volume(volume)
}

/// 请求屏幕方向：landscape / portrait / unspecified
#[tauri::command]
async fn set_orientation(app: tauri::AppHandle, mode: String) -> Result<(), String> {
    let plugin = app
        .try_state::<player::Player<tauri::Wry>>()
        .ok_or("player 插件不可用")?;
    plugin.set_orientation(&mode)
}

/// 播放视频时保持屏幕常亮
#[tauri::command]
async fn keep_screen_on(app: tauri::AppHandle, on: bool) -> Result<(), String> {
    let plugin = app
        .try_state::<player::Player<tauri::Wry>>()
        .ok_or("player 插件不可用")?;
    plugin.keep_screen_on(on)
}

/// 调起系统外部播放器（WebView 不支持的格式走这里）
#[tauri::command]
async fn open_external_player(app: tauri::AppHandle, url: String, mime_type: String) -> Result<(), String> {
    let plugin = app
        .try_state::<player::Player<tauri::Wry>>()
        .ok_or("player 插件不可用")?;
    plugin.open_external_player(&url, &mime_type)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(mediastore::init())
        .plugin(folder::init())
        .plugin(player::init())
        .manage(Arc::new(DownloadManager::new()))
        .manage(Arc::new(UploadManager::new()))
        .invoke_handler(tauri::generate_handler![
            download_start,
            download_pause,
            download_resume,
            download_cancel,
            exit_app,
            ping_server,
            folder_upload_file,
            folder_upload_cancel,
            folder_pick,
            folder_list_files,
            folder_prepare_file,
            open_file,
            get_volume,
            set_volume,
            set_orientation,
            keep_screen_on,
            open_external_player,
            discovery::discover_servers,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
