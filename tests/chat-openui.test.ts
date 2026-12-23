import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { MockLanguageModelV4 } from 'ai/test';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import chatIndex from '../src/data/chat-index.json';
import { askLibrary, partitionAnswerChildren } from '../src/components/chat/openui-library';
import { GENUI_FORMAT_RULE, genuiSystemPrompt } from '../src/utils/chat/openui';
import { GENUI_SPEC } from '../src/utils/chat/openui-spec';
import { langToMarkdown } from '../src/utils/chat/openui-text';
import { MARKDOWN_FORMAT_RULE, REFUSAL, systemPrompt } from '../src/utils/chat/prompt';
import { runChat } from '../src/utils/chat/pipeline';
import { Bm25, setIndex, type Chunk } from '../src/utils/chat/retrieve';
import { parseChatRequest } from '../src/utils/chat/schema';

setIndex(new Bm25(chatIndex.docs as Chunk[]));

const usage = { inputTokens: { total: 1 }, outputTokens: { total: 1 } };
const finish = { unified: 'stop', raw: 'stop' } as const;

/** Positional arg names of a signature like `Answer(title: string, [children])`. */
function argsOf(signature: string): string[] {
  const inner = signature.slice(signature.indexOf('(') + 1, signature.lastIndexOf(')'));
  return inner
    .split(',')
    .map((a) => a.trim().replace(/^\[|\]$/g, '').split(':')[0].trim())
    .filter(Boolean);
}

async function read(res: Response) {
  const raw = await res.text();
  let text = '';
  const traces: Record<string, unknown>[] = [];
  for (const line of raw.split('\n')) {
    if (!line.startsWith('data: {')) continue;
    const ev = JSON.parse(line.slice(6));
    if (ev.type === 'text-delta') text += ev.delta;
    if (ev.type === 'data-trace') traces.push(ev.data as Record<string, unknown>);
  }
  return { text, traces };
}

/** Streams `deltas` and records the system prompt the pipeline sent. */
function captureModel(deltas: string[], seen: { system?: string }) {
  return new MockLanguageModelV4({
    doGenerate: async () => ({
      content: [{ type: 'text', text: 'YES' }],
      finishReason: finish,
      usage,
      warnings: [],
    }),
    doStream: async (opts) => {
      for (const msg of opts.prompt) {
        if (msg.role !== 'system') continue;
        // The SDK passes the system prompt as a plain string; parts only appear on other roles.
        const { content } = msg as { content: unknown };
        seen.system =
          typeof content === 'string'
            ? content
            : (content as { type: string; text?: string }[])
                .filter((c) => c.type === 'text')
                .map((c) => c.text ?? '')
                .join('');
      }
      return {
        stream: new ReadableStream({
          start(c) {
            c.enqueue({ type: 'stream-start', warnings: [] });
            c.enqueue({ type: 'text-start', id: '1' });
            for (const d of deltas) c.enqueue({ type: 'text-delta', id: '1', delta: d });
            c.enqueue({ type: 'text-end', id: '1' });
            c.enqueue({ type: 'finish', finishReason: finish, usage });
            c.close();
          },
        }),
      };
    },
  });
}

describe('genui spec <-> client library sync', () => {
  it('every spec component exists client-side with matching positional args and description', () => {
    assert.deepEqual(Object.keys(askLibrary.components).sort(), Object.keys(GENUI_SPEC.components).sort());
    for (const [name, { signature, description }] of Object.entries(GENUI_SPEC.components)) {
      const comp = askLibrary.components[name] as
        | { props: { shape: Record<string, unknown> }; description: string }
        | undefined;
      assert.ok(comp, `${name} missing from the client library`);
      assert.deepEqual(Object.keys(comp.props.shape), argsOf(signature), `${name} arg order drifted`);
      assert.equal(comp.description, description, `${name} description drifted`);
    }
  });

  it('shares the same root component', () => {
    assert.equal(askLibrary.root, GENUI_SPEC.root);
  });
});

describe('genuiSystemPrompt', () => {
  const prompt = genuiSystemPrompt('CANARY-XYZ');

  it('carries every site rule verbatim except the output-format rule', () => {
    const site = systemPrompt('CANARY-XYZ');
    assert.ok(site.includes(`6. ${MARKDOWN_FORMAT_RULE}`), 'rule 6 is the Markdown format rule');
    assert.ok(prompt.startsWith(site.replace(MARKDOWN_FORMAT_RULE, GENUI_FORMAT_RULE)));
    assert.ok(prompt.includes('CANARY-XYZ'));
  });

  it('drops the library rule that invites tables, charts and forms', () => {
    assert.ok(!prompt.includes('Choose components that best represent'));
    assert.ok(!/charts for trends|forms for input/i.test(prompt));
  });

  it('tells the model the example is shape only', () => {
    assert.ok(prompt.includes('Never copy its strings or its URL unless CONTEXT contains them'));
  });

  it('contains the generated OpenUI Lang format section', () => {
    assert.ok(prompt.includes('Answer(title: string, [children])'));
    assert.ok(prompt.includes('Fact(label: string, value: string)'));
    assert.ok(prompt.includes('root = Answer('));
    assert.ok(prompt.includes('OpenUI Lang program'));
    assert.ok(prompt.includes('Use only the components listed above'));
  });

  it('does not leak the Markdown-mode rules', () => {
    assert.ok(!prompt.includes('**bold**'));
  });

  it('guides card child order and keeps the six-child cap', () => {
    assert.ok(GENUI_FORMAT_RULE.includes('at most six children'));
    assert.ok(GENUI_FORMAT_RULE.includes('opening Bullet summary'));
    assert.ok(GENUI_FORMAT_RULE.includes('Facts for key facts'));
    assert.ok(GENUI_FORMAT_RULE.includes('1-2 Link citations'));
    assert.ok(prompt.includes('with at most 6 children'));
    assert.ok(prompt.includes('short opening Bullet summary, then Fact rows for key facts'));
  });
});

describe('parseChatRequest genui flag', () => {
  const base = { messages: [{ role: 'user', parts: [{ type: 'text', text: 'hi' }] }] };

  it('passes a true flag through', () => {
    const r = parseChatRequest({ ...base, genui: true });
    assert.equal(r.ok, true);
    assert.equal(r.ok && r.genui, true);
  });

  it('is optional and rejects non-booleans', () => {
    const plain = parseChatRequest(base);
    assert.ok(plain.ok);
    assert.equal(plain.genui, undefined);
    assert.equal(parseChatRequest({ ...base, genui: 'yes' }).ok, false);
  });
});

describe('cards library tolerance', () => {
  it('accepts a named list of children as one child', async () => {
    const { createParser } = await import('@openuidev/lang-core');
    const parser = createParser(askLibrary.toJSONSchema(), 'Answer');
    const { meta } = parser.parse(
      'root = Answer("Q", [facts, b])\nfacts = [Fact("a", "1"), Fact("b", "2")]\nb = Bullet("x")',
    );
    assert.equal(meta.statementCount, 3);
    assert.deepEqual(meta.errors, []);
  });

  it('partitions Link nodes after non-link children while preserving order', async () => {
    const { createParser } = await import('@openuidev/lang-core');
    const parser = createParser(askLibrary.toJSONSchema(), 'Answer');
    const parsed = parser.parse(
      [
        'root = Answer("Q", [b, l1, nested])',
        'b = Bullet("Summary")',
        'l1 = Link("About", "https://piyushmehta.com/about")',
        'nested = [Fact("Role", "Engineer"), Link("GitHub", "https://github.com/piyush97")]',
      ].join('\n'),
    );
    const { body, links } = partitionAnswerChildren(
      parsed.root?.props.children as ReadonlyArray<unknown>,
    );
    assert.deepEqual(
      body.map((n) => (n as { typeName: string }).typeName),
      ['Bullet', 'Fact'],
    );
    assert.deepEqual(
      links.map((n) => (n as { props: { text: string } }).props.text),
      ['About', 'GitHub'],
    );
  });

  it('renders Link children under a Sources heading and omits it when absent', async () => {
    const { createParser } = await import('@openuidev/lang-core');
    const parser = createParser(askLibrary.toJSONSchema(), 'Answer');
    const renderNode = (node: unknown): ReactNode => {
      const el = node as { typeName: string; props: Record<string, string> };
      if (el.typeName === 'Link') return createElement('a', { href: el.props.url }, el.props.text);
      if (el.typeName === 'Fact')
        return createElement('span', null, `${el.props.label}: ${el.props.value}`);
      return createElement('p', null, el.props.text);
    };
    const renderAnswer = (program: string) => {
      const parsed = parser.parse(program);
      const AnswerComp = askLibrary.components.Answer.component as (args: {
        props: Record<string, unknown>;
        renderNode: (node: unknown) => ReactNode;
      }) => ReactNode;
      return renderToStaticMarkup(
        createElement(AnswerComp, {
          props: parsed.root?.props ?? {},
          renderNode,
        }),
      );
    };

    const withLinks = renderAnswer(
      [
        'root = Answer("FocusTube", [l1, b, f, l2])',
        'b = Bullet("Summary line")',
        'f = Fact("Stack", "TypeScript")',
        'l1 = Link("Blog", "https://piyushmehta.com/blog")',
        'l2 = Link("GitHub", "https://github.com/piyush97")',
      ].join('\n'),
    );
    const bodyIdx = withLinks.indexOf('Summary line');
    const factIdx = withLinks.indexOf('Stack: TypeScript');
    const sourcesIdx = withLinks.indexOf('Sources');
    const firstLinkIdx = withLinks.indexOf('https://piyushmehta.com/blog');
    const secondLinkIdx = withLinks.indexOf('https://github.com/piyush97');
    assert.ok(bodyIdx < factIdx && factIdx < sourcesIdx);
    assert.ok(sourcesIdx < firstLinkIdx && firstLinkIdx < secondLinkIdx);
    assert.match(withLinks, /<h2 class="ask-genui-card__title ask-genui-card__title--divided">FocusTube<\/h2>/);
    assert.match(withLinks, /class="ask-genui-sources ask-genui-sources--divided"/);
    assert.match(withLinks, /<h3[^>]*>Sources<\/h3>/);

    const noLinks = renderAnswer(
      'root = Answer("Only facts", [Fact("Role", "Senior Software Engineer")])',
    );
    assert.ok(noLinks.includes('ask-genui-card__title--divided'));
    assert.ok(!noLinks.includes('Sources'));
    assert.ok(!noLinks.includes('ask-genui-sources'));
    assert.ok(noLinks.includes('Senior Software Engineer'));

    const linksOnly = renderAnswer(
      'root = Answer("Links only", [Link("Blog", "https://piyushmehta.com/blog")])',
    );
    assert.ok(!linksOnly.includes('ask-genui-card__title--divided'));
    assert.ok(!linksOnly.includes('ask-genui-sources--divided'));
    assert.match(linksOnly, /<h2 class="ask-genui-card__title">Links only<\/h2>/);
    assert.match(linksOnly, /class="ask-genui-sources"/);
    assert.match(linksOnly, /<h3[^>]*>Sources<\/h3>/);
  });

  it('renders title only for empty or missing Answer children', async () => {
    const { createParser } = await import('@openuidev/lang-core');
    const parser = createParser(askLibrary.toJSONSchema(), 'Answer');
    const AnswerComp = askLibrary.components.Answer.component as (args: {
      props: Record<string, unknown>;
      renderNode: (node: unknown) => ReactNode;
    }) => ReactNode;
    for (const program of ['root = Answer("Title only")', 'root = Answer("Title only", [])']) {
      const parsed = parser.parse(program);
      assert.deepEqual(parsed.meta.errors, []);
      const html = renderToStaticMarkup(
        createElement(AnswerComp, {
          props: parsed.root?.props ?? {},
          renderNode: () => null,
        }),
      );
      assert.equal(html, '<div class="ask-genui-card"><h2 class="ask-genui-card__title">Title only</h2></div>');
    }
  });
});

describe('runChat genui mode', () => {
  const lang = ['root = Answer("Hi", [', 'Bullet("hello")])'];

  it('requests the Lang format and flags the trace', async () => {
    const seen: { system?: string } = {};
    const res = await runChat('hello', [], {
      models: [{ name: 'm', model: captureModel(lang, seen) }],
    }, undefined, { genui: true });
    const r = await read(res);
    assert.equal(r.text, lang.join(''));
    assert.ok(seen.system?.includes('Answer(title: string, [children])'), 'system prompt should be the Lang format');
    assert.equal(r.traces[0]?.genui, true);
  });

  it('leaves the default Markdown mode untouched', async () => {
    const seen: { system?: string } = {};
    const res = await runChat('hello', [], {
      models: [{ name: 'm', model: captureModel(['Hi!'], seen) }],
    });
    const r = await read(res);
    assert.ok(!seen.system?.includes('OpenUI Lang program'));
    assert.equal(r.traces[0]?.genui, undefined);
  });

  it('blocks an off-allowlist URL inside a Lang program and keeps the genui trace', async () => {
    const evil = ['root = Answer("Hi", [l])\nl = Link("Login", "https://evil.example/login")\n'];
    const res = await runChat(
      'hello',
      [],
      { models: [{ name: 'm', model: captureModel(evil, {}) }] },
      undefined,
      { genui: true },
    );
    const r = await read(res);
    const final = r.traces.at(-1);
    assert.equal(final?.guard, 'blocked');
    assert.equal(final?.genui, true);
    assert.ok(!r.text.includes('evil.example'));
  });

  it('allows the Indian Food Recommends Vercel link inside a Lang program without refusal', async () => {
    const program = [
      'root = Answer("Indian Food Recommends", [l])\n',
      'l = Link("Live site", "https://indian-food-re',
      'commends.vercel.app")\n',
    ];
    const res = await runChat(
      'tell me about Indian Food Recommends',
      [],
      { models: [{ name: 'm', model: captureModel(program, {}) }] },
      undefined,
      { genui: true },
    );
    const r = await read(res);
    const final = r.traces.at(-1);
    assert.equal(final?.guard, 'passed');
    assert.equal(final?.genui, true);
    assert.ok(!r.text.includes(REFUSAL));
    assert.equal(r.text, program.join(''));
  });

  it('allows the Indian Food Recommends Vercel link in Markdown mode without refusal', async () => {
    const answer = [
      'Indian Food Recommends is live at ',
      '[Indian Food Recommends](https://indian-food-re',
      'commends.vercel.app).',
    ];
    const res = await runChat('tell me about Indian Food Recommends', [], {
      models: [{ name: 'm', model: captureModel(answer, {}) }],
    });
    const r = await read(res);
    const final = r.traces.at(-1);
    assert.equal(final?.guard, 'passed');
    assert.equal(final?.genui, undefined);
    assert.ok(!r.text.includes(REFUSAL));
    assert.equal(r.text, answer.join(''));
  });
});

describe('langToMarkdown (cards fallback)', () => {
  it('turns a program into readable Markdown', () => {
    const md = langToMarkdown(
      [
        'root = Answer("Where does he work?", [r, b, l])',
        'r = Fact("Current role", "Senior Software Engineer at Tundra")',
        'b = Bullet("He leads AI agent work.")',
        'l = Link("About", "https://piyushmehta.com/about")',
      ].join('\n'),
    );
    assert.equal(
      md,
      [
        '**Where does he work?**',
        '',
        '- **Current role:** Senior Software Engineer at Tundra',
        '- He leads AI agent work.',
        '- [About](https://piyushmehta.com/about)',
      ].join('\n'),
    );
  });

  it('handles inline children, unknown components, fences and escapes', () => {
    const md = langToMarkdown(
      '```openui\nroot = Answer("Hi", [Bullet("say \\"hi\\""), Table("a", "b")])\n```',
    );
    assert.equal(md, '**Hi**\n\n- say "hi"\n- a — b');
    assert.ok(!md.includes('root ='));
  });

  it('keeps an appended refusal and a cut-off last line readable', () => {
    const md = langToMarkdown(
      'root = Answer("Hi", [a, b])\na = Fact("Role", "Senior Eng\n\nI can only answer questions about Piyush Mehta.',
    );
    assert.equal(
      md,
      '**Hi**\n\n- **Role:** Senior Eng\n\nI can only answer questions about Piyush Mehta.',
    );
  });

  it('reads multi-line statements and named arrays', () => {
    const md = langToMarkdown(
      [
        'root = Answer("What is FocusTube?", [',
        '  facts, more',
        '])',
        'facts = [',
        '  Fact("Purpose", "A browser extension"),',
        '  Fact("Stack",',
        '    "Chrome and a Cloudflare Worker")',
        ']',
        'more = Bullet("It hides cards.")',
      ].join('\n'),
    );
    assert.equal(
      md,
      [
        '**What is FocusTube?**',
        '',
        '- **Purpose:** A browser extension',
        '- **Stack:** Chrome and a Cloudflare Worker',
        '- It hides cards.',
      ].join('\n'),
    );
  });

  it('returns non-Lang text unchanged', () => {
    const text = 'Piyush works at **Tundra**. See [about](https://piyushmehta.com/about).';
    assert.equal(langToMarkdown(text), text);
  });
});
