import { useConnectionStore } from '@/features/connection/connectionStore';
import { buildPreviewUrl } from './previewUtils';
import { getFileType } from '@/features/files/permission';
import { ImagePreview } from './ImagePreview';
import { VideoPreview } from './VideoPreview';
import { AudioPreview } from './AudioPreview';
import { TextPreview } from './TextPreview';

interface PreviewPageProps {
  shareId: number;
  path: string;
  fileName: string;
  onClose: () => void;
}

export function PreviewPage({ shareId, path, fileName, onClose }: PreviewPageProps) {
  const { token, activeId, connections } = useConnectionStore();
  const conn = connections.find(c => c.id === activeId);

  if (!conn || !token) return null;

  const baseUrl = conn.address.startsWith('http') ? conn.address.replace(/\/$/, '') : `http://${conn.address.replace(/\/$/, '')}`;
  const url = buildPreviewUrl(baseUrl, shareId, path, token);
  const type = getFileType(fileName);

  if (type === 'image') return <ImagePreview url={url} fileName={fileName} onClose={onClose} />;
  if (type === 'video') return <VideoPreview url={url} fileName={fileName} onClose={onClose} />;
  if (type === 'audio') return <AudioPreview url={url} fileName={fileName} onClose={onClose} />;
  if (type === 'text') return <TextPreview url={url} fileName={fileName} onClose={onClose} />;
  return null;
}
