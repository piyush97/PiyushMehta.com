import type { MiddlewareHandler } from 'astro';
import securityText from '../../public/.well-known/security.txt?raw';
import { securityHeadersFor } from '../utils/request-security';

export { SECURITY_HEADERS } from '../utils/request-security';

export const onRequest: MiddlewareHandler = async ({ request, url }, next) => {
  const isRead = request.method === 'GET' || request.method === 'HEAD';
  let response: Response;
  if (isRead && url.pathname === '/.well-known/security.txt') {
    response = new Response(request.method === 'HEAD' ? null : securityText, {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'public, max-age=86400',
      },
    });
  } else if (isRead && url.pathname === '/security.txt') {
    response = Response.redirect(new URL('/.well-known/security.txt', url), 301);
  } else {
    response = await next();
  }

  const newHeaders = new Headers(response.headers);
  for (const [key, value] of Object.entries(securityHeadersFor(url))) {
    if (!newHeaders.has(key)) newHeaders.set(key, value);
  }
  // Only a real embed page may be framed; the 404 shell under this prefix keeps DENY.
  if (response.status === 200 && url.pathname.startsWith('/lab/embed/')) {
    newHeaders.delete('X-Frame-Options');
    const csp = newHeaders.get('Content-Security-Policy');
    if (csp)
      newHeaders.set(
        'Content-Security-Policy',
        csp.replace("frame-ancestors 'none'", 'frame-ancestors *'),
      );
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: newHeaders,
  });
};

export default onRequest;
