import { rehypeHeadingIds, unified } from '@astrojs/markdown-remark';
import mdx from '@astrojs/mdx';
import react from '@astrojs/react';
import cloudflare from '@astrojs/cloudflare';
import sentry from '@sentry/astro';
import tailwindcss from '@tailwindcss/vite';
import varlock from '@varlock/astro-integration';
import { visit } from 'unist-util-visit';
import { defineConfig } from 'astro/config';
import { rehypeArticleChrome } from './src/utils/rehype-article-chrome.mjs';

const isProductionBuild = process.env.NODE_ENV === 'production';
const hasSentryAuth = Boolean(process.env.SENTRY_AUTH_TOKEN);
const hasClientSentryDsn = Boolean(process.env.PUBLIC_SENTRY_DSN);
const hasServerSentryDsn = Boolean(process.env.SENTRY_DSN || process.env.PUBLIC_SENTRY_DSN);

export default defineConfig({
  site: 'https://piyushmehta.com',
  trailingSlash: 'ignore',
  output: 'server',
  prefetch: {
    // Prefetch only on explicit hover/focus/touchstart to reduce
    // initial network/server load on pages with many links.
    prefetchAll: false,
    defaultStrategy: 'hover',
    prefetchOnHover: true,
  },
  experimental: {
    // Speculative prerendering of prefetched pages — instant navigation
    clientPrerender: true,
  },
  // Sessions are not used in this project; skip session runtime wiring to reduce SSR bundle/runtime work
  session: false,
  security: {
    csp: {
      algorithm: 'SHA-256',
      directives: [
        "default-src 'self'",
        "img-src 'self' data: blob: https:",
        "font-src 'self'",
        "connect-src 'self' https://*.ingest.sentry.io https://*.ingest.us.sentry.io https://*.ingest.de.sentry.io https://sentry.io https://challenges.cloudflare.com",
        "frame-src 'self' https://challenges.cloudflare.com https://www.youtube.com https://www.youtube-nocookie.com https://piyushmehta.com",
        "worker-src 'self' blob:",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
      ],
      scriptDirective: {
        resources: ["'self'", 'https://challenges.cloudflare.com'],
      },
      styleDirective: {
        resources: ["'self'", "'unsafe-inline'"],
      },
    },
  },
  integrations: [
    varlock(),
    sentry({
      enabled: {
        client: hasClientSentryDsn,
        server: hasServerSentryDsn,
      },
      sourceMapsUploadOptions: {
        enabled: isProductionBuild && hasSentryAuth,
        telemetry: false,
        ...(isProductionBuild && {
          // Astro's Cloudflare adapter emits client assets under dist/client.
          assets: ['dist/client/_astro/**/*.js', 'dist/client/_astro/**/*.mjs'],
          filesToDeleteAfterUpload: ['dist/client/_astro/**/*.map'],
        }),
      },
    }),
    mdx(),
    react(),
  ],
  markdown: {
    processor: unified({
      rehypePlugins: [
        () => (tree) => {
          visit(tree, 'element', (node, index, parent) => {
            // Post tables scroll horizontally (overflow-x: auto); tabindex lets keyboard users scroll them.
            if (node.tagName === 'table') node.properties.tabIndex = 0;
            // GFM task lists are static checklists, not form controls: an unlabeled disabled
            // checkbox fails axe `label`. Hide it and say the state in text instead.
            if (
              node.tagName === 'input' &&
              node.properties?.type === 'checkbox' &&
              node.properties.disabled != null &&
              parent &&
              typeof index === 'number'
            ) {
              node.properties.ariaHidden = 'true';
              node.properties.tabIndex = -1;
              parent.children.splice(index + 1, 0, {
                type: 'element',
                tagName: 'span',
                properties: { className: ['sr-only'] },
                children: [{ type: 'text', value: node.properties.checked ? 'Done: ' : 'To do: ' }],
              });
              return index + 2;
            }
            const href = node.properties?.href;
            if (
              node.tagName === 'a' &&
              typeof href === 'string' &&
              /^\/(?!\/)[^?#]+/.test(href) &&
              href.split(/[?#]/)[0] !== '/'
            ) {
              node.properties.href = href.replace(/\/(?=[?#]|$)/, '');
            }
          });
        },
        rehypeHeadingIds,
        rehypeArticleChrome,
      ],
    }),
    shikiConfig: {
      themes: {
        light: 'github-light',
        dark: 'github-dark-dimmed',
      },
      defaultColor: 'dark',
      wrap: false,
    },
  },
  vite: {
    plugins: [tailwindcss()],
    // Native .node addon: dep pre-bundling can't load it in dev.
    optimizeDeps: { exclude: ['@resvg/resvg-js'] },
    build: {
      // Only emit maps when a Sentry upload is configured; otherwise they would
      // ship publicly and the release gate would reject the build.
      sourcemap: isProductionBuild && hasSentryAuth ? 'hidden' : false,
    },
    assetsInclude: ['**/*.png', '**/*.jpg', '**/*.jpeg', '**/*.gif', '**/*.svg', '**/*.webp'],
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': new URL('./src', import.meta.url).pathname,
        '@/components': new URL('./src/components', import.meta.url).pathname,
        '@/layouts': new URL('./src/layouts', import.meta.url).pathname,
        '@/pages': new URL('./src/pages', import.meta.url).pathname,
        '@/utils': new URL('./src/utils', import.meta.url).pathname,
        '@/types': new URL('./src/types', import.meta.url).pathname,
        '@/content': new URL('./src/content', import.meta.url).pathname,
        '@/assets': new URL('./src/assets', import.meta.url).pathname,
        '@/styles': new URL('./src/styles', import.meta.url).pathname,
        '@/middleware': new URL('./src/middleware', import.meta.url).pathname,
        '@/scripts': new URL('./scripts', import.meta.url).pathname,
      },
    },
  },
  image: {
    domains: ['piyushmehta.com'],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**.githubusercontent.com',
      },
    ],
  },

  build: {
    // Keep content rendering sequential.
    concurrency: 1,
    // Inline small CSS (under 4KB) directly into HTML to reduce render-blocking
    // round-trips on first paint. Layout.css (108KB) stays external so it
    // can be cached and parallel-downloaded.
    inlineStylesheets: 'auto',
  },

  adapter: cloudflare({
    remoteBindings: process.env.ASTRO_DEV_BACKGROUND !== '1' && !process.env.CI,
    imageService: {
      build: 'compile',
      runtime: 'passthrough',
    },
    prerenderEnvironment: 'node',
  }),
});
