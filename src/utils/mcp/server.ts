import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { BIO, DECISIONS, PROFILE, findDecisions } from './data';
import { fetchPosts, fetchProfile, fetchRepo, fetchRepos, filterRepos, type Env } from './sources';

const text = (value: unknown, isError = false) => ({
  content: [
    {
      type: 'text' as const,
      text: typeof value === 'string' ? value : JSON.stringify(value, null, 2),
    },
  ],
  ...(isError ? { isError: true } : {}),
});

export function createProfileServer(env: Env) {
  const server = new McpServer(
    { name: 'profile-mcp', version: '1.0.0' },
    {
      capabilities: { tools: {}, resources: {}, prompts: {} },
    },
  );

  server.registerTool(
    'profile_summary',
    {
      title: 'Profile summary',
      description:
        'Who Piyush Mehta is, live from GitHub: role, location, counts, and open-to. Start here before asking anything personal.',
      inputSchema: {},
    },
    async () => {
      try {
        const u = await fetchProfile(env);
        return text({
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
      },
    },
    async ({ query, language, limit }) => {
      try {
        const repos = filterRepos(await fetchRepos(env), query, language).slice(0, limit);
        return text({ count: repos.length, repos });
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
    },
    async ({ name }) => {
      try {
        const repo = await fetchRepo(env, name);
        return repo ? text(repo) : text(`No repo named "${name}" under ${PROFILE.login}.`, true);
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
      inputSchema: { limit: z.number().int().min(1).max(10).default(5) },
    },
    async ({ limit }) => {
      try {
        return text(await fetchPosts(env, limit));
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
        'Rank recent posts by title/excerpt match for a topic, e.g. "agent cost" or "MCP".',
      inputSchema: {
        query: z.string().min(2).max(100),
        limit: z.number().int().min(1).max(10).default(5),
      },
    },
    async ({ query, limit }) => {
      try {
        const posts = await fetchPosts(env, 20);
        const q = query.toLowerCase();
        const scored = posts
          .map((p) => ({ p, score: `${p.title} ${p.excerpt}`.toLowerCase().split(q).length - 1 }))
          .filter((x) => x.score > 0)
          .sort((a, b) => b.score - a.score)
          .slice(0, limit)
          .map((x) => x.p);
        return text(
          scored.length ? scored : `No recent post matches "${query}". Try latest_posts.`,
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
        'Curated decisions with context, tradeoff, and a verifiable link. Filter by topic: "svg", "homelab", "models", "mcp". Omit for all.',
      inputSchema: { topic: z.string().max(100).optional() },
    },
    async ({ topic }) => {
      const found = findDecisions(topic);
      return found.length
        ? text(found)
        : text(
            `No decision matches "${topic}". Topics: ${DECISIONS.map((d) => d.id).join(', ')}`,
            true,
          );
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
          text: JSON.stringify(await fetchPosts(env, 10), null, 2),
        },
      ],
    }),
  );

  server.registerPrompt(
    'interview-me',
    {
      title: 'Interview me',
      description:
        'Ask Piyush as if screening for a role or a collaboration, using only the tools above.',
      argsSchema: {
        role: z.enum(['hiring-manager', 'homelabber', 'peer']).default('hiring-manager'),
      },
    },
    ({ role }) => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text:
              `You are screening Piyush Mehta for: ${role}. First call profile_summary, then list_repos and get_decision (no topic) and latest_posts. ` +
              `Ask one question at a time, cite the tool results, and do not invent claims beyond them. ` +
              `End by pointing to ${PROFILE.bookACall} if the answer fits.`,
          },
        },
      ],
    }),
  );

  return server;
}
