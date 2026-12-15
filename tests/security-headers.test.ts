import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

import { onRequest } from '../src/middleware/security';
import { SECURITY_HEADERS, securityHeadersFor } from '../src/utils/request-security';

type Next = Parameters<typeof onRequest>[1];

function runMiddleware(response: Response, next: Next = async () => response) {
  const url = new URL('https://piyushmehta.com/');
  const context = { request: new Request(url), url } as unknown as Parameters<typeof onRequest>[0];
  return onRequest(context, next);
}

describe('security middleware', () => {
  it('adds every required security header to a response', async () => {
    const response = await runMiddleware(
      new Response('<html></html>', { headers: { 'content-type': 'text/html' } }),
    );

    const expected = securityHeadersFor(new URL('https://piyushmehta.com/'));
    for (const [name, value] of Object.entries(expected)) {
      assert.equal(response.headers.get(name), value, `missing header: ${name}`);
    }
  });

  it('sends a non-empty CSP with the hardening directives', async () => {
    const response = await runMiddleware(new Response('ok'));
    const csp = response.headers.get('Content-Security-Policy');

    assert.ok(csp && csp.length > 0, 'CSP header missing or empty');
    for (const directive of [
      "default-src 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
      'upgrade-insecure-requests',
    ]) {
      assert.ok(csp.includes(directive), `CSP missing directive: ${directive}`);
    }
  });

  it('preserves status and body of the original response', async () => {
    const body = 'not found';
    const response = await runMiddleware(
      new Response(body, { status: 404, statusText: 'Not Found' }),
    );

    assert.equal(response.status, 404);
    assert.equal(response.statusText, 'Not Found');
    assert.equal(await response.text(), body);
  });

  it('never overwrites a header the response already set', async () => {
    const response = await runMiddleware(
      new Response('ok', { headers: { 'Referrer-Policy': 'no-referrer' } }),
    );

    assert.equal(response.headers.get('Referrer-Policy'), 'no-referrer');
  });
});

describe('securityHeadersFor', () => {
  it('keeps upgrade-insecure-requests on HTTPS origins', () => {
    const headers = securityHeadersFor(new URL('https://piyushmehta.com/'));
    assert.equal(headers['Content-Security-Policy'], SECURITY_HEADERS['Content-Security-Policy']);
    assert.ok(headers['Content-Security-Policy'].includes('upgrade-insecure-requests'));
  });

  it('drops upgrade-insecure-requests for plain-HTTP loopback dev server', () => {
    const headers = securityHeadersFor(new URL('http://localhost:4321/'));
    assert.ok(!headers['Content-Security-Policy'].includes('upgrade-insecure-requests'));
    assert.equal(headers['X-Frame-Options'], SECURITY_HEADERS['X-Frame-Options']);
  });
});
