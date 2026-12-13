/**
 * Astro Middleware Entry Point
 *
 * Astro looks for middleware at src/middleware/index.ts.
 */

export { onRequest } from './security';
export { onRequest as default } from './security';
