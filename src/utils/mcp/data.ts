/** Curated, checkable facts. Nothing here is generated — edit by hand when it changes. */

export const PROFILE = {
  name: 'Piyush Mehta',
  login: 'piyush97',
  role: 'Senior Software Engineer',
  location: 'Toronto, Canada',
  site: 'https://piyushmehta.com',
  resume: 'https://piyushmehta.com/resume',
  linkedin: 'https://www.linkedin.com/in/piyush24/',
  bookACall: 'https://calendly.com/piyushmehta/15min',
  current: 'Tundra Technical Solutions — production LLM systems (RAG, MCP, agentic workflows)',
  previous: ['BDO Canada', 'Nuclei', 'Google Developer Student Clubs'],
  stack: ['TypeScript', 'Cloudflare Workers', 'Node.js', 'Python'],
  openTo: 'Senior engineering roles and consulting on AI workflows',
} as const;

export const BIO = `# Piyush Mehta — Senior Software Engineer, Toronto

Building production LLM systems (RAG pipelines, MCP tools, and agentic workflows) at Tundra Technical Solutions. Previously at BDO Canada, Nuclei, and Google Developer Student Clubs.

Open to senior engineering roles and consulting on AI workflows.

Stack: TypeScript, Cloudflare Workers, Node.js, Python.
Site: ${PROFILE.site} · Resume: ${PROFILE.resume} · LinkedIn: ${PROFILE.linkedin} · Book a call: ${PROFILE.bookACall}

Talk to my work, not my bio. This MCP server is the machine-readable version of the GitHub profile — use list_repos, latest_posts, and get_decision before asking me anything that has a public answer.`;

export interface Decision {
  id: string;
  title: string;
  context: string;
  decision: string;
  tradeoff: string;
  evidence: string; // repo / post URL a caller can verify
}

export const DECISIONS: Decision[] = [
  {
    id: 'two-ink-profile',
    title: 'Theme-baked SVG pairs instead of one adaptive SVG',
    context:
      'GitHub strips CSS from profile READMEs, blocks data: URIs, and matches <themed-picture> against the visitor’s GitHub theme, not their OS preference.',
    decision:
      'Generate explicit -dark.svg and -light.svg pairs from one Node script with shared Two-Ink tokens, and fail CI if committed assets drift.',
    tradeoff:
      'Twice the files, zero runtime cleverness. Contrast stays checkable in two static renders.',
    evidence: 'https://github.com/piyush97/piyush97/blob/master/scripts/generate-readme-assets.mjs',
  },
  {
    id: 'agentgate-guardrails',
    title: 'Guardrails first for AI-agent PRs',
    context: 'AI agents rewrite tests, relax guardrails, and escalate CI permissions quietly.',
    decision:
      'Ship agentgate as a GitHub Action + CLI that blocks PRs weakening tests, editing guardrails, or escalating CI permissions — the check runs before a human reads the diff.',
    tradeoff:
      'A gate can block a legitimate refactor; that friction is the point. It makes agent edits reviewable.',
    evidence: 'https://github.com/piyush97/agentgate',
  },
  {
    id: 'local-models-rigbench',
    title: 'Grade local models on code, not benchmarks',
    context:
      'Published benchmark scores do not predict a model’s fit for one person’s hardware, quantization, and workload.',
    decision:
      'Build rigbench: code-graded evals for picking the right local model and quantization for your own GPU, with a public dashboard.',
    tradeoff:
      'Personal evals are narrower than leaderboards, but the choice they inform is personal.',
    evidence: 'https://github.com/piyush97/rigbench',
  },
  {
    id: 'homelab-gitops',
    title: '24-container homelab as GitOps, not folklore',
    context:
      'Proxmox homelab with media, monitoring, security, and business apps drifts when configured by hand.',
    decision:
      'homelab-gitops: infrastructure as code with GitOps so the lab is reproducible from the repo, not from memory.',
    tradeoff:
      'More upfront YAML than a click; cheaper than rediscovering a config after a failure.',
    evidence: 'https://github.com/piyush97/homelab-gitops',
  },
  {
    id: 'omaswitch-mru-ocr',
    title: 'Window switcher should search contents, not titles',
    context:
      'Alt+Tab ordering by recency fails when you remember what a window contains, not which app it is.',
    decision:
      'OmaSwitch: MRU ordering with live previews and on-device OCR search of window contents for Omarchy.',
    tradeoff:
      'OCR runs locally on every capture; privacy and latency trade against server-side indexing.',
    evidence: 'https://github.com/piyush97/omaswitch',
  },
  {
    id: 'indian-food-distinct-creators',
    title: 'Rank restaurants by distinct creators, not view counts',
    context: 'Indian food vloggers repeat each other; raw view counts reward one loud creator.',
    decision:
      'IndianFoodRecommends ranks places by how many distinct creators picked them, with timestamped source clips (Next.js, Postgres/PostGIS).',
    tradeoff:
      'A place loved by one great creator scores lower than a place sampled by many — consensus over virality.',
    evidence: 'https://github.com/piyush97/IndianFoodRecommends',
  },
  {
    id: 'ask-piyush-grounded',
    title: 'Answer from the work, with sources',
    context: 'A portfolio chatbot that hallucinates is worse than no chatbot.',
    decision:
      'Ask Piyush: streaming assistant on Astro + Cloudflare Workers AI, grounded in published work and writing, with a chat index built from the site itself.',
    tradeoff:
      'Grounded answers are narrower than free-form ones; every answer can point at a post or project.',
    evidence: 'https://piyushmehta.com',
  },
];

export function findDecisions(query?: string): Decision[] {
  if (!query) return DECISIONS;
  const q = query.toLowerCase();
  return DECISIONS.filter((d) =>
    `${d.id} ${d.title} ${d.context} ${d.decision} ${d.tradeoff}`.toLowerCase().includes(q),
  );
}
