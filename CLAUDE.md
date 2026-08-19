# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 项目概述

Tauri v2 + React + Bun 的 Android 文件分享应用，作为 PC 端 file-share（`F:\wz\claude\file-share`）的纯客户端，通过 HTTP API 对接。

- `src/features/connection/` — 连接管理、心跳、服务端在线监测（`ping_server` TCP 探测）
- `src/features/files/` — 文件浏览/操作
- `src/features/transfer/` — 传输任务（单文件 + 文件夹聚合任务，详见 `doc/gotchas.md`）
- `src-tauri/src/` — 下载管理（.part 断点续传）、上传管理（4MB 分片）、SAF 文件夹插件、局域网发现

服务端 API 对接文档在 PC 端仓库 `doc/mobile/` 下。

## 常用命令

```bash
bun run tauri android dev          # 开发模式（需先启动模拟器）
bun run tauri android build --apk --debug  # 构建调试 APK
bun run tauri android build --apk          # 构建发布 APK
```

## Android 构建配置

项目已做以下兼容性修复（Windows 环境）：
- Gradle 8.10.2 + AGP 8.7.3（降级避免兼容问题）
- JVM 1024m、关闭并行、开启缓存
- NDK abiFilters 限 x86_64（真机改为 arm64-v8a）
- Release 使用 debug keystore 签名
- 禁用 NullSafeMutableLiveData lint

配置文件均在 `src-tauri/gen/android/` 下。

## 技术栈

- 前端：React 19 + TypeScript + Vite 7
- 后端：Tauri v2 (Rust)
- 包管理：Bun
