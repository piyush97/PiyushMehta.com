import type { APIRoute } from 'astro';
import { env as cfEnv } from 'cloudflare:workers';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { getAssetFetcher } from '@/utils/chat/assets';
import { createProfileServer } from '@/utils/mcp/server';
import type { Env } from '@/utils/mcp/sources';
import { json } from '@/utils/request-security';

export const prerender = false;

const readEnv = (name: string): string | undefined => {
  const value = cfEnv[name] ?? process.env[name];
  return typeof value === 'string' && value ? value : undefined;
};

function mcpEnv(requestUrl: string): Env {
  const rss = readEnv('BLOG_RSS');
  return {
    GITHUB_LOGIN: readEnv('GITHUB_LOGIN'),
    GITHUB_TOKEN: readEnv('GITHUB_TOKEN'),
    // By default read this deployment's own feed; an explicit BLOG_RSS is fetched over the network.
    BLOG_RSS: rss ?? new URL('/rss.xml', requestUrl).href,
    fetchRss: rss ? undefined : getAssetFetcher(cfEnv),
  };
}

/** Stateless MCP endpoint (Streamable HTTP): a new server and transport per request. */
export const POST: APIRoute = async ({ request }) => {
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  await createProfileServer(mcpEnv(request.url)).connect(transport);
  const response = await transport.handleRequest(request);
  response.headers.set('Cache-Control', 'no-store');
  return response;
};

export const GET: APIRoute = ({ request }) => {
  // MCP clients probe GET for an SSE stream. 405 means "not offered"; a 200 makes them reconnect
  // about once a second.
  if (request.headers.get('accept')?.includes('text/event-stream'))
    return json({ error: 'Method not allowed.' }, 405, { Allow: 'POST' });
  return json({ error: 'POST /mcp for MCP (Streamable HTTP)' });
};

export const ALL: APIRoute = () =>
  json({ error: 'Method not allowed.' }, 405, { Allow: 'GET, POST' });
