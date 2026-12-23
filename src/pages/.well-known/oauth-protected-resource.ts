import type { APIRoute } from 'astro';
import { protectedResourceMetadata } from '../../utils/mcp/oauth';
import { json } from '../../utils/request-security';

export const prerender = false;

export const GET: APIRoute = ({ request }) => json(protectedResourceMetadata(request.url));
