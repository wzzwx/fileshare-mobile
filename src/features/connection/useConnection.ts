import { useCallback } from 'react';
import { useConnectionStore } from './connectionStore';
import { login, fetchShares, buildBaseUrl } from './connectionApi';
import { toast } from '@/shared/components/Toast';
import { useTransferStore } from '@/features/transfer/transferStore';
import type { Connection } from './types';

export function useConnection() {
  const connect = useCallback(async (connection: Connection, password: string) => {
    try {
      const baseUrl = buildBaseUrl(connection.address);
      const result = await login(baseUrl, connection.username, password);
      // 跨 await 必须用 getState() 重新取值，否则可能拿到陈旧快照覆盖后续更新
      const store = useConnectionStore.getState();
      store.setToken(result.token);
      store.setActive(connection.id);
      store.updateConnection(connection.id, { last_used: new Date().toISOString() });

      const shares = await fetchShares(baseUrl, result.token);
      const store2 = useConnectionStore.getState();
      store2.setShares(shares);
      if (shares.length > 0) {
        store2.setCurrentShare(shares[0].share_id);
      }
      store2.setConnected(true);
      toast.success('连接成功');
    } catch (e) {
      toast.error('连接失败：' + (e instanceof Error ? e.message : '未知错误'));
      throw e;
    }
  }, []);

  const disconnect = useCallback(() => {
    useConnectionStore.getState().disconnect();
    toast.info('已断开连接');
  }, []);

  const tryReconnect = useCallback(async () => {
    const { token, activeId, connections } = useConnectionStore.getState();
    if (!token || !activeId) return false;
    const conn = connections.find(c => c.id === activeId);
    if (!conn) return false;

    try {
      const baseUrl = buildBaseUrl(conn.address);
      const shares = await fetchShares(baseUrl, token);
      const store = useConnectionStore.getState();
      store.setShares(shares);
      if (shares.length > 0 && !store.currentShareId) {
        store.setCurrentShare(shares[0].share_id);
      }
      store.setConnected(true);
      // Ensure transfer store loads tasks for this connection
      useTransferStore.getState().switchConnection(activeId);
      return true;
    } catch {
      useConnectionStore.getState().disconnect();
      return false;
    }
  }, []);

  return { connect, disconnect, tryReconnect };
}
