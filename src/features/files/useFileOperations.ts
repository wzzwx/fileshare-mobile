import { useCallback } from 'react';
import { useFileStore } from './fileStore';
import { useConnectionStore } from '@/features/connection/connectionStore';
import { listFiles, mkdir, renameFile, copyFile, moveFile, deleteFile } from './fileApi';
import { toast } from '@/shared/components/Toast';
import { buildBaseUrl } from '@/features/connection/connectionApi';

export function useFileOperations() {
  const { currentPath } = useFileStore();

  const getConnectionInfo = useCallback(() => {
    const { token, activeId, connections, currentShareId } = useConnectionStore.getState();
    const conn = connections.find(c => c.id === activeId);
    if (!conn || !token || !currentShareId) return null;
    return { baseUrl: buildBaseUrl(conn.address), token, shareId: currentShareId };
  }, []);

  const refresh = useCallback(async () => {
    const info = getConnectionInfo();
    if (!info) return;
    useFileStore.getState().setLoading(true);
    try {
      const files = await listFiles(info.baseUrl, info.shareId, currentPath);
      useFileStore.getState().setFiles(files);
    } catch (e) {
      toast.error('加载失败');
    } finally {
      useFileStore.getState().setLoading(false);
    }
  }, [currentPath, getConnectionInfo]);

  const createFolder = useCallback(async (name: string) => {
    const info = getConnectionInfo();
    if (!info) return;
    try {
      const path = currentPath ? `${currentPath}/${name}` : name;
      await mkdir(info.baseUrl, info.shareId, path);
      toast.success('已创建');
      refresh();
    } catch (e) {
      toast.error('创建失败：' + (e instanceof Error ? e.message : ''));
    }
  }, [currentPath, getConnectionInfo, refresh]);

  const rename = useCallback(async (oldName: string, newName: string) => {
    const info = getConnectionInfo();
    if (!info) return;
    try {
      const oldPath = currentPath ? `${currentPath}/${oldName}` : oldName;
      const newPath = currentPath ? `${currentPath}/${newName}` : newName;
      await renameFile(info.baseUrl, info.shareId, oldPath, newPath);
      toast.success('已重命名');
      refresh();
    } catch (e) {
      toast.error(e instanceof Error && e.message.includes('409') ? '文件被锁定，请稍后' : '重命名失败');
    }
  }, [currentPath, getConnectionInfo, refresh]);

  const remove = useCallback(async (name: string) => {
    const info = getConnectionInfo();
    if (!info) return;
    try {
      const path = currentPath ? `${currentPath}/${name}` : name;
      await deleteFile(info.baseUrl, info.shareId, path);
      toast.success('已删除');
      refresh();
    } catch (e) {
      toast.error(e instanceof Error && e.message.includes('409') ? '文件被锁定' : '删除失败');
    }
  }, [currentPath, getConnectionInfo, refresh]);

  return { refresh, createFolder, rename, remove, copyFile: copyFile, moveFile: moveFile, getConnectionInfo };
}
