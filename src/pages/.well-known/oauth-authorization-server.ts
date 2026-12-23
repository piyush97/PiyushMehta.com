import type { APIRoute } from 'astro';
import { authorizationServerMetadata } from '../../utils/mcp/oauth';
import { json } from '../../utils/request-security';

export const prerender = false;

export const GET: APIRoute = ({ request }) => json(authorizationServerMetadata(request.url));
