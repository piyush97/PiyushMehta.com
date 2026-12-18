import type { APIRoute } from 'astro';
import publishedPostTitles from '../../data/published-post-titles.json';
import systemManifest from '../../data/system-manifest.json';
import { loadMostReadPosts, type MostReadCache } from '../../utils/most-read';
import { redis } from '../../utils/redis';
import { json } from '../../utils/request-security';

export const prerender = false;

interface CloudflareRequestProperties {
  colo?: string;
  httpProtocol?: string;
  tlsVersion?: string;
}

export function buildSystemStatusPayload({
  request,
  publicPostsCount,
  mostReadActive,
}: {
  request: Request;
  publicPostsCount: number;
  mostReadActive: boolean;
}) {
  const cf = (request as Request & { cf?: CloudflareRequestProperties }).cf;
  return {
    ...systemManifest,
    edge: {
      colo: cf?.colo ?? 'local',
      httpProtocol: cf?.httpProtocol ?? 'http',
      tlsVersion: cf?.tlsVersion ?? 'none',
      runtime: cf ? 'Cloudflare Workers' : 'Local Dev',
    },
    publicStats: {
      mostReadActive,
      trackedPosts: publicPostsCount,
    },
  };
}

export const GET: APIRoute = async ({ request, url, locals }) => {
  const cache =
    typeof caches === 'undefined'
      ? undefined
      : (caches as unknown as { default: MostReadCache }).default;

  const { posts, ok } = await loadMostReadPosts({
    store: redis,
    titles: publishedPostTitles,
    limit: 5,
    cache,
    url,
    locals,
  });

  return json(
    buildSystemStatusPayload({
      request,
      publicPostsCount: posts.length,
      mostReadActive: ok,
    }),
    200,
  );
};

export const ALL = (async () =>
  json({ error: 'Method not allowed.' }, 405, { Allow: 'GET' })) satisfies APIRoute;
