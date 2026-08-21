use serde::{Deserialize, Serialize};
use tauri::{Manager, Runtime};
#[cfg(target_os = "android")]
use tauri::plugin::PluginHandle;

#[derive(Serialize)]
#[allow(dead_code)]
struct EmptyArgs {}

#[derive(Serialize)]
#[allow(dead_code)]
struct VolumeArgs {
    volume: f64,
}

#[derive(Serialize)]
#[allow(dead_code)]
struct OrientationArgs {
    mode: String,
}

#[derive(Serialize)]
#[allow(dead_code)]
struct KeepScreenOnArgs {
    on: bool,
}

#[derive(Serialize)]
#[allow(dead_code)]
struct ExternalPlayerArgs {
    url: String,
    #[serde(rename = "mimeType")]
    mime_type: String,
}

#[derive(Deserialize)]
#[allow(dead_code)]
pub struct VolumeResult {
    pub volume: f64,
}

pub struct Player<R: Runtime> {
    #[cfg(target_os = "android")]
    handle: PluginHandle<R>,
    #[cfg(not(target_os = "android"))]
    _marker: std::marker::PhantomData<fn() -> R>,
}

impl<R: Runtime> Player<R> {
    pub fn get_volume(&self) -> Result<f64, String> {
        #[cfg(target_os = "android")]
        {
            let result: VolumeResult = self
                .handle
                .run_mobile_plugin("getVolume", EmptyArgs {})
                .map_err(|e| format!("获取音量失败: {}", e))?;
            Ok(result.volume)
        }
        #[cfg(not(target_os = "android"))]
        {
            Ok(1.0)
        }
    }

    pub fn set_volume(&self, volume: f64) -> Result<f64, String> {
        #[cfg(target_os = "android")]
        {
            let result: VolumeResult = self
                .handle
                .run_mobile_plugin("setVolume", VolumeArgs { volume })
                .map_err(|e| format!("设置音量失败: {}", e))?;
            Ok(result.volume)
        }
        #[cfg(not(target_os = "android"))]
        {
            Ok(volume)
        }
    }

    pub fn set_orientation(&self, mode: &str) -> Result<(), String> {
        #[cfg(target_os = "android")]
        {
            let _: serde_json::Value = self
                .handle
                .run_mobile_plugin(
                    "setOrientation",
                    OrientationArgs {
                        mode: mode.to_string(),
                    },
                )
                .map_err(|e| format!("设置屏幕方向失败: {}", e))?;
            Ok(())
        }
        #[cfg(not(target_os = "android"))]
        {
            let _ = mode;
            Ok(())
        }
    }

    pub fn keep_screen_on(&self, on: bool) -> Result<(), String> {
        #[cfg(target_os = "android")]
        {
            let _: serde_json::Value = self
                .handle
                .run_mobile_plugin("keepScreenOn", KeepScreenOnArgs { on })
                .map_err(|e| format!("设置屏幕常亮失败: {}", e))?;
            Ok(())
        }
        #[cfg(not(target_os = "android"))]
        {
            let _ = on;
            Ok(())
        }
    }

    pub fn open_external_player(&self, url: &str, mime_type: &str) -> Result<(), String> {
        #[cfg(target_os = "android")]
        {
            let _: serde_json::Value = self
                .handle
                .run_mobile_plugin(
                    "openExternalPlayer",
                    ExternalPlayerArgs {
                        url: url.to_string(),
                        mime_type: mime_type.to_string(),
                    },
                )
                .map_err(|e| format!("{}", e))?;
            Ok(())
        }
        #[cfg(not(target_os = "android"))]
        {
            let _ = mime_type;
            open::that(url).map_err(|e| format!("打开失败: {}", e))
        }
    }
}

#[cfg(target_os = "android")]
const PLUGIN_IDENTIFIER: &str = "com.administrator.file_share";

pub fn init<R: Runtime>() -> tauri::plugin::TauriPlugin<R> {
    tauri::plugin::Builder::new("player")
        .setup(|app, api| {
            #[cfg(target_os = "android")]
            {
                let handle = api.register_android_plugin(PLUGIN_IDENTIFIER, "PlayerPlugin")?;
                app.manage(Player::<R> { handle });
            }
            #[cfg(not(target_os = "android"))]
            {
                let _ = api;
                app.manage(Player::<R> {
                    _marker: std::marker::PhantomData,
                });
            }
            Ok(())
        })
        .build()
}
