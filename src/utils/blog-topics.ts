/**
 * The blog filter offers these broad topics. Posts keep their detailed tags; each topic lists the
 * tags (lowercase) that place a post in it, so a post can sit in more than one topic.
 */
export const blogTopics = [
  {
    name: 'AI Agents',
    tags: [
      'ai agents',
      'coding agents',
      'ai coding',
      'mcp',
      'agents.md',
      'agent architecture',
      'agent infrastructure',
      'context management',
      'claude code',
      'openai agents api',
    ],
  },
  {
    name: 'LLMs & Inference',
    tags: [
      'llm',
      'large language models',
      'llm inference',
      'llm benchmarks',
      'local inference',
      'inference',
      'inference costs',
      'open weights',
      'open models',
      'mixture of experts',
      'quantization',
      'kv cache',
      'rag',
      'ai engineering',
      'ai infrastructure',
      'chatbot',
    ],
  },
  {
    name: 'Security',
    tags: [
      'security',
      'application security',
      'security engineering',
      'supply chain security',
      'software supply chain',
      'ai supply chain',
      'content security policy',
      'prompt injection',
      'vulnerability disclosure',
      'https',
    ],
  },
  {
    name: 'System Design',
    tags: [
      'system design',
      'system-design',
      'architecture',
      'distributed systems',
      'distributed-systems',
      'scalability',
      'scaling',
      'event-driven',
      'microservice',
      'messaging queue',
      'grpc',
      'protobuf',
      'algorithms',
      'data-structures',
      'database',
    ],
  },
  {
    name: 'Cloud & DevOps',
    tags: [
      'aws',
      'cloudflare',
      'cloudflare workers',
      'cloud infrastructure',
      'docker',
      'kubernetes',
      'devops',
      'ci',
      'github actions',
      'release engineering',
      'infrastructure',
      'self-hosting',
      'home lab',
      'homelab',
    ],
  },
  {
    name: 'Web Development',
    tags: [
      'web development',
      'web dev',
      'web',
      'web platforms',
      'frontend',
      'microfrontend',
      'react',
      'astro',
      'gatsby',
      'javascript',
      'browser extensions',
    ],
  },
  {
    name: 'Developer Tools',
    tags: [
      'developer tools',
      'developer-tools',
      'developer productivity',
      'productivity',
      'github copilot',
      'code review',
      'testing',
      'linux',
      'python',
      'open source',
      'hacktoberfest',
    ],
  },
  {
    name: 'Career',
    tags: [
      'career',
      'career growth',
      'interviews',
      'job market',
      'hiring',
      'tech industry',
      'self help',
      'critical thinking',
    ],
  },
] as const satisfies readonly { name: string; tags: readonly string[] }[];

/** Topic names for a post's tags, in `blogTopics` order. */
export function getPostTopics(tags: readonly string[]): string[] {
  const own = new Set(tags.map((tag) => tag.trim().toLowerCase()));
  return blogTopics
    .filter((topic) => topic.tags.some((tag) => own.has(tag)))
    .map((topic) => topic.name);
}
