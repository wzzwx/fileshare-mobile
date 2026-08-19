import { invoke } from '@tauri-apps/api/core';
import { useTransferStore } from './transferStore';
import { useConnectionStore } from '@/features/connection/connectionStore';
import { buildBaseUrl } from '@/features/connection/connectionApi';
import { mkdir } from '@/features/files/fileApi';
import { useFileStore } from '@/features/files/fileStore';
import { ConcurrencyQueue } from './taskQueue';
import { toast } from '@/shared/components/Toast';

/**
 * 文件夹上传编排（模块级单例）。
 * 可变状态全部在模块作用域：任何组件实例都能取消/重试任何文件夹任务。
 * 对齐 PC 端 useTransfer 的模式：SAF 遍历 → 聚合壳任务 + parentId 子任务 → 并发 3 上传。
 */

interface SafEntry {
  relPath: string;
  name: string;
  size: number;
  isDir: boolean;
}

const folderQueues = new Map<string, ConcurrencyQueue>();
const cancelledFolders = new Set<string>();

/** 全部子任务落终态后清理调度状态；有成功文件时刷新文件列表 */
function maybeCleanup(folderId: string) {
  const children = useTransferStore.getState().tasks.filter(t => t.parentId === folderId);
  if (children.length === 0) return;
  if (children.every(t => t.status === 'completed' || t.status === 'failed')) {
    folderQueues.delete(folderId);
    cancelledFolders.delete(folderId);
    if (children.some(t => t.status === 'completed')) {
      // 刷新文件列表（与 useUpload 相同的路径切换技巧）
      const fileStore = useFileStore.getState();
      const currentPath = fileStore.currentPath;
      fileStore.setPath('');
      setTimeout(() => useFileStore.getState().setPath(currentPath), 0);
    }
  }
}

async function uploadOne(folderId: string, childId: string) {
  const store = useTransferStore.getState();
  const child = store.tasks.find(t => t.id === childId);
  const parent = store.tasks.find(t => t.id === folderId);
  if (!child || !parent) return;

  const fail = (error: string) => {
    useTransferStore.getState().updateTask(childId, { status: 'failed', error, speedBps: 0 });
    maybeCleanup(folderId);
  };

  if (cancelledFolders.has(folderId)) {
    fail('已取消');
    return;
  }

  const { token, activeId, connections } = useConnectionStore.getState();
  const conn = connections.find(c => c.id === activeId);
  const treeUri = child.treeUri;
  const relPath = child.docId;
  if (!conn || !token || !treeUri || !relPath) {
    fail('无法重试：缺少文件夹上下文');
    return;
  }

  useTransferStore.getState().updateTask(childId, { status: 'active', error: undefined });

  try {
    // 1. SAF 文档 → 应用缓存
    const prep = await invoke<{ path: string; size: number }>('folder_prepare_file', {
      treeUri,
      relPath,
    });
    if (cancelledFolders.has(folderId)) throw new Error('已取消');

    // 2. Rust 分片上传（阻塞至完成，进度经 upload-progress 事件上报）
    const baseUrl = buildBaseUrl(conn.address);
    const url = `${baseUrl}/api/files/${child.shareId}/upload?path=${encodeURIComponent(child.remotePath)}`;
    const fileName = relPath.split('/').pop() || relPath;
    await invoke('folder_upload_file', {
      url,
      token,
      filePath: prep.path,
      fileName,
      taskId: childId,
    });
    useTransferStore.getState().updateTask(childId, {
      status: 'completed',
      transferredBytes: prep.size,
      speedBps: 0,
    });
  } catch (e) {
    // 个别文件失败（409 锁定 / 403 无权限等）：标记失败，继续其余文件
    fail(e instanceof Error ? e.message : String(e));
    return;
  }
  maybeCleanup(folderId);
}

/** 入口：SAF 选目录 → 遍历 → 建聚合任务 → 并发 3 上传 */
export async function startFolderUpload(currentRemotePath: string) {
  const { token, activeId, connections, currentShareId } = useConnectionStore.getState();
  const conn = connections.find(c => c.id === activeId);
  if (!conn || !token || !currentShareId) {
    toast.error('未连接');
    return;
  }
  const baseUrl = buildBaseUrl(conn.address);

  // 1. 选择文件夹
  let treeUri: string;
  let folderName: string;
  try {
    const picked = await invoke<{ treeUri: string; name: string }>('folder_pick');
    treeUri = picked.treeUri;
    folderName = picked.name;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    // 「未选择文件夹」是用户主动取消，不提示；其余错误（插件不可达、ROM 无 DocumentsUI 等）必须浮出
    if (!msg.includes('未选择文件夹')) {
      toast.error('打开文件夹选择器失败：' + msg);
    }
    return;
  }

  // 2. 遍历目录树
  toast.info('正在遍历文件夹…');
  let entries: SafEntry[];
  try {
    const res = await invoke<{ entries: SafEntry[] }>('folder_list_files', { treeUri });
    entries = res.entries;
  } catch (e) {
    toast.error('遍历文件夹失败：' + (e instanceof Error ? e.message : String(e)));
    return;
  }

  const files = entries.filter(e => !e.isDir);
  const dirs = entries.filter(e => e.isDir);
  if (files.length === 0 && dirs.length === 0) {
    toast.info('文件夹为空');
    return;
  }

  const folderId = crypto.randomUUID();
  const remoteBase = currentRemotePath ? `${currentRemotePath}/${folderName}` : folderName;
  const totalBytes = files.reduce((s, f) => s + f.size, 0);

  // 3. 聚合壳任务
  useTransferStore.getState().addTask({
    id: folderId,
    connectionId: activeId!,
    shareId: currentShareId,
    direction: 'upload',
    fileName: folderName,
    remotePath: remoteBase,
    totalBytes,
    transferredBytes: 0,
    speedBps: 0,
    status: 'active',
    createdAt: Date.now(),
    isFolder: true,
    totalFiles: files.length,
    doneFiles: 0,
    failedFiles: 0,
    treeUri,
  });

  // 4. 目录条目显式 mkdir（保留空文件夹；服务端自动建父目录，幂等兼容）
  for (const d of dirs) {
    try {
      await mkdir(baseUrl, currentShareId, `${remoteBase}/${d.relPath}`);
    } catch {
      // 单个目录创建失败不阻断（如已存在），文件上传时服务端也会自动建目录
    }
  }

  // 5. 子任务 + 并发 3 派发
  if (files.length === 0) {
    // 只包含空目录：mkdir 已完成，聚合任务直接完成
    useTransferStore.getState().updateTask(folderId, { status: 'completed', doneFiles: 0 });
    toast.success(`已创建文件夹「${folderName}」`);
    return;
  }

  const queue = new ConcurrencyQueue(3);
  folderQueues.set(folderId, queue);
  cancelledFolders.delete(folderId);

  for (const f of files) {
    const childId = crypto.randomUUID();
    useTransferStore.getState().addTask({
      id: childId,
      connectionId: activeId!,
      shareId: currentShareId,
      direction: 'upload',
      fileName: f.relPath,
      remotePath: `${remoteBase}/${f.relPath}`,
      totalBytes: f.size,
      transferredBytes: 0,
      speedBps: 0,
      status: 'pending',
      createdAt: Date.now(),
      parentId: folderId,
      treeUri,
      docId: f.relPath,
    });
    queue.push(() => uploadOne(folderId, childId));
  }
  toast.info(`开始上传文件夹「${folderName}」（${files.length} 个文件）`);
}

/** 文件夹级取消：停止派发 + 取消传输中子任务 */
export function cancelFolderUpload(folderId: string) {
  cancelledFolders.add(folderId);
  folderQueues.get(folderId)?.clear();

  const store = useTransferStore.getState();
  for (const c of store.tasks.filter(t => t.parentId === folderId)) {
    if (c.status === 'active') {
      invoke('folder_upload_cancel', { taskId: c.id }).catch(() => {});
    }
    if (c.status === 'active' || c.status === 'pending') {
      store.updateTask(c.id, { status: 'failed', error: '已取消' });
    }
  }
  store.updateTask(folderId, { status: 'failed', error: '已取消', speedBps: 0 });
  maybeCleanup(folderId);
}

/** 文件夹级重试：只补传失败文件 */
export function retryFolderUpload(folderId: string) {
  cancelledFolders.delete(folderId);
  const store = useTransferStore.getState();
  const failed = store.tasks.filter(t => t.parentId === folderId && t.status === 'failed');
  if (failed.length === 0) return;

  let queue = folderQueues.get(folderId);
  if (!queue) {
    queue = new ConcurrencyQueue(3);
    folderQueues.set(folderId, queue);
  }
  store.updateTask(folderId, { status: 'active', error: undefined });
  for (const c of failed) {
    store.updateTask(c.id, { status: 'pending', error: undefined, transferredBytes: 0 });
    queue.push(() => uploadOne(folderId, c.id));
  }
}
