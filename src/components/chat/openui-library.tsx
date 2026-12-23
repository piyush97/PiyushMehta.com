/**
 * Client-side mirror of the shared spec in src/utils/chat/openui-spec.ts: same component
 * names and descriptions, same positional arg order (zod keys map to OpenUI Lang args in
 * declaration order). tests/chat-openui.test.ts enforces the two stay in sync.
 */
import { createLibrary, defineComponent } from '@openuidev/react-lang';
import { Fragment, useId } from 'react';
import { z } from 'zod';
import { isAllowedUrl } from '../../utils/chat/guard';
import { GENUI_SPEC } from '../../utils/chat/openui-spec';

const { components: spec } = GENUI_SPEC;

function isLinkNode(node: unknown): boolean {
  return (
    typeof node === 'object' &&
    node !== null &&
    'typeName' in node &&
    (node as { typeName?: unknown }).typeName === 'Link'
  );
}

/** Flattens one level of nested child arrays and separates Link nodes to render under Sources. */
export function partitionAnswerChildren<T>(children?: ReadonlyArray<T | ReadonlyArray<T>>): {
  body: T[];
  links: T[];
} {
  const body: T[] = [];
  const links: T[] = [];
  if (!Array.isArray(children)) return { body, links };
  for (const entry of children) {
    const flat = Array.isArray(entry) ? entry : [entry];
    for (const child of flat) {
      if (child == null) continue;
      if (isLinkNode(child)) links.push(child);
      else body.push(child);
    }
  }
  return { body, links };
}

const Fact = defineComponent({
  name: 'Fact',
  description: spec.Fact.description,
  props: z.object({
    label: z.string().describe('Short label for the fact'),
    value: z.string().describe('The fact itself, copied from CONTEXT'),
  }),
  component: ({ props }) => (
    <div className="ask-genui-fact">
      <span className="ask-genui-fact__label">{props.label}</span>
      <span className="ask-genui-fact__value">{props.value}</span>
    </div>
  ),
});

const Bullet = defineComponent({
  name: 'Bullet',
  description: spec.Bullet.description,
  props: z.object({
    text: z.string().describe('The bullet sentence, copied from CONTEXT'),
  }),
  component: ({ props }) => <p className="ask-genui-bullet">{props.text}</p>,
});

const Link = defineComponent({
  name: 'Link',
  description: spec.Link.description,
  props: z.object({
    text: z.string().describe('Link label'),
    url: z.string().describe('URL copied exactly from CONTEXT'),
  }),
  component: ({ props }) =>
    // Same allowlist the server guard enforces; anything else degrades to plain text.
    isAllowedUrl(props.url) ? (
      <a className="ask-genui-link" href={props.url} rel="noopener noreferrer" target="_blank">
        {props.text}
      </a>
    ) : (
      <span className="ask-genui-link--text">{props.text}</span>
    ),
});

const CHILDREN = [Fact.ref, Bullet.ref, Link.ref] as const;

function AnswerCard({
  title,
  items,
  renderNode,
}: {
  title: string;
  items?: ReadonlyArray<unknown>;
  renderNode: (node: unknown) => React.ReactNode;
}) {
  const sourcesId = useId();
  const { body, links } = partitionAnswerChildren(items);
  const hasBody = body.length > 0;
  return (
    <div className="ask-genui-card">
      <h2 className={`ask-genui-card__title${hasBody ? ' ask-genui-card__title--divided' : ''}`}>
        {title}
      </h2>
      {hasBody && (
        <div className="ask-genui-card__body">
          {body.map((child, i) => (
            <Fragment key={i}>{renderNode(child)}</Fragment>
          ))}
        </div>
      )}
      {links.length > 0 && (
        <div className={`ask-genui-sources${hasBody ? ' ask-genui-sources--divided' : ''}`}>
          <h3 id={sourcesId} className="ask-genui-sources__title">
            Sources
          </h3>
          <ul className="ask-genui-sources__list" aria-labelledby={sourcesId} role="list">
            {links.map((child, i) => (
              <li key={i}>{renderNode(child)}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

const Answer = defineComponent({
  name: 'Answer',
  description: spec.Answer.description,
  props: z.object({
    title: z.string().describe('Short question-like heading'),
    // One level of nesting is accepted and flattened: small models often name a list of Facts
    // (`facts = [...]`) and pass it as one child, which is otherwise a type mismatch.
    children: z
      .array(z.union([...CHILDREN, z.array(z.union(CHILDREN))]))
      .optional()
      .describe('Fact, Bullet or Link children'),
  }),
  component: ({ props, renderNode }) => (
    <AnswerCard title={props.title} items={props.children} renderNode={renderNode} />
  ),
});

export const askLibrary = createLibrary({
  components: [Answer, Fact, Bullet, Link],
  root: 'Answer',
});
