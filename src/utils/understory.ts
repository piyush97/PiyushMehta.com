import { runInBackground } from './conversions';
import type { MostReadCache } from './most-read';

export const UNDERSTORY_API = 'https://understory.piyushmehta.com/api/articles';
export const UNDERSTORY_HOME = 'https://understory.piyushmehta.com/';
export const UNDERSTORY_CACHE_MAX_AGE = 600;

export interface UnderstoryItem {
  title: string;
  dek: string;
  url: string;
  topic: string;
  readingMinutes: number;
  source: { name: string; url: string };
}

export interface UnderstoryStats {
  explained: string;
  publishers: string;
  revision: string;
}

export interface UnderstorySnapshot {
  items: UnderstoryItem[];
  stats: UnderstoryStats | null;
  ok: boolean;
}

export interface LoadUnderstoryOptions {
  cache?: MostReadCache;
  url: URL | string;
  locals?: unknown;
  _fetch?: typeof fetch;
}

function isValidItem(value: unknown): value is UnderstoryItem {
  if (!value || typeof value !== 'object') return false;
  const item = value as Partial<UnderstoryItem>;
  return (
    typeof item.title === 'string' &&
    typeof item.url === 'string' &&
    typeof item.topic === 'string' &&
    typeof item.readingMinutes === 'number' &&
    Boolean(item.source) &&
    typeof item.source?.name === 'string'
  );
}

function isValidStats(value: unknown): value is UnderstoryStats {
  if (!value || typeof value !== 'object') return false;
  const stats = value as Partial<UnderstoryStats>;
  return (
    typeof stats.explained === 'string' &&
    typeof stats.publishers === 'string' &&
    typeof stats.revision === 'string'
  );
}

function isSnapshotPayload(
  value: unknown,
): value is { items: UnderstoryItem[]; stats: UnderstoryStats | null } {
  if (!value || typeof value !== 'object') return false;
  const record = value as { items?: unknown; stats?: unknown };
  return (
    Array.isArray(record.items) &&
    record.items.length > 0 &&
    record.items.every(isValidItem) &&
    (record.stats === null || isValidStats(record.stats))
  );
}

/**
 * Loads the latest Understory explainers and live counts with Cloudflare Cache API caching.
 * Only successful non-empty snapshots are cached so an upstream outage never pins empty state.
 */
export async function loadUnderstorySnapshot({
  cache,
  url,
  locals,
  _fetch = fetch,
}: LoadUnderstoryOptions): Promise<UnderstorySnapshot> {
  const cacheKey = new Request(new URL('/_server-islands/UnderstoryFeature', url));

  if (cache) {
    try {
      const hit = await cache.match(cacheKey);
      if (hit) {
        const cached = (await hit.json()) as unknown;
        if (isSnapshotPayload(cached)) {
          return { items: cached.items, stats: cached.stats, ok: true };
        }
      }
    } catch {
      /* Cache failures must not block live fetch. */
    }
  }

  let items: UnderstoryItem[] = [];
  let stats: UnderstoryStats | null = null;

  const [apiResult, homeResult] = await Promise.allSettled([
    _fetch(UNDERSTORY_API, { signal: AbortSignal.timeout(4000) }),
    _fetch(UNDERSTORY_HOME, { signal: AbortSignal.timeout(4000) }),
  ]);

  if (apiResult.status === 'fulfilled' && apiResult.value.ok) {
    try {
      const payload = (await apiResult.value.json()) as { items?: unknown };
      if (Array.isArray(payload.items)) {
        items = payload.items.filter(isValidItem).slice(0, 3);
      }
    } catch {
      items = [];
    }
  }

  if (homeResult.status === 'fulfilled' && homeResult.value.ok) {
    try {
      const html = await homeResult.value.text();
      const match = html.match(
        /masthead__meta[^>]*><span>(\d+)<\/span> explained[\s\S]*?<span>(\d+)<\/span> sources[\s\S]*?rev <span>(\d+)<\/span>/,
      );
      if (match) stats = { explained: match[1], publishers: match[2], revision: match[3] };
    } catch {
      stats = null;
    }
  }

  const ok = items.length > 0;
  if (ok && cache) {
    const cacheResponse = Response.json(
      { items, stats },
      { headers: { 'Cache-Control': `public, max-age=${UNDERSTORY_CACHE_MAX_AGE}` } },
    );
    runInBackground(
      locals,
      cache.put(cacheKey, cacheResponse).catch(() => {}),
    );
  }

  return { items, stats, ok };
}
