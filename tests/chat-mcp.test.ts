import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { buildMcpContext, selectMcpContext } from '../src/utils/chat/mcp-context';
import { clearSourceCache } from '../src/utils/mcp/sources';
import { parseChatRequest } from '../src/utils/chat/schema';
import { buildMessages, contextBlock } from '../src/utils/chat/prompt';

const base = { messages: [{ role: 'user', parts: [{ type: 'text', text: 'hi' }] }] };

describe('parseChatRequest mcp flag', () => {
  it('passes a true flag through', () => {
    const r = parseChatRequest({ ...base, mcp: true });
    assert.equal(r.ok, true);
    assert.equal(r.ok && r.mcp, true);
  });

  it('is optional and rejects non-booleans', () => {
    const plain = parseChatRequest(base);
    assert.ok(plain.ok);
    assert.equal(plain.mcp, undefined);
    assert.equal(parseChatRequest({ ...base, mcp: 'yes' }).ok, false);
  });
});

describe('selectMcpContext', () => {
  it('routes by intent', () => {
    assert.equal(selectMcpContext('Why did he choose Two-Ink?'), 'decisions');
    assert.equal(selectMcpContext('What did he write about agents?'), 'posts');
    assert.equal(selectMcpContext('Show me his homelab repos'), 'repos');
    assert.equal(selectMcpContext('Where does he live?'), 'profile');
  });
});

describe('buildMcpContext', () => {
  it('grounds profile questions from curated data without network', async () => {
    const ctx = await buildMcpContext('Where does he live?', {
      GITHUB_LOGIN: 'piyush97',
    });
    assert.ok(ctx);
    assert.equal(ctx?.selection, 'profile');
    assert.match(ctx?.block ?? '', /Toronto/);
    assert.match(ctx?.block ?? '', /profile-mcp/);
    assert.ok(ctx?.sources.includes('https://piyushmehta.com/resume'));
  });

  it('falls back to null when a source throws (never fails the answer)', async () => {
    clearSourceCache();
    const ctx = await buildMcpContext('Show his repos', {
      GITHUB_LOGIN: 'definitely-not-a-real-user-xyz',
    });
    assert.equal(ctx, null);
  });

  it('decision questions return the curated decision set', async () => {
    const ctx = await buildMcpContext('What did he decide about SVG themes?', {});
    assert.ok(ctx);
    assert.equal(ctx?.selection, 'decisions');
    assert.match(ctx?.block ?? '', /Two-Ink|SVG/);
  });
});

describe('buildMessages with mcpContext', () => {
  it('appends the MCP block after BM25 context and demands a citation', () => {
    const msgs = buildMessages(
      [],
      'Where does he live?',
      [],
      '<mcp_context source="profile-mcp">Toronto</mcp_context>',
    );
    assert.match(msgs[0].content, /mcp_context/);
    assert.match(msgs[0].content, /cite at least one URL/);
  });

  it('is byte-identical to the old call when no MCP block is given', () => {
    const a = buildMessages([], 'hi', []);
    const b = buildMessages([], 'hi', [], undefined);
    assert.deepEqual(a, b);
    assert.equal(contextBlock([]).includes('mcp'), false);
  });
});
