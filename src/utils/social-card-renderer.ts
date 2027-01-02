import { Resvg } from '@resvg/resvg-js';
import fs from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import React from 'react';
import satori from 'satori';
import { storyArt } from './story-art';
import {
  cleanText,
  formatSocialDate,
  SOCIAL_CARD_CONTENT_TYPE,
  SOCIAL_CARD_SIZE,
  type SocialCardData,
  truncateText,
  truncateToSentence,
} from './social-card';

const CACHE_HEADERS = {
  'Content-Type': SOCIAL_CARD_CONTENT_TYPE,
  'Cache-Control': 'public, max-age=31536000, s-maxage=31536000, immutable',
  'CDN-Cache-Control': 'max-age=31536000',
  'Access-Control-Allow-Origin': '*',
} as const;

type ThemeConfig = {
  bg: string;
  panelSoft: string;
  border: string;
  text: string;
  muted: string;
  faint: string;
  accent: string;
  accentText: string;
};

let interFont: Buffer | undefined;

// process.cwd() inside a deployed serverless function does not reliably
// point at the project root, so the font is located relative to this
// module's own file (stable regardless of the caller's cwd) with cwd kept
// as a fallback for local/dev invocations.
function resolveInterFontPath(): string {
  const moduleDir = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    join(moduleDir, '..', 'assets', 'fonts', 'InterVariable.ttf'),
    join(process.cwd(), 'src', 'assets', 'fonts', 'InterVariable.ttf'),
    join(moduleDir, '..', '..', 'src', 'assets', 'fonts', 'InterVariable.ttf'),
  ];

  const found = candidates.find((candidate) => fs.existsSync(candidate));
  if (!found) {
    throw new Error(`InterVariable.ttf not found. Checked: ${candidates.join(', ')}`);
  }

  return found;
}

function getInterFont(): Buffer {
  if (!interFont) {
    interFont = fs.readFileSync(resolveInterFontPath());
  }

  return interFont;
}

function getTheme(theme?: SocialCardData['theme']): ThemeConfig {
  if (theme === 'light') {
    return {
      bg: '#fff6e6',
      panelSoft: '#efe7d8',
      border: '#d8cbb8',
      text: '#141827',
      muted: '#48445c',
      faint: '#645970',
      accent: '#91341d',
      accentText: '#fffaf0',
    };
  }

  if (theme === 'retro') {
    return {
      bg: '#121827',
      panelSoft: '#102b34',
      border: '#2f5f63',
      text: '#ecfeff',
      muted: '#b7eadc',
      faint: '#79a7a0',
      accent: '#38ef7d',
      accentText: '#07120d',
    };
  }

  return {
    bg: '#0f1023',
    panelSoft: '#1b1b36',
    border: '#393855',
    text: '#fff6de',
    muted: '#cdcbdf',
    faint: '#bab6d0',
    accent: '#ffd075',
    accentText: '#0f1023',
  };
}

function titleSize(title: string, template?: SocialCardData['template']): number {
  const base =
    title.length > 112
      ? 38
      : title.length > 96
        ? 44
        : title.length > 72
          ? 50
          : title.length > 48
            ? 58
            : 68;

  return template === 'tech' ? Math.max(36, base - 4) : base;
}

function descriptionSize(description: string): number {
  return description.length > 130 ? 25 : description.length > 80 ? 28 : 31;
}

function templateLabel(
  type?: SocialCardData['type'],
  template?: SocialCardData['template'],
): string {
  if (type === 'article') {
    return 'Article';
  }

  if (type === 'project') {
    return 'Case Study';
  }

  if (template === 'tech') {
    return 'Engineering';
  }

  return 'Portfolio';
}

function createTags(tags: string[], theme: ThemeConfig) {
  return tags.slice(0, 3).map((tag, index) =>
    React.createElement(
      'div',
      {
        key: `${tag}-${index}`,
        style: {
          display: 'flex',
          alignItems: 'center',
          border: `1px solid ${theme.border}`,
          background: theme.panelSoft,
          color: theme.muted,
          fontSize: 19,
          fontWeight: 720,
          lineHeight: 1,
          padding: '11px 16px',
        },
      },
      truncateText(tag, 14),
    ),
  );
}

function createMetaItems(data: SocialCardData, theme: ThemeConfig) {
  const items = [
    formatSocialDate(data.date),
    data.readingTime ? `${data.readingTime} min read` : undefined,
    data.domain || 'piyushmehta.com',
  ].filter(Boolean);

  return React.createElement(
    'div',
    {
      style: {
        display: 'flex',
        gap: '18px',
        flexWrap: 'wrap',
        color: theme.faint,
        fontSize: 22,
        fontWeight: 650,
        lineHeight: 1,
      },
    },
    items.map((item, index) =>
      React.createElement(
        'div',
        {
          key: `${item}-${index}`,
          style: {
            display: 'flex',
            alignItems: 'center',
          },
        },
        item,
      ),
    ),
  );
}

const pageIllustrations = new Map([
  ['/blog', 'writing'],
  ['/projects', 'projects'],
  ['/about', 'uses'],
  ['/resume', 'resume'],
  ['/services', 'services'],
  ['/uses', 'uses'],
  ['/videos', 'videos'],
  ['/contact-me', 'contact'],
  ['/colophon', 'system'],
  ['/404', 'lost'],
  ['/privacy-policy', 'system'],
  ['/terms-of-service', 'writing'],
]);

function createIllustration(data: SocialCardData) {
  // Social images are prerendered. Only known artwork filenames may reach the filesystem.
  const path = data.path ?? '';
  const file =
    data.type === 'article'
      ? storyArt(path.replace(/^\/blog\//, ''))
      : '/after-hours/scenes/' + (pageIllustrations.get(path) ?? 'projects') + '.png';
  const root = join(dirname(resolveInterFontPath()), '../../..');
  const bytes = fs.readFileSync(join(root, 'public', file));
  const width = data.type === 'article' ? 322 : 390;
  const height = data.type === 'article' ? 224 : 232;
  return React.createElement('img', {
    key: 'illustration',
    src: 'data:image/png;base64,' + bytes.toString('base64'),
    width,
    height,
    style: {
      position: 'absolute',
      top: (SOCIAL_CARD_SIZE.height - height) / 2,
      right: (420 - width) / 2,
    },
  });
}

export function createSocialCardElement(input: SocialCardData) {
  const data: SocialCardData = {
    author: 'Piyush Mehta',
    type: 'website',
    template: 'professional',
    theme: 'dark',
    ...input,
    title: cleanText(input.title) || 'Piyush Mehta',
    description: cleanText(input.description),
    tags:
      input.tags?.flatMap((tag) => {
        const c = cleanText(tag);
        return c ? [c] : [];
      }) || [],
  };
  const theme = getTheme(data.theme);
  const title = truncateText(data.title, data.type === 'article' ? 118 : 100);
  const description = truncateToSentence(data.description, title.length > 80 ? 92 : 125);
  const label = templateLabel(data.type, data.template);

  return React.createElement(
    'div',
    {
      style: {
        display: 'flex',
        position: 'relative',
        width: `${SOCIAL_CARD_SIZE.width}px`,
        height: `${SOCIAL_CARD_SIZE.height}px`,
        overflow: 'hidden',
        background: theme.bg,
        fontFamily: 'Inter',
      },
    },
    [
      React.createElement(
        'div',
        {
          key: 'content',
          style: {
            position: 'absolute',
            left: '60px',
            top: '64px',
            width: '720px',
            height: '504px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          },
        },
        [
          React.createElement(
            'div',
            {
              key: 'top',
              style: {
                display: 'flex',
                flexDirection: 'column',
                gap: '22px',
              },
            },
            [
              React.createElement(
                'div',
                {
                  key: 'brand',
                  style: {
                    display: 'flex',
                    alignItems: 'center',
                    gap: '14px',
                  },
                },
                [
                  React.createElement(
                    'div',
                    {
                      key: 'badge',
                      style: {
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        background: theme.accent,
                        color: theme.accentText,
                        fontSize: 18,
                        fontWeight: 850,
                        lineHeight: 1,
                        padding: '10px 15px',
                      },
                    },
                    label,
                  ),
                  React.createElement(
                    'div',
                    {
                      key: 'name',
                      style: {
                        display: 'flex',
                        color: theme.muted,
                        fontSize: 23,
                        fontWeight: 760,
                        lineHeight: 1,
                      },
                    },
                    data.author || 'Piyush Mehta',
                  ),
                ],
              ),
              React.createElement(
                'div',
                {
                  key: 'title',
                  style: {
                    display: 'flex',
                    color: theme.text,
                    fontSize: titleSize(title, data.template),
                    fontWeight: 900,
                    lineHeight: 1.03,
                    letterSpacing: 0,
                    maxWidth: '720px',
                  },
                },
                title,
              ),
              description
                ? React.createElement(
                    'div',
                    {
                      key: 'description',
                      style: {
                        display: 'flex',
                        color: theme.muted,
                        fontSize: descriptionSize(description),
                        fontWeight: 540,
                        lineHeight: 1.35,
                        letterSpacing: 0,
                        maxWidth: '690px',
                      },
                    },
                    description,
                  )
                : null,
            ].filter(Boolean),
          ),
          React.createElement(
            'div',
            {
              key: 'bottom',
              style: {
                display: 'flex',
                flexDirection: 'column',
                gap: '20px',
              },
            },
            [
              data.tags?.length
                ? React.createElement(
                    'div',
                    {
                      key: 'tags',
                      style: {
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: '10px',
                      },
                    },
                    createTags(data.tags, theme),
                  )
                : null,
              createMetaItems(data, theme),
            ].filter(Boolean),
          ),
        ],
      ),
      createIllustration(data),
    ],
  );
}

export async function renderSocialCardPng(data: SocialCardData): Promise<Buffer> {
  if (data.path === '/' && data.type === 'website') {
    return fs.readFileSync(join(dirname(resolveInterFontPath()), '..', 'after-hours-social.png'));
  }
  const svg = await satori(createSocialCardElement(data), {
    width: SOCIAL_CARD_SIZE.width,
    height: SOCIAL_CARD_SIZE.height,
    fonts: [
      {
        name: 'Inter',
        data: getInterFont(),
        weight: 400,
        style: 'normal',
      },
      {
        name: 'Inter',
        data: getInterFont(),
        weight: 700,
        style: 'normal',
      },
    ],
  });

  const resvg = new Resvg(svg, {
    fitTo: {
      mode: 'width',
      value: SOCIAL_CARD_SIZE.width,
    },
  });

  return Buffer.from(resvg.render().asPng());
}

export async function createSocialCardResponse(data: SocialCardData): Promise<Response> {
  try {
    const png = await renderSocialCardPng(data);

    return new Response(new Uint8Array(png), {
      headers: {
        ...CACHE_HEADERS,
        'Content-Length': png.byteLength.toString(),
      },
    });
  } catch (error) {
    console.error('Error generating social card:', error);

    const fallbackPng = renderFallbackPng(data.title);

    return new Response(new Uint8Array(fallbackPng), {
      status: 200,
      headers: {
        ...CACHE_HEADERS,
        'Content-Length': fallbackPng.byteLength.toString(),
        'X-Fallback-Image': 'true',
      },
    });
  }
}

export function renderFallbackPng(title?: string): Buffer {
  const safeTitle = escapeXml(truncateText(title || 'Piyush Mehta', 58));
  const svg = `
    <svg width="${SOCIAL_CARD_SIZE.width}" height="${SOCIAL_CARD_SIZE.height}" xmlns="http://www.w3.org/2000/svg">
      <rect width="1200" height="630" fill="#0f1023"/>
      <rect x="0" y="0" width="1200" height="12" fill="#ffd075"/>
      <text x="96" y="300" fill="#fff6de" font-family="Inter" font-size="56" font-weight="700">${safeTitle}</text>
      <text x="96" y="368" fill="#cdcbdf" font-family="Inter" font-size="28">Piyush Mehta - Senior Software Engineer</text>
      <text x="96" y="520" fill="#bab6d0" font-family="Inter" font-size="22">piyushmehta.com</text>
    </svg>
  `;

  return Buffer.from(
    new Resvg(svg, {
      font: {
        fontFiles: [resolveInterFontPath()],
        loadSystemFonts: false,
        defaultFontFamily: 'Inter',
      },
    })
      .render()
      .asPng(),
  );
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}
