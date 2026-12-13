export type AssetFetcher = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

/** Prefer Cloudflare's internal ASSETS binding in production; fall back to fetch in dev/tests. */
export function getAssetFetcher(cfEnv: unknown): AssetFetcher {
  const assets = (cfEnv as { ASSETS?: { fetch: typeof fetch } } | undefined)?.ASSETS;
  return assets && typeof assets.fetch === 'function' ? assets.fetch.bind(assets) : fetch;
}
