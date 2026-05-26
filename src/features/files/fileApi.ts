import type { FileItem } from '@/shared/types';
import { request } from '@/shared/utils/request';

export async function listFiles(baseUrl: string, shareId: number, path: string = '') {
  const params = path ? `?path=${encodeURIComponent(path)}` : '';
  return request<FileItem[]>(`${baseUrl}/api/files/${shareId}/list${params}`, {
    headers: { 'Authorization': '' },
  });
}

export async function mkdir(baseUrl: string, shareId: number, path: string) {
  return request(`${baseUrl}/api/files/${shareId}/mkdir`, {
    method: 'POST',
    body: JSON.stringify({ path }),
  });
}

export async function renameFile(baseUrl: string, shareId: number, oldPath: string, newPath: string) {
  return request(`${baseUrl}/api/files/${shareId}/rename`, {
    method: 'POST',
    body: JSON.stringify({ old_path: oldPath, new_path: newPath }),
  });
}

export async function copyFile(baseUrl: string, shareId: number, srcPath: string, dstPath: string) {
  return request(`${baseUrl}/api/files/${shareId}/copy`, {
    method: 'POST',
    body: JSON.stringify({ src_path: srcPath, dst_path: dstPath }),
  });
}

export async function moveFile(baseUrl: string, shareId: number, srcPath: string, dstPath: string) {
  return request(`${baseUrl}/api/files/${shareId}/move`, {
    method: 'POST',
    body: JSON.stringify({ src_path: srcPath, dst_path: dstPath }),
  });
}

export async function deleteFile(baseUrl: string, shareId: number, path: string) {
  return request(`${baseUrl}/api/files/${shareId}/delete?path=${encodeURIComponent(path)}`, {
    method: 'DELETE',
  });
}
