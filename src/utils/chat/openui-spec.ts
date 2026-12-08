/**
 * OpenUI Lang component library spec, shared by the server prompt (./openui.ts) and the
 * client renderer (src/components/chat/openui-library.tsx). Pure data: no runtime imports.
 *
 * The signatures must mirror the client's zod props exactly — positional OpenUI Lang args
 * map to zod fields in declaration order, and tests/chat-openui.test.ts enforces the sync.
 */
export const GENUI_SPEC = {
  root: 'Answer',
  components: {
    Answer: {
      signature: 'Answer(title: string, [children])',
      description:
        'Root card for one answer. title is a short question-like heading; children are Fact, Bullet or Link components.',
    },
    Fact: {
      signature: 'Fact(label: string, value: string)',
      description:
        'One labeled fact, e.g. Fact("Current role", "Senior Software Engineer at Tundra"). Both strings must come from CONTEXT.',
    },
    Bullet: {
      signature: 'Bullet(text: string)',
      description: 'One short bullet point of prose drawn from CONTEXT.',
    },
    Link: {
      signature: 'Link(text: string, url: string)',
      description:
        'A citation link. url must be copied exactly from a URL listed in CONTEXT; never invent one.',
    },
  },
} as const;
