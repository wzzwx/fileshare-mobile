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
}
