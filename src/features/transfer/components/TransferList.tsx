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
  const tasks = useTransferStore().tasks
    .filter(t => t.direction === direction)
    .sort((a, b) => b.createdAt - a.createdAt);

  if (tasks.length === 0) {
    return <div className="transfer-empty">暂无任务</div>;
  }

  return (
    <div className="transfer-list">
      {tasks.map(task => (
        <TransferItem
          key={task.id}
          task={task}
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
