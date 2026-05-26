import { useEffect } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { useTransferStore } from './transferStore';
import { useConnectionStore } from '@/features/connection/connectionStore';
import { buildBaseUrl } from '@/features/connection/connectionApi';
import { getFileType } from '@/features/files/permission';
import { toast } from '@/shared/components/Toast';
import type { TransferStatus } from './types';

export function useDownload() {
  useEffect(() => {
    const unlistenProgress = listen<{ taskId: string; totalBytes: number; transferredBytes: number }>(
      'download-progress',
      (event) => {
        const { taskId, totalBytes, transferredBytes } = event.payload;
        const store = useTransferStore.getState();
        const task = store.tasks.find(t => t.id === taskId);
        const elapsed = task ? (Date.now() - task.createdAt) / 1000 : 0;
        const speed = elapsed > 0 ? transferredBytes / elapsed : 0;
        store.updateTask(taskId, { totalBytes, transferredBytes, speedBps: speed, status: 'active' });
      }
    );

    const unlistenStatus = listen<{ taskId: string; status: string; error?: string }>(
      'download-status',
      (event) => {
        const { taskId, status, error } = event.payload;
        useTransferStore.getState().updateTask(taskId, {
          status: status as TransferStatus,
          error,
          speedBps: 0,
        });
        if (status === 'completed') {
          toast.success('下载完成');
        }
      }
    );

    const unlistenSaved = listen<{ taskId: string; publicPath: string }>(
      'download-saved',
      (event) => {
        const { taskId, publicPath } = event.payload;
        useTransferStore.getState().updateTask(taskId, { publicPath });
      }
    );

    return () => {
      unlistenProgress.then(f => f());
      unlistenStatus.then(f => f());
      unlistenSaved.then(f => f());
    };
  }, []);

  async function startDownload(shareId: number, remotePath: string, fileName: string) {
    const { token, activeId, connections } = useConnectionStore.getState();
    const conn = connections.find(c => c.id === activeId);
    if (!conn || !token) {
      toast.error('未连接');
      return;
    }

    const baseUrl = buildBaseUrl(conn.address);
    const taskId = crypto.randomUUID();
    const url = `${baseUrl}/api/files/${shareId}/download?path=${encodeURIComponent(remotePath)}&token=${encodeURIComponent(token)}`;

    useTransferStore.getState().addTask({
      id: taskId,
      connectionId: activeId!,
      shareId,
      direction: 'download',
      fileName,
      remotePath,
      localPath: '',
      totalBytes: 0,
      transferredBytes: 0,
      speedBps: 0,
      status: 'active',
      createdAt: Date.now(),
    });

    try {
      const type = getFileType(fileName);
      const fileType = ['image', 'video', 'audio'].includes(type) ? type : 'other';
      const saveDir = await invoke<string>('download_start', { url, fileName, taskId, fileType });
      useTransferStore.getState().updateTask(taskId, { localPath: saveDir });
    } catch (e) {
      useTransferStore.getState().updateTask(taskId, {
        status: 'failed',
        error: e instanceof Error ? e.message : '启动下载失败',
      });
    }
  }

  async function pauseDownload(taskId: string) {
    try { await invoke('download_pause', { taskId }); } catch {}
  }

  async function resumeDownload(taskId: string) {
    try { await invoke('download_resume', { taskId }); } catch {}
  }

  async function cancelDownload(taskId: string) {
    try {
      await invoke('download_cancel', { taskId });
    } catch {}
    useTransferStore.getState().removeTask(taskId);
  }

  return { startDownload, pauseDownload, resumeDownload, cancelDownload };
}
