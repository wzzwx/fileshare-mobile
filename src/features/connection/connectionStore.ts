import { create } from 'zustand';
import type { Connection, ConnectionState } from './types';
import { useTransferStore } from '@/features/transfer/transferStore';

function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const item = localStorage.getItem(key);
    return item ? JSON.parse(item) : fallback;
  } catch {
    return fallback;
  }
}

function saveToStorage(key: string, value: unknown) {
  localStorage.setItem(key, JSON.stringify(value));
}

export const useConnectionStore = create<ConnectionState>((set, get) => ({
  connections: loadFromStorage<Connection[]>('file-share:connections', []),
  activeId: loadFromStorage<string | null>('file-share:active-connection', null),
  token: loadFromStorage<string | null>('file-share:token', null),
  connected: false,
  onlineMap: {},
  shares: [],
  currentShareId: null,

  addConnection: (conn) => {
    const connections = [...get().connections, conn];
    saveToStorage('file-share:connections', connections);
    set({ connections });
  },

  updateConnection: (id, updates) => {
    const connections = get().connections.map(c => c.id === id ? { ...c, ...updates } : c);
    saveToStorage('file-share:connections', connections);
    set({ connections });
  },

  removeConnection: (id) => {
    const connections = get().connections.filter(c => c.id !== id);
    saveToStorage('file-share:connections', connections);
    if (get().activeId === id) {
      saveToStorage('file-share:active-connection', null);
      set({ connections, activeId: null, connected: false, token: null, shares: [], currentShareId: null });
      saveToStorage('file-share:token', null);
    } else {
      set({ connections });
    }
  },

  setActive: (id) => {
    saveToStorage('file-share:active-connection', id);
    set({ activeId: id });
    useTransferStore.getState().switchConnection(id);
  },

  setToken: (token) => {
    saveToStorage('file-share:token', token);
    set({ token });
  },

  setConnected: (val) => set({ connected: val }),
  setOnline: (id, online) => set({ onlineMap: { ...get().onlineMap, [id]: online } }),
  setShares: (shares) => set({ shares }),
  setCurrentShare: (shareId) => set({ currentShareId: shareId }),

  disconnect: () => {
    saveToStorage('file-share:token', null);
    set({ token: null, connected: false, shares: [], currentShareId: null });
    useTransferStore.getState().switchConnection(null);
  },
}));
