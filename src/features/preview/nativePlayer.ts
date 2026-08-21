import { invoke } from '@tauri-apps/api/core';

/** 原生播放器能力（Android PlayerPlugin 提供，桌面端为降级实现） */

/** 获取系统媒体音量，返回 0~1 */
export const nativeGetVolume = () => invoke<number>('get_volume');

/** 设置系统媒体音量（0~1），返回实际音量 */
export const nativeSetVolume = (volume: number) => invoke<number>('set_volume', { volume });

/** 请求屏幕方向（全屏播放用） */
export const nativeSetOrientation = (mode: 'landscape' | 'portrait' | 'unspecified') =>
  invoke<void>('set_orientation', { mode });

/** 播放视频时保持屏幕常亮 */
export const nativeKeepScreenOn = (on: boolean) => invoke<void>('keep_screen_on', { on });

/** 调起系统外部播放器（用于 WebView 不支持的格式，如 mkv/avi） */
export const nativeOpenExternalPlayer = (url: string, mimeType: string) =>
  invoke<void>('open_external_player', { url, mimeType });
