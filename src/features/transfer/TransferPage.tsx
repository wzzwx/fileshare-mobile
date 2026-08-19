import { useState, useCallback } from 'react';
import { useTransferStore } from './transferStore';
import { useDownload } from './useDownload';
import { cancelFolderUpload, retryFolderUpload } from './folderUpload';
import { cancelFolderDownload, pauseFolderDownload, resumeFolderDownload, retryFolderDownload } from './folderDownload';
import { TopBar } from '@/layout/TopBar';
import { TransferList } from './components/TransferList';
import { toast } from '@/shared/components/Toast';
import './transfer.css';

type TabKey = 'upload' | 'download';

export function TransferPage() {
  const [tab, setTab] = useState<TabKey>('upload');
  const store = useTransferStore();
  const { pauseDownload, resumeDownload, cancelDownload } = useDownload();

  const tasks = store.tasks;
  const uploadCount = tasks.filter(t => t.direction === 'upload' && !t.parentId && t.status !== 'completed').length;
  const downloadCount = tasks.filter(t => t.direction === 'download' && !t.parentId && t.status !== 'completed').length;

  const handlePause = useCallback((taskId: string) => {
    const task = tasks.find(t => t.id === taskId);
    if (!task) return;
    if (task.isFolder) {
      if (task.direction === 'download') pauseFolderDownload(taskId);
      return;
    }
    if (task.direction === 'download') {
      pauseDownload(taskId);
    }
    useTransferStore.getState().updateTask(taskId, { status: 'paused' });
  }, [tasks, pauseDownload]);

  const handleResume = useCallback((taskId: string) => {
    const task = tasks.find(t => t.id === taskId);
    if (!task) return;
    if (task.isFolder) {
      if (task.direction === 'download') resumeFolderDownload(taskId);
      return;
    }
    if (task.direction === 'download') {
      resumeDownload(taskId);
    }
    useTransferStore.getState().updateTask(taskId, { status: 'active' });
  }, [tasks, resumeDownload]);

  const handleCancel = useCallback((taskId: string) => {
    const task = tasks.find(t => t.id === taskId);
    if (!task) return;
    if (task.isFolder) {
      if (task.direction === 'upload') {
        cancelFolderUpload(taskId);
      } else {
        cancelFolderDownload(taskId);
      }
      return;
    }
    if (task.direction === 'download') {
      cancelDownload(taskId);
    } else {
      useTransferStore.getState().updateTask(taskId, { status: 'failed', error: '已取消' });
    }
  }, [tasks, cancelDownload]);

  const handleRetry = useCallback((taskId: string) => {
    const task = tasks.find(t => t.id === taskId);
    if (!task) return;
    if (task.isFolder) {
      // 文件夹级重试：只补传失败文件
      if (task.direction === 'upload') {
        retryFolderUpload(taskId);
      } else {
        retryFolderDownload(taskId);
      }
      return;
    }
    if (task.direction === 'download') {
      cancelDownload(taskId);
      useTransferStore.getState().updateTask(taskId, { status: 'active', error: undefined, transferredBytes: 0 });
      toast.info('请重新点击下载');
    } else {
      useTransferStore.getState().updateTask(taskId, { status: 'pending', error: undefined });
    }
  }, [tasks, cancelDownload]);

  const handleDelete = useCallback((taskId: string) => {
    const task = useTransferStore.getState().tasks.find(t => t.id === taskId);
    if (task?.isFolder) {
      // 级联删除子任务
      const childIds = useTransferStore.getState().tasks.filter(t => t.parentId === taskId).map(t => t.id);
      useTransferStore.getState().removeTasks([taskId, ...childIds]);
      return;
    }
    useTransferStore.getState().removeTask(taskId);
  }, []);

  const handleClearAll = useCallback(() => {
    useTransferStore.getState().clearCompleted();
    toast.success('已清空已完成任务');
  }, []);

  const hasAnyCompleted = tasks.some(t => t.status === 'completed');

  return (
    <div className="transfer-page">
      <TopBar
        title="传输列表"
        right={hasAnyCompleted ? (
          <button className="topbar-action" onClick={handleClearAll}>清空</button>
        ) : undefined}
      />
      <div className="transfer-tabs">
        <button
          className={`transfer-tab ${tab === 'upload' ? 'transfer-tab-active' : ''}`}
          onClick={() => setTab('upload')}
        >
          上传{uploadCount > 0 ? ` (${uploadCount})` : ''}
        </button>
        <button
          className={`transfer-tab ${tab === 'download' ? 'transfer-tab-active' : ''}`}
          onClick={() => setTab('download')}
        >
          下载{downloadCount > 0 ? ` (${downloadCount})` : ''}
        </button>
      </div>
      <TransferList
        direction={tab}
        onPause={handlePause}
        onResume={handleResume}
        onCancel={handleCancel}
        onRetry={handleRetry}
        onDelete={handleDelete}
      />
    </div>
  );
}
