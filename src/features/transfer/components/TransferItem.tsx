import { ProgressBar } from '@/shared/components/ProgressBar';
import { formatSize, formatSpeed } from '@/shared/utils/format';
import { invoke } from '@tauri-apps/api/core';
import { toast } from '@/shared/components/Toast';
import type { TransferTask } from '../types';
import './TransferItem.css';

interface TransferItemProps {
  task: TransferTask;
  onPause?: (taskId: string) => void;
  onResume?: (taskId: string) => void;
  onCancel?: (taskId: string) => void;
  onRetry?: (taskId: string) => void;
  onDelete?: (taskId: string) => void;
}

export function TransferItem({ task, onPause, onResume, onCancel, onRetry, onDelete }: TransferItemProps) {
  const percent = task.totalBytes > 0 ? (task.transferredBytes / task.totalBytes) * 100 : 0;

  const statusLabel = {
    pending: '等待中',
    active: '传输中',
    paused: '已暂停',
    completed: '已完成',
    failed: '失败',
  }[task.status];

  const progressStatus = {
    pending: 'active' as const,
    active: 'active' as const,
    paused: 'paused' as const,
    completed: 'success' as const,
    failed: 'error' as const,
  }[task.status];

  const handleOpen = async () => {
    if (!task.publicPath && !task.localPath) {
      toast.error('文件路径不可用');
      return;
    }
    const path = task.publicPath || task.localPath!;
    try {
      await invoke('open_file', { path });
    } catch (e) {
      const msg = e instanceof Error ? e.message : '打开文件失败';
      console.warn('open_file failed:', msg, 'path:', path);
      toast.error(msg);
    }
  };

  return (
    <div
      className={`transfer-item ${task.status === 'completed' ? 'transfer-item-openable' : ''}`}
      onClick={task.status === 'completed' ? handleOpen : undefined}
    >
      <div className="transfer-item-header">
        <span className="transfer-item-name">{task.fileName}</span>
        <span className={`transfer-item-status transfer-item-status-${task.status}`}>
          {statusLabel}
        </span>
      </div>
      <ProgressBar percent={percent} status={progressStatus} />
      <div className="transfer-item-info">
        <span className="transfer-item-progress">
          {formatSize(task.transferredBytes)} / {formatSize(task.totalBytes)}
        </span>
        {task.status === 'active' && task.speedBps > 0 && (
          <span className="transfer-item-speed">{formatSpeed(task.speedBps)}</span>
        )}
        {task.status === 'completed' && <span className="transfer-item-done">完成</span>}
      </div>
      <div className="transfer-item-actions-row">
        {task.status === 'active' && onPause && (
          <button className="transfer-action" onClick={() => onPause(task.id)}>暂停</button>
        )}
        {task.status === 'paused' && onResume && (
          <button className="transfer-action" onClick={() => onResume(task.id)}>继续</button>
        )}
        {(task.status === 'active' || task.status === 'paused' || task.status === 'pending') && onCancel && (
          <button className="transfer-action transfer-action-danger" onClick={() => onCancel(task.id)}>取消</button>
        )}
        {task.status === 'failed' && (
          <>
            {task.error && <span className="transfer-item-error">{task.error}</span>}
            {onRetry && <button className="transfer-action" onClick={() => onRetry(task.id)}>重试</button>}
            {onDelete && <button className="transfer-action transfer-action-muted" onClick={() => onDelete(task.id)}>删除</button>}
          </>
        )}
        {task.status === 'completed' && onDelete && (
          <button className="transfer-action transfer-action-muted" onClick={() => onDelete(task.id)}>删除</button>
        )}
      </div>
    </div>
  );
}
