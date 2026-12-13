import { isIP } from 'node:net';

// Single source of truth for the enforced HTTP CSP. Origins are limited to what
// the Worker renders: Sentry ingest (connect), Turnstile (script/connect/frame),
// YouTube embeds, and the canonical site iframe. Per-page script hashes without
// 'unsafe-inline' are enforced by Astro's security.csp <meta> policy.
export const CONTENT_SECURITY_POLICY =
  "default-src 'self'; script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self'; connect-src 'self' https://*.ingest.sentry.io https://*.ingest.us.sentry.io https://*.ingest.de.sentry.io https://sentry.io https://challenges.cloudflare.com; frame-src 'self' https://challenges.cloudflare.com https://www.youtube.com https://www.youtube-nocookie.com https://piyushmehta.com; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests;";

export function securityHeaders(): Record<string, string> {
  return {
    'Content-Security-Policy': CONTENT_SECURITY_POLICY,
    'X-Frame-Options': 'DENY',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'Permissions-Policy':
      'camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()',
  };
}

export const SECURITY_HEADERS = securityHeaders();

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/**
 * Headers for one response. WebKit, unlike Chromium, applies upgrade-insecure-requests to
 * http://localhost, so the plain-HTTP dev server would have its scripts rewritten to an HTTPS
 * port that does not exist. Production is HTTPS-only and keeps the directive.
 */
export function securityHeadersFor(url: URL): Record<string, string> {
  if (url.protocol !== 'http:' || !LOOPBACK_HOSTS.has(url.hostname)) return SECURITY_HEADERS;
  return {
    ...SECURITY_HEADERS,
    'Content-Security-Policy': CONTENT_SECURITY_POLICY.replace(' upgrade-insecure-requests;', ''),
  };
}

export function json(data: unknown, status = 200, headers: Readonly<Record<string, string>> = {}) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
}

/** Accept only server-provided addresses, never a browser's forwarding chain. */
export function getClientIp(request: Request, clientAddress?: string): string {
  const ip = request.headers.get('cf-connecting-ip') || clientAddress || '';
  return isIP(ip) ? ip : '';
}

/** Group IPv6 privacy addresses by /64 without collapsing IPv4-mapped clients. */
export function getRateLimitKey(ip: string): string {
  if (isIP(ip) !== 6) return ip;
  const canonical = new URL(`http://[${ip}]/`).hostname.slice(1, -1);
  const [left, right] = canonical.split('::');
  const head = left ? left.split(':') : [];
  const tail = right ? right.split(':') : [];
  const words =
    right === undefined
      ? head
      : [...head, ...Array<string>(8 - head.length - tail.length).fill('0'), ...tail];
  if (words.slice(0, 5).every((word) => word === '0') && words[5] === 'ffff') {
    const value = Number.parseInt(words[6] + words[7].padStart(4, '0'), 16);
    return [24, 16, 8, 0].map((shift) => (value >>> shift) & 255).join('.');
  }
  return `${words.slice(0, 4).join(':')}::/64`;
}

const ALLOWED_FORM_ORIGINS = new Set([
  'https://piyushmehta.com',
  'http://localhost:4321',
  'http://localhost:3000',
]);

/** Reads at most `max` bytes, including bodies without Content-Length. */
export async function readLimitedText(request: Request, max: number): Promise<string | null> {
  const declared = Number(request.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > max) return null;
  if (!request.body) return '';
  const reader = request.body.getReader();
  try {
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > max) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
    const all = new Uint8Array(size);
    let at = 0;
    for (const chunk of chunks) {
      all.set(chunk, at);
      at += chunk.byteLength;
    }
    return new TextDecoder().decode(all);
  } finally {
    reader.releaseLock();
  }
}

function requestOrigin(request: Request): string {
  const origin = request.headers.get('origin');
  if (origin) return origin;

  const referer = request.headers.get('referer');
  if (!referer) return '';
  try {
    return new URL(referer).origin;
  } catch {
    return '';
  }
}

export function isAllowedFormOrigin(request: Request): boolean {
  const origin = requestOrigin(request);
  if (ALLOWED_FORM_ORIGINS.has(origin)) return true;

  try {
    // Preview and local Worker hostnames are trusted only when the browser
    // origin matches the URL the request was actually sent to.
    return new URL(request.url).origin === origin;
  } catch {
    return false;
  }
}
