import { invoke } from '@tauri-apps/api/core';
import type { Share } from '@/shared/types';
import { request } from '@/shared/utils/request';

export function buildBaseUrl(address: string): string {
  const addr = address.startsWith('http') ? address : `http://${address}`;
  return addr.replace(/\/$/, '');
}

export async function login(baseUrl: string, username: string, password: string) {
  return request<{ token: string; user_id: number; username: string }>(
    `${baseUrl}/api/auth/login`,
    { method: 'POST', body: JSON.stringify({ username, password }) }
  );
}

export async function heartbeat(baseUrl: string, token: string) {
  return fetch(`${baseUrl}/api/heartbeat`, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${token}` },
  });
}

export async function fetchShares(baseUrl: string, token: string) {
  return request<Share[]>(`${baseUrl}/api/shares/mine`, {
    headers: { 'Authorization': `Bearer ${token}` },
  });
}

export async function pingServer(address: string): Promise<boolean> {
  try {
    const tcpAddr = address.replace(/^https?:\/\//, '').replace(/\/+$/, '');
    return await invoke<boolean>('ping_server', { address: tcpAddr });
  } catch {
    return false;
  }
}
