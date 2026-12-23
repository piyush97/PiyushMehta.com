/** Post scope: resolves a published slug to the note's own structured sections and fallback chunks. */
import { isPublishedPostSlug, toPublishedPostSlug } from '../published-posts';
import type { AssetFetcher } from './assets';
import { getCachedIndex, type Bm25, type Chunk } from './retrieve';

export interface PostSection {
  /** 2 or 3 for a heading, 0 for lead prose or a heading-less note. */
  level: number;
  heading: string | null;
  text: string;
  code: string[];
}

export interface PostNote {
  slug: string;
  title: string;
  description: string;
  /** First 16 hex of a build-time SHA-256 over the note's structured content. */
  digest: string;
  sections: PostSection[];
}

/** Safety bound for one prompt; every published note today is far below it. */
export const MAX_NOTE_CHARS = 40_000;
export const MAX_FALLBACK_CHUNKS = 2;

/** Slug selects from a loaded post-sections map; drafts and unknown slugs resolve to nothing. */
export function resolvePostNote(
  rawSlug: string,
  posts: Record<string, Omit<PostNote, 'slug'>>,
): PostNote | null {
  if (!isPublishedPostSlug(rawSlug)) return null;
  const slug = toPublishedPostSlug(rawSlug);
  const note = Object.hasOwn(posts, slug) ? posts[slug] : undefined;
  if (!note || note.sections.length === 0) return null;
  return { slug, ...note };
}

/** Loads a single published note's structured sections from static assets. */
export async function fetchPostNote(
  rawSlug: string,
  fetcher: AssetFetcher,
  baseUrl: string,
): Promise<PostNote | null> {
  if (!isPublishedPostSlug(rawSlug)) return null;
  const slug = toPublishedPostSlug(rawSlug);
  if (!/^[a-z0-9-]+$/.test(slug)) return null;
  try {
    const res = await fetcher(new URL(`/_chat/posts/${slug}.json`, baseUrl));
    if (!res.ok) return null;
    const note = (await res.json()) as Partial<Omit<PostNote, 'slug'>>;
    if (
      typeof note.title !== 'string' ||
      typeof note.digest !== 'string' ||
      !Array.isArray(note.sections) ||
      note.sections.length === 0
    ) {
      return null;
    }
    return {
      slug,
      title: note.title,
      description: typeof note.description === 'string' ? note.description : '',
      digest: note.digest,
      sections: note.sections,
    };
  } catch {
    return null;
  }
}

export const postUrl = (note: Pick<PostNote, 'slug'>) => `/blog/${note.slug}`;

/** The note as a source chip target; its text is carried by the structured context, not this chunk. */
export const noteSource = (note: PostNote): Chunk => ({
  id: `post:${note.slug}`,
  title: note.title,
  url: postUrl(note),
  text: '',
});

export const noteHeadings = (note: PostNote): string[] =>
  note.sections.flatMap((s) => (s.heading ? [s.heading] : []));

function collectNote(note: PostNote, includeCode: boolean): string {
  const parts: string[] = [];
  let size = 0;
  for (const s of note.sections) {
    const prose = [s.heading ? `${'#'.repeat(Math.max(2, s.level))} ${s.heading}` : '', s.text]
      .filter(Boolean)
      .join('\n');
    const full = [prose, ...s.code.map((c) => `\`\`\`\n${c}\n\`\`\``)].filter(Boolean).join('\n');
    if (size + full.length > MAX_NOTE_CHARS) {
      if (includeCode) parts.push('[The rest of the note is omitted for length.]');
      break;
    }
    const block = includeCode ? full : prose;
    if (includeCode || block) parts.push(block);
    size += full.length;
  }
  return parts.join('\n\n');
}

/** Every section in order with its code, bounded by MAX_NOTE_CHARS. */
export function noteText(note: PostNote): string {
  return collectNote(note, true);
}

/** Headings and prose only (no fenced code blocks), covering the same sections as noteText. */
export function noteProseText(note: PostNote): string {
  return collectNote(note, false);
}

/**
 * Question mode only: top BM25 hits from the index excluding the note's own chunks, plus the
 * canonical facts chunk. Summary mode never calls this (the note is its whole context).
 */
export function fallbackChunks(
  note: PostNote,
  question: string,
  idx: Bm25 | undefined = getCachedIndex(),
): { related: Chunk[]; facts: Chunk[] } {
  if (!idx) throw new Error('Chat index not loaded.');
  const own = postUrl(note);
  const facts = idx.docs.filter((d) => d.id.startsWith('facts:'));
  const related = idx
    .search(question, 12)
    .map((h) => h.chunk)
    .filter((c) => !c.id.startsWith('facts:') && c.url !== own)
    .slice(0, MAX_FALLBACK_CHUNKS);
  return { related, facts };
}
