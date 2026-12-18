import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import type { MostReadCache } from '../src/utils/most-read';
import {
  UNDERSTORY_API,
  UNDERSTORY_CACHE_MAX_AGE,
  UNDERSTORY_HOME,
  loadUnderstorySnapshot,
} from '../src/utils/understory';

function memoryCache(): MostReadCache & { puts: number } {
  const entries = new Map<string, Response>();
  return {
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

const SAMPLE_ITEMS = [
  {
    title: 'How Queue Leases Work',
    dek: 'Leasing jobs in D1.',
    url: 'https://understory.piyushmehta.com/p/queue-leases',
    topic: 'Systems',
    readingMinutes: 5,
    source: { name: 'Engineering Blog', url: 'https://example.com' },
  },
];

describe('loadUnderstorySnapshot', () => {
  it('returns cached snapshot on a cache hit without calling fetch', async () => {
    const cache = memoryCache();
    await cache.put(
      'https://piyushmehta.com/_server-islands/UnderstoryFeature',
      Response.json({
        items: SAMPLE_ITEMS,
        stats: { explained: '11', publishers: '30', revision: '4' },
      }),
    );

    let fetched = false;
    const result = await loadUnderstorySnapshot({
      cache,
      url: 'https://piyushmehta.com/_server-islands/UnderstoryFeature',
      _fetch: async () => {
        fetched = true;
        return new Response('unexpected', { status: 500 });
      },
    });

    assert.equal(fetched, false);
    assert.equal(result.ok, true);
    assert.equal(result.items.length, 1);
    assert.deepEqual(result.stats, { explained: '11', publishers: '30', revision: '4' });
  });

  it('fetches API + home stats on a miss and caches successful snapshots', async () => {
    const cache = memoryCache();
    const pending: Promise<unknown>[] = [];
    const locals = {
      cfContext: {
        waitUntil(p: Promise<unknown>) {
          pending.push(p);
        },
      },
    };

    const result = await loadUnderstorySnapshot({
      cache,
      url: 'https://piyushmehta.com/_server-islands/UnderstoryFeature',
      locals,
      _fetch: async (input) => {
        const href = String(input);
        if (href === UNDERSTORY_API) {
          return Response.json({ items: SAMPLE_ITEMS });
        }
        if (href === UNDERSTORY_HOME) {
          return new Response(
            '<div class="masthead__meta"><span>14</span> explained <span>32</span> sources rev <span>9</span></div>',
          );
        }
        return new Response('not found', { status: 404 });
      },
    });
    await Promise.all(pending);

    assert.equal(result.ok, true);
    assert.equal(result.items[0]?.title, 'How Queue Leases Work');
    assert.deepEqual(result.stats, { explained: '14', publishers: '32', revision: '9' });
    assert.equal(cache.puts, 1);
    const cached = await cache.match('https://piyushmehta.com/_server-islands/UnderstoryFeature');
    assert.equal(cached?.headers.get('cache-control'), `public, max-age=${UNDERSTORY_CACHE_MAX_AGE}`);
  });

  it('never caches when upstream fails or returns empty items', async () => {
    const cache = memoryCache();
    const result = await loadUnderstorySnapshot({
      cache,
      url: 'https://piyushmehta.com/_server-islands/UnderstoryFeature',
      _fetch: async () => {
        throw new Error('network error');
      },
    });

    assert.deepEqual(result, { items: [], stats: null, ok: false });
    assert.equal(cache.puts, 0);
  });
});
