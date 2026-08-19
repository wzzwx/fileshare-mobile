import { useEffect } from 'react';
import { useConnectionStore } from './connectionStore';
import { pingServer } from './connectionApi';

const POLL_INTERVAL = 15000;

export function useServerOnline() {
  const connections = useConnectionStore(s => s.connections);

  useEffect(() => {
    if (connections.length === 0) return;

    let cancelled = false;
    const pingAll = async () => {
      await Promise.all(connections.map(async conn => {
        const online = await pingServer(conn.address);
        if (!cancelled) useConnectionStore.getState().setOnline(conn.id, online);
      }));
    };

    pingAll();
    const timer = setInterval(pingAll, POLL_INTERVAL);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [connections]);
}
