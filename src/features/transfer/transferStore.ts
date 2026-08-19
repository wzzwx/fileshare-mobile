import { create } from 'zustand';
import type { TransferTask, TransferDirection, TransferStatus } from './types';

let currentConnectionId: string | null = null;

function storageKey(connectionId: string): string {
  return `file-share:transfers:${connectionId}`;
}

function loadTasksForConnection(connectionId: string): TransferTask[] {
  try {
    const item = localStorage.getItem(storageKey(connectionId));
    if (!item) return [];
    const tasks: TransferTask[] = JSON.parse(item);
    return tasks.map(t => {
      if (t.status === 'active' || t.status === 'pending') {
        return { ...t, status: 'failed' as TransferStatus, error: '应用重启' };
      }
      return t;
    });
  } catch {
    return [];
  }
}

function saveTasksForConnection(connectionId: string, tasks: TransferTask[]) {
  localStorage.setItem(storageKey(connectionId), JSON.stringify(tasks));
}

interface TransferState {
  tasks: TransferTask[];
  addTask: (task: TransferTask) => void;
  updateTask: (id: string, updates: Partial<TransferTask>) => void;
  removeTask: (id: string) => void;
  removeTasks: (ids: string[]) => void;
  getActiveTasks: (direction: TransferDirection) => TransferTask[];
  switchConnection: (connectionId: string | null) => void;
  clearCompleted: () => void;
}

export const useTransferStore = create<TransferState>((set, get) => ({
  tasks: [],

  addTask: (task) => {
    const tasks = [...get().tasks, task];
    if (currentConnectionId) saveTasksForConnection(currentConnectionId, tasks);
    set({ tasks });
  },

  updateTask: (id, updates) => {
    const tasks = get().tasks.map(t => t.id === id ? { ...t, ...updates } : t);
    if (currentConnectionId) saveTasksForConnection(currentConnectionId, tasks);
    set({ tasks });
  },

  removeTask: (id) => {
    const tasks = get().tasks.filter(t => t.id !== id);
    if (currentConnectionId) saveTasksForConnection(currentConnectionId, tasks);
    set({ tasks });
  },

  removeTasks: (ids) => {
    const idSet = new Set(ids);
    const tasks = get().tasks.filter(t => !idSet.has(t.id));
    if (currentConnectionId) saveTasksForConnection(currentConnectionId, tasks);
    set({ tasks });
  },

  getActiveTasks: (direction) => {
    return get().tasks.filter(t => t.direction === direction && (t.status === 'active' || t.status === 'pending' || t.status === 'paused'));
  },

  switchConnection: (connectionId) => {
    currentConnectionId = connectionId;
    if (connectionId) {
      const tasks = loadTasksForConnection(connectionId);
      set({ tasks });
    } else {
      set({ tasks: [] });
    }
  },

  clearCompleted: () => {
    const tasks = get().tasks.filter(t => t.status !== 'completed');
    if (currentConnectionId) saveTasksForConnection(currentConnectionId, tasks);
    set({ tasks });
  },
}));

/**
 * 由子任务派生聚合任务的展示字段（字节进度、速度、文件计数、状态）。
 * 文件夹级 取消/暂停/恢复 由编排层显式设置状态（此时子任务状态已同步），
 * 这里的重算只做增量更新，不会覆盖编排层设置。
 */
function deriveFolderUpdates(parent: TransferTask, children: TransferTask[]): Partial<TransferTask> | null {
  if (children.length === 0) return null;
  const transferredBytes = children.reduce((s, c) => s + c.transferredBytes, 0);
  const speedBps = children.reduce((s, c) => s + (c.status === 'active' ? c.speedBps : 0), 0);
  const doneFiles = children.filter(c => c.status === 'completed').length;
  const failedFiles = children.filter(c => c.status === 'failed').length;

  let status = parent.status;
  if (status === 'active' || status === 'pending') {
    if (doneFiles + failedFiles === children.length) {
      status = failedFiles > 0 ? 'failed' : 'completed';
    } else if (children.some(c => c.status === 'active' || c.status === 'pending')) {
      status = 'active';
    } else if (children.some(c => c.status === 'paused')) {
      status = 'paused';
    }
  }

  const updates: Partial<TransferTask> = {
    transferredBytes,
    speedBps,
    doneFiles,
    failedFiles,
    totalFiles: children.length,
    status,
    ...(status === 'failed' && parent.status !== 'failed' ? { error: `${failedFiles} 个文件失败` } : {}),
    ...(status === 'completed' ? { speedBps: 0 } : {}),
  };

  const changed = (Object.keys(updates) as (keyof TransferTask)[]).some(k => updates[k] !== parent[k]);
  return changed ? updates : null;
}

// 订阅子任务变化，自动重算聚合任务
useTransferStore.subscribe((state) => {
  const parentIds = new Set<string>();
  for (const t of state.tasks) {
    if (t.parentId) parentIds.add(t.parentId);
  }
  for (const pid of parentIds) {
    const parent = state.tasks.find(t => t.id === pid);
    if (!parent) continue;
    const children = state.tasks.filter(t => t.parentId === pid);
    const updates = deriveFolderUpdates(parent, children);
    if (updates) {
      useTransferStore.getState().updateTask(pid, updates);
    }
  }
});
