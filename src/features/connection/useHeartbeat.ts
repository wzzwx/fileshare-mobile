import { useEffect, useRef } from 'react';
import { heartbeat } from './connectionApi';

export function useHeartbeat(
  baseUrl: string | null,
  token: string | null,
  onDisconnect: () => void,
) {
  const failCountRef = useRef(0);
  const intervalRef = useRef<number>(undefined as unknown as number);
  const onDisconnectRef = useRef(onDisconnect);
  onDisconnectRef.current = onDisconnect;

  useEffect(() => {
    if (!baseUrl || !token) {
      clearInterval(intervalRef.current);
      return;
    }

    failCountRef.current = 0;

    intervalRef.current = window.setInterval(async () => {
      try {
        const resp = await heartbeat(baseUrl, token);
        if (resp.ok) {
          failCountRef.current = 0;
        } else {
          failCountRef.current++;
        }
      } catch {
        failCountRef.current++;
      }
      if (failCountRef.current >= 2) {
        clearInterval(intervalRef.current);
        onDisconnectRef.current();
      }
    }, 3000);

    return () => clearInterval(intervalRef.current);
  }, [baseUrl, token]);
}
