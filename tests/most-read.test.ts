import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { POST_VIEW_SLUGS_KEY, postViewDayKey, type PostViewStore } from '../src/utils/conversions';
import {
  MOST_READ_CACHE_MAX_AGE,
  loadMostReadPosts,
  type MostReadCache,
} from '../src/utils/most-read';

const NOW = new Date('2026-10-28T12:00:00Z');
const TITLES = {
  'alpha-post': 'Alpha Post',
  'beta-post': 'Beta Post',
  'gamma-post': 'Gamma Post',
};

function memoryCache(): MostReadCache & { entries: Map<string, Response>; puts: number } {
  const entries = new Map<string, Response>();
  return {
    entries,
    puts: 0,
    async match(request) {
      const key = request instanceof Request ? request.url : String(request);
      return entries.get(key)?.clone();
    },
    async put(request, response) {
      this.puts++;
      const key = request instanceof Request ? request.url : String(request);
      entries.set(key, response.clone());
    },
  };
}

function makeStore(counts: Record<string, number>, mgetLens: number[] = []): PostViewStore {
  return {
    async incr() {
      return 1;
    },
    async expire() {
      return 1;
    },
    async sadd() {
      return 1;
    },
    async smembers(key: string) {
      return key === POST_VIEW_SLUGS_KEY ? Object.keys(counts) : [];
    },
    async mget(...keys: string[]) {
      mgetLens.push(keys.length);
      return keys.map((k) => {
        for (const [slug, count] of Object.entries(counts)) {
          if (k === postViewDayKey(slug, NOW)) return count;
        }
        return null;
      });
    },
  };
}

describe('loadMostReadPosts', () => {
  it('returns cached posts without touching Redis on a cache hit', async () => {
    const cache = memoryCache();
    await cache.put(
      'https://piyushmehta.com/_server-islands/MostRead?limit=2',
      Response.json([{ slug: 'alpha-post', title: 'Alpha Post' }]),
    );
    let redisCalled = false;
    const store: PostViewStore = {
      async incr() {
        return 1;
      },
      async expire() {
        return 1;
      },
      async sadd() {
        return 1;
      },
      async smembers() {
        redisCalled = true;
        return [];
      },
      async mget() {
        redisCalled = true;
        return [];
      },
    };

    const result = await loadMostReadPosts({
      store,
      titles: TITLES,
      limit: 2,
      cache,
      url: 'https://piyushmehta.com/_server-islands/MostRead?e=123',
      now: NOW,
    });

    assert.equal(redisCalled, false);
    assert.deepEqual(result, {
      ok: true,
      posts: [{ slug: 'alpha-post', title: 'Alpha Post' }],
    });
  });

  it('queries only 28 days, ranks posts, and caches via waitUntil on a miss', async () => {
    const cache = memoryCache();
    const mgetLens: number[] = [];
    const store = makeStore({ 'alpha-post': 3, 'Beta-Post': 7, 'removed-post': 99 }, mgetLens);
    const pending: Promise<unknown>[] = [];
    const locals = {
      cfContext: {
        waitUntil(p: Promise<unknown>) {
          pending.push(p);
        },
      },
    };

    const result = await loadMostReadPosts({
      store,
      titles: TITLES,
      limit: 2,
      cache,
      url: 'https://piyushmehta.com/_server-islands/MostRead?e=xyz',
      locals,
      now: NOW,
    });
    await Promise.all(pending);

    assert.deepEqual(mgetLens, [3 * 28]);
    assert.deepEqual(result, {
      ok: true,
      posts: [
        { slug: 'beta-post', title: 'Beta Post' },
        { slug: 'alpha-post', title: 'Alpha Post' },
      ],
    });
    assert.equal(cache.puts, 1);
    const cached = await cache.match('https://piyushmehta.com/_server-islands/MostRead?limit=2');
    assert.ok(cached);
    assert.equal(cached.headers.get('cache-control'), `public, max-age=${MOST_READ_CACHE_MAX_AGE}`);
    assert.deepEqual(await cached.json(), result.posts);
  });

  it('never caches when Redis fails', async () => {
    const cache = memoryCache();
    const failingStore: PostViewStore = {
      async incr() {
        return 1;
      },
      async expire() {
        return 1;
      },
      async sadd() {
        return 1;
      },
      async smembers() {
        throw new Error('redis down');
      },
      async mget() {
        throw new Error('redis down');
      },
    };

    const result = await loadMostReadPosts({
      store: failingStore,
      titles: TITLES,
      limit: 5,
      cache,
      url: 'https://piyushmehta.com/_server-islands/MostRead',
      now: NOW,
    });

    assert.deepEqual(result, { posts: [], ok: false });
    assert.equal(cache.puts, 0);
  });

  it('falls back to Redis when cached data is malformed', async () => {
    const cache = memoryCache();
    await cache.put(
      'https://piyushmehta.com/_server-islands/MostRead?limit=5',
      Response.json({ invalid: true }),
    );
    const store = makeStore({ 'gamma-post': 4 });

    const result = await loadMostReadPosts({
      store,
      titles: TITLES,
      cache,
      url: 'https://piyushmehta.com/_server-islands/MostRead',
      now: NOW,
    });

    assert.deepEqual(result, {
      ok: true,
      posts: [{ slug: 'gamma-post', title: 'Gamma Post' }],
    });
  });
});
