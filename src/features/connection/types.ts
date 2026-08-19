import type { Share } from '@/shared/types';

export interface Connection {
  id: string;
  name: string;
  address: string;
  username: string;
  password: string;
  last_used?: string;
}

export interface ConnectionState {
  connections: Connection[];
  activeId: string | null;
  token: string | null;
  connected: boolean;
  onlineMap: Record<string, boolean>;
  shares: Share[];
  currentShareId: number | null;
  // actions
  addConnection: (conn: Connection) => void;
  updateConnection: (id: string, updates: Partial<Connection>) => void;
  removeConnection: (id: string) => void;
  setActive: (id: string | null) => void;
  setToken: (token: string | null) => void;
  setConnected: (val: boolean) => void;
  setOnline: (id: string, online: boolean) => void;
  setShares: (shares: Share[]) => void;
  setCurrentShare: (shareId: number | null) => void;
  disconnect: () => void;
}
