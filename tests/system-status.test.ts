import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { ALL, buildSystemStatusPayload } from '../src/pages/api/system-status';

describe('/api/system-status', () => {
  it('builds non-sensitive runtime + manifest payload without conversion totals', () => {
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
    const response = await ALL({} as Parameters<typeof ALL>[0]);
    assert.equal(response.status, 405);
    assert.equal(response.headers.get('allow'), 'GET');
  });
});
