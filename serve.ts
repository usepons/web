/**
 * Pons Web Panel — static file server.
 *
 * Serves the built Vite dist/ directory.
 * Works both locally (file://) and from JSR (https://).
 *
 * Usage:
 *   deno run -A serve.ts
 *   deno run -A serve.ts --port 5173 --gateway http://localhost:18790
 *   deno run -A serve.ts -d          # run in background
 *   deno run -A serve.ts stop        # stop background process
 *   deno run -A jsr:@pons/web      # run from JSR
 */

import { join, extname, dirname } from 'node:path';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
};

// ─── Detect local vs remote ──────────────────────────────────

const isLocal = import.meta.url.startsWith('file://');
const baseUrl = new URL('.', import.meta.url).href;

// ─── Args ────────────────────────────────────────────────────

interface ParsedArgs {
  port: number;
  gateway: string;
  hostname: string;
  daemon: boolean;
  stop: boolean;
}

function parseArgs(): ParsedArgs {
  const args = Deno.args;
  let port = 5173;
  let gateway = 'http://localhost:18790';
  let hostname = '127.0.0.1';
  let daemon = false;
  let stop = false;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--port' && args[i + 1]) port = parseInt(args[i + 1]);
    if (args[i] === '--gateway' && args[i + 1]) gateway = args[i + 1];
    if (args[i] === '--host' && args[i + 1]) hostname = args[i + 1];
    if (args[i] === '-d' || args[i] === '--daemon' || args[i] === '--background') daemon = true;
    if (args[i] === 'stop' || args[i] === '--stop') stop = true;
  }

  return { port, gateway, hostname, daemon, stop };
}

const { port, gateway, hostname, daemon, stop } = parseArgs();

// ─── PID file for daemon management ───────────────────────────

const homeDir = Deno.env.get('HOME') ?? '/tmp';
const pidDir = join(homeDir, '.pons');
const pidFile = join(pidDir, 'web.pid');

async function writePid(): Promise<void> {
  try {
    await Deno.mkdir(pidDir, { recursive: true });
    await Deno.writeTextFile(pidFile, String(Deno.pid));
  } catch { /* ignore */ }
}

async function readPid(): Promise<number | null> {
  try {
    const pid = parseInt(await Deno.readTextFile(pidFile));
    return isNaN(pid) ? null : pid;
  } catch {
    return null;
  }
}

async function removePid(): Promise<void> {
  try { await Deno.remove(pidFile); } catch { /* ignore */ }
}

// ─── Stop command ─────────────────────────────────────────────

if (stop) {
  const pid = await readPid();
  if (pid) {
    try {
      Deno.kill(pid, 'SIGTERM');
      await removePid();
      console.log(`Pons Web Panel stopped (PID ${pid})`);
    } catch {
      await removePid();
      console.log('Process not running, cleaned up PID file');
    }
  } else {
    console.log('Pons Web Panel is not running');
  }
  Deno.exit(0);
}

// ─── Daemon mode — respawn self detached ──────────────────────

if (daemon) {
  const cmd = new Deno.Command(Deno.execPath(), {
    args: ['run', '-A', import.meta.url, '--port', String(port), '--gateway', gateway, '--host', hostname],
    stdin: 'null',
    stdout: 'null',
    stderr: 'null',
  });
  const child = cmd.spawn();
  child.unref();
  console.log(`Pons Web Panel started in background (PID ${child.pid})`);
  console.log(`  http://localhost:${port}/`);
  console.log(`  Stop: deno run -A ${import.meta.url} stop`);
  Deno.exit(0);
}

// ─── Asset serving ───────────────────────────────────────────

// Cache for remote assets (JSR mode)
const remoteCache = new Map<string, { data: Uint8Array; contentType: string }>();

async function serveAsset(urlPath: string): Promise<Response> {
  const relativePath = urlPath === '/' ? 'dist/index.html' : `dist${urlPath}`;
  const ext = extname(relativePath);
  const contentType = MIME_TYPES[ext] ?? 'application/octet-stream';

  if (isLocal) {
    // Local mode — read from filesystem
    const localDir = import.meta.dirname ?? dirname(new URL(import.meta.url).pathname);
    const filePath = join(localDir, relativePath);
    try {
      const data = await Deno.readFile(filePath);
      const headers: Record<string, string> = { 'content-type': contentType };
      if (filePath.includes('/assets/')) {
        headers['cache-control'] = 'public, max-age=31536000, immutable';
      }
      return new Response(data, { headers });
    } catch {
      return new Response(null, { status: 404 });
    }
  }

  // Remote mode (JSR) — fetch from same origin, cache in memory
  const cacheKey = relativePath;
  const cached = remoteCache.get(cacheKey);
  if (cached) {
    const headers: Record<string, string> = { 'content-type': cached.contentType };
    if (cacheKey.includes('/assets/')) {
      headers['cache-control'] = 'public, max-age=31536000, immutable';
    }
    return new Response(cached.data as unknown as BodyInit, { headers });
  }

  try {
    const assetUrl = new URL(relativePath, baseUrl).href;
    const res = await fetch(assetUrl);
    if (!res.ok) return new Response(null, { status: 404 });

    const data = new Uint8Array(await res.arrayBuffer());
    remoteCache.set(cacheKey, { data, contentType });

    const headers: Record<string, string> = { 'content-type': contentType };
    if (cacheKey.includes('/assets/')) {
      headers['cache-control'] = 'public, max-age=31536000, immutable';
    }
    return new Response(data, { headers });
  } catch {
    return new Response(null, { status: 404 });
  }
}

// ─── Foreground server ────────────────────────────────────────

await writePid();

Deno.addSignalListener('SIGINT', async () => {
  await removePid();
  Deno.exit(0);
});

Deno.addSignalListener('SIGTERM', async () => {
  await removePid();
  Deno.exit(0);
});

const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self' ws: wss:; img-src 'self' data:",
};

function withSecurityHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    headers.set(key, value);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

// ─── Rate Limiting ──────────────────────────────────────────

const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 120; // requests per minute per IP

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(ip);
  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  entry.count++;
  return entry.count <= RATE_LIMIT_MAX;
}

// Periodically clean up stale rate limit entries
setInterval(() => {
  const now = Date.now();
  for (const [ip, entry] of rateLimitMap) {
    if (now > entry.resetAt) rateLimitMap.delete(ip);
  }
}, RATE_LIMIT_WINDOW_MS);

// ─── CORS Origin Validation ─────────────────────────────────

function isAllowedOrigin(origin: string | null): boolean {
  if (!origin) return true; // same-origin requests have no Origin header
  try {
    const url = new URL(origin);
    // Allow localhost on any port
    return url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname === '::1';
  } catch {
    return false;
  }
}

Deno.serve({ port, hostname }, async (req) => {
  const url = new URL(req.url);

  // CORS origin validation for mutating requests
  const origin = req.headers.get('Origin');
  if (origin && !isAllowedOrigin(origin)) {
    // Preflight
    if (req.method === 'OPTIONS') {
      return new Response(null, { status: 403 });
    }
    // Block cross-origin mutating requests
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return withSecurityHeaders(new Response(JSON.stringify({ error: 'Forbidden: cross-origin request' }), {
        status: 403,
        headers: { 'content-type': 'application/json' },
      }));
    }
  }

  // Handle CORS preflight
  if (req.method === 'OPTIONS' && origin) {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        'Access-Control-Max-Age': '86400',
      },
    });
  }

  // Rate limiting for API endpoints
  if (url.pathname.startsWith('/api/')) {
    const clientIp = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    if (!checkRateLimit(clientIp)) {
      return withSecurityHeaders(new Response(JSON.stringify({ error: 'Too many requests' }), {
        status: 429,
        headers: { 'content-type': 'application/json', 'Retry-After': '60' },
      }));
    }
  }

  // Proxy /api/* to gateway — normalize path to prevent traversal
  if (url.pathname.startsWith('/api/')) {
    const normalized = new URL(url.pathname, 'http://localhost').pathname;
    if (!normalized.startsWith('/api/')) {
      return withSecurityHeaders(new Response(JSON.stringify({ error: 'Forbidden' }), {
        status: 403,
        headers: { 'content-type': 'application/json' },
      }));
    }
    const target = `${gateway}${normalized}${url.search}`;
    try {
      const res = await fetch(new Request(target, {
        method: req.method,
        headers: req.headers,
        body: req.body,
      }));
      return withSecurityHeaders(res);
    } catch {
      return withSecurityHeaders(new Response(JSON.stringify({ error: 'Gateway unavailable' }), {
        status: 502,
        headers: { 'content-type': 'application/json' },
      }));
    }
  }

  // WebSocket upgrade — proxy to gateway
  if (req.headers.get('upgrade')?.toLowerCase() === 'websocket') {
    const wsUrl = `${gateway.replace(/^http/, 'ws')}${url.pathname}${url.search}`;
    const { socket: clientWs, response } = Deno.upgradeWebSocket(req);

    const gatewayWs = new WebSocket(wsUrl);
    gatewayWs.onmessage = (e) => { if (clientWs.readyState === WebSocket.OPEN) clientWs.send(e.data); };
    gatewayWs.onclose = () => clientWs.close();
    clientWs.onmessage = (e) => { if (gatewayWs.readyState === WebSocket.OPEN) gatewayWs.send(e.data); };
    clientWs.onclose = () => gatewayWs.close();

    return response;
  }

  // Static files
  const res = await serveAsset(url.pathname);
  if (res.status !== 404) return withSecurityHeaders(res);

  // SPA fallback — serve index.html for client-side routes
  return withSecurityHeaders(await serveAsset('/'));
});

console.log(`\n  Pons Web Panel`);
console.log(`  Local:   http://${hostname === '0.0.0.0' ? 'localhost' : hostname}:${port}/`);
console.log(`  Gateway: ${gateway}`);
console.log(`  Host:    ${hostname}${hostname === '0.0.0.0' ? ' (all interfaces — ensure auth is enabled)' : ''}`);
console.log(`  Mode:    ${isLocal ? 'local' : 'remote (JSR)'}\n`);
