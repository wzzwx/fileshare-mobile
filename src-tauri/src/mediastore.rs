use serde::{Deserialize, Serialize};
use tauri::{Manager, Runtime};
#[cfg(target_os = "android")]
use tauri::plugin::PluginHandle;

#[derive(Serialize)]
#[allow(dead_code)]
struct SaveFileArgs {
    #[serde(rename = "srcPath")]
    src_path: String,
    #[serde(rename = "fileName")]
    file_name: String,
    #[serde(rename = "fileType")]
    file_type: String,
}

#[derive(Serialize)]
#[allow(dead_code)]
struct OpenFileArgs {
    uri: String,
}

#[derive(Deserialize)]
#[allow(dead_code)]
pub struct SaveFileResult {
    pub path: String,
}

pub struct MediaStore<R: Runtime> {
    #[cfg(target_os = "android")]
    handle: PluginHandle<R>,
    #[cfg(not(target_os = "android"))]
    _marker: std::marker::PhantomData<fn() -> R>,
}

impl<R: Runtime> MediaStore<R> {
    pub fn save_file(
        &self,
        src_path: &str,
        file_name: &str,
        file_type: &str,
    ) -> Result<String, String> {
        #[cfg(target_os = "android")]
        {
            let result: SaveFileResult = self
                .handle
                .run_mobile_plugin(
                    "saveFile",
                    SaveFileArgs {
                        src_path: src_path.to_string(),
                        file_name: file_name.to_string(),
                        file_type: file_type.to_string(),
                    },
                )
                .map_err(|e| format!("MediaStore save failed: {}", e))?;
            Ok(result.path)
        }
        #[cfg(not(target_os = "android"))]
        {
            let _ = (src_path, file_name, file_type);
            Ok(src_path.to_string())
        }
    }

    pub fn open_file(&self, uri: &str) -> Result<(), String> {
        #[cfg(target_os = "android")]
        {
            let _: serde_json::Value = self
                .handle
                .run_mobile_plugin(
                    "openFile",
                    OpenFileArgs {
                        uri: uri.to_string(),
                    },
                )
                .map_err(|e| format!("打开文件失败: {}", e))?;
            Ok(())
        }
        #[cfg(not(target_os = "android"))]
        {
            let _ = uri;
            Err("not supported on this platform".to_string())
        }
    }
}

#[cfg(target_os = "android")]
const PLUGIN_IDENTIFIER: &str = "com.administrator.file_share";

pub fn init<R: Runtime>() -> tauri::plugin::TauriPlugin<R> {
    tauri::plugin::Builder::new("mediastore")
        .setup(|app, api| {
            #[cfg(target_os = "android")]
            {
                let handle = api.register_android_plugin(PLUGIN_IDENTIFIER, "MediaStorePlugin")?;
                app.manage(MediaStore::<R> { handle });
            }
            #[cfg(not(target_os = "android"))]
            {
                let _ = api;
                app.manage(MediaStore::<R> {
                    _marker: std::marker::PhantomData,
                });
            }
            Ok(())
        })
        .build()
}
