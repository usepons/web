import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import App from './App';
import './index.css';
import { resolveApiUrl } from '@/lib/gateway';

const AUTH_TOKEN_KEY = 'pons_auth_token';

async function bootstrap(): Promise<void> {
  // 1. Env var takes highest priority
  if (import.meta.env.VITE_GATEWAY_AUTH_TOKEN) {
    (window as unknown as Record<string, unknown>).__GATEWAY_AUTH_TOKEN__ = import.meta.env.VITE_GATEWAY_AUTH_TOKEN;
    return;
  }

  // 2. Restore persisted token from localStorage
  const saved = localStorage.getItem(AUTH_TOKEN_KEY);
  if (saved) {
    (window as unknown as Record<string, unknown>).__GATEWAY_AUTH_TOKEN__ = saved;
    return;
  }

  // 3. Check if auth is enabled — default to requiring auth unless explicitly disabled
  try {
    const res = await fetch(resolveApiUrl('/api/auth/status') as string);
    if (res.ok) {
      const data = await res.json();
      // Auth is required unless the server explicitly says it's disabled
      if (data.authEnabled !== false) {
        (window as unknown as Record<string, unknown>).__GATEWAY_AUTH_REQUIRED__ = true;
      }
    } else {
      // Cannot verify auth status — assume auth is required for safety
      (window as unknown as Record<string, unknown>).__GATEWAY_AUTH_REQUIRED__ = true;
    }
  } catch {
    // Gateway not reachable — assume auth required; WebSocket will retry with backoff
    (window as unknown as Record<string, unknown>).__GATEWAY_AUTH_REQUIRED__ = true;
  }
}

bootstrap().then(() => {
  createRoot(document.getElementById('root')!).render(
    <BrowserRouter>
      <App />
    </BrowserRouter>,
  );
});
