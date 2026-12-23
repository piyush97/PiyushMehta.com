import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, it } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { ElicitRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { MockLanguageModelV4 } from 'ai/test';
import { stripMdx } from '../scripts/chat-index/strip-mdx';
import { askPiyush } from '../src/utils/mcp/ask';
import { DECISIONS } from '../src/utils/mcp/data';
import { buildDecisionGraph, summarizeContributions, summarizeStatus } from '../src/utils/mcp/insights';
import { createProfileServer } from '../src/utils/mcp/server';
import { clearSourceCache, fetchProfile, fetchRepo, paginate } from '../src/utils/mcp/sources';
import { Bm25, getCachedIndex, setIndex } from '../src/utils/chat/retrieve';

const load = async () => {
  const { mock } = await import('bun:test');
  mock.module('cloudflare:workers', () => ({ env: {} }));
  // redis.ts reads ENV at import time; without credentials ask_piyush gets no model.
  mock.module('varlock/env', () => ({ ENV: {} }));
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

const callTool = (name: string, args: unknown = {}) => rpc('tools/call', { name, arguments: args });

const DOCS = [
  { id: 'post:a:0', title: 'Agent cost control', url: '/blog/agent-cost', text: 'Budgets for agent tokens. Agent cost is mostly retries.' },
  { id: 'post:a:1', title: 'Agent cost control', url: '/blog/agent-cost', text: 'A second passage about agent cost.' },
  { id: 'post:b:0', title: 'Docker layers', url: '/blog/docker-layers', text: 'Cache layers, and one cost aside.' },
  { id: 'resume:skills', title: 'Skills', url: '/resume', text: 'agent cost agent cost agent cost' },
];

const repo = (n: number) => ({
  name: `repo-${n}`, description: null, language: 'TypeScript', stargazers_count: n, topics: [],
  homepage: '', pushed_at: '2026-12-01T00:00:00Z', archived: false, html_url: `https://github.com/piyush97/repo-${n}`,
});

beforeEach(() => {
  clearSourceCache();
  setIndex(new Bm25(DOCS));
});

describe('/mcp', () => {
  it('initializes as profile-mcp and lists every tool, resource and prompt', async () => {
    const init = await rpc('initialize', {
      protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' },
    });
    assert.equal(init.serverInfo.name, 'profile-mcp');
    const { tools } = await rpc('tools/list');
    assert.deepEqual(tools.map((t: { name: string }) => t.name), [
      'profile_summary', 'list_repos', 'get_repo', 'latest_posts', 'search_writing', 'get_decision',
      'contributions', 'homelab_status', 'decision_graph', 'ask_piyush',
    ]);
    for (const tool of tools) {
      assert.equal(tool.annotations.readOnlyHint, true, tool.name);
      assert.ok(tool.annotations.title, tool.name);
      assert.equal(tool.outputSchema.type, 'object', tool.name);
    }
    const { resources } = await rpc('resources/list');
    assert.deepEqual(resources.map((r: { uri: string }) => r.uri), [
      'profile://bio', 'profile://decisions', 'profile://repos', 'profile://posts',
      'ui://repo-card', 'ui://homelab-status',
    ]);
    const { prompts } = await rpc('prompts/list');
    assert.deepEqual(prompts.map((p: { name: string }) => p.name), ['interview-me']);
  });

  it('reads posts from the feed of the origin it was called on', async () => {
    await withFetch(
      (url) => {
        assert.equal(url, 'https://piyushmehta.com/rss.xml');
        return new Response('<item><title>A &amp; B &amp;lt;</title><link>https://piyushmehta.com/blog/a</link></item>');
      },
      async () => {
        const result = await rpc('tools/call', { name: 'latest_posts', arguments: {} });
        // An escaped entity is decoded once: `&amp;lt;` is the text `&lt;`, not `<`.
        assert.equal(JSON.parse(result.content[0].text)[0].title, 'A & B &lt;');
        assert.equal(result.structuredContent.posts[0].title, 'A & B &lt;');
        assert.equal('nextCursor' in result.structuredContent, false);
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

  it('returns structured content next to the text', async () => {
    const result = await callTool('get_decision', { topic: 'rigbench' });
    assert.equal(result.structuredContent.decisions[0].id, 'local-models-rigbench');
    assert.deepEqual(JSON.parse(result.content[0].text), result.structuredContent.decisions);
  });

  it('ranks posts with BM25, one hit per post, and ignores non-post pages', async () => {
    const { structuredContent } = await callTool('search_writing', { query: 'agent cost' });
    assert.deepEqual(structuredContent.hits.map((h: { url: string }) => h.url), [
      'https://piyushmehta.com/blog/agent-cost', 'https://piyushmehta.com/blog/docker-layers',
    ]);
    assert.ok(structuredContent.hits[0].score > structuredContent.hits[1].score);
    const none = await callTool('search_writing', { query: 'zebra' });
    assert.equal(none.isError, undefined);
    assert.equal(none.structuredContent.count, 0);
  });

  it('loads the search index from /_chat/index.json of the origin it was called on', async () => {
    setIndex(undefined as unknown as Bm25);
    const urls: string[] = [];
    await withFetch(
      (url) => {
        urls.push(url);
        return Response.json({ docs: DOCS });
      },
      async () => {
        const { structuredContent } = await callTool('search_writing', { query: 'docker' });
        assert.equal(structuredContent.hits[0].url, 'https://piyushmehta.com/blog/docker-layers');
        const asked = await callTool('ask_piyush', { question: 'docker layers' });
        assert.equal(
          asked.structuredContent.citations[0].url,
          'https://piyushmehta.com/blog/docker-layers',
        );
      },
    );
    assert.deepEqual(urls, ['https://piyushmehta.com/_chat/index.json']);
    assert.equal(getCachedIndex()?.docs.length, DOCS.length);
  });

  it('reports an unavailable index as a tool error', async () => {
    setIndex(undefined as unknown as Bm25);
    await withFetch(
      () => new Response('missing', { status: 404 }),
      async () => {
        for (const [name, args] of [
          ['search_writing', { query: 'docker' }],
          ['ask_piyush', { question: 'docker' }],
        ] as const) {
          const result = await callTool(name, args);
          assert.equal(result.isError, true, name);
          assert.match(result.content[0].text, /index is unavailable/);
        }
      },
    );
  });

  it('every tool returns structured content that a validating client accepts', async () => {
    const github = { ...repo(1), private: false };
    await withFetch(
      (url) => {
        if (url.endsWith('/rss.xml'))
          return new Response(
            '<item><title>One</title><link>https://piyushmehta.com/blog/one</link></item>' +
              '<item><title>Two</title><link>https://piyushmehta.com/blog/two</link></item>',
          );
        if (url.endsWith('contributions.json'))
          return Response.json({
            fetchedAt: '2026-12-02T00:00:00Z',
            totalContributions: 1,
            weeks: [[{ date: '2026-12-01', count: 1 }]],
          });
        if (url.includes('/users/piyush97/repos'))
          return Response.json([github, { ...repo(2), name: 'secret', private: true }]);
        if (url.includes('/repos/')) return Response.json(github);
        return Response.json({ followers: 1, following: 1, public_repos: 1, created_at: 'x', html_url: 'x' });
      },
      async () => {
        const client = new Client({ name: 'test', version: '1' });
        const [a, b] = InMemoryTransport.createLinkedPair();
        await Promise.all([createProfileServer({}).connect(a), client.connect(b)]);
        // listTools primes the client's outputSchema validators; callTool then enforces them.
        const { tools } = await client.listTools();
        const args: Record<string, Record<string, unknown>> = {
          get_repo: { name: 'repo-1' },
          latest_posts: { limit: 1 },
          search_writing: { query: 'docker' },
          ask_piyush: { question: 'docker' },
        };
        for (const { name } of tools) {
          const result = await client.callTool({ name, arguments: args[name] ?? {} });
          assert.equal(result.isError, undefined, name);
          assert.ok(result.structuredContent, name);
        }
        const listed = await client.callTool({ name: 'list_repos', arguments: {} });
        assert.doesNotMatch(JSON.stringify(listed), /secret/);
        const first = await client.callTool({ name: 'latest_posts', arguments: { limit: 1 } });
        const { nextCursor } = first.structuredContent as { nextCursor: string };
        const second = await client.callTool({
          name: 'latest_posts',
          arguments: { limit: 1, cursor: nextCursor },
        });
        assert.equal((second.structuredContent as { posts: { title: string }[] }).posts[0].title, 'Two');
        await client.close();
      },
    );
  });

  it('pages through repos with the cursor, reading GitHub once', async () => {
    let reads = 0;
    await withFetch(
      () => {
        reads++;
        return Response.json([1, 2, 3, 4, 5].map(repo));
      },
      async () => {
        const names: string[] = [];
        let cursor: string | undefined;
        let pages = 0;
        do {
          const { structuredContent: page } = await callTool('list_repos', { limit: 2, cursor });
          names.push(...page.repos.map((r: { name: string }) => r.name));
          assert.equal(page.total, 5);
          cursor = page.nextCursor;
          pages++;
        } while (cursor);
        assert.equal(pages, 3);
        assert.deepEqual(names, ['repo-1', 'repo-2', 'repo-3', 'repo-4', 'repo-5']);
        assert.equal(reads, 1);
        assert.equal((await callTool('list_repos', { cursor: 'nonsense' })).isError, true);
      },
    );
    assert.throws(() => paginate([1], 1, btoa('offset:-1')), /invalid cursor/);
  });

  it('caches per login and does not cache misses or failures', async () => {
    const seen: string[] = [];
    let status = 500;
    await withFetch(
      (url) => {
        seen.push(url);
        return Response.json({ followers: 1 }, { status });
      },
      async () => {
        await assert.rejects(fetchProfile({}));
        status = 200;
        await fetchProfile({});
        await fetchProfile({});
        await fetchProfile({ GITHUB_LOGIN: 'other' });
        assert.equal(seen.length, 3);
        status = 404;
        assert.equal(await fetchRepo({}, 'nope'), null);
        assert.equal(await fetchRepo({}, 'nope'), null);
        assert.equal(seen.length, 5);
      },
    );
  });

  it('summarizes contributions from the published calendar only', async () => {
    const calendar = {
      fetchedAt: '2026-12-09T01:00:00Z',
      totalContributions: 12,
      weeks: [
        [{ date: '2026-12-01', count: 1 }, { date: '2026-12-02', count: 2 }, { date: '2026-12-03', count: 3 }, { date: '2026-12-04', count: 0 }],
        [{ date: '2026-12-07', count: 5 }, { date: '2026-12-08', count: 1 }, { date: '2026-12-09', count: 0 }],
      ],
    };
    await withFetch(
      () => Response.json(calendar),
      async () => {
        const { structuredContent: c } = await callTool('contributions');
        assert.equal(c.total, 12);
        assert.deepEqual(c.busiestDay, { date: '2026-12-07', count: 5 });
        // Equal weeks: the earlier one wins.
        assert.deepEqual(c.busiestWeek, { start: '2026-12-01', total: 6 });
        assert.deepEqual(c.streak, { current: 2, longest: 3 });
        assert.equal(c.activeDays, 5);
      },
    );
    assert.throws(() => summarizeContributions({ weeks: [] }), /unexpected shape/);
  });

  it('reports site status without claiming anything about homelab hosts', async () => {
    const { structuredContent } = await callTool('homelab_status');
    const byName = Object.fromEntries(
      structuredContent.services.map((s: { name: string; status: string }) => [s.name, s.status]),
    );
    // No Redis in tests, so the store must read as down.
    assert.deepEqual(byName, {
      'piyushmehta.com': 'up', 'View-count store': 'down', 'Homelab hosts': 'not_reported',
    });
    for (const broken of [
      undefined,
      async () => new Response('nope', { status: 503 }),
      async () => Response.json({ unexpected: true }),
      async () => { throw new Error('offline'); },
    ]) {
      const down = await summarizeStatus(broken);
      assert.equal(down.available, false);
      assert.ok(down.services.every((s) => s.status === 'not_reported'));
    }
  });

  it('links decisions to repos and posts, and lists the ones it cannot link', async () => {
    const { structuredContent: graph } = await callTool('decision_graph');
    const ids = new Set(graph.nodes.map((n: { id: string }) => n.id));
    for (const e of graph.edges) assert.ok(ids.has(e.from) && ids.has(e.to));
    assert.ok(ids.has('repo:agentgate'));
    assert.equal(graph.edges.length + graph.unlinked.length, DECISIONS.length);
    const withPost = buildDecisionGraph([{ ...DECISIONS[0], evidence: 'https://piyushmehta.com/blog/some-post' }]);
    assert.equal(withPost.edges[0].to, 'post:some-post');
  });

  it('serves MCP Apps views that the tools point at', async () => {
    // SDK 1.x has no ui support, so these are plain resources referenced through _meta.
    const { tools } = await rpc('tools/list');
    for (const [name, uri] of [['get_repo', 'ui://repo-card'], ['homelab_status', 'ui://homelab-status']]) {
      const tool = tools.find((t: { name: string }) => t.name === name);
      assert.equal(tool._meta.ui.resourceUri, uri);
      const [content] = (await rpc('resources/read', { uri })).contents;
      assert.equal(content.uri, uri);
      assert.equal(content.mimeType, 'text/html;profile=mcp-app');
      assert.match(content.text, /^<!doctype html>/);
      assert.match(content.text, /prefers-color-scheme:dark/);
      assert.doesNotMatch(content.text, /src=|<link|@import|url\(|innerHTML/);
      const script = content.text.split('<script>')[1].split('</script>')[0];
      assert.doesNotThrow(() => new Function(script));
    }
  });

  it('ask_piyush quotes and cites passages when no model is available', async () => {
    const result = await callTool('ask_piyush', { question: 'What does agent cost come from?' });
    assert.equal(result.structuredContent.mode, 'retrieval');
    assert.match(result.structuredContent.answer, /mostly retries/);
    assert.ok(result.structuredContent.citations.some((c: { url: string }) => c.url === 'https://piyushmehta.com/blog/agent-cost'));
    assert.match(result.content[0].text, /Sources:\n- /);
    // Every quoted page is cited, including pages that share a URL.
    const shared = new Bm25([
      { id: 'case:x:0', title: 'Case X', url: '/projects', text: 'widget one' },
      { id: 'case:y:0', title: 'Case Y', url: '/projects', text: 'widget two' },
    ]);
    assert.deepEqual((await askPiyush('widget', shared)).citations.map((c) => c.title), ['Case X', 'Case Y']);
    const nothing = await callTool('ask_piyush', { question: 'zebra' });
    assert.equal(nothing.structuredContent.citations.length, 1);
  });

  it('ask_piyush uses a model answer only when it is in scope and links to what was retrieved', async () => {
    const ask = async (answer: string, verdict = 'YES') => {
      const model = new MockLanguageModelV4({
        doGenerate: async ({ prompt }) => ({
          content: [{ type: 'text', text: JSON.stringify(prompt).includes('<context>') ? answer : verdict }],
          finishReason: { unified: 'stop', raw: 'stop' },
          usage: { inputTokens: { total: 1 }, outputTokens: { total: 1 } },
          warnings: [],
        }) as never,
      });
      return askPiyush('agent cost', new Bm25(DOCS), async () => [{ name: 'mock', model }]);
    };
    const good = await ask('Mostly [retries](https://piyushmehta.com/blog/agent-cost).');
    assert.equal(good.mode, 'model');
    assert.ok(good.citations.length > 0);
    assert.equal((await ask('See https://piyushmehta.com/blog/made-up')).mode, 'retrieval');
    assert.equal((await ask('Anything', 'NO')).mode, 'retrieval');
    // Sentence punctuation after a bare URL is not part of it; a lookalike host still fails.
    for (const punct of ['.', ',', ';', ':']) {
      const punctuated = await ask(`See https://piyushmehta.com/blog/agent-cost${punct} then ask.`);
      assert.equal(punctuated.mode, 'model', punct);
    }
    assert.equal((await ask('See https://piyushmehta.com.evil.test/x.')).mode, 'retrieval');
    // A contact link written in the context is one the model was shown.
    const facts = new Bm25([
      { id: 'facts:0', title: 'About', url: '/about', text: 'Contact: https://piyushmehta.com/contact-me.' },
    ]);
    const contact = await askPiyush('contact', facts, async () => [
      {
        name: 'mock',
        model: new MockLanguageModelV4({
          doGenerate: async ({ prompt }) =>
            ({
              content: [
                {
                  type: 'text',
                  text: JSON.stringify(prompt).includes('<context>')
                    ? 'Use https://piyushmehta.com/contact-me.'
                    : 'YES',
                },
              ],
              finishReason: { unified: 'stop', raw: 'stop' },
              usage: { inputTokens: { total: 1 }, outputTokens: { total: 1 } },
              warnings: [],
            }) as never,
        }),
      },
    ]);
    assert.equal(contact.mode, 'model');
    // A non-static HTTPS URL present in chunk text passes both checkOutput and linksOnlyTo.
    const external = new Bm25([
      { id: 'case:ext:0', title: 'External', url: '/projects', text: 'Spec: https://demo-spec.example.app/v1.' },
    ]);
    const externalAnswer = await askPiyush('spec', external, async () => [
      {
        name: 'mock',
        model: new MockLanguageModelV4({
          doGenerate: async ({ prompt }) =>
            ({
              content: [
                {
                  type: 'text',
                  text: JSON.stringify(prompt).includes('<context>')
                    ? 'See https://demo-spec.example.app/v1.'
                    : 'YES',
                },
              ],
              finishReason: { unified: 'stop', raw: 'stop' },
              usage: { inputTokens: { total: 1 }, outputTokens: { total: 1 } },
              warnings: [],
            }) as never,
        }),
      },
    ]);
    assert.equal(externalAnswer.mode, 'model');
  });

  it('ask_piyush answers a who-is question from the profile when no model is available', async () => {
    const { structuredContent } = await callTool('ask_piyush', { question: 'Who is Piyush Mehta?' });
    assert.match(structuredContent.answer, /Senior Software Engineer in Toronto/);
    assert.equal(structuredContent.citations[0].url, 'https://piyushmehta.com/about');
  });

  it('reads GitHub again once the cache entry expires', async () => {
    let reads = 0;
    let now = 1_000_000;
    const realNow = Date.now;
    Date.now = () => now;
    try {
      await withFetch(
        () => {
          reads++;
          return Response.json({ followers: 1 });
        },
        async () => {
          await fetchProfile({});
          now += 5 * 60_000 - 1;
          await fetchProfile({});
          assert.equal(reads, 1);
          now += 2;
          await fetchProfile({});
          assert.equal(reads, 2);
        },
      );
    } finally {
      Date.now = realNow;
    }
  });

  it('interview-me asks for the role when the client can, and defaults when it cannot', async () => {
    const promptText = async (elicitation: boolean, args = {}) => {
      const client = new Client(
        { name: 'test', version: '1' },
        { capabilities: elicitation ? { elicitation: {} } : {} },
      );
      if (elicitation)
        client.setRequestHandler(ElicitRequestSchema, async () => ({ action: 'accept', content: { role: 'peer' } }));
      const [a, b] = InMemoryTransport.createLinkedPair();
      await Promise.all([createProfileServer({}).connect(a), client.connect(b)]);
      const { messages } = await client.getPrompt({ name: 'interview-me', arguments: args });
      await client.close();
      return (messages[0].content as { text: string }).text;
    };
    assert.match(await promptText(true), /for: peer\./);
    assert.match(await promptText(true, { role: 'homelabber' }), /for: homelabber\./);
    assert.match(await promptText(false), /for: hiring-manager\./);
    // Stateless HTTP never knows the client's capabilities, so it must default rather than hang.
    const overHttp = await rpc('prompts/get', { name: 'interview-me', arguments: {} });
    assert.match(overHttp.messages[0].content.text, /for: hiring-manager\./);
  });

  it('publishes OAuth discovery that names no authorization server', async () => {
    const resource = await import('../src/pages/.well-known/oauth-protected-resource');
    const forMcp = await import('../src/pages/.well-known/oauth-protected-resource/mcp');
    const server = await import('../src/pages/.well-known/oauth-authorization-server');
    for (const route of [resource, forMcp, server]) {
      const response = await call(route.GET, {});
      assert.equal(response.status, 200);
      assert.match(response.headers.get('content-type')!, /application\/json/);
      const body = await response.json();
      assert.equal('authorization_endpoint' in body, false);
      assert.equal('token_endpoint' in body, false);
    }
    for (const route of [resource, forMcp]) {
      const body = await (await call(route.GET, {})).json();
      assert.equal(body.resource, 'https://piyushmehta.com/mcp');
      // RFC 9728: empty claims are omitted, not sent as [].
      assert.equal('authorization_servers' in body, false);
      assert.equal(Object.values(body).some(Array.isArray), false);
    }
  });
});

describe('chat facts', () => {
  it('keeps editor notes out of the text ask_piyush can quote', () => {
    const facts = stripMdx(readFileSync('src/content/chat/facts.md', 'utf8'));
    assert.doesNotMatch(facts, /Do not add|Source of truth/);
    assert.match(facts, /Current role/);
  });
});
