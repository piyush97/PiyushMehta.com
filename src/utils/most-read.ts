import { readPostViewTotals, runInBackground, type PostViewStore } from './conversions';
import { toPublishedPostSlug } from './published-posts';

export interface MostReadPost {
  slug: string;
  title: string;
}

export interface MostReadCache {
  match(request: RequestInfo | URL): Promise<Response | undefined>;
  put(request: RequestInfo | URL, response: Response): Promise<void>;
}

export interface LoadMostReadOptions {
  store: PostViewStore | null;
  titles: Record<string, string>;
  limit?: number;
  cache?: MostReadCache;
  url: URL | string;
  locals?: unknown;
  now?: Date;
}

export const MOST_READ_CACHE_MAX_AGE = 600;

function isMostReadList(value: unknown): value is MostReadPost[] {
  return (
    Array.isArray(value) &&
    value.every(
      (item) =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as MostReadPost).slug === 'string' &&
        typeof (item as MostReadPost).title === 'string',
    )
  );
}

/**
 * Loads the top published posts for MostRead with Cloudflare Cache API edge caching.
 * Only successful Redis reads are cached so an outage is never pinned at the edge.
 */
export async function loadMostReadPosts({
  store,
  titles,
  limit = 5,
  cache,
  url,
  locals,
  now = new Date(),
}: LoadMostReadOptions): Promise<{ posts: MostReadPost[]; ok: boolean }> {
  const safeLimit = Math.max(1, Math.min(50, Math.trunc(limit)));
  const cacheKey = new Request(new URL(`/_server-islands/MostRead?limit=${safeLimit}`, url));

  if (cache) {
    try {
      const hit = await cache.match(cacheKey);
      if (hit) {
        const cached = (await hit.json()) as unknown;
        if (isMostReadList(cached)) {
          return { posts: cached, ok: true };
        }
      }
    } catch {
      /* Cache failures must not hide available counts. */
    }
  }

  if (!store) return { posts: [], ok: false };

  try {
    const totals = await readPostViewTotals(store, now, { includePrevious: false });
    const bySlug = new Map(Object.entries(titles).map(([slug, title]) => [slug, { slug, title }]));
    // Stored slugs are raw client strings: normalise, merge variants, drop removed posts.
    const views = new Map<string, number>();
    for (const { slug, current } of totals) {
      const key = toPublishedPostSlug(slug);
      if (current > 0 && bySlug.has(key)) views.set(key, (views.get(key) ?? 0) + current);
    }
    const posts = [...views]
      .sort((a, b) => b[1] - a[1])
      .slice(0, safeLimit)
      .map(([key]) => bySlug.get(key)!);

    if (cache) {
      const cacheResponse = Response.json(posts, {
        headers: { 'Cache-Control': `public, max-age=${MOST_READ_CACHE_MAX_AGE}` },
      });
      runInBackground(
        locals,
        cache.put(cacheKey, cacheResponse).catch(() => {}),
      );
    }

    return { posts, ok: true };
  } catch (err) {
    console.error('[most-read] post view read failed:', (err as Error)?.name);
    return { posts: [], ok: false };
  }
}
