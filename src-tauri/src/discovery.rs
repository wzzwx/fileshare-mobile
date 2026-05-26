use serde::Serialize;
use std::collections::HashMap;
use std::net::UdpSocket;
use std::time::{Duration, Instant};

const DISCOVERY_PORT: u16 = 39517;
const DISCOVERY_MAGIC: &[u8] = b"FILESHARE_DISCOVER";
const RECV_TIMEOUT: Duration = Duration::from_millis(500);
const TOTAL_TIMEOUT: Duration = Duration::from_millis(2000);

#[derive(Debug, Clone, Serialize)]
pub struct DiscoverResult {
    pub name: String,
    pub address: String,
    pub os: String,
}

#[tauri::command]
pub async fn discover_servers() -> Result<Vec<DiscoverResult>, String> {
    tokio::task::spawn_blocking(|| {
        let socket = UdpSocket::bind("0.0.0.0:0")
            .map_err(|e| format!("创建 socket 失败: {}", e))?;
        socket
            .set_broadcast(true)
            .map_err(|e| format!("设置广播失败: {}", e))?;
        socket
            .set_read_timeout(Some(RECV_TIMEOUT))
            .map_err(|e| format!("设置超时失败: {}", e))?;

        socket
            .send_to(DISCOVERY_MAGIC, format!("255.255.255.255:{}", DISCOVERY_PORT))
            .map_err(|e| format!("发送广播失败: {}", e))?;

        let deadline = Instant::now() + TOTAL_TIMEOUT;
        let mut buf = [0u8; 4096];
        let mut results: HashMap<String, DiscoverResult> = HashMap::new();

        while Instant::now() < deadline {
            match socket.recv_from(&mut buf) {
                Ok((len, _addr)) => {
                    let payload = &buf[..len];
                    if let Ok(json) = serde_json::from_slice::<serde_json::Value>(payload) {
                        if let (Some(name), Some(address), Some(os)) = (
                            json.get("name").and_then(|v| v.as_str()),
                            json.get("address").and_then(|v| v.as_str()),
                            json.get("os").and_then(|v| v.as_str()),
                        ) {
                            results.entry(address.to_string()).or_insert(DiscoverResult {
                                name: name.to_string(),
                                address: address.to_string(),
                                os: os.to_string(),
                            });
                        }
                    }
                }
                Err(_) => continue,
            }
        }

        Ok(results.into_values().collect())
    })
    .await
    .map_err(|e| format!("任务执行失败: {}", e))?
}
