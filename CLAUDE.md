# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 项目概述

Tauri v2 + React + Bun 的 Android 文件分享应用，尚处于初始化阶段。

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
