import { ProgressBar } from '@/shared/components/ProgressBar';
import { formatSize, formatSpeed } from '@/shared/utils/format';
import { invoke } from '@tauri-apps/api/core';
import { toast } from '@/shared/components/Toast';
import type { TransferTask } from '../types';
import './TransferItem.css';

interface TransferItemProps {
  task: TransferTask;
  childrenTasks?: TransferTask[];
  expanded?: boolean;
  onToggleExpand?: () => void;
  onPause?: (taskId: string) => void;
  onResume?: (taskId: string) => void;
  onCancel?: (taskId: string) => void;
  onRetry?: (taskId: string) => void;
  onDelete?: (taskId: string) => void;
}

const statusLabelMap = {
  pending: '等待中',
  active: '传输中',
  paused: '已暂停',
  completed: '已完成',
  failed: '失败',
} as const;

const progressStatusMap = {
  pending: 'active' as const,
  active: 'active' as const,
  paused: 'paused' as const,
  completed: 'success' as const,
  failed: 'error' as const,
};

export function TransferItem({ task, childrenTasks, expanded, onToggleExpand, onPause, onResume, onCancel, onRetry, onDelete }: TransferItemProps) {
  const percent = task.totalBytes > 0 ? (task.transferredBytes / task.totalBytes) * 100 : 0;
  const isFolder = !!task.isFolder;

  const statusLabel = statusLabelMap[task.status];
  const progressStatus = progressStatusMap[task.status];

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

  const handleRowClick = () => {
    if (isFolder) {
      onToggleExpand?.();
    } else if (task.status === 'completed') {
      handleOpen();
    }
  };

  // 上传（单文件/文件夹）不支持暂停，与现有单文件行为保持一致
  const canPause = task.direction === 'download';

  return (
    <div
      className={`transfer-item ${!isFolder && task.status === 'completed' ? 'transfer-item-openable' : ''}`}
      onClick={handleRowClick}
    >
      <div className="transfer-item-header">
        <span className="transfer-item-name">
          {isFolder && <span className="transfer-item-folder-icon">{expanded ? '▾' : '▸'} 📁 </span>}
          {task.fileName}
        </span>
        <span className={`transfer-item-status transfer-item-status-${task.status}`}>
          {statusLabel}
        </span>
      </div>
      <ProgressBar percent={percent} status={progressStatus} />
      <div className="transfer-item-info">
        <span className="transfer-item-progress">
          {formatSize(task.transferredBytes)} / {formatSize(task.totalBytes)}
          {isFolder && task.totalFiles != null && ` · ${task.doneFiles ?? 0}/${task.totalFiles} 个文件`}
          {isFolder && (task.failedFiles ?? 0) > 0 && ` · ${task.failedFiles} 个失败`}
        </span>
        {task.status === 'active' && task.speedBps > 0 && (
          <span className="transfer-item-speed">{formatSpeed(task.speedBps)}</span>
        )}
        {task.status === 'completed' && <span className="transfer-item-done">完成</span>}
      </div>
      <div className="transfer-item-actions-row">
        {task.status === 'active' && canPause && onPause && (
          <button className="transfer-action" onClick={(e) => { e.stopPropagation(); onPause(task.id); }}>暂停</button>
        )}
        {task.status === 'paused' && canPause && onResume && (
          <button className="transfer-action" onClick={(e) => { e.stopPropagation(); onResume(task.id); }}>继续</button>
        )}
        {(task.status === 'active' || task.status === 'paused' || task.status === 'pending') && onCancel && (
          <button className="transfer-action transfer-action-danger" onClick={(e) => { e.stopPropagation(); onCancel(task.id); }}>取消</button>
        )}
        {task.status === 'failed' && (
          <>
            {task.error && <span className="transfer-item-error">{task.error}</span>}
            {onRetry && <button className="transfer-action" onClick={(e) => { e.stopPropagation(); onRetry(task.id); }}>重试</button>}
            {onDelete && <button className="transfer-action transfer-action-muted" onClick={(e) => { e.stopPropagation(); onDelete(task.id); }}>删除</button>}
          </>
        )}
        {task.status === 'completed' && onDelete && (
          <button className="transfer-action transfer-action-muted" onClick={(e) => { e.stopPropagation(); onDelete(task.id); }}>删除</button>
        )}
      </div>
      {isFolder && expanded && childrenTasks && childrenTasks.length > 0 && (
        <div className="transfer-children">
          {childrenTasks.map(c => (
            <div key={c.id} className="transfer-child">
              <span className="transfer-child-name" title={c.fileName}>{c.fileName}</span>
              <span className="transfer-child-size">{formatSize(c.transferredBytes)} / {formatSize(c.totalBytes)}</span>
              <span className={`transfer-item-status transfer-item-status-${c.status}`}>
                {statusLabelMap[c.status]}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
