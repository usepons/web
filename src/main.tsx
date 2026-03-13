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

  // 3. Check if auth is enabled — if so, prompt will be shown by App
  try {
    const res = await fetch(resolveApiUrl('/api/auth/status') as string);
    if (res.ok) {
      const data = await res.json();
      if (data.authEnabled) {
        (window as unknown as Record<string, unknown>).__GATEWAY_AUTH_REQUIRED__ = true;
      }
    }
  } catch {
    // Gateway may not be reachable yet — WebSocket will retry with backoff
  }
}

bootstrap().then(() => {
  createRoot(document.getElementById('root')!).render(
    <BrowserRouter>
      <App />
    </BrowserRouter>,
  );
});
