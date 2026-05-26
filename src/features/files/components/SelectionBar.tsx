import { hasPermission } from '../permission';
import type { Share } from '@/shared/types';
import './SelectionBar.css';

interface SelectionBarProps {
  share: Share | null;
  onDownload: () => void;
  onCopy: () => void;
  onMove: () => void;
  onDelete: () => void;
}

export function SelectionBar({ share, onDownload, onCopy, onMove, onDelete }: SelectionBarProps) {
  const canEdit = hasPermission(share, 'edit');
  const canDelete = hasPermission(share, 'delete');

  return (
    <div className="selection-bar">
      <button className="selection-action" onClick={onDownload}>
        <span className="selection-action-icon">⬇</span>
        <span className="selection-action-label">下载</span>
      </button>
      {canEdit && (
        <button className="selection-action" onClick={onCopy}>
          <span className="selection-action-icon">📋</span>
          <span className="selection-action-label">复制</span>
        </button>
      )}
      {canEdit && (
        <button className="selection-action" onClick={onMove}>
          <span className="selection-action-icon">📁</span>
          <span className="selection-action-label">移动</span>
        </button>
      )}
      {canDelete && (
        <button className="selection-action selection-action-danger" onClick={onDelete}>
          <span className="selection-action-icon">🗑️</span>
          <span className="selection-action-label">删除</span>
        </button>
      )}
    </div>
  );
}
