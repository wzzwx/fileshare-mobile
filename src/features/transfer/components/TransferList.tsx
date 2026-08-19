import { useState } from 'react';
import { useTransferStore } from '../transferStore';
import { TransferItem } from './TransferItem';
import type { TransferDirection } from '../types';

interface TransferListProps {
  direction: TransferDirection;
  onPause?: (taskId: string) => void;
  onResume?: (taskId: string) => void;
  onCancel?: (taskId: string) => void;
  onRetry?: (taskId: string) => void;
  onDelete?: (taskId: string) => void;
}

export function TransferList({ direction, onPause, onResume, onCancel, onRetry, onDelete }: TransferListProps) {
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const allTasks = useTransferStore().tasks;

  // 子任务折叠进聚合任务，只显示顶层任务
  const tasks = allTasks
    .filter(t => t.direction === direction && !t.parentId)
    .sort((a, b) => b.createdAt - a.createdAt);

  const toggleExpand = (id: string) => {
    setExpandedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  if (tasks.length === 0) {
    return <div className="transfer-empty">暂无任务</div>;
  }

  return (
    <div className="transfer-list">
      {tasks.map(task => (
        <TransferItem
          key={task.id}
          task={task}
          childrenTasks={task.isFolder ? allTasks.filter(t => t.parentId === task.id) : undefined}
          expanded={expandedIds.has(task.id)}
          onToggleExpand={() => toggleExpand(task.id)}
          onPause={onPause}
          onResume={onResume}
          onCancel={onCancel}
          onRetry={onRetry}
          onDelete={onDelete}
        />
      ))}
    </div>
  );
}
