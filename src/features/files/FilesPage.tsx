import { useState, useEffect, useCallback, useRef } from 'react';
import { useFileStore } from './fileStore';
import { useConnectionStore } from '@/features/connection/connectionStore';
import { useFileOperations } from './useFileOperations';
import { useSelection } from './useSelection';
import { useUpload } from '@/features/transfer/useUpload';
import { useDownload } from '@/features/transfer/useDownload';
import { startFolderUpload } from '@/features/transfer/folderUpload';
import { startFolderDownload } from '@/features/transfer/folderDownload';
import { TopBar } from '@/layout/TopBar';
import { Breadcrumb } from './components/Breadcrumb';
import { FileList } from './components/FileList';
import { FileActionSheet } from './components/FileActionSheet';
import { SelectionBar } from './components/SelectionBar';
import { FabMenu } from './components/FabMenu';
import { ShareSelector } from './components/ShareSelector';
import { Dialog } from '@/shared/components/Dialog';
import { BottomSheet } from '@/shared/components/BottomSheet';
import { toast } from '@/shared/components/Toast';
import { isPreviewable } from '@/features/preview/previewUtils';
import { PreviewPage } from '@/features/preview/PreviewPage';
import type { FileItem } from '@/shared/types';
import './files.css';

interface FilesPageProps {
  onRegisterPreview?: (open: boolean, close: (() => void) | null) => void;
}

export function FilesPage({ onRegisterPreview }: FilesPageProps) {
  const { currentPath, files, loading, selectMode, selectedFiles } = useFileStore();
  const { connected, shares, currentShareId } = useConnectionStore();
  const { refresh, createFolder, rename, remove } = useFileOperations();
  const { toggleSelect, selectAll, exitSelectMode } = useSelection();
  const { startUpload } = useUpload();
  const { startDownload } = useDownload();

  const [actionFile, setActionFile] = useState<FileItem | null>(null);
  const [actionOpen, setActionOpen] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [renameValue, setRenameValue] = useState('');
  const [mkdirOpen, setMkdirOpen] = useState(false);
  const [mkdirValue, setMkdirValue] = useState('');
  const [deleteName, setDeleteName] = useState<string | null>(null);
  const [previewFile, setPreviewFile] = useState<FileItem | null>(null);
  const [moveCopyMode, setMoveCopyMode] = useState<'copy' | 'move' | null>(null);
  const [destPath, setDestPath] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const currentShare = shares.find(s => s.share_id === currentShareId) || null;

  // Register preview state for back button
  const closePreview = useCallback(() => setPreviewFile(null), []);
  useEffect(() => {
    onRegisterPreview?.(!!previewFile, closePreview);
  }, [previewFile, closePreview, onRegisterPreview]);

  useEffect(() => {
    if (connected) refresh();
  }, [connected, currentPath, currentShareId]);

  const handleFileTap = useCallback((file: FileItem) => {
    if (selectMode) {
      toggleSelect(file.name);
      return;
    }
    if (file.is_dir) {
      const newPath = currentPath ? `${currentPath}/${file.name}` : file.name;
      useFileStore.getState().setPath(newPath);
    } else if (isPreviewable(file.name)) {
      setPreviewFile(file);
    } else {
      setActionFile(file);
      setActionOpen(true);
    }
  }, [selectMode, currentPath, toggleSelect]);

  const handleLongPress = useCallback((file: FileItem) => {
    if (selectMode) return;
    setActionFile(file);
    setActionOpen(true);
  }, [selectMode]);

  const handleDownload = useCallback((file: FileItem) => {
    if (!currentShareId) return;
    if (file.is_dir) {
      startFolderDownload(currentPath, file.name);
      return;
    }
    const remotePath = currentPath ? `${currentPath}/${file.name}` : file.name;
    startDownload(currentShareId, remotePath, file.name);
    toast.info('开始下载');
  }, [currentShareId, currentPath, startDownload]);

  const handleUploadFolder = useCallback(() => {
    startFolderUpload(currentPath);
  }, [currentPath]);

  const handleUploadFiles = useCallback((fileList: File[]) => {
    if (fileList.length === 0) return;
    startUpload(fileList, currentPath);
  }, [startUpload, currentPath]);

  const handleCopyOrMove = useCallback((mode: 'copy' | 'move') => {
    setMoveCopyMode(mode);
    setDestPath('');
  }, []);

  const confirmCopyOrMove = useCallback(async () => {
    if (!actionFile || !moveCopyMode || !currentShareId) return;
    const { copyFile, moveFile } = await import('./fileApi');
    const { token, activeId, connections } = useConnectionStore.getState();
    const conn = connections.find(c => c.id === activeId);
    if (!conn || !token) return;
    const baseUrl = conn.address.startsWith('http') ? conn.address.replace(/\/$/, '') : `http://${conn.address.replace(/\/$/, '')}`;
    const srcPath = currentPath ? `${currentPath}/${actionFile.name}` : actionFile.name;
    const targetPath = destPath ? `${destPath}/${actionFile.name}` : actionFile.name;

    try {
      if (moveCopyMode === 'copy') {
        await copyFile(baseUrl, currentShareId, srcPath, targetPath);
        toast.success('复制成功');
      } else {
        await moveFile(baseUrl, currentShareId, srcPath, targetPath);
        toast.success('移动成功');
      }
      refresh();
    } catch (e) {
      toast.error((moveCopyMode === 'copy' ? '复制' : '移动') + '失败：' + (e instanceof Error ? e.message : ''));
    }
    setMoveCopyMode(null);
  }, [actionFile, moveCopyMode, currentShareId, currentPath, destPath, refresh]);

  const handleShareChange = useCallback((shareId: number) => {
    useConnectionStore.getState().setCurrentShare(shareId);
    useFileStore.getState().setPath('');
  }, []);

  if (!connected) {
    return (
      <div className="files-page">
        <TopBar title="文件" />
        <div className="files-empty-state">
          <p>请先连接服务器</p>
        </div>
      </div>
    );
  }

  return (
    <div className="files-page">
      <TopBar
        subtitle={
          <ShareSelector
            shares={shares}
            currentShareId={currentShareId}
            onSelect={handleShareChange}
          />
        }
        right={
          selectMode ? (
            <button className="topbar-action" onClick={selectAll}>全选</button>
          ) : undefined
        }
        left={
          selectMode ? (
            <button className="topbar-action" onClick={exitSelectMode}>✕</button>
          ) : undefined
        }
      />
      {selectMode ? (
        <div className="selection-header">已选择 {selectedFiles.length} 项</div>
      ) : (
        <Breadcrumb path={currentPath} onNavigate={(p) => useFileStore.getState().setPath(p)} />
      )}
      <FileList
        files={files}
        selectedFiles={selectedFiles}
        selectMode={selectMode}
        loading={loading}
        onFileTap={handleFileTap}
        onFileLongPress={handleLongPress}
      />
      {!selectMode && (
        <FabMenu
          share={currentShare}
          onUploadFile={() => fileInputRef.current?.click()}
          onUploadPhoto={() => photoInputRef.current?.click()}
          onUploadFolder={handleUploadFolder}
          onCreateFolder={() => { setMkdirOpen(true); setMkdirValue(''); }}
        />
      )}
      {selectMode && (
        <SelectionBar
          share={currentShare}
          onDownload={() => {
            if (!currentShareId) return;
            const fileItems = files.filter(f => selectedFiles.includes(f.name) && !f.is_dir);
            fileItems.forEach(f => {
              const remotePath = currentPath ? `${currentPath}/${f.name}` : f.name;
              startDownload(currentShareId, remotePath, f.name);
            });
            if (fileItems.length > 0) toast.info(`开始下载 ${fileItems.length} 个文件`);
          }}
          onCopy={() => toast.info('批量复制开发中')}
          onMove={() => toast.info('批量移动开发中')}
          onDelete={() => {
            selectedFiles.forEach(name => remove(name));
            exitSelectMode();
          }}
        />
      )}
      <FileActionSheet
        open={actionOpen}
        file={actionFile}
        share={currentShare}
        onClose={() => setActionOpen(false)}
        onDownload={() => { if (actionFile) handleDownload(actionFile); }}
        onPreview={() => { if (actionFile) setPreviewFile(actionFile); }}
        onRename={() => { if (actionFile) { setRenameValue(actionFile.name); setRenameOpen(true); } }}
        onCopy={() => { handleCopyOrMove('copy'); }}
        onMove={() => { handleCopyOrMove('move'); }}
        onDelete={() => { if (actionFile) setDeleteName(actionFile.name); }}
      />

      {/* Preview */}
      {previewFile && currentShareId && (
        <PreviewPage
          shareId={currentShareId}
          path={currentPath ? `${currentPath}/${previewFile.name}` : previewFile.name}
          fileName={previewFile.name}
          onClose={() => setPreviewFile(null)}
        />
      )}

      {/* Copy/Move destination picker */}
      <BottomSheet
        open={!!moveCopyMode}
        onClose={() => setMoveCopyMode(null)}
        title={moveCopyMode === 'copy' ? '复制到' : '移动到'}
      >
        <div className="connection-form">
          <label className="form-label">目标路径</label>
          <input
            className="form-input"
            value={destPath}
            onChange={e => setDestPath(e.target.value)}
            placeholder="如：documents/子目录"
          />
          <button className="form-submit" onClick={confirmCopyOrMove}>
            确认{moveCopyMode === 'copy' ? '复制' : '移动'}
          </button>
        </div>
      </BottomSheet>

      {/* Hidden file inputs - placed outside visible DOM */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        style={{ position: 'absolute', opacity: 0, pointerEvents: 'none', width: 0, height: 0 }}
        onChange={(e) => {
          const files = e.target.files;
          if (files && files.length > 0) {
            handleUploadFiles(Array.from(files));
          }
          e.target.value = '';
        }}
      />
      <input
        ref={photoInputRef}
        type="file"
        multiple
        accept="image/*"
        style={{ position: 'absolute', opacity: 0, pointerEvents: 'none', width: 0, height: 0 }}
        onChange={(e) => {
          const files = e.target.files;
          if (files && files.length > 0) {
            handleUploadFiles(Array.from(files));
          }
          e.target.value = '';
        }}
      />

      <Dialog
        open={renameOpen}
        title="重命名"
        confirmText="确认"
        onConfirm={() => { if (actionFile && renameValue) rename(actionFile.name, renameValue); setRenameOpen(false); }}
        onCancel={() => setRenameOpen(false)}
      >
        <input className="dialog-input" value={renameValue} onChange={e => setRenameValue(e.target.value)} autoFocus />
      </Dialog>
      <Dialog
        open={mkdirOpen}
        title="新建文件夹"
        confirmText="创建"
        onConfirm={() => { if (mkdirValue) createFolder(mkdirValue); setMkdirOpen(false); }}
        onCancel={() => setMkdirOpen(false)}
      >
        <input className="dialog-input" value={mkdirValue} onChange={e => setMkdirValue(e.target.value)} autoFocus placeholder="文件夹名称" />
      </Dialog>
      <Dialog
        open={!!deleteName}
        title="删除"
        content={`确定删除「${deleteName}」？`}
        confirmText="删除"
        onConfirm={() => { if (deleteName) remove(deleteName); setDeleteName(null); }}
        onCancel={() => setDeleteName(null)}
        danger
      />
    </div>
  );
}
