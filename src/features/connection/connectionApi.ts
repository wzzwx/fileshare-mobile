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
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2000);
    await fetch(`${buildBaseUrl(address)}/api/auth/login`, {
      method: 'OPTIONS',
      signal: controller.signal,
    });
    clearTimeout(timeout);
    return true;
  } catch {
    return false;
  }
}
