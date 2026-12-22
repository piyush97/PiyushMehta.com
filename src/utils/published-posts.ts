import { slug as githubSlug } from 'github-slugger';
import publishedPostSlugs from '../data/published-post-slugs.json';

const PUBLISHED_POST_SLUGS: ReadonlySet<string> = new Set(publishedPostSlugs);

/** Match Astro's content-loader slug space for incoming runtime identifiers. */
export const toPublishedPostSlug = (value: string): string => githubSlug(value.trim());

export function isPublishedPostSlug(slug: string): boolean {
  return PUBLISHED_POST_SLUGS.has(toPublishedPostSlug(slug));
}

/** Normalize an Astro blog collection entry ID into a canonical URL slug. */
export const toPostSlug = (id: string): string =>
  id.replace(/\/index$/, '').replace(/\.(md|mdx)$/, '');

/** Estimate reading time in whole minutes using consistent whitespace tokenization. */
export const estimateReadingTime = (body: string | undefined, wordsPerMinute = 200): number => {
  const words = (body ?? '').trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / wordsPerMinute));
};

/** Format a blog publication/update date consistently in UTC. */
export const formatArticleDate = (value: Date): string =>
  value.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
