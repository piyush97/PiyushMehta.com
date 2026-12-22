import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';

// redis.ts reads ENV at import time, so mock varlock before loading the route.
async function loadRoute() {
  const { mock } = await import('bun:test');
  mock.module('varlock/env', () => ({ ENV: {} }));
  return import('../src/pages/api/system-status');
}

describe('/api/system-status', () => {
  it('builds non-sensitive runtime + manifest payload without conversion totals', async () => {
    const { buildSystemStatusPayload } = await loadRoute();
    const request = new Request('https://piyushmehta.com/api/system-status');
    const payload = buildSystemStatusPayload({
      request,
      publicPostsCount: 5,
      mostReadActive: true,
    });

    assert.equal(typeof payload.buildSha, 'string');
    assert.ok(payload.publishedPosts > 0);
    assert.ok(payload.labDemos >= 8);
    assert.ok(payload.evalCases >= 1);
    assert.equal(payload.edge.colo, 'local');
    assert.deepEqual(payload.publicStats, {
      mostReadActive: true,
      trackedPosts: 5,
    });
    assert.equal('contact_sent' in payload, false);
    assert.equal('STATS_PASSWORD' in payload, false);
  });

  it('rejects non-GET methods with 405', async () => {
    const { ALL } = await loadRoute();
    const response = await ALL();
    assert.equal(response.status, 405);
    assert.equal(response.headers.get('allow'), 'GET');
  });
});
