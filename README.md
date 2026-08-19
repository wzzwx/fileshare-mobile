# file-share（Android 客户端）

Tauri v2 + React + Bun 的局域网文件分享 Android 客户端。作为 PC 端 file-share 的纯客户端，通过 HTTP API 对接服务端（认证 / 心跳 / 文件操作 / 分片上传 / Range 下载）。

## 功能

- 连接管理：局域网服务发现（UDP）、连接保存、心跳在线维持、服务端在线状态监测（TCP 探测，15s 轮询）
- 文件浏览：多共享切换、目录导航、预览（图片/视频/文本）、重命名/复制/移动/删除/新建文件夹
- 上传：多文件、拍照/相册、**文件夹上传**（SAF 选目录，递归遍历，并发 3，空目录保留）
- 下载：单文件/多文件、**文件夹下载**（递归展开，`.part` + Range 断点续传，落盘公共目录 `Download/file-share/` 保留目录结构）
- 传输列表：聚合文件夹任务（折叠子任务、字节级进度、x/y 文件计数、失败列表），文件夹级暂停/取消/重试（只补失败文件）

服务端 API 对接文档在 PC 端仓库 `doc/mobile/` 下。

## 开发

```bash
bun install
bun run tauri android dev          # 开发模式（需先启动模拟器）
bun run tauri android build --apk --debug  # 构建调试 APK（输出见 src-tauri/gen/android/app/build/outputs/apk/）
bun run tauri android build --apk          # 构建发布 APK
bunx tsc --noEmit                  # 前端类型检查
cargo check                        # src-tauri 下 Rust 编译检查
```

## 目录结构

- `src/features/connection/` — 连接管理、心跳、服务端在线监测
- `src/features/files/` — 文件浏览与操作
- `src/features/preview/` — 文件预览
- `src/features/transfer/` — 传输任务 store 与编排（`folderUpload.ts` / `folderDownload.ts` 为模块级单例）
- `src-tauri/src/` — Rust：下载/上传管理器（`download.rs` / `upload.rs`）、SAF 桥接（`folder.rs` + Kotlin `FolderPlugin`）、MediaStore 保存（`mediastore.rs` + Kotlin `MediaStorePlugin`）、UDP 发现（`discovery.rs`）

## 踩坑记录

见 `doc/gotchas.md`（接入 SAF、插件 ACL、MediaStore 子目录、聚合任务编排等）。改动相关约定时请同步更新。
