import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { BIO, DECISIONS, PROFILE, findDecisions } from './data';
import { askPiyush } from './ask';
import { buildDecisionGraph, summarizeContributions, summarizeStatus } from './insights';
import {
  fetchContributions,
  fetchPosts,
  fetchProfile,
  fetchRepo,
  fetchRepos,
  filterRepos,
  paginate,
  type Env,
} from './sources';
import {
  HOMELAB_STATUS_HTML,
  HOMELAB_STATUS_URI,
  REPO_CARD_HTML,
  REPO_CARD_URI,
  UI_MIME,
} from './ui';
import { loadIndex } from '@/utils/chat/retrieve';
import { MAX_MESSAGE_CHARS, sanitizeUserText } from '@/utils/chat/sanitize';

const text = (value: unknown, isError = false) => ({
  content: [
    {
      type: 'text' as const,
      text: typeof value === 'string' ? value : JSON.stringify(value, null, 2),
    },
  ],
  ...(isError ? { isError: true } : {}),
});

/** `structuredContent` for clients that read it, the same data as text for those that do not. */
const structured = (data: Record<string, unknown>, asText: unknown = data) => ({
  ...text(asText),
  structuredContent: data,
});

const readOnly = (title: string) => ({ title, readOnlyHint: true });

// Output shapes are published as closed JSON Schemas, so they must name every key a tool returns.
const repoShape = {
  name: z.string(),
  description: z.string().nullable(),
  language: z.string().nullable(),
  stars: z.number(),
  topics: z.array(z.string()),
  homepage: z.string().nullable(),
  pushedAt: z.string(),
  archived: z.boolean(),
  htmlUrl: z.string(),
};
const postSchema = z.object({
  title: z.string(),
  url: z.string(),
  publishedAt: z.string().nullable(),
  excerpt: z.string(),
});
const decisionSchema = z.object({
  id: z.string(),
  title: z.string(),
  context: z.string(),
  decision: z.string(),
  tradeoff: z.string(),
  evidence: z.string(),
});
const pageShape = {
  count: z.number().describe('Items on this page'),
  total: z.number().describe('Items across all pages'),
  nextCursor: z
    .string()
    .optional()
    .describe('Pass as cursor for the next page; absent on the last'),
};
const cursorInput = z
  .string()
  .max(64)
  .optional()
  .describe('nextCursor from the previous page; keep the other arguments the same');

const ROLES = ['hiring-manager', 'homelabber', 'peer'] as const;
const DEFAULT_ROLE = 'hiring-manager';

export function createProfileServer(env: Env) {
  const server = new McpServer(
    { name: 'profile-mcp', version: '1.1.0' },
    {
      capabilities: { tools: {}, resources: {}, prompts: {} },
    },
  );

  const getIndex = async () => {
    const index = await loadIndex(env.fetchAsset ?? fetch, env.origin ?? PROFILE.site);
    if (!index) throw new Error('the writing index is unavailable');
    return index;
  };

  server.registerTool(
    'profile_summary',
    {
      title: 'Profile summary',
      description:
        'Who Piyush Mehta is, live from GitHub: role, location, counts, and open-to. Start here before asking anything personal.',
      inputSchema: {},
      outputSchema: {
        name: z.string(),
        login: z.string(),
        role: z.string(),
        location: z.string(),
        site: z.string(),
        resume: z.string(),
        linkedin: z.string(),
        bookACall: z.string(),
        current: z.string(),
        previous: z.array(z.string()),
        stack: z.array(z.string()),
        openTo: z.string(),
        live: z.object({
          followers: z.number(),
          following: z.number(),
          publicRepos: z.number(),
          accountCreated: z.string(),
          htmlUrl: z.string(),
        }),
      },
      annotations: readOnly('Profile summary'),
    },
    async () => {
      try {
        const u = await fetchProfile(env);
        return structured({
          ...PROFILE,
          live: {
            followers: u.followers,
            following: u.following,
            publicRepos: u.public_repos,
            accountCreated: u.created_at,
            htmlUrl: u.html_url,
          },
        });
      } catch (err) {
        return text(`Could not load profile: ${(err as Error).message}`, true);
      }
    },
  );

  server.registerTool(
    'list_repos',
    {
      title: 'List repos',
      description:
        'Searchable repo index (name, language, stars, topics, last pushed). Use query for topics like "homelab" or "mcp"; language filters exactly.',
      inputSchema: {
        query: z
          .string()
          .max(100)
          .optional()
          .describe('Free-text match on name, description, topics'),
        language: z.string().max(30).optional().describe('e.g. TypeScript, Python, C++'),
        limit: z.number().int().min(1).max(20).default(10),
        cursor: cursorInput,
      },
      outputSchema: { ...pageShape, repos: z.array(z.object(repoShape)) },
      annotations: readOnly('List repos'),
    },
    async ({ query, language, limit, cursor }) => {
      try {
        const matches = filterRepos(await fetchRepos(env), query, language);
        const { items: repos, ...page } = paginate(matches, limit, cursor);
        return structured({ count: repos.length, ...page, repos });
      } catch (err) {
        return text(`Could not list repos: ${(err as Error).message}`, true);
      }
    },
  );

  server.registerTool(
    'get_repo',
    {
      title: 'Get one repo',
      description: 'Full summary for one repo by name, e.g. "agentgate" or "rigbench".',
      inputSchema: { name: z.string().min(1).max(100) },
      outputSchema: repoShape,
      annotations: readOnly('Get one repo'),
      _meta: { ui: { resourceUri: REPO_CARD_URI } },
    },
    async ({ name }) => {
      try {
        const repo = await fetchRepo(env, name);
        return repo
          ? structured({ ...repo })
          : text(`No repo named "${name}" under ${PROFILE.login}.`, true);
      } catch (err) {
        return text(`Could not load repo: ${(err as Error).message}`, true);
      }
    },
  );

  server.registerTool(
    'latest_posts',
    {
      title: 'Latest writing',
      description:
        'Latest blog posts from piyushmehta.com/rss.xml, with excerpts. Use search_writing for a topic.',
      inputSchema: { limit: z.number().int().min(1).max(10).default(5), cursor: cursorInput },
      outputSchema: { ...pageShape, posts: z.array(postSchema) },
      annotations: readOnly('Latest writing'),
    },
    async ({ limit, cursor }) => {
      try {
        const { items: posts, ...page } = paginate(await fetchPosts(env), limit, cursor);
        const result = structured({ count: posts.length, ...page, posts }, posts);
        // The text is a bare array, so text-only clients need the cursor spelled out.
        if (page.nextCursor)
          result.content.push({ type: 'text', text: `nextCursor: ${page.nextCursor}` });
        return result;
      } catch (err) {
        return text(`Could not load posts: ${(err as Error).message}`, true);
      }
    },
  );

  server.registerTool(
    'search_writing',
    {
      title: 'Search writing',
      description:
        'Full-text search (BM25) over every published post, e.g. "agent cost" or "MCP". Returns the best passage per post with its score and a URL to cite.',
      inputSchema: {
        query: z.string().min(2).max(100),
        limit: z.number().int().min(1).max(10).default(5),
      },
      outputSchema: {
        count: z.number(),
        hits: z.array(
          z.object({
            title: z.string(),
            url: z.string(),
            score: z.number().describe('BM25 score; only comparable within one query'),
            excerpt: z.string(),
          }),
        ),
      },
      annotations: readOnly('Search writing'),
    },
    async ({ query, limit }) => {
      try {
        const index = await getIndex();
        const best = new Map<
          string,
          { title: string; url: string; score: number; excerpt: string }
        >();
        // The index also holds résumé and project pages, and several chunks per post.
        for (const { chunk, score } of index.search(query, index.docs.length)) {
          if (!chunk.id.startsWith('post:') || best.has(chunk.url)) continue;
          best.set(chunk.url, {
            title: chunk.title,
            url: new URL(chunk.url, PROFILE.site).href,
            score: Math.round(score * 1000) / 1000,
            excerpt: chunk.text.slice(0, 280),
          });
          if (best.size >= limit) break;
        }
        const hits = [...best.values()];
        return structured(
          { count: hits.length, hits },
          hits.length ? hits : `No post matches "${query}". Try latest_posts.`,
        );
      } catch (err) {
        return text(`Could not search writing: ${(err as Error).message}`, true);
      }
    },
  );

  server.registerTool(
    'get_decision',
    {
      title: 'Engineering decisions',
      description:
        'Curated decisions with context, tradeoff, and a verifiable link. Filter by topic: "svg", "homelab", "models". Omit for all.',
      inputSchema: { topic: z.string().max(100).optional() },
      outputSchema: { count: z.number(), decisions: z.array(decisionSchema) },
      annotations: readOnly('Engineering decisions'),
    },
    async ({ topic }) => {
      const found = findDecisions(topic);
      return found.length
        ? structured({ count: found.length, decisions: found }, found)
        : text(
            `No decision matches "${topic}". Topics: ${DECISIONS.map((d) => d.id).join(', ')}`,
            true,
          );
    },
  );

  server.registerTool(
    'contributions',
    {
      title: 'GitHub contributions',
      description:
        'GitHub contribution calendar for roughly the last six months: total, weekly totals, busiest day and week, streaks. Counts come from a published snapshot; fetchedAt says when it was taken.',
      inputSchema: {},
      outputSchema: {
        total: z.number(),
        from: z.string(),
        to: z.string(),
        fetchedAt: z.string(),
        activeDays: z.number(),
        totalDays: z.number(),
        busiestDay: z.object({ date: z.string(), count: z.number() }),
        busiestWeek: z.object({ start: z.string(), total: z.number() }),
        streak: z.object({
          current: z.number().describe('Consecutive active days up to the snapshot'),
          longest: z.number().describe('Longest run inside this window'),
        }),
        weeks: z.array(z.object({ start: z.string(), total: z.number() })),
      },
      annotations: readOnly('GitHub contributions'),
    },
    async () => {
      try {
        return structured(summarizeContributions(await fetchContributions(env)));
      } catch (err) {
        return text(`Could not load contributions: ${(err as Error).message}`, true);
      }
    },
  );

  server.registerTool(
    'homelab_status',
    {
      title: 'Service status',
      description:
        'Live state of piyushmehta.com and its data store. There is no homelab telemetry source, so homelab hosts are listed as not_reported; do not infer that they are up or down.',
      inputSchema: {},
      outputSchema: {
        available: z.boolean(),
        summary: z.string(),
        services: z.array(
          z.object({
            name: z.string(),
            status: z.enum(['up', 'down', 'not_reported']),
            detail: z.string(),
          }),
        ),
        build: z
          .object({ sha: z.string(), builtAt: z.string(), publishedPosts: z.number() })
          .optional(),
      },
      annotations: readOnly('Service status'),
      _meta: { ui: { resourceUri: HOMELAB_STATUS_URI } },
    },
    async () => structured({ ...(await summarizeStatus(env.fetchStatus)) }),
  );

  server.registerTool(
    'decision_graph',
    {
      title: 'Decision graph',
      description:
        'Graph linking each engineering decision to the repo or post that proves it. Decisions whose evidence is neither are listed in unlinked.',
      inputSchema: {},
      outputSchema: {
        nodes: z.array(
          z.object({
            id: z.string(),
            type: z.enum(['decision', 'repo', 'post']),
            label: z.string(),
            url: z.string(),
          }),
        ),
        edges: z.array(z.object({ from: z.string(), to: z.string(), type: z.literal('evidence') })),
        unlinked: z.array(z.string()),
      },
      annotations: readOnly('Decision graph'),
    },
    async () => structured(buildDecisionGraph(DECISIONS)),
  );

  server.registerTool(
    'ask_piyush',
    {
      title: 'Ask Piyush',
      description:
        'Ask a question about Piyush in plain language. Answers only from his site and curated decisions, always with citations. mode "retrieval" means the closest passages are quoted instead of a written answer.',
      inputSchema: { question: z.string().min(2).max(MAX_MESSAGE_CHARS) },
      outputSchema: {
        answer: z.string(),
        mode: z.enum(['model', 'retrieval']),
        citations: z.array(z.object({ title: z.string(), url: z.string() })),
      },
      annotations: readOnly('Ask Piyush'),
    },
    async ({ question }) => {
      try {
        const result = await askPiyush(
          sanitizeUserText(question),
          await getIndex(),
          env.chatModels,
        );
        const sources = result.citations.map((c) => `- ${c.title}: ${c.url}`).join('\n');
        return structured({ ...result }, `${result.answer}\n\nSources:\n${sources}`);
      } catch (err) {
        return text(`Could not answer: ${(err as Error).message}`, true);
      }
    },
  );

  server.registerResource(
    'bio',
    'profile://bio',
    {
      title: 'Bio',
      description: 'Short bio and contact links.',
      mimeType: 'text/markdown',
    },
    async (uri) => ({ contents: [{ uri: uri.href, mimeType: 'text/markdown', text: BIO }] }),
  );

  server.registerResource(
    'decisions',
    'profile://decisions',
    {
      title: 'Decisions',
      description: 'All curated engineering decisions as JSON.',
      mimeType: 'application/json',
    },
    async (uri) => ({
      contents: [
        { uri: uri.href, mimeType: 'application/json', text: JSON.stringify(DECISIONS, null, 2) },
      ],
    }),
  );

  server.registerResource(
    'repos',
    'profile://repos',
    {
      title: 'Repos (live)',
      description: 'Live repo index from the GitHub API.',
      mimeType: 'application/json',
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: 'application/json',
          text: JSON.stringify(await fetchRepos(env), null, 2),
        },
      ],
    }),
  );

  server.registerResource(
    'posts',
    'profile://posts',
    {
      title: 'Posts (live)',
      description: 'Latest blog posts from RSS.',
      mimeType: 'application/json',
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: 'application/json',
          text: JSON.stringify((await fetchPosts(env)).slice(0, 10), null, 2),
        },
      ],
    }),
  );

  // SDK 1.x has no MCP Apps helper. The extension needs only a ui:// resource with this MIME type
  // and `_meta.ui.resourceUri` on the tool; hosts without it ignore both and show the text.
  for (const [name, uri, title, description, html] of [
    ['repo-card', REPO_CARD_URI, 'Repo card', 'Card view for get_repo.', REPO_CARD_HTML],
    [
      'homelab-status',
      HOMELAB_STATUS_URI,
      'Service status grid',
      'Grid view for homelab_status.',
      HOMELAB_STATUS_HTML,
    ],
  ] as const) {
    const _meta = { ui: { prefersBorder: false } };
    server.registerResource(
      name,
      uri,
      { title, description, mimeType: UI_MIME, _meta },
      // Echo the registered URI: URL parsing may normalise a custom scheme.
      async () => ({ contents: [{ uri, mimeType: UI_MIME, text: html, _meta }] }),
    );
  }

  /** Asks the person who the interview is for. Clients that cannot ask get the default. */
  const elicitRole = async (): Promise<(typeof ROLES)[number]> => {
    // Unknown over stateless HTTP, where initialize was handled by an earlier server instance.
    if (!server.server.getClientCapabilities()?.elicitation?.form) return DEFAULT_ROLE;
    try {
      const { action, content } = await server.server.elicitInput({
        message: 'Who is interviewing Piyush?',
        requestedSchema: {
          type: 'object',
          properties: {
            role: { type: 'string', title: 'Your role', enum: [...ROLES], default: DEFAULT_ROLE },
          },
          required: ['role'],
        },
      });
      return (action === 'accept' && ROLES.find((r) => r === content?.role)) || DEFAULT_ROLE;
    } catch {
      return DEFAULT_ROLE;
    }
  };

  server.registerPrompt(
    'interview-me',
    {
      title: 'Interview me',
      description:
        'Ask Piyush as if screening for a role or a collaboration, using only the tools above.',
      argsSchema: {
        role: z.enum(ROLES).optional().describe(`Default: ${DEFAULT_ROLE}`),
      },
    },
    async ({ role }) => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text:
              `You are screening Piyush Mehta for: ${role ?? (await elicitRole())}. First call profile_summary, then list_repos and get_decision (no topic) and latest_posts. ` +
              `Ask one question at a time, cite the tool results, and do not invent claims beyond them. ` +
              `End by pointing to ${PROFILE.bookACall} if the answer fits.`,
          },
        },
      ],
    }),
  );

  return server;
}
