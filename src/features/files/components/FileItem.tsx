import type { FileItem as FileItemType } from '@/shared/types';
import { formatSize, formatDate } from '@/shared/utils/format';
import { FileIcon } from './FileIcon';
import './FileItem.css';

interface FileItemProps {
  file: FileItemType;
  selected: boolean;
  selectMode: boolean;
  onTap: () => void;
  onLongPress: () => void;
}

export function FileItem({ file, selected, selectMode, onTap, onLongPress }: FileItemProps) {
  let longPressTimer: number | null = null;

  const handleTouchStart = () => {
    longPressTimer = window.setTimeout(() => {
      longPressTimer = null;
      onLongPress();
    }, 500);
  };

  const handleTouchEnd = () => {
    if (longPressTimer !== null) {
      clearTimeout(longPressTimer);
      longPressTimer = null;
      onTap();
    }
  };

  const handleTouchMove = () => {
    if (longPressTimer !== null) {
      clearTimeout(longPressTimer);
      longPressTimer = null;
    }
  };

  return (
    <div
      className={`file-item ${selected ? 'file-item-selected' : ''}`}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onTouchMove={handleTouchMove}
      onClick={selectMode ? onTap : undefined}
    >
      {selectMode && (
        <div className={`file-item-checkbox ${selected ? 'file-item-checkbox-checked' : ''}`}>
          {selected && '✓'}
        </div>
      )}
      <FileIcon name={file.name} isDir={file.is_dir} />
      <div className="file-item-info">
        <div className="file-item-name">{file.name}</div>
        <div className="file-item-meta">
          {file.is_dir ? '' : formatSize(file.size) + ' · '}{formatDate(file.modified)}
        </div>
      </div>
    </div>
  );
}
