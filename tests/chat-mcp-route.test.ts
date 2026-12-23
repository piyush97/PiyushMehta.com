import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { clearSourceCache } from '../src/utils/mcp/sources';


const repo = (description: string, extra: Record<string, unknown> = {}) => ({
  name: 'demo', description, language: 'TypeScript', stargazers_count: 1, topics: [],
  homepage: '', pushed_at: '2026-12-01T00:00:00Z', archived: false, html_url: 'https://github.com/piyush97/demo',
  ...extra,
});

const realFetch = globalThis.fetch;
const stubFetch = (stub: () => Promise<Response>) => {
  globalThis.fetch = stub as unknown as typeof fetch;
};

// No test here may reach the network; each one that needs a source stubs it.
import { beforeEach, afterEach } from 'node:test';
beforeEach(() => {
  clearSourceCache();
  stubFetch(async () => new Response('', { status: 503 }));
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

describe('POST /api/chat mcp wiring', () => {
  it('attaches MCP context only when enabled, non-meta, and approved by the classifier', async () => {
    const { mock } = await import('bun:test');
    const { MockLanguageModelV4 } = await import('ai/test');
    const { setIndex, getCachedIndex, Bm25 } = await import('../src/utils/chat/retrieve');
    const { signSession } = await import('../src/utils/chat/session');
    const previousIndex = getCachedIndex();
    const secret = 'route-test-session-secret-value';
    mock.module('varlock/env', () => ({ ENV: { CHAT_SESSION_SECRET: secret } }));
    const originalRedis = { ...(await import('../src/utils/redis')) };
    const originalModels = { ...(await import('../src/utils/chat/models')) };
    const cfEnv: Record<string, unknown> = {
      GITHUB_LOGIN: '',
      BLOG_RSS: '',
      ASSETS: {
        fetch: async (input: RequestInfo | URL) => {
          const url = String(input instanceof Request ? input.url : input);
          if (url.endsWith('/_chat/index.json')) {
            return Response.json({
              docs: [{ id: 'facts:0', title: 'About', url: '/about', text: 'Piyush Mehta is an engineer.' }],
            });
          }
          if (url.endsWith('/rss.xml')) {
            rssUrls.push(url);
            return new Response(
              '<rss><channel><item><title>Route Post</title><link>https://piyushmehta.com/blog/route-post</link><description>Live excerpt.</description></item></channel></rss>',
            );
          }
          return new Response('', { status: 404 });
        },
      },
    };
    const rssUrls: string[] = [];
    const githubUrls: string[] = [];
    const prompts: string[] = [];
    let verdict: 'yes' | 'no' = 'yes';
    let githubStatus = 200;

    setIndex(undefined as unknown as Bm25);
    mock.module('cloudflare:workers', () => ({ env: cfEnv }));
    mock.module('../src/utils/redis', () => ({
      ...originalRedis,
      reactionRedis: { incr: async () => 1, expire: async () => 1 },
      createRatelimit: () => ({
        limit: async () => ({ success: true, limit: 10, remaining: 9, reset: Date.now() + 60_000 }),
      }),
    }));
    mock.module('../src/utils/chat/models', () => ({
      ...originalModels,
      chatModels: () => [
        {
          name: 'mock',
          classifier: async () => verdict,
          model: new MockLanguageModelV4({
            doStream: async ({ prompt }) => {
              prompts.push(JSON.stringify(prompt));
              return {
                stream: new ReadableStream({
                  start(c) {
                    c.enqueue({ type: 'stream-start', warnings: [] });
                    c.enqueue({ type: 'text-start', id: '1' });
                    c.enqueue({ type: 'text-delta', id: '1', delta: 'Grounded answer.' });
                    c.enqueue({ type: 'text-end', id: '1' });
                    c.enqueue({
                      type: 'finish',
                      finishReason: { unified: 'stop', raw: 'stop' },
                      usage: { inputTokens: { total: 1 }, outputTokens: { total: 1 } },
                    });
                    c.close();
                  },
                }),
              };
            },
          }),
        },
      ],
    }));
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input instanceof Request ? input.url : input);
      githubUrls.push(url);
      if (githubStatus !== 200) return new Response('', { status: githubStatus });
      return Response.json([repo('Live repo description')]);
    }) as typeof fetch;

    try {
      // Cache-busted so the plain specifier stays clean for other files sharing this process.
      const { POST } = await import('../src/pages/api/chat?mcp-route-test=1');
      const session = await signSession(secret, '203.0.113.20');
      const ask = async (text: string, mcp?: boolean) => {
        const request = new Request('https://preview.piyushmehta.com/api/chat', {
          method: 'POST',
          headers: {
            Origin: 'https://preview.piyushmehta.com',
            'Content-Type': 'application/json',
            'CF-Connecting-IP': '203.0.113.20',
            'x-chat-session': session,
          },
          body: JSON.stringify({
            ...(mcp === undefined ? {} : { mcp }),
            messages: [{ role: 'user', parts: [{ type: 'text', text }] }],
          }),
        });
        const res = (await POST({
          request,
          url: new URL(request.url),
          clientAddress: '203.0.113.20',
          locals: {},
        } as Parameters<typeof POST>[0])) as Response;
        return { res, body: await res.text() };
      };

      // mcp: true on a repo question fetches live GitHub repos (defaulting empty GITHUB_LOGIN to piyush97)
      // and injects <mcp_context> into the prompt.
      const on = await ask('Show his repos', true);
      assert.equal(on.res.status, 200);
      assert.deepEqual(githubUrls, ['https://api.github.com/users/piyush97/repos?per_page=100&sort=pushed']);
      assert.match(prompts.at(-1) ?? '', /<mcp_context/);
      assert.match(prompts.at(-1) ?? '', /Live repo description/);

      // mcp: false and omitted skip MCP entirely.
      clearSourceCache();
      githubUrls.length = 0;
      const off = await ask('Show his repos', false);
      assert.equal(off.res.status, 200);
      assert.deepEqual(githubUrls, []);
      assert.doesNotMatch(prompts.at(-1) ?? '', /<mcp_context/);

      const omitted = await ask('Show his repos');
      assert.equal(omitted.res.status, 200);
      assert.deepEqual(githubUrls, []);
      assert.doesNotMatch(prompts.at(-1) ?? '', /<mcp_context/);

      // Meta questions skip MCP even when mcp: true.
      const meta = await ask('hello', true);
      assert.equal(meta.res.status, 200);
      assert.deepEqual(githubUrls, []);
      assert.doesNotMatch(prompts.at(-1) ?? '', /<mcp_context/);

      // Classifier refusal skips MCP so refused requests do not spend GitHub quota.
      verdict = 'no';
      const refused = await ask('Show his repos', true);
      assert.equal(refused.res.headers.get('x-chat-source'), 'refusal');
      assert.deepEqual(githubUrls, []);

      // Empty BLOG_RSS defaults to the request origin's /rss.xml (matching /mcp).
      verdict = 'yes';
      const posts = await ask('What are his latest posts?', true);
      assert.equal(posts.res.status, 200);
      assert.deepEqual(rssUrls, ['https://preview.piyushmehta.com/rss.xml']);
      assert.match(prompts.at(-1) ?? '', /Route Post/);

      // Source failure still returns a 200 streamed answer grounded in BM25.
      clearSourceCache();
      githubStatus = 503;
      const failed = await ask('Show his repos', true);
      assert.equal(failed.res.status, 200);
      const streamed = failed.body
        .split('\n')
        .filter((line) => line.startsWith('data: {'))
        .map((line) => JSON.parse(line.slice(6)) as { type?: string; delta?: string })
        .filter((ev) => ev.type === 'text-delta')
        .map((ev) => ev.delta ?? '')
        .join('');
      assert.equal(streamed, 'Grounded answer.');
      assert.doesNotMatch(prompts.at(-1) ?? '', /<mcp_context/);
    } finally {
      setIndex(previousIndex as unknown as Bm25);
      mock.module('cloudflare:workers', () => ({ env: {} }));
      mock.module('varlock/env', () => ({ ENV: {} }));
      mock.module('../src/utils/redis', () => originalRedis);
      mock.module('../src/utils/chat/models', () => originalModels);
      mock.restore();
    }
  });
});

