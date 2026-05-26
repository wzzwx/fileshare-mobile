import { useCallback } from 'react';
import { useConnectionStore } from './connectionStore';
import { login, fetchShares, buildBaseUrl } from './connectionApi';
import { toast } from '@/shared/components/Toast';
import { useTransferStore } from '@/features/transfer/transferStore';
import type { Connection } from './types';

export function useConnection() {
  const store = useConnectionStore();

  const connect = useCallback(async (connection: Connection, password: string) => {
    try {
      const baseUrl = buildBaseUrl(connection.address);
      const result = await login(baseUrl, connection.username, password);
      store.setToken(result.token);
      store.setActive(connection.id);
      store.updateConnection(connection.id, { last_used: new Date().toISOString() });

      const shares = await fetchShares(baseUrl, result.token);
      store.setShares(shares);
      if (shares.length > 0) {
        store.setCurrentShare(shares[0].share_id);
      }
      store.setConnected(true);
      toast.success('连接成功');
    } catch (e) {
      toast.error('连接失败：' + (e instanceof Error ? e.message : '未知错误'));
      throw e;
    }
  }, [store]);

  const disconnect = useCallback(() => {
    store.disconnect();
    toast.info('已断开连接');
  }, [store]);

  const tryReconnect = useCallback(async () => {
    const { token, activeId, connections } = useConnectionStore.getState();
    if (!token || !activeId) return false;
    const conn = connections.find(c => c.id === activeId);
    if (!conn) return false;

    try {
      const baseUrl = buildBaseUrl(conn.address);
      const shares = await fetchShares(baseUrl, token);
      store.setShares(shares);
      if (shares.length > 0 && !store.currentShareId) {
        store.setCurrentShare(shares[0].share_id);
      }
      store.setConnected(true);
      // Ensure transfer store loads tasks for this connection
      useTransferStore.getState().switchConnection(activeId);
      return true;
    } catch {
      store.disconnect();
      return false;
    }
  }, [store]);

  return { connect, disconnect, tryReconnect };
}
