type RequestOptions = RequestInit & { params?: Record<string, string> };

let tokenGetter: (() => string | null) | null = null;
let onUnauthorized: ((token: string) => void) | null = null;

export function configureRequest(opts: {
  getToken: () => string | null;
  onUnauthorized: (token: string) => void;
}) {
  tokenGetter = opts.getToken;
  onUnauthorized = opts.onUnauthorized;
}

export async function request<T = any>(url: string, options: RequestOptions = {}): Promise<T> {
  const { params, ...init } = options;
  const token = tokenGetter?.();

  if (params) {
    const searchParams = new URLSearchParams(params);
    url += (url.includes('?') ? '&' : '?') + searchParams.toString();
  }

  const headers: Record<string, string> = {
    ...(init.headers as Record<string, string>),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  if (init.body && typeof init.body === 'string') {
    headers['Content-Type'] = 'application/json';
  }

  const resp = await fetch(url, { ...init, headers });

  if (resp.status === 401) {
    if (token) onUnauthorized?.(token);
    throw new Error('未授权');
  }
  if (!resp.ok) {
    const text = await resp.text().catch(() => '');
    throw new Error(text || `HTTP ${resp.status}`);
  }

  const contentType = resp.headers.get('content-type');
  if (contentType?.includes('application/json')) {
    return resp.json();
  }
  return resp.text() as any;
}
