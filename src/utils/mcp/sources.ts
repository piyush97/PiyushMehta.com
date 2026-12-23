import type { AssetFetcher } from '@/utils/chat/assets';
import type { chatModels } from '@/utils/chat/models';

export type ChatModels = ReturnType<typeof chatModels>;

/** Live sources: GitHub REST + piyushmehta.com RSS. No stored snapshot to go stale. */

export interface RepoSummary {
  name: string;
  description: string | null;
  language: string | null;
  stars: number;
  topics: string[];
  homepage: string | null;
  pushedAt: string;
  archived: boolean;
  htmlUrl: string;
}

export interface PostSummary {
  title: string;
  url: string;
  publishedAt: string | null;
  excerpt: string;
}

const GITHUB_API = 'https://api.github.com';
const CONTRIBUTIONS_URL =
  'https://raw.githubusercontent.com/piyush97/piyush97/master/assets/contributions.json';

export interface Env {
  GITHUB_LOGIN?: string;
  GITHUB_TOKEN?: string; // secret — raises unauthenticated 60/hr rate limit
  BLOG_RSS?: string;
  /** Fetches BLOG_RSS; the route passes the ASSETS binding so the Worker never calls itself. */
  fetchRss?: AssetFetcher;
  /** Reads the static Ask Piyush index (`/_chat/index.json`), relative to `origin`. */
  fetchAsset?: AssetFetcher;
  origin?: string;
  /** Answers like GET /api/system-status. That is a Worker route, which ASSETS cannot serve. */
  fetchStatus?: () => Promise<Response>;
  /** Models for ask_piyush; empty when none is configured or this caller is out of quota. */
  chatModels?: () => Promise<ChatModels>;
}

const CACHE_TTL_MS = 5 * 60_000;
const cache = new Map<string, { value: unknown; expires: number }>();

/**
 * Per-isolate cache of parsed values, keyed by path + login. Failures and misses are never stored,
 * so an outage is not pinned and made-up repo names cannot grow the map.
 */
async function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && hit.expires > Date.now()) return hit.value as T;
  const value = await load();
  if (value !== null) cache.set(key, { value, expires: Date.now() + CACHE_TTL_MS });
  return value;
}

export const clearSourceCache = () => cache.clear();

const loginOf = (env: Env) => env.GITHUB_LOGIN ?? 'piyush97';

async function githubGet(path: string, env: Env, signal?: AbortSignal): Promise<Response> {
  const get = (token?: string) =>
    fetch(`${GITHUB_API}${path}`, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'profile-mcp',
        'X-GitHub-Api-Version': '2022-11-28',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      signal,
    });
  const res = await get(env.GITHUB_TOKEN);
  if (res.status !== 401 || !env.GITHUB_TOKEN) return res;
  // The token is optional and everything read here is public, so an expired one must not break tools.
  console.warn('[mcp] GITHUB_TOKEN rejected by GitHub; retrying without it.');
  await res.body?.cancel();
  return get();
}

async function githubFetch<T>(path: string, env: Env, signal?: AbortSignal): Promise<T> {
  const res = await githubGet(path, env, signal);
  if (!res.ok) throw new Error(`GitHub ${path} returned ${res.status}`);
  return res.json() as Promise<T>;
}

const toRepoSummary = (r: Record<string, unknown>): RepoSummary => ({
  name: r.name as string,
  description: (r.description as string | null) ?? null,
  language: (r.language as string | null) ?? null,
  stars: (r.stargazers_count as number) ?? 0,
  topics: (r.topics as string[]) ?? [],
  homepage: (r.homepage as string | null) || null,
  pushedAt: r.pushed_at as string,
  archived: Boolean(r.archived),
  htmlUrl: r.html_url as string,
});

export async function fetchProfile(env: Env, signal?: AbortSignal) {
  const login = loginOf(env);
  return cached(`profile:${login}`, () =>
    githubFetch<Record<string, unknown>>(`/users/${login}`, env, signal),
  );
}

export async function fetchRepos(env: Env, signal?: AbortSignal): Promise<RepoSummary[]> {
  const login = loginOf(env);
  return cached(`repos:${login}`, async () => {
    const repos = await githubFetch<Array<Record<string, unknown>>>(
      `/users/${login}/repos?per_page=100&sort=pushed`,
      env,
      signal,
    );
    // GitHub documents this list as public-only; filtered anyway because a token is attached.
    return repos.filter((r) => !r.private).map(toRepoSummary);
  });
}

export async function fetchRepo(env: Env, name: string): Promise<RepoSummary | null> {
  const login = loginOf(env);
  // GitHub names are case-insensitive; one key per repo.
  return cached(`repo:${login}/${name.toLowerCase()}`, async () => {
    const res = await githubGet(`/repos/${login}/${encodeURIComponent(name)}`, env);
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`GitHub repo ${name} returned ${res.status}`);
    const r = (await res.json()) as Record<string, unknown>;
    // GITHUB_TOKEN may be able to read private repos; this endpoint is public.
    return r.private ? null : toRepoSummary(r);
  });
}

/** Raw contribution calendar published by the profile repo; `summarizeContributions` checks it. */
export async function fetchContributions(env: Env): Promise<unknown> {
  return cached(`contributions:${loginOf(env)}`, async () => {
    const res = await fetch(CONTRIBUTIONS_URL, {
      headers: { 'User-Agent': 'profile-mcp' },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`contributions.json returned ${res.status}`);
    return (await res.json()) as unknown;
  });
}

const stripTags = (s: string) =>
  s
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const unescapeXml = (s: string) =>
  s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    // Last, so the `&` it produces is not decoded a second time.
    .replace(/&amp;/g, '&');

/** Minimal RSS 2.0 parser — the feed is generated by Astro, no need for a dependency. */
async function loadPosts(env: Env, url: string, signal?: AbortSignal): Promise<PostSummary[]> {
  const res = await (env.fetchRss ?? fetch)(url, {
    headers: { 'User-Agent': 'profile-mcp' },
    signal,
  });
  if (!res.ok) throw new Error(`RSS ${url} returned ${res.status}`);
  const xml = await res.text();
  const posts: PostSummary[] = [];
  for (const item of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const body = item[1];
    const pick = (tag: string) => {
      const m = body.match(
        new RegExp(`<${tag}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${tag}>`),
      );
      return m ? unescapeXml(m[1].trim()) : '';
    };
    const title = pick('title'),
      link = pick('link'),
      pub = pick('pubDate');
    if (!title || !link) continue;
    posts.push({
      title,
      url: link,
      publishedAt: pub ? new Date(pub).toISOString() : null,
      excerpt: stripTags(pick('description') || pick('content:encoded')).slice(0, 280),
    });
  }
  return posts;
}

/** Every post in the feed, newest first. */
export async function fetchPosts(env: Env, signal?: AbortSignal): Promise<PostSummary[]> {
  const url = env.BLOG_RSS ?? 'https://piyushmehta.com/rss.xml';
  return cached(`posts:${loginOf(env)}:${url}`, () => loadPosts(env, url, signal));
}

export function filterRepos(
  repos: RepoSummary[],
  query?: string,
  language?: string,
): RepoSummary[] {
  const q = query?.toLowerCase();
  return repos.filter(
    (r) =>
      (!language || r.language?.toLowerCase() === language.toLowerCase()) &&
      (!q || `${r.name} ${r.description ?? ''} ${r.topics.join(' ')}`.toLowerCase().includes(q)),
  );
}

export interface Page<T> {
  items: T[];
  total: number;
  nextCursor?: string;
}

/** Cursors are opaque to clients: base64 of the next offset. Throws on anything else. */
export function paginate<T>(all: T[], limit: number, cursor?: string): Page<T> {
  let offset = 0;
  if (cursor !== undefined) {
    let decoded = '';
    try {
      decoded = atob(cursor);
    } catch {
      /* handled below */
    }
    if (!/^offset:\d{1,6}$/.test(decoded)) throw new Error('invalid cursor');
    offset = Number(decoded.slice('offset:'.length));
  }
  const end = offset + limit;
  return {
    items: all.slice(offset, end),
    total: all.length,
    ...(end < all.length ? { nextCursor: btoa(`offset:${end}`) } : {}),
  };
}
