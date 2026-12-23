import type { APIRoute } from 'astro';
import { protectedResourceMetadata } from '../../../utils/mcp/oauth';
import { json } from '../../../utils/request-security';

// RFC 9728 puts the metadata for `/mcp` under this path; clients try it before the root one.
export const prerender = false;

export const GET: APIRoute = ({ request }) => json(protectedResourceMetadata(request.url));
