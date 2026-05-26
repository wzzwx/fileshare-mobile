import type { Share, Permission } from '@/shared/types';

export function hasPermission(share: Share | null, perm: Permission): boolean {
  if (!share) return false;
  return share.permission.split(',').includes(perm);
}

export function getFileType(name: string): 'folder' | 'image' | 'video' | 'text' | 'audio' | 'pdf' | 'other' {
  const ext = name.split('.').pop()?.toLowerCase() || '';
  if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'svg'].includes(ext)) return 'image';
  if (['mp4', 'webm', 'mov', 'avi', 'mkv'].includes(ext)) return 'video';
  if (['txt', 'md', 'json', 'yaml', 'yml', 'xml', 'log', 'csv', 'js', 'ts', 'py', 'rs', 'go', 'java', 'html', 'css'].includes(ext)) return 'text';
  if (['mp3', 'wav', 'flac', 'aac', 'ogg'].includes(ext)) return 'audio';
  if (ext === 'pdf') return 'pdf';
  return 'other';
}
