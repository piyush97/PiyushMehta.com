/**
 * Client-side mirror of the shared spec in src/utils/chat/openui-spec.ts: same component
 * names and descriptions, same positional arg order (zod keys map to OpenUI Lang args in
 * declaration order). tests/chat-openui.test.ts enforces the two stay in sync.
 */
import { createLibrary, defineComponent } from '@openuidev/react-lang';
import { Fragment } from 'react';
import { z } from 'zod';
import { isAllowedUrl } from '../../utils/chat/guard';
import { GENUI_SPEC } from '../../utils/chat/openui-spec';

const { components: spec } = GENUI_SPEC;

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
    <div className="ask-genui-card">
      <h3 className="ask-genui-card__title">{props.title}</h3>
      {props.children?.flat().map((child, i) => (
        <Fragment key={i}>{renderNode(child)}</Fragment>
      ))}
    </div>
  ),
});

export const askLibrary = createLibrary({
  components: [Answer, Fact, Bullet, Link],
  root: 'Answer',
});
