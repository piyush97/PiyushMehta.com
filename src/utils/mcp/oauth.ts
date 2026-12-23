/**
 * OAuth discovery for a server that has no OAuth. `/mcp` is public, read-only and never answers 401,
 * so these documents name no authorization server and no endpoints: made-up ones would send people
 * into a sign-in that cannot work. The authorization-server document is therefore not a usable
 * RFC 8414 one, and a client that validates it strictly rejects it.
 */
export const protectedResourceMetadata = (requestUrl: string) => ({
  resource: new URL('/mcp', requestUrl).href,
  resource_name: 'profile-mcp (public, read-only, no token required)',
  resource_documentation: 'https://github.com/piyush97/profile-mcp#readme',
});

export const authorizationServerMetadata = (requestUrl: string) => ({
  issuer: new URL(requestUrl).origin,
  scopes_supported: [],
  response_types_supported: [],
  grant_types_supported: [],
  service_documentation: 'https://github.com/piyush97/profile-mcp#readme',
});
