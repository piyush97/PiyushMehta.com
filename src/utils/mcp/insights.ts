/** Pure summaries behind contributions, homelab_status and decision_graph. */
import { z } from 'zod';
import type { Decision } from './data';

const DAY_MS = 86_400_000;

const calendar = z.object({
  fetchedAt: z.string(),
  totalContributions: z.number().int().nonnegative(),
  weeks: z
    .array(
      z.array(z.object({ date: z.iso.date(), count: z.number().int().nonnegative() })).nonempty(),
    )
    .nonempty(),
});

/** Everything here is counted from the published calendar; nothing is estimated. */
export function summarizeContributions(raw: unknown) {
  const parsed = calendar.safeParse(raw);
  if (!parsed.success) throw new Error('contributions.json has an unexpected shape');
  const { fetchedAt, totalContributions, weeks } = parsed.data;

  const days = weeks.flat().sort((a, b) => a.date.localeCompare(b.date));
  const weekTotals = weeks.map((week) => ({
    start: week[0].date,
    total: week.reduce((sum, d) => sum + d.count, 0),
  }));

  let longest = 0;
  let run = 0;
  let previous = Number.NaN;
  let beforeLast = 0;
  for (const { date, count } of days) {
    const at = Date.parse(date);
    beforeLast = run;
    run = count === 0 ? 0 : at - previous === DAY_MS ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = at;
  }
  const last = days[days.length - 1];

  return {
    total: totalContributions,
    from: days[0].date,
    to: last.date,
    fetchedAt,
    activeDays: days.filter((d) => d.count > 0).length,
    totalDays: days.length,
    busiestDay: days.reduce((best, d) => (d.count > best.count ? d : best)),
    busiestWeek: weekTotals.reduce((best, w) => (w.total > best.total ? w : best)),
    streak: {
      // The last day was still in progress when the file was written, so a zero there is not a break.
      current: last.count === 0 ? beforeLast : run,
      longest,
    },
    weeks: weekTotals,
  };
}

const siteStatus = z.object({
  buildSha: z.string(),
  builtAt: z.string(),
  astroVersion: z.string(),
  publishedPosts: z.number(),
  edge: z.object({ colo: z.string(), runtime: z.string() }),
  publicStats: z.object({ mostReadActive: z.boolean() }),
});

export interface ServiceStatus {
  name: string;
  status: 'up' | 'down' | 'not_reported';
  detail: string;
}

export interface StatusSummary {
  available: boolean;
  summary: string;
  services: ServiceStatus[];
  build?: { sha: string; builtAt: string; publishedPosts: number };
}

const HOMELAB: ServiceStatus = {
  name: 'Homelab hosts',
  status: 'not_reported',
  detail: 'This server has no telemetry source for homelab hosts, so their state is unknown.',
};

/** Reports only what /api/system-status measures: the site. It never infers homelab health. */
export async function summarizeStatus(
  fetchStatus?: () => Promise<Response>,
): Promise<StatusSummary> {
  let site: z.infer<typeof siteStatus> | undefined;
  try {
    const res = await fetchStatus?.();
    if (res?.ok) site = siteStatus.safeParse(await res.json()).data;
  } catch {
    /* Reported as unavailable below. */
  }
  if (!site)
    return {
      available: false,
      summary: 'The status endpoint did not answer, so no service state is known right now.',
      services: [HOMELAB],
    };
  const redisUp = site.publicStats.mostReadActive;
  return {
    available: true,
    summary: `piyushmehta.com is up on build ${site.buildSha}; its view-count store is ${redisUp ? 'up' : 'not answering'}. This server has no telemetry for homelab hosts.`,
    services: [
      {
        name: 'piyushmehta.com',
        status: 'up',
        detail: `Build ${site.buildSha}, Astro ${site.astroVersion}, ${site.edge.runtime} (${site.edge.colo})`,
      },
      {
        name: 'View-count store',
        status: redisUp ? 'up' : 'down',
        detail: redisUp
          ? 'The most-read query succeeded; its result can be cached for 10 minutes.'
          : 'The most-read query failed.',
      },
      HOMELAB,
    ],
    build: { sha: site.buildSha, builtAt: site.builtAt, publishedPosts: site.publishedPosts },
  };
}

export interface GraphNode {
  id: string;
  type: 'decision' | 'repo' | 'post';
  label: string;
  url: string;
}

/** The repo or post an evidence URL points at, or null when it is neither. */
function evidenceNode(evidence: string): GraphNode | null {
  const { hostname, pathname } = new URL(evidence);
  const [first, second] = pathname.split('/').filter(Boolean);
  if (hostname === 'github.com' && second)
    return {
      id: `repo:${second}`,
      type: 'repo',
      label: second,
      url: `https://github.com/${first}/${second}`,
    };
  if (hostname === 'piyushmehta.com' && first === 'blog' && second)
    return {
      id: `post:${second}`,
      type: 'post',
      label: second,
      url: `https://piyushmehta.com/blog/${second}`,
    };
  return null;
}

export function buildDecisionGraph(decisions: Decision[]) {
  const nodes = new Map<string, GraphNode>();
  const edges: { from: string; to: string; type: 'evidence' }[] = [];
  const unlinked: string[] = [];
  for (const d of decisions) {
    const from = `decision:${d.id}`;
    nodes.set(from, { id: from, type: 'decision', label: d.title, url: d.evidence });
    const target = evidenceNode(d.evidence);
    if (!target) {
      unlinked.push(from);
      continue;
    }
    nodes.set(target.id, target);
    edges.push({ from, to: target.id, type: 'evidence' });
  }
  return { nodes: [...nodes.values()], edges, unlinked };
}
