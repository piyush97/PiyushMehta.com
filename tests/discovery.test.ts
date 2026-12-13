import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { onRequest as security, SECURITY_HEADERS } from '../src/middleware/security';
import { generateCanonicalUrl } from '../src/utils/og-generator';
import { escapeXml, serializeJson } from '../src/utils/xml';

describe('canonical discovery URLs', () => {
  for (const base of ['https://piyushmehta.com', 'https://piyushmehta.com/']) {
    it(`joins an Astro site URL correctly: ${base}`, () => {
      assert.equal(generateCanonicalUrl('/services/', base), 'https://piyushmehta.com/services');
      assert.equal(generateCanonicalUrl('/', base), 'https://piyushmehta.com/');
      assert.equal(generateCanonicalUrl('blog/example/', base), 'https://piyushmehta.com/blog/example');
    });
  }
  it('removes tracking, fragments and repeated slashes without changing path case', () => {
    assert.equal(generateCanonicalUrl('//blog///My-Post/?utm_source=linkedin#example', 'https://piyushmehta.com/'), 'https://piyushmehta.com/blog/My-Post');
  });
  it('requires an explicit base', () => {
    assert.throws(() => generateCanonicalUrl('/blog'), /baseUrl is required/);
  });
});

describe('script JSON serialization', () => {
  it('escapes script terminators without changing the decoded data', () => {
    const value = { title: '</script><script>alert(1)</script>', text: '<!-- & 😀' };
    const serialized = serializeJson(value);
    assert.equal(serialized.includes('<'), false);
    assert.ok(serialized.includes('\\u003c'));
    assert.deepEqual(JSON.parse(serialized), value);
  });
});

describe('security headers', () => {
  it('keeps static and Worker browser isolation policies aligned', () => {
    const headers = readFileSync(new URL('../public/_headers', import.meta.url), 'utf8');
    for (const name of ['Cross-Origin-Opener-Policy', 'Cross-Origin-Resource-Policy', 'Permissions-Policy']) {
      assert.ok(headers.includes(`${name}: ${SECURITY_HEADERS[name]}`), name);
    }
    assert.equal(SECURITY_HEADERS['Permissions-Policy'].includes('interest-cohort'), false);
  });
});

describe('HTTPS upgrade on the plain-HTTP dev server', () => {
  const cspFor = async (href: string) => {
    const request = new Request(href);
    const response = await security({ request, url: new URL(request.url) } as Parameters<typeof security>[0], async () => new Response('ok'));
    return response?.headers.get('content-security-policy') ?? '';
  };
  it('keeps upgrade-insecure-requests in production', async () => {
    assert.match(await cspFor('https://piyushmehta.com/'), /upgrade-insecure-requests/);
  });
  it('drops it only for loopback HTTP, where WebKit would upgrade dev assets to HTTPS', async () => {
    for (const href of ['http://localhost:4321/', 'http://127.0.0.1:4321/', 'http://[::1]:4321/']) {
      const csp = await cspFor(href);
      assert.doesNotMatch(csp, /upgrade-insecure-requests/, href);
      assert.match(csp, /frame-ancestors 'none';$/, href);
    }
    assert.match(await cspFor('http://piyushmehta.com/'), /upgrade-insecure-requests/);
  });
});

describe('security discovery fallback', () => {
  it('serves GET and HEAD from the same security.txt source when assets are absent', async () => {
    for (const method of ['GET', 'HEAD']) {
      const request = new Request('https://piyushmehta.com/.well-known/security.txt', { method });
      const response = await security({ request, url: new URL(request.url) } as Parameters<typeof security>[0], async () => {
        throw new Error('Security discovery must not depend on an asset lookup');
      });
      assert.ok(response);
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('content-type'), 'text/plain; charset=utf-8');
      assert.equal(await response.text(), method === 'HEAD' ? '' : readFileSync(new URL('../public/.well-known/security.txt', import.meta.url), 'utf8'));
    }
  });

  it('redirects the legacy URL without falling through to an HTML 404', async () => {
    const request = new Request('https://piyushmehta.com/security.txt');
    const response = await security({ request, url: new URL(request.url) } as Parameters<typeof security>[0], async () => new Response('missing', { status: 404 }));
    assert.equal(response?.status, 301);
    assert.equal(response?.headers.get('location'), 'https://piyushmehta.com/.well-known/security.txt');
  });
});

describe('custom feed XML', () => {
  it('escapes article data and query parameters in XML text and attributes', () => {
    assert.equal(escapeXml('https://example.com/image?a=1&b="<new>"'), 'https://example.com/image?a=1&amp;b=&quot;&lt;new&gt;&quot;');
    assert.equal(escapeXml("Piyush & 'Team'"), 'Piyush &amp; &apos;Team&apos;');
  });
});
