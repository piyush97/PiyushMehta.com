/**
 * MCP Apps views (spec 2026-01-26): self-contained HTML that a host renders in a sandboxed iframe
 * and feeds tool results over postMessage. Colours are the Two-Ink tokens from DESIGN.md.
 */
export const UI_MIME = 'text/html;profile=mcp-app';
export const REPO_CARD_URI = 'ui://repo-card';
export const HOMELAB_STATUS_URI = 'ui://homelab-status';

const TOKENS = {
  bg: ['#f6f3ea', '#141413'],
  raised: ['#fffaf0', '#1c1c1a'],
  border: ['#dcd2c0', '#2c2b28'],
  text: ['#14171f', '#f3f1ec'],
  secondary: ['#4a5365', '#b5b1a8'],
  accent: ['#8d3d1f', '#e4a853'],
} as const;

const vars = (value: (pair: readonly [string, string]) => string) =>
  Object.entries(TOKENS)
    .map(([name, pair]) => `--${name}:${value(pair)};`)
    .join('');

// prefers-color-scheme is the baseline; light-dark() additionally follows the theme a host sends.
const CSS = `
:root{color-scheme:light dark;${vars(([light]) => light)}}
@media (prefers-color-scheme:dark){:root{${vars(([, dark]) => dark)}}}
@supports (color:light-dark(white,black)){:root{${vars(([light, dark]) => `light-dark(${light},${dark})`)}}}
*{box-sizing:border-box}
body{margin:0;padding:12px;background:var(--bg);color:var(--text);font:15px/1.5 system-ui,sans-serif}
h1{margin:0;font-size:18px;line-height:1.3;overflow-wrap:anywhere}
p{margin:4px 0 0;color:var(--secondary)}
.card{padding:16px;background:var(--raised);border:1px solid var(--border);border-radius:10px}
dl{display:flex;flex-wrap:wrap;gap:8px 24px;margin:12px 0 0}
dt{font-size:13px;color:var(--secondary)}
dd{margin:0;font-variant-numeric:tabular-nums}
a{display:inline-flex;align-items:center;min-height:44px;margin-top:8px;color:var(--accent)}
a:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
ul{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,200px),1fr));gap:8px;margin:12px 0 0;padding:0;list-style:none}
li{padding:12px;border:1px solid var(--border);border-radius:8px}
li strong,li span{display:block}
li span{font-size:13px;color:var(--secondary)}
li .state{color:var(--text)}
`;

// Tool data only ever reaches the page through textContent, never innerHTML.
const BRIDGE = `
const root = document.getElementById('root');
const post = (message) => parent.postMessage({ jsonrpc: '2.0', ...message }, '*');
const el = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
};
const applyTheme = (context) => {
  if (context && (context.theme === 'light' || context.theme === 'dark'))
    document.documentElement.style.colorScheme = context.theme;
};
const show = (result) => {
  if (result.isError || !result.structuredContent) {
    const first = (result.content || []).find((c) => c.type === 'text');
    root.replaceChildren(el('p', first ? first.text : 'No result.'));
  } else root.replaceChildren(...render(result.structuredContent));
};
addEventListener('message', (event) => {
  if (event.source !== parent) return;
  const message = event.data;
  if (!message || message.jsonrpc !== '2.0') return;
  if (message.id === 'init' && !message.method) {
    if (!message.result) return;
    applyTheme(message.result.hostContext);
    post({ method: 'ui/notifications/initialized' });
    new ResizeObserver(() => {
      const box = document.documentElement.getBoundingClientRect();
      post({
        method: 'ui/notifications/size-changed',
        params: { width: Math.ceil(box.width), height: Math.ceil(box.height) },
      });
    }).observe(document.documentElement);
  } else if (message.method === 'ui/notifications/tool-result') show(message.params);
  else if (message.method === 'ui/notifications/tool-cancelled')
    root.replaceChildren(el('p', 'The tool call was cancelled.'));
  else if (message.method === 'ui/notifications/host-context-changed') applyTheme(message.params);
  else if (message.method === 'ui/resource-teardown' || message.method === 'ping')
    post({ id: message.id, result: {} });
});
document.addEventListener('click', (event) => {
  const link = event.target.closest('a[href]');
  if (!link) return;
  event.preventDefault();
  post({ id: 'open', method: 'ui/open-link', params: { url: link.href } });
});
post({
  id: 'init',
  method: 'ui/initialize',
  params: {
    protocolVersion: '2026-01-26',
    appInfo: { name: document.title, version: '1.0.0' },
    clientInfo: { name: document.title, version: '1.0.0' },
    appCapabilities: { availableDisplayModes: ['inline'] },
  },
});
`;

const page = (title: string, render: string) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>${title}</title>
<style>${CSS}</style>
</head>
<body>
<main id="root" class="card" aria-live="polite"><p>Waiting for the tool result.</p></main>
<script>
const render = ${render};
${BRIDGE}</script>
</body>
</html>`;

export const REPO_CARD_HTML = page(
  'Repo card',
  `(repo) => {
  const facts = el('dl');
  const pushed = new Date(repo.pushedAt);
  for (const [label, value] of [
    ['Stars', String(repo.stars)],
    ['Language', repo.language || 'Not detected'],
    ['Last pushed', isNaN(pushed) ? 'Unknown' : pushed.toLocaleDateString(undefined, { dateStyle: 'medium' })],
  ]) {
    const pair = el('div');
    pair.append(el('dt', label), el('dd', value));
    facts.append(pair);
  }
  const nodes = [el('h1', repo.name)];
  if (repo.description) nodes.push(el('p', repo.description));
  nodes.push(facts);
  if (String(repo.htmlUrl).startsWith('https://')) {
    const link = el('a', 'View on GitHub');
    link.href = repo.htmlUrl;
    nodes.push(link);
  }
  return nodes;
}`,
);

export const HOMELAB_STATUS_HTML = page(
  'Service status',
  `(status) => {
  const labels = { up: 'Up', down: 'Down', not_reported: 'Not reported' };
  const grid = el('ul');
  for (const service of status.services) {
    const item = el('li');
    item.append(
      el('strong', service.name),
      el('span', labels[service.status] || service.status, 'state'),
      el('span', service.detail),
    );
    grid.append(item);
  }
  return [el('h1', 'Service status'), el('p', status.summary), grid];
}`,
);
