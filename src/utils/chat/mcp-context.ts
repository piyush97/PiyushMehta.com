/**
 * Live MCP grounding for Ask Piyush.
 *
 * When the "Attach my MCP" checkbox is on, the chat answers from the same
 * source of truth as https://piyushmehta.com/mcp: live GitHub REST + RSS via
 * src/utils/mcp/sources.ts, plus the curated DECISIONS in src/utils/mcp/data.ts.
 * This is an in-process call — no HTTP round-trip to /mcp, so no self-fetch
 * loop. The public endpoint stays the machine face; this is the same data.
 */
import { DECISIONS, PROFILE, findDecisions } from '@/utils/mcp/data';
import { fetchPosts, fetchProfile, fetchRepos, type Env } from '@/utils/mcp/sources';

export type McpSelection = 'profile' | 'repos' | 'posts' | 'decisions';

export interface McpContext {
  /** Grounding block appended to the user turn, labelled as MCP data. */
  block: string;
  /** URLs the answer may cite. */
  sources: string[];
  selection: McpSelection;
}

/** Pick the MCP tool family by question intent, cheaply — no model call. */
export function selectMcpContext(question: string): McpSelection {
  const q = question.toLowerCase();
  if (/\b(decision|decided|decide|trade-?off|why did|chose|choice|rationale)\b/.test(q))
    return 'decisions';
  if (/\b(post|blog|write|writing|written|article|field note|note|essay|published)\b/.test(q))
    return 'posts';
  if (/\b(repos?|projects?|github|stars?|homelab|build|built|shipped|tool|app)\b/.test(q))
    return 'repos';
  return 'profile';
}

const MAX_BLOCK_CHARS = 8_000;

function truncate(s: string): string {
  return s.length <= MAX_BLOCK_CHARS ? s : `${s.slice(0, MAX_BLOCK_CHARS)}\n…(truncated)`;
}

function esc(s: string): string {
  return s.replaceAll('</mcp_context>', '');
}

export async function buildMcpContext(
  question: string,
  env: Env,
  onEvent?: (event: string, detail?: Record<string, unknown>) => void,
): Promise<McpContext | null> {
  const selection = selectMcpContext(question);
  try {
    let body = '';
    const sources: string[] = [];
    if (selection === 'profile') {
      const live = await fetchProfile(env).catch(() => null);
      body = [
        `Curated profile (from profile-mcp): ${PROFILE.name}, ${PROFILE.role}, ${PROFILE.location}.`,
        `Current: ${PROFILE.current}. Previous: ${PROFILE.previous.join(', ')}.`,
        `Stack: ${PROFILE.stack.join(', ')}. Open to: ${PROFILE.openTo}.`,
        `Site: ${PROFILE.site} · Resume: ${PROFILE.resume} · LinkedIn: ${PROFILE.linkedin} · Book a call: ${PROFILE.bookACall}`,
      ].join('\n');
      if (live && typeof live === 'object') {
        const l = live as Record<string, unknown>;
        if (typeof l.followers === 'number') body += `\nGitHub followers: ${l.followers}.`;
        if (typeof l.public_repos === 'number') body += `\nPublic repos: ${l.public_repos}.`;
      }
      sources.push(PROFILE.site, PROFILE.resume, 'https://github.com/piyush97');
    } else if (selection === 'repos') {
      const repos = (await fetchRepos(env)).filter((r) => !r.archived).slice(0, 8);
      body = repos
        .map(
          (r) =>
            `- ${r.name} (${r.htmlUrl}) — ${r.description ?? 'No description.'} Stars: ${r.stars}. Language: ${r.language ?? 'unknown'}. Pushed: ${r.pushedAt}.`,
        )
        .join('\n');
      sources.push(...repos.map((r) => r.htmlUrl));
      if (!body) return null;
    } else if (selection === 'posts') {
      const posts = (await fetchPosts(env)).slice(0, 5);
      body = posts
        .map(
          (p) =>
            `- ${p.title} (${p.url})${p.publishedAt ? ` — published ${p.publishedAt}` : ''}. ${p.excerpt}`,
        )
        .join('\n');
      sources.push(...posts.map((p) => p.url));
      if (!body) return null;
    } else {
      // Prefer decisions matching a content word; fall back to all seven.
      const words = question
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((w) => w.length > 3);
      const hits = words.length ? findDecisions(words.join(' ')) : [];
      const use = hits.length ? hits : findDecisions();
      body = use
        .map(
          (d) =>
            `- ${d.title} (evidence: ${d.evidence})\n  Context: ${d.context}\n  Decision: ${d.decision}\n  Tradeoff: ${d.tradeoff}`,
        )
        .join('\n');
      sources.push(...use.map((d) => d.evidence));
    }
    const block = `<mcp_context source="profile-mcp (https://piyushmehta.com/mcp)" selection="${selection}">\n${esc(truncate(body))}\n</mcp_context>`;
    onEvent?.('mcp_context', { selection, sources: sources.length });
    return { block, sources, selection };
  } catch (err) {
    onEvent?.('mcp_context_error', { selection, error: (err as Error)?.name });
    return null;
  }
}

export { DECISIONS };
