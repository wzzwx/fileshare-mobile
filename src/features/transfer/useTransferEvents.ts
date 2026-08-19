import { useEffect } from 'react';
import { listen } from '@tauri-apps/api/event';
import { useTransferStore } from './transferStore';

/**
 * App 级上传进度监听：Rust folder_upload_file 经 upload-progress 事件上报进度。
 * 挂载一次（App.tsx），子任务进度写入 transferStore，聚合任务由 store 订阅自动重算。
 */
export function useTransferEvents() {
  useEffect(() => {
    const speedMap = new Map<string, { bytes: number; time: number }>();

    const unlisten = listen<{ taskId: string; totalBytes: number; transferredBytes: number }>(
      'upload-progress',
      (event) => {
        const { taskId, totalBytes, transferredBytes } = event.payload;
        const now = Date.now();
        const last = speedMap.get(taskId);
        const speedBps = last && now > last.time
          ? (transferredBytes - last.bytes) / ((now - last.time) / 1000)
          : 0;
        speedMap.set(taskId, { bytes: transferredBytes, time: now });
        useTransferStore.getState().updateTask(taskId, { totalBytes, transferredBytes, speedBps });
      }
    );

    return () => {
      unlisten.then(f => f());
    };
  }, []);
}
