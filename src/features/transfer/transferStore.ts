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
