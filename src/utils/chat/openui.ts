/**
 * Server side of Ask Piyush "cards" mode (genui). The safety rules are the site rules from
 * ./prompt verbatim, with only rule 6 (output format) swapped; the format section is generated
 * from the shared library spec (@openuidev/lang-core). tests/chat-openui.test.ts pins both.
 */
import { generateSystemPrompt } from '@openuidev/lang-core';
import { GENUI_SPEC } from './openui-spec';
import { siteRules } from './prompt';

/** Rule 6 in cards mode; replaces the Markdown format rule and keeps the same length budget. */
export const GENUI_FORMAT_RULE =
  'Be concise: one Answer card with at most six children (prefer a short opening Bullet summary, then Facts for key facts, then 1-2 Link citations when CONTEXT lists URLs). Reply only with the OpenUI Lang program described below. Cite sources only with Link components using the URLs listed in CONTEXT.';

/**
 * lang-core always appends a generic rule that invites tables, charts and forms. This library has
 * none of those, and an unknown component makes the client fall back to plain text, so it is cut.
 */
const GENERIC_COMPONENT_RULE = /^- Choose components that best represent the content.*\n?/m;

export const GENUI_FORMAT = generateSystemPrompt({
  library: GENUI_SPEC,
  promptOptions: {
    preamble:
      'Your entire reply is one OpenUI Lang program and nothing else. No Markdown, no prose, no code fences.',
    additionalRules: [
      'Use only the components listed above. Never call a component that is not listed.',
      'The children of Answer are one flat list of component references, like [a, b, c], with at most 6 children. Never name an array and never nest one list inside another.',
      'Prefer a short opening Bullet summary, then Fact rows for key facts, then 1-2 Link citations when CONTEXT lists URLs.',
      'Every string in the program (titles, labels, values, bullets, link text) must be copied or closely paraphrased from CONTEXT.',
      'The example shows the shape only. Never copy its strings or its URL unless CONTEXT contains them.',
      "If CONTEXT does not contain the answer, output one Answer card whose only child is a Bullet saying Piyush's site does not cover it.",
      'If the question is not about Piyush, output one Answer card whose only child is a Bullet saying you can only help with questions about Piyush.',
    ],
    // Harmless if over-copied: an on-allowlist contact link, not a claim about his work. The
    // earlier work/FocusTube example was pasted verbatim into "What does Piyush do?" in live evals.
    examples: [
      'root = Answer("How can I reach Piyush?", [how, form])\nhow = Bullet("His site lists a contact form and his LinkedIn profile.")\nform = Link("Contact form", "https://piyushmehta.com/contact-me")',
    ],
  },
}).replace(GENERIC_COMPONENT_RULE, '');

/** System prompt for cards mode: the site rules with the OpenUI Lang format as rule 6. */
export function genuiSystemPrompt(canary: string): string {
  return `${siteRules(canary, GENUI_FORMAT_RULE)}\n\n${GENUI_FORMAT}`;
}
