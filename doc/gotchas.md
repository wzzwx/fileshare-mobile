# 易错点

踩过的坑，按根本原因归类。

---

## Tauri v2：JS invoke 参数必须 camelCase

**现象**：Rust command 有参数但前端调用无效果，无报错，返回空。
**根因**：Tauri v2 把 JS camelCase 自动映射到 Rust snake_case。发送 `{ sys_bit }` 不会被识别，必须发 `{ sysBit }`。
**规则**：JS 侧永远用 camelCase，Rust 侧永远用 snake_case，框架负责转换。

---

## Android 交叉编译：reqwest 必须用 rustls-tls

**现象**：`cargo build --target x86_64-linux-android` 报错 `Could not find directory of OpenSSL installation`。
**根因**：native-tls 依赖系统 OpenSSL，Android NDK 交叉编译环境没有 OpenSSL sysroot，pkg-config 也不支持跨平台。
**规则**：Android 构建 reqwest 用 `default-features = false, features = ["rustls-tls"]`，纯 Rust TLS 无系统依赖。

---

## 局域网 HTTP：需配置 network_security_config

**现象**：Android 9+ 上 HTTP 请求失败，报 `CLEARTEXT communication not permitted`。
**根因**：Android 默认禁止明文 HTTP，局域网设备通常没有 HTTPS 证书。
**规则**：`AndroidManifest.xml` 设置 `android:networkSecurityConfig`，对应 XML 允许 cleartext traffic。

---

## Android 返回键：需手动处理 popstate

**现象**：按返回键直接退出应用，而非返回上一页或关闭弹窗。
**根因**：Tauri WebView 默认不拦截系统返回键。
**规则**：顶层组件监听 `popstate`，优先关闭弹窗/退出选择模式，其次返回上一页，最后才允许默认行为。

---

## XHR 上传进度：fetch 无法监听上传进度

**现象**：用 fetch 上传文件时，上传进度回调不触发。
**根因**：fetch API 不提供上传进度事件。
**规则**：需要上传进度必须用 XMLHttpRequest 的 `upload.onprogress`，fetch 仅用于不需要进度的请求。

---

## 长按检测：需防止 contextmenu 和滚动冲突

**现象**：长按文件项时弹出系统菜单或触发滚动，自定义长按菜单无法显示。
**根因**：移动端长按默认触发系统 contextmenu；touchmove 期间不应判定为长按。
**规则**：`touchstart` 计时，`touchmove` 超阈值取消，`touchend` 清计时器；`preventDefault()` 阻止 contextmenu。

---

## Store hook 在条件渲染组件中不触发启动 effect

**现象**：重启后连接态丢失，每次需重新配置。
**根因**：含磁盘加载 effect 的 hook 只在条件渲染组件里调用，组件默认不渲染，effect 从未执行。
**规则**：启动时需运行的 effect 必须放在无条件渲染的顶层组件里。

---

## React StrictMode 导致 useEffect 执行两次

**现象**：开发模式下接口每次启动请求两次。
**根因**：StrictMode 故意 double-invoke effect 检测副作用，生产无此行为。
**规则**：Tauri 应用去掉 `<React.StrictMode>`，副作用检测收益低于干扰成本。

---

## Android 手势返回：History 栈管理不能用 depth 追踪

**现象**：侧滑返回第一次正常回退目录，第二次直接退出 app 回桌面。
**根因**：Tauri v2 在 `TauriActivity` 中 override `handleBackNavigation = false`，**系统返回手势完全不进 WebView**，直接走默认行为退出 Activity。前端的 `popstate` 监听器根本不会被触发，所谓"第一次能后退"只是 WebView 内部消费了某些状态（如键盘、焦点）造成的假象。
**规则**：必须在 `MainActivity` 重新注册 `OnBackPressedCallback`，回调中 `webView.evaluateJavascript("window.dispatchEvent(new Event('android-back'))")` 派发自定义事件给前端，前端监听该事件而不是 `popstate`。返回逻辑全在 JS 里决策，根目录时 invoke 一个 Rust 命令调 `app.exit(0)` 退出。`MainActivity` 通过 override `onWebViewCreate(webView)` 拿到 WebView 引用（`WryActivity` 提供的钩子）。

---

## Android 下载到公共目录：必须用 MediaStore API

**现象**：`app.path().download_dir()` 下载的文件在系统相册/文件管理器中不可见。
**根因**：Tauri 的 `download_dir()` 在 Android 上返回 `Android/data/<pkg>/` 私有目录，该目录被 Scoped Storage 排除在 MediaStore 索引之外。直接写 `/sdcard/Pictures` 等公共路径在 Android 10+ 会被拒绝（`Operation not permitted`）。
**规则**：先下载到 `cache_dir()`，完成后通过 `ContentResolver.insert()` + `MediaStore.Images.Media.EXTERNAL_CONTENT_URI` 等写入公共媒体目录。Android 10+ 用 `IS_PENDING` 标记，写完后置 0；Android 9 以下用 `Environment.getExternalStoragePublicDirectory()` + `MediaScannerConnection.scanFile()`。

---

## Tauri v2 调用 Android 原生代码：用 Plugin 桥接

**现象**：Rust 侧需要调用 Android 特有 API（如 MediaStore），但 Cargo 依赖中无法直接 import Android SDK。
**根因**：Tauri v2 的 Rust 代码编译为 native library（.so），通过 JNI 与 Kotlin 交互，但没有直接的 JNI 调用入口。
**规则**：创建 Tauri Plugin——Kotlin 侧继承 `app.tauri.plugin.Plugin`，方法用 `@Command` 注解，参数类用 `@InvokeArg`；Rust 侧 `tauri::plugin::Builder::new("name").setup()` 中 `api.register_android_plugin(package, class)`，调用时 `PluginHandle.run_mobile_plugin("methodName", args)`。参数经 JSON 序列化传递，Kotlin 用 Jackson `parseArgs` 反序列化。

**注意**：JS 侧不能 `invoke('plugin:name|cmd')` 直调自定义插件——Tauri v2 的 IPC 权限层（`ipc/authority.rs`）会检查 ACL，自定义插件没有权限声明文件，一律拒绝，报 `xxx.cmd not allowed. Plugin not found`。`tauri::plugin::Builder` 也没有声明权限的 API，该 API 属外部插件 crate 的 `tauri-plugin` 构建辅助。App 内自定义插件一律走 `#[tauri::command]` 桥接（JS 调 Rust 命令，Rust 经 `try_state::<Plugin>()` 拿句柄再 `run_mobile_plugin`）。Kotlin 返回的 key 按 Kotlin 侧命名（camelCase），Rust struct 反序列化要 `#[serde(rename)]` 对齐。

---

## Android 打开文件：必须用 content URI + Intent

**现象**：`tauri_plugin_opener` 的 `open_path()` 调用报错"打开失败"，即使传了绝对路径。
**根因**：两层问题。① MediaStore `saveViaMediaStore` 返回 `File(relativePath, fileName).absolutePath`，`relativePath` 是 `"Pictures/file-share"` 这种相对路径，Kotlin `File` 构造器会解析为 `/Pictures/file-share/xxx.jpg` 而非 `/storage/emulated/0/...`，路径本身就是错的。② 即使路径正确，Android 10+ Scoped Storage 下 `open_path()` 走文件路径打开也会被系统拒绝。
**规则**：MediaStore 保存后返回 `itemUri.toString()`（content URI，如 `content://media/external/images/media/123`）。打开时不走 `tauri_plugin_opener`，而是自定义 Kotlin 命令用 `Intent.ACTION_VIEW` + `setDataAndType(uri, mimeType)` + `FLAG_GRANT_READ_URI_PERMISSION`。对旧版 Android 的文件路径则用 `FileProvider.getUriForFile()` 转为 content URI 后再打开。

---

## Android 输入法遮挡：edge-to-edge 下必须手动处理键盘高度

**现象**：`enableEdgeToEdge()` 后键盘弹起遮挡表单，`adjustResize` 不生效。
**根因**：`enableEdgeToEdge()` 会禁用 `adjustResize` 的自动布局调整。`adjustPan` 仅平移焦点区域，不缩小 WebView。
**规则**：`AndroidManifest.xml` 设 `windowSoftInputMode="adjustNothing"`，在 `MainActivity` 用 `WindowInsetsAnimation.Callback` 监听 IME 高度变化，通过 `evaluateJavascript` 派发 `keyboard-height` CustomEvent（值为物理像素）。前端监听该事件，除以 `window.devicePixelRatio` 转为 CSS 像素后设置 `paddingBottom`。注意 `ime().bottom` 包含导航栏高度，必须减去 `systemBars().bottom` 才是纯键盘高度。`position: fixed` 的元素（如 BottomSheet）不受父元素 padding 影响，需单独监听该事件调整自身位置。

---

## 视频 HTML5 controls：下载/全屏按钮无效需隐藏

**现象**：视频三点菜单中的"下载"和"全屏"按钮点击无效果，仅隐藏菜单。
**根因**：WebView 内的"下载"按钮触发浏览器下载行为，Tauri WebView 不处理；"全屏"需要 `WebChromeClient.onShowCustomView()` 回调，wry 未实现。
**规则**：`<video controlsList="nodownload nofullscreen noremoteplayback">` 隐藏无效按钮。下载走应用自己的逻辑，全屏由应用自身全屏布局实现（`position: fixed; inset: 0`）。

---

## 按连接持久化的 Store：重连时必须手动加载

**现象**：退出 app 后重新打开，传输列表为空，之前的下载记录全部消失。
**根因**：传输任务按 `connectionId` 存储在 localStorage 中，`switchConnection(id)` 负责从 localStorage 加载。但 `tryReconnect`（自动重连）只恢复了连接状态，没有调用 `switchConnection`，导致 `currentConnectionId` 为 null，store 的 tasks 始终为空数组，后续保存操作也全部跳过。
**规则**：任何恢复连接的路径（手动连接、自动重连）都必须调用 `switchConnection(activeId)` 加载对应的持久化数据。初始化流程要覆盖所有入口。

---

## Zustand：hook 里捕获的 store 快照不能跨 await 使用

**现象**：连接成功后状态偶发被重置，绿点不亮。
**根因**：`const store = useConnectionStore()` 拿到的是当前渲染快照，`await` 之后再调 `store.setXxx()` 时，这个快照里可能已没有期间其他组件写入的状态；一些 zustand 实现/封装下，用旧快照 set 会把整份旧状态写回，覆盖新值。
**规则**：跨 `await` 的连续多次写，必须每次用 `useXStore.getState()` 现取；hook 订阅只用于渲染。

---

## 401 回调不能无条件断开连接

**现象**：刚连上就被静默断开，无任何提示。
**根因**：App 启动时旧 token 的自动重连请求还在飞，用户手动连接触发新会话；旧请求 401 触发 `onUnauthorized` 无条件 `disconnect()`，把新会话误杀。
**规则**：`onUnauthorized` 必须带上 401 时使用的 token，与当前 store 中的 token 比对一致才断开。

---

## 局域网 HTTP：release 构建也要放开 cleartext

**现象**：debug 包一切正常，release 包所有 HTTP 失败、状态点不变绿。
**根因**：`build.gradle.kts` 中 `manifestPlaceholders["usesCleartextTraffic"]` 只在 debug 设为 `true`，release 默认 `false`，明文 HTTP 被系统阻断。
**规则**：局域网应用 debug/release 都要 `usesCleartextTraffic = true`。

---

## Android 文件夹选择：WebView 不支持目录选择，必须走 SAF

**现象**：`<input type="file" webkitdirectory>` 在桌面浏览器能选文件夹，Android 上变成普通文件单选/多选。
**根因**：Android WebView 的文件选择器（`onShowFileChooser`）不支持目录模式，`webkitdirectory` 被忽略。
**规则**：文件夹上传用 `Intent.ACTION_OPEN_DOCUMENT_TREE`（SAF）选目录，`DocumentFile` 递归遍历，`takePersistableUriPermission` 拿长期权限供重试使用。Kotlin 侧经 Tauri Plugin 暴露 `pickFolder/listFiles/prepareFile`，HTTP 上传放 Rust 侧读缓存文件（`ContentResolver` 打开的流 Rust 够不着，先拷到 cacheDir）。`pickFolder` 经 `startActivityForResult` + `@ActivityCallback` 等用户操作，对应命令会阻塞到用户选完才返回——这是正常的长阻塞，不是卡死。

---

## 文件夹传输编排：可变状态必须模块级共享

**现象**：取消/暂停按钮点了没反应，或进度不动。
**根因**：编排 hook（取消函数、队列、调度器）被多个组件各自实例化，`useRef` 里的 abort 控制器/队列跨实例不可见，A 页面启动的任务 B 页面取消不到。
**规则**：队列、`cancelledFolders`/`pausedFolders` 集合、settle 回调表全部放模块作用域；hook 只做薄封装。聚合进度不自己维护，用 store 订阅从子任务派生（`deriveFolderUpdates`），避免多写者不同步。

---

## 文件夹暂停/恢复：暂停时必须清空派发队列

**现象**：文件夹恢复下载后同一文件出现两个下载，互相写同一个 `.part`。
**根因**：暂停只打了标志位，队列里未派发的 job 还在；恢复时又把这些子任务重新入队，同一 taskId 被派发两次。
**规则**：`pauseFolderDownload` 里 `queue.clear()`；恢复时按 `startedChildren` 区分"已派发（Rust 端 resume）"和"未派发（重新入队）"。

---

## MediaStore 保存带子目录的文件：DISPLAY_NAME 不能含 "/"

**现象**：文件夹下载保存到公共目录失败或文件名变成非法字符。
**根因**：`MediaStore.MediaColumns.DISPLAY_NAME` 不允许路径分隔符，多级相对路径必须拆开。
**规则**：`fileName` 传 "文件夹/子目录/x.jpg"，Kotlin 拆分：最后一段进 `DISPLAY_NAME`，前面拼到 `RELATIVE_PATH` 后面。
