import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

const load = async () => {
  const { mock } = await import('bun:test');
  mock.module('cloudflare:workers', () => ({ env: {} }));
  return import('../src/pages/mcp');
};
type Route = Awaited<ReturnType<typeof load>>['POST'];

const call = async (handler: Route, init: RequestInit) => {
  const request = new Request('https://piyushmehta.com/mcp', init);
  return (await handler({ request } as Parameters<Route>[0])) as Response;
};
const rpc = async (method: string, params: unknown = {}) => {
  const { POST } = await load();
  const response = await call(POST, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  return (await response.json()).result;
};
const withFetch = async (stub: (url: string) => Response, run: () => Promise<void>) => {
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL) =>
    stub(String(input instanceof Request ? input.url : input))) as typeof fetch;
  try {
    await run();
  } finally {
    globalThis.fetch = original;
  }
};

describe('/mcp', () => {
  it('initializes as profile-mcp and lists every tool, resource and prompt', async () => {
    const init = await rpc('initialize', {
      protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' },
    });
    assert.equal(init.serverInfo.name, 'profile-mcp');
    const { tools } = await rpc('tools/list');
    assert.deepEqual(tools.map((t: { name: string }) => t.name), [
      'profile_summary', 'list_repos', 'get_repo', 'latest_posts', 'search_writing', 'get_decision',
    ]);
    const { resources } = await rpc('resources/list');
    assert.deepEqual(resources.map((r: { uri: string }) => r.uri), [
      'profile://bio', 'profile://decisions', 'profile://repos', 'profile://posts',
    ]);
    const { prompts } = await rpc('prompts/list');
    assert.deepEqual(prompts.map((p: { name: string }) => p.name), ['interview-me']);
  });

  it('reads posts from the feed of the origin it was called on', async () => {
    await withFetch(
      (url) => {
        assert.equal(url, 'https://piyushmehta.com/rss.xml');
        return new Response('<item><title>A &amp; B</title><link>https://piyushmehta.com/blog/a</link></item>');
      },
      async () => {
        const result = await rpc('tools/call', { name: 'latest_posts', arguments: {} });
        assert.equal(JSON.parse(result.content[0].text)[0].title, 'A & B');
      },
    );
  });

  it('never describes a private repo', async () => {
    await withFetch(
      () => Response.json({ name: 'secret', private: true, description: 'hidden' }),
      async () => {
        const result = await rpc('tools/call', { name: 'get_repo', arguments: { name: 'secret' } });
        assert.equal(result.isError, true);
        assert.doesNotMatch(result.content[0].text, /hidden/);
      },
    );
  });

  it('falls back to unauthenticated GitHub reads when the token is rejected', async () => {
    const { fetchProfile } = await import('../src/utils/mcp/sources');
    const original = globalThis.fetch;
    const auth: Array<string | null> = [];
    globalThis.fetch = (async (_url: string, init?: RequestInit) => {
      const header = new Headers(init?.headers).get('authorization');
      auth.push(header);
      return header ? new Response('{}', { status: 401 }) : Response.json({ followers: 1 });
    }) as typeof fetch;
    try {
      assert.equal((await fetchProfile({ GITHUB_TOKEN: 'expired' })).followers, 1);
      assert.deepEqual(auth, ['Bearer expired', null]);
    } finally {
      globalThis.fetch = original;
    }
  });

  it('hints on GET but declines the SSE probe so clients do not reconnect in a loop', async () => {
    const { GET } = await load();
    const hint = await call(GET, {});
    assert.equal(hint.status, 200);
    assert.match((await hint.json()).error, /POST \/mcp/);
    assert.equal((await call(GET, { headers: { Accept: 'text/event-stream' } })).status, 405);
  });
});
