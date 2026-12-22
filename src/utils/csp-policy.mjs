/**
 * Single source of truth for Content-Security-Policy directives across:
 *   - astro.config.mjs (strict per-page <meta> script hashes)
 *   - src/utils/request-security.ts (Cloudflare Worker middleware HTTP header)
 *   - public/_headers (static edge header, synced via scripts/sync-headers.mjs)
 */

export const ASTRO_CSP_DIRECTIVES = [
  "default-src 'self'",
  "img-src 'self' data: blob: https:",
  "font-src 'self'",
  "connect-src 'self' https://*.ingest.sentry.io https://*.ingest.us.sentry.io https://*.ingest.de.sentry.io https://sentry.io https://challenges.cloudflare.com",
  "frame-src 'self' https://challenges.cloudflare.com https://www.youtube.com https://www.youtube-nocookie.com https://piyushmehta.com",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
];

export const ASTRO_SCRIPT_RESOURCES = ["'self'", 'https://challenges.cloudflare.com'];
export const ASTRO_STYLE_RESOURCES = ["'self'", "'unsafe-inline'"];

export const HTTP_CSP_POLICY =
  [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com`,
    `style-src ${ASTRO_STYLE_RESOURCES.join(' ')}`,
    ...ASTRO_CSP_DIRECTIVES.slice(1),
    "frame-ancestors 'none'",
    'upgrade-insecure-requests',
  ].join('; ') + ';';

export const EMBED_HTTP_CSP_POLICY = HTTP_CSP_POLICY.replace(
  "frame-ancestors 'none'",
  'frame-ancestors *',
);
