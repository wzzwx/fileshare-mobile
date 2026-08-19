import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { useTransferStore } from './transferStore';
import { useConnectionStore } from '@/features/connection/connectionStore';
import { buildBaseUrl } from '@/features/connection/connectionApi';
import { listFiles } from '@/features/files/fileApi';
import { getFileType } from '@/features/files/permission';
import { ConcurrencyQueue } from './taskQueue';
import { toast } from '@/shared/components/Toast';

/**
 * 文件夹下载编排（模块级单例）。
 * 递归 list 展开远程目录 → 聚合壳任务 + parentId 子任务 → 并发 3 下载。
 * 每个文件复用现有 Rust 下载通道（.part + Range 断点续传），
 * 本地落盘 公共下载目录/file-share/文件夹名/相对路径。
 */

interface RemoteFileEntry {
  remotePath: string;
  relPath: string;
  size: number;
}

const folderQueues = new Map<string, ConcurrencyQueue>();
const cancelledFolders = new Set<string>();
const pausedFolders = new Set<string>();
/** 已派发到 Rust 端下载的子任务（暂停时可 resume） */
const startedChildren = new Set<string>();
const settleCallbacks = new Map<string, () => void>();

// 模块级 download-status 监听：无论当前在哪个页面都能唤醒编排层；
// 同时兜底更新文件夹子任务状态（页面内 useDownload 的监听负责单文件任务）
let listenerReady = false;
function ensureListener() {
  if (listenerReady) return;
  listenerReady = true;
  listen<{ taskId: string; status: string; error?: string }>('download-status', (event) => {
    const { taskId, status, error } = event.payload;
    if (status !== 'completed' && status !== 'failed') return;
    startedChildren.delete(taskId);
    const task = useTransferStore.getState().tasks.find(t => t.id === taskId);
    if (task?.parentId) {
      useTransferStore.getState().updateTask(taskId, {
        status: status as 'completed' | 'failed',
        error,
        speedBps: 0,
      });
    }
    const cb = settleCallbacks.get(taskId);
    if (cb) {
      settleCallbacks.delete(taskId);
      cb();
    }
  });
}

function maybeCleanup(folderId: string) {
  const children = useTransferStore.getState().tasks.filter(t => t.parentId === folderId);
  if (children.length === 0) return;
  if (children.every(t => t.status === 'completed' || t.status === 'failed')) {
    folderQueues.delete(folderId);
    cancelledFolders.delete(folderId);
    pausedFolders.delete(folderId);
  }
}

/** 递归展开远程目录树 */
async function collectRemoteTree(
  baseUrl: string,
  shareId: number,
  remoteDir: string,
  relBase: string,
  files: RemoteFileEntry[],
  dirs: string[],
) {
  const entries = await listFiles(baseUrl, shareId, remoteDir);
  for (const e of entries) {
    const rel = relBase ? `${relBase}/${e.name}` : e.name;
    if (e.is_dir) {
      dirs.push(rel);
      await collectRemoteTree(baseUrl, shareId, `${remoteDir}/${e.name}`, rel, files, dirs);
    } else {
      files.push({ remotePath: `${remoteDir}/${e.name}`, relPath: rel, size: e.size });
    }
  }
}

async function downloadOne(folderId: string, childId: string) {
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
  if (pausedFolders.has(folderId)) {
    // 暂停：停止派发，保持待传状态，恢复时重新入队
    useTransferStore.getState().updateTask(childId, { status: 'paused' });
    return;
  }

  const { token, activeId, connections } = useConnectionStore.getState();
  const conn = connections.find(c => c.id === activeId);
  if (!conn || !token) {
    fail('未连接');
    return;
  }

  useTransferStore.getState().updateTask(childId, { status: 'active', error: undefined });
  startedChildren.add(childId);

  const baseUrl = buildBaseUrl(conn.address);
  const url = `${baseUrl}/api/files/${child.shareId}/download?path=${encodeURIComponent(child.remotePath)}&token=${encodeURIComponent(token)}`;
  const localFileName = `${parent.fileName}/${child.fileName}`; // 文件夹名/相对路径 → 公共目录分层
  const type = getFileType(child.fileName);
  const fileType = ['image', 'video', 'audio'].includes(type) ? type : 'other';

  await new Promise<void>(resolve => {
    settleCallbacks.set(childId, resolve);
    invoke<string>('download_start', {
      url,
      fileName: localFileName,
      taskId: childId,
      fileType,
    })
      .then(saveDir => {
        useTransferStore.getState().updateTask(childId, { localPath: saveDir });
      })
      .catch(e => {
        settleCallbacks.delete(childId);
        startedChildren.delete(childId);
        useTransferStore.getState().updateTask(childId, {
          status: 'failed',
          error: e instanceof Error ? e.message : String(e),
        });
        resolve();
      });
  });
  maybeCleanup(folderId);
}

/** 入口：递归 list 展开 → 聚合任务 → 并发 3 下载 */
export async function startFolderDownload(currentPath: string, folderName: string) {
  const { token, activeId, connections, currentShareId } = useConnectionStore.getState();
  const conn = connections.find(c => c.id === activeId);
  if (!conn || !token || !currentShareId) {
    toast.error('未连接');
    return;
  }
  const baseUrl = buildBaseUrl(conn.address);
  const remoteDir = currentPath ? `${currentPath}/${folderName}` : folderName;

  toast.info('正在展开文件夹…');
  const files: RemoteFileEntry[] = [];
  const dirs: string[] = [];
  try {
    await collectRemoteTree(baseUrl, currentShareId, remoteDir, '', files, dirs);
  } catch (e) {
    toast.error('展开文件夹失败：' + (e instanceof Error ? e.message : String(e)));
    return;
  }
  if (files.length === 0) {
    toast.info('文件夹为空');
    return;
  }

  ensureListener();

  const folderId = crypto.randomUUID();
  const totalBytes = files.reduce((s, f) => s + f.size, 0);

  useTransferStore.getState().addTask({
    id: folderId,
    connectionId: activeId!,
    shareId: currentShareId,
    direction: 'download',
    fileName: folderName,
    remotePath: remoteDir,
    totalBytes,
    transferredBytes: 0,
    speedBps: 0,
    status: 'active',
    createdAt: Date.now(),
    isFolder: true,
    totalFiles: files.length,
    doneFiles: 0,
    failedFiles: 0,
  });

  const queue = new ConcurrencyQueue(3);
  folderQueues.set(folderId, queue);
  cancelledFolders.delete(folderId);
  pausedFolders.delete(folderId);

  for (const f of files) {
    const childId = crypto.randomUUID();
    useTransferStore.getState().addTask({
      id: childId,
      connectionId: activeId!,
      shareId: currentShareId,
      direction: 'download',
      fileName: f.relPath,
      remotePath: f.remotePath,
      totalBytes: f.size,
      transferredBytes: 0,
      speedBps: 0,
      status: 'pending',
      createdAt: Date.now(),
      parentId: folderId,
    });
    queue.push(() => downloadOne(folderId, childId));
  }
  toast.info(`开始下载文件夹「${folderName}」（${files.length} 个文件）`);
}

/** 文件夹级暂停：暂停传输中子任务 + 停止派发（恢复时未派发的重新入队） */
export function pauseFolderDownload(folderId: string) {
  pausedFolders.add(folderId);
  // 清空待派发队列，否则恢复时会对同一子任务重复派发
  folderQueues.get(folderId)?.clear();
  const store = useTransferStore.getState();
  for (const c of store.tasks.filter(t => t.parentId === folderId)) {
    if (c.status === 'active') {
      invoke('download_pause', { taskId: c.id }).catch(() => {});
      store.updateTask(c.id, { status: 'paused' });
    } else if (c.status === 'pending') {
      store.updateTask(c.id, { status: 'paused' });
    }
  }
  store.updateTask(folderId, { status: 'paused', speedBps: 0 });
}

/** 文件夹级恢复：resume 已派发任务 + 未派发的重新入队 */
export function resumeFolderDownload(folderId: string) {
  pausedFolders.delete(folderId);
  const store = useTransferStore.getState();
  store.updateTask(folderId, { status: 'active' });

  let queue = folderQueues.get(folderId);
  if (!queue) {
    queue = new ConcurrencyQueue(3);
    folderQueues.set(folderId, queue);
  }
  for (const c of store.tasks.filter(t => t.parentId === folderId && t.status === 'paused')) {
    if (startedChildren.has(c.id)) {
      invoke('download_resume', { taskId: c.id }).catch(() => {});
      store.updateTask(c.id, { status: 'active' });
    } else {
      store.updateTask(c.id, { status: 'pending' });
      queue.push(() => downloadOne(folderId, c.id));
    }
  }
}

/** 文件夹级取消：取消所有传输中子任务 + 停止派发 */
export function cancelFolderDownload(folderId: string) {
  cancelledFolders.add(folderId);
  folderQueues.get(folderId)?.clear();

  const store = useTransferStore.getState();
  for (const c of store.tasks.filter(t => t.parentId === folderId)) {
    if (c.status === 'active' || c.status === 'paused') {
      invoke('download_cancel', { taskId: c.id }).catch(() => {});
      startedChildren.delete(c.id);
    }
    if (c.status === 'active' || c.status === 'pending' || c.status === 'paused') {
      store.updateTask(c.id, { status: 'failed', error: '已取消' });
    }
  }
  store.updateTask(folderId, { status: 'failed', error: '已取消', speedBps: 0 });
  maybeCleanup(folderId);
}

/** 文件夹级重试：只补传失败文件（.part 断点续传由 Rust 端自动处理，不删已完成文件） */
export function retryFolderDownload(folderId: string) {
  cancelledFolders.delete(folderId);
  pausedFolders.delete(folderId);
  ensureListener();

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
    store.updateTask(c.id, { status: 'pending', error: undefined });
    queue.push(() => downloadOne(folderId, c.id));
  }
}
