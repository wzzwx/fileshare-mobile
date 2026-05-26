import { BottomSheet } from '@/shared/components/BottomSheet';
import { FileIcon } from './FileIcon';
import { formatSize, formatDate } from '@/shared/utils/format';
import { hasPermission, getFileType } from '../permission';
import type { FileItem } from '@/shared/types';
import type { Share } from '@/shared/types';
import './FileActionSheet.css';

interface FileActionSheetProps {
  open: boolean;
  file: FileItem | null;
  share: Share | null;
  onClose: () => void;
  onDownload: () => void;
  onPreview: () => void;
  onRename: () => void;
  onCopy: () => void;
  onMove: () => void;
  onDelete: () => void;
}

export function FileActionSheet({ open, file, share, onClose, onDownload, onPreview, onRename, onCopy, onMove, onDelete }: FileActionSheetProps) {
  if (!file) return null;

  const canEdit = hasPermission(share, 'edit');
  const canDelete = hasPermission(share, 'delete');
  const isPreviewable = !file.is_dir && ['image', 'video', 'text'].includes(getFileType(file.name));

  return (
    <BottomSheet open={open} onClose={onClose}>
      <div className="action-sheet-header">
        <FileIcon name={file.name} isDir={file.is_dir} />
        <div className="action-sheet-info">
          <div className="action-sheet-name">{file.name}</div>
          <div className="action-sheet-meta">
            {file.is_dir ? '' : formatSize(file.size) + ' · '}{formatDate(file.modified)}
          </div>
        </div>
      </div>
      <div className="action-sheet-list">
        {!file.is_dir && (
          <button className="action-item" onClick={() => { onDownload(); onClose(); }}>
            <span className="action-icon action-icon-primary">⬇</span>
            <span>下载</span>
          </button>
        )}
        {isPreviewable && (
          <button className="action-item" onClick={() => { onPreview(); onClose(); }}>
            <span className="action-icon action-icon-primary">▶</span>
            <span>预览</span>
          </button>
        )}
        {canEdit && (
          <button className="action-item" onClick={() => { onRename(); onClose(); }}>
            <span className="action-icon">✏️</span>
            <span>重命名</span>
          </button>
        )}
        {canEdit && (
          <button className="action-item" onClick={() => { onCopy(); onClose(); }}>
            <span className="action-icon">📋</span>
            <span>复制到...</span>
          </button>
        )}
        {canEdit && (
          <button className="action-item" onClick={() => { onMove(); onClose(); }}>
            <span className="action-icon">📁</span>
            <span>移动到...</span>
          </button>
        )}
        {canDelete && (
          <button className="action-item action-item-danger" onClick={() => { onDelete(); onClose(); }}>
            <span className="action-icon action-icon-danger">🗑️</span>
            <span>删除</span>
          </button>
        )}
      </div>
    </BottomSheet>
  );
}
