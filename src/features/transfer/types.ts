export type TransferStatus = 'pending' | 'active' | 'paused' | 'completed' | 'failed';
export type TransferDirection = 'upload' | 'download';

export interface TransferTask {
  id: string;
  connectionId: string;
  shareId: number;
  direction: TransferDirection;
  fileName: string;
  remotePath: string;
  localPath?: string;
  publicPath?: string;
  totalBytes: number;
  transferredBytes: number;
  speedBps: number;
  status: TransferStatus;
  error?: string;
  createdAt: number;
  // 文件夹聚合
  parentId?: string;      // 子任务 → 聚合任务 id；聚合任务本身为空
  isFolder?: boolean;     // 聚合壳任务
  totalFiles?: number;    // 文件夹总文件数
  doneFiles?: number;     // 已完成文件数
  failedFiles?: number;   // 失败文件数
  // 文件夹上传重试所需（SAF）
  treeUri?: string;
  docId?: string;
}
