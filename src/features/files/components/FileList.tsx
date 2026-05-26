import type { FileItem as FileItemType } from '@/shared/types';
import { FileItem } from './FileItem';

interface FileListProps {
  files: FileItemType[];
  selectedFiles: string[];
  selectMode: boolean;
  loading: boolean;
  onFileTap: (file: FileItemType) => void;
  onFileLongPress: (file: FileItemType) => void;
}

export function FileList({ files, selectedFiles, selectMode, loading, onFileTap, onFileLongPress }: FileListProps) {
  if (loading) {
    return <div className="file-list-loading">加载中...</div>;
  }

  if (files.length === 0) {
    return <div className="file-list-empty">空目录</div>;
  }

  return (
    <div className="file-list">
      {files.map(file => (
        <FileItem
          key={file.name}
          file={file}
          selected={selectedFiles.includes(file.name)}
          selectMode={selectMode}
          onTap={() => onFileTap(file)}
          onLongPress={() => onFileLongPress(file)}
        />
      ))}
    </div>
  );
}
