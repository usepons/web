import { resolveApiUrl } from '@/lib/gateway';

/**
 * Authenticated fetch wrapper.
 * Automatically adds the Authorization header using the bootstrap token.
 * On 401, clears the persisted token and dispatches an event so the UI
 * can show the auth gate.
 */
export function apiFetch(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const token =
    import.meta.env.VITE_GATEWAY_AUTH_TOKEN ||
    (window as unknown as Record<string, unknown>).__GATEWAY_AUTH_TOKEN__;

  // Resolve relative paths against configured gateway URL
  const resolved = resolveApiUrl(input);

  const doFetch = (): Promise<Response> => {
    if (!token) return fetch(resolved, init);

    const headers = new Headers(init?.headers);
    if (!headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${token}`);
    }
    return fetch(resolved, { ...init, headers });
  };

  return doFetch().then((res) => {
    if (res.status === 401) {
      localStorage.removeItem('pons_auth_token');
      delete (window as unknown as Record<string, unknown>).__GATEWAY_AUTH_TOKEN__;
      window.dispatchEvent(new CustomEvent('pons:auth-expired'));
    }
    return res;
  });
}
