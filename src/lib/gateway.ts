const API_URL_KEY = 'pons:api_url';
const WS_URL_KEY = 'pons:ws_url';

export interface GatewayConfig {
  apiUrl: string;
  wsUrl: string;
}

export function getGatewayConfig(): GatewayConfig {
  return {
    apiUrl: localStorage.getItem(API_URL_KEY) ?? '',
    wsUrl: localStorage.getItem(WS_URL_KEY) ?? '',
  };
}

export function setGatewayConfig(apiUrl: string, wsUrl: string): void {
  const trimmedApi = apiUrl.trim().replace(/\/+$/, '');
  const trimmedWs = wsUrl.trim().replace(/\/+$/, '');

  if (trimmedApi) {
    localStorage.setItem(API_URL_KEY, trimmedApi);
  } else {
    localStorage.removeItem(API_URL_KEY);
  }

  if (trimmedWs) {
    localStorage.setItem(WS_URL_KEY, trimmedWs);
  } else {
    localStorage.removeItem(WS_URL_KEY);
  }

  window.dispatchEvent(new CustomEvent('pons:gateway-config-changed'));
}

export function clearGatewayConfig(): void {
  localStorage.removeItem(API_URL_KEY);
  localStorage.removeItem(WS_URL_KEY);
  window.dispatchEvent(new CustomEvent('pons:gateway-config-changed'));
}

/** Convert an API URL like http://host:port → ws://host:port/ws */
export function deriveWsUrl(apiUrl: string): string {
  const trimmed = apiUrl.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  try {
    const url = new URL(trimmed);
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    // Use standard WS port mapping: same host, /ws path
    return `${url.origin.replace(/^http/, 'ws')}/ws`;
  } catch {
    // Best-effort: just swap protocol prefix
    return trimmed.replace(/^https:/, 'wss:').replace(/^http:/, 'ws:') + '/ws';
  }
}

/**
 * Resolve a potentially relative URL against the configured gateway.
 * If apiUrl is configured and the input is a relative path, prepend apiUrl.
 */
export function resolveApiUrl(input: string | URL | Request): string | URL | Request {
  const { apiUrl } = getGatewayConfig();
  if (!apiUrl) return input;

  if (typeof input === 'string' && input.startsWith('/')) {
    return `${apiUrl}${input}`;
  }
  return input;
}
