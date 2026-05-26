import { getFileType } from '../permission';
import './FileIcon.css';

interface FileIconProps {
  name: string;
  isDir: boolean;
}

const iconMap: Record<string, string> = {
  folder: '📁',
  image: '🖼️',
  video: '🎬',
  text: '📝',
  audio: '🎵',
  pdf: '📕',
  other: '📄',
};

export function FileIcon({ name, isDir }: FileIconProps) {
  const type = isDir ? 'folder' : getFileType(name);
  return (
    <div className={`file-icon file-icon-${type}`}>
      {iconMap[type] || iconMap.other}
    </div>
  );
}
