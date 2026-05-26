import { useCallback, useRef } from 'react';
import { useTransferStore } from './transferStore';
import { useConnectionStore } from '@/features/connection/connectionStore';
import { uploadFile } from './uploadApi';
import { buildBaseUrl } from '@/features/connection/connectionApi';
import { useFileStore } from '@/features/files/fileStore';
import { toast } from '@/shared/components/Toast';

export function useUpload() {
  const abortControllers = useRef<Map<string, AbortController>>(new Map());

  const startUpload = useCallback(async (files: File[], remotePath: string) => {
    const { token, activeId, connections, currentShareId } = useConnectionStore.getState();
    const conn = connections.find(c => c.id === activeId);
    if (!conn || !token || !currentShareId) {
      toast.error('未连接');
      return;
    }

    const baseUrl = buildBaseUrl(conn.address);

    for (const file of files) {
      const taskId = crypto.randomUUID();
      const filePath = remotePath ? `${remotePath}/${file.name}` : file.name;
      const controller = new AbortController();
      abortControllers.current.set(taskId, controller);

      useTransferStore.getState().addTask({
        id: taskId,
        connectionId: activeId!,
        shareId: currentShareId,
        direction: 'upload',
        fileName: file.name,
        remotePath: filePath,
        totalBytes: file.size,
        transferredBytes: 0,
        speedBps: 0,
        status: 'active',
        createdAt: Date.now(),
      });

      try {
        const startTime = Date.now();
        await uploadFile(
          baseUrl, token, currentShareId, filePath, file,
          (transferred, total) => {
            const elapsed = (Date.now() - startTime) / 1000;
            const speed = elapsed > 0 ? transferred / elapsed : 0;
            useTransferStore.getState().updateTask(taskId, {
              transferredBytes: transferred,
              totalBytes: total,
              speedBps: speed,
            });
          },
          controller.signal,
        );
        useTransferStore.getState().updateTask(taskId, { status: 'completed', transferredBytes: file.size, speedBps: 0 });
      } catch (e) {
        useTransferStore.getState().updateTask(taskId, {
          status: 'failed',
          error: e instanceof Error ? e.message : '上传失败',
        });
      } finally {
        abortControllers.current.delete(taskId);
      }
    }

    // Refresh file list after all uploads complete
    useFileStore.getState().setLoading(false);
    useFileStore.getState().setFiles([]);
    // Trigger re-fetch by toggling path
    const currentPath = useFileStore.getState().currentPath;
    useFileStore.getState().setPath('');
    setTimeout(() => useFileStore.getState().setPath(currentPath), 0);
  }, []);

  const cancelUpload = useCallback((taskId: string) => {
    const controller = abortControllers.current.get(taskId);
    if (controller) {
      controller.abort();
      useTransferStore.getState().updateTask(taskId, { status: 'failed', error: '已取消' });
      abortControllers.current.delete(taskId);
    }
  }, []);

  return { startUpload, cancelUpload };
}
