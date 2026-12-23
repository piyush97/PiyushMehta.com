import type { APIContext, APIRoute } from 'astro';
import { env as cfEnv } from 'cloudflare:workers';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { ENV } from 'varlock/env';
import { getAssetFetcher } from '@/utils/chat/assets';
import { chatModels } from '@/utils/chat/models';
import { createProfileServer } from '@/utils/mcp/server';
import type { ChatModels, Env } from '@/utils/mcp/sources';
import { createRatelimit, getClientIp, limitOrUnavailable } from '@/utils/redis';
import { json } from '@/utils/request-security';
import { GET as systemStatus } from './api/system-status';

export const prerender = false;

const readEnv = (name: string): string | undefined => {
  const value = cfEnv[name] ?? process.env[name];
  return typeof value === 'string' && value ? value : undefined;
};

// ask_piyush needs no session, so its model budget is separate from the site chat's and smaller.
const askMinute = createRatelimit('ratelimit:mcp:ask:min', 4, '1 m');
const askDay = createRatelimit('ratelimit:mcp:ask:day', 20, '1 d');
const askGlobal = createRatelimit('ratelimit:mcp:ask:global', 100, '1 d');

/** No models when the caller is unknown, over a limit, or Redis is down: the tool still retrieves. */
async function limitedModels(ip: string): Promise<ChatModels> {
  if (!ip) return [];
  const limited =
    (await limitOrUnavailable(askMinute, ip)) ??
    (await limitOrUnavailable(askDay, ip)) ??
    (await limitOrUnavailable(askGlobal, 'all'));
  if (limited) return [];
  return chatModels({ ai: (cfEnv as { AI?: Ai }).AI, groqKey: ENV.GROQ_API_KEY });
}

function mcpEnv(context: APIContext): Env {
  const { request, locals } = context;
  const rss = readEnv('BLOG_RSS');
  const fetchAsset = getAssetFetcher(cfEnv);
  return {
    GITHUB_LOGIN: readEnv('GITHUB_LOGIN'),
    GITHUB_TOKEN: readEnv('GITHUB_TOKEN'),
    // By default read this deployment's own feed; an explicit BLOG_RSS is fetched over the network.
    BLOG_RSS: rss ?? new URL('/rss.xml', request.url).href,
    fetchRss: rss ? undefined : fetchAsset,
    fetchAsset,
    origin: request.url,
    // Called in process: ASSETS holds only static files, and a Worker should not fetch itself.
    fetchStatus: async () =>
      systemStatus({
        request,
        locals,
        url: new URL('/api/system-status', request.url),
      } as APIContext),
    chatModels: () => limitedModels(getClientIp(request, context.clientAddress)),
  };
}

/** Stateless MCP endpoint (Streamable HTTP): a new server and transport per request. */
export const POST: APIRoute = async (context) => {
  const { request } = context;
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  await createProfileServer(mcpEnv(context)).connect(transport);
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
