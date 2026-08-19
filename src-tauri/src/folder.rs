use serde::{Deserialize, Serialize};
use tauri::{Manager, Runtime};

#[cfg(target_os = "android")]
use tauri::plugin::PluginHandle;

#[cfg(target_os = "android")]
const PLUGIN_IDENTIFIER: &str = "com.administrator.file_share";

/// 文件夹传输插件句柄（SAF 选目录 / 遍历 / 拷贝缓存），供 Rust 命令调用 Kotlin 实现。
/// 注意：JS 不直接调 `plugin:folder|...`（自定义插件无 ACL 权限声明会被拒绝），
/// 一律走 lib.rs 中的 #[tauri::command] 桥接。
pub struct FolderPlugin<R: Runtime> {
    #[cfg(target_os = "android")]
    handle: PluginHandle<R>,
    #[cfg(not(target_os = "android"))]
    _marker: std::marker::PhantomData<fn() -> R>,
}

#[derive(Serialize, Deserialize)]
pub struct PickResult {
    #[serde(rename = "treeUri")]
    pub tree_uri: String,
    pub name: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct TreeArgs {
    tree_uri: String,
}

#[derive(Serialize, Deserialize)]
pub struct FolderEntry {
    #[serde(rename = "relPath")]
    pub rel_path: String,
    pub name: String,
    pub size: u64,
    #[serde(rename = "isDir")]
    pub is_dir: bool,
}

#[derive(Serialize, Deserialize)]
pub struct ListResult {
    pub entries: Vec<FolderEntry>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct PrepareArgs {
    tree_uri: String,
    rel_path: String,
}

#[derive(Serialize, Deserialize)]
pub struct PrepareResult {
    pub path: String,
    pub size: u64,
}

fn decode<T: for<'de> Deserialize<'de>>(value: serde_json::Value) -> Result<T, String> {
    serde_json::from_value(value).map_err(|e| format!("解析插件返回失败: {}", e))
}

impl<R: Runtime> FolderPlugin<R> {
    #[cfg(target_os = "android")]
    pub fn pick_folder(&self) -> Result<PickResult, String> {
        let value: serde_json::Value = self
            .handle
            .run_mobile_plugin("pickFolder", serde_json::json!({}))
            .map_err(|e| format!("{}", e))?;
        decode(value)
    }

    #[cfg(not(target_os = "android"))]
    pub fn pick_folder(&self) -> Result<PickResult, String> {
        Err("仅支持 Android".to_string())
    }

    #[cfg(target_os = "android")]
    pub fn list_files(&self, tree_uri: &str) -> Result<ListResult, String> {
        let value: serde_json::Value = self
            .handle
            .run_mobile_plugin("listFiles", TreeArgs { tree_uri: tree_uri.to_string() })
            .map_err(|e| format!("{}", e))?;
        decode(value)
    }

    #[cfg(not(target_os = "android"))]
    pub fn list_files(&self, _tree_uri: &str) -> Result<ListResult, String> {
        Err("仅支持 Android".to_string())
    }

    #[cfg(target_os = "android")]
    pub fn prepare_file(&self, tree_uri: &str, rel_path: &str) -> Result<PrepareResult, String> {
        let value: serde_json::Value = self
            .handle
            .run_mobile_plugin("prepareFile", PrepareArgs {
                tree_uri: tree_uri.to_string(),
                rel_path: rel_path.to_string(),
            })
            .map_err(|e| format!("{}", e))?;
        decode(value)
    }

    #[cfg(not(target_os = "android"))]
    pub fn prepare_file(&self, _tree_uri: &str, _rel_path: &str) -> Result<PrepareResult, String> {
        Err("仅支持 Android".to_string())
    }
}

pub fn init<R: Runtime>() -> tauri::plugin::TauriPlugin<R> {
    tauri::plugin::Builder::new("folder")
        .setup(|app, api| {
            #[cfg(target_os = "android")]
            {
                let handle = api.register_android_plugin(PLUGIN_IDENTIFIER, "FolderPlugin")?;
                app.manage(FolderPlugin::<R> { handle });
            }
            #[cfg(not(target_os = "android"))]
            {
                let _ = api;
                app.manage(FolderPlugin::<R> {
                    _marker: std::marker::PhantomData,
                });
            }
            Ok(())
        })
        .build()
}
