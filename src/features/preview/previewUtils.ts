import { getFileType } from '@/features/files/permission';

export function buildPreviewUrl(baseUrl: string, shareId: number, path: string, token: string): string {
  return `${baseUrl}/api/files/${shareId}/preview?path=${encodeURIComponent(path)}&token=${encodeURIComponent(token)}`;
}

export function isPreviewable(fileName: string): boolean {
  const type = getFileType(fileName);
  return type === 'image' || type === 'video' || type === 'audio' || type === 'text';
}
