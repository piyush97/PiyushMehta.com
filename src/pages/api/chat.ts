import type { APIRoute } from 'astro';
import { env as cfEnv } from 'cloudflare:workers';
import { ENV } from 'varlock/env';
import { captureException } from '@sentry/astro';
import { isAllowedFormOrigin, json, readLimitedText } from '@/utils/request-security';
import { recordConversion, runInBackground } from '@/utils/conversions';
import { createRatelimit, getClientIp, limitOrUnavailable, reactionRedis } from '@/utils/redis';
import { getAssetFetcher } from '@/utils/chat/assets';
import { chatModels } from '@/utils/chat/models';
import { runChat } from '@/utils/chat/pipeline';
import { buildMcpContext } from '@/utils/chat/mcp-context';
import { isMetaQuestion, loadIndex, type Bm25 } from '@/utils/chat/retrieve';
import { MAX_BODY_BYTES, parseChatRequest } from '@/utils/chat/schema';
import { sanitizeUserText, MAX_MESSAGE_CHARS } from '@/utils/chat/sanitize';
import { signTurn, verifiedHistory, verifySession } from '@/utils/chat/session';

export const prerender = false;

const perMinute = createRatelimit('ratelimit:chat:min', 8, '1 m');
const perDay = createRatelimit('ratelimit:chat:day', 60, '1 d');
const globalDay = createRatelimit('ratelimit:chat:global', 600, '1 d');

const readEnv = (name: string): string | undefined => {
  const value = (cfEnv as Record<string, unknown>)[name];
  return typeof value === 'string' && value ? value : undefined;
};

export const POST: APIRoute = async ({ request, clientAddress, locals }) => {
  try {
    if (!isAllowedFormOrigin(request)) return json({ error: 'Forbidden.' }, 403);

    const text = await readLimitedText(request, MAX_BODY_BYTES);
    if (text === null) return json({ error: 'Request too large.' }, 413);

    // Fail closed: every protection below must be configured.
    const secret = ENV.CHAT_SESSION_SECRET;
    if (!secret || !perMinute || !perDay || !globalDay)
      return json({ error: 'Chat unavailable.' }, 503);

    const ip = getClientIp(request, clientAddress);
    if (!ip) return json({ error: 'Client address required.' }, 400);
    const session = request.headers.get('x-chat-session') ?? '';
    if (!(await verifySession(secret, session, ip)))
      return json({ error: 'Session required.' }, 401);

    // Sequential so a rejected request never spends the daily or site-wide budget.
    const limitError =
      (await limitOrUnavailable(perMinute, ip)) ?? (await limitOrUnavailable(perDay, ip));
    if (limitError) return limitError;

    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      return json({ error: 'Invalid request.' }, 400);
    }
    const parsed = parseChatRequest(body);
    if (!parsed.ok) return json({ error: 'Invalid request.' }, 422);

    const question = sanitizeUserText(parsed.question);
    if (question.length === 0 || question.length > MAX_MESSAGE_CHARS)
      return json({ error: `Questions must be 1-${MAX_MESSAGE_CHARS} characters.` }, 422);
    // Site-wide cap is counted last: only valid, rate-allowed questions spend it.
    const capError = await limitOrUnavailable(globalDay, 'all');
    if (capError) return json({ error: 'Chat unavailable.' }, 503, { 'Retry-After': '30' });
    runInBackground(locals, recordConversion(reactionRedis, 'chat_question'));

    const meta = isMetaQuestion(question);
    let index: Bm25 | undefined;
    if (!meta) {
      index = (await loadIndex(getAssetFetcher(cfEnv), request.url)) ?? undefined;
      if (!index) return json({ error: 'Chat unavailable.' }, 503);
    }

    const onEvent = (e: string, detail?: Record<string, unknown>) =>
      console.info('[chat]', e, JSON.stringify(detail ?? {}));

    // Attach my MCP: same source of truth as https://piyushmehta.com/mcp, in-process.
    // Loaded lazily after the scope classifier approves so refused questions skip network fetches.
    // A failure here never fails the answer — BM25 grounding below still applies.
    const loadMcpContext =
      parsed.mcp === true && !meta
        ? async () => {
            const rss = readEnv('BLOG_RSS');
            const ctx = await buildMcpContext(
              question,
              {
                GITHUB_LOGIN: readEnv('GITHUB_LOGIN'),
                GITHUB_TOKEN: readEnv('GITHUB_TOKEN'),
                // Match /mcp: default to this deployment's feed; an explicit BLOG_RSS fetches over the network.
                BLOG_RSS: rss ?? new URL('/rss.xml', request.url).href,
                fetchRss: rss ? undefined : getAssetFetcher(cfEnv),
              },
              onEvent,
            );
            return ctx?.block;
          }
        : undefined;

    const models = chatModels({ ai: (cfEnv as { AI?: Ai }).AI, groqKey: ENV.GROQ_API_KEY });
    // Client-sent history is untrusted (assistant turns can be forged). Only question/answer pairs
    // this server signed for this client network are replayed as follow-up context.
    const history = await verifiedHistory(secret, ip, parsed.context);
    if (history.length / 2 < parsed.context.length)
      console.info('[chat]', 'context_dropped', parsed.context.length - history.length / 2);
    return await runChat(
      question,
      history,
      {
        models,
        index,
        onEvent,
      },
      request.signal,
      {
        genui: parsed.genui === true,
        loadMcpContext,
        signAnswer: (answer) => signTurn(secret, ip, question, answer),
      },
    );
  } catch (err) {
    captureException(new Error('Chat request failed.', { cause: err }));
    console.error('[chat] unhandled:', (err as Error)?.name);
    return json({ error: 'Unexpected server error.' }, 500);
  }
};
